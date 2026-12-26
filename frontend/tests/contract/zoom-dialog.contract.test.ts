// @vitest-environment happy-dom
import mermaid from 'mermaid'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import ZoomDialog from '../../components/parts/ZoomDialog.vue'
import {
  DOUBLE_TAP_DISTANCE_PX,
  DOUBLE_TAP_INTERVAL_MS,
  SNAP_ZOOM_SCALE,
  SWIPE_DISTANCE_PX,
  TAP_TOLERANCE_PX,
} from '../../constants/zoom'
import { loadImages } from '../support/articleImages'
import { parseArticleMarkdown } from '../support/parseArticleMarkdown'
import { renderArticleBody } from '../support/renderArticleBody'

const IMAGE_SIZE = { width: 800, height: 600 }
const IMAGE_ALT = '画面の例'
const IMAGE_SRC = '/images/sample/a.png'
const IMAGE = `![${IMAGE_ALT}](${IMAGE_SRC})`
const CAPTIONED_IMAGE = `${IMAGE}\n***太字**と[リンク](https://example.com/)*`
const FOOTNOTED_IMAGE = `${IMAGE}\n*説明[^1]*\n\n[^1]: 補足`
const LINKED_IMAGE = `[${IMAGE}](https://example.com/)`
const FLOWCHART = 'graph TD\nA --> B'
const BROKEN_DIAGRAM = 'graph TD\nA[start --> B'
const DIAGRAM_SIZE = { width: 300, height: 100 }
const DIAGRAM_LINK_URL = 'https://example.com/diagram'
const DIAGRAM_BUTTON_LABEL = '図を拡大する'
const diagram = (code: string) => ['```mermaid', code, '```'].join('\n')
const imageNamed = (alt: string) => `![${alt}](${IMAGE_SRC})`
const THREE_IMAGES = ['1枚目', '2枚目', '3枚目'].map(imageNamed).join('\n\n')
// キーボードで押したときの detail。Firefox は、リンクを押したときだけ 1 にする。
const KEYBOARD_CLICK_DETAIL = 0
const MOUSE_CLICK_DETAIL = 1
// 前のクリックとの間隔。
const PAUSE_MS = 1000
const DOUBLE_TAP_MS = DOUBLE_TAP_INTERVAL_MS - 1
const CLOSE_LABEL = '閉じる'
const PREVIOUS_LABEL = '前へ'
const NEXT_LABEL = '次へ'
const SCROLLED_CAPTION_TOP = 100
const VIEWPORT = new DOMRect(0, 0, 400, 800)
const CENTER = { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 }
// 画面の中央から、置いた指までの距離。
const FINGER_DISTANCE = 50
const DRAG_X = 30
const DRAG_Y = -40

describe('zoom dialog contract', () => {
  let app: App | undefined
  let host: HTMLElement

  async function openArticle(markdown: string): Promise<void> {
    const { body } = await parseArticleMarkdown(markdown)
    const container = ref<HTMLElement | null>(null)
    app = createApp(
      defineComponent({
        render: () => [
          h('div', { ref: container }, [renderArticleBody(body)]),
          h(ZoomDialog, { container: container.value }),
        ],
      }),
    )
    app.mount(host)
    await nextTick()
    await loadImages(host, IMAGE_SIZE)
  }

  const drawDiagram = (id: string) => ({
    svg: [
      `<svg id="${id}" viewBox="0 0 ${DIAGRAM_SIZE.width} ${DIAGRAM_SIZE.height}" style="max-width: ${DIAGRAM_SIZE.width}px;">`,
      `<marker id="${id}_arrow"></marker>`,
      `<path marker-end="url(#${id}_arrow)"></path>`,
      `<a href="${DIAGRAM_LINK_URL}"><text>リンク</text></a>`,
      '</svg>',
    ].join(''),
    diagramType: 'stub',
    width: 0,
    height: 0,
    warnings: [],
  })

  async function openArticleWithDiagram(code: string): Promise<void> {
    await openArticle(diagram(code))
    await vi.dynamicImportSettled()
    await nextTick()
  }

  const diagramButton = () =>
    host.querySelector(`button[aria-label="${DIAGRAM_BUTTON_LABEL}"]`)
  const diagramInArticle = () =>
    host.querySelector<SVGSVGElement>('.mermaid-wrapper svg')!

  const dialog = () => host.querySelector<HTMLDialogElement>('dialog[open]')
  const inDialog = (selector: string) =>
    dialog()?.querySelector<HTMLElement>(selector) ?? null
  const buttonNamed = (label: string) =>
    inDialog(`button[aria-label="${label}"]`)
  const stageSize = () => {
    const { style } = inDialog('.stage')!
    return {
      maxWidth: style.getPropertyValue('--natural-width'),
      ratio: Number(style.getPropertyValue('--ratio')),
    }
  }
  const imageInArticle = () =>
    host.querySelector<HTMLImageElement>('img[role="button"]')!
  const isPageLocked = () => document.documentElement.classList.length > 0

  async function press(
    target: Element | null,
    detail = MOUSE_CLICK_DETAIL,
    elapsedMs = PAUSE_MS,
    clientX = 0,
  ): Promise<MouseEvent> {
    vi.advanceTimersByTime(elapsedMs)
    const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      detail,
      clientX,
    })
    target!.dispatchEvent(event)
    await nextTick()
    return event
  }

  async function pressKey(
    target: Element,
    key: string,
    init: KeyboardEventInit = {},
  ): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    })
    target.dispatchEvent(event)
    await nextTick()
    return event
  }

  function touch(
    type: string,
    pointerId: number,
    x: number,
    y = CENTER.y,
    pointerType = 'touch',
  ) {
    inDialog('.media')!.dispatchEvent(
      new PointerEvent(type, {
        pointerId,
        isPrimary: pointerId === 1,
        pointerType,
        clientX: x,
        clientY: y,
        bubbles: true,
      }),
    )
  }

  // happy-dom は要素の大きさを測らない。
  function layOutDialog(): void {
    vi.spyOn(dialog()!, 'getBoundingClientRect').mockReturnValue(VIEWPORT)
    const media = inDialog('.media')!
    vi.spyOn(media, 'getBoundingClientRect').mockImplementation(() => {
      const { scale, x, y } = shownTransform()
      const width = VIEWPORT.width * scale
      const height = VIEWPORT.height * scale
      return new DOMRect(
        CENTER.x + x - width / 2,
        CENTER.y + y - height / 2,
        width,
        height,
      )
    })
  }

  function shownTransform() {
    const [x = 0, y = 0, scale = 0] = (
      inDialog('.media')!.style.transform.match(/-?[\d.]+/g) ?? []
    ).map(Number)
    return { scale, x, y }
  }

  /** 2 本の指を画面の中央に置き、間隔を 2 倍に広げて離す。 */
  async function spreadFingers(): Promise<void> {
    touch('pointerdown', 1, CENTER.x - FINGER_DISTANCE)
    touch('pointerdown', 2, CENTER.x + FINGER_DISTANCE)
    touch('pointermove', 1, CENTER.x - FINGER_DISTANCE * 2)
    touch('pointermove', 2, CENTER.x + FINGER_DISTANCE * 2)
    await nextTick()
    touch('pointerup', 2, CENTER.x + FINGER_DISTANCE * 2)
    touch('pointerup', 1, CENTER.x - FINGER_DISTANCE * 2)
    await nextTick()
  }

  async function drag(
    distanceX: number,
    distanceY = 0,
    pointerType = 'touch',
  ): Promise<void> {
    const end = [CENTER.x + distanceX, CENTER.y + distanceY] as const
    touch('pointerdown', 1, CENTER.x, CENTER.y, pointerType)
    touch('pointermove', 1, ...end, pointerType)
    touch('pointerup', 1, ...end, pointerType)
    await nextTick()
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] })
    host = document.createElement('div')
    document.body.append(host)
    vi.spyOn(console, 'warn')
    vi.spyOn(console, 'error')
    vi.spyOn(mermaid, 'render').mockImplementation(async (id, code) => {
      if (code === BROKEN_DIAGRAM) {
        throw new Error('Parse error')
      }
      return drawDiagram(id)
    })
  })

  afterEach(() => {
    const warnings = vi.mocked(console.warn).mock.calls
    const errors = vi.mocked(console.error).mock.calls
    app?.unmount()
    app = undefined
    host.remove()
    vi.restoreAllMocks()
    vi.useRealTimers()
    expect(warnings).toEqual([])
    expect(errors).toEqual([])
  })

  describe('opening', () => {
    it('shows the pressed image with its alternative text', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())

      const shown = inDialog('img') as HTMLImageElement
      expect(shown.src).toBe(imageInArticle().src)
      expect(shown.alt).toBe(IMAGE_ALT)
      expect(isPageLocked()).toBe(true)
    })

    it('limits an image to its own size', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())

      expect(stageSize()).toEqual({
        maxWidth: `${IMAGE_SIZE.width}px`,
        ratio: IMAGE_SIZE.width / IMAGE_SIZE.height,
      })
    })

    it.each([
      ['Enter', 'Enter'],
      ['Space', ' '],
    ])('opens with the %s key without scrolling the page', async (_, key) => {
      await openArticle(IMAGE)
      const event = await pressKey(imageInArticle(), key)

      expect(dialog()).not.toBeNull()
      expect(event.defaultPrevented).toBe(true)
    })

    it.each([
      ['another key', 'a', {}],
      ['a key held down since before', 'Enter', { repeat: true }],
    ])('stays closed with %s', async (_, key, init) => {
      await openArticle(IMAGE)
      await pressKey(imageInArticle(), key, init)

      expect(dialog()).toBeNull()
    })

    it('moves the focus into the dialog', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())

      expect(dialog()?.contains(document.activeElement)).toBe(true)
    })

    it('shows the caption with its decorations and links', async () => {
      await openArticle(CAPTIONED_IMAGE)
      await press(imageInArticle())

      expect(inDialog('figcaption')?.textContent).toBe('太字とリンク')
      expect(inDialog('figcaption strong')?.textContent).toBe('太字')
      expect(inDialog('figcaption a')?.getAttribute('href')).toBe(
        'https://example.com/',
      )
    })

    it('shows no caption for an image without one', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())

      expect(inDialog('figcaption')).toBeNull()
    })

    it.each([
      ['a linked image', LINKED_IMAGE, 'a img'],
      ['a link card', '@[card](https://example.com/)', 'a'],
      ['text', '本文', 'p'],
    ])('stays closed when %s is pressed', async (_, markdown, selector) => {
      await openArticle(markdown)
      await press(host.querySelector(selector))

      expect(dialog()).toBeNull()
    })
  })

  describe('closing', () => {
    it.each([
      ['the image', () => inDialog('img')],
      ['the background', () => dialog()],
      ['the close button', () => buttonNamed(CLOSE_LABEL)],
    ])('returns to the pressed image when %s is pressed', async (_, target) => {
      await openArticle(IMAGE)
      await press(imageInArticle())
      await press(target())

      expect(host.querySelector('dialog')).toBeNull()
      expect(document.activeElement).toBe(imageInArticle())
      expect(isPageLocked()).toBe(false)
    })

    it('stays open on the second click of a double click', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())
      await press(dialog(), MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)

      expect(dialog()).not.toBeNull()
    })

    it('stays closed on the second click of a double click', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())
      await press(inDialog('img'))
      await press(imageInArticle(), MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)

      expect(dialog()).toBeNull()
    })

    it.each([
      ['after a pause', DOUBLE_TAP_INTERVAL_MS, 0],
      ['at a distant place', 0, DOUBLE_TAP_DISTANCE_PX + 1],
    ])('opens again when pressed %s', async (_, elapsedMs, x) => {
      await openArticle(IMAGE)
      await press(imageInArticle())
      await press(inDialog('img'))
      await press(imageInArticle(), MOUSE_CLICK_DETAIL, elapsedMs, x)

      expect(dialog()).not.toBeNull()
    })

    it.each([
      ['the background', () => dialog()],
      ['the close button', () => buttonNamed(CLOSE_LABEL)],
    ])('does not press a link behind when %s is double-clicked', async (_, target) => {
      const pressLink = vi.fn()
      const link = document.createElement('a')
      link.href = 'https://example.com/'
      link.addEventListener('click', pressLink)
      await openArticle(IMAGE)
      host.append(link)
      await press(imageInArticle())
      await press(target())
      const event = await press(link, MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)

      expect(event.defaultPrevented).toBe(true)
      expect(pressLink).not.toHaveBeenCalled()
    })

    it('stays closed on the third click of a triple click', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())
      await press(inDialog('img'))
      await press(imageInArticle(), MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)
      await press(imageInArticle(), MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)

      expect(dialog()).toBeNull()
    })

    it.each([
      ['0', KEYBOARD_CLICK_DETAIL],
      ['1', MOUSE_CLICK_DETAIL],
    ])('follows a link pressed with a key right after closing when its detail is %s', async (_, detail) => {
      await openArticle(`${IMAGE}\n\n[リンク](https://example.com/)`)
      const link = host.querySelector('a')!
      await press(imageInArticle())
      await press(dialog())
      await pressKey(link, 'Enter')
      const event = await press(link, detail, 0)

      expect(event.defaultPrevented).toBe(false)
    })

    it('does not follow a link on the second tap of a double tap', async () => {
      await openArticle(FOOTNOTED_IMAGE)
      await press(imageInArticle())
      const event = await press(
        inDialog('figcaption a'),
        MOUSE_CLICK_DETAIL,
        DOUBLE_TAP_MS,
      )

      expect(dialog()).not.toBeNull()
      expect(event.defaultPrevented).toBe(true)
    })

    it('stays open when a link in the caption is pressed', async () => {
      await openArticle(CAPTIONED_IMAGE)
      await press(imageInArticle())
      const event = await press(inDialog('figcaption a'))

      expect(dialog()).not.toBeNull()
      expect(event.defaultPrevented).toBe(false)
    })

    it('closes when a link to a footnote in the caption is pressed', async () => {
      await openArticle(FOOTNOTED_IMAGE)
      await press(imageInArticle())
      const event = await press(inDialog('figcaption a'))

      expect(dialog()).toBeNull()
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves nothing behind when the page changes while open', async () => {
      await openArticle(IMAGE)
      await press(imageInArticle())
      app?.unmount()
      app = undefined

      expect(host.querySelector('dialog')).toBeNull()
      expect(isPageLocked()).toBe(false)
    })
  })

  describe('moving between images and diagrams', () => {
    const shownName = () =>
      inDialog('.media svg') ? '図' : (inDialog('img')?.getAttribute('alt') ?? null)
    const position = () => inDialog('[role="status"]')?.textContent?.trim()
    const openImageNamed = (alt: string) =>
      press(host.querySelector(`img[alt="${alt}"][role="button"]`))

    it.each([
      ['1枚目', { previous: false, next: true, position: '1 / 3' }],
      ['2枚目', { previous: true, next: true, position: '2 / 3' }],
      ['3枚目', { previous: true, next: false, position: '3 / 3' }],
    ])('shows the buttons and the position for %s', async (alt, expected) => {
      await openArticle(THREE_IMAGES)
      await openImageNamed(alt)

      expect({
        previous: buttonNamed(PREVIOUS_LABEL) !== null,
        next: buttonNamed(NEXT_LABEL) !== null,
        position: position(),
      }).toEqual(expected)
    })

    it('shows neither buttons nor the position for a single image', async () => {
      await openArticle(`${IMAGE}\n\n${LINKED_IMAGE}`)
      await press(imageInArticle())

      expect(buttonNamed(PREVIOUS_LABEL)).toBeNull()
      expect(buttonNamed(NEXT_LABEL)).toBeNull()
      expect(position()).toBeUndefined()
    })

    it('moves with the buttons without closing', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      await press(buttonNamed(NEXT_LABEL))
      expect(shownName()).toBe('2枚目')

      await press(buttonNamed(PREVIOUS_LABEL))
      expect(shownName()).toBe('1枚目')
    })

    it.each([NEXT_LABEL, PREVIOUS_LABEL])(
      'stays on the opened image when a double tap to open it lands on %s',
      async (label) => {
        await openArticle(THREE_IMAGES)
        await openImageNamed('2枚目')
        await press(buttonNamed(label), MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)

        expect(shownName()).toBe('2枚目')
      },
    )

    it('moves with a button pressed a while after opening', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      await press(
        buttonNamed(NEXT_LABEL),
        MOUSE_CLICK_DETAIL,
        DOUBLE_TAP_INTERVAL_MS,
      )

      expect(shownName()).toBe('2枚目')
    })

    it('moves as many times as the button is pressed in a row', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      await press(buttonNamed(NEXT_LABEL))
      await press(buttonNamed(NEXT_LABEL), MOUSE_CLICK_DETAIL, 0)

      expect(shownName()).toBe('3枚目')
    })

    it('moves with a button pressed with a key right after opening', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      await pressKey(buttonNamed(NEXT_LABEL)!, 'Enter')
      await press(buttonNamed(NEXT_LABEL), KEYBOARD_CLICK_DETAIL, 0)

      expect(shownName()).toBe('2枚目')
    })

    it.each([
      ['the next image', '2枚目', 'ArrowRight', '3枚目'],
      ['the previous image', '2枚目', 'ArrowLeft', '1枚目'],
      ['nowhere from the last image', '3枚目', 'ArrowRight', '3枚目'],
      ['nowhere from the first image', '1枚目', 'ArrowLeft', '1枚目'],
    ])('moves to %s with an arrow key', async (_, from, key, to) => {
      await openArticle(THREE_IMAGES)
      await openImageNamed(from)
      await pressKey(document.body, key)

      expect(shownName()).toBe(to)
    })

    it.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])(
      'leaves an arrow key pressed with %s to the browser',
      async (modifier) => {
        await openArticle(THREE_IMAGES)
        await openImageNamed('2枚目')
        await pressKey(document.body, 'ArrowLeft', { [modifier]: true })

        expect(shownName()).toBe('2枚目')
      },
    )

    it('does not open with an arrow key', async () => {
      await openArticle(THREE_IMAGES)
      await pressKey(imageInArticle(), 'ArrowRight')

      expect(dialog()).toBeNull()
    })

    it('follows the order of the article and skips linked images', async () => {
      await openArticle(
        [
          imageNamed('最初'),
          `[${imageNamed('リンク付き')}](https://example.com/)`,
          diagram(FLOWCHART),
          `:::details 補足\n${imageNamed('補足の中')}\n:::`,
        ].join('\n\n'),
      )
      await vi.dynamicImportSettled()
      await nextTick()
      await openImageNamed('最初')

      const names = [shownName()]
      while (buttonNamed(NEXT_LABEL)) {
        await press(buttonNamed(NEXT_LABEL))
        names.push(shownName())
      }
      expect(names).toEqual(['最初', '図', '補足の中'])
    })

    it.each([
      ['last', NEXT_LABEL, '3枚目'],
      ['first', PREVIOUS_LABEL, '1枚目'],
    ])('stays open when the button is pressed once more at the %s image', async (_, label, end) => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('2枚目')
      const place = buttonNamed(label)!.parentElement
      await press(buttonNamed(label))
      await press(place)

      expect(shownName()).toBe(end)
    })

    it('shows the next caption from its beginning', async () => {
      await openArticle(`${CAPTIONED_IMAGE}\n\n${CAPTIONED_IMAGE}`)
      await press(imageInArticle())
      inDialog('figcaption')!.scrollTop = SCROLLED_CAPTION_TOP
      await press(buttonNamed(NEXT_LABEL))

      expect(inDialog('figcaption')!.scrollTop).toBe(0)
    })

    it('returns to the image pressed first when closed after moving', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      await press(buttonNamed(NEXT_LABEL))
      await press(buttonNamed(CLOSE_LABEL))

      expect(document.activeElement?.getAttribute('alt')).toBe('1枚目')
    })

    it('keeps the focus on the button until it disappears at the end', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      buttonNamed(NEXT_LABEL)!.focus()
      await press(buttonNamed(NEXT_LABEL))
      expect(document.activeElement).toBe(buttonNamed(NEXT_LABEL))

      await press(buttonNamed(NEXT_LABEL))
      await nextTick()
      expect(buttonNamed(NEXT_LABEL)).toBeNull()
      expect(document.activeElement).toBe(inDialog('figure'))
    })

    describe('with a swipe', () => {
      const SWIPE = SWIPE_DISTANCE_PX + 1

      async function openMiddleImage(): Promise<void> {
        await openArticle(THREE_IMAGES)
        await openImageNamed('2枚目')
        layOutDialog()
      }

      it.each([
        ['the next image to the left', -SWIPE, '3枚目'],
        ['the previous image to the right', SWIPE, '1枚目'],
      ])('moves to %s', async (_, distance, to) => {
        await openMiddleImage()
        await drag(distance)

        expect(shownName()).toBe(to)
      })

      it.each([
        ['last', '3枚目', -SWIPE],
        ['first', '1枚目', SWIPE],
      ])('does not go past the %s image', async (_, alt, distance) => {
        await openArticle(THREE_IMAGES)
        await openImageNamed(alt)
        layOutDialog()
        await drag(distance)

        expect(shownName()).toBe(alt)
      })

      it('moves the enlarged image instead of changing it', async () => {
        await openMiddleImage()
        await spreadFingers()
        await drag(-SWIPE)

        expect(shownName()).toBe('2枚目')
        expect(shownTransform().x).toBe(-SWIPE)
      })

      it('stays on the image while lifting two fingers one by one', async () => {
        await openMiddleImage()
        touch('pointerdown', 1, CENTER.x)
        touch('pointerdown', 2, CENTER.x + FINGER_DISTANCE)
        touch('pointerup', 2, CENTER.x + FINGER_DISTANCE)
        touch('pointermove', 1, CENTER.x - SWIPE)
        touch('pointerup', 1, CENTER.x - SWIPE)
        await nextTick()

        expect(shownName()).toBe('2枚目')
      })

      it('ignores a gesture taken over by the browser', async () => {
        await openMiddleImage()
        touch('pointerdown', 1, CENTER.x)
        touch('pointermove', 1, CENTER.x - SWIPE)
        touch('pointercancel', 1, CENTER.x - SWIPE)
        await nextTick()

        expect(shownName()).toBe('2枚目')
      })

      it('leaves a drag with a mouse for selecting text', async () => {
        await openMiddleImage()
        await drag(-SWIPE, 0, 'mouse')

        expect(shownName()).toBe('2枚目')
      })

      it('lets the keyboard follow a footnote after a swipe', async () => {
        await openArticle(`${imageNamed('1枚目')}\n\n${FOOTNOTED_IMAGE}`)
        await openImageNamed('1枚目')
        layOutDialog()
        await drag(-SWIPE)
        await pressKey(inDialog('figcaption a')!, 'Enter')
        await press(inDialog('figcaption a'))

        expect(dialog()).toBeNull()
      })

      it('closes with one tap on the background after a swipe', async () => {
        await openMiddleImage()
        await drag(-SWIPE)
        await drag(0)
        await press(dialog())

        expect(dialog()).toBeNull()
      })

      it('works after the image is pinched back to nearly its size', async () => {
        await openMiddleImage()
        touch('pointerdown', 1, CENTER.x)
        touch('pointerdown', 2, CENTER.x + FINGER_DISTANCE)
        touch('pointermove', 2, CENTER.x + FINGER_DISTANCE * SNAP_ZOOM_SCALE)
        await nextTick()
        expect(shownTransform().scale).toBeCloseTo(SNAP_ZOOM_SCALE)

        touch('pointerup', 2, CENTER.x + FINGER_DISTANCE * SNAP_ZOOM_SCALE)
        touch('pointerup', 1, CENTER.x)
        await nextTick()
        expect(shownTransform().scale).toBe(1)

        await drag(-SWIPE)
        expect(shownName()).toBe('3枚目')
      })

      it('stays open on the click after a swipe', async () => {
        await openMiddleImage()
        await drag(-SWIPE)
        await press(inDialog('.media'))

        expect(shownName()).toBe('3枚目')
      })
    })

    it('shows the next image at its original size', async () => {
      await openArticle(THREE_IMAGES)
      await openImageNamed('1枚目')
      layOutDialog()
      await spreadFingers()
      await press(buttonNamed(NEXT_LABEL))

      expect(shownTransform()).toEqual({ scale: 1, x: 0, y: 0 })
    })
  })

  describe('zooming with fingers', () => {
    async function openImage(): Promise<void> {
      await openArticle(IMAGE)
      await press(imageInArticle())
      layOutDialog()
    }

    it('enlarges the image as the fingers spread', async () => {
      await openImage()
      await spreadFingers()

      expect(shownTransform()).toEqual({ scale: 2, x: 0, y: 0 })
    })

    it('moves the enlarged image with one finger', async () => {
      await openImage()
      await spreadFingers()
      await drag(DRAG_X, DRAG_Y)

      expect(shownTransform()).toEqual({ scale: 2, x: DRAG_X, y: DRAG_Y })
    })

    it('does not jump when one of two fingers is lifted', async () => {
      await openImage()
      touch('pointerdown', 1, CENTER.x - FINGER_DISTANCE)
      touch('pointerdown', 2, CENTER.x + FINGER_DISTANCE)
      touch('pointermove', 1, CENTER.x - FINGER_DISTANCE * 3)
      await nextTick()
      const enlarged = shownTransform()
      touch('pointerup', 2, CENTER.x + FINGER_DISTANCE)
      touch('pointermove', 1, CENTER.x - FINGER_DISTANCE * 3 + 1)
      await nextTick()

      expect(enlarged.scale).toBe(2)
      expect(shownTransform()).toEqual({ ...enlarged, x: enlarged.x + 1 })
    })

    it.each([
      ['spreading fingers', spreadFingers],
      ['dragging', () => drag(TAP_TOLERANCE_PX + 1)],
    ])('stays open on the click after %s', async (_, operate) => {
      await openImage()
      await operate()
      await press(inDialog('.media'))

      expect(dialog()).not.toBeNull()
    })

    it.each([
      ['dragging', () => drag(TAP_TOLERANCE_PX + 1)],
      ['spreading fingers', spreadFingers],
    ])('closes when a link to a footnote is pressed with a key after %s', async (_, operate) => {
      await openArticle(FOOTNOTED_IMAGE)
      await press(imageInArticle())
      layOutDialog()
      await operate()
      await pressKey(inDialog('figcaption a')!, 'Enter')
      await press(inDialog('figcaption a'))

      expect(dialog()).toBeNull()
    })

    // ブラウザの標準のドラッグが始まると、WebKit では pointerup が届かない。
    it('turns off the built-in dragging of the image', async () => {
      await openImage()

      expect(inDialog('img')?.getAttribute('draggable')).toBe('false')
    })

    it('closes with a tap right after dragging', async () => {
      await openImage()
      await drag(TAP_TOLERANCE_PX + 1)
      await press(inDialog('.media'))
      await drag(0)
      await press(inDialog('.media'), MOUSE_CLICK_DETAIL, DOUBLE_TAP_MS)

      expect(dialog()).toBeNull()
    })

    it('closes with a tap in which the finger hardly moves', async () => {
      await openImage()
      await drag(TAP_TOLERANCE_PX)
      await press(inDialog('.media'))

      expect(dialog()).toBeNull()
    })

    it('closes with a tap while the image is enlarged', async () => {
      await openImage()
      await spreadFingers()
      await drag(0)
      await press(inDialog('.media'))

      expect(dialog()).toBeNull()
    })

    it('closes with the close button right after spreading fingers', async () => {
      await openImage()
      await spreadFingers()
      await press(buttonNamed(CLOSE_LABEL))

      expect(dialog()).toBeNull()
    })

    it('returns to the original size when the screen is rotated', async () => {
      await openImage()
      await spreadFingers()
      window.dispatchEvent(new Event('resize'))
      await nextTick()

      expect(shownTransform()).toEqual({ scale: 1, x: 0, y: 0 })
    })

    it('returns to the original size when opened again', async () => {
      await openImage()
      await spreadFingers()
      await press(buttonNamed(CLOSE_LABEL))
      await press(imageInArticle())

      expect(shownTransform()).toEqual({ scale: 1, x: 0, y: 0 })
    })
  })

  describe('diagrams', () => {
    it.each([
      ['the diagram', () => diagramInArticle()],
      ['a shape in the diagram', () => host.querySelector('svg path')],
      ['the button for keyboards', () => diagramButton()],
    ])('opens when %s is pressed', async (_, target) => {
      await openArticleWithDiagram(FLOWCHART)
      await press(target())

      expect(inDialog('.media svg')).not.toBeNull()
    })

    it('shows a copy that refers only to its own parts', async () => {
      await openArticleWithDiagram(FLOWCHART)
      await press(diagramInArticle())

      const original = diagramInArticle()
      const copy = inDialog('.media svg')!
      expect(copy.id).not.toBe(original.id)
      expect(copy.outerHTML.replaceAll(copy.id, '')).not.toContain(original.id)
      expect(copy.querySelector('marker')?.id).toBe(`${copy.id}_arrow`)
      expect(copy.querySelector('path')?.getAttribute('marker-end')).toBe(
        `url(#${copy.id}_arrow)`,
      )
    })

    it('is not limited to the size in the article', async () => {
      await openArticleWithDiagram(FLOWCHART)
      await press(diagramInArticle())

      expect(inDialog('.media svg')?.style.maxWidth).toBe('none')
      expect(diagramInArticle().style.maxWidth).toBe(
        `${DIAGRAM_SIZE.width}px`,
      )
      expect(stageSize()).toEqual({
        maxWidth: '',
        ratio: DIAGRAM_SIZE.width / DIAGRAM_SIZE.height,
      })
    })

    it('returns to the button of the diagram when closed', async () => {
      await openArticleWithDiagram(FLOWCHART)
      await press(diagramInArticle())
      await press(dialog())

      expect(dialog()).toBeNull()
      expect(document.activeElement).toBe(diagramButton())
    })

    it('follows a link in the diagram instead of opening', async () => {
      await openArticleWithDiagram(FLOWCHART)
      const event = await press(host.querySelector('svg a text'))

      expect(dialog()).toBeNull()
      expect(event.defaultPrevented).toBe(false)
    })

    it('stays closed when text in the diagram is selected by dragging', async () => {
      await openArticleWithDiagram(FLOWCHART)
      window.getSelection()?.selectAllChildren(host.querySelector('svg text')!)
      await press(diagramInArticle())

      expect(dialog()).toBeNull()
    })

    it('opens with the button while text in the diagram is selected', async () => {
      await openArticleWithDiagram(FLOWCHART)
      window.getSelection()?.selectAllChildren(host.querySelector('svg text')!)
      await press(diagramButton(), KEYBOARD_CLICK_DETAIL)

      expect(inDialog('.media svg')).not.toBeNull()
    })

    it.each([
      ['held down since before', true],
      ['pressed', false],
    ])('leaves the key to the button only when it is %s', async (_, repeat) => {
      await openArticleWithDiagram(FLOWCHART)
      const event = await pressKey(diagramButton()!, 'Enter', { repeat })

      expect(event.defaultPrevented).toBe(repeat)
    })

    it('stays closed when the space beside the diagram is pressed', async () => {
      await openArticleWithDiagram(FLOWCHART)
      await press(host.querySelector('.mermaid-rendered'))

      expect(dialog()).toBeNull()
    })

    it('stays closed while the diagram is being drawn', async () => {
      vi.mocked(mermaid.render).mockReturnValue(new Promise(() => {}))
      await openArticleWithDiagram(FLOWCHART)
      await press(host.querySelector('.mermaid-wrapper pre'))

      expect(diagramButton()).toBeNull()
      expect(dialog()).toBeNull()
    })

    it('stays closed when the diagram cannot be drawn', async () => {
      await openArticleWithDiagram(BROKEN_DIAGRAM)
      await press(host.querySelector('.mermaid-wrapper pre'))

      expect(diagramButton()).toBeNull()
      expect(dialog()).toBeNull()
    })
  })

  it('does nothing in an article without images or diagrams', async () => {
    await openArticle('本文')
    await press(host.querySelector('p'))

    expect(host.querySelector('dialog')).toBeNull()
  })
})
