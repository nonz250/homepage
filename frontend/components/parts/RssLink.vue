<template>
  <a :href="RSS_FEED_PATH" aria-label="RSS フィード" class="v-RssLink">
    <svg viewBox="-32 0 512 512" aria-hidden="true" class="icon">
      <circle cx="64" cy="416" r="64" />
      <path d="M32 64a384 384 0 0 1 384 384M32 192a256 256 0 0 1 256 256" />
    </svg>
    <span class="text">RSS</span>
  </a>
</template>

<script setup lang="ts">
/**
 * RSS フィードへのリンク。
 *
 * 文字とロゴの大きさは、置いた場所の文字の大きさに合わせる。
 */
import { RSS_FEED_PATH } from '~/constants/rss'

// nuxt-link は使わない。フィードはページではないので、サイト内の移動として扱うと 404 になる。
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";
@use "assets/scss/typography";

$min-target-size: 24px;
$icon-gap: 0.4em;
$icon-line-width: 64;

.v-RssLink {
  --target-size: var(--rss-link-height, #{$min-target-size});
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: $icon-gap;
  height: var(--target-size);
  // 押せる範囲だけを広げ、並んだ文字の行の高さは変えない。
  margin-block: calc((1lh - var(--target-size)) / 2);
  color: color.$lnk-black;
  font-weight: bold;
  text-decoration: none;

  &:hover {
    color: color.$black;
  }

  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: size.$focus-outline-offset;
  }
}

.icon {
  width: 1em;
  height: 1em;
  fill: currentColor;

  path {
    fill: none;
    stroke: currentColor;
    stroke-width: $icon-line-width;
    stroke-linecap: round;
  }
}

.text {
  text-decoration: underline;
  text-decoration-thickness: typography.$article-link-underline-width;
  text-underline-offset: typography.$article-link-underline-offset;

  .v-RssLink:hover & {
    text-decoration-thickness: typography.$article-link-underline-width-hover;
  }
}
</style>
