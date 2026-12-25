import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import { describe, expect, it } from 'vitest'
import rehypeAssertNoZennLeftovers from '../../../utils/markdown/rehypeAssertNoZennLeftovers'
import remarkLineBreak from '../../../utils/markdown/remarkLineBreak'
import remarkZennContainer from '../../../utils/markdown/remarkZennContainer'
import remarkZennHtmlEmbed from '../../../utils/markdown/remarkZennHtmlEmbed'
import remarkZennMermaid from '../../../utils/markdown/remarkZennMermaid'

const EMBED_TAG = 'zenn-html-embed'
const FIGURE = '<p title="図">入力 → "出力"</p>\n\n<style>* { color: red }</style>'

const fence = (language: string, content = FIGURE) =>
  ['```' + language, content, '```'].join('\n')

function parse(markdown: string) {
  return parseMarkdown(markdown, {
    remark: {
      plugins: {
        'remark-zenn-container': { instance: remarkZennContainer },
        'remark-zenn-html-embed': { instance: remarkZennHtmlEmbed },
        'remark-zenn-mermaid': { instance: remarkZennMermaid },
        'remark-line-break': { instance: remarkLineBreak },
      },
    },
    rehype: {
      plugins: {
        'rehype-assert-no-zenn-leftovers': {
          instance: rehypeAssertNoZennLeftovers,
        },
      },
    },
  })
}

type ParsedNode = Awaited<ReturnType<typeof parse>>['body']['children'][number]
type ParsedElement = Extract<ParsedNode, { type: 'element' }>

function findElements(nodes: readonly ParsedNode[], tag: string): ParsedElement[] {
  return nodes.flatMap((node) =>
    node.type === 'element'
      ? [...(node.tag === tag ? [node] : []), ...findElements(node.children, tag)]
      : [],
  )
}

async function parseElements(markdown: string, tag: string) {
  const { body } = await parse(markdown)
  return findElements(body.children, tag)
}

describe('remarkZennHtmlEmbed contract', () => {
  it.each([
    'html-embed',
    'HTML-Embed',
    'html-embed:sample',
    'html-embed:index.html',
    'diff html-embed',
  ])('converts ```%s to an embed that has the written HTML', async (language) => {
    const embeds = await parseElements(fence(language), EMBED_TAG)

    expect(embeds).toHaveLength(1)
    expect(embeds[0]?.props?.html).toContain(`<body>${FIGURE}</body>`)
  })

  it.each(['html', 'html:index.html', 'html:html-embed', 'html-embedded', ''])(
    'keeps a code block of "%s" as code',
    async (language) => {
      const markdown = fence(language)

      expect(await parseElements(markdown, EMBED_TAG)).toEqual([])
      expect(await parseElements(markdown, 'pre')).toHaveLength(1)
    },
  )

  it.each([
    ['a list', '- 項目\n\n  ```html-embed\n  <p>図</p>\n  ```'],
    ['a quote', '> ```html-embed\n> <p>図</p>\n> ```'],
    [':::details', `:::details 題名\n${fence('html-embed', '<p>図</p>')}\n:::`],
    [':::message', `:::message\n${fence('html-embed', '<p>図</p>')}\n:::`],
  ])('converts a block in %s', async (_, markdown) => {
    const embeds = await parseElements(markdown, EMBED_TAG)

    expect(embeds).toHaveLength(1)
    expect(embeds[0]?.props?.html).toContain('<body><p>図</p></body>')
  })

  it('keeps the contents of two blocks apart', async () => {
    const embeds = await parseElements(
      [fence('html-embed', '<p>1</p>'), fence('html-embed', '<p>2</p>')].join('\n\n'),
      EMBED_TAG,
    )

    expect(embeds.map(({ props }) => props?.html)).toEqual([
      expect.stringContaining('<body><p>1</p></body>'),
      expect.stringContaining('<body><p>2</p></body>'),
    ])
  })

  it('converts an empty block', async () => {
    const embeds = await parseElements('```html-embed\n```', EMBED_TAG)

    expect(embeds[0]?.props?.html).toContain('<body></body>')
  })

  it('fails with the line number and the reason for content that cannot be displayed', async () => {
    const markdown = `説明\n\n${fence('html-embed', '<img src="/images/a.png">')}`

    await expect(parse(markdown)).rejects.toThrow(
      /本文の 3 行目の html-embed を表示できません。使えない URL があります: \/images\/a\.png/,
    )
  })
})
