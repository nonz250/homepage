// @vitest-environment happy-dom
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import ArticleCard from '../../components/parts/ArticleCard.vue'
import ArticleHeader from '../../components/parts/ArticleHeader.vue'
import { articleFrontmatterSchema } from '../../content/schema/article'
import { toArticle } from '../../utils/article/articleVisibility'
import { buildTagsIndex } from '../../utils/prerender/buildTagsIndex'
import { loadArticlesFromFs } from '../../utils/prerender/loadArticlesFromFs'

/**
 * Qiita 用のタグを書いた原稿を、サイトが受け付け、サイトのタグには出さない
 * ことの契約テスト。
 */

const SLUG = 'sample'
const ARTICLE_TITLE = 'サンプル記事'
const PUBLISHED_AT = '2026-01-01 21:00'
const BUILD_TIME = new Date('2026-06-01T00:00:00Z')
const TOPIC = 'twitter'
const QIITA_TAG = 'Vue.js'

const NON_STRING_ARRAYS = [QIITA_TAG, null, [1]] as const

describe('qiitaTags in the site schema', () => {
  const parse = (fields: { qiitaTags?: unknown }) =>
    articleFrontmatterSchema.safeParse({
      title: ARTICLE_TITLE,
      type: 'tech',
      ...fields,
    })

  it('accepts tags that cannot be written in topics', () => {
    const qiitaTags = ['Twitter', 'Laravel', 'Vue.js', 'Webサービス', '個人開発']

    expect(parse({ qiitaTags }).data?.qiitaTags).toEqual(qiitaTags)
  })

  it('can be omitted', () => {
    expect(parse({}).success).toBe(true)
  })

  it.each(NON_STRING_ARRAYS.map((qiitaTags) => ({ qiitaTags })))(
    'rejects a value that is not an array of strings: $qiitaTags',
    ({ qiitaTags }) => {
      expect(parse({ qiitaTags }).success).toBe(false)
    },
  )
})

describe.each([
  { name: 'ArticleCard', component: ArticleCard },
  { name: 'ArticleHeader', component: ArticleHeader },
])('topics on the site ($name)', ({ component }) => {
  let app: App
  let host: HTMLElement

  beforeEach(() => {
    const manuscript = {
      stem: SLUG,
      title: ARTICLE_TITLE,
      topics: [TOPIC],
      qiitaTags: [QIITA_TAG],
      published: true,
      published_at: PUBLISHED_AT,
    }
    const article = toArticle(manuscript)
    host = document.createElement('div')
    app = createApp({ render: () => h(component, { article, isDraft: false }) })
    app.component('NuxtLink', (_props, { slots }) => h('a', slots.default?.()))
    app.mount(host)
  })

  afterEach(() => {
    app.unmount()
  })

  it('shows the topics without qiitaTags', () => {
    expect(host.textContent).toContain(TOPIC)
    expect(host.textContent).not.toContain(QIITA_TAG)
  })
})

describe('tags index of the site', () => {
  let articlesDir: string

  beforeEach(() => {
    articlesDir = mkdtempSync(join(tmpdir(), 'qiita-tags-'))
  })

  afterEach(() => {
    rmSync(articlesDir, { recursive: true, force: true })
  })

  it('lists the topics without qiitaTags', () => {
    writeFileSync(
      join(articlesDir, `${SLUG}.md`),
      [
        '---',
        `title: "${ARTICLE_TITLE}"`,
        `topics: ["${TOPIC}"]`,
        `qiitaTags: ["${QIITA_TAG}"]`,
        'published: true',
        `published_at: "${PUBLISHED_AT}"`,
        '---',
        '',
      ].join('\n'),
    )

    const index = buildTagsIndex(loadArticlesFromFs(articlesDir), BUILD_TIME, {
      preview: false,
      nodeEnv: 'production',
    })

    expect(index).toEqual({ [TOPIC]: [SLUG] })
  })
})
