// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import ArticleCard from '../../components/parts/ArticleCard.vue'
import ArticleHeader from '../../components/parts/ArticleHeader.vue'
import { toArticle } from '../../utils/article/articleVisibility'

/**
 * 記事のカードと記事ページの見出しに出る、作成日時と更新日時の契約テスト。
 */

const ARTICLE_TITLE = '日時を確かめる記事'
const RSS_LINK_TEXT = 'RSS'
const PUBLISHED_AT = '2026-04-23 21:00'
const UPDATED_AT = '2026-04-23T15:00:00Z'
const CREATED_TEXT = '作成 2026-04-23 21:00'
const UPDATED_TEXT = '更新 2026-04-24 00:00'
const CREATED_ATTRIBUTE = '2026-04-23T21:00:00+09:00'
const UPDATED_ATTRIBUTE = '2026-04-24T00:00:00+09:00'

interface ArticleDateFields {
  readonly published_at?: string
  readonly updated_at?: string
}

describe.each([
  { name: 'ArticleCard', component: ArticleCard, beforeDates: ARTICLE_TITLE },
  {
    name: 'ArticleHeader',
    component: ArticleHeader,
    beforeDates: `${ARTICLE_TITLE}${RSS_LINK_TEXT}`,
  },
])('article dates contract ($name)', ({ component, beforeDates }) => {
  let app: App
  let host: HTMLElement

  function mountArticle(dates: ArticleDateFields): void {
    const article = toArticle({
      stem: 'sample',
      title: ARTICLE_TITLE,
      published: false,
      ...dates,
    })
    app = createApp({ render: () => h(component, { article }) })
    app.component('NuxtLink', (_props, { slots }) => h('a', slots.default?.()))
    app.mount(host)
  }

  const visibleText = () => host.textContent?.replace(/\s+/g, ' ').trim()

  const datetimeAttributes = () =>
    [...host.querySelectorAll('time')].map((time) => time.getAttribute('datetime'))

  beforeEach(() => {
    host = document.createElement('div')
  })

  afterEach(() => {
    app.unmount()
  })

  it('shows the created date time before the updated one', () => {
    mountArticle({ published_at: PUBLISHED_AT, updated_at: UPDATED_AT })

    expect(visibleText()).toBe(`${beforeDates}${CREATED_TEXT}${UPDATED_TEXT}`)
    expect(datetimeAttributes()).toEqual([CREATED_ATTRIBUTE, UPDATED_ATTRIBUTE])
  })

  it.each([undefined, '', 'abc'])(
    'shows only the created date time when updated_at is %j',
    (updated_at) => {
      mountArticle({ published_at: PUBLISHED_AT, updated_at })

      expect(visibleText()).toBe(`${beforeDates}${CREATED_TEXT}`)
      expect(datetimeAttributes()).toEqual([CREATED_ATTRIBUTE])
    },
  )

  it('shows no date for a draft without any date', () => {
    mountArticle({})

    expect(visibleText()).toBe(beforeDates)
    expect(datetimeAttributes()).toEqual([])
  })

  it('shows only the updated date time for a draft without published_at', () => {
    mountArticle({ updated_at: UPDATED_AT })

    expect(visibleText()).toBe(`${beforeDates}${UPDATED_TEXT}`)
    expect(datetimeAttributes()).toEqual([UPDATED_ATTRIBUTE])
  })
})
