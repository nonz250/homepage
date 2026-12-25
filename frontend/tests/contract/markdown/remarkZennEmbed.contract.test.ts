import type { Parent, Root } from 'mdast'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { describe, expect, it } from 'vitest'
import remarkZennEmbed, {
  INVALID_ZENN_EMBED_ERROR_PREFIX,
} from '../../../utils/markdown/remarkZennEmbed'

type EmbedNode = Parent & { attributes?: Record<string, string> }

function transform(markdown: string): Root {
  const processor = unified().use(remarkParse).use(remarkZennEmbed)
  return processor.runSync(processor.parse(markdown)) as Root
}

function readEmbed(markdown: string) {
  const [embed] = transform(markdown).children as EmbedNode[]
  return embed?.attributes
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
