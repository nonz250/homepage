// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { compileStyleAsync, parse } from 'vue/compiler-sfc'
import { parseArticleMarkdown } from '../support/parseArticleMarkdown'

/**
 * 記事の表の、列の位置の契約テスト。
 *
 * happy-dom は `align` 属性を配置に反映しない。位置を指定したセルでは、
 * 属性の値と、CSS が `text-align` を上書きしていないことを確かめる。
 */

type ParsedNode = Awaited<
  ReturnType<typeof parseArticleMarkdown>
>['body']['children'][number]

// new URL(…, import.meta.url) は happy-dom の URL になり、fileURLToPath が受け取れない。
const FRONTEND_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const PAGE_PATH = resolve(FRONTEND_PATH, 'pages/articles/[...slug].vue')
const SCOPE_ID = 'data-v-article'

const NOT_OVERRIDDEN = ''

const ALIGNED_COLUMNS = [
  { delimiter: ':---', align: 'left' },
  { delimiter: ':---:', align: 'center' },
  { delimiter: '---:', align: 'right' },
]

const CELL_CONTENTS = [
  { label: 'text', content: '文章' },
  { label: 'a link', content: '[リンク](https://example.com/)' },
  { label: 'strong text', content: '**太字**' },
  { label: 'inline code', content: '`code`' },
  { label: 'a line break', content: '1 行目<br>2 行目' },
  { label: 'nothing', content: '' },
]

async function compilePageCss(): Promise<string> {
  const { descriptor } = parse(readFileSync(PAGE_PATH, 'utf8'))
  const results = await Promise.all(
    descriptor.styles.map((style) =>
      compileStyleAsync({
        source: style.content,
        filename: PAGE_PATH,
        id: SCOPE_ID,
        scoped: style.scoped,
        preprocessLang: 'scss',
        preprocessOptions: { loadPaths: [FRONTEND_PATH] },
      }),
    ),
  )
  expect(results.flatMap(({ errors }) => errors)).toEqual([])
  return results.map(({ code }) => code).join('\n')
}

function appendNodes(parent: Element, nodes: readonly ParsedNode[]): void {
  for (const node of nodes) {
    if (node.type === 'text') {
      parent.append(node.value)
    }
    if (node.type === 'element') {
      const element = document.createElement(node.tag)
      for (const [name, value] of Object.entries(node.props ?? {})) {
        element.setAttribute(name, String(value))
      }
      appendNodes(element, node.children)
      parent.append(element)
    }
  }
}

describe('table align contract', () => {
  let pageCss: string

  beforeAll(async () => {
    pageCss = await compilePageCss()
  })

  afterEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  async function renderCells(tag: 'th' | 'td', rows: readonly string[]) {
    const { body } = await parseArticleMarkdown(rows.join('\n'))
    document.head.innerHTML = `<style>${pageCss}</style>`
    document.body.innerHTML = `<div class="body" ${SCOPE_ID}></div>`
    appendNodes(document.querySelector('.body')!, body.children)

    return [...document.querySelectorAll(tag)].map((cell) => ({
      align: cell.getAttribute('align'),
      textAlign: getComputedStyle(cell).textAlign,
    }))
  }

  describe.each(['th', 'td'] as const)('%s', (tag) => {
    it.each(CELL_CONTENTS)(
      'with $label follows the position of its column',
      async ({ content }) => {
        const row = `| ${ALIGNED_COLUMNS.map(() => content).join(' | ')} |`
        const delimiterRow = `| ${ALIGNED_COLUMNS.map(({ delimiter }) => delimiter).join(' | ')} |`

        expect(await renderCells(tag, [row, delimiterRow, row])).toEqual(
          ALIGNED_COLUMNS.map(({ align }) => ({
            align,
            textAlign: NOT_OVERRIDDEN,
          })),
        )
      },
    )

    it('is on the left when its column has no position', async () => {
      expect(
        await renderCells(tag, ['| 名前 |', '| --- |', '| りんご |']),
      ).toEqual([{ align: null, textAlign: 'left' }])
    })

    it('is on the left when only the other column has a position', async () => {
      expect(
        await renderCells(tag, [
          '| 名前 | 値段 |',
          '| --- | ---: |',
          '| りんご | 100 |',
        ]),
      ).toEqual([
        { align: null, textAlign: 'left' },
        { align: 'right', textAlign: NOT_OVERRIDDEN },
      ])
    })
  })
})
