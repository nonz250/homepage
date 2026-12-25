// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import ArticleCard from '../../components/parts/ArticleCard.vue'
import ArticleHeader from '../../components/parts/ArticleHeader.vue'
import { articleFrontmatterSchema } from '../../content/schema/article'
import { toArticle } from '../../utils/article/articleVisibility'

/**
 * 記事のカードと記事ページの見出しに出る、アーカイブマークの契約テスト。
 */

const ARTICLE_TITLE = '古い記事'
const PUBLISHED_AT = '2019-12-22 21:00'
const UPDATED_AT = '2022-08-03 23:09'
const TOPIC = 'php'
const DATES_TEXT = '作成 2019-12-22 21:00更新 2022-08-03 23:09'
const DRAFT_TEXT = 'Draft'
const MARK_TEXT = 'アーカイブ'

const NON_BOOLEANS = ['true', '', 1, null] as const

describe.each([
  { name: 'ArticleCard', component: ArticleCard },
  { name: 'ArticleHeader', component: ArticleHeader },
])('archive mark contract ($name)', ({ component }) => {
  let app: App
  let host: HTMLElement

  function mountArticle(fields: { archived?: unknown }, isDraft = false): void {
    const article = toArticle({
      stem: 'sample',
      title: ARTICLE_TITLE,
      topics: [TOPIC],
      published: !isDraft,
      published_at: PUBLISHED_AT,
      updated_at: UPDATED_AT,
      ...fields,
    })
    app = createApp({ render: () => h(component, { article, isDraft }) })
    app.component('NuxtLink', (_props, { slots }) => h('a', slots.default?.()))
    app.mount(host)
  }

  const visibleText = () => host.textContent?.replace(/\s+/g, ' ').trim()

  beforeEach(() => {
    host = document.createElement('div')
  })

  afterEach(() => {
    app.unmount()
  })

  it('appears once between the dates and the topics of an archived article', () => {
    mountArticle({ archived: true })

    expect(visibleText()?.split(MARK_TEXT).map((text) => text.trim())).toEqual([
      expect.stringMatching(new RegExp(`${DATES_TEXT}$`)),
      TOPIC,
    ])
  })

  it('appears together with the draft badge', () => {
    mountArticle({ archived: true }, true)

    expect(visibleText()).toContain(DRAFT_TEXT)
    expect(visibleText()).toContain(MARK_TEXT)
  })

  it.each([
    { label: 'false', fields: { archived: false } },
    { label: 'omitted', fields: {} },
    ...NON_BOOLEANS.map((archived) => ({
      label: `the non-boolean ${JSON.stringify(archived)}`,
      fields: { archived },
    })),
  ])('does not appear when archived is $label', ({ fields }) => {
    mountArticle(fields)

    expect(visibleText()).toContain(ARTICLE_TITLE)
    expect(visibleText()).not.toContain(MARK_TEXT)
  })
})

describe('archived in the site schema', () => {
  const parse = (fields: { archived?: unknown }) =>
    articleFrontmatterSchema.safeParse({
      title: ARTICLE_TITLE,
      type: 'tech',
      ...fields,
    })

  it.each([
    { label: 'true', fields: { archived: true }, expected: true },
    { label: 'false', fields: { archived: false }, expected: false },
    { label: 'omitted', fields: {}, expected: false },
  ])('is $expected when it is $label', ({ fields, expected }) => {
    expect(parse(fields).data?.archived).toBe(expected)
  })

  it.each(NON_BOOLEANS)('rejects the non-boolean %j', (archived) => {
    expect(parse({ archived }).success).toBe(false)
  })
})
