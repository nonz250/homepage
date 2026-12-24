import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comparePublishedAtDesc } from '../../utils/article/comparePublishedAt'
import { buildRssFeed } from '../../utils/rss/buildRssFeed'

/**
 * `published_at` を日時として読む処理の契約テスト。
 *
 * タイムゾーンの無い日時は、実行する環境によって違う時刻に読まれうる。
 * ローカルの日本時間だけで確かめると CI の UTC での誤りに気付けないため、
 * すべてのテストを複数のタイムゾーンで実行する。
 */

/** 公開日時。日本時間の 2026-01-01 21:00 */
const PUBLISHED_AT_MS = Date.parse('2026-01-01T12:00:00Z')

/** `PUBLISHED_AT_MS` と同じ時刻を表す、原稿での 3 通りの書き方 */
const SAME_INSTANT_NOTATIONS = [
  '2026-01-01 21:00',
  '2026-01-01T21:00:00+09:00',
  '2026-01-01T12:00:00Z',
] as const

/** タイムゾーンの切り替えを確かめるための、タイムゾーンの無い日時 */
const LOCAL_DATE_TIME = '2026-01-01T21:00:00'

describe.each([
  { timeZone: 'UTC', localDateTimeInUtc: '2026-01-01T21:00:00.000Z' },
  { timeZone: 'Asia/Tokyo', localDateTimeInUtc: '2026-01-01T12:00:00.000Z' },
  {
    timeZone: 'America/Los_Angeles',
    localDateTimeInUtc: '2026-01-02T05:00:00.000Z',
  },
])('published_at contract (TZ=$timeZone)', ({ timeZone, localDateTimeInUtc }) => {
  beforeEach(() => {
    vi.stubEnv('TZ', timeZone)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('runs in the stubbed time zone', () => {
    expect(new Date(LOCAL_DATE_TIME).toISOString()).toBe(localDateTimeInUtc)
  })

  describe('RSS pubDate', () => {
    it.each(SAME_INSTANT_NOTATIONS)('renders %s as the same GMT instant', (publishedAt) => {
      const xml = buildRssFeed({
        baseUrl: 'https://example.com',
        buildTime: new Date(PUBLISHED_AT_MS),
        items: [{ slug: 'sample', title: 'sample', publishedAt }],
      })

      expect(xml).toContain('<pubDate>Thu, 01 Jan 2026 12:00:00 GMT</pubDate>')
    })
  })

  describe('article order', () => {
    it('sorts mixed notations from newest to oldest', () => {
      const articles = [
        { published_at: '2026-01-01T10:00:00Z' },
        { published_at: '2026-01-01 21:00' },
        { published_at: '2026-01-01T20:00:00+09:00' },
      ]

      expect(articles.sort(comparePublishedAtDesc)).toEqual([
        { published_at: '2026-01-01 21:00' },
        { published_at: '2026-01-01T20:00:00+09:00' },
        { published_at: '2026-01-01T10:00:00Z' },
      ])
    })

    it('keeps the input order for the same instant', () => {
      const articles = SAME_INSTANT_NOTATIONS.map((published_at) => ({
        published_at,
      }))

      expect(articles.toSorted(comparePublishedAtDesc)).toEqual(articles)
    })

    it.each([undefined, '', 'abc', '2026-01-01 25:00'])(
      'puts an article whose published_at is %j last',
      (unreadable) => {
        const articles = [
          { published_at: unreadable },
          { published_at: '2026-01-01T10:00:00Z' },
          { published_at: unreadable },
          { published_at: '2026-01-01 21:00' },
        ]

        expect(articles.sort(comparePublishedAtDesc)).toEqual([
          { published_at: '2026-01-01 21:00' },
          { published_at: '2026-01-01T10:00:00Z' },
          { published_at: unreadable },
          { published_at: unreadable },
        ])
      },
    )
  })
})
