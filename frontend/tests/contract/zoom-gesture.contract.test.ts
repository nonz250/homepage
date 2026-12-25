import { describe, expect, it } from 'vitest'
import {
  MAX_ZOOM_SCALE,
  MIN_ZOOM_SCALE,
  SWIPE_DISTANCE_PX,
} from '../../constants/zoom'
import {
  INITIAL_TRANSFORM,
  moveByFingers,
  readSwipe,
  type Point,
  type ZoomLayout,
  type ZoomTransform,
} from '../../utils/zoom/zoomGesture'

const VIEWPORT = { width: 400, height: 800 }
const CENTER = { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 }
const FULL_WIDTH_LAYOUT: ZoomLayout = {
  viewport: VIEWPORT,
  media: { width: VIEWPORT.width, height: 600 },
  center: CENTER,
}
const DOUBLED: ZoomTransform = { scale: 2, x: 0, y: 0 }
// 2 倍に広げた画像の端が、画面の端に着くまでの距離。
const DOUBLED_LIMIT = { x: 200, y: 200 }
const FAR_PX = 10_000
const FINGER_GAP = 100
const DRAG = { x: 30, y: -40 }

// 画面の中央より上に表示された、2 倍にすると画面の高さに収まったまま上にはみ出す画像。
const RAISED_CENTER_Y = 250
const RAISED_IMAGE_HEIGHT = 300
const RAISED_LAYOUT: ZoomLayout = {
  viewport: VIEWPORT,
  media: { width: VIEWPORT.width, height: RAISED_IMAGE_HEIGHT },
  center: { x: CENTER.x, y: RAISED_CENTER_Y },
}

/** `middle` を中点として、`distance` だけ横に離した 2 本の指。 */
const fingersAround = (middle: Point, distance: number): Point[] => [
  { x: middle.x - distance / 2, y: middle.y },
  { x: middle.x + distance / 2, y: middle.y },
]

/** 画面上の点にある画像の部分を、画像の中心からの距離で表す。 */
const partAt = (point: Point, { scale, x, y }: ZoomTransform): Point => ({
  x: (point.x - CENTER.x - x) / scale,
  y: (point.y - CENTER.y - y) / scale,
})

describe('zoom gesture contract', () => {
  const spread = (from: number, to: number, start = INITIAL_TRANSFORM) =>
    moveByFingers(
      start,
      fingersAround(CENTER, from),
      fingersAround(CENTER, to),
      FULL_WIDTH_LAYOUT,
    )

  const drag = (distance: Point, start: ZoomTransform, layout = FULL_WIDTH_LAYOUT) =>
    moveByFingers(
      start,
      [CENTER],
      [{ x: CENTER.x + distance.x, y: CENTER.y + distance.y }],
      layout,
    )

  describe('two fingers', () => {
    it('double the size when spread to twice the distance', () => {
      expect(spread(FINGER_GAP, FINGER_GAP * 2)).toEqual(DOUBLED)
    })

    it('continue from the current size', () => {
      expect(spread(FINGER_GAP, FINGER_GAP * 2, DOUBLED).scale).toBe(
        DOUBLED.scale * 2,
      )
    })

    it('keep the part between them in place', () => {
      const middle = { x: CENTER.x - DRAG.x, y: CENTER.y + DRAG.y }
      const result = moveByFingers(
        INITIAL_TRANSFORM,
        fingersAround(middle, FINGER_GAP),
        fingersAround(middle, FINGER_GAP * 2),
        FULL_WIDTH_LAYOUT,
      )

      expect(partAt(middle, result)).toEqual(partAt(middle, INITIAL_TRANSFORM))
    })

    it('move the part between them together', () => {
      const to = { x: CENTER.x + DRAG.x, y: CENTER.y + DRAG.y }
      const result = moveByFingers(
        DOUBLED,
        fingersAround(CENTER, FINGER_GAP),
        fingersAround(to, FINGER_GAP),
        FULL_WIDTH_LAYOUT,
      )

      expect(result.scale).toBe(DOUBLED.scale)
      expect(partAt(to, result)).toEqual(partAt(CENTER, DOUBLED))
    })

    it.each([
      ['the maximum', FINGER_GAP, FINGER_GAP * MAX_ZOOM_SCALE, MAX_ZOOM_SCALE],
      ['the maximum when spread further', FINGER_GAP, FAR_PX, MAX_ZOOM_SCALE],
      ['the original size when pinched', FINGER_GAP * 2, FINGER_GAP, MIN_ZOOM_SCALE],
      ['the original size when put together', FINGER_GAP, 0, MIN_ZOOM_SCALE],
      ['the maximum when spread from one point', 0, FAR_PX, MAX_ZOOM_SCALE],
    ])('stop at %s', (_, from, to, scale) => {
      expect(spread(from, to).scale).toBe(scale)
    })

    it('return the image to its original position at the original size', () => {
      expect(
        spread(FINGER_GAP * 2, FINGER_GAP, { ...DOUBLED, ...DRAG }),
      ).toEqual(INITIAL_TRANSFORM)
    })
  })

  describe('one finger', () => {
    it('moves the enlarged image', () => {
      expect(drag(DRAG, DOUBLED)).toEqual({ ...DOUBLED, ...DRAG })
    })

    it.each([
      ['left and top', 1],
      ['right and bottom', -1],
    ])('stops at the %s edges of the image', (_, direction) => {
      expect(
        drag({ x: FAR_PX * direction, y: FAR_PX * direction }, DOUBLED),
      ).toEqual({
        scale: DOUBLED.scale,
        x: DOUBLED_LIMIT.x * direction,
        y: DOUBLED_LIMIT.y * direction,
      })
    })

    it('does not move an image that fits in the screen', () => {
      expect(drag(DRAG, INITIAL_TRANSFORM)).toEqual(
        INITIAL_TRANSFORM,
      )
    })

    it('does not push the image off the screen while it still fits', () => {
      expect(drag({ x: 0, y: 0 }, DOUBLED, RAISED_LAYOUT).y).toBe(
        RAISED_IMAGE_HEIGHT - RAISED_CENTER_Y,
      )
    })
  })

  describe('a swipe', () => {
    const OVER_DISTANCE = SWIPE_DISTANCE_PX + 1

    it.each([
      ['left', 'just over the distance to the left', -OVER_DISTANCE, 0],
      ['right', 'just over the distance to the right', OVER_DISTANCE, 0],
      ['left', 'slightly longer sideways', -OVER_DISTANCE, SWIPE_DISTANCE_PX],
      [null, 'exactly the distance', SWIPE_DISTANCE_PX, 0],
      [null, 'as long downwards as sideways', OVER_DISTANCE, OVER_DISTANCE],
      [null, 'longer upwards than sideways', OVER_DISTANCE, -FAR_PX],
      [null, 'no movement', 0, 0],
    ])('is %s for %s', (direction, _, x, y) => {
      expect(readSwipe(CENTER, { x: CENTER.x + x, y: CENTER.y + y })).toBe(
        direction,
      )
    })
  })

  it('changes nothing without fingers', () => {
    expect(moveByFingers(DOUBLED, [], [], FULL_WIDTH_LAYOUT)).toEqual(DOUBLED)
  })
})
