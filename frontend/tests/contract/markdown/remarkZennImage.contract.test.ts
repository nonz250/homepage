import { describe, expect, it } from 'vitest'
import { INVALID_IMAGE_WIDTH_ERROR_PREFIX } from '../../../utils/markdown/parseImageSize'
import { FORBIDDEN_IMAGE_URL_ERROR_PREFIX } from '../../../utils/markdown/remarkZennImage'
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

    it('leaves a sentence with brackets and an equals sign as written', async () => {
      const { body } = await parseArticleMarkdown('a[i](x =1)')
      expect(toText(body.children)).toBe('a[i](x =1)')
    })
  })
})
