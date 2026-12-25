<template>
  <div class="code-block">
    <div class="filename">{{ filename }}</div>
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * ファイル名の付いたコードブロックに対応する MDC コンポーネント。
 */
defineProps<{
  filename: string
}>()
</script>

<style scoped lang="scss">
@use "assets/scss/color";

$block-margin: 1.25rem;
$filename-padding: 0.3rem 2rem 0.3rem 1rem;
$filename-font-weight: 600;
$filename-font-size: 0.8rem;
$filename-line-height: 1.5;
$slant-width: 1.4rem;
$header-line-width: 2px;

.code-block {
  margin: $block-margin 0;

  > :deep(pre) {
    margin: 0;
    border-top: $header-line-width solid color.$footer;
  }
}

.filename {
  position: relative;
  isolation: isolate;
  width: fit-content;
  max-width: 100%;
  padding: $filename-padding;
  color: color.$white;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: $filename-font-size;
  font-weight: $filename-font-weight;
  line-height: $filename-line-height;
  overflow-wrap: anywhere;

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background-color: color.$footer;
    clip-path: polygon(0 0, calc(100% - #{$slant-width}) 0, 100% 100%, 0 100%);
    // 付けないと、背景を印刷しない設定のときに白い文字だけが残り、ファイル名が読めなくなる。
    print-color-adjust: exact;
  }
}
</style>
