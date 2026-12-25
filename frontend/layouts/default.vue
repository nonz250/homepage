<template>
  <div class="layout">
    <the-header />
    <main class="main">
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
  display: flex;
  flex-direction: column;
}

// 本文が短いページでも、フッターを画面の下端に置く。
.main {
  flex-grow: 1;
}
</style>
