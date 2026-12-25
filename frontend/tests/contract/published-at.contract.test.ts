import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { articleFrontmatterSchema } from '../../content/schema/article'
import { isArticleVisibleNow } from '../../utils/article/articleVisibility'
import { comparePublishedAtDesc } from '../../utils/article/comparePublishedAt'
import { formatArticleDateTime } from '../../utils/article/formatArticleDate'
import { buildRssFeed } from '../../utils/rss/buildRssFeed'

/**
 * `published_at` と `updated_at` を日時として読む処理の契約テスト。
 *
 * タイムゾーンの無い日時は、実行する環境によって違う時刻に読まれうる。
 * ローカルの日本時間だけで確かめると CI の UTC での誤りに気付けないため、
 * すべてのテストを複数のタイムゾーンで実行する。
 */

/** 公開日時。日本時間の 2026-01-01 21:00 */
const PUBLISHED_AT_MS = Date.parse('2026-01-01T12:00:00Z')

/** 公開日時の直前と直後を表す最小の差 */
const ONE_MILLISECOND = 1

/** 日時を解釈できれば必ず公開と判定される、十分に後の時刻 */
const FAR_FUTURE_MS = Date.parse('2099-01-01T00:00:00Z')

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

  describe('visibility', () => {
    describe.each(SAME_INSTANT_NOTATIONS)('published_at: %s', (published_at) => {
      const article = { published: true, published_at }

      it('is hidden just before the publish time', () => {
        expect(
          isArticleVisibleNow(article, PUBLISHED_AT_MS - ONE_MILLISECOND),
        ).toBe(false)
      })

      it('is visible exactly at the publish time', () => {
        expect(isArticleVisibleNow(article, PUBLISHED_AT_MS)).toBe(true)
      })

      it('is visible just after the publish time', () => {
        expect(
          isArticleVisibleNow(article, PUBLISHED_AT_MS + ONE_MILLISECOND),
        ).toBe(true)
      })
    })

    it.each(['2026-01-01 25:00', 'abc'])(
      'hides an article whose published_at is unreadable: %s',
      (published_at) => {
        expect(
          isArticleVisibleNow({ published: true, published_at }, FAR_FUTURE_MS),
        ).toBe(false)
      },
    )
  })

  describe('site schema', () => {
    it.each(SAME_INSTANT_NOTATIONS)('keeps %s as written', (dateTime) => {
      const parsed = articleFrontmatterSchema.parse({
        title: 'sample',
        type: 'tech',
        published_at: dateTime,
        updated_at: dateTime,
      })

      expect(parsed.published_at).toBe(dateTime)
      expect(parsed.updated_at).toBe(dateTime)
    })
  })

  describe('displayed date time', () => {
    it.each(SAME_INSTANT_NOTATIONS)('shows %s in Japan time', (dateTime) => {
      expect(formatArticleDateTime(dateTime)).toEqual({
        text: '2026-01-01 21:00',
        datetimeAttribute: '2026-01-01T21:00:00+09:00',
      })
    })

    it.each([
      {
        boundary: 'the last second of a day',
        value: '2026-04-23T14:59:59Z',
        text: '2026-04-23 23:59',
        datetimeAttribute: '2026-04-23T23:59:59+09:00',
      },
      {
        boundary: 'midnight of the next day',
        value: '2026-04-23T15:00:00Z',
        text: '2026-04-24 00:00',
        datetimeAttribute: '2026-04-24T00:00:00+09:00',
      },
      {
        boundary: 'midnight of the next year',
        value: '2025-12-31T15:00:00Z',
        text: '2026-01-01 00:00',
        datetimeAttribute: '2026-01-01T00:00:00+09:00',
      },
    ])('shows $boundary in Japan time', ({ value, text, datetimeAttribute }) => {
      expect(formatArticleDateTime(value)).toEqual({ text, datetimeAttribute })
    })

    it.each([undefined, '', 'abc', '2026-04-23 25:00'])(
      'returns null for a missing or unreadable value: %j',
      (unreadable) => {
        expect(formatArticleDateTime(unreadable)).toBeNull()
      },
    )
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
        { published_at: '2026-01-01T13:00:00Z' },
        { published_at: '2026-01-01T20:00:00+09:00' },
      ]

      expect(articles.sort(comparePublishedAtDesc)).toEqual([
        { published_at: '2026-01-01T13:00:00Z' },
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
