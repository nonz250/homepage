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
})
