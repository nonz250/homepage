<template>
  <dialog
    v-if="item"
    ref="dialog"
    aria-label="拡大表示"
    class="v-ZoomDialog"
    v-on="pointerListeners"
    @click="closeUnlessLinkOrMove"
    @close="finish"
  >
    <figure ref="figure" tabindex="-1" class="figure">
      <div :key="index" class="stage" :style="stageStyle">
        <img
          v-if="item.type === 'image'"
          ref="media"
          :src="item.src"
          :alt="item.alt"
          draggable="false"
          class="media"
          :style="transformStyle"
        >
        <div
          v-else
          ref="media"
          class="media"
          :style="transformStyle"
          v-html="item.svgHtml"
        />
      </div>
      <figcaption
        v-if="item.captionHtml"
        :key="`caption-${index}`"
        class="caption"
        v-html="item.captionHtml"
      />
    </figure>
    <template v-if="zoomables.length > 1">
      <!-- 端でボタンが消えたあとに同じ所を続けて押しても、閉じないように div で受け取る。 -->
      <div class="step previous" @click.stop>
        <button
          v-if="hasPrevious"
          type="button"
          aria-label="前へ"
          class="button"
          @click="move(PREVIOUS_STEP)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" class="icon">
            <path d="M15 4L7 12L15 20" />
          </svg>
        </button>
      </div>
      <div class="step next" @click.stop>
        <button
          v-if="hasNext"
          type="button"
          aria-label="次へ"
          class="button"
          @click="move(NEXT_STEP)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" class="icon">
            <path d="M9 4L17 12L9 20" />
          </svg>
        </button>
      </div>
      <p role="status" class="position">
        {{ index + 1 }} / {{ zoomables.length }}
      </p>
    </template>
    <button
      type="button"
      aria-label="閉じる"
      class="button close"
      @click="close"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" class="icon">
        <path d="M5 5L19 19M19 5L5 19" />
      </svg>
    </button>
  </dialog>
</template>

<script setup lang="ts">
/**
 * 記事の画像と図を、画面に収まる大きさまで広げて表示する。指で広げると、
 * さらに大きくなる。記事に出てくる順に、前後の画像と図へ移動できる。
 *
 * `data-zoomable` の付いた要素が `container` の中で押されると開く。
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useZoomGesture } from '~/composables/useZoomGesture'
import {
  DOUBLE_TAP_DISTANCE_PX,
  DOUBLE_TAP_INTERVAL_MS,
} from '~/constants/zoom'
import { readZoomItem, type ZoomItem } from '~/utils/zoom/readZoomItem'
import { distanceBetween } from '~/utils/zoom/zoomGesture'

const OPEN_CLASS = 'is-zoom-open'
const SCROLLBAR_CLASS = 'has-scrollbar'
const PRESSABLE_SELECTOR = 'img, svg, button'
const OPEN_KEYS: readonly string[] = ['Enter', ' ']
const PREVIOUS_STEP = -1
const NEXT_STEP = 1
const STEP_BY_KEY: Readonly<Record<string, number>> = {
  ArrowLeft: PREVIOUS_STEP,
  ArrowRight: NEXT_STEP,
}

const props = defineProps<{
  /** 記事の本文の要素 */
  container: HTMLElement | null
}>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const figure = useTemplateRef<HTMLElement>('figure')
const media = useTemplateRef<HTMLElement>('media')
const zoomables = shallowRef<readonly HTMLElement[]>([])
const index = ref(0)
const item = shallowRef<ZoomItem | null>(null)
let opener: HTMLElement | null = null
let lastToggle: MouseEvent | null = null

const {
  transformStyle,
  wasMoved,
  forgetMove,
  reset: resetGesture,
  pointerListeners,
} = useZoomGesture(
  () => dialog.value,
  () => media.value,
  (direction) => move(direction === 'left' ? NEXT_STEP : PREVIOUS_STEP),
)

const hasPrevious = computed(() => index.value > 0)
const hasNext = computed(() => index.value < zoomables.value.length - 1)

const stageStyle = computed(() =>
  item.value
    ? {
        '--natural-width':
          item.value.type === 'image'
            ? `${item.value.naturalWidth}px`
            : undefined,
        '--ratio': item.value.aspectRatio,
      }
    : {},
)

const findZoomable = (target: EventTarget | null) => {
  if (!(target instanceof Element) || target.closest('a')) {
    return null
  }
  return target.closest(PRESSABLE_SELECTOR)
    ? target.closest<HTMLElement>('[data-zoomable]')
    : null
}

const lockPage = () => {
  const { classList, clientWidth } = document.documentElement
  classList.toggle(SCROLLBAR_CLASS, window.innerWidth > clientWidth)
  classList.add(OPEN_CLASS)
}

const unlockPage = () => {
  document.documentElement.classList.remove(OPEN_CLASS, SCROLLBAR_CLASS)
}

const show = (nextIndex: number) => {
  const zoomable = zoomables.value[nextIndex]
  if (!zoomable) {
    return
  }
  index.value = nextIndex
  item.value = readZoomItem(zoomable)
  resetGesture()
}

const move = async (step: number) => {
  show(index.value + step)
  await nextTick()
  // 端に着くと押したボタンが消え、フォーカスが dialog の外に出る。
  if (!dialog.value?.contains(document.activeElement)) {
    figure.value?.focus()
  }
}

const open = async (zoomable: HTMLElement) => {
  opener = zoomable.querySelector('button') ?? zoomable
  zoomables.value = [
    ...(props.container?.querySelectorAll<HTMLElement>('[data-zoomable]') ?? []),
  ]
  show(zoomables.value.indexOf(zoomable))
  lockPage()
  await nextTick()
  dialog.value?.showModal()
  figure.value?.focus()
}

const isTextSelectedIn = (element: Element) => {
  const selection = window.getSelection()
  return selection?.isCollapsed === false && element.contains(selection.anchorNode)
}

const isNearLastToggle = ({ timeStamp, clientX, clientY }: MouseEvent) =>
  lastToggle !== null &&
  timeStamp - lastToggle.timeStamp < DOUBLE_TAP_INTERVAL_MS &&
  distanceBetween(
    { x: lastToggle.clientX, y: lastToggle.clientY },
    { x: clientX, y: clientY },
  ) <= DOUBLE_TAP_DISTANCE_PX

// 1 回目のクリックで拡大表示が開くか閉じるので、2 回目は後ろのリンクのような別の
// 要素に届く。クリックの回数を表す detail では見分けられない。WebKit と Firefox では、
// 続けてタップしても 1 のまま増えない。
const ignoreRepeated = (event: MouseEvent) => {
  if (isNearLastToggle(event)) {
    // 3 回続けて押すと、1 回目から時間がたった 3 回目が後ろに届く。
    lastToggle = event
    event.preventDefault()
    event.stopPropagation()
  }
}

// キーボードで押したときも click が発生する。2 回目のクリックや、ドラッグの終わりの
// クリックとみなさない。
const forgetPointer = () => {
  lastToggle = null
  forgetMove()
}

const openByClick = (event: MouseEvent) => {
  const zoomable = findZoomable(event.target)
  // ボタンにはキーボードの操作だけが届くので、残っている選択範囲は関係が無い。
  const isButton = event.target instanceof HTMLButtonElement
  // 図の中の文字をなぞって選んだときも、離した所で click が発生する。
  if (zoomable && (isButton || !isTextSelectedIn(zoomable))) {
    lastToggle = event
    open(zoomable)
  }
}

const openByKey = (event: KeyboardEvent) => {
  const zoomable = findZoomable(event.target)
  if (!zoomable || !OPEN_KEYS.includes(event.key)) {
    return
  }
  // 「閉じる」の上で Enter を押し続けると、閉じた直後にもう一度開く。
  if (event.repeat) {
    event.preventDefault()
    return
  }
  // 図のボタンは、ブラウザがキーの操作をクリックに変える。
  if (event.target instanceof HTMLImageElement) {
    // スペースキーでページがスクロールするのを防ぐ。
    event.preventDefault()
    open(zoomable)
  }
}

const moveByKey = (event: KeyboardEvent) => {
  // Alt や Command と矢印キーの組み合わせは、ブラウザの「戻る」と「進む」に使われる。
  const hasModifier =
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  const step = STEP_BY_KEY[event.key]
  if (item.value && step !== undefined && !hasModifier) {
    move(step)
  }
}

const close = () => {
  dialog.value?.close()
}

const isLeavingLink = (target: EventTarget | null) => {
  const href =
    target instanceof Element
      ? target.closest('a')?.getAttribute('href')
      : undefined
  // 脚注のように同じページの中へ移るリンクは、閉じないと移った先が隠れる。
  return href !== undefined && href !== null && !href.startsWith('#')
}

const closeUnlessLinkOrMove = (event: MouseEvent) => {
  if (!isLeavingLink(event.target) && !wasMoved()) {
    lastToggle = event
    close()
  }
}

const finish = () => {
  item.value = null
  unlockPage()
  // Safari は、押した要素にフォーカスを移さないことがある。dialog を閉じたときに
  // ブラウザが戻すフォーカスだけでは、押した画像か図に戻らない。
  //
  // 開いている間はページが動かないので、scrollTo で位置を戻さない。戻すと、サイトの
  // `scroll-behavior: smooth` で画面が動いて見える。
  opener?.focus({ preventScroll: true })
  opener = null
}

watch(
  () => props.container,
  (container, _, onCleanup) => {
    container?.addEventListener('click', openByClick)
    container?.addEventListener('keydown', openByKey)
    onCleanup(() => {
      container?.removeEventListener('click', openByClick)
      container?.removeEventListener('keydown', openByKey)
    })
  },
  { immediate: true },
)

onMounted(() => {
  document.addEventListener('click', ignoreRepeated, true)
  document.addEventListener('keydown', forgetPointer, true)
  // dialog で受け取らない。WebKit では Tab キーでフォーカスが body に移ることがあり、
  // dialog にキーの操作が届かなくなる。
  document.addEventListener('keydown', moveByKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', ignoreRepeated, true)
  document.removeEventListener('keydown', forgetPointer, true)
  document.removeEventListener('keydown', moveByKey)
  unlockPage()
})
</script>

<style lang="scss">
.is-zoom-open {
  // スクロールバーが消えた分だけ、本文が横にずれるのを防ぐ。スクロールしないページに
  // 付けると、逆にスクロールバーの幅だけずれる。
  &.has-scrollbar {
    scrollbar-gutter: stable;
  }

  // html には付けない。付けると body がスクロールの基準になり、右側の目次の
  // `position: sticky` がずれる。
  body {
    overflow: hidden;
  }
}
</style>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";
@use "assets/scss/typography";

$background-opacity: 0.92;
$button-size: 44px;
$button-border-width: 2px;
$button-gap: 8px;
$button-space: $button-size + $button-gap * 2;
$icon-size: 24px;
$position-font-size: 0.875rem;
$icon-line-width: 2.5;
$focus-ring-width: 3px;
$focus-ring-outer-width: $focus-ring-width + 2px;
$caption-gap: 12px;
$caption-max-height: 30%;
$code-background-opacity: 0.2;
$motion-duration: 0.2s;
$motion-start-scale: 0.95;

.v-ZoomDialog {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  padding: $button-gap $button-space;
  border: 0;
  overflow: hidden;
  background-color: rgba(color.$black, $background-opacity);
  color: color.$white;
  cursor: zoom-out;
  touch-action: none;

  @media screen and (max-width: size.$breakpoint-mobile) {
    padding: $button-space $button-gap;
  }
}

.figure {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  margin: 0;
  outline: none;
}

// キャプションの長さで変わる残りの高さに画像を収めるため、画像の大きさは
// コンテナの大きさから決める。
.stage {
  display: grid;
  place-items: center;
  width: min(var(--natural-width, 100%), 100%);
  min-height: 0;
  aspect-ratio: var(--ratio);
  container-type: size;
}

.media {
  display: block;
  width: min(100cqw, 100cqh * var(--ratio));
  aspect-ratio: var(--ratio);
  // 透過の画像と黒い文字の図が、暗い背景で読めなくなるのを防ぐ。
  background-color: color.$white;
  color: color.$black;

  :deep(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.caption {
  flex: none;
  max-width: size.$paper-text-width;
  max-height: $caption-max-height;
  margin-top: $caption-gap;
  overflow-y: auto;
  overscroll-behavior: contain;
  // 長いキャプションを、指でスクロールできるようにする。
  touch-action: pan-y;
  font-size: typography.$article-figcaption-font-size;
  line-height: typography.$article-figcaption-line-height;
  text-align: center;
  overflow-wrap: anywhere;

  :deep(a) {
    color: inherit;
  }

  :deep([data-footnote-ref]) {
    padding: 0 typography.$article-footnote-ref-padding;
    font-size: typography.$article-footnote-ref-font-size;
    text-decoration: none;

    &::before {
      content: "[";
    }

    &::after {
      content: "]";
    }
  }

  :deep(code) {
    padding: typography.$article-inline-code-padding;
    background-color: rgba(color.$white, $code-background-opacity);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
}

.button {
  display: grid;
  place-items: center;
  width: $button-size;
  height: $button-size;
  padding: 0;
  border: $button-border-width solid color.$black;
  background-color: color.$white;
  color: color.$black;
  cursor: pointer;

  &:hover {
    background-color: color.$surface;
  }

  // 白いボタン、暗い背景、広げた画像のどれと重なっても見えるように、2 色で描く。
  &:focus-visible {
    outline: $focus-ring-width solid color.$lab-blue;
    box-shadow: 0 0 0 $focus-ring-outer-width color.$white;
  }
}

.close {
  position: absolute;
  top: $button-gap;
  right: $button-gap;
}

.step {
  position: absolute;
  top: 0;
  bottom: 0;
  width: $button-size;
  height: $button-size;
  margin-block: auto;
  cursor: default;

  @media screen and (max-width: size.$breakpoint-mobile) {
    top: auto;
    bottom: $button-gap;
  }
}

.previous {
  left: $button-gap;
}

.next {
  right: $button-gap;
}

.position {
  position: absolute;
  top: $button-gap;
  left: $button-gap;
  margin: 0;
  padding: 0 $button-gap;
  // 広げた画像と重なっても読めるようにする。
  background-color: rgba(color.$black, $background-opacity);
  font-size: $position-font-size;
  line-height: $button-size;
  white-space: nowrap;
}

.icon {
  width: $icon-size;
  height: $icon-size;
  fill: none;
  stroke: currentColor;
  stroke-width: $icon-line-width;
}

@media (prefers-reduced-motion: no-preference) {
  .v-ZoomDialog {
    animation: fade-in $motion-duration;
  }

  .stage {
    animation: expand $motion-duration;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

@keyframes expand {
  from {
    transform: scale($motion-start-scale);
  }
}
</style>
