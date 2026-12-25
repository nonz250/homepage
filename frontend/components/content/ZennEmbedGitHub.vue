<template>
  <code-frame class="github-file" :title="title" :url="url">
    <slot />
  </code-frame>
</template>

<script setup lang="ts">
/**
 * GitHub のファイルのコードを表示する MDC コンポーネント。
 *
 * コードはビルドのときに取得し、行番号の付いた要素としてスロットに入る。
 */
import { computed } from 'vue'
import CodeFrame from '~/components/parts/CodeFrame.vue'

const props = defineProps<{
  repository: string
  filename: string
  url: string
  /** 表示する行の範囲。ファイル全体を表示するときは省く。 */
  startLine?: string
  endLine?: string
}>()

const lineLabel = computed(() => {
  if (props.startLine === undefined || props.endLine === undefined) {
    return null
  }
  return props.startLine === props.endLine
    ? `${props.startLine} 行目`
    : `${props.startLine}〜${props.endLine} 行目`
})

const title = computed(() =>
  [props.repository, props.filename, lineLabel.value]
    .filter((part) => part !== null)
    .join(' · '),
)
</script>

<style scoped lang="scss">
@use "assets/scss/color";

$line-number-gap: 1rem;

// 行番号を文字として HTML に入れない。コードをコピーしたときに、行番号まで入るため。
.github-file :deep(.line)::before {
  content: attr(data-line);
  display: inline-block;
  width: var(--line-number-width);
  margin-right: $line-number-gap;
  color: color.$lnk-black;
  text-align: right;
}
</style>
