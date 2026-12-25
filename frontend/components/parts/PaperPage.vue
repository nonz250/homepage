<template>
  <div class="v-PaperPage">
    <div v-if="$slots.head" class="slant-bg slant-bg--first head">
      <div class="column">
        <slot name="head" />
      </div>
    </div>
    <div class="paper-area" :class="{ overlap: $slots.head }">
      <div class="column paper">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/fold";
@use "assets/scss/size";

.v-PaperPage {
  --paper-fold: #{size.$paper-fold};
  --paper-gutter: 6%;
  --paper-padding: 3.5rem;
  --paper-overlap: 44px;
  // グレーの面と紙の負のマージンが相殺されないように、flex で並べる。
  display: flex;
  flex-direction: column;

  @media screen and (max-width: size.$breakpoint-mobile) {
    --paper-fold: #{size.$paper-fold-mobile};
    --paper-gutter: 0px;
    --paper-padding: 1rem;
  }
}

// 題名と本文の左端をそろえるため、グレーの面と紙で同じ幅と余白を使う。
.column {
  max-width: calc(#{size.$paper-text-width} + var(--paper-padding) * 2);
  margin: 0 auto;
  padding-right: var(--paper-padding);
  padding-left: var(--paper-padding);
}

.head {
  padding: 2.5rem var(--paper-gutter)
    calc(var(--slant-height) + var(--paper-overlap) + 2rem);
}

.paper-area {
  padding: 3rem var(--paper-gutter);

  // 紙の上端を、グレーの面に重ねる。
  &.overlap {
    padding-top: 0;
    margin-top: calc(var(--paper-overlap) * -1);
  }

  @media screen and (max-width: size.$breakpoint-mobile) {
    padding-bottom: 2rem;
  }
}

.paper {
  // 折り目より下から本文を始め、文章が折り目に重ならないようにする。
  padding-top: calc(var(--paper-fold) + 0.5rem);
  padding-bottom: 3rem;
  @include fold.folded-corner(var(--paper-fold), color.$white);

  &::before {
    filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.2));
  }
}
</style>
