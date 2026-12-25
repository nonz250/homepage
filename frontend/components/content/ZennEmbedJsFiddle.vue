<template>
  <embed-frame v-if="isValid" service-name="JSFiddle" :url="url">
    <iframe
      class="frame"
      :src="id"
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
} from '~/constants/zenn-embed'
import { getIframePolicy } from '~/config/iframe-allowlist'
import { validateJsFiddleUrl } from '~/utils/markdown/validateEmbedId'

const IFRAME_TITLE_PREFIX = 'JSFiddle embed'

const props = defineProps<{
  id: string
  url: string
}>()

const policy = getIframePolicy('jsfiddle')

const isValid = computed<boolean>(
  () =>
    validateJsFiddleUrl(props.id).valid &&
    new URL(props.id).origin === policy.origin,
)

const iframeTitle = computed<string>(
  () => `${IFRAME_TITLE_PREFIX} ${new URL(props.id).pathname}`,
)

const loadingStrategy = IFRAME_LOADING_LAZY
const referrerPolicy = IFRAME_REFERRER_POLICY
</script>

<style scoped lang="scss">
.frame {
  aspect-ratio: 4 / 3;
  background-color: #f5f5f5;
}
</style>
