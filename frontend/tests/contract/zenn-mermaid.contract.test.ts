// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import mermaid from 'mermaid'
import { createApp, createSSRApp, h, nextTick, type App } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ZennMermaid from '../../components/content/ZennMermaid.vue'

const FLOWCHART = 'graph TD\nA --> B'
const SEQUENCE_DIAGRAM = 'sequenceDiagram\nAlice->>Bob: Hello'
const SHORT_JAPANESE_LABEL = 'MCPツール呼び出し'
const BROKEN_DIAGRAM = 'graph TD\nA[start --> B'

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

  it('initializes mermaid in strict mode', async () => {
    mountDiagrams([FLOWCHART])
    await settleRendering()

    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ securityLevel: 'strict' }),
    )
  })
})
