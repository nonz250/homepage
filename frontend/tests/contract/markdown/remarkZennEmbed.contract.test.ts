import type { Parent, Root } from 'mdast'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { describe, expect, it } from 'vitest'
import remarkZennEmbed, {
  INVALID_ZENN_EMBED_ERROR_PREFIX,
} from '../../../utils/markdown/remarkZennEmbed'

const FIGMA_KEY_MIN_LENGTH = 22
const FIGMA_KEY_MAX_LENGTH = 128

type EmbedNode = Parent & { attributes?: Record<string, string> }

function transform(markdown: string): Root {
  const processor = unified().use(remarkParse).use(remarkZennEmbed)
  return processor.runSync(processor.parse(markdown)) as Root
}

function readEmbed(markdown: string) {
  const [embed] = transform(markdown).children as EmbedNode[]
  return embed?.attributes
}

function expectBuildError(service: string, raw: string): void {
  expect(() => transform(`@[${service}](${raw})`)).toThrow(
    `${INVALID_ZENN_EMBED_ERROR_PREFIX} @[${service}](${raw}) - `,
  )
}

describe('remarkZennEmbed contract', () => {
  it.each([
    ['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    [
      'youtube',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s',
      'dQw4w9WgXcQ',
    ],
    ['youtube', 'https://youtu.be/dQw4w9WgXcQ?t=30', 'dQw4w9WgXcQ'],
    ['youtube', 'https://youtu.be/dQw4w9WgXcQ/', 'dQw4w9WgXcQ'],
    ['youtube', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['youtube', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    [
      'youtube',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&next=/embed/',
      'dQw4w9WgXcQ',
    ],
    ['codepen', 'https://codepen.io/user/pen/abc123', 'user/pen/abc123'],
    ['codepen', 'http://codepen.io/user/pen/abc123', 'user/pen/abc123'],
    [
      'codepen',
      'https://codepen.io/embed/pen/abc123?editors=1010',
      'embed/pen/abc123',
    ],
    ['codesandbox', 'https://codesandbox.io/s/abc-123', 'abc-123'],
    [
      'stackblitz',
      'https://stackblitz.com/edit/vue?file=src%2FApp.vue',
      'edit/vue',
    ],
  ])('links @[%s](%s) to the URL as written', (service, url, id) => {
    expect(readEmbed(`@[${service}](${url})`)).toEqual({ id, url })
  })

  it.each([
    [
      'youtube',
      'dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ],
    ['codepen', 'user/pen/abc123', 'https://codepen.io/user/pen/abc123'],
    ['codepen', 'user/embed/abc123', 'https://codepen.io/user/pen/abc123'],
    ['codesandbox', 'abc-123', 'https://codesandbox.io/s/abc-123'],
    ['codesandbox', 's/abc-123', 'https://codesandbox.io/s/abc-123'],
    ['stackblitz', 'edit/vue', 'https://stackblitz.com/edit/vue'],
    [
      'stackblitz',
      'github/user/repo',
      'https://stackblitz.com/github/user/repo',
    ],
  ])('links @[%s](%s) to the page of the ID', (service, id, url) => {
    expect(readEmbed(`@[${service}](${id})`)).toEqual({ id, url })
  })

  it.each([
    [
      'youtube',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ],
    [
      'youtube',
      'https://www.youtube.com/embed/dQw4w9WgXcQ/?rel=0',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ],
    [
      'youtube',
      'http://m.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ],
    [
      'codepen',
      'https://codepen.io/user/embed/abc123?default-tab=result',
      'https://codepen.io/user/pen/abc123',
    ],
  ])('links the embed URL @[%s](%s) to the original page', (service, raw, url) => {
    expect(readEmbed(`@[${service}](${raw})`)?.url).toBe(url)
  })

  it.each([
    ['youtube', 'https://www.youtube.com/embed/'],
    ['youtube', 'https://www.youtube.com/embed/dQw4w9WgXc'],
    ['youtube', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['youtube', 'https://example.com/watch?v=dQw4w9WgXcQ'],
    ['youtube', 'dQw4w9WgXc'],
    ['youtube', 'dQw4w9WgXcQQ'],
    ['youtube', ''],
    ['codepen', 'https://example.com/user/pen/abc123'],
    ['codepen', 'user/abc123'],
    ['codesandbox', 'https://example.com/s/abc-123'],
    ['codesandbox', 's/'],
    ['stackblitz', 'https://example.com/edit/vue'],
    ['stackblitz', 'javascript:alert(1)'],
  ])('fails the build for @[%s](%s)', (service, raw) => {
    expect(() => transform(`@[${service}](${raw})`)).toThrow(
      INVALID_ZENN_EMBED_ERROR_PREFIX,
    )
  })
})

describe('remarkZennEmbed contract of @[slideshare]', () => {
  it.each([
    [
      'EP6Yf9I2idPXCb',
      'EP6Yf9I2idPXCb',
      'https://www.slideshare.net/slideshow/embed_code/key/EP6Yf9I2idPXCb',
    ],
    [
      'a',
      'a',
      'https://www.slideshare.net/slideshow/embed_code/key/a',
    ],
    [
      'a_b-C',
      'a_b-C',
      'https://www.slideshare.net/slideshow/embed_code/key/a_b-C',
    ],
  ])('converts "%s"', (raw, id, url) => {
    expect(readEmbed(`@[slideshare](${raw})`)).toEqual({ id, url })
  })

  it.each([
    '',
    'EP6Yf9I2idPXCb?startSlide=5',
    'EP6Yf9I2idPXCb/',
    'https://www.slideshare.net/user/sample-slide',
    'https://www.slideshare.net/slideshow/embed_code/key/EP6Yf9I2idPXCb',
    'https://speakerdeck.com/user/sample',
  ])('fails the build for "%s"', (raw) => {
    expectBuildError('slideshare', raw)
  })
})

describe('remarkZennEmbed contract of @[speakerdeck]', () => {
  it.each([
    [
      '4f926da9cb4cd0001f00a1ff',
      '4f926da9cb4cd0001f00a1ff',
      'https://speakerdeck.com/player/4f926da9cb4cd0001f00a1ff',
    ],
    [
      '4f926da9cb4cd0001f00a1ff?slide=1',
      '4f926da9cb4cd0001f00a1ff?slide=1',
      'https://speakerdeck.com/player/4f926da9cb4cd0001f00a1ff?slide=1',
    ],
    [
      '4f926da9cb4cd0001f00a1ff?slide=24',
      '4f926da9cb4cd0001f00a1ff?slide=24',
      'https://speakerdeck.com/player/4f926da9cb4cd0001f00a1ff?slide=24',
    ],
  ])('converts "%s"', (raw, id, url) => {
    expect(readEmbed(`@[speakerdeck](${raw})`)).toEqual({ id, url })
  })

  it.each([
    '',
    '?slide=1',
    '4f926da9cb4cd0001f00a1ff?slide=0',
    '4f926da9cb4cd0001f00a1ff?slide=-1',
    '4f926da9cb4cd0001f00a1ff?slide=1.5',
    '4f926da9cb4cd0001f00a1ff?slide=',
    '4f926da9cb4cd0001f00a1ff?slide=abc',
    '4f926da9cb4cd0001f00a1ff?page=2',
    '4f926da9cb4cd0001f00a1ff?slide=2&page=2',
    'https://speakerdeck.com/user/sample',
    'https://speakerdeck.com/player/4f926da9cb4cd0001f00a1ff',
    'https://www.slideshare.net/user/sample',
  ])('fails the build for "%s"', (raw) => {
    expectBuildError('speakerdeck', raw)
  })
})

describe('remarkZennEmbed contract of @[docswell]', () => {
  it.each([
    [
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell',
      'https://www.docswell.com/slide/LK7J5V/embed',
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell',
    ],
    [
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p1',
      'https://www.docswell.com/slide/LK7J5V/embed#p1',
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p1',
    ],
    [
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p13',
      'https://www.docswell.com/slide/LK7J5V/embed#p13',
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p13',
    ],
    [
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell/13',
      'https://www.docswell.com/slide/LK7J5V/embed#p13',
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell/13',
    ],
    [
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell/12#p13',
      'https://www.docswell.com/slide/LK7J5V/embed#p13',
      'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell/12#p13',
    ],
    [
      'https://www.docswell.com/s/ku-suke/LK7J5V',
      'https://www.docswell.com/slide/LK7J5V/embed',
      'https://www.docswell.com/s/ku-suke/LK7J5V',
    ],
    [
      'https://www.docswell.com/slide/LK7J5V/embed',
      'https://www.docswell.com/slide/LK7J5V/embed',
      'https://www.docswell.com/slide/LK7J5V/embed',
    ],
    [
      'https://www.docswell.com/slide/LK7J5V/embed#p12',
      'https://www.docswell.com/slide/LK7J5V/embed#p12',
      'https://www.docswell.com/slide/LK7J5V/embed#p12',
    ],
  ])('converts "%s"', (raw, id, url) => {
    expect(readEmbed(`@[docswell](${raw})`)).toEqual({ id, url })
  })

  it.each([
    '',
    'LK7J5V',
    'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p0',
    'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell/0',
    'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#pabc',
    'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#13',
    'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell/abc',
    'https://www.docswell.com/slide/LK7J5V/embed#p0',
    'https://www.docswell.com/s/ku-suke',
    'https://www.docswell.com/slide/LK7J5V',
    'https://speakerdeck.com/user/sample',
    'https://evil-www.docswell.com/s/ku-suke/LK7J5V',
    'https://www.docswell.com.example.com/s/ku-suke/LK7J5V',
    'https://www.docswell.com@example.com/s/ku-suke/LK7J5V',
    'https://example.com/?u=https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell',
  ])('fails the build for "%s"', (raw) => {
    expectBuildError('docswell', raw)
  })
})

describe('remarkZennEmbed contract of @[jsfiddle]', () => {
  it.each([
    [
      'https://jsfiddle.net/9wkngdue/',
      'https://jsfiddle.net/9wkngdue/embedded/',
      'https://jsfiddle.net/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/9wkngdue',
      'https://jsfiddle.net/9wkngdue/embedded/',
      'https://jsfiddle.net/9wkngdue',
    ],
    [
      'https://jsfiddle.net/user/9wkngdue/',
      'https://jsfiddle.net/user/9wkngdue/embedded/',
      'https://jsfiddle.net/user/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/user/9wkngdue/3/',
      'https://jsfiddle.net/user/9wkngdue/3/embedded/',
      'https://jsfiddle.net/user/9wkngdue/3/',
    ],
    [
      'https://jsfiddle.net/embedfan/9wkngdue/',
      'https://jsfiddle.net/embedfan/9wkngdue/embedded/',
      'https://jsfiddle.net/embedfan/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/embedded/9wkngdue/',
      'https://jsfiddle.net/embedded/9wkngdue/embedded/',
      'https://jsfiddle.net/embedded/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/show/9wkngdue/',
      'https://jsfiddle.net/show/9wkngdue/embedded/',
      'https://jsfiddle.net/show/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/user/showcase/',
      'https://jsfiddle.net/user/showcase/embedded/',
      'https://jsfiddle.net/user/showcase/',
    ],
    [
      'http://jsfiddle.net/9wkngdue/',
      'https://jsfiddle.net/9wkngdue/embedded/',
      'http://jsfiddle.net/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/9wkngdue/embedded',
      'https://jsfiddle.net/9wkngdue/embedded/',
      'https://jsfiddle.net/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/9wkngdue/embedded/',
      'https://jsfiddle.net/9wkngdue/embedded/',
      'https://jsfiddle.net/9wkngdue/',
    ],
    [
      'https://jsfiddle.net/user/9wkngdue/3/embedded/result,js/dark/',
      'https://jsfiddle.net/user/9wkngdue/3/embedded/result,js/dark/',
      'https://jsfiddle.net/user/9wkngdue/3/',
    ],
    [
      'https://jsfiddle.net/embedded/9wkngdue/embedded/result/',
      'https://jsfiddle.net/embedded/9wkngdue/embedded/result/',
      'https://jsfiddle.net/embedded/9wkngdue/',
    ],
  ])('converts "%s"', (raw, id, url) => {
    expect(readEmbed(`@[jsfiddle](${raw})`)).toEqual({ id, url })
  })

  it.each([
    '',
    '9wkngdue',
    'https://jsfiddle.net/',
    'https://jsfiddle.net',
    'https://jsfiddle.net/embedded/',
    'https://jsfiddle.net/9wkngdue/embed/',
    'https://jsfiddle.net/9wkngdue/show',
    'https://jsfiddle.net/9wkngdue/show/',
    'https://jsfiddle.net/user/9wkngdue/show/',
    'https://jsfiddle.net/9wkngdue/embedded/result/dark/more/',
    'https://jsfiddle.net/user/9wkngdue/abc/',
    'https://jsfiddle.net/9wkngdue/?a=1',
    'https://codepen.io/user/pen/abc123',
    'https://evil-jsfiddle.net/9wkngdue/',
    'https://jsfiddle.net.example.com/9wkngdue/',
    'https://jsfiddle.net@example.com/9wkngdue/',
    'https://example.com/?u=https://jsfiddle.net/9wkngdue/',
  ])('fails the build for "%s"', (raw) => {
    expectBuildError('jsfiddle', raw)
  })

  it('tells to use the page URL when the /show/ URL is written', () => {
    expect(() =>
      transform('@[jsfiddle](https://jsfiddle.net/9wkngdue/show/)'),
    ).toThrow('(not <id>/show/)')
  })
})

describe('remarkZennEmbed contract of @[figma]', () => {
  it.each([
    [
      'https://www.figma.com/file/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/file/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://www.figma.com/proto/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/proto/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/proto/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://www.figma.com/board/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/board/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/board/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://www.figma.com/slides/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/slides/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/slides/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://www.figma.com/deck/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/deck/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/deck/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://figma.com/design/nrPSsILSYjesyc5UHjYYa4',
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4?embed-host=nozomi-bike',
      'https://figma.com/design/nrPSsILSYjesyc5UHjYYa4',
    ],
    [
      'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/A-%E5%9B%B3?node-id=5-3&t=a%20b',
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/A-%E5%9B%B3?node-id=5-3&t=a%20b&embed-host=nozomi-bike',
      'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/A-%E5%9B%B3?node-id=5-3&t=a%20b',
    ],
    [
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=share',
      'https://embed.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample?embed-host=nozomi-bike',
      'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
    ],
    [
      'https://embed.figma.com/proto/nrPSsILSYjesyc5UHjYYa4/Sample?embed_host=share&node-id=5-3&embed-host=share',
      'https://embed.figma.com/proto/nrPSsILSYjesyc5UHjYYa4/Sample?node-id=5-3&embed-host=nozomi-bike',
      'https://www.figma.com/proto/nrPSsILSYjesyc5UHjYYa4/Sample?node-id=5-3',
    ],
  ])('converts "%s"', (raw, id, url) => {
    expect(readEmbed(`@[figma](${raw})`)).toEqual({ id, url })
  })

  it.each([
    '',
    'design/nrPSsILSYjesyc5UHjYYa4',
    'https://www.figma.com/files/nrPSsILSYjesyc5UHjYYa4/Sample',
    'https://www.figma.com/make/nrPSsILSYjesyc5UHjYYa4/Sample',
    'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa',
    'https://www.figma.com/design/',
    'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/a/b',
    'https://www.figma.com/embed?url=x',
    'https://speakerdeck.com/user/sample',
    'http://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4',
    'https://evil-figma.com/design/nrPSsILSYjesyc5UHjYYa4',
    'https://www.figma.com.example.com/design/nrPSsILSYjesyc5UHjYYa4',
    'https://www.figma.com@example.com/design/nrPSsILSYjesyc5UHjYYa4',
    'https://example.com/?u=https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4',
  ])('fails the build for "%s"', (raw) => {
    expectBuildError('figma', raw)
  })

  it.each([
    { length: FIGMA_KEY_MIN_LENGTH - 1, accepted: false },
    { length: FIGMA_KEY_MIN_LENGTH, accepted: true },
    { length: FIGMA_KEY_MAX_LENGTH, accepted: true },
    { length: FIGMA_KEY_MAX_LENGTH + 1, accepted: false },
  ])('accepts a key of $length characters: $accepted', ({ length, accepted }) => {
    const url = `https://www.figma.com/design/${'a'.repeat(length)}`

    if (accepted) {
      expect(readEmbed(`@[figma](${url})`)?.url).toBe(url)
    }
    else {
      expectBuildError('figma', url)
    }
  })
})

describe('remarkZennEmbed contract of @[blueprintue]', () => {
  it.each([
    [
      'https://blueprintue.com/render/xmdvzpam/',
      'https://blueprintue.com/render/xmdvzpam/',
      'https://blueprintue.com/render/xmdvzpam/',
    ],
    [
      'https://blueprintue.com/render/xmdvzpam',
      'https://blueprintue.com/render/xmdvzpam',
      'https://blueprintue.com/render/xmdvzpam',
    ],
  ])('converts "%s"', (raw, id, url) => {
    expect(readEmbed(`@[blueprintue](${raw})`)).toEqual({ id, url })
  })

  it.each([
    '',
    'xmdvzpam',
    'https://blueprintue.com/',
    'https://blueprintue.com/render/',
    'https://blueprintue.com/render/xmdvzpam/more/',
    'https://blueprintue.com/render/xmdvzpam/?a=1',
    'http://blueprintue.com/render/xmdvzpam/',
    'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4',
    'https://evil-blueprintue.com/render/xmdvzpam/',
    'https://blueprintue.com.example.com/render/xmdvzpam/',
    'https://blueprintue.com@example.com/render/xmdvzpam/',
    'https://example.com/?u=https://blueprintue.com/render/xmdvzpam',
  ])('fails the build for "%s"', (raw) => {
    expectBuildError('blueprintue', raw)
  })

  it('tells to use the /render/ URL when the page URL is written', () => {
    expect(() =>
      transform('@[blueprintue](https://blueprintue.com/blueprint/xmdvzpam/)'),
    ).toThrow('https://blueprintue.com/render/<id>/')
  })
})
