import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import { describe, expect, it, vi } from 'vitest'
import { parseArticleMarkdown } from '../../support/parseArticleMarkdown'

/**
 * GitHub と同じ `> [!NOTE]` の囲みの契約テスト。
 *
 * 囲みの表示は、同じ内容を `:::message` で書いたときの結果と比べて確かめる。
 */

type ParseOptions = NonNullable<Parameters<typeof parseMarkdown>[1]>
type RemarkPlugins = NonNullable<ParseOptions['remark']>['plugins']

interface SiteConfig {
  content: { build: { markdown: { remarkPlugins: RemarkPlugins } } }
}

vi.stubGlobal('defineNuxtConfig', (config: SiteConfig) => config)

const { default: siteConfig } = (await import(
  '../../../nuxt.config'
)) as unknown as { default: SiteConfig }

type ParsedNode = Awaited<
  ReturnType<typeof parseArticleMarkdown>
>['body']['children'][number]

const NESTED_ERROR = /箇条書き、引用、脚注、::: の記法、ほかの囲みの中には書けません/
const SAME_LINE_ERROR = /種類と同じ行に、文は書けません/
const EMPTY_ERROR = /囲みに内容がありません/
const HEADING_ERROR = /見出しか表になっています/
const BLANK_LINE_ERROR = /「>」だけの行を入れます/

/** frontmatter の後の空行を 1 行目と数えた、囲みの行番号。 */
const ALERT_LINE_NUMBER = 4

async function parse(markdown: string): Promise<ParsedNode[]> {
  return (await parseArticleMarkdown(markdown)).body.children
}

function quote(markdown: string): string {
  return markdown
    .split('\n')
    .map((line) => (line === '' ? '>' : `> ${line}`))
    .join('\n')
}

function toOutline(nodes: readonly ParsedNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.value.replaceAll('\n', '')
      }
      return node.type === 'element'
        ? `<${node.tag}>${toOutline(node.children)}</${node.tag}>`
        : ''
    })
    .join('')
}

describe('remarkGithubAlert contract', () => {
  describe('kinds', () => {
    it.each([
      ['NOTE', ':::message'],
      ['TIP', ':::message'],
      ['IMPORTANT', ':::message'],
      ['WARNING', ':::message alert'],
      ['CAUTION', ':::message alert'],
      ['note', ':::message'],
      ['Warning', ':::message alert'],
    ])('shows [!%s] in the same way as %s', async (kind, opener) => {
      const nodes = await parse(`> [!${kind}]\n> 内容`)

      expect(nodes).toEqual(await parse(`${opener}\n内容\n:::`))
      expect(JSON.stringify(nodes)).not.toContain('[!')
      expect(JSON.stringify(nodes)).not.toContain(`!${kind}`)
    })
  })

  describe('how the marker line is written', () => {
    it.each([
      ['two spaces after the marker', '> [!NOTE]  \n> 内容'],
      ['a tab after the marker', '> [!NOTE]\t\n> 内容'],
      ['no space after >', '>[!NOTE]\n>内容'],
      ['an empty quoted line before the marker', '>\n> [!NOTE]\n> 内容'],
      ['an empty quoted line after the marker', '> [!NOTE]\n>\n> 内容'],
      ['no > on the content line', '> [!NOTE]\n内容'],
      ['CRLF', '> [!NOTE]\r\n> 内容'],
      ['indentation', '   > [!NOTE]\n   > 内容'],
    ])('accepts %s', async (_, markdown) => {
      expect(await parse(markdown)).toEqual(
        await parse(':::message\n内容\n:::'),
      )
    })

    it('accepts an alert just below a paragraph', async () => {
      expect(toOutline(await parse('前の文\n> [!NOTE]\n> 内容'))).toBe(
        '<p>前の文</p><zenn-message><p>内容</p></zenn-message>',
      )
    })
  })

  describe('content', () => {
    it.each([
      ['two paragraphs', '一つ目\n\n二つ目'],
      ['a link', '[リンク](https://example.com/) の文'],
      ['strong text', '**太字** の文'],
      ['inline code', '`code` の文'],
      ['text and a link on the next line', '文\n[リンク](https://example.com/)'],
      ['a list', '- 一つ目\n- 二つ目'],
      ['a numbered list', '1. 一つ目\n2. 二つ目'],
      ['a code block', '```js\nconst a = 1\n\n  > b\n```'],
      ['a table', '| a | b |\n| - | - |\n| 1 | 2 |'],
      ['a nested blockquote', '> 引用'],
      ['a heading', '## 見出し'],
      ['a URL, kept as a link', 'https://example.com/a_b'],
      ['an embed', '@[card](https://example.com/)'],
      ['inline math', '$x_1$ の文'],
      ['an inline footnote', '文^[脚注]の続き'],
      ['a footnote with a definition', '文[^1]の続き\n\n[^1]: 脚注'],
      [
        'an image with a width and a caption',
        '![](/images/sample/a.png =250x)\n*説明*',
      ],
      [
        'everything at once',
        '**太字** と `code`\n\n- [リンク](https://example.com/)\n\n```js\na\n```\n\n最後の文',
      ],
    ])('shows %s in the same way as :::message', async (_, content) => {
      expect(await parse(`> [!NOTE]\n${quote(content)}`)).toEqual(
        await parse(`:::message\n${content}\n:::`),
      )
    })

    it.each([
      [':::details', ':::details 題名\n中の文\n\n中の文\n:::', 'zenn-details'],
      [':::message', ':::message\n中の文\n\n中の文\n:::', 'zenn-message'],
    ])(
      'stays open until the last line when it contains %s',
      async (_, container, tag) => {
        const markdown = `> [!NOTE]\n${quote(`${container}\n\n最後の文`)}`

        expect(toOutline(await parse(markdown))).toBe(
          `<zenn-message><${tag}><p>中の文</p><p>中の文</p></${tag}><p>最後の文</p></zenn-message>`,
        )
      },
    )

    it('stays open after ::: in a code block', async () => {
      const markdown = `> [!NOTE]\n${quote('```\n:::\n```\n\n最後の文')}`

      expect(toOutline(await parse(markdown))).toBe(
        '<zenn-message><pre><code>:::</code></pre><p>最後の文</p></zenn-message>',
      )
    })
  })

  describe('two alerts', () => {
    it('are separate when a blank line is between them', async () => {
      expect(
        toOutline(await parse('> [!NOTE]\n> 一つ目\n\n> [!TIP]\n> 二つ目')),
      ).toBe(
        '<zenn-message><p>一つ目</p></zenn-message><zenn-message><p>二つ目</p></zenn-message>',
      )
    })

    it('are one alert without a blank line, as on GitHub', async () => {
      const nodes = await parse('> [!NOTE]\n> 一つ目\n>\n> [!TIP]\n> 二つ目')

      expect(toOutline(nodes)).toBe(
        '<zenn-message><p>一つ目</p><p><span>!TIP</span><br></br>二つ目</p></zenn-message>',
      )
    })
  })

  describe('text that is not an alert', () => {
    it.each([
      ['an unknown kind', '> [!info]\n> 内容'],
      ['a space before the kind', '> [! NOTE]\n> 内容'],
      ['a space after the kind', '> [!NOTE ]\n> 内容'],
      ['an escaped bracket', '> \\[!NOTE]\n> 内容'],
      ['no marker', '> 内容'],
    ])('stays a blockquote with %s', async (_, markdown) => {
      expect(toOutline(await parse(markdown))).toMatch(/^<blockquote>/)
    })

    it.each([
      ['a code block', '```\n> [!NOTE]\n> 内容\n```', 'pre'],
      ['inline code', '`> [!NOTE]`', 'p'],
    ])('stays as written in %s', async (_, markdown, tag) => {
      const outline = toOutline(await parse(markdown))

      expect(outline).toMatch(new RegExp(`^<${tag}>`))
      expect(outline).toContain('> [!NOTE]')
    })
  })

  describe('alerts that cannot be shown', () => {
    it.each([
      ['no content', '> [!NOTE]', EMPTY_ERROR],
      ['only empty quoted lines', '> [!NOTE]\n>\n>  ', EMPTY_ERROR],
      ['text on the marker line', '> [!NOTE] 内容', SAME_LINE_ERROR],
      ['a heading underline', '> [!NOTE]\n> 内容\n> ---', HEADING_ERROR],
      ['a list starting from 2', '> [!NOTE]\n> 2. 項目', BLANK_LINE_ERROR],
      ['indented code', '> [!NOTE]\n>     code', BLANK_LINE_ERROR],
      ['a list around it', '- > [!NOTE]\n  > 内容', NESTED_ERROR],
      ['a blockquote around it', '> > [!NOTE]\n> > 内容', NESTED_ERROR],
      [
        'another alert around it',
        '> [!NOTE]\n> > [!TIP]\n> > 内容',
        NESTED_ERROR,
      ],
      [
        ':::details around it',
        ':::details 題名\n\n> [!NOTE]\n> 内容\n\n:::',
        NESTED_ERROR,
      ],
      [
        ':::message around it',
        ':::message\n\n> [!NOTE]\n> 内容\n\n:::',
        NESTED_ERROR,
      ],
      [
        ':::message alert around it',
        ':::message alert\n> [!NOTE]\n> 内容\n:::',
        NESTED_ERROR,
      ],
      [
        'a footnote around it',
        '文[^1]\n\n[^1]: 脚注\n\n    > [!NOTE]\n    > 内容',
        NESTED_ERROR,
      ],
    ])('fail with the reason: %s', async (_, markdown, reason) => {
      await expect(parse(markdown)).rejects.toThrow(reason)
    })

    it('fail with the line number counted from the end of the frontmatter', async () => {
      await expect(
        parse('---\ntitle: 題名\n---\n\n文\n\n> [!NOTE]'),
      ).rejects.toThrow(`本文の ${ALERT_LINE_NUMBER} 行目`)
    })
  })

  describe('plugins registered in nuxt.config.ts', () => {
    const parseOnSite = (markdown: string) =>
      parseMarkdown(markdown, {
        remark: { plugins: siteConfig.content.build.markdown.remarkPlugins },
      })

    it('show :::details just below the marker line inside the alert', async () => {
      const { body } = await parseOnSite(
        `> [!NOTE]\n${quote(':::details 題名\n中の文\n:::\n\n最後の文')}`,
      )

      expect(toOutline(body.children)).toBe(
        '<zenn-message><zenn-details><p>中の文</p></zenn-details><p>最後の文</p></zenn-message>',
      )
    })

    it('keep a URL in the alert as a link', async () => {
      const { body } = await parseOnSite('> [!NOTE]\n> https://example.com/')

      expect(toOutline(body.children)).toBe(
        '<zenn-message><p><a>https://example.com/</a></p></zenn-message>',
      )
    })
  })
})
