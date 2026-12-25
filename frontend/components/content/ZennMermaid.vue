<template>
  <div class="mermaid-wrapper">
    <div
      v-if="svg"
      class="mermaid-rendered"
      aria-label="Mermaid diagram"
      v-html="svg"
    />
    <pre v-else class="mermaid-fallback"><code>{{ code }}</code></pre>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { MERMAID_UNIQUE_ID_PREFIX } from '../../constants/zenn-embed'

interface Props {
  /**
   * Mermaid DSL 本文。`<zenn-mermaid code="...">` の code attribute として
   * 渡される。
   */
  code: string
}

const props = defineProps<Props>()

const svg = ref('')

const LABEL_WRAPPING_WIDTH_PX = 200

/**
 * `mermaid.render(id, code)` で使う一意 ID を生成する。
 *
 * `crypto.randomUUID()` が利用できる環境 (modern browsers, Node 20+) では
 * それを使い、不可の環境では `Math.random` + タイムスタンプで fallback する。
 * 同一ページ内で複数の diagram が共存するときに ID 衝突させないことが目的。
 */
function buildUniqueId(): string {
  const suffix = buildRandomSuffix()
  return `${MERMAID_UNIQUE_ID_PREFIX}${suffix}`
}

/**
 * ランダムな suffix を生成する。`crypto.randomUUID` があれば先頭 8 文字、
 * なければ `Math.random().toString(36)` の先頭 8 文字 + 時刻末尾で fallback。
 */
function buildRandomSuffix(): string {
  const RANDOM_SUFFIX_LENGTH = 8
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID().slice(0, RANDOM_SUFFIX_LENGTH)
  }
  const randomPart = Math.random()
    .toString(36)
    .slice(2, 2 + RANDOM_SUFFIX_LENGTH)
  const timePart = Date.now().toString(36)
  return `${randomPart}${timePart}`
}

// <ClientOnly> で囲まない。囲むと、onMounted の時点で中身がまだ作られていない。
onMounted(async () => {
  if (props.code.length === 0) {
    return
  }
  try {
    const { default: mermaid } = await import('mermaid')
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'classic',
      // 付けないと、構文に誤りがあるときに mermaid がエラーの絵を body の末尾に残す。
      suppressErrorRendering: true,
      flowchart: { wrappingWidth: LABEL_WRAPPING_WIDTH_PX },
      state: { wrappingWidth: LABEL_WRAPPING_WIDTH_PX },
    })
    const rendered = await mermaid.render(buildUniqueId(), props.code)
    svg.value = rendered.svg
  }
  catch {
    // 例外を上げ直さない。svg が空のままなので、図のコードの表示が続く。
  }
})
</script>

<style scoped lang="scss">
.mermaid-wrapper {
  margin: 1rem 0;
}

.mermaid-rendered {
  :deep(svg) {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 0 auto;
  }
}

.mermaid-fallback {
  max-width: 100%;
  padding: 0.75rem 1rem;
  background-color: rgba(0, 0, 0, 0.05);
  border-radius: 0.4rem;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;

  code {
    font-family: 'SFMono-Regular', 'Consolas', 'Liberation Mono', monospace;
    font-size: 0.85rem;
  }
}
</style>
