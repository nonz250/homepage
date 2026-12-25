<template>
  <footer class="v-Footer">
    &copy; Nozomi Hosaka
  </footer>
</template>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

.v-Footer {
  padding: 1.1rem 9%;
  color: color.$white;
  background-color: color.$footer;
  font-size: 0.9rem;
  text-align: right;

  @media screen and (max-width: size.$breakpoint-mobile) {
    padding: 1.1rem 1rem;
  }
}
</style>
