import { createRequire } from 'node:module'
import type { Element, Root } from 'hast'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import remarkMdc from 'remark-mdc'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'
import { describe, expect, it } from 'vitest'

const KATEX_CLASS = 'katex'
const KATEX_ERROR_CLASS = 'katex-error'
const KATEX_ERROR_COLOR = '#cc0000'

function readKatexVersion(require: NodeJS.Require): string {
  return require('katex/package.json').version
}

function renderMath(markdown: string): Root {
  const processor = unified()
    .use(remarkParse)
    .use(remarkMdc)
    .use(remarkMath)
    .use(remarkRehype)
    .use(rehypeKatex)
  return processor.runSync(processor.parse(markdown))
}

function findByClass(root: Root, className: string): Element[] {
  const found: Element[] = []
  visit(root, 'element', (node) => {
    const classNames = node.properties.className
    if (Array.isArray(classNames) && classNames.includes(className)) {
      found.push(node)
    }
  })
  return found
}

function findByColor(root: Root, color: string): Element[] {
  const found: Element[] = []
  visit(root, 'element', (node) => {
    const declarations = String(node.properties.style ?? '').split(';')
    if (declarations.includes(`color:${color}`)) {
      found.push(node)
    }
  })
  return found
}

function textOf(element: Element): string {
  let text = ''
  visit(element, 'text', (node) => {
    text += node.value
  })
  return text
}

describe('数式の HTML と CSS', () => {
  it('同じバージョンの KaTeX から作る', () => {
    const siteRequire = createRequire(import.meta.url)
    const rehypeKatexRequire = createRequire(
      siteRequire.resolve('rehype-katex'),
    )

    expect(readKatexVersion(rehypeKatexRequire)).toBe(
      readKatexVersion(siteRequire),
    )
  })
})

describe('書き方を間違えた数式', () => {
  it.each([
    ['文中', '$\\frac{1$'],
    ['独立した行', '$$\n\\frac{1\n$$'],
  ])('%sの括弧の閉じ忘れは、元の式をエラーとして表示する', (_placement, markdown) => {
    const errors = findByClass(renderMath(markdown), KATEX_ERROR_CLASS)

    expect(errors.map(textOf)).toEqual(['\\frac{1'])
  })

  it.each([
    ['文中', '$\\nosuch{x}$'],
    ['独立した行', '$$\n\\nosuch{x}\n$$'],
  ])('%sの無い命令は、命令の名前だけをエラーの色にして数式として表示する', (_placement, markdown) => {
    const root = renderMath(markdown)

    expect(findByClass(root, KATEX_CLASS)).not.toEqual([])
    expect(findByClass(root, KATEX_ERROR_CLASS)).toEqual([])
    const coloredTexts = findByColor(root, KATEX_ERROR_COLOR).map(textOf)
    expect(new Set(coloredTexts)).toEqual(new Set(['\\nosuch']))
  })
})
