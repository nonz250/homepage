import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import type { Paragraph, Root } from 'mdast'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { describe, expect, it } from 'vitest'
import rehypeAssertNoZennLeftovers from '../../../utils/markdown/rehypeAssertNoZennLeftovers'
import remarkLineBreak from '../../../utils/markdown/remarkLineBreak'
import remarkZennCard, {
  type FetchOgpFn,
} from '../../../utils/markdown/remarkZennCard'
import remarkZennContainer from '../../../utils/markdown/remarkZennContainer'
import remarkZennEmbed from '../../../utils/markdown/remarkZennEmbed'
import remarkZennGist from '../../../utils/markdown/remarkZennGist'
import remarkZennImage from '../../../utils/markdown/remarkZennImage'
import remarkZennMermaid from '../../../utils/markdown/remarkZennMermaid'
import remarkZennTweet from '../../../utils/markdown/remarkZennTweet'
import { normalizeMetaContent } from '../../../utils/seo/normalizeMetaContent'

/**
 * 段落の中の改行を `<br>` にする変換の契約テスト。
 *
 * `:::message` や `@[card]` の変換と `description` の生成まで含めて確かめる
 * ため、サイトと同じパーサーに `nuxt.config.ts` と同じ順でプラグインを渡す。
 */

const CARD = '@[card](https://example.com/)'
const TWEET = '@[tweet](https://x.com/user/status/1234567890)'
const YOUTUBE = '@[youtube](dQw4w9WgXcQ)'
const GIST = '@[gist](https://gist.github.com/user/0123456789abcdef0123)'

const failToFetchOgp: FetchOgpFn = async (url) => ({
  ok: false,
  url,
  reason: 'no_network_fetch',
})

function parse(markdown: string, { convertsLineBreaks = true } = {}) {
  return parseMarkdown(markdown, {
    remark: {
      plugins: {
        'remark-zenn-container': { instance: remarkZennContainer },
        'remark-zenn-embed': { instance: remarkZennEmbed },
        'remark-zenn-card': {
          instance: remarkZennCard,
          options: { fetchOgp: failToFetchOgp },
        },
        'remark-zenn-tweet': { instance: remarkZennTweet },
        'remark-zenn-gist': { instance: remarkZennGist },
        'remark-zenn-mermaid': { instance: remarkZennMermaid },
        'remark-zenn-image': { instance: remarkZennImage },
        'remark-math': { instance: remarkMath },
        ...(convertsLineBreaks
          ? { 'remark-line-break': { instance: remarkLineBreak } }
          : {}),
      },
    },
    rehype: {
      plugins: {
        'rehype-katex': { instance: rehypeKatex },
        'rehype-assert-no-zenn-leftovers': {
          instance: rehypeAssertNoZennLeftovers,
        },
      },
    },
  })
}

type ParsedNode = Awaited<ReturnType<typeof parse>>['body']['children'][number]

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
      if (node.tag === 'br') {
        return '<br>'
      }
      return `<${node.tag}>${toOutline(node.children)}</${node.tag}>`
    })
    .join('')
}

async function renderOutline(markdown: string): Promise<string> {
  const { body } = await parse(markdown)
  return toOutline(body.children)
}

describe('remarkLineBreak contract', () => {
  describe('line endings inside a paragraph', () => {
    it.each([
      ['one line ending', 'あ\nい', '<p>あ<br>い</p>'],
      ['two line endings', 'あ\nい\nう', '<p>あ<br>い<br>う</p>'],
      [
        'a line ending inside emphasis',
        '**あ\nい**',
        '<p><strong>あ<br>い</strong></p>',
      ],
      [
        'a line ending inside a link',
        '[あ\nい](https://example.com/)',
        '<p><a>あ<br>い</a></p>',
      ],
      [
        'a line ending just before inline code',
        'あ\n`c`',
        '<p>あ<br><code>c</code></p>',
      ],
      [
        'a line ending just after inline code',
        '`c`\nあ',
        '<p><code>c</code><br>あ</p>',
      ],
    ])('converts %s to <br>', async (_, markdown, expected) => {
      expect(await renderOutline(markdown)).toBe(expected)
    })

    // parseMarkdown は CRLF を LF に変えてから解析するため、直接適用する。
    it.each([
      ['CRLF', 'あ\r\nい'],
      ['CR', 'あ\rい'],
    ])('converts %s to a single break', (_, markdown) => {
      const processor = unified().use(remarkParse).use(remarkLineBreak)
      const tree = processor.runSync(processor.parse(markdown)) as Root
      const [paragraph] = tree.children as Paragraph[]
      expect(paragraph?.children.map((node) => node.type)).toEqual([
        'text',
        'break',
        'text',
      ])
    })
  })

  describe('line endings inside nested blocks', () => {
    it.each([
      ['a list', '- あ\n  い', '<ul><li>あ<br>い</li></ul>'],
      [
        'a blockquote',
        '> あ\n> い',
        '<blockquote><p>あ<br>い</p></blockquote>',
      ],
      [
        ':::message',
        ':::message\nあ\nい\n:::',
        '<zenn-message><p>あ<br>い</p></zenn-message>',
      ],
      [
        ':::message alert',
        ':::message alert\nあ\nい\n:::',
        '<zenn-message><p>あ<br>い</p></zenn-message>',
      ],
      [
        ':::details',
        ':::details タイトル\nあ\nい\n:::',
        '<zenn-details><p>あ<br>い</p></zenn-details>',
      ],
    ])('adds <br> only between the lines in %s', async (_, markdown, expected) => {
      expect(await renderOutline(markdown)).toBe(expected)
    })
  })

  describe('existing paragraph separators and hard breaks', () => {
    it('keeps a blank line as a paragraph separator', async () => {
      expect(await renderOutline('あ\n\nい')).toBe('<p>あ</p><p>い</p>')
    })

    it.each([
      ['two trailing spaces', 'あ  \nい'],
      ['a trailing backslash', 'あ\\\nい'],
    ])('does not double the break written with %s', async (_, markdown) => {
      expect(await renderOutline(markdown)).toBe('<p>あ<br>い</p>')
    })

    it('adds a break after an explicit <br> as Zenn does', async () => {
      expect(await renderOutline('あ<br>\nい')).toBe('<p>あ<br><br>い</p>')
    })
  })

  describe('syntax that must stay unchanged', () => {
    it.each([
      ['a code block', '```ts\nconst a = 1\nconst b = 2\n```', '<pre>'],
      ['inline code', 'あ `c\nd` い', '<code>'],
      ['inline math', 'あ $a\n+b$ い', '<math>'],
      ['block math', '$$\na\n+b\n$$', '<math>'],
      ['mermaid', '```mermaid\ngraph TD\nA-->B\n```', '<zenn-mermaid>'],
      ['a table', '| a | b |\n| - | - |\n| c | d |', '<table>'],
    ])('leaves %s as it is', async (_, markdown, expectedTag) => {
      const converted = await parse(markdown)
      const original = await parse(markdown, { convertsLineBreaks: false })
      expect(toOutline(converted.body.children)).toContain(expectedTag)
      expect(converted.body).toEqual(original.body)
    })

    it('does not add <br> to a setext heading', async () => {
      expect(await renderOutline('あ\nい\n===')).toBe('<h1>あい</h1>')
    })
  })

  describe('embeds written without blank lines', () => {
    it.each([
      ['@[card]', CARD, 'zenn-embed-card'],
      ['@[tweet]', TWEET, 'zenn-embed-tweet'],
      ['@[youtube]', YOUTUBE, 'zenn-embed-you-tube'],
      ['@[gist]', GIST, 'zenn-embed-gist'],
    ])('adds no <br> around %s between sentences', async (_, embed, tag) => {
      expect(await renderOutline(`あ\n${embed}\nい`)).toBe(
        `<p>あ</p><${tag}></${tag}><p>い</p>`,
      )
    })

    it('adds no paragraph between two consecutive embeds', async () => {
      expect(await renderOutline(`${CARD}\n${GIST}`)).toBe(
        '<zenn-embed-card></zenn-embed-card><zenn-embed-gist></zenn-embed-gist>',
      )
    })

    it('adds no <br> around @[card] inside :::message alert', async () => {
      expect(
        await renderOutline(`:::message alert\nあ\n${CARD}\nい\n:::`),
      ).toBe(
        '<zenn-message><p>あ</p><zenn-embed-card></zenn-embed-card><p>い</p></zenn-message>',
      )
    })
  })

  it('keeps a space at the line ending in the description', async () => {
    const { data } = await parse('あ\n`c`い')
    expect(normalizeMetaContent(data.description)).toBe('あ cい')
  })
})
