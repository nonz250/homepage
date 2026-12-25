<template>
  <embed-frame v-if="isValid" service-name="SlideShare" :url="url">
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
import { computed } from 'vue'
import EmbedFrame from '~/components/parts/EmbedFrame.vue'
import {
  IFRAME_LOADING_LAZY,
  IFRAME_REFERRER_POLICY,
  SLIDESHARE_EMBED_BASE_URL,
} from '~/constants/zenn-embed'
import { getIframePolicy } from '~/config/iframe-allowlist'
import { validateSlideShareKey } from '~/utils/markdown/validateEmbedId'

const IFRAME_TITLE_PREFIX = 'SlideShare embed'

const props = defineProps<{
  id: string
  url: string
}>()

const isValid = computed<boolean>(() => validateSlideShareKey(props.id).valid)

const policy = getIframePolicy('slideshare')

const src = computed<string>(() => `${SLIDESHARE_EMBED_BASE_URL}/${props.id}`)

const iframeTitle = computed<string>(
  () => `${IFRAME_TITLE_PREFIX} ${props.id}`,
)

const loadingStrategy = IFRAME_LOADING_LAZY
const referrerPolicy = IFRAME_REFERRER_POLICY
</script>

<style scoped lang="scss">
.frame {
  // 16:9 にすると、Chromium でページ送りと全画面のボタンが枠の下に隠れる。
  aspect-ratio: 4 / 3;
  background-color: #f5f5f5;
}
</style>
