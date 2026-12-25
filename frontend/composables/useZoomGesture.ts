import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { TAP_TOLERANCE_PX } from '~/constants/zoom'
import {
  distanceBetween,
  INITIAL_TRANSFORM,
  moveByFingers,
  type Point,
  type ZoomLayout,
  type ZoomTransform,
} from '~/utils/zoom/zoomGesture'

interface GestureStart {
  readonly transform: ZoomTransform
  readonly layout: ZoomLayout
  readonly points: readonly Point[]
}

const MAX_FINGERS = 2

const toPoint = ({ clientX, clientY }: PointerEvent): Point => ({
  x: clientX,
  y: clientY,
})

/**
 * 指の操作を、画像か図の倍率と位置に変える。
 *
 * ブラウザの標準の拡大は使わない。ページ全体が広がり、拡大表示を閉じても倍率が
 * 戻らず、「閉じる」のボタンも画面の外へ出るためである。
 *
 * @param getViewport 画像か図を動かせる範囲の要素を返す関数
 * @param getMedia 画像か図の要素を返す関数
 */
export function useZoomGesture(
  getViewport: () => HTMLElement | null,
  getMedia: () => HTMLElement | null,
) {
  const transform = shallowRef(INITIAL_TRANSFORM)
  const fingers = new Map<number, Point>()
  let start: GestureStart | null = null
  let pressedPoint: Point | null = null
  let isMoved = false

  const transformStyle = computed(() => {
    const { scale, x, y } = transform.value
    return { transform: `translate(${x}px, ${y}px) scale(${scale})` }
  })

  const measureLayout = (): ZoomLayout | null => {
    const viewport = getViewport()?.getBoundingClientRect()
    const media = getMedia()?.getBoundingClientRect()
    if (!viewport || !media) {
      return null
    }
    const { scale, x, y } = transform.value
    return {
      viewport: { width: viewport.width, height: viewport.height },
      media: { width: media.width / scale, height: media.height / scale },
      center: {
        x: media.left + media.width / 2 - x,
        y: media.top + media.height / 2 - y,
      },
    }
  }

  // 指の本数が変わるたびに測り直す。続けて使うと、離した指の分だけ画像が飛ぶ。
  const restart = () => {
    const layout = measureLayout()
    start = layout && {
      transform: transform.value,
      layout,
      points: [...fingers.values()],
    }
  }

  const reset = () => {
    transform.value = INITIAL_TRANSFORM
    fingers.clear()
    start = null
    isMoved = false
  }

  const forgetMove = () => {
    isMoved = false
  }

  const onPointerDown = (event: PointerEvent) => {
    // 画面の外で離した指は、pointerup が届かずに残ることがある。
    if (event.isPrimary) {
      fingers.clear()
      isMoved = false
      pressedPoint = toPoint(event)
    }
    if (fingers.size >= MAX_FINGERS) {
      return
    }
    fingers.set(event.pointerId, toPoint(event))
    isMoved ||= fingers.size === MAX_FINGERS
    restart()
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!start || !pressedPoint || !fingers.has(event.pointerId)) {
      return
    }
    const point = toPoint(event)
    fingers.set(event.pointerId, point)
    isMoved ||= distanceBetween(pressedPoint, point) > TAP_TOLERANCE_PX
    transform.value = moveByFingers(
      start.transform,
      start.points,
      [...fingers.values()],
      start.layout,
    )
  }

  const onPointerEnd = (event: PointerEvent) => {
    if (fingers.delete(event.pointerId)) {
      restart()
    }
  }

  // 端末を回転させると、前の向きで決めた位置では画像が画面の外に出ることがある。
  onMounted(() => window.addEventListener('resize', reset))
  onBeforeUnmount(() => window.removeEventListener('resize', reset))

  return {
    transformStyle,
    /** 直前の操作で、指かマウスが動いたか */
    wasMoved: () => isMoved,
    forgetMove,
    reset,
    pointerListeners: {
      pointerdown: onPointerDown,
      pointermove: onPointerMove,
      pointerup: onPointerEnd,
      pointercancel: onPointerEnd,
    },
  }
}
