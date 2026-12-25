<template>
  <embed-frame v-if="isValid" service-name="SpeakerDeck" :url="url">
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
  SPEAKERDECK_EMBED_BASE_URL,
} from '~/constants/zenn-embed'
import { getIframePolicy } from '~/config/iframe-allowlist'
import { validateSpeakerDeckId } from '~/utils/markdown/validateEmbedId'

const IFRAME_TITLE_PREFIX = 'SpeakerDeck embed'

const props = defineProps<{
  id: string
  url: string
}>()

const isValid = computed<boolean>(() => validateSpeakerDeckId(props.id).valid)

const policy = getIframePolicy('speakerdeck')

const src = computed<string>(() => `${SPEAKERDECK_EMBED_BASE_URL}/${props.id}`)

const iframeTitle = computed<string>(
  () => `${IFRAME_TITLE_PREFIX} ${props.id}`,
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
