// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import mermaid from 'mermaid'
import { createApp, createSSRApp, h, nextTick, ref, type App } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ZennMermaid from '../../components/content/ZennMermaid.vue'

const FLOWCHART = 'graph TD\nA --> B'
const SEQUENCE_DIAGRAM = 'sequenceDiagram\nAlice->>Bob: Hello'
const SHORT_JAPANESE_LABEL = 'MCPツール呼び出し'
const CLASS_DIAGRAM = 'classDiagram\nArticle <|-- Draft'
const GANTT_CHART = [
  'gantt',
  'dateFormat YYYY-MM-DD',
  'section Work',
  'Finished :done, a, 2026-01-01, 5d',
  'Ongoing :active, b, after a, 5d',
  'Important :crit, c, after b, 5d',
].join('\n')
const COMPOSITE_STATE_DIAGRAM = [
  'stateDiagram-v2',
  'state Outer {',
  'A --> B',
  '}',
].join('\n')
const ER_DIAGRAM = [
  'erDiagram',
  'ARTICLE ||--o{ TAG : has',
  'ARTICLE {',
  'string title',
  'string body',
  '}',
].join('\n')
const PLAIN_TASK_GANTT_CHART = [
  'gantt',
  'dateFormat YYYY-MM-DD',
  'section Work',
  'Plain :a, 2026-01-01, 5d',
].join('\n')
const NESTED_COMPOSITE_STATE_DIAGRAM = [
  'stateDiagram-v2',
  'state Outer {',
  'state Inner {',
  'A --> B',
  '}',
  '}',
].join('\n')
const BROKEN_DIAGRAM = 'graph TD\nA[start --> B'

const SHAPE_FILL = '#ffffff'
const SHAPE_LINE = '#000000'
const TITLE_FILL = '#f0f0f0'
const TEXT_COLOR = '#000000'
const ARROW_LINE = '#5b5b5b'
const CLASSIC_SHAPE_FILL = '#ececff'
const CLASSIC_SHAPE_LINE = '#9370db'

const RENDER_TIMEOUT = { timeout: 4000 }

let app: App | undefined
let host: HTMLElement

const renderDiagrams = (codes: readonly string[]) => () =>
  h('main', codes.map((code) => h(ZennMermaid, { code })))

function mountDiagrams(codes: readonly string[]): void {
  app = createApp({ render: renderDiagrams(codes) })
  app.mount(host)
}

async function settleRendering(): Promise<void> {
  await vi.dynamicImportSettled()
  await nextTick()
}

const renderedSvgs = () => [...host.querySelectorAll('svg')]
const shownCodes = () =>
  [...host.querySelectorAll('pre code')].map((element) => element.textContent)

const CSS_VARIABLE = /^\s*var\((--[\w-]+)(?:,(.*))?\)\s*$/

// happy-dom の getComputedStyle は、SVG の fill 属性に書かれた var() を解決しない。
function resolveColor(svg: SVGElement, value: string): string {
  const [, name, fallback = ''] = value.match(CSS_VARIABLE) ?? []
  return name === undefined
    ? value.trim()
    : resolveColor(svg, svg.style.getPropertyValue(name) || fallback)
}

const fillsOf = (svg: SVGElement, selector: string) =>
  [...svg.querySelectorAll(selector)].map((element) =>
    resolveColor(svg, element.getAttribute('fill') ?? ''),
  )

describe('ZennMermaid rendering contract', () => {
  beforeEach(() => {
    host = document.createElement('div')
    document.body.append(host)
    vi.spyOn(console, 'warn')
    vi.spyOn(console, 'error')
    vi.spyOn(mermaid, 'initialize')
    // vi.mock だと、複数の図が同時に import('mermaid') したときに 2 件目から本物が返る。
    vi.spyOn(mermaid, 'render').mockImplementation(async (id, code) => {
      if (code === BROKEN_DIAGRAM) {
        throw new Error('Parse error')
      }
      return {
        svg: `<svg id="${id}"></svg>`,
        diagramType: 'stub',
        width: 0,
        height: 0,
        warnings: [],
      }
    })
  })

  afterEach(() => {
    const warnings = vi.mocked(console.warn).mock.calls
    const errors = vi.mocked(console.error).mock.calls
    app?.unmount()
    app = undefined
    host.remove()
    vi.restoreAllMocks()
    expect(warnings).toEqual([])
    expect(errors).toEqual([])
  })

  it('shows every diagram as an SVG with its own id', async () => {
    const codes = [FLOWCHART, SEQUENCE_DIAGRAM]
    mountDiagrams(codes)
    await settleRendering()

    const ids = renderedSvgs().map((svg) => svg.id)
    expect(ids).toHaveLength(codes.length)
    expect(new Set(ids).size).toBe(codes.length)
    expect(shownCodes()).toEqual([])
  })

  it('shows the source of a broken diagram without affecting the others', async () => {
    const validCodes = [FLOWCHART]
    mountDiagrams([BROKEN_DIAGRAM, ...validCodes])
    await settleRendering()

    expect(shownCodes()).toEqual([BROKEN_DIAGRAM])
    expect(renderedSvgs()).toHaveLength(validCodes.length)
  })

  it('leaves no error drawing in the page for a broken diagram', async () => {
    vi.mocked(mermaid.render).mockRestore()
    const render = vi.spyOn(mermaid, 'render')
    mountDiagrams([BROKEN_DIAGRAM])
    await vi.waitFor(
      () => expect(render).toHaveBeenCalledOnce(),
      RENDER_TIMEOUT,
    )
    await expect(render.mock.results[0]?.value).rejects.toThrow()
    await nextTick()

    expect([...document.body.children]).toEqual([host])
    expect(renderedSvgs()).toEqual([])
    expect(shownCodes()).toEqual([BROKEN_DIAGRAM])
  })

  describe('when the code changes after mounting', () => {
    const code = ref('')

    async function mountThenChange(before: string, after: string) {
      code.value = before
      app = createApp({ render: () => h(ZennMermaid, { code: code.value }) })
      app.mount(host)
      await settleRendering()
      code.value = after
      await nextTick()
      await settleRendering()
    }

    it('redraws the diagram with the new code', async () => {
      await mountThenChange(FLOWCHART, SEQUENCE_DIAGRAM)

      expect(mermaid.render).toHaveBeenLastCalledWith(
        expect.any(String),
        SEQUENCE_DIAGRAM,
      )
      expect(renderedSvgs()).toHaveLength(1)
    })

    it('shows the new source when the new code is broken', async () => {
      await mountThenChange(FLOWCHART, BROKEN_DIAGRAM)

      expect(renderedSvgs()).toEqual([])
      expect(shownCodes()).toEqual([BROKEN_DIAGRAM])
    })

    it('shows an empty code block when the new code is empty', async () => {
      await mountThenChange(FLOWCHART, '')

      expect(renderedSvgs()).toEqual([])
      expect(shownCodes()).toEqual([''])
    })

    it('keeps the latest diagram when an older one finishes later', async () => {
      let finishOlder = () => {}
      const drawing = (id: string) => ({
        svg: `<svg id="${id}"></svg>`,
        diagramType: 'stub',
        width: 0,
        height: 0,
        warnings: [],
      })
      vi.mocked(mermaid.render).mockImplementation((_id, source) =>
        source === FLOWCHART
          ? new Promise((resolve) => {
              finishOlder = () => resolve(drawing('older'))
            })
          : Promise.resolve(drawing('latest')),
      )
      await mountThenChange(FLOWCHART, SEQUENCE_DIAGRAM)
      finishOlder()
      await settleRendering()

      expect(renderedSvgs().map((svg) => svg.id)).toEqual(['latest'])
    })
  })

  it('keeps an empty code block without calling mermaid', async () => {
    mountDiagrams([''])
    await settleRendering()

    expect(mermaid.render).not.toHaveBeenCalled()
    expect(shownCodes()).toEqual([''])
  })

  it('replaces the prerendered source with an SVG after hydration', async () => {
    const codes = [FLOWCHART]
    const render = renderDiagrams(codes)
    host.innerHTML = await renderToString(createSSRApp({ render }))
    expect(shownCodes()).toEqual(codes)

    app = createSSRApp({ render })
    app.mount(host)
    await settleRendering()

    expect(renderedSvgs()).toHaveLength(codes.length)
    expect(shownCodes()).toEqual([])
  })

  it.each([
    ['flowchart', `flowchart TD\nA[${SHORT_JAPANESE_LABEL}]`],
    ['state diagram', `stateDiagram-v2\n[*] --> ${SHORT_JAPANESE_LABEL}`],
  ])('keeps a short Japanese label on one line in a %s', async (_type, code) => {
    vi.mocked(mermaid.render).mockRestore()
    mountDiagrams([code])
    await vi.waitFor(
      () => expect(renderedSvgs()).toHaveLength(1),
      RENDER_TIMEOUT,
    )

    const lines = [...host.querySelectorAll('.node text')]
      .flatMap((text) => {
        const spans = [...text.querySelectorAll('tspan')]
        return spans.length > 0 ? spans : [text]
      })
      .map((element) => element.textContent)
    expect(lines).toContain(SHORT_JAPANESE_LABEL)
  })

  it.each([
    ['flowchart', 'flowchart TD\nA --> B[AIが質問を解釈]'],
    ['state diagram', 'stateDiagram-v2\nA --> AIが質問を解釈'],
  ])('fits each node to its label in a %s', async (_type, code) => {
    vi.mocked(mermaid.render).mockRestore()
    mountDiagrams([code])
    await vi.waitFor(
      () => expect(renderedSvgs()).toHaveLength(1),
      RENDER_TIMEOUT,
    )

    const [shortNode, longNode] = [...host.querySelectorAll('.node rect')]
      .map((rect) => Number(rect.getAttribute('width')))
    expect(shortNode).toBeGreaterThan(0)
    expect(shortNode).toBeLessThan(longNode! / 2)
  })

  it('draws diagrams in the classic theme', async () => {
    mountDiagrams([FLOWCHART])
    await settleRendering()

    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'classic' }),
    )
  })

  describe.each([
    ['flowchart', FLOWCHART],
    ['sequence diagram', SEQUENCE_DIAGRAM],
    ['class diagram', CLASS_DIAGRAM],
    ['gantt chart', GANTT_CHART],
    ['state diagram with a composite state', COMPOSITE_STATE_DIAGRAM],
    ['ER diagram', ER_DIAGRAM],
  ])('colors of a %s', (_type, code) => {
    async function draw(): Promise<Element> {
      vi.mocked(mermaid.render).mockRestore()
      mountDiagrams([code])
      await vi.waitFor(
        () => expect(renderedSvgs()).toHaveLength(1),
        RENDER_TIMEOUT,
      )
      return renderedSvgs()[0]!
    }

    it('are white, black and gray without the classic purples', async () => {
      const markup = (await draw()).outerHTML.toLowerCase()

      for (const color of [SHAPE_FILL, SHAPE_LINE, ARROW_LINE]) {
        expect(markup).toContain(color)
      }
      for (const color of [CLASSIC_SHAPE_FILL, CLASSIC_SHAPE_LINE]) {
        expect(markup).not.toContain(color)
      }
    })

    it('do not change the size of the diagram', async () => {
      const colored = (await draw()).getAttribute('viewBox')
      const config = vi.mocked(mermaid.initialize).mock.lastCall![0]
      mermaid.initialize({ ...config, themeVariables: {} })
      const { svg } = await mermaid.render('classic-colors', code)
      host.innerHTML = svg

      expect(svg.toLowerCase()).toContain(CLASSIC_SHAPE_FILL)
      expect(colored).toBeTruthy()
      expect(host.querySelector('svg')?.getAttribute('viewBox')).toBe(colored)
    })
  })

  describe.each(['classic', 'dark'])('when a diagram asks for the %s theme', (theme) => {
    async function draw(code: string): Promise<SVGElement> {
      vi.mocked(mermaid.render).mockRestore()
      mountDiagrams([`%%{init: {'theme': '${theme}'}}%%\n${code}`])
      await vi.waitFor(
        () => expect(renderedSvgs()).toHaveLength(1),
        RENDER_TIMEOUT,
      )
      return renderedSvgs()[0]!
    }

    it.each([
      {
        part: 'the name of a plain task',
        code: PLAIN_TASK_GANTT_CHART,
        text: '.taskText',
        background: 'rect.task',
        labels: ['Plain'],
        fill: SHAPE_FILL,
      },
      {
        part: 'the titles of composite states',
        code: NESTED_COMPOSITE_STATE_DIAGRAM,
        text: '.cluster-label',
        background: '.statediagram-cluster > .outer',
        labels: ['Outer', 'Inner'],
        fill: TITLE_FILL,
      },
    ])('shows $part in black on a light background', async ({
      code, text, background, labels, fill,
    }) => {
      const svg = await draw(code)

      expect([...svg.querySelectorAll(text)].map((element) => element.textContent))
        .toEqual(labels)
      expect(fillsOf(svg, text)).toEqual(labels.map(() => TEXT_COLOR))
      expect(fillsOf(svg, background)).toEqual(labels.map(() => fill))
    })

    it('shows the inside of a composite state on a white background', async () => {
      const svg = await draw(COMPOSITE_STATE_DIAGRAM)

      expect(fillsOf(svg, '.statediagram-cluster > .inner')).toEqual([SHAPE_FILL])
    })
  })

  it('initializes mermaid in strict mode', async () => {
    mountDiagrams([FLOWCHART])
    await settleRendering()

    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ securityLevel: 'strict' }),
    )
  })
})
