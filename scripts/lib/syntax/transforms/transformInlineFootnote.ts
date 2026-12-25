import type {
  FootnoteDefinition,
  FootnoteReference,
  PhrasingContent,
  Root,
} from 'mdast'
import type { Handle } from 'mdast-util-to-markdown'
import { SKIP, visit } from 'unist-util-visit'
import {
  createFootnoteNamer,
  takeInlineFootnoteContent,
} from '../../../../frontend/utils/markdown/inlineFootnote'

/**
 * 文の中に `^[内容]` と書く脚注を、Qiita が対応している `[^名前]` と
 * `[^名前]: 内容` の組に変える mdast transform。
 */

export interface TransformInlineFootnoteOptions {
  /** 原稿の本文。原稿にある脚注の名前と重ならない名前を作るために使う */
  readonly source: string
}

const COLON = ':'

export function transformInlineFootnote(
  tree: Root,
  { source }: TransformInlineFootnoteOptions,
): void {
  const nextName = createFootnoteNamer(source)
  // 入れ子の脚注は、末尾に足した内容を同じ走査がたどるときに変換する。
  visit(tree, 'inlineFootnote', (footnote, index, parent) => {
    if (parent === undefined || index === undefined) {
      return
    }
    const content = takeInlineFootnoteContent(footnote)
    const name = nextName()
    parent.children[index] = createReference(name)
    tree.children.push(createDefinition(name, content))
    return SKIP
  })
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
  _state,
  { after },
) => {
  const label = `[^${reference.identifier}]`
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
) => `[^${definition.identifier}]: ${state.containerFlow(definition, info)}`

export const footnoteHandlers = {
  footnoteDefinition: stringifyFootnoteDefinition,
  footnoteReference: Object.assign(stringifyFootnoteReference, {
    peek: peekFootnoteReference,
  }),
}
