import type { RouterConfig } from '@nuxt/schema'
import {
  START_LOCATION,
  type RouteLocationNormalized,
  type RouterScrollBehavior,
} from 'vue-router'
import { useNuxtApp } from '#imports'
import { HEADER_SHRINK_THRESHOLD_PX } from '../constants/timing'

const HOME_PATH = '/'
const DIGIT_ID_PREFIX = '_'

const withoutTrailingSlash = (path: string) => path.replace(/\/$/, '')

const isPageChange = (
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
) =>
  from !== START_LOCATION &&
  withoutTrailingSlash(to.path) !== withoutTrailingSlash(from.path)

// Nuxt Content は、数字で始まる見出しの ID の前に「_」を付ける。「_」の無い
// 「#1-見出し」の形のリンクは、書いてあるとおりの ID だけでは見つからない。
const findTarget = (id: string) =>
  document.getElementById(id) ??
  (/^\d/.test(id) ? document.getElementById(`${DIGIT_ID_PREFIX}${id}`) : null)

const findPosition = (
  hash: string,
  savedPosition: Parameters<RouterScrollBehavior>[2],
) => {
  if (savedPosition) {
    return savedPosition
  }

  const target = findTarget(hash.slice(1))
  if (target) {
    // behavior は指定しない。指定すると CSS の scroll-behavior より優先され、
    // 「視差効果を減らす」の設定が反映されなくなる。
    return {
      el: `#${target.id}`,
      top: parseFloat(getComputedStyle(target).scrollMarginTop),
    }
  }

  return { top: 0 }
}

// 描画の途中で同じページの別の節へ移ると、ページが変わらない移動でも待つ必要がある。
let pageRender: Promise<void> | null = null

/**
 * Nuxt の router オプション。
 *
 * vue-scrollto から vue-router の scrollBehavior へ移行するための設定。
 * vue-router は CSS の scroll-margin-top を見ずに移動先を計算するので、
 * hash リンク (/#about など) では、その値を読み取って渡す。
 *
 * Nuxt の標準の scrollBehavior は使わない。トップの中で「戻る」を押したとき、
 * 元の位置ではなく節の先頭へ移動するため。
 */
export default <RouterConfig>{
  async scrollBehavior(to, from, savedPosition) {
    if (isPageChange(to, from)) {
      const { hooks } = useNuxtApp()
      pageRender = new Promise((resolve) => {
        // page:loading:end は、表示中の URL へのリンクをもう一度押したときも
        // 呼ばれ、描画の終わりを表さないので使えない。
        hooks.hookOnce('page:finish', () => {
          pageRender = null
          resolve()
        })
      })
    }

    // トップの節へのリンクはメニューにしか無く、メニューは上部でだけ表示される。
    // 上部より下で押されるのは、節へ移ってからメニューが隠れるまでの間だけである。
    // URL を直接開くと、Nuxt が起動時に同じ URL へもう一度移る。ブラウザがすでに
    // 節へ移っていて画面は上部より下にあるので、同じ節への移動は除く。
    const isRightAfterJump =
      to.path === HOME_PATH &&
      from.hash !== '' &&
      to.hash !== from.hash &&
      !savedPosition &&
      window.scrollY > HEADER_SHRINK_THRESHOLD_PX

    if (!pageRender && !isRightAfterJump) {
      return findPosition(to.hash, savedPosition)
    }

    await pageRender

    // 描画の直後に滑らかにスクロールさせると、WebKit で節に着く前に終わることが
    // ある。'auto' は CSS の scroll-behavior: smooth に従うので使えない。
    return { ...findPosition(to.hash, savedPosition), behavior: 'instant' }
  },
}
