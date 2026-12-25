// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createSSRApp, h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ZennEmbedBlueprintUe from '../../components/content/ZennEmbedBlueprintUe.vue'
import ZennEmbedCodePen from '../../components/content/ZennEmbedCodePen.vue'
import ZennEmbedCodeSandbox from '../../components/content/ZennEmbedCodeSandbox.vue'
import ZennEmbedDocswell from '../../components/content/ZennEmbedDocswell.vue'
import ZennEmbedFigma from '../../components/content/ZennEmbedFigma.vue'
import ZennEmbedJsFiddle from '../../components/content/ZennEmbedJsFiddle.vue'
import ZennEmbedSlideShare from '../../components/content/ZennEmbedSlideShare.vue'
import ZennEmbedSpeakerDeck from '../../components/content/ZennEmbedSpeakerDeck.vue'
import ZennEmbedStackBlitz from '../../components/content/ZennEmbedStackBlitz.vue'
import ZennEmbedYouTube from '../../components/content/ZennEmbedYouTube.vue'

const PAGE_URL = 'https://example.com/'

interface IframeCase {
  readonly name: string
  readonly component: Component
  readonly id: string
  readonly invalidId: string
  readonly src: string
  readonly sandbox: string
  readonly allow: string
}

const CASES: readonly IframeCase[] = [
  {
    name: 'YouTube',
    component: ZennEmbedYouTube,
    id: 'dQw4w9WgXcQ',
    invalidId: 'dQw4w9WgXc',
    src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    sandbox: 'allow-scripts allow-same-origin allow-presentation',
    allow: 'encrypted-media; picture-in-picture; fullscreen',
  },
  {
    name: 'CodePen',
    component: ZennEmbedCodePen,
    id: 'user/pen/abc123',
    invalidId: 'user/abc123',
    src: 'https://codepen.io/user/pen/abc123',
    sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups',
    allow: '',
  },
  {
    name: 'CodeSandbox',
    component: ZennEmbedCodeSandbox,
    id: 'abc-123',
    invalidId: 's/',
    src: 'https://codesandbox.io/embed/abc-123',
    sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups',
    allow: '',
  },
  {
    name: 'StackBlitz',
    component: ZennEmbedStackBlitz,
    id: 'edit/vue',
    invalidId: 'vue',
    src: 'https://stackblitz.com/edit/vue?embed=1',
    sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups',
    allow: '',
  },
  {
    name: 'SlideShare',
    component: ZennEmbedSlideShare,
    id: 'EP6Yf9I2idPXCb',
    invalidId: 'EP6Yf9I2idPXCb/',
    src: 'https://www.slideshare.net/slideshow/embed_code/key/EP6Yf9I2idPXCb',
    sandbox:
      'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox',
    allow: 'fullscreen',
  },
  {
    name: 'SpeakerDeck',
    component: ZennEmbedSpeakerDeck,
    id: '4f926da9cb4cd0001f00a1ff?slide=24',
    invalidId: '4f926da9cb4cd0001f00a1ff?slide=0',
    src: 'https://speakerdeck.com/player/4f926da9cb4cd0001f00a1ff?slide=24',
    sandbox: 'allow-scripts allow-same-origin',
    allow: 'fullscreen',
  },
  {
    name: 'Docswell',
    component: ZennEmbedDocswell,
    id: 'https://www.docswell.com/slide/LK7J5V/embed#p13',
    invalidId: 'LK7J5V',
    src: 'https://www.docswell.com/slide/LK7J5V/embed#p13',
    sandbox:
      'allow-scripts allow-popups allow-popups-to-escape-sandbox',
    allow: 'fullscreen',
  },
  {
    name: 'JSFiddle',
    component: ZennEmbedJsFiddle,
    id: 'https://jsfiddle.net/9wkngdue/embedded/',
    invalidId: '9wkngdue',
    src: 'https://jsfiddle.net/9wkngdue/embedded/',
    sandbox:
      'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox',
    allow: '',
  },
  {
    name: 'Figma',
    component: ZennEmbedFigma,
    id: 'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
    invalidId: 'design/nrPSsILSYjesyc5UHjYYa4',
    src: 'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
    sandbox:
      'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox',
    allow: 'fullscreen https://embed.figma.com https://www.figma.com',
  },
  {
    name: 'blueprintUE',
    component: ZennEmbedBlueprintUe,
    id: 'https://blueprintue.com/render/xmdvzpam/',
    invalidId: 'xmdvzpam',
    src: 'https://blueprintue.com/render/xmdvzpam/',
    sandbox: 'allow-scripts',
    allow: 'fullscreen',
  },
]

async function renderIframe(
  component: Component,
  id: string,
): Promise<HTMLElement | null> {
  const app = createSSRApp({
    render: () => h(component, { id, url: PAGE_URL }),
  })
  const host = document.createElement('div')
  // happy-dom に iframe を作らせると、埋め込み先のページを読み込もうとする。
  host.innerHTML = (await renderToString(app)).replaceAll('<iframe', '<i')
  return host.querySelector('i')
}

describe('iframe of an embed', () => {
  it.each(CASES)(
    '$name gets only the permissions it needs',
    async ({ component, id, src, sandbox, allow }) => {
      const iframe = await renderIframe(component, id)

      expect({
        src: iframe?.getAttribute('src'),
        sandbox: iframe?.getAttribute('sandbox'),
        allow: iframe?.getAttribute('allow'),
        referrerpolicy: iframe?.getAttribute('referrerpolicy'),
      }).toEqual({
        src,
        sandbox,
        allow,
        referrerpolicy: 'strict-origin-when-cross-origin',
      })
    },
  )

  it.each(CASES)(
    '$name has no iframe for the invalid ID "$invalidId"',
    async ({ component, invalidId }) => {
      expect(await renderIframe(component, invalidId)).toBeNull()
    },
  )

  it.each([
    {
      name: 'Figma',
      component: ZennEmbedFigma,
      id: 'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
    },
    {
      name: 'JSFiddle',
      component: ZennEmbedJsFiddle,
      id: 'http://jsfiddle.net/9wkngdue/embedded/',
    },
  ])(
    '$name has no iframe for "$id", which is outside the allowed origin',
    async ({ component, id }) => {
      expect(await renderIframe(component, id)).toBeNull()
    },
  )

  it('Figma has a title without the percent-encoded file name', async () => {
    const iframe = await renderIframe(
      ZennEmbedFigma,
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/A-%E5%9B%B3?embed-host=nozomi-bike',
    )

    expect(iframe?.getAttribute('title')).toBe('Figma embed')
  })
})
