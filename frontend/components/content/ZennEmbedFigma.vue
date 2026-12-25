<template>
  <embed-frame v-if="isValid" service-name="Figma" :url="url">
    <iframe
      class="frame"
      :src="id"
      :sandbox="policy.sandbox"
      :allow="policy.allow"
      :title="IFRAME_TITLE"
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
import { validateFigmaUrl } from '~/utils/markdown/validateEmbedId'

const IFRAME_TITLE = 'Figma embed'

const props = defineProps<{
  id: string
  url: string
}>()

const policy = getIframePolicy('figma')

const isValid = computed<boolean>(
  () =>
    validateFigmaUrl(props.id).valid &&
    new URL(props.id).origin === policy.origin,
)

const loadingStrategy = IFRAME_LOADING_LAZY
const referrerPolicy = IFRAME_REFERRER_POLICY
</script>

<style scoped lang="scss">
.frame {
  aspect-ratio: 16 / 9;
  background-color: #f5f5f5;
}
</style>
