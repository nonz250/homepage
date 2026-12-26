<template>
  <a
    :href="link"
    target="_blank"
    rel="noopener noreferrer"
    class="v-Anchor"
  >
    <slot />
  </a>
</template>

<script setup lang="ts">
defineProps<{
  link: string
}>()
</script>

<style scoped lang="scss">
@use "assets/scss/color";

.v-Anchor {
  position: relative;
  color: color.$lnk-black;
  font-weight: bold;
}
</style>
