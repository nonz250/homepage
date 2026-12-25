<template>
  <details class="details">
    <summary class="summary">{{ title }}</summary>
    <div class="body">
      <slot />
    </div>
  </details>
</template>

<script setup lang="ts">
/**
 * Zenn 独自記法 `:::details タイトル` に対応する MDC コンポーネント。
 *
 * `<details>` / `<summary>` のネイティブ HTML 要素を用いて折りたたみ UI を
 * 提供する。折りたたみ状態はブラウザ側で管理するため、Vue レベルでは
 * 状態を持たずステートレスに保つ (SRP)。本文となる slot 内容は `<summary>`
 * の外側・`<details>` の直下に配置し、開いたときだけ表示される。
 */
defineProps<{
  title: string
}>()
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

$marker-width: 9px;
$marker-half-height: 6px;
$marker-open-angle: 90deg;
$marker-turn-duration: 0.15s;

.details {
  margin: 1rem 0;
  border: size.$rule-width solid color.$rule;
  border-left: size.$accent-line-width solid color.$footer;
  background-color: color.$white;
}

.summary {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.7rem 1rem;
  background-color: color.$surface;
  color: color.$black;
  font-weight: 600;
  line-height: 1.6;
  cursor: pointer;

  // Safari は display を変えても標準の三角を表示する。
  &::-webkit-details-marker {
    display: none;
  }

  &::before {
    content: "";
    flex-shrink: 0;
    border: $marker-half-height solid transparent;
    border-right: 0;
    border-left: $marker-width solid color.$black;
    transition: transform $marker-turn-duration;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }

    // 色を強制する表示では、透明な枠線にも色が付き、印が四角になる。
    @media (forced-colors: active) {
      border-color: Canvas;
      border-left-color: CanvasText;
    }
  }

  &:hover {
    color: color.$lab-blue;
  }

  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: size.$focus-outline-offset;
  }
}

.details[open] > .summary::before {
  transform: rotate($marker-open-angle);
}

.body {
  padding: 1rem;
  line-height: 1.6;
  color: color.$black;
}

// .details から書かないと、記事ページが引用に付ける余白のほうが優先される。
.details > .body {
  > :deep(:first-child) {
    margin-top: 0;
  }

  > :deep(:last-child) {
    margin-bottom: 0;
  }
}
</style>
