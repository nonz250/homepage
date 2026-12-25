import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import { describe, expect, it } from 'vitest'
import rehypeAssertNoZennLeftovers from '../../../utils/markdown/rehypeAssertNoZennLeftovers'
import rehypeFootnoteLabel from '../../../utils/markdown/rehypeFootnoteLabel'
import remarkInlineFootnote from '../../../utils/markdown/remarkInlineFootnote'
import remarkLineBreak from '../../../utils/markdown/remarkLineBreak'
import remarkZennBareUrl from '../../../utils/markdown/remarkZennBareUrl'
import remarkZennCard, {
  type FetchOgpFn,
} from '../../../utils/markdown/remarkZennCard'
import remarkZennCodeBlock from '../../../utils/markdown/remarkZennCodeBlock'
import remarkZennContainer from '../../../utils/markdown/remarkZennContainer'

/**
 * 文の中に書く脚注の契約テスト。
 *
 * 番号、リンク、脚注の一覧まで確かめるため、サイトと同じパーサーに、脚注と
 * 組み合わせて使うプラグインを `nuxt.config.ts` と同じ順で渡す。
 */

const BACK_REFERENCE_CLASS = 'data-footnote-backref'
const MIXED_FOOTNOTES = 'あ^[一]い[^1]う^[三]え[^1]\n\n[^1]: 二'

const failToFetchOgp: FetchOgpFn = async (url) => ({
  ok: false,
  url,
  reason: 'no_network_fetch',
})

function parse(markdown: string, { convertsFootnotes = true } = {}) {
  return parseMarkdown(markdown, {
    remark: {
      plugins: {
        ...(convertsFootnotes
          ? { 'remark-inline-footnote': { instance: remarkInlineFootnote } }
          : {}),
        'remark-zenn-container': { instance: remarkZennContainer },
        'remark-zenn-bare-url': { instance: remarkZennBareUrl },
        'remark-zenn-card': {
          instance: remarkZennCard,
          options: { fetchOgp: failToFetchOgp },
        },
        'remark-zenn-code-block': { instance: remarkZennCodeBlock },
        'remark-math': { instance: remarkMath },
        'remark-line-break': { instance: remarkLineBreak },
      },
    },
    rehype: {
      plugins: {
        'rehype-katex': { instance: rehypeKatex },
        'rehype-footnote-label': { instance: rehypeFootnoteLabel },
        'rehype-assert-no-zenn-leftovers': {
          instance: rehypeAssertNoZennLeftovers,
        },
      },
    },
  })
}

type ParsedNode = Awaited<ReturnType<typeof parse>>['body']['children'][number]
type ParsedElement = Extract<ParsedNode, { type: 'element' }>

function listElements(nodes: readonly ParsedNode[]): ParsedElement[] {
  return nodes.flatMap((node) =>
    node.type === 'element' ? [node, ...listElements(node.children)] : [],
  )
}

function isBackReference(element: ParsedElement): boolean {
  return String(element.props?.className ?? '').includes(BACK_REFERENCE_CLASS)
}

function isFootnoteList(node: ParsedNode): boolean {
  return (
    node.type === 'element' &&
    String(node.props?.className ?? '').includes('footnotes')
  )
}

/** 画面に出ない改行文字と、戻るリンクを除いて、要素と文章を文字列にする。 */
function toOutline(nodes: readonly ParsedNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.value.replaceAll('\n', '')
      }
      if (node.type !== 'element' || isBackReference(node)) {
        return ''
      }
      if (node.tag === 'br') {
        return '<br>'
      }
      return `<${node.tag}>${toOutline(node.children)}</${node.tag}>`
    })
    .join('')
}

async function render(markdown: string) {
  const { body } = await parse(markdown)
  const list = body.children.find(isFootnoteList)
  const listed = list === undefined ? [] : listElements([list])
  const elements = listElements(body.children)
  const references = elements.filter(
    ({ tag, props }) => tag === 'a' && props?.dataFootnoteRef !== undefined,
  )
  return {
    elements,
    references,
    text: toOutline(body.children.filter((node) => !isFootnoteList(node))),
    numbers: references.map(({ children }) => toOutline(children)),
    footnotes: listed
      .filter(({ tag }) => tag === 'li')
      .map(({ children }) =>
        toOutline(children)
          .replace(/^<p>/, '')
          .replace(/<\/p>$/, '')
          .trim(),
      ),
  }
}

describe('remarkInlineFootnote contract', () => {
  describe('numbers and links', () => {
    it('turns ^[ ] into a numbered footnote', async () => {
      const { text, footnotes } = await render('本文^[内容]です')

      expect(text).toBe('<p>本文<sup><a>1</a></sup>です</p>')
      expect(footnotes).toEqual(['内容'])
    })

    it('numbers both kinds of footnotes in the order of appearance', async () => {
      const { numbers, footnotes } = await render(MIXED_FOOTNOTES)

      expect(numbers).toEqual(['1', '2', '3', '2'])
      expect(footnotes).toEqual(['一', '二', '三'])
    })

    it('links every number and every back reference to a single element', async () => {
      const { elements, references } = await render(MIXED_FOOTNOTES)
      const ids = elements.flatMap(({ props }) => props?.id ?? [])
      const backReferences = elements.filter(isBackReference)
      const targets = [...references, ...backReferences].map(({ props }) =>
        String(props?.href).replace(/^#/, ''),
      )

      expect(backReferences).toHaveLength(references.length)
      expect(
        targets.map((target) => ids.filter((id) => id === target)),
      ).toEqual(targets.map((target) => [target]))
    })

    it('returns to the place of the number that leads to the footnote', async () => {
      const { elements, references } = await render('あ^[一]い^[二]')
      const referenceIds = references.map(({ props }) => `#${props?.id}`)
      const backReferences = elements.filter(isBackReference)

      expect(backReferences.map(({ props }) => props?.href)).toEqual(
        referenceIds,
      )
    })

    it.each(['1-inline', '1-INLINE'])(
      'does not mix with a footnote named [^%s]',
      async (name) => {
        const { numbers, footnotes } = await render(
          `あ[^${name}]い^[文の中]\n\n[^${name}]: 組`,
        )

        expect(numbers).toEqual(['1', '2'])
        expect(footnotes).toEqual(['組', '文の中'])
      },
    )

    it('lists the same content twice when it is written twice', async () => {
      const { numbers, footnotes } = await render('あ^[同じ]い^[同じ]')

      expect(numbers).toEqual(['1', '2'])
      expect(footnotes).toEqual(['同じ', '同じ'])
    })
  })

  describe('content of a footnote', () => {
    it.each([
      ['a link', '[名前](https://example.com/)', '<a>名前</a>'],
      ['bold text', '**太字**', '<strong>太字</strong>'],
      ['inline code', '`code`', '<code>code</code>'],
      ['a URL', 'https://example.com/', '<a>https://example.com/</a>'],
      ['a pair of brackets', '[角] 文', '<span>角</span> 文'],
      ['an escaped bracket', 'a\\]b', 'a]b'],
      ['an escaped backtick', '\\`a', '`a'],
      ['code with a closing bracket', '`a]b` c', '<code>a]b</code> c'],
      ['code with an opening bracket', '`a[b` c', '<code>a[b</code> c'],
      [
        'code that contains a backtick and a closing bracket',
        '``x`]`` y',
        '<code>x`]</code> y',
      ],
      ['a backtick that is not closed', '`閉じない', '`閉じない'],
      ['a line ending', '一\n二', '一<br>二'],
      ['bold text over two lines', '**一\n二**', '<strong>一<br>二</strong>'],
      ['code over two lines', '`a]\nb` c', '<code>a] b</code> c'],
      ['a line ending just before the end', '一\n', '一'],
    ])('keeps %s', async (_, content, expected) => {
      const { text, footnotes } = await render(`あ^[${content}]い`)

      expect(text).toBe('<p>あ<sup><a>1</a></sup>い</p>')
      expect(footnotes).toEqual([expected])
    })

    it.each([
      ['a line ending', '\n注', '注\n'],
      ['a space', ' 注', '注 '],
      ['a hard break with spaces', '  \n注', '注  \n'],
      ['a hard break with a backslash', '\\\n注', '注\\\n'],
    ])('drops %s at the start and the end', async (_, leading, trailing) => {
      const { footnotes } = await render(`あ^[${leading}]い^[${trailing}]`)

      expect(footnotes).toEqual(['注', '注'])
    })

    it('renders math', async () => {
      const { footnotes } = await render('あ^[$x^2$ です]')

      expect(footnotes).toEqual([expect.stringContaining('<math>')])
    })

    it('does not turn a URL into a card', async () => {
      const { elements } = await render('^[https://example.com/]')

      expect(elements.map(({ tag }) => tag)).not.toContain('zenn-embed-card')
    })

    it.each([
      ['after the URL', 'https://example.com/ ^[注]'],
      ['in the next line', 'https://example.com/\n^[注]'],
    ])('leaves a URL as a link when a footnote is %s', async (_, markdown) => {
      const { text, elements, numbers, footnotes } = await render(markdown)

      expect(elements.map(({ tag }) => tag)).not.toContain('zenn-embed-card')
      expect(text).toContain('<a>https://example.com/</a>')
      expect(numbers).toEqual(['1'])
      expect(footnotes).toEqual(['注'])
    })

    it.each([
      ['in the next paragraph', 'https://example.com/\n\n^[注]'],
      [
        'in the next paragraph in :::details',
        ':::details 題\nhttps://example.com/\n\n本文^[注]\n:::',
      ],
    ])('turns a URL into a card when a footnote is %s', async (_, markdown) => {
      const { elements, numbers, footnotes } = await render(markdown)

      expect(
        elements.filter(({ tag }) => tag === 'zenn-embed-card'),
      ).toHaveLength(1)
      expect(numbers).toEqual(['1'])
      expect(footnotes).toEqual(['注'])
    })

    it('leaves the parentheses after a footnote in the text', async () => {
      const { text, footnotes } = await render('あ^[い](https://example.com)')

      expect(text).toContain('<sup><a>1</a></sup>(')
      expect(text).toContain('https://example.com')
      expect(footnotes).toEqual(['い'])
    })
  })

  describe('places to write a footnote', () => {
    it.each([
      ['a heading', '## 見出し^[内容]'],
      ['a table', '| 表 |\n| - |\n| セル^[内容] |'],
      ['a list', '- 項目^[内容]'],
      ['a blockquote', '> 引用^[内容]'],
      ['a blockquote over two lines', '> 引用^[内\n> 容]', '内<br>容'],
      [':::message', ':::message\n本文^[内容]\n:::'],
      [':::message alert', ':::message alert\n本文^[内容]\n:::'],
      [':::details', ':::details 題\n本文^[内容]\n:::'],
    ])('collects the content written in %s', async (_, markdown, expected = '内容') => {
      const { text, numbers, footnotes } = await render(`${markdown}\n\n後の段落`)

      expect(numbers).toEqual(['1'])
      expect(footnotes).toEqual([expected])
      expect(text).toMatch(/<p>後の段落<\/p>$/)
    })

    it('works in the content of a [^1] footnote', async () => {
      const { footnotes } = await render('あ[^1]\n\n[^1]: 内容^[補足]')

      expect(footnotes).toEqual(['内容<sup><a>2</a></sup>', '補足'])
    })

    it('accepts [^1] in its content', async () => {
      const { footnotes } = await render('あ^[内容[^1]]\n\n[^1]: 補足')

      expect(footnotes).toEqual(['内容<sup><a>2</a></sup>', '補足'])
    })

    it('lists a nested footnote only once', async () => {
      const { footnotes } = await render('あ^[い^[う]え]')

      expect(footnotes).toEqual(['い<sup><a>2</a></sup>え', 'う'])
    })
  })

  describe('text that is not a footnote', () => {
    it.each([
      ['inline code', '`^[x]`'],
      ['a code block', '```md\n^[x]\n```'],
      ['a code block with a file name', '```js:a^[x].js\n^[x]\n^[]\n```'],
      ['a diff', '```diff js:a.js\n+ ^[x]\n- ^[]\n```'],
      ['indented code', '    ^[x]'],
      ['inline math', '$x^[2]$'],
      ['block math', '$$\nx^[2]\n$$'],
      ['only [^1]', '本文[^1]です[^1]。\n\n[^1]: **内容**'],
      ['no footnotes', '## 見出し\n\n2^10 と [リンク](https://example.com/)'],
      ['an empty article', ''],
    ])('does not change %s', async (_, markdown) => {
      const converted = await parse(markdown)
      const original = await parse(markdown, { convertsFootnotes: false })

      expect(converted).toEqual(original)
    })

    it.each([
      ['an escaped caret', '\\^[x]'],
      ['an escaped bracket', '^\\[x]'],
      ['a bracket that is not closed', '^[閉じない'],
      ['a bracket closed in another paragraph', '^[一\n\n二]'],
      ['a bracket closed only in code', '^[一 `]`'],
      ['a caret at the end', '本文^'],
    ])('does not make a footnote from %s', async (_, markdown) => {
      const { numbers, footnotes } = await render(markdown)

      expect(numbers).toEqual([])
      expect(footnotes).toEqual([])
    })
  })

  it.each(['^[]', '^[ ]', '^[\n]', '^[\\\n]', '^[  \n]'])(
    'fails with the line number when the content is empty as in %j',
    async (footnote) => {
      await expect(parse(`一行目\n\n三行目${footnote}`)).rejects.toThrow(
        /3 行目.*内容がありません/,
      )
    },
  )

  it.each([
    ['right after the frontmatter', '一行目\n\n三行目^[]', 3],
    ['after a blank line', '\n二行目\n\n四行目^[]', 4],
  ])(
    'counts lines without the frontmatter when the text starts %s',
    async (_, body, line) => {
      await expect(parse(`---\ntitle: 題\n---\n${body}`)).rejects.toThrow(
        `frontmatter を除いた本文の ${line} 行目`,
      )
    },
  )
})
