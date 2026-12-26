<template>
  <img
    ref="image"
    :src="src"
    :alt="alt"
    :width="width"
    :height="height"
    v-bind="zoomAttributes"
    @load="updateZoomable"
    @error="updateZoomable"
  >
</template>

<script setup lang="ts">
/**
 * 記事の画像。`@nuxtjs/mdc` の `ProseImg` を置き換え、押すと拡大できることを示す。
 */
import { computed, onMounted, ref, useTemplateRef } from 'vue'

const UNNAMED_IMAGE_LABEL = '画像を拡大する'

const props = withDefaults(
  defineProps<{
    src?: string
    alt?: string
    width?: string | number
    height?: string | number
  }>(),
  { src: '', alt: '', width: undefined, height: undefined },
)

const image = useTemplateRef<HTMLImageElement>('image')
const isZoomable = ref(false)

const updateZoomable = () => {
  const element = image.value
  isZoomable.value =
    element !== null &&
    element.complete &&
    element.naturalWidth > 0 &&
    element.closest('a') === null
}

// ビルドした HTML には付けない。JavaScript が動かないと、押しても何も起きないボタンになる。
//
// <button> で囲まない。`figure > img` や `p img` に当てた記事ページの CSS が外れ、
// 拡大していないときの見た目が変わる。
const zoomAttributes = computed(() =>
  isZoomable.value
    ? {
        'data-zoomable': '',
        role: 'button',
        tabindex: 0,
        'aria-haspopup': 'dialog' as const,
        'aria-label': props.alt === '' ? UNNAMED_IMAGE_LABEL : undefined,
      }
    : {},
)

// hydration の前に読み込みが終わった画像では、load イベントを受け取れない。
onMounted(updateZoomable)
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

[data-zoomable] {
  cursor: zoom-in;

  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: size.$focus-outline-offset;
  }
}
</style>
