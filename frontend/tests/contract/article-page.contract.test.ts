// @vitest-environment happy-dom
import type { ArticlesCollectionItem } from '@nuxt/content'
import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  computed,
  createApp,
  h,
  nextTick,
  shallowRef,
  Suspense,
  toValue,
  type App,
  type MaybeRefOrGetter,
} from 'vue'
import ArticlePage from '../../pages/articles/[...slug].vue'
import type { ArticleMetaEntry } from '../../types/seo-meta'
import { toArticle } from '../../utils/article/articleVisibility'

vi.mock('#imports', () => ({
  queryCollection: vi.fn(),
  useRuntimeConfig: vi.fn(),
}))
vi.mock('~/composables/useContentPreview', () => ({
  useContentPreview: () => false,
}))

const ARTICLE_SLUG = 'sample'
const ARTICLE_TITLE = '公開中の記事'
const ARTICLE_BODY = '記事の本文'
const BASE_URL = 'https://example.com'
const SCROLL_MARGIN_PX = 80
const VIEWPORT_HEIGHT_PX = 800
const ARTICLE_HEIGHT_PX = 4000
const FAR_BELOW_PX = 1000
const TOC_HEIGHT_PX = 100
const LINK_HEIGHT_PX = 40
const UNAVAILABLE_MESSAGE =
  'この記事は、公開されていないか削除されたため表示できません。'

// 目次のデータは手で書かない。実際の記事の形とずれても気づけない。
async function publish(markdown: string) {
  const { toc } = await parseMarkdown(markdown)
  return {
    article: toArticle({
      stem: ARTICLE_SLUG,
      title: ARTICLE_TITLE,
      published: true,
    }),
    content: {
      body: { type: 'minimark', value: [], toc },
    } satisfies Pick<ArticlesCollectionItem, 'body'>,
  }
}

const PUBLISHED = await publish(ARTICLE_BODY)

type PageData = typeof PUBLISHED | null

interface HeadInput {
  readonly title?: string | (() => string)
  readonly meta?: MaybeRefOrGetter<readonly ArticleMetaEntry[]>
}

describe('article page contract', () => {
  const data = shallowRef<PageData>(null)
  let app: App
  let host: HTMLElement
  let heads: HeadInput[]
  let slugParam: string[]
  let dataKeys: string[]

  const pageTitle = () =>
    heads.map(({ title }) => toValue(title)).find((title) => title !== undefined)

  const metaContents = (key: string) =>
    heads
      .flatMap(({ meta }) => toValue(meta) ?? [])
      .filter((entry) =>
        'property' in entry ? entry.property === key : entry.name === key,
      )
      .map(({ content }) => content)

  const tocNavs = () => [
    ...host.querySelectorAll<HTMLElement>('nav[aria-label="目次"]'),
  ]

  const closedToc = () => host.querySelector('nav[aria-label="目次"] > details')

  const linksOf = (toc: HTMLElement) => [...toc.querySelectorAll('a')]

  async function openArticle(opened: typeof PUBLISHED): Promise<void> {
    data.value = opened
    app = createApp({ render: () => h(Suspense, null, [h(ArticlePage)]) })
    app.component('ContentRenderer', { render: () => h('p', ARTICLE_BODY) })
    app.mount(host)
    await vi.waitFor(() => expect(host.textContent).toContain(ARTICLE_BODY))
  }

  async function openThenRefresh(...refreshed: PageData[]): Promise<void> {
    await openArticle(PUBLISHED)
    for (const next of refreshed) {
      data.value = next
      await nextTick()
    }
  }

  beforeEach(() => {
    heads = []
    slugParam = [ARTICLE_SLUG]
    dataKeys = []
    host = document.createElement('div')
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('useRoute', () => ({ params: { slug: slugParam } }))
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: { baseUrl: BASE_URL },
    }))
    vi.stubGlobal('useHead', (head: HeadInput) => heads.push(head))
    vi.stubGlobal('useAsyncData', async (key: string) => {
      dataKeys.push(key)
      return { data, error: shallowRef(undefined) }
    })
  })

  afterEach(() => {
    app.unmount()
    vi.unstubAllGlobals()
  })

  it.each([
    { url: 'without a trailing slash', param: [ARTICLE_SLUG] },
    { url: 'with a trailing slash', param: [ARTICLE_SLUG, ''] },
  ])('uses the same data key for a URL $url', async ({ param }) => {
    slugParam = param
    await openThenRefresh()

    expect(dataKeys).toEqual([`article:${ARTICLE_SLUG}`])
  })

  it.each(['og:image', 'og:image:secure_url', 'twitter:image'])(
    'points %s to the image of the article',
    async (key) => {
      await openThenRefresh()

      expect(metaContents(key)).toEqual([`${BASE_URL}/ogp/${ARTICLE_SLUG}.png`])
    },
  )

  it('tells that the article is unavailable when it is unpublished or deleted while open', async () => {
    await openThenRefresh(null)

    expect(host.textContent).toContain(UNAVAILABLE_MESSAGE)
    expect(host.textContent).not.toContain(ARTICLE_BODY)
    expect(pageTitle()).toBe('Article not found - Nozomi Hosaka')
  })

  it('shows the article again when it becomes available', async () => {
    await openThenRefresh(null, PUBLISHED)

    expect(host.textContent).toContain(ARTICLE_BODY)
    expect(host.textContent).not.toContain(UNAVAILABLE_MESSAGE)
    expect(pageTitle()).toBe(`${ARTICLE_TITLE} - Nozomi Hosaka`)
  })

  it('lists the same headings in the order of the article beside and before the body', async () => {
    await openArticle(await publish('## はじめに\n\n### 準備\n\n## おわりに'))

    const headings = ['はじめに', '準備', 'おわりに']
    expect(
      tocNavs().map((toc) => linksOf(toc).map((link) => link.textContent)),
    ).toEqual([headings, headings])
  })

  it('links headings with the same text to different places', async () => {
    await openArticle(await publish('## まとめ\n\n## まとめ'))

    const hrefs = ['#まとめ', '#まとめ-1']
    expect(
      tocNavs().map((toc) =>
        linksOf(toc).map((link) => link.getAttribute('href')),
      ),
    ).toEqual([hrefs, hrefs])
  })

  it('keeps the table of contents before the body closed at first', async () => {
    await openArticle(await publish('## はじめに'))

    expect(closedToc()).not.toBeNull()
    expect(closedToc()?.hasAttribute('open')).toBe(false)
  })

  it.each([
    { content: 'no headings', markdown: ARTICLE_BODY },
    { content: 'only an h4 heading', markdown: '#### 補足' },
  ])(
    'shows the article without a table of contents when it has $content',
    async ({ markdown }) => {
      await openArticle(await publish(markdown))

      expect(tocNavs()).toEqual([])
      expect(host.textContent).toContain(ARTICLE_BODY)
    },
  )

  it('removes the table of contents when the article is unpublished while open', async () => {
    await openArticle(await publish('## はじめに'))
    data.value = null
    await nextTick()

    expect(tocNavs()).toEqual([])
    expect(host.textContent).toContain(UNAVAILABLE_MESSAGE)
  })

  describe('while reading', () => {
    const headingTops = new Map<string, number>()
    let observers: { notify: () => void; disconnect: () => void }[]

    async function openLongArticle(tops: Record<string, number>) {
      Object.entries(tops).forEach(([id, top]) => headingTops.set(id, top))
      const ids = Object.keys(tops)
      document.body.append(host)
      for (const id of ids) {
        const heading = document.createElement('h2')
        heading.id = id
        heading.style.scrollMarginTop = `${SCROLL_MARGIN_PX}px`
        heading.getBoundingClientRect = () =>
          new DOMRect(0, headingTops.get(id)! - window.scrollY)
        document.body.append(heading)
      }
      await openArticle(await publish(ids.map((id) => `## ${id}`).join('\n\n')))
      await waitForFrame()
    }

    async function waitForFrame() {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      await nextTick()
    }

    async function scrollTo(top: number) {
      window.scrollTo(0, top)
      window.dispatchEvent(new Event('scroll'))
      await waitForFrame()
    }

    const currentLinks = () =>
      [...host.querySelectorAll('[aria-current]')].map((link) => [
        link.textContent,
        link.getAttribute('aria-current'),
      ])

    beforeEach(() => {
      observers = []
      vi.stubGlobal(
        'ResizeObserver',
        class {
          disconnect = vi.fn()
          constructor(readonly notify: () => void) {
            observers.push(this)
          }
          observe() {}
        },
      )
      vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(
        ARTICLE_HEIGHT_PX,
      )
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(
        VIEWPORT_HEIGHT_PX,
      )
    })

    afterEach(() => {
      vi.restoreAllMocks()
      window.scrollTo(0, 0)
      document.body.innerHTML = ''
      headingTops.clear()
    })

    it('marks no heading until the reader reaches the first one', async () => {
      await openLongArticle({ はじめに: FAR_BELOW_PX })
      expect(currentLinks()).toEqual([])

      await scrollTo(FAR_BELOW_PX / 2)
      expect(currentLinks()).toEqual([])
    })

    it('marks only the heading being read and moves on to the next one', async () => {
      await openLongArticle({
        はじめに: FAR_BELOW_PX,
        おわりに: FAR_BELOW_PX * 2,
      })

      await scrollTo(FAR_BELOW_PX)
      expect(currentLinks()).toEqual([['はじめに', 'true']])

      await scrollTo(FAR_BELOW_PX * 2)
      expect(currentLinks()).toEqual([['おわりに', 'true']])
    })

    it('marks the heading that stops at its scroll margin after a jump from the table of contents', async () => {
      await openLongArticle({
        はじめに: FAR_BELOW_PX,
        おわりに: FAR_BELOW_PX * 2,
      })

      await scrollTo(FAR_BELOW_PX * 2 - SCROLL_MARGIN_PX)
      expect(currentLinks()).toEqual([['おわりに', 'true']])
    })

    it('skips a heading in a closed accordion and marks it once opened', async () => {
      await openLongArticle({
        はじめに: FAR_BELOW_PX,
        補足: FAR_BELOW_PX + 1,
      })
      const accordion = document.createElement('details')
      accordion.append(document.getElementById('補足')!)
      document.body.append(accordion)

      await scrollTo(FAR_BELOW_PX * 2)
      expect(currentLinks()).toEqual([['はじめに', 'true']])

      accordion.open = true
      await scrollTo(FAR_BELOW_PX * 2)
      expect(currentLinks()).toEqual([['補足', 'true']])
    })

    it('marks the right heading when the body grows without scrolling', async () => {
      await openLongArticle({
        はじめに: FAR_BELOW_PX,
        おわりに: FAR_BELOW_PX * 2,
      })
      await scrollTo(FAR_BELOW_PX * 2)

      headingTops.set('おわりに', FAR_BELOW_PX * 3)
      observers.forEach(({ notify }) => notify())
      await waitForFrame()

      expect(currentLinks()).toEqual([['はじめに', 'true']])
    })

    describe('when the table of contents is taller than the screen', () => {
      const HEADINGS = {
        はじめに: FAR_BELOW_PX,
        準備: FAR_BELOW_PX + VIEWPORT_HEIGHT_PX,
        実装: FAR_BELOW_PX * 2,
        おわりに: FAR_BELOW_PX * 3,
      }

      const sideToc = () => tocNavs()[0]!

      async function openWithTallToc() {
        await openLongArticle(HEADINGS)
        const toc = sideToc()
        toc.getBoundingClientRect = () => new DOMRect(0, 0, 0, TOC_HEIGHT_PX)
        linksOf(toc).forEach((link, index) => {
          link.getBoundingClientRect = () =>
            new DOMRect(
              0,
              index * LINK_HEIGHT_PX - toc.scrollTop,
              0,
              LINK_HEIGHT_PX,
            )
        })
      }

      const isVisible = (link: HTMLElement) => {
        const { top, bottom } = link.getBoundingClientRect()
        return top >= 0 && bottom <= TOC_HEIGHT_PX
      }

      it('keeps the heading being read in sight in both directions', async () => {
        await openWithTallToc()
        const links = linksOf(sideToc())

        await scrollTo(HEADINGS.おわりに)
        expect(isVisible(links.at(-1)!)).toBe(true)

        await scrollTo(HEADINGS.はじめに - SCROLL_MARGIN_PX)
        expect(isVisible(links[0]!)).toBe(true)
      })

      it('returns to its own top when the reader jumps back to the top of the article', async () => {
        await openWithTallToc()
        await scrollTo(HEADINGS.おわりに)
        expect(sideToc().scrollTop).toBeGreaterThan(0)

        await scrollTo(0)
        expect(sideToc().scrollTop).toBe(0)
      })

      it('keeps the link focused by the keyboard in sight while the article scrolls', async () => {
        await openWithTallToc()
        const toc = sideToc()
        const lastLink = linksOf(toc).at(-1)!
        const query = toc.querySelector.bind(toc)
        // happy-dom は、キーボードで移動したかどうかを区別しない。
        vi.spyOn(toc, 'querySelector').mockImplementation(
          (selector: string) =>
            selector === ':focus-visible' ? lastLink : query(selector),
        )
        lastLink.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
        expect(isVisible(lastLink)).toBe(true)

        await scrollTo(HEADINGS.はじめに)
        expect(isVisible(lastLink)).toBe(true)
      })
    })

    it.each([
      { toc: 'has more items than it can show', hiddenHeight: 1, keeps: true },
      { toc: 'shows every item', hiddenHeight: 0, keeps: false },
    ])(
      'keeps the wheel from scrolling the article only while the table of contents scrolls: $toc',
      async ({ hiddenHeight, keeps }) => {
        await openLongArticle({ はじめに: FAR_BELOW_PX })
        const [toc] = tocNavs()
        vi.spyOn(toc!, 'clientHeight', 'get').mockReturnValue(TOC_HEIGHT_PX)
        vi.spyOn(toc!, 'scrollHeight', 'get').mockReturnValue(
          TOC_HEIGHT_PX + hiddenHeight,
        )

        observers.forEach(({ notify }) => notify())
        await nextTick()

        expect(toc!.classList.contains('is-scrollable')).toBe(keeps)
      },
    )

    it('lets the wheel scroll the article again when the window grows to show every item', async () => {
      await openLongArticle({ はじめに: FAR_BELOW_PX })
      const [toc] = tocNavs()
      const clientHeight = vi
        .spyOn(toc!, 'clientHeight', 'get')
        .mockReturnValue(TOC_HEIGHT_PX / 2)
      vi.spyOn(toc!, 'scrollHeight', 'get').mockReturnValue(TOC_HEIGHT_PX)
      observers.forEach(({ notify }) => notify())
      await nextTick()
      expect(toc!.classList.contains('is-scrollable')).toBe(true)

      clientHeight.mockReturnValue(TOC_HEIGHT_PX)
      observers.forEach(({ notify }) => notify())
      await nextTick()

      expect(toc!.classList.contains('is-scrollable')).toBe(false)
    })

    it('marks the right heading when only the height of the window changes', async () => {
      await openLongArticle({
        はじめに: FAR_BELOW_PX,
        おわりに: ARTICLE_HEIGHT_PX - LINK_HEIGHT_PX,
      })
      await scrollTo(ARTICLE_HEIGHT_PX - VIEWPORT_HEIGHT_PX)
      expect(currentLinks()).toEqual([['おわりに', 'true']])

      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(
        VIEWPORT_HEIGHT_PX / 2,
      )
      window.dispatchEvent(new Event('resize'))
      await waitForFrame()

      expect(currentLinks()).toEqual([['はじめに', 'true']])
    })

    it('stops watching the page when the article is unpublished while open', async () => {
      await openLongArticle({ はじめに: FAR_BELOW_PX })
      const removeListener = vi.spyOn(window, 'removeEventListener')

      data.value = null
      await nextTick()

      expect(observers.length).toBeGreaterThan(0)
      observers.forEach(({ disconnect }) =>
        expect(disconnect).toHaveBeenCalledOnce(),
      )
      expect(removeListener.mock.calls.map(([type]) => type)).toEqual(
        expect.arrayContaining(['scroll', 'resize']),
      )
    })
  })
})
