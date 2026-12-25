<template>
  <embed-frame v-if="isValid" service-name="blueprintUE" :url="url">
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
import { validateBlueprintUeUrl } from '~/utils/markdown/validateEmbedId'

const IFRAME_TITLE_PREFIX = 'blueprintUE embed'

const props = defineProps<{
  id: string
  url: string
}>()

const isValid = computed<boolean>(() => validateBlueprintUeUrl(props.id).valid)

const policy = getIframePolicy('blueprintue')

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
