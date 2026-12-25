import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isArticlePublishedOnSite } from '../../utils/article/articleVisibility'
import { buildOgpInputs } from '../../utils/ogp/buildOgpInputs'
import { buildPrerenderRoutes } from '../../utils/prerender/buildPrerenderRoutes'
import { buildTagsIndex } from '../../utils/prerender/buildTagsIndex'
import {
  loadArticlesFromFs,
  type LoadedArticle,
} from '../../utils/prerender/loadArticlesFromFs'

/**
 * サイトに出す記事を選ぶ処理の契約テスト。
 *
 * 画面が 404 にする記事が、ビルドするページやタグの一覧に入ると、サイトの
 * ビルドが失敗する。`site` を書かない原稿も実際のビルドと同じ値で確かめる
 * ため、記事のデータを直接作らず、原稿のファイルを読み込んで渡す。
 */

const BUILD_TIME = new Date('2026-06-01T00:00:00Z')
const BEFORE_BUILD_TIME = '2026-05-01T00:00:00Z'
const AFTER_BUILD_TIME = '2026-07-01T00:00:00Z'

/** 公開日時の直前を表す最小の差 */
const ONE_MILLISECOND = 1

/** すべての原稿に付けるタグ */
const SHARED_TAG = 'shared'

interface Manuscript {
  readonly slug: string
  readonly published: boolean
  readonly publishedAt: string
  readonly site?: boolean
}

const MANUSCRIPTS: readonly Manuscript[] = [
  {
    slug: 'site-true',
    published: true,
    publishedAt: BEFORE_BUILD_TIME,
    site: true,
  },
  { slug: 'site-omitted', published: true, publishedAt: BEFORE_BUILD_TIME },
  {
    slug: 'site-false',
    published: true,
    publishedAt: BEFORE_BUILD_TIME,
    site: false,
  },
  {
    slug: 'draft',
    published: false,
    publishedAt: BEFORE_BUILD_TIME,
    site: true,
  },
  {
    slug: 'scheduled',
    published: true,
    publishedAt: AFTER_BUILD_TIME,
    site: true,
  },
]

function ownTag(slug: string): string {
  return `only-${slug}`
}

function toMarkdown({
  slug,
  published,
  publishedAt,
  site,
}: Manuscript): string {
  return [
    '---',
    `title: "${slug}"`,
    `topics: ["${SHARED_TAG}", "${ownTag(slug)}"]`,
    `published: ${published}`,
    `published_at: "${publishedAt}"`,
    ...(site === undefined ? [] : [`site: ${site}`]),
    '---',
    '',
  ].join('\n')
}

describe('site visibility contract', () => {
  let articlesDir: string
  let articles: LoadedArticle[]

  beforeAll(() => {
    articlesDir = mkdtempSync(join(tmpdir(), 'site-visibility-'))
    for (const manuscript of MANUSCRIPTS) {
      writeFileSync(
        join(articlesDir, `${manuscript.slug}.md`),
        toMarkdown(manuscript),
      )
    }
    articles = loadArticlesFromFs(articlesDir)
  })

  afterAll(() => {
    rmSync(articlesDir, { recursive: true, force: true })
  })

  describe('production build', () => {
    const opts = { preview: false, nodeEnv: 'production' }

    it('prerenders only the pages of articles published on the site', () => {
      expect(buildPrerenderRoutes(articles, BUILD_TIME, opts).toSorted()).toEqual(
        ['/articles/site-omitted', '/articles/site-true'],
      )
    })

    it('lists only articles published on the site in the tags index', () => {
      const index = buildTagsIndex(articles, BUILD_TIME, opts)

      expect(Object.keys(index).toSorted()).toEqual([
        'only-site-omitted',
        'only-site-true',
        'shared',
      ])
      expect(index['shared']?.toSorted()).toEqual(['site-omitted', 'site-true'])
      expect(index['only-site-omitted']).toEqual(['site-omitted'])
      expect(index['only-site-true']).toEqual(['site-true'])
    })

    it('creates OGP images only for articles published on the site', () => {
      const slugs = buildOgpInputs(articles, {
        ...opts,
        buildTime: BUILD_TIME,
      }).map(({ slug }) => slug)

      expect(slugs.toSorted()).toEqual(['site-omitted', 'site-true'])
    })
  })

  describe('preview outside production', () => {
    const opts = { preview: true, nodeEnv: 'development' }
    const allSlugs = [
      'draft',
      'scheduled',
      'site-false',
      'site-omitted',
      'site-true',
    ]

    it('prerenders the pages of all articles', () => {
      expect(buildPrerenderRoutes(articles, BUILD_TIME, opts).toSorted()).toEqual(
        allSlugs.map((slug) => `/articles/${slug}`),
      )
    })

    it('lists all articles in the tags index', () => {
      const index = buildTagsIndex(articles, BUILD_TIME, opts)

      expect(Object.keys(index).toSorted()).toEqual([
        ...allSlugs.map(ownTag),
        SHARED_TAG,
      ])
      expect(index[SHARED_TAG]?.toSorted()).toEqual(allSlugs)
    })

    it('creates OGP images for all articles', () => {
      const slugs = buildOgpInputs(articles, {
        ...opts,
        buildTime: BUILD_TIME,
      }).map(({ slug }) => slug)

      expect(slugs.toSorted()).toEqual(allSlugs)
    })
  })
})

describe('isArticlePublishedOnSite', () => {
  const PUBLISHED_AT = '2026-01-01T12:00:00Z'
  const PUBLISHED_AT_MS = Date.parse(PUBLISHED_AT)
  const publishedArticle = { published: true, published_at: PUBLISHED_AT }

  it('is false just before the publish time', () => {
    expect(
      isArticlePublishedOnSite(
        { ...publishedArticle, site: true },
        PUBLISHED_AT_MS - ONE_MILLISECOND,
      ),
    ).toBe(false)
  })

  it('is true exactly at the publish time', () => {
    expect(
      isArticlePublishedOnSite(
        { ...publishedArticle, site: true },
        PUBLISHED_AT_MS,
      ),
    ).toBe(true)
  })

  it('is false for site: false even after the publish time', () => {
    expect(
      isArticlePublishedOnSite(
        { ...publishedArticle, site: false },
        PUBLISHED_AT_MS + ONE_MILLISECOND,
      ),
    ).toBe(false)
  })

  it('is false for a draft even with site: true', () => {
    expect(
      isArticlePublishedOnSite(
        { ...publishedArticle, published: false, site: true },
        PUBLISHED_AT_MS,
      ),
    ).toBe(false)
  })

  it('treats an omitted site as true', () => {
    expect(isArticlePublishedOnSite(publishedArticle, PUBLISHED_AT_MS)).toBe(
      true,
    )
  })

  it.each([undefined, null, 'false'])(
    'treats a non-boolean site as true: %j',
    (site) => {
      expect(
        isArticlePublishedOnSite({ ...publishedArticle, site }, PUBLISHED_AT_MS),
      ).toBe(true)
    },
  )
})
