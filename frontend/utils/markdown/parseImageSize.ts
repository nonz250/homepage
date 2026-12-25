/**
 * Zenn の `![代替テキスト](URL =250x)` を、幅を持つ画像のノードに変える。
 *
 * Markdown の仕様では画像にならない書き方なので、`/images/` の画像は 1 つの
 * `text` として届く。
 *
 * サイトと Qiita 用の記事の生成の両方が使う。npm のパッケージは、型だけを
 * import する。Qiita 用の生成を実行する CI は、`frontend/` の依存を
 * インストールしない。
 */
import type { Image, Text } from 'mdast'

export const INVALID_IMAGE_WIDTH_ERROR_PREFIX =
  '[parseImageSize] invalid image width:'

const SIZED_IMAGE_PATTERN =
  /!\[(?<alt>[^[\]]*)\]\((?<url>[^\s()<>]+)\s+=(?<size>[^)]*)\)/g

const VALID_SIZE_PATTERN = /^(?<width>[1-9]\d*)x$/

// 対象を `/images/` に限らないと、`a[i](x =1)` のような普通の文章もエラーになる。
const UNREADABLE_IMAGE_PATTERN = /\]\(\s*<?\/images\/(?:[^)]*\s=[^)]*\)?|[^\s)]*$)/

export function parseImageSize(value: string): (Text | Image)[] {
  const nodes: (Text | Image)[] = []
  let textStart = 0
  for (const match of value.matchAll(SIZED_IMAGE_PATTERN)) {
    const [source] = match
    const { alt = '', url = '', size = '' } = match.groups ?? {}
    const width = size.match(VALID_SIZE_PATTERN)?.groups?.width
    if (width === undefined) {
      throw invalidImageWidthError(source)
    }
    nodes.push(...toTextNodes(value.slice(textStart, match.index)), {
      type: 'image',
      url,
      alt,
      data: { hProperties: { width } },
    })
    textStart = match.index + source.length
  }
  nodes.push(...toTextNodes(value.slice(textStart)))
  return nodes
}

function toTextNodes(value: string): Text[] {
  const unreadable = value.match(UNREADABLE_IMAGE_PATTERN)
  if (unreadable !== null) {
    throw invalidImageWidthError(unreadable[0])
  }
  return value === '' ? [] : [{ type: 'text', value }]
}

export function invalidImageWidthError(source: string): Error {
  return new Error(
    `${INVALID_IMAGE_WIDTH_ERROR_PREFIX} ${source} ` +
      '(幅は ![代替テキスト](/images/sample.png =250x) のように 1 以上の整数で書く。' +
      '( の直後に空白と改行を入れない。' +
      '代替テキストの装飾と [ ]、画像の題名、_ で挟んだ画像のパスは、幅と一緒に使えない)',
  )
}
