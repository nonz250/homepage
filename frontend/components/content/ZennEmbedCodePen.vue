<template>
  <embed-frame v-if="isValid" service-name="CodePen" :url="url">
    <iframe
      class="frame"
      :src="src"
      :sandbox="policy.sandbox"
      :allow="policy.allow"
      :title="iframeTitle"
      :loading="loadingStrategy"
      :referrerpolicy="referrerPolicy"
    />
  </embed-frame>
</template>

<script setup lang="ts">
/**
 * Zenn 独自記法 `@[codepen](https://codepen.io/user/pen/hash)` に対応する
 * MDC コンポーネント。
 *
 * 受け取った `id` prop は `user/pen/hash` または `user/embed/hash` の
 * パス形式で、`validateCodePenPath` を通過したもののみ iframe を描画する。
 * src は `${origin}/${id}` で組み立て、sandbox/allow は iframe-allowlist の
 * `codepen` ポリシーを参照する。
 */
import { computed } from 'vue'
import EmbedFrame from '~/components/parts/EmbedFrame.vue'
import {
  CODEPEN_EMBED_ORIGIN,
  IFRAME_LOADING_LAZY,
  IFRAME_REFERRER_POLICY,
} from '~/constants/zenn-embed'
import { getIframePolicy } from '~/config/iframe-allowlist'
import { validateCodePenPath } from '~/utils/markdown/validateEmbedId'

/**
 * a11y 用の iframe title 接頭辞。i18n 対応は本 Phase のスコープ外。
 */
const IFRAME_TITLE_PREFIX = 'CodePen embed'

const props = defineProps<{
  id: string
  url: string
}>()

const isValid = computed<boolean>(() => validateCodePenPath(props.id).valid)

const policy = getIframePolicy('codepen')

const src = computed<string>(() => `${CODEPEN_EMBED_ORIGIN}/${props.id}`)

const iframeTitle = computed<string>(() => `${IFRAME_TITLE_PREFIX} ${props.id}`)

const loadingStrategy = IFRAME_LOADING_LAZY
const referrerPolicy = IFRAME_REFERRER_POLICY
</script>

<style scoped lang="scss">
.frame {
  aspect-ratio: 4 / 3;
  background-color: #f5f5f5;
}
</style>
