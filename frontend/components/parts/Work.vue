<template>
  <div class="v-Work">
    <p class="vertical-inline">
      <anchor :link="link" class="mr-1">
        {{ name }}
      </anchor>
      <span v-if="attention.length" class="attention vertical-inline">
        <span class="material-icons-outlined">flag</span>
        <span>{{ attention }}</span>
      </span>
    </p>
    <anchor :link="link">
      <img
        :src="imagePath"
        :width="imageWidth"
        :height="imageHeight"
        alt=""
        class="image"
      >
    </anchor>
  </div>
</template>

<script setup lang="ts">
import Anchor from '~/components/atoms/Anchor.vue'
withDefaults(defineProps<{
  imagePath: string,
  imageWidth: number,
  imageHeight: number,
  link: string,
  name: string,
  attention?: string
}>(), {
  attention: ''
})
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

.v-Work {
  width: 100%;
  max-width: size.$item-size;
  display: grid;
  align-items: center;
}

.image {
  width: 100%;
  height: auto;
}

.attention {
  display: flex;
  align-items: flex-end;
  font-size: .8rem;
  color: color.$red;
}
</style>
