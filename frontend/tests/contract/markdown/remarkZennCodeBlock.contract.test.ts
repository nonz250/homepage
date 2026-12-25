import {
  createShikiHighlighter,
  parseMarkdown,
  rehypeHighlight,
} from '@nuxtjs/mdc/runtime'
import { bundledLanguages } from 'shiki'
import { describe, expect, it } from 'vitest'
import { CODE_THEME } from '../../../constants/codeTheme'
import remarkZennCodeBlock from '../../../utils/markdown/remarkZennCodeBlock'
import remarkZennMermaid from '../../../utils/markdown/remarkZennMermaid'

/**
 * コードブロックのファイル名の契約テスト。
 *
 * 色分けの結果まで確かめるため、サイトと同じパーサーに、サイトと同じ
 * 色分けの処理を渡す。
 */

const JS_CODE = "const foo = bar(1) // 'baz'"

const { js, ts, html, bash, yaml } = bundledLanguages

const highlighter = createShikiHighlighter({
  bundledLangs: { js, ts, html, bash, yaml },
})

function parse(markdown: string, { convertsCodeBlocks = true } = {}) {
  return parseMarkdown(markdown, {
    remark: {
      plugins: {
        'remark-zenn-mermaid': { instance: remarkZennMermaid },
        ...(convertsCodeBlocks
          ? { 'remark-zenn-code-block': { instance: remarkZennCodeBlock } }
          : {}),
      },
    },
    rehype: {
      plugins: {
        highlight: {
          instance: rehypeHighlight,
          options: { highlighter, theme: CODE_THEME },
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

const fence = (info: string, code: string) => `\`\`\`${info}\n${code}\n\`\`\``

async function render(info: string, code: string) {
  const { body } = await parse(fence(info, code))
  const elements = listElements(body.children)
  const pre = elements.find(({ tag }) => tag === 'pre')
  return {
    filename: elements.find(({ tag }) => tag === 'zenn-code-block')?.props
      ?.filename,
    pre,
    text: textOf(pre?.children ?? []).trimEnd(),
  }
}

describe('remarkZennCodeBlock contract', () => {
  describe('filename', () => {
    it('keeps the same highlighting as the block without a filename', async () => {
      const named = await render('js:fooBar.js', JS_CODE)
      const plain = await render('js', JS_CODE)

      expect(named.filename).toBe('fooBar.js')
      expect(JSON.stringify(plain.pre)).toContain('--shiki-default')
      expect(named.pre).toEqual(plain.pre)
    })

    it.each([
      ['js:src/[slug]/{id}.js', 'src/[slug]/{id}.js'],
      ['js:foo bar.js', 'foo bar.js'],
      ['js: foo.js', 'foo.js'],
      ['js:a:b.js', 'a:b.js'],
      ['js:日本語.js', '日本語.js'],
      ['js:<b>&"\'.js', '<b>&"\'.js'],
    ])('of %j is %j', async (info, expected) => {
      const { filename, text } = await render(info, JS_CODE)

      expect(filename).toBe(expected)
      expect(text).toBe(JS_CODE)
    })

    it.each(['js:', 'js: '])('is not shown when %j has none', async (info) => {
      const named = await render(info, JS_CODE)
      const plain = await render('js', JS_CODE)

      expect(named.filename).toBeUndefined()
      expect(named.pre).toEqual(plain.pre)
    })

    it.each([
      ['an unknown language', 'foo:bar.txt'],
      ['no language', ':bar.txt'],
      ['mermaid', 'mermaid:bar.txt'],
    ])('is shown with the code for %s', async (_, info) => {
      const { filename, text } = await render(info, JS_CODE)

      expect(filename).toBe('bar.txt')
      expect(text).toBe(JS_CODE)
    })

    it.each([
      ['a list', `- あ\n\n  ${fence('js:foo.js', JS_CODE).replaceAll('\n', '\n  ')}`],
      ['a blockquote', `> ${fence('js:foo.js', JS_CODE).replaceAll('\n', '\n> ')}`],
    ])('is shown inside %s', async (_, markdown) => {
      const { body } = await parse(markdown)
      const block = listElements(body.children).find(
        ({ tag }) => tag === 'zenn-code-block',
      )

      expect(block?.props?.filename).toBe('foo.js')
      expect(textOf(block?.children ?? []).trimEnd()).toBe(JS_CODE)
    })
  })

  it.each([
    ['mermaid', fence('mermaid', 'graph TD\nA-->B')],
    ['js', fence('js', JS_CODE)],
    ['an unknown language', fence('ruby', 'puts 1')],
    ['no language', fence('', JS_CODE)],
    ['highlighted lines', fence('ts {1}', JS_CODE)],
    ['the filename syntax of Nuxt Content', fence('ts [foo.ts]', JS_CODE)],
    ['an indented block', `    ${JS_CODE}`],
  ])('does not change %s', async (_, markdown) => {
    const converted = await parse(markdown)
    const original = await parse(markdown, { convertsCodeBlocks: false })

    expect(converted.body).toEqual(original.body)
  })
})
