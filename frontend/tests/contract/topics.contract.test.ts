// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import ArticleCard from '../../components/parts/ArticleCard.vue'
import ArticleHeader from '../../components/parts/ArticleHeader.vue'
import { articleFrontmatterSchema } from '../../content/schema/article'
import { toArticle } from '../../utils/article/articleVisibility'
import { buildTagRoutes } from '../../utils/prerender/buildTagRoutes'
import { buildTagsIndex } from '../../utils/prerender/buildTagsIndex'

/**
 * 原稿の topics に書いた日本語、大文字、記号が、サイトに書いたとおりに
 * 出ることの契約テスト。
 */

const SLUG = 'sample'
const ARTICLE_TITLE = 'サンプル記事'
const PUBLISHED_AT = '2026-01-01 21:00'
const BUILD_TIME = new Date('2026-06-01T00:00:00Z')
const TOPICS = ['Twitter', 'Laravel', 'Vue.js', 'Webサービス', '個人開発']

describe('topics in the site schema', () => {
  const accepts = (fields: Record<string, unknown>): boolean =>
    articleFrontmatterSchema.safeParse({
      title: ARTICLE_TITLE,
      type: 'tech',
      ...fields,
    }).success

  it('accepts five topics with Japanese, uppercase letters and symbols', () => {
    expect(accepts({ topics: TOPICS })).toBe(true)
  })

  it.each([
    { label: 'a sixth topic', topics: [...TOPICS, 'ai'] },
    { label: 'an empty topic', topics: [''] },
    { label: 'a half-width space', topics: ['Vue js'] },
    { label: 'a full-width space', topics: ['Vue　js'] },
  ])('rejects $label', ({ topics }) => {
    expect(accepts({ topics })).toBe(false)
  })

  it('rejects qiitaTags', () => {
    expect(accepts({ topics: TOPICS, qiitaTags: ['Vue.js'] })).toBe(false)
  })
})

describe.each([
  { name: 'ArticleCard', component: ArticleCard },
  { name: 'ArticleHeader', component: ArticleHeader },
])('topics on the page ($name)', ({ component }) => {
  let app: App
  let host: HTMLElement

  beforeEach(() => {
    const article = toArticle({
      stem: SLUG,
      title: ARTICLE_TITLE,
      topics: ['個人開発', 'Vue.js'],
      published: true,
      published_at: PUBLISHED_AT,
    })
    host = document.createElement('div')
    app = createApp({ render: () => h(component, { article, isDraft: false }) })
    app.component('NuxtLink', (_props, { slots }) => h('a', slots.default?.()))
    app.mount(host)
  })

  afterEach(() => {
    app.unmount()
  })

  it.each(['個人開発', 'Vue.js'])('shows %s as written', (topic) => {
    expect(host.textContent).toContain(topic)
  })
})

describe('tags index of the site', () => {
  it('lists every topic as written, including topics without a tag page', () => {
    const article = {
      slug: SLUG,
      topics: ['個人開発', 'Vue.js', 'C#'],
      published: true,
      published_at: PUBLISHED_AT,
      site: true,
    }

    const index = buildTagsIndex([article], BUILD_TIME, {
      preview: false,
      nodeEnv: 'production',
    })

    expect(index).toEqual({ 個人開発: [SLUG], 'Vue.js': [SLUG], 'C#': [SLUG] })
  })
})

describe('tag pages of the site', () => {
  it.each(['個人開発', 'Vue.js', 'C++'])('has a page for %s', (topic) => {
    expect(buildTagRoutes([topic])).toEqual([`/articles/tags/${topic}`])
  })

  it.each(['C#', '100%', 'CI/CD', 'Why?', 'A\\B', '#', '%', '/', '?', '\\'])(
    'skips only the page of %j, which cannot be built at its URL',
    (topic) => {
      expect(buildTagRoutes(['vue', topic, '個人開発'])).toEqual([
        '/articles/tags/vue',
        '/articles/tags/個人開発',
      ])
    },
  )
})
