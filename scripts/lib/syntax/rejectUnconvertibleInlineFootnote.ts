import type { Nodes, Root } from 'mdast'
import { SKIP, visit } from 'unist-util-visit'
import {
  createInlineFootnoteError,
  type InlineFootnote,
} from '../../../frontend/utils/markdown/inlineFootnote'

/**
 * Qiita の脚注に変換すると表示が崩れる `^[内容]` を検出し、throw する mdast
 * transform。
 *
 * 原稿の中の位置で判定するため、位置の情報を持たないノードを作る transform より
 * 先に適用する。
 */

export interface RejectUnconvertibleInlineFootnoteOptions {
  /** 解析した原稿の本文 */
  readonly source: string
}

interface Range {
  readonly start: number
  readonly end: number
}

/**
 * `$` の組は 1 行の中だけで探す。生成が `$` の数式を変換するのも 1 行の中だけで、
 * 行をまたぐ `$` に挟まれた脚注は変換しても崩れないため。
 */
const MATH_PATTERN =
  /(?<![\\$])(?:\$\$(?!\$)[\s\S]+?\$\$|\$(?![$`])(?:[^$\n\\]|\\.)+?\$)/g
const CODE_PATTERN = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g
const INLINE_FOOTNOTE_PATTERN = /(?<!\\)\^\[[^\]]*\]/
const FOOTNOTE_IDENTIFIER_PREFIX = '^'
const NON_LINE_ENDING_PATTERN = /[^\r\n]/g
const MASK = ' '

export function rejectUnconvertibleInlineFootnote(
  tree: Root,
  { source }: RejectUnconvertibleInlineFootnoteOptions,
): void {
  rejectInDefinition(tree, source)
  visit(tree, ['paragraph', 'heading'], (block) => {
    const footnotes = listOutermostFootnotes(block)
    if (footnotes.length > 0) {
      rejectInMath(footnotes, maskExceptText(block, source), rangeOf(block))
    }
  })
}

/**
 * remark-parse は、内容に空白の無い `[^1]: 内容` の行をリンクの定義として読む。
 * 内容の中の `^[ ]` は構文木に現れず、変換されずに投稿される。
 */
function rejectInDefinition(tree: Root, source: string): void {
  visit(tree, 'definition', (definition) => {
    if (!definition.identifier.startsWith(FOOTNOTE_IDENTIFIER_PREFIX)) {
      return
    }
    const { start, end } = rangeOf(definition)
    const text = source.slice(start, end).replace(CODE_PATTERN, '')
    if (INLINE_FOOTNOTE_PATTERN.test(text)) {
      throw createInlineFootnoteError(
        definition,
        '[^名前] の脚注の内容に書いた ^[ ] は、Qiita の脚注に変換できません。',
      )
    }
  })
}

/**
 * remark-parse は `$` の数式を知らず、数式の中の `^[ ]` も脚注として読む。
 * サイトの字句解析と結果をそろえるため、数式と脚注のうち先に始まるほうを優先する。
 */
function rejectInMath(
  footnotes: readonly InlineFootnote[],
  text: string,
  { start, end }: Range,
): void {
  let position = start
  for (const footnote of footnotes) {
    const range = rangeOf(footnote)
    let math = findMath(text, { start: position, end })
    while (math !== undefined && math.end <= range.start) {
      position = math.end
      math = findMath(text, { start: position, end })
    }
    if (math !== undefined && math.start < range.start) {
      throw createInlineFootnoteError(
        footnote,
        '$ で囲んだ中の ^[ ] は、Qiita の脚注に変換できません。数式の上付き文字は ^{[2]} のように書きます。金額は $ を使わずに「5 ドル」のように書きます。',
      )
    }
    rejectInMath(listOutermostFootnotes(footnote), text, range)
    position = range.end
  }
}

function findMath(text: string, { start, end }: Range): Range | undefined {
  MATH_PATTERN.lastIndex = start
  const match = MATH_PATTERN.exec(text)
  if (match === null) {
    return undefined
  }
  const math = { start: match.index, end: match.index + match[0].length }
  return math.end <= end ? math : undefined
}

/**
 * コードや URL の中の `$` を数式の記号と間違えないように、文章以外を、文字の
 * 位置を保ったまま消す。
 */
function maskExceptText(block: Nodes, source: string): string {
  let text = mask(source)
  visit(block, 'text', (node) => {
    const { start, end } = rangeOf(node)
    text = text.slice(0, start) + source.slice(start, end) + text.slice(end)
  })
  return text
}

function mask(value: string): string {
  return value.replace(NON_LINE_ENDING_PATTERN, MASK)
}

function listOutermostFootnotes(parent: Nodes): InlineFootnote[] {
  const footnotes: InlineFootnote[] = []
  visit(parent, 'inlineFootnote', (footnote: InlineFootnote) => {
    if (footnote === parent) {
      return
    }
    footnotes.push(footnote)
    return SKIP
  })
  return footnotes
}

function rangeOf(node: Pick<Nodes, 'position'>): Range {
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  if (start === undefined || end === undefined) {
    throw new Error('[rejectUnconvertibleInlineFootnote] 位置の情報がありません。')
  }
  return { start, end }
}
