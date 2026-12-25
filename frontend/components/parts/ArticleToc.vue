<template>
  <nav aria-label="目次" class="v-ArticleToc">
    <details>
      <summary class="toc-title">目次</summary>
      <ul class="toc-list">
        <li v-for="heading in headings" :key="heading.id">
          <a
            :href="`#${heading.id}`"
            class="toc-link"
            :class="`depth-${heading.depth}`"
          >{{ heading.text }}</a>
        </li>
      </ul>
    </details>
  </nav>
</template>

<script setup lang="ts">
/**
 * 紙の右側に目次を置けない幅の画面で、本文の前に置く閉じた目次。
 *
 * 右側の目次は `ArticleTocSide` が表示する。画面の幅を JavaScript で調べて
 * 出し分けると、ビルドした HTML と食い違って hydration の不一致が出るので、
 * 両方を HTML に出し、CSS で片方を隠す。
 */
import type { FlatTocHeading } from '~/utils/article/flattenTocLinks'

defineProps<{
  headings: readonly FlatTocHeading[]
}>()
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

$font-size: 0.875rem;
$line-height: 1.6;
$title-padding: 10px;
$link-padding: 5px;
$nested-indent: 16px;

.v-ArticleToc {
  border-top: size.$rule-width solid color.$rule;
  border-bottom: size.$rule-width solid color.$rule;
  font-size: $font-size;
  line-height: $line-height;

  @media print, screen and (min-width: size.$breakpoint-paper-side) {
    display: none;
  }
}

.toc-title {
  padding: $title-padding 0;
  font-weight: bold;
  color: color.$black;
  cursor: pointer;
}

.toc-list {
  margin: 0;
  padding: 0 0 $title-padding;
  list-style: none;
}

.toc-link {
  display: block;
  padding: $link-padding 0;
  color: color.$lnk-black;
  text-decoration: none;
  overflow-wrap: anywhere;

  &.depth-3 {
    padding-left: $nested-indent;
  }

  &:hover {
    color: color.$lab-blue;
  }
}

.toc-title,
.toc-link {
  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: size.$focus-outline-offset;
  }
}
</style>
