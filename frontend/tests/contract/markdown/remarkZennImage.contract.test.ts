import { describe, expect, it } from 'vitest'
import { INVALID_IMAGE_WIDTH_ERROR_PREFIX } from '../../../utils/markdown/parseImageSize'
import {
  EXTERNAL_IMAGE_WIDTH_ERROR_PREFIX,
  FORBIDDEN_IMAGE_URL_ERROR_PREFIX,
} from '../../../utils/markdown/remarkZennImage'
import { parseArticleMarkdown } from '../../support/parseArticleMarkdown'

/**
 * 画像の幅の指定の契約テスト。
 *
 * サイトと同じ順でプラグインを渡したパーサーで、画像の属性まで確かめる。
 */

type ParsedNode = Awaited<
  ReturnType<typeof parseArticleMarkdown>
>['body']['children'][number]
type ParsedElement = Extract<ParsedNode, { type: 'element' }>

const PUBLIC_URL = '/articles-images/sample/a.png'
const IMAGE_WIDTH = 250
const SMALLEST_WIDTH = 1
const WIDTH_BEYOND_ARTICLE = 99999
const LINK_COUNT = 1

function findElements(
  nodes: readonly ParsedNode[],
  tag: string,
): ParsedElement[] {
  return nodes.flatMap((node) => {
    if (node.type !== 'element') {
      return []
    }
    const descendants = findElements(node.children, tag)
    return node.tag === tag ? [node, ...descendants] : descendants
  })
}

function toText(nodes: readonly ParsedNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.value
      }
      return node.type === 'element' ? toText(node.children) : ''
    })
    .join('')
}

async function parseImages(markdown: string) {
  const { body } = await parseArticleMarkdown(markdown)
  return findElements(body.children, 'img').map(({ props }) => props)
}

describe('remarkZennImage contract', () => {
  describe('a valid width', () => {
    it('becomes the width attribute without a height', async () => {
      expect(await parseImages('![写真](/images/sample/a.png =250x)')).toEqual([
        { alt: '写真', src: PUBLIC_URL, width: IMAGE_WIDTH },
      ])
    })

    it.each([
      ['the smallest width', SMALLEST_WIDTH],
      ['a width larger than the article', WIDTH_BEYOND_ARTICLE],
    ])('keeps %s as written', async (_, width) => {
      expect(await parseImages(`![](/images/sample/a.png =${width}x)`)).toEqual(
        [{ alt: '', src: PUBLIC_URL, width }],
      )
    })

    it.each([
      ['between sentences', '前 ![](/images/sample/a.png =250x) 後'],
      ['in a link', '[![](/images/sample/a.png =250x)](https://example.com/)'],
      ['in a list', '- 前\n- ![](/images/sample/a.png =250x)'],
      [
        'in a table cell',
        '| a |\n| - |\n| ![](/images/sample/a.png =250x) |',
      ],
      ['in :::message', ':::message\n![](/images/sample/a.png =250x)\n:::'],
      [
        'in :::details',
        ':::details 題名\n![](/images/sample/a.png =250x)\n:::',
      ],
    ])('works %s', async (_, markdown) => {
      expect(await parseImages(markdown)).toEqual([
        { alt: '', src: PUBLIC_URL, width: IMAGE_WIDTH },
      ])
    })

    it('keeps the sentences around the image', async () => {
      const { body } = await parseArticleMarkdown(
        '前 ![](/images/sample/a.png =250x) 後',
      )
      expect(toText(body.children)).toBe('前  後')
    })

    it('is read separately for each image in a paragraph', async () => {
      const images = await parseImages(
        `![](/images/sample/a.png =${SMALLEST_WIDTH}x) ![](/images/sample/a.png =${IMAGE_WIDTH}x)`,
      )
      expect(images).toEqual([
        { alt: '', src: PUBLIC_URL, width: SMALLEST_WIDTH },
        { alt: '', src: PUBLIC_URL, width: IMAGE_WIDTH },
      ])
    })
  })

  describe('an invalid width', () => {
    it.each([
      '![](/images/sample/a.png =0x)',
      '![](/images/sample/a.png =-5x)',
      '![](/images/sample/a.png =0250x)',
      '![](/images/sample/a.png =abcx)',
      '![](/images/sample/a.png =250)',
      '![](/images/sample/a.png =250X)',
      '![](/images/sample/a.png =2.5x)',
      '![](/images/sample/a.png =50%x)',
      '![](/images/sample/a.png =x)',
      '![](/images/sample/a.png =)',
      '![](/images/sample/a.png =250x100)',
      '![](/images/sample/a.png =x100)',
      '![](/images/sample/a.png =250x "題名")',
      '![](/images/sample/a.png=250x)',
      '![](/images/sample/a.png　=250x)',
    ])('fails with the source text of %s', async (markdown) => {
      await expect(parseArticleMarkdown(markdown)).rejects.toThrow(
        `${INVALID_IMAGE_WIDTH_ERROR_PREFIX} ${markdown}`,
      )
    })

    it.each([
      ['emphasis in the alt text', '![*a*](/images/sample/a.png =250x)'],
      ['brackets in the alt text', '![a[b]c](/images/sample/a.png =250x)'],
      ['a title before the width', '![](/images/sample/a.png "題名" =250x)'],
      [
        'a directory name between underscores',
        '![](/images/_sample_/a.png =250x)',
      ],
      [
        'a file name between underscores',
        '![](/images/sample/_a_.png =250x)',
      ],
      ['no closing parenthesis', '![](/images/sample/a.png =250x'],
      ['a space before the path', '![]( /images/sample/a.png =250x)'],
      ['a line ending before the path', '![](\n/images/sample/a.png =250x)'],
    ])('fails when the image has %s', async (_, markdown) => {
      await expect(parseArticleMarkdown(markdown)).rejects.toThrow(
        INVALID_IMAGE_WIDTH_ERROR_PREFIX,
      )
    })
  })

  it.each(['data:image/png;base64,AAAA', '//example.com/a.png'])(
    'rejects the forbidden URL %s with a width',
    async (url) => {
      await expect(parseArticleMarkdown(`![](${url} =250x)`)).rejects.toThrow(
        `${FORBIDDEN_IMAGE_URL_ERROR_PREFIX} ${url}`,
      )
    },
  )

  describe('an image on another site with a width', () => {
    it.each([
      '![写真](https://example.com/a.png =250x)',
      '![写真](https://example.com/a.png =0x)',
      '![](http://example.com/a.png =250x)',
      '![](http://example.com/a.png =0x)',
      '![](https://example.com/a.png "題名" =250x)',
      "![](https://example.com/a.png '題名' =250x)",
      '![](https://example.com/a.png (題名) =250x)',
      '![](https://example.com/a.png =250x',
      '![]( https://example.com/a.png =250x)',
    ])('fails with the source text of %s', async (markdown) => {
      await expect(parseArticleMarkdown(markdown)).rejects.toThrow(
        `${EXTERNAL_IMAGE_WIDTH_ERROR_PREFIX} ${markdown}`,
      )
    })

    it.each([
      [
        'with emphasis in the alt text',
        '![*a*](https://example.com/a.png =250x)',
      ],
      [
        'with brackets in the alt text',
        '![a[b]c](https://example.com/a.png =250x)',
      ],
      [
        'in a link',
        '[![](https://example.com/a.png =250x)](https://example.com/)',
      ],
      [
        'with an escaped bracket in the alt text',
        '![a\\]](https://example.com/a.png =250x)',
      ],
      ['between sentences', '前 ![](https://example.com/a.png =250x) 後'],
      [
        'after an image of this site',
        '![](/images/sample/a.png =250x) ![](https://example.com/a.png =250x)',
      ],
      ['in a list', '- 前\n- ![](https://example.com/a.png =250x)'],
      [
        'in a table cell',
        '| a |\n| - |\n| ![](https://example.com/a.png =250x) |',
      ],
    ])('fails %s', async (_, markdown) => {
      await expect(parseArticleMarkdown(markdown)).rejects.toThrow(
        EXTERNAL_IMAGE_WIDTH_ERROR_PREFIX,
      )
    })
  })

  describe('text that has no width to read', () => {
    it('leaves an image without a width as it was', async () => {
      expect(await parseImages('![写真](/images/sample/a.png)')).toEqual([
        { alt: '写真', src: PUBLIC_URL },
      ])
    })

    it('leaves an image without a width in a directory name between underscores', async () => {
      expect(await parseImages('![](/images/_sample_/a.png)')).toEqual([
        { alt: '', src: '/articles-images/_sample_/a.png' },
      ])
    })

    it.each([
      ['inline code', '`![](/images/sample/a.png =250x)`'],
      ['inline code with an invalid width', '`![](/images/sample/a.png =0x)`'],
      ['a code block', '```md\n![](/images/sample/a.png =250x)\n```'],
      [
        'a code block with an invalid width',
        '```md\n![](/images/sample/a.png =0x)\n```',
      ],
    ])('leaves %s as written', async (_, markdown) => {
      const { body } = await parseArticleMarkdown(markdown)
      expect(findElements(body.children, 'img')).toEqual([])
      expect(toText(body.children)).toContain(
        markdown.match(/!.*\)/)?.[0],
      )
    })

    it.each(['a[i](x =1)', 'a[i]( x =1)', 'a[i]( /images/ に置く)'])(
      'leaves the sentence with brackets %s as written',
      async (markdown) => {
        const { body } = await parseArticleMarkdown(markdown)
        expect(toText(body.children)).toBe(markdown)
      },
    )

    it.each([
      ['a URL before an equals sign', 'https://example.com/ =250x'],
      [
        'a URL in parentheses before an equals sign',
        'すごい! [注](https://example.com/ =250x)',
      ],
      [
        'an equals sign away from a URL in parentheses',
        'すごい![注](https://example.com/ a =b)',
      ],
      [
        'an equals sign away from parentheses after a URL',
        'すごい![注](https://example.com/ (a) b =c)',
      ],
      [
        'a URL after inline code of an image',
        '`![` と [注](https://example.com/ =250x)',
      ],
    ])('leaves %s as written', async (_, markdown) => {
      const { body } = await parseArticleMarkdown(markdown)
      expect(toText(body.children)).toBe(markdown.replaceAll('`', ''))
    })

    it('leaves a link before an equals sign as a link', async () => {
      const { body } = await parseArticleMarkdown(
        '[例](https://example.com/) =250x',
      )
      expect(findElements(body.children, 'a')).toHaveLength(LINK_COUNT)
      expect(toText(body.children)).toBe('例 =250x')
    })

    it('leaves inline code with an image on another site as written', async () => {
      const { body } = await parseArticleMarkdown(
        '`![](https://example.com/a.png =250x)`',
      )
      expect(toText(body.children)).toBe(
        '![](https://example.com/a.png =250x)',
      )
    })

    it('leaves an image on another site before an equals sign as it was', async () => {
      expect(
        await parseImages('![](https://example.com/a.png) =250x'),
      ).toEqual([{ alt: '', src: 'https://example.com/a.png' }])
    })
  })
})
