<template>
  <div class="embed-frame">
    <slot />
    <a
      v-if="isSafeHref(url)"
      class="link"
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
    >{{ serviceName }} で開く</a>
  </div>
</template>

<script setup lang="ts">
/**
 * 外部サービスの埋め込みを囲む枠と、元のページへのリンク。
 *
 * `components/content/` には置かない。置くと、記事の記法から直接呼び出せる
 * MDC コンポーネントとして登録される。
 */
defineProps<{
  serviceName: string
  url: string
}>()

/**
 * href として安全な URL か。テンプレート側の深層防御。
 *
 * 絶対 URL かつスキームが `http:` または `https:` のみ true。
 */
function isSafeHref(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  }
  catch {
    return false
  }
}
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

.embed-frame {
  margin: 1.25rem 0;
  border: size.$rule-width solid color.$rule;
  background-color: color.$white;

  // 縦横の比は、枠ではなく iframe に指定する。枠に指定すると、リンクの高さの分だけ比が変わる。
  :slotted(iframe) {
    display: block;
    width: 100%;
    border: 0;
  }
}

.link {
  display: block;
  padding: 0.4rem 0.8rem;
  font-size: 0.85rem;
  line-height: 1.6;
}
</style>
