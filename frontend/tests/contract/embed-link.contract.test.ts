// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createSSRApp, defineComponent, h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ZennEmbedBlueprintUe from '../../components/content/ZennEmbedBlueprintUe.vue'
import ZennEmbedCodePen from '../../components/content/ZennEmbedCodePen.vue'
import ZennEmbedCodeSandbox from '../../components/content/ZennEmbedCodeSandbox.vue'
import ZennEmbedDocswell from '../../components/content/ZennEmbedDocswell.vue'
import ZennEmbedFigma from '../../components/content/ZennEmbedFigma.vue'
import ZennEmbedGist from '../../components/content/ZennEmbedGist.vue'
import ZennEmbedJsFiddle from '../../components/content/ZennEmbedJsFiddle.vue'
import ZennEmbedSlideShare from '../../components/content/ZennEmbedSlideShare.vue'
import ZennEmbedSpeakerDeck from '../../components/content/ZennEmbedSpeakerDeck.vue'
import ZennEmbedStackBlitz from '../../components/content/ZennEmbedStackBlitz.vue'
import ZennEmbedYouTube from '../../components/content/ZennEmbedYouTube.vue'

const YOUTUBE_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s'

const ClientOnly = defineComponent({
  setup: (_, { slots }) => () => slots.default?.(),
})

async function renderLinks(
  component: Component,
  props: Record<string, string>,
): Promise<HTMLAnchorElement[]> {
  const app = createSSRApp({ render: () => h(component, props) })
  app.component('ClientOnly', ClientOnly)
  const host = document.createElement('div')
  host.innerHTML = (await renderToString(app)).replaceAll('<iframe', '<i')
  return [...host.querySelectorAll('a')]
}

describe('links to the original page of an embed', () => {
  it.each<[string, Component, Record<string, string>]>([
    ['YouTube', ZennEmbedYouTube, { id: 'dQw4w9WgXcQ', url: YOUTUBE_URL }],
    [
      'CodePen',
      ZennEmbedCodePen,
      { id: 'user/pen/abc123', url: 'https://codepen.io/user/pen/abc123' },
    ],
    [
      'CodeSandbox',
      ZennEmbedCodeSandbox,
      { id: 'abc-123', url: 'https://codesandbox.io/s/abc-123' },
    ],
    [
      'StackBlitz',
      ZennEmbedStackBlitz,
      { id: 'edit/vue', url: 'https://stackblitz.com/edit/vue' },
    ],
    [
      'GitHub Gist',
      ZennEmbedGist,
      {
        user: 'user',
        id: '0123456789abcdef0123',
        url: 'https://gist.github.com/user/0123456789abcdef0123',
      },
    ],
    [
      'SlideShare',
      ZennEmbedSlideShare,
      {
        id: 'EP6Yf9I2idPXCb',
        url: 'https://www.slideshare.net/slideshow/embed_code/key/EP6Yf9I2idPXCb',
      },
    ],
    [
      'SpeakerDeck',
      ZennEmbedSpeakerDeck,
      {
        id: '4f926da9cb4cd0001f00a1ff?slide=24',
        url: 'https://speakerdeck.com/player/4f926da9cb4cd0001f00a1ff?slide=24',
      },
    ],
    [
      'Docswell',
      ZennEmbedDocswell,
      {
        id: 'https://www.docswell.com/slide/LK7J5V/embed#p13',
        url: 'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p13',
      },
    ],
    [
      'JSFiddle',
      ZennEmbedJsFiddle,
      {
        id: 'https://jsfiddle.net/9wkngdue/embedded/',
        url: 'https://jsfiddle.net/9wkngdue/',
      },
    ],
    [
      'Figma',
      ZennEmbedFigma,
      {
        id: 'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
        url: 'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
      },
    ],
    [
      'blueprintUE',
      ZennEmbedBlueprintUe,
      {
        id: 'https://blueprintue.com/render/xmdvzpam/',
        url: 'https://blueprintue.com/render/xmdvzpam/',
      },
    ],
  ])('%s has a single link that opens in a new tab', async (name, component, props) => {
    const links = await renderLinks(component, props)

    expect(
      links.map((link) => ({
        text: link.textContent,
        href: link.getAttribute('href'),
        target: link.target,
        rel: link.rel,
      })),
    ).toEqual([
      {
        text: `${name} で開く`,
        href: props.url,
        target: '_blank',
        rel: 'noopener noreferrer',
      },
    ])
  })

  it.each(['javascript:alert(1)', '/articles', ''])(
    'has no link for the unsafe URL "%s"',
    async (url) => {
      expect(
        await renderLinks(ZennEmbedYouTube, { id: 'dQw4w9WgXcQ', url }),
      ).toEqual([])
    },
  )
})
