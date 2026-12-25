import { describe, expect, it } from 'vitest'
import { findCurrentHeading } from '../../utils/article/findCurrentHeading'

const LINE_OFFSET = 100
const MAX_SCROLL_TOP = 1000
const VIEWPORT_HEIGHT = 600
const MIDDLE_SCROLL_TOP = MAX_SCROLL_TOP / 2
const JUST_ABOVE_LINE = LINE_OFFSET - 1
const JUST_BELOW_LINE = LINE_OFFSET + 1
const SUBPIXEL = 0.5

const UPPER_TOP = 200
const MIDDLE_TOP = 500
const LOWER_TOP = 900
// 最後までスクロールしたときに、ちょうど線まで届く位置。
const LOWEST_REACHABLE_TOP = MAX_SCROLL_TOP + LINE_OFFSET
const UNREACHABLE_TOP = LOWEST_REACHABLE_TOP + 1
const SHORT_SECTION_HEIGHT = 20
const UNREACHABLE_TOPS = [
  UNREACHABLE_TOP,
  UNREACHABLE_TOP + SHORT_SECTION_HEIGHT,
  UNREACHABLE_TOP + SHORT_SECTION_HEIGHT * 2,
]

const LONG_SECTION_HEIGHT = 350
const TOP_AFTER_LONG_SECTION = UNREACHABLE_TOP + LONG_SECTION_HEIGHT
const UNREACHABLE_TOPS_WITH_LONG_SECTION = [
  UNREACHABLE_TOP,
  TOP_AFTER_LONG_SECTION,
  TOP_AFTER_LONG_SECTION + SHORT_SECTION_HEIGHT,
  TOP_AFTER_LONG_SECTION + SHORT_SECTION_HEIGHT * 2,
]

const headingsAt = (...tops: number[]) =>
  tops.map((top, index) => ({ id: `heading-${index + 1}`, top }))

describe('current heading contract', () => {
  const currentAt = (
    tops: number[],
    scrollTop: number,
    maxScrollTop = MAX_SCROLL_TOP,
  ) =>
    findCurrentHeading(headingsAt(...tops), {
      scrollTop,
      maxScrollTop,
      viewportHeight: VIEWPORT_HEIGHT,
      lineOffset: LINE_OFFSET,
    })

  function shownWhileScrolling(tops: number[]) {
    const shown: (string | null)[] = []
    for (let scrollTop = 0; scrollTop <= MAX_SCROLL_TOP; scrollTop++) {
      const current = currentAt(tops, scrollTop)
      if (shown.length === 0 || shown.at(-1) !== current) {
        shown.push(current)
      }
    }
    return shown
  }

  it.each([
    { position: 'the middle', scrollTop: MIDDLE_SCROLL_TOP },
    { position: 'the end', scrollTop: MAX_SCROLL_TOP },
  ])('shows nothing at $position of an article without headings', ({ scrollTop }) => {
    expect(currentAt([], scrollTop)).toBeNull()
  })

  it.each([
    { page: 'a long article', maxScrollTop: MAX_SCROLL_TOP, scrollTop: 0 },
    { page: 'an article too short to scroll', maxScrollTop: 0, scrollTop: 0 },
    {
      page: 'an article pulled down past its top',
      maxScrollTop: MAX_SCROLL_TOP,
      scrollTop: -1,
    },
  ])('shows nothing at the top of $page', ({ maxScrollTop, scrollTop }) => {
    expect(currentAt([JUST_ABOVE_LINE], scrollTop, maxScrollTop)).toBeNull()
  })

  it.each([
    { place: 'just below', top: JUST_BELOW_LINE, expected: null },
    { place: 'on', top: LINE_OFFSET, expected: 'heading-1' },
    { place: 'just above', top: JUST_ABOVE_LINE, expected: 'heading-1' },
  ])('shows $expected when the first heading is $place the line', ({ top, expected }) => {
    expect(currentAt([MIDDLE_SCROLL_TOP + top], MIDDLE_SCROLL_TOP)).toBe(
      expected,
    )
  })

  it('shows the upper heading while the reader is between two headings', () => {
    expect(currentAt([UPPER_TOP, LOWER_TOP], MIDDLE_SCROLL_TOP)).toBe('heading-1')
  })

  it.each([
    {
      article: 'every heading reaches the line',
      tops: [UPPER_TOP, MIDDLE_TOP, LOWEST_REACHABLE_TOP],
    },
    {
      article: 'the last three headings do not reach the line',
      tops: [UPPER_TOP, LOWER_TOP, ...UNREACHABLE_TOPS],
    },
    { article: 'no heading reaches the line', tops: UNREACHABLE_TOPS },
    {
      article: 'a long section comes before short ones that do not reach the line',
      tops: UNREACHABLE_TOPS_WITH_LONG_SECTION,
    },
    { article: 'the only heading does not reach the line', tops: [UNREACHABLE_TOP] },
  ])('shows every heading in order when $article', ({ tops }) => {
    expect(shownWhileScrolling(tops)).toEqual([
      null,
      ...headingsAt(...tops).map(({ id }) => id),
    ])
  })

  it('keeps showing a long section until the short ones after it come into view', () => {
    const outOfView = UNREACHABLE_TOP - VIEWPORT_HEIGHT

    expect(currentAt([UPPER_TOP, ...UNREACHABLE_TOPS], outOfView)).toBe(
      'heading-1',
    )
  })

  it.each([
    { place: 'just below', distance: 1, expected: 'heading-1' },
    { place: 'on', distance: 0, expected: 'heading-2' },
  ])(
    'shows $expected when the heading after a long last section is $place the bottom of the screen',
    ({ distance, expected }) => {
      const scrollTop = TOP_AFTER_LONG_SECTION - VIEWPORT_HEIGHT - distance

      expect(currentAt(UNREACHABLE_TOPS_WITH_LONG_SECTION, scrollTop)).toBe(
        expected,
      )
    },
  )

  it('shows the last heading when the browser stops less than 1px before the end', () => {
    expect(
      currentAt([UPPER_TOP, UNREACHABLE_TOP], MAX_SCROLL_TOP - SUBPIXEL),
    ).toBe('heading-2')
  })

  it('does not show the only heading before the end when it cannot reach the line', () => {
    expect(currentAt([UNREACHABLE_TOP], MIDDLE_SCROLL_TOP)).toBeNull()
  })
})
