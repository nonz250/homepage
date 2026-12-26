<template>
  <div class="mermaid-wrapper" :data-zoomable="svg ? '' : undefined">
    <template v-if="svg">
      <div
        class="mermaid-rendered"
        aria-label="Mermaid diagram"
        v-html="svg"
      />
      <button
        type="button"
        aria-label="図を拡大する"
        aria-haspopup="dialog"
        class="zoom-button"
      />
    </template>
    <pre v-else class="mermaid-fallback"><code>{{ code }}</code></pre>
  </div>
</template>

<script setup lang="ts">
// 図に role="button" を付けない。付けると、図の中の文字が読み上げられなくなる。
// 代わりに、キーボードと読み上げのための透明なボタンを図に重ねる。
import { onMounted, ref, watch } from 'vue'
import { MERMAID_THEME_VARIABLES } from '../../constants/mermaidTheme'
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
const MIN_NODE_WIDTH_PX = 0
const NODE_SIZE = {
  wrappingWidth: LABEL_WRAPPING_WIDTH_PX,
  minNodeWidth: MIN_NODE_WIDTH_PX,
}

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

async function renderDiagram(): Promise<void> {
  const { code } = props
  const rendered = code.length === 0 ? '' : await renderSvg(code)
  // 描画中に code が変わったら、古い図で新しい図を上書きしない。
  if (code === props.code) {
    svg.value = rendered
  }
}

async function renderSvg(code: string): Promise<string> {
  try {
    const { default: mermaid } = await import('mermaid')
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'classic',
      themeVariables: MERMAID_THEME_VARIABLES,
      flowchart: NODE_SIZE,
      state: NODE_SIZE,
    })
    const rendered = await mermaid.render(buildUniqueId(), code)
    return rendered.svg
  }
  catch {
    // 例外を上げ直さない。空の文字列を返すと、図のコードが表示される。
    return ''
  }
}

// <ClientOnly> で囲まない。囲むと、onMounted の時点で中身がまだ作られていない。
onMounted(renderDiagram)
watch(() => props.code, renderDiagram)
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

.mermaid-wrapper {
  position: relative;
  margin: 1rem 0;
}

.mermaid-rendered {
  :deep(svg) {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 0 auto;
    cursor: zoom-in;
  }
}

.zoom-button {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  background: none;
  // 図の横の余白を押しても開かないように、マウスと指では図そのものを押させる。
  pointer-events: none;

  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: size.$focus-outline-offset;
  }
}

.mermaid-fallback {
  max-width: 100%;
  padding: 0.75rem 1rem;
  background-color: rgba(0, 0, 0, 0.05);
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;

  code {
    font-family: 'SFMono-Regular', 'Consolas', 'Liberation Mono', monospace;
    font-size: 0.85rem;
  }
}
</style>
