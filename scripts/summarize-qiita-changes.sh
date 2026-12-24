#!/bin/bash
#
# summarize-qiita-changes.sh
#
# 指定したコミットと、生成後の public/ を比べ、マージすると Qiita で更新される
# 記事の一覧を Markdown で標準出力に書く。
#
# 新しい記事も一覧に出すため、public/ を git のインデックスに追加する。
#
# Usage:
#   npm run generate
#   bash scripts/summarize-qiita-changes.sh <比較元のコミット>

set -euo pipefail

readonly EXIT_OK=0

readonly BASE_COMMIT="${1:?usage: summarize-qiita-changes.sh <base-commit>}"

git add -A -- public

# 変数で受けるのは、git diff の失敗を「変更なし」と取り違えないためである。
# プロセス置換で直接読むと、git diff の終了コードが捨てられる。
changes=$(git diff --cached --no-renames --name-status "${BASE_COMMIT}" -- 'public/*.md')

echo "## 更新される Qiita の記事"
echo

if [[ -z "${changes}" ]]; then
  echo "更新される Qiita の記事はありません。"
  exit "${EXIT_OK}"
fi

echo "| 種別 | ファイル |"
echo "| --- | --- |"
while IFS=$'\t' read -r status file; do
  case "${status}" in
    A) label="新規" ;;
    D) label="削除（Qiita の記事は残る）" ;;
    *) label="更新" ;;
  esac
  echo "| ${label} | \`${file}\` |"
done <<<"${changes}"
