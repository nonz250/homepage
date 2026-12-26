import { describe, expect, it } from 'vitest'
import { buildTagRoutes } from '../../utils/prerender/buildTagRoutes'

/**
 * 原稿の topics に書いた日本語、大文字、記号が、サイトに書いたとおりに
 * 出ることの契約テスト。
 */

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
