<template>
  <nav
    ref="toc"
    aria-label="目次"
    class="v-ArticleTocSide"
    :class="{ 'is-scrollable': isScrollable }"
    @focusin="revealFocusedLink"
  >
    <p class="toc-title">目次</p>
    <ul class="toc-list">
      <li v-for="heading in headings" :key="heading.id">
        <a
          :href="`#${heading.id}`"
          class="toc-link"
          :class="`depth-${heading.depth}`"
          :aria-current="heading.id === currentId ? 'true' : undefined"
        >{{ heading.text }}</a>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useCurrentHeading } from '~/composables/useCurrentHeading'
import type { FlatTocHeading } from '~/utils/article/flattenTocLinks'

const props = defineProps<{
  headings: readonly FlatTocHeading[]
}>()

const toc = useTemplateRef<HTMLElement>('toc')
const currentId = useCurrentHeading(() => props.headings.map(({ id }) => id))

// scrollIntoView は、目次だけでなく記事のスクロールまで動かすので使わない。
const revealLink = (link: Element | null | undefined) => {
  if (!toc.value || !link) {
    return
  }
  const tocRect = toc.value.getBoundingClientRect()
  const linkRect = link.getBoundingClientRect()
  if (linkRect.top < tocRect.top) {
    toc.value.scrollTop -= tocRect.top - linkRect.top
  } else if (linkRect.bottom > tocRect.bottom) {
    toc.value.scrollTop += linkRect.bottom - tocRect.bottom
  }
}

const findFocusedLink = () => toc.value?.querySelector(':focus-visible')

// Firefox は、端で少し欠けた項目へキーボードで移動しても、目次をスクロールしない。
// マウスで押したときに動かすと、項目がずれて押せなくなるので、キーボードに限る。
const revealFocusedLink = () => revealLink(findFocusedLink())

// キーボードで項目へ移動すると、ブラウザが記事もスクロールし、読んでいる見出しが
// 変わることがある。読んでいる見出しを優先すると、移動した先の項目が隠れる。
const revealCurrentLink = () => {
  const link =
    findFocusedLink() ?? toc.value?.querySelector('[aria-current]')
  if (link) {
    revealLink(link)
  } else {
    // 記事の先頭へ一度に戻ると、目次の「目次」の文字と最初の項目が隠れたままになる。
    toc.value?.scrollTo({ top: 0 })
  }
}

watch(currentId, revealCurrentLink, { flush: 'post' })

const isScrollable = ref(false)

const updateScrollable = () => {
  if (toc.value) {
    isScrollable.value = toc.value.scrollHeight > toc.value.clientHeight
  }
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (toc.value) {
    resizeObserver = new ResizeObserver(() => {
      updateScrollable()
      // 画面の幅を広げて目次が現れたときは、読んでいる見出しが変わらなくても動かす。
      revealCurrentLink()
    })
    resizeObserver.observe(toc.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

$sticky-top: 6rem;
// 紙の下の余白とフッターの高さの合計に、少し余裕を足した値。引かないと、記事の
// 最後で目次が紙の下端に押し上げられ、画面の右上の折り目に重なる。
$space-below: 7rem;
$background-opacity: 0.85;
$font-size: 0.75rem;
$line-height: 1.5;
$title-gap: 6px;
$link-padding: 3px;
$link-indent: 12px;
$nested-link-indent: $link-indent * 2;
$current-line-width: 3px;

.v-ArticleTocSide {
  position: sticky;
  top: $sticky-top;
  max-height: calc(100vh - #{$sticky-top + $space-below});
  max-height: calc(100dvh - #{$sticky-top + $space-below});
  overflow-y: auto;
  background-color: rgba(color.$white, $background-opacity);
  font-size: $font-size;
  line-height: $line-height;

  // 常に付けると、すべての項目が収まる目次の上で、ホイールを回しても記事が
  // スクロールしなくなる。
  &.is-scrollable {
    overscroll-behavior-y: contain;
  }
}

.toc-title {
  margin: 0 0 $title-gap;
  padding-left: $link-indent + size.$rule-width;
  font-weight: bold;
  color: color.$black;
}

.toc-list {
  margin: 0;
  padding: 0;
  border-left: size.$rule-width solid color.$fold-crease;
  list-style: none;
}

.toc-link {
  display: block;
  padding: $link-padding 0 $link-padding $link-indent;
  color: color.$lnk-black;
  text-decoration: none;
  overflow-wrap: anywhere;

  &.depth-3 {
    padding-left: $nested-link-indent;
  }

  &[aria-current] {
    // box-shadow で描くと、色を強制する表示で消える。
    border-left: $current-line-width solid color.$black;
    padding-left: $link-indent - $current-line-width;
    font-weight: bold;
    color: color.$black;

    &.depth-3 {
      padding-left: $nested-link-indent - $current-line-width;
    }
  }

  &:hover {
    color: color.$lab-blue;
  }

  // 外側に描くと、目次の中のスクロールの端で枠が欠ける。
  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: -(size.$focus-outline-width);
  }
}
</style>
