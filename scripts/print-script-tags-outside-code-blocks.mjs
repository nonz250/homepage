/**
 * 渡された Markdown のうち、コードブロックの外に `<script` がある行を、
 * `grep -n -H` と同じ形式で出力する。`grep-forbidden-patterns.sh` から使う。
 *
 * 行頭の ``` を数えて判定しないのは、HTML ブロックの中の ``` のように、
 * コードブロックにならないものがあり、後ろの本文の `<script>` を見逃すため。
 *
 * 箇条書きや引用の中のコードブロックは除外せず、これまでどおり検査する。
 *
 * `:::` の囲みの中では、コードブロックか HTML の途中に `:::` の行があると、
 * Qiita と remark-parse でコードブロックの範囲が食い違う。食い違いは後ろの
 * コードブロックにも続くため、その行を含むコードブロックか HTML から後ろは、
 * コードブロックの中も除外しない。
 */
import { readFileSync } from 'node:fs'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { EXIT, visit } from 'unist-util-visit'

const SCRIPT_TAG_PATTERN = /<script[\s>]/
const LINE_BREAK_PATTERN = /\r\n|\r|\n/
const FENCE_PATTERN = /^(?:`{3}|~{3})/
const CONTAINER_FENCE_PATTERN = /^\s*:{3}/
/** 最後の行の `:::` では、後ろの範囲が食い違わない。 */
const CONTAINER_FENCE_BEFORE_LAST_LINE_PATTERN = /^\s*:{3}.*[\r\n]/m

const parser = unified().use(remarkParse)

function findCodeLineNumbers(markdown) {
  const lines = markdown.split(LINE_BREAK_PATTERN)
  const lineNumbers = new Set()
  const hasContainerBefore = (lineNumber) =>
    lines
      .slice(0, lineNumber - 1)
      .some(
        (text, index) =>
          !lineNumbers.has(index + 1) && CONTAINER_FENCE_PATTERN.test(text),
      )
  visit(parser.parse(markdown), ['code', 'html'], (node, _index, parent) => {
    const { start, end } = node.position
    const source = markdown.slice(start.offset, end.offset)
    if (
      CONTAINER_FENCE_BEFORE_LAST_LINE_PATTERN.test(source) &&
      hasContainerBefore(start.line)
    ) {
      return EXIT
    }
    if (
      parent.type !== 'root' ||
      node.type !== 'code' ||
      !FENCE_PATTERN.test(source)
    ) {
      return
    }
    // 開始行のファイル名は、コードではなく見出しとして表示されるため、除外しない。
    for (let line = start.line + 1; line <= end.line; line++) {
      lineNumbers.add(line)
    }
  })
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
