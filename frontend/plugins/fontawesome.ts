import { config } from '@fortawesome/fontawesome-svg-core'

export default defineNuxtPlugin(() => {
  // 既定の true のままにすると、nuxt.config.ts の css で読み込んだスタイルが、
  // ブラウザで二重に追加される。
  config.autoAddCss = false
})
