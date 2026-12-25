import type {
  FootnoteDefinition,
  FootnoteReference,
  PhrasingContent,
  Root,
} from 'mdast'
import type { Handle, Map } from 'mdast-util-to-markdown'
import { SKIP, visit } from 'unist-util-visit'
import {
  createFootnoteNamer,
  takeInlineFootnoteContent,
} from '../../../../frontend/utils/markdown/inlineFootnote'

/**
 * 文の中に `^[内容]` と書く脚注を、Qiita が対応している `[^名前]` と
 * `[^名前]: 内容` の組に変える mdast transform。原稿に `[^名前]` の組で書いた脚注は、
 * 内容の先頭の打ち消し線だけを直す。
 */

export interface TransformInlineFootnoteOptions {
  /** 原稿の本文。原稿にある脚注の名前と重ならない名前を作るために使う */
  readonly source: string
}

const COLON = ':'
const BLOCK_INDENT = '    '
const CONTAINER_END = '\n:::'
const INDENTED_CONTAINER_END_PATTERN = /\n +:::$/
/** 3 つ以上並ぶ `~` は、そのまま出すとコードブロックの始まりと読まれる。 */
const LEADING_STRIKETHROUGH_PATTERN = /^~{1,2}(?!~)/

export function transformInlineFootnote(
  tree: Root,
  { source }: TransformInlineFootnoteOptions,
): void {
  visit(tree, 'footnoteDefinition', ({ children: [first] }) => {
    if (first?.type === 'paragraph') {
      first.children = keepLeadingStrikethrough(first.children, source)
    }
  })
  const nextName = createFootnoteNamer(source)
  // 入れ子の脚注は、末尾に足した内容を同じ走査がたどるときに変換する。
  visit(tree, 'inlineFootnote', (footnote, index, parent) => {
    if (parent === undefined || index === undefined) {
      return
    }
    const content = keepLeadingStrikethrough(
      takeInlineFootnoteContent(footnote),
      source,
    )
    const name = nextName()
    parent.children[index] = createReference(name)
    tree.children.push(createDefinition(name, content))
    return SKIP
  })
}

/**
 * remark-stringify は行の先頭の `~` に `\` を付け、打ち消し線を無効にする。
 * 原稿に `\~` と書いてあれば `\` が要るので、原稿の文字を見て区別する。
 */
function keepLeadingStrikethrough(
  content: PhrasingContent[],
  source: string,
): PhrasingContent[] {
  const [first, ...rest] = content
  if (first?.type !== 'text') {
    return content
  }
  const written = source.slice(first.position?.start.offset).trimStart()
  const [marker] = LEADING_STRIKETHROUGH_PATTERN.exec(written) ?? []
  if (marker === undefined) {
    return content
  }
  return [
    { type: 'html', value: marker },
    { ...first, value: first.value.slice(marker.length) },
    ...rest,
  ]
}

function createReference(name: string): FootnoteReference {
  return { type: 'footnoteReference', identifier: name, label: name }
}

function createDefinition(
  name: string,
  content: PhrasingContent[],
): FootnoteDefinition {
  return {
    type: 'footnoteDefinition',
    identifier: name,
    label: name,
    children: [{ type: 'paragraph', children: content }],
  }
}

/**
 * 脚注の番号を書き出す remark-stringify のハンドラ。
 *
 * text ノードにすると `[` の前に `\` が付き、html ノードにすると直前の改行が
 * 空白に変わるため、専用のハンドラで出す。
 */
const stringifyFootnoteReference: Handle = (
  reference: FootnoteReference,
  _parent,
  state,
  { after },
) => {
  // identifier は小文字に変わっているので使わない。
  const label = `[^${state.associationId(reference)}]`
  // 行の先頭にあると、後ろに `:` が続く番号は、脚注の内容の行として読まれる。
  return after === COLON ? `${label}\\` : label
}

/** `[` を返すと、番号の直前の `!` に `\` が付く。 */
const peekFootnoteReference = (): string => '^'

/**
 * 脚注の内容を書き出す remark-stringify のハンドラ。
 *
 * `[^名前]: ` を html ノードにして段落に入れると、内容の先頭の `- ` や `# ` に
 * `\` が付かず、Qiita で箇条書きや見出しになる。
 */
const stringifyFootnoteDefinition: Handle = (
  definition: FootnoteDefinition,
  _parent,
  state,
  info,
) => {
  const content = state.containerFlow(definition, info)
  // `:::message` の最後に書いた脚注は、閉じる `:::` の行まで内容として読まれる。
  // `:::` を字下げすると、メッセージが閉じない。
  const body = isSingleParagraph(definition)
    ? content
    : state
        .indentLines(content, indentContinuationLine)
        .replace(INDENTED_CONTAINER_END_PATTERN, CONTAINER_END)
  return `[^${state.associationId(definition)}]: ${body}`
}

function isSingleParagraph({ children }: FootnoteDefinition): boolean {
  return children.length === 1 && children[0]?.type === 'paragraph'
}

const indentContinuationLine: Map = (line, index, blank) =>
  index === 0 || blank ? line : `${BLOCK_INDENT}${line}`

export const footnoteHandlers = {
  footnoteDefinition: stringifyFootnoteDefinition,
  footnoteReference: Object.assign(stringifyFootnoteReference, {
    peek: peekFootnoteReference,
  }),
}
