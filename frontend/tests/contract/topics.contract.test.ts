import { describe, expect, it } from 'vitest'
import { articleFrontmatterSchema } from '../../content/schema/article'
import { buildTagRoutes } from '../../utils/prerender/buildTagRoutes'

/**
 * 原稿の topics に書いた日本語、大文字、記号が、サイトに書いたとおりに
 * 出ることの契約テスト。
 */

const TOPICS = ['Twitter', 'Laravel', 'Vue.js', 'Webサービス', '個人開発']

describe('topics in the site schema', () => {
  const accepts = (fields: Record<string, unknown>): boolean =>
    articleFrontmatterSchema.safeParse({
      title: 'サンプル記事',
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

describe('tag pages of the site', () => {
  it.each(['個人開発', 'Vue.js', 'C++'])('has a page for %s', (topic) => {
    expect(buildTagRoutes([topic])).toEqual([`/articles/tags/${topic}`])
  })

  it.each(['C#', '100%', 'CI/CD', 'Why?', '#', '%', '/', '?'])(
    'skips only the page of %j, which cannot be built',
    (topic) => {
      expect(buildTagRoutes(['vue', topic, '個人開発'])).toEqual([
        '/articles/tags/vue',
        '/articles/tags/個人開発',
      ])
    },
  )
})
