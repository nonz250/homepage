import { describe, expect, it } from 'vitest'
import { articleFrontmatterSchema } from '../../content/schema/article'

/**
 * 原稿の設定 `archived` の契約テスト。
 */

const ARTICLE_TITLE = '古い記事'

const NON_BOOLEANS = ['true', '', 1, null] as const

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
