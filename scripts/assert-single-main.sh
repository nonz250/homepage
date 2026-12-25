#!/bin/bash
#
# assert-single-main.sh
#
# ビルド成果物 (frontend/.output/public/) の HTML で、<main> がページごとに
# 1 つだけであることを検証する。1 つでないページがあれば exit 1。
#
# 部品の単体テストでは代わりにならない。<main> の重なりは、レイアウトと
# ページを組み合わせて初めて起きるためである。
#
# Usage:
#   bash scripts/assert-single-main.sh

set -euo pipefail

readonly EXIT_OK=0
readonly EXIT_INVALID=1

readonly EXPECTED_MAIN_COUNT=1

# 記事のタイトルや冒頭に <main> と書くと、<meta> の content に < と > が
# そのまま入る。要素ではないので、数える前に <meta> を取り除く。
readonly META_TAG_PATTERN='<meta ([^">]|"[^"]*")*>'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly SCRIPT_DIR REPO_ROOT

readonly OUTPUT_DIR="${REPO_ROOT}/frontend/.output/public"
readonly TOP_PAGE="${OUTPUT_DIR}/index.html"

if [[ ! -d "${OUTPUT_DIR}" ]]; then
  echo "assert-single-main: output directory not found: ${OUTPUT_DIR}" >&2
  echo "  Run 'npm --prefix frontend run generate' first." >&2
  exit "${EXIT_INVALID}"
fi

if [[ ! -f "${TOP_PAGE}" ]]; then
  echo "assert-single-main: top page not found: ${TOP_PAGE}" >&2
  exit "${EXIT_INVALID}"
fi

invalid=0

# 200.html と 404.html は、ページの中身を持たない予備のファイルなので除く。
# 同じ名前の記事まで外さないように、ファイル名ではなくパスで指定する。
while IFS= read -r -d '' file; do
  # grep は 1 件も無いと 0 以外で終わる。|| true が無いと、残りのページを
  # 調べる前に set -e でスクリプトが終了する。
  # 生成した HTML は 1 行に複数の要素が並ぶので、行数を数える grep -c は使えない。
  count="$(sed -E "s/${META_TAG_PATTERN}//g" "${file}" \
    | { grep -oE -- '<main([[:space:]>]|$)' || true; } | wc -l | tr -d '[:space:]')"
  if [[ "${count}" -ne "${EXPECTED_MAIN_COUNT}" ]]; then
    echo "assert-single-main: ${file} has ${count} <main> element(s), expected ${EXPECTED_MAIN_COUNT}" >&2
    invalid=1
  fi
done < <(find "${OUTPUT_DIR}" -type f -name '*.html' \
  ! -path "${OUTPUT_DIR}/200.html" ! -path "${OUTPUT_DIR}/404.html" -print0)

if [[ "${invalid}" -ne 0 ]]; then
  exit "${EXIT_INVALID}"
fi

echo "OK: every page has a single <main> in output"
exit "${EXIT_OK}"
