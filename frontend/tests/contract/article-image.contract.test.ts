// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSSRApp, nextTick, type App } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { failImages, loadImages } from '../support/articleImages'
import { parseArticleMarkdown } from '../support/parseArticleMarkdown'
import { renderArticleBody } from '../support/renderArticleBody'

const IMAGE_SIZE = { width: 800, height: 600 }
const IMAGE_ALT = '画面の例'
const IMAGE_SRC = '/images/sample/a.png'
const IMAGE = `![${IMAGE_ALT}](${IMAGE_SRC})`
const UNNAMED_IMAGE = `![](${IMAGE_SRC})`
const UNNAMED_IMAGE_LABEL = '画像を拡大する'
const SCOPED_STYLE_PREFIX = 'data-v-'
const LINK_URL = 'https://example.com/'

describe('article image contract', () => {
  let app: App | undefined
  let host: HTMLElement

  async function openArticle(markdown: string): Promise<void> {
    const { body } = await parseArticleMarkdown(markdown)
    const render = () => renderArticleBody(body)
    host.innerHTML = await renderToString(createSSRApp({ render }))
    app = createSSRApp({ render })
    app.mount(host)
    await nextTick()
  }

  const image = () => host.querySelector('img')!
  const isPressable = () => image().getAttribute('role') === 'button'
  const nameOf = (element: Element) =>
    element.getAttribute('aria-label') ?? element.getAttribute('alt')

  beforeEach(() => {
    host = document.createElement('div')
    document.body.append(host)
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    host.remove()
  })

  it.each([
    ['an image', IMAGE, ['src', 'alt']],
    [
      'an image with a width',
      `![${IMAGE_ALT}](${IMAGE_SRC} =250x)`,
      ['src', 'alt', 'width'],
    ],
  ])('is a plain image without JavaScript for %s', async (_, markdown, names) => {
    const { body } = await parseArticleMarkdown(markdown)
    host.innerHTML = await renderToString(
      createSSRApp({ render: () => renderArticleBody(body) }),
    )

    expect(
      image()
        .getAttributeNames()
        .filter((name) => !name.startsWith(SCOPED_STYLE_PREFIX)),
    ).toEqual(names)
  })

  it.each([
    ['an image', IMAGE],
    ['an image with a width', `![${IMAGE_ALT}](${IMAGE_SRC} =250x)`],
    ['an image with a caption', `${IMAGE}\n*説明*`],
    ['an image in a list', `- 項目\n- ${IMAGE}`],
    ['an image in a table', `| 列 |\n| --- |\n| ${IMAGE} |`],
    ['an image tag', `<img src="${IMAGE_SRC}" alt="${IMAGE_ALT}">`],
  ])('becomes a button named by its alternative text for %s', async (_, markdown) => {
    await openArticle(markdown)
    await loadImages(host, IMAGE_SIZE)

    expect(isPressable()).toBe(true)
    expect(image().tabIndex).toBe(0)
    expect(nameOf(image())).toBe(IMAGE_ALT)
  })

  it('is named by its action when it has no alternative text', async () => {
    await openArticle(UNNAMED_IMAGE)
    await loadImages(host, IMAGE_SIZE)

    expect(nameOf(image())).toBe(UNNAMED_IMAGE_LABEL)
  })

  it('is not a button before it is loaded', async () => {
    await openArticle(IMAGE)

    expect(isPressable()).toBe(false)
  })

  it('is not a button when it cannot be loaded', async () => {
    await openArticle(IMAGE)
    await failImages(host)

    expect(isPressable()).toBe(false)
  })

  it.each([
    ['a linked image', `[${IMAGE}](${LINK_URL})`],
    ['a linked image with a caption', `[${IMAGE}](${LINK_URL})\n*説明*`],
  ])('is not a button for %s', async (_, markdown) => {
    await openArticle(markdown)
    await loadImages(host, IMAGE_SIZE)

    expect(image().closest('a')).not.toBeNull()
    expect(isPressable()).toBe(false)
  })
})
