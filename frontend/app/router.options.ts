import type { RouterConfig } from '@nuxt/schema'

/**
 * Nuxt の router オプション。
 *
 * vue-scrollto から vue-router の scrollBehavior へ移行するための設定。
 * vue-router は CSS の scroll-margin-top を見ずに移動先を計算するので、
 * hash リンク (/#about など) では、その値を読み取って渡す。
 */
export default <RouterConfig>{
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }

    if (to.hash) {
      const target = document.getElementById(to.hash.slice(1))
      return {
        el: to.hash,
        top: target ? parseFloat(getComputedStyle(target).scrollMarginTop) : 0,
        behavior: 'smooth',
      }
    }

    return { top: 0 }
  },
}
