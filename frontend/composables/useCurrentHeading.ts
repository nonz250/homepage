import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import {
  findCurrentHeading,
  type HeadingPosition,
} from '~/utils/article/findCurrentHeading'

// 目次から移動した見出しは scroll-margin-top の位置に止まる。小数の誤差で
// 線より下に残っても、移動した見出しを示せるようにする。
const LINE_MARGIN_PX = 16

const CLOSED_DETAILS_SELECTOR = 'details:not([open])'

// 閉じたアコーディオンの中の見出しは除く。ブラウザは、開いているときの位置を
// 返すので、後ろの見出しと順序が入れ替わる。
const findVisibleHeadings = (ids: readonly string[]) =>
  ids
    .map((id) => document.getElementById(id))
    .filter((heading) => heading !== null)
    .filter((heading) => !heading.closest(CLOSED_DETAILS_SELECTOR))

/**
 * 読んでいる見出しの id を返す。
 *
 * ビルドした HTML と食い違わないよう、最初の描画では null を返す。
 *
 * @param getIds 見出しの id を、記事に出てくる順に返す関数
 */
export function useCurrentHeading(
  getIds: () => readonly string[],
): Readonly<Ref<string | null>> {
  const currentId = ref<string | null>(null)
  let frameId: number | null = null
  let resizeObserver: ResizeObserver | null = null

  // 画像、図、埋め込みを読み込むと高さが変わるので、見出しの位置は保存しない。
  const update = () => {
    frameId = null
    const headings = findVisibleHeadings(getIds())
    const [firstHeading] = headings
    if (!firstHeading) {
      currentId.value = null
      return
    }

    const { scrollHeight, clientHeight } = document.documentElement
    const { scrollY } = window
    currentId.value = findCurrentHeading(
      headings.map(
        (heading): HeadingPosition => ({
          id: heading.id,
          top: heading.getBoundingClientRect().top + scrollY,
        }),
      ),
      {
        scrollTop: scrollY,
        maxScrollTop: scrollHeight - clientHeight,
        viewportHeight: clientHeight,
        lineOffset:
          parseFloat(getComputedStyle(firstHeading).scrollMarginTop) +
          LINE_MARGIN_PX,
      },
    )
  }

  const requestUpdate = () => {
    frameId ??= requestAnimationFrame(update)
  }

  onMounted(() => {
    window.addEventListener('scroll', requestUpdate, { passive: true })
    // 画面の高さだけが変わったときは、body の大きさが変わらない。
    window.addEventListener('resize', requestUpdate)
    resizeObserver = new ResizeObserver(requestUpdate)
    resizeObserver.observe(document.body)
    requestUpdate()
  })

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', requestUpdate)
    window.removeEventListener('resize', requestUpdate)
    resizeObserver?.disconnect()
    if (frameId !== null) {
      cancelAnimationFrame(frameId)
    }
  })

  return currentId
}
