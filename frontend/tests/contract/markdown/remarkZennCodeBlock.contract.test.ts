import { parseMarkdown, rehypeHighlight } from '@nuxtjs/mdc/runtime'
import { describe, expect, it } from 'vitest'
import { CODE_THEME } from '../../../constants/codeTheme'
import remarkZennCodeBlock from '../../../utils/markdown/remarkZennCodeBlock'
import remarkZennMermaid from '../../../utils/markdown/remarkZennMermaid'
import { createCodeHighlighter } from '../../support/codeHighlighter'

/**
 * コードブロックのファイル名と差分の契約テスト。
 *
 * 色分けの結果まで確かめるため、サイトと同じパーサーに、サイトと同じ
 * 色分けの処理を渡す。
 */

const JS_CODE = "const foo = bar(1) // 'baz'"
const PHP_CODE = '$a = foo(1); // 注釈'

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
          options: { highlighter: createCodeHighlighter(), theme: CODE_THEME },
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

const DIFF_CLASSES = ['diff-add', 'diff-remove', 'diff-hunk']

function readLines(pre: ParsedElement | undefined) {
  return listElements(pre?.children ?? [])
    .filter(({ props }) => classesOf(props).includes('line'))
    .map((line) => ({
      kind: classesOf(line.props).find((name) => DIFF_CLASSES.includes(name)),
      classes: classesOf(line.props),
      text: textOf(line.children).replace(/\n$/, ''),
      tokens: line.children,
    }))
}

function classesOf(props: ParsedElement['props']): string[] {
  return [props?.class ?? props?.className ?? []].flat().join(' ').split(' ')
}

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
      ['php:index.php', 'php', PHP_CODE],
      ['py:a.py', 'python', 'a = str(1)  # 注釈'],
      ['C++:main.cpp', 'cpp', 'int a = 1; // 注釈'],
    ])('of %j keeps the colors of %s', async (info, language, code) => {
      const named = await render(info, code)
      const plain = await render(language, code)

      expect(JSON.stringify(plain.pre)).toContain('--shiki-default')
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

  describe('diff', () => {
    it.each([
      ['diff js:fooBar.js', 'fooBar.js', 'js', JS_CODE],
      ['js diff:fooBar.js', 'fooBar.js', 'js', JS_CODE],
      ['diff php', undefined, 'php', PHP_CODE],
      ['diff php:index.php', 'index.php', 'php', PHP_CODE],
      ['diff c++:main.cpp', 'main.cpp', 'cpp', 'int a = 1; // 注釈'],
    ])('of %j has the filename %j, the line colors and the highlighting of %s', async (info, expected, language, code) => {
      const { filename, pre } = await render(info, `+${code}`)
      const plain = await render(language, code)
      const [line] = readLines(pre)
      const [plainLine] = readLines(plain.pre)
      const [prefix, ...tokens] = line?.tokens ?? []

      expect(filename).toBe(expected)
      expect(line?.kind).toBe('diff-add')
      expect(textOf(prefix ? [prefix] : [])).toBe('+')
      expect(tokens).toEqual(plainLine?.tokens)
    })

    it.each([
      'diff',
      'diff text',
      'diff foobar',
      'diff:foo.txt',
      'diff js',
      'js diff',
    ])('of %j marks the added and removed lines', async (info) => {
      const { pre } = await render(info, '@@ -1,2 +1,2 @@\n-a\n+b\n c')

      expect(classesOf(pre?.props)).toContain('diff-block')
      expect(readLines(pre).map(({ kind }) => kind)).toEqual([
        'diff-hunk',
        'diff-remove',
        'diff-add',
        undefined,
      ])
    })

    it.each([
      ['only the mark', '+'],
      ['only the @@ line', '@@ -1 +1 @@'],
      ['marks without code', '+\n-'],
      ['one line', '+a'],
      ['blank lines', '+a\n\n \n-b'],
      ['a line with only the mark in the middle', ' a\n+\n b'],
      ['indentation', '     a\n+    b\n-  c'],
      ['a file header', '--- a/foo\n+++ b/foo\n@@ -1 +1 @@ main'],
      ['no marks', 'a\nb'],
      ['no code', ''],
    ])('keeps the text of %s', async (_, code) => {
      const { pre } = await render('diff js', code)

      expect(
        readLines(pre)
          .map(({ text }) => text)
          .join('\n'),
      ).toBe(code)
    })

    it.each([
      ['bash', '- ', 'npm ci'],
      ['yaml', '- ', 'key: 1'],
      ['js', '+', JS_CODE],
      ['js', ' ', JS_CODE],
    ])('of %s highlights the code after %j as usual', async (lang, mark, code) => {
      const colorsOf = (pre: ParsedElement | undefined) =>
        listElements(pre?.children ?? []).flatMap(({ props, children }) =>
          props?.style ? [[props.style, textOf(children).trim()]] : [],
        )
      const diff = await render(`diff ${lang}`, `${mark}${code}`)
      const plain = await render(lang, code)

      expect(colorsOf(plain.pre)).not.toHaveLength(0)
      expect(colorsOf(diff.pre)).toEqual(colorsOf(plain.pre))
    })

    it('does not mark the lines that start with < or >', async () => {
      const { pre } = await render('diff html', '<p>\n>')

      expect(readLines(pre).map(({ kind }) => kind)).toEqual([
        undefined,
        undefined,
      ])
    })

    it('does not mix the lines of two blocks', async () => {
      const { body } = await parse(
        `${fence('diff js', '+a\n b')}\n\n${fence('diff js', ' a\n-b')}`,
      )
      const blocks = listElements(body.children).filter(
        ({ tag }) => tag === 'pre',
      )

      expect(
        blocks.map((pre) => readLines(pre).map(({ kind }) => kind)),
      ).toEqual([
        ['diff-add', undefined],
        [undefined, 'diff-remove'],
      ])
    })

    it('does not mark the lines of an ordinary block', async () => {
      const { pre, text } = await render('js', '+a\n-b')

      expect(classesOf(pre?.props)).not.toContain('diff-block')
      expect(readLines(pre).map(({ kind }) => kind)).toEqual([
        undefined,
        undefined,
      ])
      expect(text).toBe('+a\n-b')
    })
  })

  it('keeps the highlighted lines of a language written with another name', async () => {
    const code = 'a = 1\nb = 2'
    const alias = await render('py {1}', code)
    const original = await render('python {1}', code)

    expect(
      readLines(alias.pre).map(({ classes }) => classes.includes('highlight')),
    ).toEqual([true, false])
    expect(alias.pre).toEqual(original.pre)
  })

  it.each([
    ['mermaid', fence('mermaid', 'graph TD\nA-->B')],
    ['js', fence('js', JS_CODE)],
    ['an unknown language', fence('foobar', 'puts 1')],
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
