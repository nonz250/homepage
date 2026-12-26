import {
  MAX_ZOOM_SCALE,
  MIN_ZOOM_SCALE,
  SWIPE_DISTANCE_PX,
} from '~/constants/zoom'

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

/** 拡大していない位置からのずれ（px）と、倍率。 */
export interface ZoomTransform extends Point {
  readonly scale: number
}

/** 拡大していないときの、画像か図の大きさと中心。画面の左上を原点とする。 */
export interface ZoomLayout {
  readonly viewport: Size
  readonly media: Size
  readonly center: Point
}

export const INITIAL_TRANSFORM: ZoomTransform = {
  scale: MIN_ZOOM_SCALE,
  x: 0,
  y: 0,
}

// 2 本の指が同じ位置に置かれても、0 で割らないようにする。
const MIN_FINGER_DISTANCE_PX = 1
const NO_SPREAD = 1

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

export const distanceBetween = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y)

const midpointOf = (points: readonly Point[]): Point => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
  y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
})

/**
 * 画面より大きいときは端が画面の内側に入らず、小さいときは画面からはみ出さない
 * 範囲に、ずれを収める。
 */
function clampOffset(
  offset: number,
  center: number,
  mediaLength: number,
  viewportLength: number,
): number {
  const toStart = mediaLength / 2 - center
  const toEnd = viewportLength - center - mediaLength / 2
  return mediaLength > viewportLength
    ? clamp(offset, toEnd, toStart)
    : clamp(0, toStart, toEnd)
}

function clampTransform(
  { scale, x, y }: ZoomTransform,
  { viewport, media, center }: ZoomLayout,
): ZoomTransform {
  return {
    scale,
    x: clampOffset(x, center.x, media.width * scale, viewport.width),
    y: clampOffset(y, center.y, media.height * scale, viewport.height),
  }
}

/**
 * 指を動かしたあとの倍率と位置を返す。
 *
 * 2 本の指では、指の間隔で倍率を変え、指の中点にある部分を中点に付いて動かす。
 * 1 本の指では、位置だけを動かす。
 *
 * @param start 指を置いたときの倍率と位置
 * @param from 指を置いたときの、それぞれの指の位置
 * @param to 今の、それぞれの指の位置。`from` と同じ順に並べる
 */
export function moveByFingers(
  start: ZoomTransform,
  from: readonly Point[],
  to: readonly Point[],
  layout: ZoomLayout,
): ZoomTransform {
  const [fromFirst, fromSecond] = from
  const [toFirst, toSecond] = to
  if (!fromFirst || !toFirst) {
    return start
  }

  const spread =
    fromSecond && toSecond
      ? distanceBetween(toFirst, toSecond) /
        Math.max(distanceBetween(fromFirst, fromSecond), MIN_FINGER_DISTANCE_PX)
      : NO_SPREAD
  const scale = clamp(start.scale * spread, MIN_ZOOM_SCALE, MAX_ZOOM_SCALE)
  const zoomed = scale / start.scale
  const origin = midpointOf(from)
  const destination = midpointOf(to)
  const follow = (axis: 'x' | 'y') => {
    const distanceFromCenter =
      origin[axis] - layout.center[axis] - start[axis]
    return destination[axis] - layout.center[axis] - distanceFromCenter * zoomed
  }

  return clampTransform({ scale, x: follow('x'), y: follow('y') }, layout)
}

export type SwipeDirection = 'left' | 'right'

/** 指を置いた位置と離した位置から、スワイプの向きを返す。スワイプでなければ null を返す。 */
export function readSwipe(from: Point, to: Point): SwipeDirection | null {
  const x = to.x - from.x
  const y = to.y - from.y
  if (Math.abs(x) <= SWIPE_DISTANCE_PX || Math.abs(x) <= Math.abs(y)) {
    return null
  }
  return x < 0 ? 'left' : 'right'
}
