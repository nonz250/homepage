import { nextTick } from 'vue'

export interface ImageSize {
  readonly width: number
  readonly height: number
}

function finishLoading(
  image: HTMLImageElement,
  { width, height }: ImageSize,
  eventType: 'load' | 'error',
): void {
  // happy-dom は画像を読み込まない。
  Object.defineProperties(image, {
    complete: { value: true, configurable: true },
    naturalWidth: { value: width, configurable: true },
    naturalHeight: { value: height, configurable: true },
  })
  image.dispatchEvent(new Event(eventType))
}

/** `root` の中の画像を、すべて読み込んだ状態にする。 */
export async function loadImages(
  root: ParentNode,
  size: ImageSize,
): Promise<void> {
  for (const image of root.querySelectorAll('img')) {
    finishLoading(image, size, 'load')
  }
  await nextTick()
}

/** `root` の中の画像を、すべて読み込みに失敗した状態にする。 */
export async function failImages(root: ParentNode): Promise<void> {
  for (const image of root.querySelectorAll('img')) {
    finishLoading(image, { width: 0, height: 0 }, 'error')
  }
  await nextTick()
}
