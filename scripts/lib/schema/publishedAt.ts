import { z } from 'zod'
import {
  PUBLISHED_AT_ISO_OFFSET_PATTERN,
  PUBLISHED_AT_ISO_UTC_PATTERN,
  PUBLISHED_AT_ZENN_LEGACY_PATTERN,
} from '../constants'

/**
 * `published_at` と `updated_at` が受け取る 3 つの書式に対応する regex のリスト。
 *
 * いずれか 1 つに match すれば accept。順序は優先度を意味しない。
 */
const ACCEPTED_PUBLISHED_AT_PATTERNS: readonly RegExp[] = [
  PUBLISHED_AT_ZENN_LEGACY_PATTERN,
  PUBLISHED_AT_ISO_OFFSET_PATTERN,
  PUBLISHED_AT_ISO_UTC_PATTERN,
]

/**
 * 日時の不正値 reject 時に zod issue として発行される日本語メッセージ。
 *
 * ユーザーが記事 frontmatter を手書きで修正する際に「どの形式なら OK か」が
 * 即判明するよう、3 形式を本文に列挙する。
 */
function formatErrorMessage(field: string): string {
  return (
    `${field} は実在する日時を、次のいずれかの形式で指定してください: ` +
    '"YYYY-MM-DD HH:mm" (日本時間。例: 2026-04-19 21:00), ' +
    '"YYYY-MM-DDTHH:mm:ss±HH:mm" (例: 2026-04-19T21:00:00+09:00), ' +
    '"YYYY-MM-DDTHH:mm:ssZ" (例: 2026-04-19T12:00:00Z)'
  )
}

/** 日付と時刻の区切り。Zenn 形式は空白、ISO 8601 は `T` */
const DATE_TIME_SEPARATOR_PATTERN = /[ T]/

/**
 * `Date.parse` で判定しないのは、`2026-02-30` を 3 月 2 日と読み、エラーに
 * しないためである。
 */
function hasExistingDate(value: string): boolean {
  const [date] = value.split(DATE_TIME_SEPARATOR_PATTERN)
  return z.string().date().safeParse(date).success
}

/**
 * 3 つの受理形式のうち少なくとも 1 つに match し、日付が実在する文字列のみ通す
 * zod schema を作る。
 *
 * パース後の値は **入力文字列そのまま** とし、ISO 変換・正規化を行わない。
 * Zenn 向けの形式への変換は `toZennFrontmatter` が行う。
 */
function createDateTimeSchema(field: string) {
  const message = formatErrorMessage(field)
  return z
    .string({ error: message })
    .refine(
      (value) =>
        ACCEPTED_PUBLISHED_AT_PATTERNS.some((p) => p.test(value)) &&
        hasExistingDate(value),
      { message },
    )
}

/** published_at の zod schema */
export const publishedAtSchema = createDateTimeSchema('published_at')

/** updated_at の zod schema。書き方を published_at とそろえる */
export const updatedAtSchema = createDateTimeSchema('updated_at')

/**
 * 外部から参照する、published_at の静的型。
 *
 * `z.infer` による値レベルの推論で、実態は `string` と等価だが、schema を
 * そのまま用いることで「検証済み」であることを名前空間上で区別する。
 */
export type PublishedAt = z.infer<typeof publishedAtSchema>
