<template>
  <code-frame :title="filename">
    <slot />
  </code-frame>
</template>

<script setup lang="ts">
/**
 * ファイル名の付いたコードブロックに対応する MDC コンポーネント。
 */
import CodeFrame from '~/components/parts/CodeFrame.vue'

defineProps<{
  filename: string
}>()
</script>
