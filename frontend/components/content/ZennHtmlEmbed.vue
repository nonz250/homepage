<template>
  <div class="html-embed">
    <div class="label">{{ LABEL }}</div>
    <!-- sandbox に allow-scripts を足さない。allow-same-origin と両方を付けると、埋め込みのスクリプトが記事のページを操作できる。 -->
    <iframe
      ref="frame"
      class="frame"
      sandbox="allow-same-origin"
      :srcdoc="html"
      :height="height"
      :title="LABEL"
      @load="startMeasuring"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { HTML_EMBED_MAX_HEIGHT_PX } from '../../constants/zenn-embed'

const LABEL = 'HTML の埋め込み'
const SRCDOC_URL = 'about:srcdoc'
const MOVE_EVENTS = ['change', 'transitionend', 'animationend']

defineProps<{
  html: string
}>()

const frame = ref<HTMLIFrameElement>()
const height = ref<number>()
let measuring: AbortController | undefined

function startMeasuring(): void {
  measuring?.abort()
  const embedded = frame.value?.contentDocument
  // 読み込む前の iframe には about:blank の空の文書が入っている。
  if (embedded?.URL !== SRCDOC_URL || embedded.documentElement === null) {
    return
  }
  const root = embedded.documentElement
  measuring = new AbortController()
  const { signal } = measuring
  const observer = new ResizeObserver(() => fitHeight(root))
  signal.addEventListener('abort', () => observer.disconnect())
  // html だけを監視しない。絶対配置のパネルなどは、開閉しても html の大きさが変わらない。
  for (const element of [root, ...root.querySelectorAll('*')]) {
    observer.observe(element)
  }
  // ResizeObserver だけにしない。transform や top で動くパネルは、要素の大きさが変わらない。
  for (const name of MOVE_EVENTS) {
    embedded.addEventListener(name, () => fitHeight(root), { signal })
  }
}

function fitHeight(root: HTMLElement): void {
  const contentHeight = contentHeightOf(root)
  // 0 のときに既定の高さへ戻さない。calc(100vh - 2rem) のような中身では、枠が縮んで戻る動きを繰り返す。
  if (contentHeight === 0) {
    return
  }
  const viewportHeight = root.ownerDocument.defaultView?.innerHeight ?? 0
  // 足さないと、スクロールバーを常に表示する環境で中身の下端が隠れる。
  const scrollbarHeight = Math.max(viewportHeight - root.clientHeight, 0)
  height.value = Math.min(
    Math.ceil(contentHeight) + scrollbarHeight,
    HTML_EMBED_MAX_HEIGHT_PX,
  )
}

/**
 * html の高さだけで決めない。`height: 100%` のような指定があると、html の高さは
 * 枠の高さと同じになり、はみ出した中身の分が入らない。
 */
function contentHeightOf(root: HTMLElement): number {
  const { top, height: rootHeight } = root.getBoundingClientRect()
  const { body } = root.ownerDocument
  const bodyTop = body.getBoundingClientRect().top - top
  return Math.max(rootHeight, bodyTop + body.clientTop + body.scrollHeight)
}

// ビルドした HTML から表示したときは、ここより先に load が終わっていることがある。
onMounted(startMeasuring)
onBeforeUnmount(() => measuring?.abort())
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

.html-embed {
  margin: 1.25rem 0;
  border: size.$rule-width solid color.$fold-crease;
}

.label {
  padding: 0.2rem 0.8rem;
  background-color: color.$surface;
  font-size: 0.75rem;
  color: color.$lnk-black;
}

.frame {
  display: block;
  width: 100%;
  border: 0;
}
</style>
