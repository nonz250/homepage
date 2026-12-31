/**
 * 渡された Markdown のうち、コードブロックの外に `<script` がある行を、
 * `grep -n -H` と同じ形式で出力する。`grep-forbidden-patterns.sh` から使う。
 *
 * 行頭の ``` を数えて判定しないのは、HTML ブロックの中の ``` のように、
 * コードブロックにならないものがあり、後ろの本文の `<script>` を見逃すため。
 *
 * 箇条書きや引用の中のコードブロックは除外せず、これまでどおり検査する。
 *
 * コードブロックか HTML に `:::` で始まる行がある記事では、コードブロックの範囲が
 * Qiita と remark-parse で食い違うことがあるため、どのコードブロックも除外しない。
 */
import { readFileSync } from 'node:fs'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'

const SCRIPT_TAG_PATTERN = /<script[\s>]/
const LINE_BREAK_PATTERN = /\r\n|\r|\n/
const FENCE_PATTERN = /^(?:`{3}|~{3})/
const CONTAINER_FENCE_PATTERN = /^\s*:{3}/m

const parser = unified().use(remarkParse)

function findCodeLineNumbers(markdown) {
  const lineNumbers = new Set()
  const tree = parser.parse(markdown)
  let hasContainerFence = false
  visit(tree, ['code', 'html'], ({ position }) => {
    const source = markdown.slice(position.start.offset, position.end.offset)
    hasContainerFence ||= CONTAINER_FENCE_PATTERN.test(source)
  })
  if (hasContainerFence) {
    return lineNumbers
  }
  for (const { type, position } of tree.children) {
    if (
      type !== 'code' ||
      !FENCE_PATTERN.test(markdown.slice(position.start.offset))
    ) {
      continue
    }
    // 開始行のファイル名は、コードではなく見出しとして表示されるため、除外しない。
    for (let line = position.start.line + 1; line <= position.end.line; line++) {
      lineNumbers.add(line)
    }
  }
  return lineNumbers
}

for (const path of process.argv.slice(2)) {
  const markdown = readFileSync(path, 'utf8')
  const codeLineNumbers = findCodeLineNumbers(markdown)
  markdown.split(LINE_BREAK_PATTERN).forEach((text, index) => {
    const lineNumber = index + 1
    if (!codeLineNumbers.has(lineNumber) && SCRIPT_TAG_PATTERN.test(text)) {
      console.log(`${path}:${lineNumber}:${text}`)
    }
  })
}
