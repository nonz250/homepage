import { defineConfig } from '@nuxtjs/mdc/config'
import { DIFF_META, shikiDiffLines } from './utils/markdown/shikiDiffLines'

// Nuxt Content は、原稿の解析結果を frontend/.data に残して使い回す。このファイルと
// transformer を変えても作り直されないので、変えたら frontend/.data を消す。
export default defineConfig({
  shiki: {
    transformers: (_code, _lang, _theme, { meta }) =>
      meta === DIFF_META ? [shikiDiffLines()] : [],
  },
})
