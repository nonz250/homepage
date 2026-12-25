#!/bin/bash
#
# assert-no-external-images.sh
#
# ビルド成果物 (frontend/.output/public/) の HTML を走査し、外部ホストから
# 読み込んでいる <img> / og:image が含まれていないことを検証する。
# html-embed の埋め込みの中 (<iframe srcdoc="...">) は、<img> と CSS の url() を
# 検証する。
#
# 許可ホスト:
#   - nozomi.bike (production URL)
#
# 許可パターン:
#   - 相対パス (src="/..." や src="images/...") は検査対象外
#     * Phase 3 で追加された OGP 画像の自サーバ配信パス
#       (例: <img src="/ogp-images/<sha1>.<ext>">) は http(s):// で始まらない
#       ため、このスクリプトの検知対象外で自動的に素通る。
#   - http(s):// もしくは // (プロトコル相対) で始まる URL のホスト部分を
#     抽出し、許可リストと照合
#
# ヒットしたら exit 1 でデプロイ前ゲートを落とす。

set -euo pipefail

readonly EXIT_OK=0
readonly EXIT_LEAKED=1

# 許可ホスト (production URL)。カンマ or スペースで増設可能。
readonly -a ALLOWED_HOSTS=(
  "nozomi.bike"
)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly SCRIPT_DIR REPO_ROOT

readonly OUTPUT_DIR="${REPO_ROOT}/frontend/.output/public"

if [[ ! -d "${OUTPUT_DIR}" ]]; then
  echo "assert-no-external-images: output directory not found: ${OUTPUT_DIR}" >&2
  echo "  Run 'npm --prefix frontend run generate' first." >&2
  exit "${EXIT_LEAKED}"
fi

# HTML ファイル一覧を一時ファイルに書き出す (bash 3.2 互換)。
TARGETS_FILE="$(mktemp -t assert-no-external-images.XXXXXX)"
trap 'rm -f "${TARGETS_FILE}"' EXIT

find "${OUTPUT_DIR}" -type f -name '*.html' >"${TARGETS_FILE}"

if [[ ! -s "${TARGETS_FILE}" ]]; then
  echo "assert-no-external-images: no HTML files under ${OUTPUT_DIR}" >&2
  exit "${EXIT_OK}"
fi

# ホスト名が許可リストに含まれるか判定する。
is_allowed_host() {
  local host="$1"
  local allowed
  for allowed in "${ALLOWED_HOSTS[@]}"; do
    if [[ "${host}" == "${allowed}" ]]; then
      return 0
    fi
  done
  return 1
}

# 外部 URL を検出する ERE。og:image は content に URL を持つ形を 2 通り許容:
#   - <meta property="og:image" content="https://..." />
#   - <meta content="https://..." property="og:image" />
# <img src="https://..."> も対象。
#
# スキームは次の 3 形式を許容する:
#   - http://HOST/...
#   - https://HOST/...
#   - //HOST/... (プロトコル相対 URL。例: <img src="//evil.com/a.png">)
# URL 抽出側では `(https?:)?//` でグルーピングする。
readonly URL_PATTERN='(https?:)?//[^"'"'"' >]+'
readonly IMG_SRC_RE='<img[^>]+src=["'"'"']'"${URL_PATTERN}"
readonly OG_IMAGE_CONTENT_FIRST_RE='<meta[^>]+(property|name)=["'"'"']og:image["'"'"'][^>]+content=["'"'"']'"${URL_PATTERN}"
readonly OG_IMAGE_CONTENT_LAST_RE='<meta[^>]+content=["'"'"']'"${URL_PATTERN}"'["'"'"'][^>]+(property|name)=["'"'"']og:image["'"'"']'

# style 属性に書いた url("...") の引用符は、srcdoc の文字参照を戻しても &quot; のまま残る。
readonly CSS_URL_RE='url\([[:space:]]*(["'"'"']|&quot;)?(https?:)?//[^"'"'"' >)&]+'

# srcdoc の値だけを取り出し、文字参照を戻す。HTML 全体を戻すと、記事のコードブロックに
# 書いた <img> の例まで本物の画像として見つかる。
# タグと <style> の中身だけを 1 行ずつ出す。文章、HTML のコメント、title と data-* の属性、
# CSS のコメントと文字列、@namespace に書いた URL は通信しないため、調べると正しい記事の
# 公開まで止まる。
extract_embedded_markup() {
  perl -0777 -ne '
    while (/\ssrcdoc="([^"]*)"/g) {
      my $html = $1;
      $html =~ s/&#39;/\x27/g;
      $html =~ s/&quot;/"/g;
      $html =~ s/&lt;/</g;
      $html =~ s/&gt;/>/g;
      $html =~ s/&amp;/&/g;
      while ($html =~ m{<!--.*?-->|<style[^>]*>(.*?)</style>|(<[^>]+>)}gis) {
        my $markup = $2 // $1 // next;
        if (defined $1) {
          $markup =~ s{/\*.*?\*/|\@namespace\b[^;\{]*;|(url\(\s*)?("[^"]*"|\x27[^\x27]*\x27)}{defined $1 ? "$1$2" : ""}gies;
        } else {
          $markup =~ s/\s(?:title|data-[\w-]+)="[^"]*"//gi;
        }
        $markup =~ s/\n/ /g;
        print "$markup\n";
      }
    }
  ' "$1"
}

leaked=0

# それぞれのファイルに対してパターンマッチを走らせる。
# 効率より可読性と誤検知の少なさを優先 (Phase 1 では OGP 画像は先頭 URL だけ)。
while IFS= read -r file; do
  [[ -z "${file}" ]] && continue

  # 抽出対象: <img> の src と og:image の content URL。
  # 3 つの ERE を合成し、grep -o でヒット文字列のみ取得する。
  hits="$(grep -E -o -- "${IMG_SRC_RE}|${OG_IMAGE_CONTENT_FIRST_RE}|${OG_IMAGE_CONTENT_LAST_RE}" "${file}" 2>/dev/null || true)"
  # grep とパイプでつなぐと、取り出しの失敗も「見つからない」として扱われる。
  embedded_markup="$(extract_embedded_markup "${file}")"
  embedded_hits="$(printf '%s\n' "${embedded_markup}" | grep -E -i -o -- "${IMG_SRC_RE}|${CSS_URL_RE}" || true)"
  hits="${hits}${embedded_hits:+$'\n'}${embedded_hits}"
  [[ -z "${hits}" ]] && continue

  while IFS= read -r hit; do
    [[ -z "${hit}" ]] && continue

    # hit 文字列から URL を切り出す。最後の "(https?:)?//" 以降を採用する。
    # プロトコル相対 URL (`//host/...`) もここで捕捉する。
    url="$(printf '%s' "${hit}" | grep -E -o "${URL_PATTERN}" | tail -n 1 || true)"
    [[ -z "${url}" ]] && continue

    # スキーム後のホスト部分を抽出する: https://HOST/... または //HOST/...
    host="$(printf '%s' "${url}" | sed -E 's|^(https?:)?//([^/"'"'"']+).*|\2|')"
    [[ -z "${host}" ]] && continue

    if ! is_allowed_host "${host}"; then
      echo "assert-no-external-images: disallowed external host '${host}' in ${file}" >&2
      echo "  matched: ${hit}" >&2
      leaked=1
    fi
  done <<<"${hits}"
done <"${TARGETS_FILE}"

if [[ ${leaked} -ne 0 ]]; then
  exit "${EXIT_LEAKED}"
fi

echo "OK: no external images in output"
exit "${EXIT_OK}"
