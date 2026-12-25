export interface HeadingPosition {
  readonly id: string
  /** 文書の先頭から見出しの上端までの距離（px） */
  readonly top: number
}

export interface ScrollState {
  readonly scrollTop: number
  readonly maxScrollTop: number
  readonly viewportHeight: number
  /** 画面の上端から、読んでいる見出しかどうかを分ける線までの距離（px） */
  readonly lineOffset: number
}

// 拡大率によっては、最後までスクロールしても、最大の位置に 1px 未満届かない。
const SCROLL_END_TOLERANCE_PX = 1

/**
 * スクロールの位置から、読んでいる見出しの id を返す。
 *
 * 見出しは、文書の上から順に渡す。
 */
export function findCurrentHeading(
  headings: readonly HeadingPosition[],
  { scrollTop, maxScrollTop, viewportHeight, lineOffset }: ScrollState,
): string | null {
  if (scrollTop <= 0) {
    return null
  }

  const position =
    scrollTop >= maxScrollTop - SCROLL_END_TOLERANCE_PX
      ? maxScrollTop
      : scrollTop
  const lineScrollTops = headings.map(({ top }) => top - lineOffset)
  const reachable = lineScrollTops.filter((top) => top <= maxScrollTop)
  const [firstUnreachable] = headings.slice(reachable.length)
  const unreachableCount = headings.length - reachable.length
  const remaining =
    maxScrollTop -
    Math.max(
      reachable.at(-1) ?? 0,
      (firstUnreachable?.top ?? 0) - viewportHeight,
      0,
    )

  // 記事の最後にあって線まで届かない見出しには、残りのスクロール量を等分して割り当てる。
  // 最後の位置でまとめて切り替えると、途中の見出しが一度も示されない。見出しが画面に
  // 入る前に切り替えると、手前の長い節を読んでいる間に、先の見出しを示してしまう。
  const startScrollTops = lineScrollTops.map((top, index) =>
    index < reachable.length
      ? top
      : Math.max(
          maxScrollTop -
            (remaining * (headings.length - 1 - index)) / unreachableCount,
          headings[index]!.top - viewportHeight,
        ),
  )

  return (
    headings.filter((_, index) => startScrollTops[index]! <= position).at(-1)
      ?.id ?? null
  )
}
