<template>
  <div class="layout">
    <the-header />
    <main class="main graph">
      <slot />
    </main>
    <the-footer />
  </div>
</template>

<script setup lang="ts">
import TheHeader from '~/components/TheHeader.vue'
import TheFooter from '~/components/TheFooter.vue'
</script>

<style scoped lang="scss">
.layout {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: var(--header-height);
  display: flex;
  flex-direction: column;
}

// 本文が短いページでも、フッターの上まで方眼紙を敷く。
.main {
  flex-grow: 1;
}
</style>
