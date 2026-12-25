import * as cheerio from 'cheerio'
import {
  HTML_EMBED_MAX_BYTES,
  HTML_EMBED_MAX_KILOBYTES,
} from '../../constants/zenn-embed'

/** Zenn の埋め込みが取り除く要素と同じにする。 */
const REMOVED_ELEMENTS = [
  'script',
  'meta',
  'base',
  'link',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'portal',
  'template',
  'noscript',
  'noembed',
  'noframes',
  'xmp',
  'plaintext',
  'mglyph',
  'malignmark',
  'form',
  'button',
  'textarea',
  'select',
  'option',
  'optgroup',
  'datalist',
].join(',')

const KEPT_INPUT_TYPES: readonly string[] = ['checkbox', 'radio']
const LIGHT_THEME = 'light'

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml'
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const MATHML_NAMESPACE = 'http://www.w3.org/1998/Math/MathML'

const MAX_STRIP_ITERATIONS = 5

const URL_ATTRIBUTES = ['src', 'href', 'poster', 'background'] as const
const SRCSET_SEPARATOR = /\s+(?:[\d.]+[wxh])?\s*(?:,\s*|$)|\s+/
const USABLE_URL = /^(?:#|data:image\/)/i
const SHOWN_URL_MAX_LENGTH = 100

const CSS_STRING = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/.source
const CSS_URL = `\\burl\\(\\s*(?:(?<quoted>${CSS_STRING})|(?<bare>[^)]*?))\\s*\\)`

/**
 * コメント、文字列、`@namespace` にも一致させ、その中の url() と @import を
 * 読み飛ばす。
 */
const CSS_TOKEN = new RegExp(
  [
    String.raw`\/\*[\s\S]*?\*\/`,
    String.raw`@namespace\b[^;]*`,
    String.raw`(?<import>@import\b[^;]*)`,
    String.raw`image-set\((?<imageSet>(?:${CSS_STRING}|\([^()]*\)|[^()"'])*)\)`,
    CSS_URL,
    CSS_STRING,
  ].join('|'),
  'gi',
)
const IMAGE_SET_TOKEN = new RegExp(
  String.raw`type\([^)]*\)|${CSS_URL}|(?<string>${CSS_STRING})`,
  'gi',
)

const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  'img-src data:',
  "style-src 'unsafe-inline'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

// position を付けないと、絶対配置だけで作った図の高さを body から測れない。
const BASE_STYLE =
  'body{position:relative;margin:0;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Kaku Gothic ProN","Hiragino Sans",Meiryo,sans-serif}'

/**
 * `html-embed` に書いた HTML から、iframe の srcdoc に入れる文書を作る。
 *
 * 使えない要素と属性は取り除く。画像の URL のように、取り除くと図が崩れるものは
 * エラーにする。
 */
export function buildHtmlEmbedDocument(source: string): string {
  const html = source.trim()
  assertSize(html)
  const body = stripUntilStable(html)
  assertSize(body)
  assertUsableUrls(body)
  return [
    '<!DOCTYPE html>',
    `<html lang="ja" data-theme="${LIGHT_THEME}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}">`,
    `<style>${BASE_STYLE}</style>`,
    '</head>',
    `<body>${body}</body>`,
    '</html>',
  ].join('')
}

function assertSize(html: string): void {
  if (new TextEncoder().encode(html).length > HTML_EMBED_MAX_BYTES) {
    throw new Error(`1 つの大きさは ${HTML_EMBED_MAX_KILOBYTES}KB までです。`)
  }
}

/**
 * 1 回では終えない。取り除いた結果を文字列に戻すと、ブラウザが別の木として
 * 解析し、取り除いたはずの要素が現れることがある。
 */
function stripUntilStable(html: string): string {
  let current = html
  for (let count = 0; count < MAX_STRIP_ITERATIONS; count += 1) {
    const next = strip(current)
    if (next === current) {
      return next
    }
    current = next
  }
  throw new Error('解析できない HTML です。タグの閉じ忘れや入れ子を確かめてください。')
}

function parseBody(html: string): cheerio.CheerioAPI {
  return cheerio.load(`<!DOCTYPE html>${html}`)
}

function strip(html: string): string {
  const $ = parseBody(html)
  $(REMOVED_ELEMENTS).remove()
  $.root().find('*').each((_, element) => {
    const { attribs, namespace } = element
    if (isRemovedByAttribute(element.name, attribs, namespace)) {
      $(element).remove()
      return
    }
    for (const name of Object.keys(attribs)) {
      if (
        /^on/i.test(name)
        || name === 'contenteditable'
        || (name === 'href' && isLink(element.name, namespace))
      ) {
        $(element).removeAttr(name)
      }
    }
  })
  return ($('head').html() ?? '') + ($('body').html() ?? '')
}

function isRemovedByAttribute(
  tagName: string,
  attribs: Record<string, string>,
  namespace: string | undefined,
): boolean {
  switch (tagName) {
    case 'input':
      return (
        namespace !== HTML_NAMESPACE
        || !KEPT_INPUT_TYPES.includes((attribs.type ?? '').toLowerCase())
      )
    case 'style': {
      const theme = attribs['data-theme']
      return theme !== undefined && theme.trim().toLowerCase() !== LIGHT_THEME
    }
    case 'set':
    case 'animate':
      return /^\s*(?:xlink:)?href\s*$/i.test(attribs.attributeName ?? '')
    default:
      return false
  }
}

function isLink(tagName: string, namespace: string | undefined): boolean {
  return (
    tagName === 'a' || tagName === 'area' || namespace === MATHML_NAMESPACE
  )
}

function assertUsableUrls(html: string): void {
  const $ = parseBody(html)
  $.root().find('*').each((_, element) => {
    const { attribs, namespace } = element
    const css
      = element.name === 'style' ? $(element).text() : (attribs.style ?? '')
    const urls = [
      ...URL_ATTRIBUTES.flatMap((name) => attribs[name] ?? []),
      ...(attribs.srcset ?? '')
        .split(SRCSET_SEPARATOR)
        .filter((url) => url !== ''),
      ...cssUrls(css),
      ...(namespace === SVG_NAMESPACE
        ? Object.values(attribs).flatMap(cssUrls)
        : []),
    ]
    const unusable = urls.find((url) => !USABLE_URL.test(url.trim()))
    if (unusable !== undefined) {
      throw new Error(
        `使えない URL があります: ${unusable.slice(0, SHOWN_URL_MAX_LENGTH)}\n`
        + 'Zenn で表示できないため、画像は data:image/ の URL で書いてください。外部の CSS とフォントは使えません。',
      )
    }
  })
}

function cssUrls(css: string): string[] {
  return [...css.matchAll(CSS_TOKEN)].flatMap(({ groups = {} }) =>
    groups.imageSet === undefined
      ? groups.import ?? urlOf(groups)
      : [...groups.imageSet.matchAll(IMAGE_SET_TOKEN)].flatMap((match) =>
          urlOf(match.groups ?? {}),
        ),
  )
}

function urlOf(groups: Record<string, string | undefined>): string | [] {
  const quoted = groups.quoted ?? groups.string
  return quoted?.slice(1, -1) ?? groups.bare ?? []
}
