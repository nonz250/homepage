import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CARD_URL_MAX_LENGTH } from '../../../constants/zenn-embed'
import { highlightGitHubFile } from '../../../utils/github/highlightGitHubFile'
import type { LoadGitHubCodeFn } from '../../../utils/github/loadGitHubCode'
import rehypeAssertNoZennLeftovers from '../../../utils/markdown/rehypeAssertNoZennLeftovers'
import rehypeFootnoteLabel from '../../../utils/markdown/rehypeFootnoteLabel'
import remarkImageCaption from '../../../utils/markdown/remarkImageCaption'
import remarkLineBreak from '../../../utils/markdown/remarkLineBreak'
import remarkZennBareUrl from '../../../utils/markdown/remarkZennBareUrl'
import remarkZennCard, {
  type FetchOgpFn,
} from '../../../utils/markdown/remarkZennCard'
import remarkZennCodeBlock from '../../../utils/markdown/remarkZennCodeBlock'
import remarkZennContainer from '../../../utils/markdown/remarkZennContainer'
import remarkZennEmbed from '../../../utils/markdown/remarkZennEmbed'
import remarkZennGist from '../../../utils/markdown/remarkZennGist'
import remarkZennImage from '../../../utils/markdown/remarkZennImage'
import remarkZennMermaid from '../../../utils/markdown/remarkZennMermaid'
import remarkZennTweet from '../../../utils/markdown/remarkZennTweet'

/**
 * URL だけの段落をカードと埋め込みに変える変換の契約テスト。
 *
 * `@[ ]` で書いたときと結果を比べるため、サイトと同じパーサーに
 * `nuxt.config.ts` と同じ順でプラグインを渡す。
 */

const GITHUB_FILE_URL =
  'https://github.com/octocat/Spoon-Knife/blob/main/README.md'
const PAGE_URL = 'https://example.com/'
const VIDEO_ID = 'dQw4w9WgXcQ'
const VIDEO_ID_TOO_SHORT = VIDEO_ID.slice(1)
const VIDEO_ID_WITH_LAST_UNDERSCORE = 'dQw4w9WgXc_'
const VIDEO_ID_WITH_LAST_UNDERSCORES = 'dQw4w9WgX__'
const LONGEST_CARD_URL = PAGE_URL.padEnd(CARD_URL_MAX_LENGTH, 'a')

const failToFetchOgp: FetchOgpFn = async (url) => ({
  ok: false,
  url,
  reason: 'no_network_fetch',
})

const failToLoadGitHubCode: LoadGitHubCodeFn = async () => ({
  ok: false,
  reason: 'status 404',
})

const loadCode: LoadGitHubCodeFn = async () => ({
  ok: true,
  code: {
    type: 'element',
    tagName: 'code',
    properties: {},
    children: [{ type: 'text', value: '# :::warning @[figma](x)' }],
  },
})

async function parseBody(
  markdown: string,
  { convertsBareUrls = true, loadGitHubCode = failToLoadGitHubCode } = {},
) {
  const { body } = await parseMarkdown(markdown, {
    remark: {
      plugins: {
        'remark-zenn-container': { instance: remarkZennContainer },
        ...(convertsBareUrls
          ? {
              'remark-zenn-bare-url': {
                instance: remarkZennBareUrl,
                options: { loadGitHubCode },
              },
            }
          : {}),
        'remark-zenn-embed': { instance: remarkZennEmbed },
        'remark-zenn-card': {
          instance: remarkZennCard,
          options: { fetchOgp: failToFetchOgp },
        },
        'remark-zenn-tweet': { instance: remarkZennTweet },
        'remark-zenn-gist': { instance: remarkZennGist },
        'remark-zenn-mermaid': { instance: remarkZennMermaid },
        'remark-zenn-code-block': { instance: remarkZennCodeBlock },
        'remark-zenn-image': { instance: remarkZennImage },
        'remark-image-caption': { instance: remarkImageCaption },
        'remark-math': { instance: remarkMath },
        'remark-line-break': { instance: remarkLineBreak },
      },
    },
    rehype: {
      plugins: {
        'rehype-katex': { instance: rehypeKatex },
        'rehype-footnote-label': { instance: rehypeFootnoteLabel },
        'rehype-assert-no-zenn-leftovers': {
          instance: rehypeAssertNoZennLeftovers,
        },
      },
    },
  })
  return body
}

async function expectSameAsDirective(
  bareMarkdown: string,
  directiveMarkdown: string,
  tag: string,
) {
  const directive = await parseBody(directiveMarkdown, {
    convertsBareUrls: false,
  })
  expect(JSON.stringify(directive)).toContain(`"tag":"${tag}"`)
  expect(await parseBody(bareMarkdown)).toEqual(directive)
}

async function expectUnchanged(markdown: string) {
  const original = await parseBody(markdown, { convertsBareUrls: false })
  expect(await parseBody(markdown)).toEqual(original)
}

async function expectToStayLink(markdown: string) {
  expect(JSON.stringify(await parseBody(markdown))).toContain('"tag":"a"')
  await expectUnchanged(markdown)
}

describe('remarkZennBareUrl contract', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('a paragraph that contains only a URL', () => {
    it.each([
      'https://x.com/jack/status/20',
      'https://twitter.com/jack/status/20',
      'https://x.com/jack/status/20?s=20',
    ])('renders %s in the same way as @[tweet]', async (url) => {
      await expectSameAsDirective(url, `@[tweet](${url})`, 'zenn-embed-tweet')
    })

    it.each([
      `https://www.youtube.com/watch?v=${VIDEO_ID}`,
      `https://youtube.com/watch?v=${VIDEO_ID}&t=30s`,
      `https://youtu.be/${VIDEO_ID}`,
      `https://youtu.be/${VIDEO_ID}?t=30`,
      `https://www.youtube.com/shorts/${VIDEO_ID}`,
      `https://youtu.be/${VIDEO_ID_WITH_LAST_UNDERSCORE}`,
      `https://www.youtube.com/watch?v=${VIDEO_ID_WITH_LAST_UNDERSCORES}`,
    ])('renders %s in the same way as @[youtube]', async (url) => {
      await expectSameAsDirective(
        url,
        `@[youtube](${url})`,
        'zenn-embed-you-tube',
      )
    })

    it.each([
      PAGE_URL,
      'http://example.com/',
      'HTTPS://example.com/',
      'https://example.com/a_b_c?x=1&y=2#z',
      'https://example.com/*a*/$b$',
      "https://example.com/a_(b)/!'c",
      'https://example.com/日本',
      'https://example.com/a_',
      'https://example.com/a___',
      'https://github.com/octocat/Spoon-Knife/blob/main/README.md#L1-L3',
      'https://gist.github.com/user/0123456789abcdef0123',
      LONGEST_CARD_URL,
    ])('renders %s in the same way as @[card]', async (url) => {
      await expectSameAsDirective(url, `@[card](${url})`, 'zenn-embed-card')
    })

    it.each([
      ['an X profile', 'https://x.com/jack'],
      ['a YouTube channel', 'https://www.youtube.com/@YouTube'],
      ['a YouTube playlist', 'https://www.youtube.com/playlist?list=PL0'],
      ['a YouTube URL without a video ID', 'https://youtu.be/'],
      [
        'a YouTube URL with a short video ID',
        `https://youtu.be/${VIDEO_ID_TOO_SHORT}`,
      ],
      ['a domain that ends with x.com', 'https://example-x.com/jack/status/20'],
    ])('renders %s as a card instead of failing', async (_, url) => {
      await expectSameAsDirective(url, `@[card](${url})`, 'zenn-embed-card')
    })

    it('ignores spaces around the URL', async () => {
      await expectSameAsDirective(
        `  ${PAGE_URL}  `,
        `@[card](${PAGE_URL})`,
        'zenn-embed-card',
      )
    })

    it('converts the URL between sentences separated by blank lines', async () => {
      await expectSameAsDirective(
        `あ\n\n${PAGE_URL}\n\nい`,
        `あ\n\n@[card](${PAGE_URL})\n\nい`,
        'zenn-embed-card',
      )
    })

    it('converts the URL between code blocks with a filename', async () => {
      const codeBlock = `\`\`\`diff js:fooBar.js\n+${PAGE_URL}\n\`\`\``
      await expectSameAsDirective(
        `${codeBlock}\n${PAGE_URL}\n${codeBlock}`,
        `${codeBlock}\n@[card](${PAGE_URL})\n${codeBlock}`,
        'zenn-embed-card',
      )
    })

    it('converts the URL in an article with front matter', async () => {
      const frontMatter = '---\ntitle: あ\n---\n\n'
      await expectSameAsDirective(
        `${frontMatter}${PAGE_URL}`,
        `${frontMatter}@[card](${PAGE_URL})`,
        'zenn-embed-card',
      )
    })
  })

  describe('a paragraph that contains only the URL of a GitHub file', () => {
    it.each([
      ['', {}],
      ['#L3', { 'start-line': '3', 'end-line': '3' }],
      ['#L1-L3', { 'start-line': '1', 'end-line': '3' }],
    ])('with %j becomes the code of the file', async (hash, lineProps) => {
      const url = `${GITHUB_FILE_URL}${hash}`

      const { children } = await parseBody(url, { loadGitHubCode: loadCode })

      expect(children).toEqual([
        {
          type: 'element',
          tag: 'zenn-embed-git-hub',
          props: {
            repository: 'octocat/Spoon-Knife',
            filename: 'README.md',
            url,
            ...lineProps,
          },
          children: [
            {
              type: 'element',
              tag: 'pre',
              props: {},
              children: [
                {
                  type: 'element',
                  tag: 'code',
                  props: {},
                  children: [
                    { type: 'text', value: '# :::warning @[figma](x)' },
                  ],
                },
              ],
            },
          ],
        },
      ])
    })

    it('keeps blank lines in the text of the code', async () => {
      const lines = ['', 'a', '', 'b']

      const body = await parseBody(GITHUB_FILE_URL, {
        loadGitHubCode: async (file) => ({
          ok: true,
          code: await highlightGitHubFile(lines, file),
        }),
      })

      const texts = JSON.stringify(body).matchAll(
        /"type":"text","value":("(?:[^"\\]|\\.)*")/g,
      )
      expect([...texts].map(([, text]) => JSON.parse(text!)).join('')).toBe(
        '\na\n\nb\n',
      )
    })

    it('becomes the code of the file inside :::details', async () => {
      const body = await parseBody(`:::details\n${GITHUB_FILE_URL}\n:::`, {
        loadGitHubCode: loadCode,
      })

      expect(JSON.stringify(body)).toContain('"tag":"zenn-embed-git-hub"')
    })

    it('becomes a card and logs the reason when the file is not available', async () => {
      await expectSameAsDirective(
        GITHUB_FILE_URL,
        `@[card](${GITHUB_FILE_URL})`,
        'zenn-embed-card',
      )

      expect(console.warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(/README\.md .*status 404/),
      )
    })

    it.each([
      ['another URL', PAGE_URL],
      ['a file URL in a sentence', `詳しくは ${GITHUB_FILE_URL} を読む`],
      ['a file URL before a full-width period', `${GITHUB_FILE_URL}。`],
      ['a file URL in a list', `- ${GITHUB_FILE_URL}`],
      ['a file URL in @[card]', `@[card](${GITHUB_FILE_URL})`],
      ['a file URL in angle brackets', `<${GITHUB_FILE_URL}>`],
    ])('is not loaded for %s', async (_, markdown) => {
      const loadGitHubCode = vi.fn(loadCode)

      await parseBody(markdown, { loadGitHubCode })

      expect(loadGitHubCode).not.toHaveBeenCalled()
    })
  })

  describe('a URL-only paragraph inside :::details', () => {
    it.each([
      ['without a title', (line: string) => `:::details\n${line}\n:::`],
      ['with a title', (line: string) => `:::details タイトル\n${line}\n:::`],
      [
        'with blank lines',
        (line: string) => `:::details タイトル\n\nあ\n\n${line}\n\n:::`,
      ],
      [
        'nested in another :::details',
        (line: string) => `::::details\n:::details\n${line}\n:::\n::::`,
      ],
    ])('becomes a card %s', async (_, wrap) => {
      await expectSameAsDirective(
        wrap(PAGE_URL),
        wrap(`@[card](${PAGE_URL})`),
        'zenn-embed-card',
      )
    })
  })

  describe('URLs that must stay links', () => {
    it.each([
      ['in a sentence', `詳しくは ${PAGE_URL} を読む`],
      [
        'before a sentence without a space',
        `${PAGE_URL}を参照してください。`,
      ],
      ['ending with _ before a sentence', `${PAGE_URL}a_ を読む`],
      ['ending with _ before a full-width period', `${PAGE_URL}a_。`],
      ['ending with _ before a period', `${PAGE_URL}a_.`],
      ['ending with _ on a line before a sentence', `${PAGE_URL}a_\nあ`],
      ['before bold text', `${PAGE_URL} **_**`],
      ['in angle brackets before _', `<${PAGE_URL}>_`],
      ['as a link target before _', `[文字](${PAGE_URL})_`],
      ['before a full-width period', `${PAGE_URL}。`],
      ['before full-width parentheses', `${PAGE_URL}（公式）`],
      ['before another URL and a comma', `${PAGE_URL}、${PAGE_URL}`],
      ['on a line after a sentence', `あ\n${PAGE_URL}`],
      ['on a line before a sentence', `${PAGE_URL}\nあ`],
      ['on two consecutive lines', `${PAGE_URL}\n${PAGE_URL}`],
      ['in a bullet list', `- ${PAGE_URL}`],
      ['in a loose bullet list', `- あ\n\n  ${PAGE_URL}`],
      ['in a numbered list', `1. ${PAGE_URL}`],
      ['in a task list', `- [ ] ${PAGE_URL}`],
      ['in a table', `| a |\n| - |\n| ${PAGE_URL} |`],
      ['in a blockquote', `> ${PAGE_URL}`],
      ['in :::message', `:::message\n${PAGE_URL}\n:::`],
      ['in :::message alert', `:::message alert\n\n${PAGE_URL}\n\n:::`],
      [
        'in a list in :::details',
        `:::details タイトル\n\n- あ\n\n  ${PAGE_URL}\n\n:::`,
      ],
      ['in a footnote', `あ[^1]\n\n[^1]: ${PAGE_URL}`],
      ['in a heading', `## ${PAGE_URL}`],
      ['in bold text', `**${PAGE_URL}**`],
      ['in angle brackets', `<${PAGE_URL}>`],
      ['as a link target', `[文字](${PAGE_URL})`],
      ['as both a link text and its target', `[${PAGE_URL}](${PAGE_URL})`],
      ['without a scheme', 'www.example.com'],
      ['of an email address', 'user@example.com'],
    ])('leaves a URL %s as it is', async (_, markdown) => {
      await expectToStayLink(markdown)
    })

    it.each([
      ['with a port that a card rejects', 'http://localhost:3000/'],
      ['one character longer than a card accepts', `${LONGEST_CARD_URL}a`],
      ['that is too long only with the last _', `${LONGEST_CARD_URL}_`],
    ])('leaves a URL %s as it is instead of failing', async (_, url) => {
      await expectToStayLink(url)
    })
  })

  it('leaves a URL in a code block as it is', async () => {
    await expectUnchanged(`\`\`\`\n${PAGE_URL}\n\`\`\``)
  })

  it.each([
    ['@[card]', `@[card](${PAGE_URL})`],
    ['@[tweet]', '@[tweet](https://x.com/jack/status/20)'],
    ['@[youtube]', `@[youtube](${VIDEO_ID})`],
  ])('does not change %s', async (_, markdown) => {
    await expectUnchanged(markdown)
  })
})
