#!/bin/bash
#
# assert-icons-rendered.sh
#
# ビルド成果物 (frontend/.output/public/) の HTML に、GitHub と X のアイコンの
# <svg> が入っていることを検証する。足りないページがあれば exit 1。
#
# 部品の単体テストでは代わりにならない。アイコンが欠ける不具合は、生成時の
# Node.js が Font Awesome のどのファイルを読み込むかで起き、Vitest では
# 読み込み方が変わるためである。
#
# Usage:
#   bash scripts/assert-icons-rendered.sh

set -euo pipefail

readonly EXIT_OK=0
readonly EXIT_MISSING=1

readonly GITHUB_ICON='github'
readonly X_ICON='x-twitter'

# 全ページに共通するヘッダーの 1 つ。
readonly MIN_GITHUB_ICONS_PER_PAGE=1
# ヘッダーの 1 つと、トップの本文の 1 つ。
readonly MIN_GITHUB_ICONS_ON_TOP=2
# トップの本文の 1 つと、ページ下部の問い合わせ先の 1 つ。
readonly MIN_X_ICONS_ON_TOP=2

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly SCRIPT_DIR REPO_ROOT

readonly OUTPUT_DIR="${REPO_ROOT}/frontend/.output/public"
readonly TOP_PAGE="${OUTPUT_DIR}/index.html"

if [[ ! -d "${OUTPUT_DIR}" ]]; then
  echo "assert-icons-rendered: output directory not found: ${OUTPUT_DIR}" >&2
  echo "  Run 'npm --prefix frontend run generate' first." >&2
  exit "${EXIT_MISSING}"
fi

# HTML が 1 つも無い場合も、ここで失敗する。
if [[ ! -f "${TOP_PAGE}" ]]; then
  echo "assert-icons-rendered: top page not found: ${TOP_PAGE}" >&2
  exit "${EXIT_MISSING}"
fi

missing=0

check_icon() {
  local file="$1"
  local icon="$2"
  local min_count="$3"
  local count
  # grep は 1 件も無いと 0 以外で終わる。|| true が無いと、残りのページを
  # 調べる前に set -e でスクリプトが終了する。
  # 生成した HTML は 1 行に複数の <svg> が並ぶので、行数を数える grep -c は使えない。
  count="$({ grep -o -- "<svg[^>]* data-icon=\"${icon}\"" "${file}" || true; } | wc -l | tr -d '[:space:]')"
  if [[ "${count}" -lt "${min_count}" ]]; then
    echo "assert-icons-rendered: ${file} has ${count} '${icon}' icon(s), expected at least ${min_count}" >&2
    missing=1
  fi
}

# 200.html と 404.html は、ページの中身を持たない予備のファイルなので除く。
# 同じ名前の記事まで外さないように、ファイル名ではなくパスで指定する。
while IFS= read -r -d '' file; do
  if [[ "${file}" == "${TOP_PAGE}" ]]; then
    check_icon "${file}" "${GITHUB_ICON}" "${MIN_GITHUB_ICONS_ON_TOP}"
    check_icon "${file}" "${X_ICON}" "${MIN_X_ICONS_ON_TOP}"
  else
    check_icon "${file}" "${GITHUB_ICON}" "${MIN_GITHUB_ICONS_PER_PAGE}"
  fi
done < <(find "${OUTPUT_DIR}" -type f -name '*.html' \
  ! -path "${OUTPUT_DIR}/200.html" ! -path "${OUTPUT_DIR}/404.html" -print0)

if [[ "${missing}" -ne 0 ]]; then
  exit "${EXIT_MISSING}"
fi

echo "OK: icons are rendered in output"
exit "${EXIT_OK}"
