import type { Image } from 'mdast'
import { defaultHandlers, type Handle } from 'mdast-util-to-markdown'
import { escapeHtml } from './escapeHtml'

const HTML_FIRST_CHARACTER = '<'

/**
 * 幅を持つ画像を `<img>` で出力する、remark-stringify の image ハンドラ。
 *
 * image を先に html ノードへ置き換える方法は採らない。html ノードの直前の改行は
 * 空白に変わり、`:::note info` と画像が同じ行になって Qiita のメッセージが崩れる。
 */
export const stringifyImage: Handle & { peek: Handle } = (
  node: Image,
  parent,
  state,
  info,
) => {
  const width = getWidth(node)
  if (width === undefined) {
    return defaultHandlers.image(node, parent, state, info)
  }
  // <img> だけの行を出すと、次の空行までが HTML として扱われ、次の行の
  // キャプションが斜体にならない。
  return (
    `<span><img src="${escapeHtml(node.url)}"` +
    ` alt="${escapeHtml(node.alt ?? '')}" width="${width}"></span>`
  )
}

stringifyImage.peek = (node: Image) =>
  getWidth(node) === undefined
    ? defaultHandlers.image.peek()
    : HTML_FIRST_CHARACTER

function getWidth(node: Image): string | undefined {
  const data: { hProperties?: { width?: string } } | undefined = node.data
  return data?.hProperties?.width
}
