import * as cheerio from 'cheerio'
import { describe, expect, it } from 'vitest'
import { buildHtmlEmbedDocument } from '../../../utils/markdown/buildHtmlEmbedDocument'

const MAX_BYTES = 51200
const JAPANESE_CHARACTER = 'あ'
const JAPANESE_CHARACTER_BYTES = 3

const LEADING_LINE_BREAKS = 10

const DATA_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
const EXTERNAL_IMAGE = 'https://external.example/a.png'

const parse = (html: string) => cheerio.load(buildHtmlEmbedDocument(html))
const bodyOf = (html: string) => parse(html)('body').html()

describe('buildHtmlEmbedDocument', () => {
  describe('document', () => {
    it('is a standards mode document in the light theme', () => {
      const document = buildHtmlEmbedDocument('<p>図</p>')

      expect(document).toMatch(/^<!DOCTYPE html>/)
      expect(parse('<p>図</p>')('html').attr('data-theme')).toBe('light')
    })

    it('has a CSP that allows only data: images and inline styles', () => {
      const csp = parse('')('meta[http-equiv="Content-Security-Policy"]')

      expect(csp.attr('content')?.split('; ')).toEqual([
        "default-src 'none'",
        'img-src data:',
        "style-src 'unsafe-inline'",
        "form-action 'none'",
        "base-uri 'none'",
      ])
    })

    it('has an empty body for an empty block', () => {
      expect(bodyOf('')).toBe('')
    })

    it('keeps the elements and styles for the figure', () => {
      const html =
        '<div class="flow" style="color: red">入力 → 出力</div><style>* > p { color: red }</style>'

      expect(bodyOf(html)).toBe(html)
    })

    it('keeps the styles written in <head>', () => {
      expect(
        bodyOf('<html><head><style>p { color: red }</style></head><body><p>図</p></body></html>'),
      ).toBe('<style>p { color: red }</style><p>図</p>')
    })
  })

  describe('HTML that changes when parsed again', () => {
    it('is converted until a browser parses it into the same elements', () => {
      expect(bodyOf('<a><table><a></table>')).toBe(
        '<a></a><a></a><table></table>',
      )
    })

    it('fails when it keeps changing', () => {
      // <pre> の直後の改行は、解析するたびに 1 つ消える。
      const html = `<pre>${'\n'.repeat(LEADING_LINE_BREAKS)}図</pre>`

      expect(() => buildHtmlEmbedDocument(html)).toThrow('解析できない HTML です')
    })
  })

  describe('removed content', () => {
    it.each([
      ['script', '<script>alert(1)</script>'],
      ['script in SVG', '<svg><script>alert(1)</script></svg>', '<svg></svg>'],
      ['iframe', '<iframe src="https://external.example/"></iframe>'],
      ['link', '<link rel="stylesheet" href="https://external.example/a.css">'],
      ['meta', '<meta http-equiv="refresh" content="0;url=https://external.example/">'],
      ['base', '<base href="https://external.example/">'],
      ['object', '<object data="https://external.example/"></object>'],
      ['form and its content', '<form><p>名前</p><input type="checkbox"></form>'],
      ['button', '<button>送信</button>'],
      ['textarea', '<textarea>本文</textarea>'],
      ['select', '<select><option>1</option></select>'],
      ['text input', '<input type="text">'],
      ['input without type', '<input>'],
      ['style for the dark theme', '<style data-theme="dark">p { color: white }</style>'],
    ])('removes %s', (_, html, rest = '') => {
      expect(bodyOf(`<p>図</p>${html}`)).toBe(`<p>図</p>${rest}`)
    })

    it.each([
      ['event handler', '<p onclick="alert(1)">図</p>', '<p>図</p>'],
      ['event handler in upper case', '<p ONCLICK="alert(1)">図</p>', '<p>図</p>'],
      ['event handler of SVG', '<svg onload="alert(1)"></svg>', '<svg></svg>'],
      ['link destination', '<a href="https://external.example/">文字</a>', '<a>文字</a>'],
      ['javascript: link', '<a href="javascript:alert(1)">文字</a>', '<a>文字</a>'],
      [
        'link destination in SVG',
        '<svg><a xlink:href="https://external.example/"><text>文字</text></a></svg>',
        '<svg><a><text>文字</text></a></svg>',
      ],
      [
        'animation that sets a link destination',
        '<svg><a><set attributeName="href" to="https://external.example/"></set></a></svg>',
        '<svg><a></a></svg>',
      ],
      ['contenteditable', '<p contenteditable="true">図</p>', '<p>図</p>'],
    ])('removes %s and keeps the element', (_, html, expected) => {
      expect(bodyOf(html)).toBe(expected)
    })
  })

  describe('kept content', () => {
    it.each([
      ['checkbox', '<input type="checkbox" id="toggle"><label for="toggle">開く</label>'],
      ['radio', '<input type="radio" name="tab">'],
      ['checkbox in upper case', '<input type="CHECKBOX">'],
      ['style for the light theme', '<style data-theme="light">p { color: red }</style>'],
      ['data: image', `<img src="${DATA_IMAGE}" alt="図">`],
      ['data: image in srcset', `<img srcset="${DATA_IMAGE} 1x, ${DATA_IMAGE} 2x">`],
      ['data: image in srcset without spaces after commas', `<img srcset="${DATA_IMAGE} 1x,${DATA_IMAGE} 2x">`],
      ['data: image in srcset without descriptors', `<img srcset="${DATA_IMAGE}">`],
      ['data: image in image-set()', `<style>p { background: image-set("${DATA_IMAGE}" 1x type("image/gif"), url(${DATA_IMAGE}) 2x) }</style>`],
      ['SVG namespace in CSS', '<style>@namespace svg url(http://www.w3.org/2000/svg);</style>'],
      ['data: image in CSS', `<style>p { background: url("${DATA_IMAGE}") }</style>`],
      ['reference in the document', '<svg><use href="#box"></use><rect fill="url(#red)"></rect></svg>'],
      ['URL in a sentence', `<p title="${EXTERNAL_IMAGE}">${EXTERNAL_IMAGE}</p>`],
      ['URL in a CSS string', `<style>p::before { content: "url(${EXTERNAL_IMAGE})" }</style>`],
      ['URL in a CSS comment', `<style>/* url(${EXTERNAL_IMAGE}) @import */</style>`],
    ])('keeps %s', (_, html) => {
      expect(bodyOf(html)).toBe(html)
    })
  })

  describe('URLs that Zenn does not display', () => {
    it.each([
      ['img', `<img src="${EXTERNAL_IMAGE}">`, EXTERNAL_IMAGE],
      ['img without a scheme', '<img src="//external.example/a.png">', '//external.example/a.png'],
      ['image of the site', '<img src="/images/sample/a.png">', '/images/sample/a.png'],
      ['relative path', '<img src="a.png">', 'a.png'],
      ['srcset', `<img srcset="${DATA_IMAGE} 1x, ${EXTERNAL_IMAGE} 2x">`, EXTERNAL_IMAGE],
      ['srcset without spaces after commas', `<img srcset="${DATA_IMAGE} 1x,${EXTERNAL_IMAGE} 2x">`, EXTERNAL_IMAGE],
      ['image-set()', `<style>p { background: image-set("${DATA_IMAGE}" 1x, "${EXTERNAL_IMAGE}" 2x) }</style>`, EXTERNAL_IMAGE],
      ['url() in image-set()', `<style>p { background: -webkit-image-set(url(${EXTERNAL_IMAGE}) 1x) }</style>`, EXTERNAL_IMAGE],
      ['SVG image', `<svg><image href="${EXTERNAL_IMAGE}" /></svg>`, EXTERNAL_IMAGE],
      ['SVG attribute', `<svg><rect fill="url(${EXTERNAL_IMAGE})" /></svg>`, EXTERNAL_IMAGE],
      ['video poster', `<video poster="${EXTERNAL_IMAGE}"></video>`, EXTERNAL_IMAGE],
      ['style element', `<style>p { background: url(${EXTERNAL_IMAGE}) }</style>`, EXTERNAL_IMAGE],
      ['quoted URL', `<style>p { background: URL( '${EXTERNAL_IMAGE}' ) }</style>`, EXTERNAL_IMAGE],
      ['style attribute', `<p style="background: url(${EXTERNAL_IMAGE})">図</p>`, EXTERNAL_IMAGE],
      ['data: font', '<style>@font-face { src: url(data:font/woff2;base64,AA) }</style>', 'data:font/woff2;base64,AA'],
      ['@import', '<style>@import "https://external.example/a.css";</style>', '@import "https://external.example/a.css"'],
    ])('fails for %s and shows what is not allowed', (_, html, shown) => {
      expect(() => buildHtmlEmbedDocument(html)).toThrow(`使えない URL があります: ${shown}`)
    })
  })

  describe('size limit', () => {
    const paragraphOf = (bytes: number) =>
      `<p>${'a'.repeat(bytes - '<p></p>'.length)}</p>`

    it('accepts exactly 50KB', () => {
      const html = paragraphOf(MAX_BYTES)

      expect(bodyOf(html)).toBe(html)
    })

    it('fails for one byte over 50KB and shows the limit', () => {
      expect(() => buildHtmlEmbedDocument(paragraphOf(MAX_BYTES + 1))).toThrow('50KB')
    })

    it('counts Japanese in bytes, not in characters', () => {
      const count = Math.ceil(MAX_BYTES / JAPANESE_CHARACTER_BYTES)

      expect(() => buildHtmlEmbedDocument(JAPANESE_CHARACTER.repeat(count))).toThrow('50KB')
    })

    it('fails when the closing tags added by the parser exceed 50KB', () => {
      const html = '<p>'.repeat(Math.floor(MAX_BYTES / '<p></p>'.length) + 1)

      expect(() => buildHtmlEmbedDocument(html)).toThrow('50KB')
    })
  })
})
