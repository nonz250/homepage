<template>
  <nav aria-label="目次" class="v-ArticleTocSide">
    <p class="toc-title">目次</p>
    <ul class="toc-list">
      <li v-for="heading in headings" :key="heading.id">
        <a
          :href="`#${heading.id}`"
          class="toc-link"
          :class="`depth-${heading.depth}`"
        >{{ heading.text }}</a>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import type { FlatTocHeading } from '~/utils/article/flattenTocLinks'

defineProps<{
  headings: readonly FlatTocHeading[]
}>()
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

$sticky-top: 96px;
// 紙の下の余白とフッターの高さの合計に、少し余裕を足した値。引かないと、記事の
// 最後で目次が紙の下端に押し上げられ、画面の右上の折り目に重なる。
$space-below: 112px;
$background-opacity: 0.85;
$font-size: 12px;
$title-gap: 6px;
$link-padding: 3px;
$link-indent: 12px;
$nested-link-indent: $link-indent * 2;

.v-ArticleTocSide {
  position: sticky;
  top: $sticky-top;
  max-height: calc(100vh - #{$sticky-top + $space-below});
  max-height: calc(100dvh - #{$sticky-top + $space-below});
  overflow-y: auto;
  background-color: rgba(color.$white, $background-opacity);
  font-size: $font-size;
  line-height: 1.5;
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
