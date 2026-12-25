// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, createSSRApp, h, nextTick, type App } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ZennHtmlEmbed from '../../components/content/ZennHtmlEmbed.vue'

const FIRST = '<!DOCTYPE html><p class="a">1</p>'
const SECOND = '<!DOCTYPE html><p class="b">2</p>'

const MAX_HEIGHT = 500
const LOW_HEIGHT = 80
const HIGH_HEIGHT = 320
const FRACTION = 0.4
const SCROLLBAR_HEIGHT = 15
const BODY_MARGIN = 8
const BODY_BORDER = 10

const renderEmbeds = (documents: readonly string[]) => () =>
  h('main', documents.map((html) => h(ZennHtmlEmbed, { html })))

describe('ZennHtmlEmbed markup contract', () => {
  async function renderMarkup(documents: readonly string[]): Promise<string> {
    return renderToString(createSSRApp({ render: renderEmbeds(documents) }))
  }

  it('does not allow scripts in the embed', async () => {
    const html = await renderMarkup([FIRST])

    expect(html.match(/sandbox="([^"]*)"/)?.[1]).toBe('allow-same-origin')
  })

  it('has a label and a title for the iframe', async () => {
    const html = await renderMarkup([FIRST])

    expect(html).toMatch(/<div class="label"[^>]*>HTML の埋め込み<\/div>/)
    expect(html).toContain('title="HTML の埋め込み"')
  })

  it('puts each document in its own iframe', async () => {
    const html = await renderMarkup([FIRST, SECOND])
    const documents = [...html.matchAll(/srcdoc="([^"]*)"/g)].map(([, value]) =>
      value?.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"'),
    )

    expect(documents).toEqual([FIRST, SECOND])
  })
})

describe('ZennHtmlEmbed height contract', () => {
  let app: App | undefined
  let host: HTMLElement
  let notifyResize: (element?: unknown) => void
  let movements: EventTarget
  const measure = vi.fn()
  const panel = {}
  const disconnect = vi.fn()
  const embedded = {
    URL: 'about:srcdoc',
    contentHeight: LOW_HEIGHT,
    bodyScrollHeight: 0,
    bodyMargin: 0,
    bodyBorder: 0,
    scrollbarHeight: 0,
    viewportHeight: LOW_HEIGHT,
  }

  // happy-dom は要素の大きさを計算しないので、読み込みが終わった埋め込みの文書を差し替える。
  function createEmbeddedDocument() {
    const ownerDocument = {
      body: {
        clientTop: embedded.bodyBorder,
        get scrollHeight() {
          measure()
          return embedded.bodyScrollHeight
        },
        getBoundingClientRect: () => ({ top: embedded.bodyMargin }),
      },
      defaultView: { innerHeight: embedded.viewportHeight },
    }
    return {
      URL: embedded.URL,
      addEventListener: movements.addEventListener.bind(movements),
      documentElement: {
        ownerDocument,
        querySelectorAll: () => [panel],
        clientHeight: embedded.viewportHeight - embedded.scrollbarHeight,
        getBoundingClientRect: () => ({ top: 0, height: embedded.contentHeight }),
      },
    }
  }

  beforeEach(() => {
    movements = new EventTarget()
    host = document.createElement('div')
    document.body.append(host)
    Object.assign(embedded, {
      URL: 'about:srcdoc',
      contentHeight: LOW_HEIGHT,
      bodyScrollHeight: 0,
      bodyMargin: 0,
      bodyBorder: 0,
      scrollbarHeight: 0,
    })
    notifyResize = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          const { observed } = this
          notifyResize = (element) => {
            if (element === undefined || observed.has(element)) {
              callback()
            }
          }
        }

        observed = new Set<unknown>()
        observe(element: unknown) {
          this.observed.add(element)
        }

        disconnect = disconnect
      },
    )
    vi.spyOn(HTMLIFrameElement.prototype, 'contentDocument', 'get')
      .mockImplementation(() => createEmbeddedDocument() as unknown as Document)
    app = createApp({ render: renderEmbeds([FIRST]) })
  })

  afterEach(() => {
    app?.unmount()
    host.remove()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    disconnect.mockClear()
    measure.mockClear()
  })

  const frameOf = () => host.querySelector('iframe') as HTMLIFrameElement

  async function resizeTo(contentHeight: number): Promise<string | null> {
    embedded.contentHeight = contentHeight
    notifyResize()
    await nextTick()
    return frameOf().getAttribute('height')
  }

  it.each([
    ['the height of the content', HIGH_HEIGHT, HIGH_HEIGHT],
    ['a fraction rounded up', HIGH_HEIGHT + FRACTION, HIGH_HEIGHT + 1],
    ['exactly the limit', MAX_HEIGHT, MAX_HEIGHT],
    ['the limit for content one pixel higher', MAX_HEIGHT + 1, MAX_HEIGHT],
  ])('is %s', async (_, contentHeight, expected) => {
    app?.mount(host)

    expect(await resizeTo(contentHeight)).toBe(String(expected))
  })

  it('follows the content when it becomes lower', async () => {
    app?.mount(host)
    await resizeTo(HIGH_HEIGHT)

    expect(await resizeTo(LOW_HEIGHT)).toBe(String(LOW_HEIGHT))
  })

  it('is left to the browser for content that has no measurable height', async () => {
    app?.mount(host)

    expect(await resizeTo(0)).toBeNull()
  })

  it('stays the same when the content shrinks to no height', async () => {
    app?.mount(host)
    await resizeTo(LOW_HEIGHT)

    expect(await resizeTo(0)).toBe(String(LOW_HEIGHT))
  })

  it('includes the content that sticks out of the body', async () => {
    embedded.bodyScrollHeight = HIGH_HEIGHT
    embedded.bodyMargin = BODY_MARGIN
    app?.mount(host)

    expect(await resizeTo(LOW_HEIGHT)).toBe(String(HIGH_HEIGHT + BODY_MARGIN))
  })

  it('includes the top border of the body for the content that sticks out', async () => {
    embedded.bodyScrollHeight = HIGH_HEIGHT
    embedded.bodyBorder = BODY_BORDER
    app?.mount(host)

    expect(await resizeTo(LOW_HEIGHT)).toBe(String(HIGH_HEIGHT + BODY_BORDER))
  })

  it('follows a panel that opens and closes without resizing the html element', async () => {
    app?.mount(host)
    await resizeTo(LOW_HEIGHT)

    embedded.bodyScrollHeight = HIGH_HEIGHT
    notifyResize(panel)
    await nextTick()
    expect(frameOf().getAttribute('height')).toBe(String(HIGH_HEIGHT))

    embedded.bodyScrollHeight = 0
    notifyResize(panel)
    await nextTick()
    expect(frameOf().getAttribute('height')).toBe(String(LOW_HEIGHT))
  })

  it.each(['change', 'transitionend', 'animationend'])(
    'follows a panel that moves without resizing any element on %s',
    async (event) => {
      app?.mount(host)
      await resizeTo(LOW_HEIGHT)

      embedded.bodyScrollHeight = HIGH_HEIGHT
      movements.dispatchEvent(new Event(event))
      await nextTick()
      expect(frameOf().getAttribute('height')).toBe(String(HIGH_HEIGHT))

      embedded.bodyScrollHeight = 0
      movements.dispatchEvent(new Event(event))
      await nextTick()
      expect(frameOf().getAttribute('height')).toBe(String(LOW_HEIGHT))
    },
  )

  it('is measured once per movement even after the embed is loaded again', () => {
    app?.mount(host)
    frameOf().dispatchEvent(new Event('load'))
    measure.mockClear()

    movements.dispatchEvent(new Event('change'))

    expect(measure).toHaveBeenCalledOnce()
  })

  it('includes the horizontal scrollbar', async () => {
    embedded.scrollbarHeight = SCROLLBAR_HEIGHT
    app?.mount(host)

    expect(await resizeTo(LOW_HEIGHT)).toBe(String(LOW_HEIGHT + SCROLLBAR_HEIGHT))
  })

  it('is not decided from the blank document before loading', async () => {
    embedded.URL = 'about:blank'
    app?.mount(host)
    expect(await resizeTo(HIGH_HEIGHT)).toBeNull()

    embedded.URL = 'about:srcdoc'
    frameOf().dispatchEvent(new Event('load'))
    expect(await resizeTo(HIGH_HEIGHT)).toBe(String(HIGH_HEIGHT))
  })

  it('is no longer measured after leaving the page', () => {
    app?.mount(host)
    disconnect.mockClear()
    measure.mockClear()

    app?.unmount()
    app = undefined
    movements.dispatchEvent(new Event('change'))

    expect(disconnect).toHaveBeenCalled()
    expect(measure).not.toHaveBeenCalled()
  })
})
