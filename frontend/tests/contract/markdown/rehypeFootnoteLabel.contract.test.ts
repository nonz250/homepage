import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import { describe, expect, it } from 'vitest'
import rehypeFootnoteLabel from '../../../utils/markdown/rehypeFootnoteLabel'

const FOOTNOTE = '本文[^1]です。\n\n[^1]: 脚注の内容'
const FOOTNOTE_LABEL_ID = 'footnote-label'

function parse(markdown: string, { replacesLabel = true } = {}) {
  return parseMarkdown(markdown, {
    rehype: {
      plugins: replacesLabel
        ? { 'rehype-footnote-label': { instance: rehypeFootnoteLabel } }
        : {},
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

function textOf(nodes: readonly ParsedNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.value
      }
      return node.type === 'element' ? textOf(node.children) : ''
    })
    .join('')
}

async function findLabels(markdown: string): Promise<ParsedElement[]> {
  const { body } = await parse(markdown)
  return listElements(body.children).filter(
    (element) => element.props?.id === FOOTNOTE_LABEL_ID,
  )
}

describe('rehypeFootnoteLabel contract', () => {
  it.each([
    ['one footnote', FOOTNOTE],
    ['two footnotes', `${FOOTNOTE}\n\n別の段落[^2]です。\n\n[^2]: 2 つ目`],
  ])('shows a single Japanese label for %s', async (_, markdown) => {
    const labels = await findLabels(markdown)

    expect(
      labels.map(({ tag, children }) => ({ tag, text: textOf(children) })),
    ).toEqual([{ tag: 'p', text: '脚注' }])
  })

  it('leaves no English label', async () => {
    const { body } = await parse(FOOTNOTE)

    expect(textOf(body.children)).not.toContain('Footnotes')
  })

  it('keeps the label out of the table of contents', async () => {
    const { toc } = await parse(`## 見出し\n\n${FOOTNOTE}`)

    expect(toc?.links.map((link) => link.text)).toEqual(['見出し'])
  })

  it('keeps the text and the links of the footnotes', async () => {
    const readFootnotes = async (replacesLabel: boolean) => {
      const { body } = await parse(FOOTNOTE, { replacesLabel })
      return listElements(body.children).filter(({ tag }) =>
        ['sup', 'ol'].includes(tag),
      )
    }

    expect(await readFootnotes(true)).toEqual(await readFootnotes(false))
  })

  it.each([
    ['an article without footnotes', '## 見出し\n\n本文です。'],
    ['an empty article', ''],
    ['a definition that is never referenced', '本文です。\n\n[^1]: 脚注の内容'],
  ])('does not change %s', async (_, markdown) => {
    const converted = await parse(markdown)
    const original = await parse(markdown, { replacesLabel: false })

    expect(converted).toEqual(original)
  })

  it.each(['Footnotes', 'Footnote label'])(
    'does not change a heading written as "%s" in the article',
    async (heading) => {
      const { body } = await parse(`## ${heading}\n\n${FOOTNOTE}`)
      const headings = listElements(body.children).filter(
        ({ tag }) => tag === 'h2',
      )

      expect(headings.map(({ children }) => textOf(children))).toEqual([heading])
    },
  )
})
