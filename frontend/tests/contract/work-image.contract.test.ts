// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, type App } from 'vue'
import Work from '../../components/parts/Work.vue'

// Anchor は Nuxt の自動 import に頼っていて、Vitest ではそのまま描画できない。
vi.mock('~/components/atoms/Anchor.vue', async () => {
  const { defineComponent } = await import('vue')
  return {
    default: defineComponent({
      setup: (_, { slots }) => () => slots.default?.(),
    }),
  }
})

const IMAGE_WIDTH_PX = 500
const IMAGE_HEIGHT_PX = 263

describe('work image contract', () => {
  let app: App

  afterEach(() => {
    app.unmount()
  })

  it('tells the browser the image size before the image loads', () => {
    const host = document.createElement('div')
    app = createApp({
      render: () =>
        h(Work, {
          name: 'sample',
          link: 'https://example.com',
          imagePath: 'images/sample.webp',
          imageWidth: IMAGE_WIDTH_PX,
          imageHeight: IMAGE_HEIGHT_PX,
        }),
    })
    app.mount(host)

    const image = host.querySelector('img')
    expect(image?.getAttribute('width')).toBe(String(IMAGE_WIDTH_PX))
    expect(image?.getAttribute('height')).toBe(String(IMAGE_HEIGHT_PX))
  })
})
