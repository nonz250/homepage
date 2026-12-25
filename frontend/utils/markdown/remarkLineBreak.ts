/**
 * 段落の中の改行を `break` ノードに変える remark プラグイン。
 *
 * `remark-breaks` は使わない。`@[card]` などの埋め込みを前後の行との間に
 * 空行なしで書くと、埋め込みの前後の段落に余分な `<br>` が残るため。
 */
import { SKIP, visit } from 'unist-util-visit'
import type { Break, Paragraph, Root, Text } from 'mdast'

const LINE_ENDING_PATTERN = /\r\n|\r|\n/
const LEADING_LINE_ENDINGS_PATTERN = /^[\r\n]+/
const TRAILING_LINE_ENDINGS_PATTERN = /[\r\n]+$/

const REPLACED_NODE_COUNT = 1

export default function remarkLineBreak() {
  return (tree: Root): void => {
    visit(tree, 'paragraph', (paragraph: Paragraph) => {
      trimEdgeLineEndings(paragraph)
      replaceLineEndings(paragraph)
    })
  }
}

function trimEdgeLineEndings(paragraph: Paragraph): void {
  const [first] = paragraph.children
  if (first?.type === 'text') {
    first.value = first.value.replace(LEADING_LINE_ENDINGS_PATTERN, '')
  }
  const last = paragraph.children.at(-1)
  if (last?.type === 'text') {
    last.value = last.value.replace(TRAILING_LINE_ENDINGS_PATTERN, '')
  }
}

function replaceLineEndings(paragraph: Paragraph): void {
  visit(paragraph, 'text', (node: Text, index, parent) => {
    if (parent === undefined || index === undefined) {
      return
    }
    const replacement = splitByLineEnding(node.value)
    parent.children.splice(index, REPLACED_NODE_COUNT, ...replacement)
    return [SKIP, index + replacement.length]
  })
}

function splitByLineEnding(value: string): (Text | Break)[] {
  const lines = value.split(LINE_ENDING_PATTERN)
  const lastLine = lines.pop() ?? ''
  return [
    // 改行を消すと、改行の直後がインラインコードやリンクのときに、本文から
    // 作られる description で前後の語がつながる。
    ...lines.flatMap((line): (Text | Break)[] => [
      { type: 'text', value: `${line}\n` },
      { type: 'break' },
    ]),
    { type: 'text', value: lastLine },
  ]
}
