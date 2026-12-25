import { describe, expect, it } from 'vitest'
import { ARTICLE_TITLE_MAX_LENGTH } from '../../constants/article'
import { buildOgpInputs } from '../../utils/ogp/buildOgpInputs'

/** 記事の OGP 画像の契約テスト。 */

describe('ogp image contract', () => {
  it('passes a title of the maximum length without truncating it', () => {
    const title = 'あ'.repeat(ARTICLE_TITLE_MAX_LENGTH)

    const entries = buildOgpInputs(
      [{ slug: 'max-title', title, published: true, topics: [], site: true }],
      { preview: false, nodeEnv: 'production', buildTime: new Date() },
    )

    expect(entries.map(({ input }) => input.title)).toEqual([title])
  })
})
