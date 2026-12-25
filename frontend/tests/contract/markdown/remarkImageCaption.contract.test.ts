import { describe, expect, it } from 'vitest'
import { normalizeMetaContent } from '../../../utils/seo/normalizeMetaContent'
import { parseArticleMarkdown } from '../../support/parseArticleMarkdown'

/**
 * 画像のキャプションの契約テスト。
 *
 * 改行の変換まで含めて確かめるため、サイトと同じ順でプラグインを渡した
 * パーサーを使う。
 */

type ParsedNode = Awaited<
  ReturnType<typeof parseArticleMarkdown>
>['body']['children'][number]

const IMAGE = '![](/images/sample/a.png)'
const SIZED_IMAGE = '![](/images/sample/a.png =250x)'
const LINKED_IMAGE = `[${IMAGE}](https://example.com/)`
const LINKED_SIZED_IMAGE = `[${SIZED_IMAGE}](https://example.com/)`

const FIGURE = '<figure><img><figcaption>説明</figcaption></figure>'
const LINKED_FIGURE =
  '<figure><a><img></a><figcaption>説明</figcaption></figure>'

/** 画面に出ない改行文字と属性を除き、要素の並びと文章だけを文字列にする。 */
function toOutline(nodes: readonly ParsedNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.value.replaceAll('\n', '')
      }
      if (node.type !== 'element') {
        return ''
      }
      if (node.tag === 'br' || node.tag === 'img') {
        return `<${node.tag}>`
      }
      return `<${node.tag}>${toOutline(node.children)}</${node.tag}>`
    })
    .join('')
}

async function renderOutline(markdown: string): Promise<string> {
  const { body } = await parseArticleMarkdown(markdown)
  return toOutline(body.children)
}

describe('remarkImageCaption contract', () => {
  describe('emphasis on the line just below an image', () => {
    it.each([
      ['an image', IMAGE, FIGURE],
      ['an image with a width', SIZED_IMAGE, FIGURE],
      ['a linked image', LINKED_IMAGE, LINKED_FIGURE],
      ['a linked image with a width', LINKED_SIZED_IMAGE, LINKED_FIGURE],
    ])('becomes the caption of %s', async (_, image, expected) => {
      expect(await renderOutline(`${image}\n*説明*`)).toBe(expected)
    })

    it('becomes a caption when written with underscores', async () => {
      expect(await renderOutline(`${IMAGE}\n_説明_`)).toBe(FIGURE)
    })

    it.each([
      ['an image', IMAGE],
      ['an image with a width', SIZED_IMAGE],
    ])(
      'leaves no <br> when the line of %s ends with two spaces',
      async (_, image) => {
        expect(await renderOutline(`${image}  \n*説明*`)).toBe(FIGURE)
      },
    )

    it.each([
      ['a link', '*[説明](https://example.com/)*', '<a>説明</a>'],
      ['strong text', '*説明**強調***', '説明<strong>強調</strong>'],
      ['inline code', '*説明`c`*', '説明<code>c</code>'],
      ['a line ending', '*説明\n続き*', '説明<br>続き'],
    ])('keeps %s in the caption', async (_, caption, expected) => {
      expect(await renderOutline(`${IMAGE}\n${caption}`)).toBe(
        `<figure><img><figcaption>${expected}</figcaption></figure>`,
      )
    })
  })

  describe('a captioned image inside other blocks', () => {
    it.each([
      [
        'a list',
        `- ${IMAGE}\n  *説明*`,
        `<ul><li>${FIGURE}</li></ul>`,
      ],
      [
        'a blockquote',
        `> ${IMAGE}\n> *説明*`,
        `<blockquote>${FIGURE}</blockquote>`,
      ],
      [
        ':::message',
        `:::message\n${IMAGE}\n*説明*\n:::`,
        `<zenn-message>${FIGURE}</zenn-message>`,
      ],
      [
        ':::message alert',
        `:::message alert\n${SIZED_IMAGE}\n*説明*\n:::`,
        `<zenn-message>${FIGURE}</zenn-message>`,
      ],
      [
        ':::details',
        `:::details 題名\n${SIZED_IMAGE}\n*説明*\n:::`,
        `<zenn-details>${FIGURE}</zenn-details>`,
      ],
    ])('becomes a figure in %s', async (_, markdown, expected) => {
      expect(await renderOutline(markdown)).toBe(expected)
    })
  })

  describe('text around a captioned image', () => {
    it.each([
      ['before', `前\n${IMAGE}\n*説明*`, `<p>前</p>${FIGURE}`],
      ['after', `${IMAGE}\n*説明*\n後`, `${FIGURE}<p>後</p>`],
      [
        'on both sides',
        `前\n${SIZED_IMAGE}\n*説明*\n後`,
        `<p>前</p>${FIGURE}<p>後</p>`,
      ],
      [
        'on both sides with two trailing spaces on each line',
        `前  \n${IMAGE}  \n*説明*  \n後`,
        `<p>前</p>${FIGURE}<p>後</p>`,
      ],
      ['on the same line', `前 ${IMAGE}\n*説明*`, `<p>前 </p>${FIGURE}`],
    ])('is split into paragraphs when it is %s', async (_, markdown, expected) => {
      expect(await renderOutline(markdown)).toBe(expected)
    })

    it('adds no empty paragraph between two captioned images', async () => {
      expect(
        await renderOutline(`${IMAGE}\n*説明*\n${SIZED_IMAGE}\n*説明*`),
      ).toBe(`${FIGURE}${FIGURE}`)
    })

    it('gives the caption only to the image just above it', async () => {
      expect(await renderOutline(`${IMAGE}\n${IMAGE}\n*説明*`)).toBe(
        `<p><img></p>${FIGURE}`,
      )
    })
  })

  describe('emphasis that is not a caption', () => {
    it.each([
      [
        'a blank line below an image',
        `${IMAGE}\n\n*説明*`,
        '<p><img></p><p><em>説明</em></p>',
      ],
      [
        'the same line as an image',
        `${IMAGE} *説明*`,
        '<p><img> <em>説明</em></p>',
      ],
      [
        'the same line as more text',
        `${IMAGE}\n*説明* 続き`,
        '<p><img><br><em>説明</em> 続き</p>',
      ],
      [
        'the line above an image',
        `*説明*\n${IMAGE}`,
        '<p><em>説明</em><br><img></p>',
      ],
      ['the line below text', '文\n*説明*', '<p>文<br><em>説明</em></p>'],
      [
        'the line below a text link',
        '[文](https://example.com/)\n*説明*',
        '<p><a>文</a><br><em>説明</em></p>',
      ],
    ])('stays italic on %s', async (_, markdown, expected) => {
      expect(await renderOutline(markdown)).toBe(expected)
    })

    it('keeps strong text just below an image as strong text', async () => {
      expect(await renderOutline(`${IMAGE}\n**説明**`)).toBe(
        '<p><img><br><strong>説明</strong></p>',
      )
    })
  })

  it('keeps the caption out of the description', async () => {
    const { data } = await parseArticleMarkdown(`${IMAGE}\n*説明*\n\n本文`)
    expect(normalizeMetaContent(data.description)).not.toContain(
      '説明',
    )
  })
})
