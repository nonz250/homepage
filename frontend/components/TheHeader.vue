<template>
  <header class="v-Header">
    <div class="actions" :class="{ hide: !hideScrollingActions }">
      <nav class="menu">
        <nuxt-link to="/#about" class="actions-link" :aria-current="undefined">
          About
        </nuxt-link>
        <nuxt-link to="/#service" class="actions-link" :aria-current="undefined">
          Service
        </nuxt-link>
        <nuxt-link to="/#works" class="actions-link" :aria-current="undefined">
          Works
        </nuxt-link>
        <nuxt-link to="/articles" class="actions-link" :aria-current="articlesAriaCurrent">
          Articles
        </nuxt-link>
        <nuxt-link to="/#contact" class="actions-link" :aria-current="undefined">
          Contact
        </nuxt-link>
      </nav>
    </div>

    <div class="scrolling-actions" :class="{ hide: hideScrollingActions }">
      <anchor link="https://github.com/nonz250" :shine="false">
        <font-awesome-icon :icon="faGithub" class="sns-icon github" />
      </anchor>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import Anchor from "~/components/atoms/Anchor.vue";
import {FontAwesomeIcon} from "@fortawesome/vue-fontawesome";
import { faGithub } from "@fortawesome/free-brands-svg-icons";
import {
  HEADER_SCROLL_CHECK_FPS,
  HEADER_SHRINK_THRESHOLD_PX,
  MILLISECONDS_PER_SECOND,
} from "~/constants/timing";

const ARTICLES_PATH = '/articles'

const route = useRoute()

// トップの中へのリンクは、vue-router がハッシュを見ずに今いるページと判定して
// aria-current を付ける。どれか 1 つを指すものではないので、template で消している。
const articlesAriaCurrent = computed<'page' | 'true' | undefined>(() => {
  const path = route.path.replace(/\/$/, '')
  if (path === ARTICLES_PATH) {
    return 'page'
  }
  return path.startsWith(`${ARTICLES_PATH}/`) ? 'true' : undefined
})

const currentScrollY = ref<number>(0)

const setCurrentScrollPositionY = () => {
  currentScrollY.value = window.scrollY
}

const hideScrollingActions = ref<boolean>(true)

const setHideScrollingActions = () => {
  hideScrollingActions.value = currentScrollY.value <= HEADER_SHRINK_THRESHOLD_PX
}

let scrollCheckIntervalId: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  setCurrentScrollPositionY()
  document.addEventListener('scroll', setCurrentScrollPositionY)

  scrollCheckIntervalId = setInterval(() => {
    setHideScrollingActions()
  }, MILLISECONDS_PER_SECOND / HEADER_SCROLL_CHECK_FPS)
})

onBeforeUnmount(() => {
  document.removeEventListener('scroll', setCurrentScrollPositionY)
  if (scrollCheckIntervalId !== null) {
    clearInterval(scrollCheckIntervalId)
    scrollCheckIntervalId = null
  }
})
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/fold";
@use "assets/scss/size";

// 文字の中心から、下に引く線までの距離。
$current-line-offset: 0.75em;

.v-Header {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  z-index: 10000;
}

.actions {
  position: relative;
  height: var(--header-height);
  background-color: color.$white;
  box-shadow: 0 1px 0 color.$rule;

  &::before {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    width: size.$header-fold;
    height: size.$header-fold;
    background: fold.crease(135deg);

    @media screen and (max-width: size.$breakpoint-mobile) {
      width: size.$header-fold-mobile;
      height: size.$header-fold-mobile;
    }
  }
}

.menu {
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1.75rem;

  @media screen and (max-width: size.$breakpoint-mobile) {
    justify-content: space-evenly;
    gap: 0;
    padding: 0 0.25rem 0 1.75rem;
  }
}

.actions-link {
  position: relative;
  color: color.$lnk-black;
  font-weight: bold;
  font-size: 1.1rem;
  text-decoration: none;
  min-height: 44px;
  display: inline-flex;
  align-items: center;

  @media screen and (max-width: size.$breakpoint-mobile) {
    font-size: 0.875rem;
  }

  &[aria-current] {
    color: color.$black;

    &::after {
      @include fold.slanted-line(size.$slanted-line-height);
      left: 0;
      right: 0;
      top: calc(50% + #{$current-line-offset});
    }
  }
}

.scrolling-actions {
  position: absolute;
  top: 0;
  right: 0;
  width: size.$scrolling-fold;
  height: size.$scrolling-fold;
  padding: 0.5rem 0.5rem 0 0;
  text-align: right;
  background: fold.crease(225deg);
}

.hide {
  display: none;
}

.sns-icon {
  font-size: 2rem;

  &.github {
    color: color.$black;
  }
}
</style>
