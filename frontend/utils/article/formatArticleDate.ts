import { MILLISECONDS_PER_SECOND } from '../../constants/timing'
import { JST_OFFSET_SUFFIX, parsePublishedAtMs } from './parsePublishedAt'

/**
 * 記事の公開日付を表示用にフォーマットする純関数。
 *
 * 受け取るのは、原稿に書いた `published_at` か `updated_at` の文字列。
 * UI 表示では `YYYY-MM-DD` のみ使うため、Date オブジェクトを経由せず
 * 文字列の先頭 10 文字を取得する形で決定的にする。
 * (タイムゾーン変換による表示のブレを避ける目的)
 *
 * Date.parse が不正な文字列は空文字を返して fail-closed 的に扱う。
 */

/** `YYYY-MM-DD` の長さ */
const DATE_ONLY_LENGTH = 10

export function formatPublishedDate(published_at: string | undefined): string {
  if (typeof published_at !== 'string' || published_at === '') {
    return ''
  }
  if (Number.isNaN(Date.parse(published_at))) {
    return ''
  }
  return published_at.slice(0, DATE_ONLY_LENGTH)
}

const JST_OFFSET_HOURS = 9
const MINUTES_PER_HOUR = 60
const SECONDS_PER_MINUTE = 60

/** 日本時間と UTC の差（ms） */
const JST_OFFSET_MS =
  JST_OFFSET_HOURS * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND

/** `YYYY-MM-DDTHH:mm` の長さ */
const DATE_TIME_TO_MINUTE_LENGTH = 16

/** `YYYY-MM-DDTHH:mm:ss` の長さ */
const DATE_TIME_TO_SECOND_LENGTH = 19

export interface ArticleDateTime {
  /** 画面に出す `YYYY-MM-DD HH:mm` */
  readonly text: string
  /** `<time>` の `datetime` 属性に入れる `YYYY-MM-DDTHH:mm:ss+09:00` */
  readonly datetimeAttribute: string
}

/**
 * 原稿の `published_at` か `updated_at` を、日本時間の表示用の値に直す。
 *
 * `Date` の `getHours()` などは使わない。実行環境のタイムゾーンで値が変わり、
 * ビルドした HTML とブラウザの表示が食い違うため。
 *
 * @returns 値が無いか日時として解釈できないときは `null`
 */
export function formatArticleDateTime(
  value: string | undefined,
): ArticleDateTime | null {
  const epochMs = parsePublishedAtMs(value ?? '')
  if (Number.isNaN(epochMs)) {
    return null
  }
  const jstDateTime = new Date(epochMs + JST_OFFSET_MS).toISOString()
  return {
    text: jstDateTime.slice(0, DATE_TIME_TO_MINUTE_LENGTH).replace('T', ' '),
    datetimeAttribute: `${jstDateTime.slice(0, DATE_TIME_TO_SECOND_LENGTH)}${JST_OFFSET_SUFFIX}`,
  }
}
