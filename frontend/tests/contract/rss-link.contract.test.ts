// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, Suspense, type App, type Component } from 'vue'
import ArticleHeader from '../../components/parts/ArticleHeader.vue'
import ArticlesPage from '../../pages/articles/index.vue'
import { toArticle, type Article } from '../../utils/article/articleVisibility'

/**
 * 記事一覧ページと記事ページに置く、RSS フィードへのリンクの契約テスト。
 */

const FEED_URL = '/feed.xml'
const LINK_NAME = 'RSS フィード'
const LINK_TEXT = 'RSS'
const PAGE_TITLE = 'Articles'
const EMPTY_MESSAGE = 'まだ記事がありません。'
const PUBLISHED_AT = '2026-04-23 21:00'

const listed = vi.hoisted(() => ({ articles: [] as unknown[] }))

vi.mock('~/composables/useArticles', () => ({
  useArticles: async () => listed.articles,
}))
vi.mock('~/composables/useContentPreview', () => ({
  useContentPreview: () => false,
}))

function articleOf(slug: string, published_at?: string): Article {
  return toArticle({ stem: slug, title: slug, published: true, published_at })
}

describe('rss link contract', () => {
  let app: App
  let host: HTMLElement

  const feedLinks = () => [
    ...host.querySelectorAll<HTMLAnchorElement>(`a[href="${FEED_URL}"]`),
  ]

  function mount(component: Component, props = {}): void {
    app = createApp({
      render: () => h(Suspense, null, [h(component, props)]),
    })
    app.component('NuxtLink', (_props, { slots }) => h('a', slots.default?.()))
    app.mount(host)
  }

  async function openList(articles: Article[]): Promise<void> {
    listed.articles = articles
    mount(ArticlesPage)
    await vi.waitFor(() => expect(host.querySelector('h1')).not.toBeNull())
  }

  beforeEach(() => {
    host = document.createElement('div')
    vi.stubGlobal('useHead', () => undefined)
  })

  afterEach(() => {
    app.unmount()
    vi.unstubAllGlobals()
  })

  it('has a name for screen readers that contains the visible text', async () => {
    await openList([])

    const [link] = feedLinks()
    expect(link?.getAttribute('aria-label')).toBe(LINK_NAME)
    expect(link?.textContent?.trim()).toBe(LINK_TEXT)
  })

  it('appears once, right after the title of the article list', async () => {
    await openList([
      articleOf('first', PUBLISHED_AT),
      articleOf('second', PUBLISHED_AT),
    ])

    const heading = host.querySelector('h1')
    expect(heading?.textContent?.trim()).toBe(PAGE_TITLE)
    expect(feedLinks()).toEqual([heading?.nextElementSibling])
  })

  it('appears in the article list without any article', async () => {
    await openList([])

    expect(host.textContent).toContain(EMPTY_MESSAGE)
    expect(feedLinks()).toHaveLength(1)
  })

  it('appears once, right before the dates of the article', () => {
    mount(ArticleHeader, { article: articleOf('sample', PUBLISHED_AT) })

    const dates = host.querySelector('time')?.closest('div')
    expect(dates).toBeTruthy()
    expect(feedLinks()).toEqual([dates?.previousElementSibling])
  })

  it('appears in an article without any date', () => {
    mount(ArticleHeader, { article: articleOf('sample') })

    expect(host.querySelector('time')).toBeNull()
    expect(feedLinks()).toHaveLength(1)
  })
})
