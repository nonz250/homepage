// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import ZoomDialog from '../../components/parts/ZoomDialog.vue'
import { loadImages } from '../support/articleImages'
import { parseArticleMarkdown } from '../support/parseArticleMarkdown'
import { renderArticleBody } from '../support/renderArticleBody'

const IMAGE_SIZE = { width: 800, height: 600 }
const IMAGE_ALT = '画面の例'
const IMAGE_SRC = '/images/sample/a.png'
const IMAGE = `![${IMAGE_ALT}](${IMAGE_SRC})`
const CAPTIONED_IMAGE = `${IMAGE}\n***太字**と[リンク](https://example.com/)*`
const LINKED_IMAGE = `[${IMAGE}](https://example.com/)`
const CLOSE_LABEL = '閉じる'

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

  const dialog = () => host.querySelector<HTMLDialogElement>('dialog[open]')
  const inDialog = (selector: string) =>
    dialog()?.querySelector<HTMLElement>(selector) ?? null
  const buttonNamed = (label: string) =>
    inDialog(`button[aria-label="${label}"]`)
  const imageInArticle = () =>
    host.querySelector<HTMLImageElement>('img[role="button"]')!
  const isPageLocked = () => document.documentElement.classList.length > 0

  async function press(target: Element | null): Promise<MouseEvent> {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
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

  beforeEach(() => {
    host = document.createElement('div')
    document.body.append(host)
    vi.spyOn(console, 'warn')
    vi.spyOn(console, 'error')
  })

  afterEach(() => {
    const warnings = vi.mocked(console.warn).mock.calls
    const errors = vi.mocked(console.error).mock.calls
    app?.unmount()
    app = undefined
    host.remove()
    vi.restoreAllMocks()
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

    it('stays open when a link in the caption is pressed', async () => {
      await openArticle(CAPTIONED_IMAGE)
      await press(imageInArticle())
      const event = await press(inDialog('figcaption a'))

      expect(dialog()).not.toBeNull()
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

  it('does nothing in an article without images', async () => {
    await openArticle('本文')
    await press(host.querySelector('p'))

    expect(host.querySelector('dialog')).toBeNull()
  })
})
