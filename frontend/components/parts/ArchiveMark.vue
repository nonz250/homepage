<template>
  <span class="v-ArchiveMark">
    <svg viewBox="0 0 16 16" aria-hidden="true" class="icon">
      <path d="M1 2h14v4H1zM2 7h12v7H2zm4 2v1.5h4V9z" fill-rule="evenodd" />
    </svg>
    アーカイブ
  </span>
</template>

<script setup lang="ts">
/**
 * 古い記事だとわかるように付ける、アーカイブマーク。
 *
 * 文字とアイコンの大きさは、置いた場所の文字の大きさに合わせる。
 */
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

$icon-gap: 0.35em;
$padding: 0.1rem 0.45rem;
$line-height: 1.4;
$icon-size: 1em;

.v-ArchiveMark {
  display: inline-flex;
  align-items: center;
  gap: $icon-gap;
  padding: $padding;
  border: size.$rule-width solid color.$lnk-black;
  background-color: color.$white;
  color: color.$black;
  font-weight: bold;
  line-height: $line-height;
  white-space: nowrap;
}

.icon {
  flex-shrink: 0;
  width: $icon-size;
  height: $icon-size;
  fill: currentColor;
}
</style>
