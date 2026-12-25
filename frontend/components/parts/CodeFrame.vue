<template>
  <div class="code-frame">
    <div class="title">{{ title }}</div>
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * コードの上に付ける見出しと、コードとの間の線。
 *
 * `components/content/` には置かない。置くと、記事の記法から直接呼び出せる
 * MDC コンポーネントとして登録される。
 */
defineProps<{
  title: string
}>()
</script>

<style scoped lang="scss">
@use "assets/scss/color";

$block-margin: 1.25rem;
$title-padding: 0.3rem 2rem 0.3rem 1rem;
$title-font-weight: 600;
$title-font-size: 0.8rem;
$title-line-height: 1.5;
$slant-width: 1.4rem;
$header-line-width: 2px;
$header-line-overlap: 1px;

.code-frame {
  margin: $block-margin 0;

  > :deep(pre) {
    // 付けないと、色を強制する表示で、見出しの地が線の上に重なって線が細くなる。
    position: relative;
    margin: 0;
    border-top: $header-line-width solid color.$footer;
  }
}

.title {
  position: relative;
  isolation: isolate;
  width: fit-content;
  max-width: 100%;
  padding: $title-padding;
  color: color.$white;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: $title-font-size;
  font-weight: $title-font-weight;
  line-height: $title-line-height;
  overflow-wrap: anywhere;

  &::before {
    content: "";
    position: absolute;
    // 重ねないと、見出しの高さの端数のため、Chromium で線との間に明るい線が出る。
    inset: 0 0 (-$header-line-overlap);
    z-index: -1;
    background-color: color.$footer;
    clip-path: polygon(
      0 0,
      calc(100% - #{$slant-width}) 0,
      100% calc(100% - #{$header-line-overlap}),
      100% 100%,
      0 100%
    );
    // 付けないと、背景を印刷しない設定のときに白い文字だけが残り、見出しが読めなくなる。
    print-color-adjust: exact;
  }
}
</style>
