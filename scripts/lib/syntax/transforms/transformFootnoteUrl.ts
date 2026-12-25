import type { FootnoteDefinition, Root, Text } from 'mdast'
import type { Handle } from 'mdast-util-to-markdown'
import { SKIP, visit } from 'unist-util-visit'

/**
 * `[^名前]: 内容` の脚注で文に続けて書いた URL を、原稿の文字のまま出力する
 * mdast transform。
 *
 * そのまま remark-stringify に渡すと URL の `&` や、記号の隣の `_` の前に
 * `\` が入り、Qiita のリンク先が原稿と違うものになる。
 */

declare module 'mdast' {
  interface TextData {
    /** 記号の前に `\` を付けずに出力する */
    verbatim?: boolean
  }
}

/** `split` の結果に URL も残すため、全体を括弧で囲む。 */
const URL_PATTERN = /(https?:\/\/[!-;=-~]+)/i

export function transformFootnoteUrl(tree: Root, source: string): void {
  visit(tree, 'footnoteDefinition', (definition) => {
    // `^[内容]` の出力は変えない。transformInlineFootnote が `^[内容]` から作った
    // 脚注には、位置の情報が無い。
    if (definition.position !== undefined) {
      const { start, end } = definition.position
      keepUrls(definition, source.slice(start.offset, end.offset))
    }
  })
}

function keepUrls(definition: FootnoteDefinition, written: string): void {
  visit(definition, (node, index, parent) => {
    // 強調は `_` で囲んで出力するので、中の URL の `_` で強調が終わることがある。
    // リンクの文字は、`\` が付いてもリンク先が変わらない。
    if (node.type === 'emphasis' || node.type === 'link') {
      return SKIP
    }
    if (node.type !== 'text' || index === undefined || parent === undefined) {
      return
    }
    const nodes = splitByUrl(node, written)
    parent.children.splice(index, 1, ...nodes)
    return [SKIP, index + nodes.length]
  })
}

function splitByUrl(text: Text, written: string): Text[] {
  return text.value
    .split(URL_PATTERN)
    .filter((value) => value !== '')
    .map((value) => {
      // 原稿で記号に `\` が付いている URL は、`\` を付けずに出すと強調などに変わる。
      const verbatim = URL_PATTERN.test(value) && written.includes(value)
      return { type: 'text', value, data: { verbatim } }
    })
}

/** html ノードで出すと直前の改行が空白に変わるため、text のまま出力する。 */
const stringifyText: Handle = (text: Text, _parent, state, info) =>
  text.data?.verbatim ? text.value : state.safe(text.value, info)

export const footnoteUrlHandlers = { text: stringifyText }
