import { parsePublishedAtMs } from './parsePublishedAt'

/** 並べ替えに必要な最小フィールド */
interface PublishedAtInput {
  readonly published_at?: string
}

/**
 * 記事を `published_at` の新しい順に並べる比較関数。
 *
 * 日時が無い記事と解釈できない記事は最後に置く。
 *
 * 文字列のまま比べないのは、書き方が混ざると文字列の順序と時刻の順序が
 * 食い違うためである。
 */
export function comparePublishedAtDesc(
  a: PublishedAtInput,
  b: PublishedAtInput,
): number {
  const aMs = toSortableMs(a.published_at)
  const bMs = toSortableMs(b.published_at)
  if (aMs === bMs) {
    return 0
  }
  return bMs - aMs
}

function toSortableMs(publishedAt: string | undefined): number {
  const ms = publishedAt === undefined ? NaN : parsePublishedAtMs(publishedAt)
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms
}
