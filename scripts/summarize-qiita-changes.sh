#!/bin/bash
#
# summarize-qiita-changes.sh
#
# 指定したコミットと、生成後の public/ を比べ、マージすると Qiita で更新される
# 記事と、Qiita への投稿が止まる記事の一覧を Markdown で標準出力に書く。
#
# 新しい記事も一覧に出すため、public/ を git のインデックスに追加する。
#
# Usage:
#   npm run generate
#   bash scripts/summarize-qiita-changes.sh <比較元のコミット>

set -euo pipefail

readonly EXIT_OK=0

readonly BASE_COMMIT="${1:?usage: summarize-qiita-changes.sh <base-commit>}"

# 本文にある同じ行を設定と取り違えないように、frontmatter だけを調べる。
is_publish_suspended() {
  awk '
    $0 == "---" { if (in_frontmatter) exit; in_frontmatter = 1 }
    in_frontmatter && $0 == "ignorePublish: true" { found = 1 }
    END { exit !found }
  ' "$1"
}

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
  if [[ "${status}" == "D" ]]; then
    label="削除（Qiita の記事は残る）"
  elif is_publish_suspended "${file}"; then
    label="投稿停止（Qiita の記事は公開のまま）"
  elif [[ "${status}" == "A" ]]; then
    label="新規"
  else
    label="更新"
  fi
  echo "| ${label} | \`${file}\` |"
done <<<"${changes}"
