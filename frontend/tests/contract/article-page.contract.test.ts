// @vitest-environment happy-dom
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
} from 'vue'
import ArticlePage from '../../pages/articles/[...slug].vue'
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
const UNAVAILABLE_MESSAGE =
  'この記事は、公開されていないか削除されたため表示できません。'

const PUBLISHED = {
  article: toArticle({
    stem: ARTICLE_SLUG,
    title: ARTICLE_TITLE,
    published: true,
  }),
  content: {},
}

type PageData = typeof PUBLISHED | null

interface HeadInput {
  readonly title?: string | (() => string)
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

  async function openThenRefresh(...refreshed: PageData[]): Promise<void> {
    data.value = PUBLISHED
    app = createApp({ render: () => h(Suspense, null, [h(ArticlePage)]) })
    app.component('ContentRenderer', { render: () => h('p', ARTICLE_BODY) })
    app.mount(host)
    await vi.waitFor(() => expect(host.textContent).toContain(ARTICLE_BODY))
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
      public: { baseUrl: 'https://example.com' },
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
})
