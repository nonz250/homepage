import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import rehypeAssertNoZennLeftovers from '../../utils/markdown/rehypeAssertNoZennLeftovers'
import rehypeFootnoteLabel from '../../utils/markdown/rehypeFootnoteLabel'
import remarkGithubAlert from '../../utils/markdown/remarkGithubAlert'
import remarkImageCaption from '../../utils/markdown/remarkImageCaption'
import remarkInlineFootnote from '../../utils/markdown/remarkInlineFootnote'
import remarkLineBreak from '../../utils/markdown/remarkLineBreak'
import remarkZennBareUrl from '../../utils/markdown/remarkZennBareUrl'
import remarkZennCard, {
  type FetchOgpFn,
} from '../../utils/markdown/remarkZennCard'
import remarkZennCodeBlock from '../../utils/markdown/remarkZennCodeBlock'
import remarkZennContainer from '../../utils/markdown/remarkZennContainer'
import remarkZennEmbed from '../../utils/markdown/remarkZennEmbed'
import remarkZennGist from '../../utils/markdown/remarkZennGist'
import remarkZennHtmlEmbed from '../../utils/markdown/remarkZennHtmlEmbed'
import remarkZennImage from '../../utils/markdown/remarkZennImage'
import remarkZennMermaid from '../../utils/markdown/remarkZennMermaid'
import remarkZennTweet from '../../utils/markdown/remarkZennTweet'

const failToFetchOgp: FetchOgpFn = async (url) => ({
  ok: false,
  url,
  reason: 'no_network_fetch',
})

/**
 * サイトのパーサーに、`nuxt.config.ts` と同じ順でプラグインを渡して解析する。
 *
 * `nuxt.config.ts` は Nuxt の外では読み込めないので、プラグインの並びを
 * ここにも書く。
 */
export function parseArticleMarkdown(
  markdown: string,
  { convertsLineBreaks = true } = {},
) {
  return parseMarkdown(markdown, {
    remark: {
      plugins: {
        'remark-inline-footnote': { instance: remarkInlineFootnote },
        'remark-github-alert': { instance: remarkGithubAlert },
        'remark-zenn-container': { instance: remarkZennContainer },
        'remark-zenn-bare-url': { instance: remarkZennBareUrl },
        'remark-zenn-embed': { instance: remarkZennEmbed },
        'remark-zenn-card': {
          instance: remarkZennCard,
          options: { fetchOgp: failToFetchOgp },
        },
        'remark-zenn-tweet': { instance: remarkZennTweet },
        'remark-zenn-gist': { instance: remarkZennGist },
        'remark-zenn-html-embed': { instance: remarkZennHtmlEmbed },
        'remark-zenn-mermaid': { instance: remarkZennMermaid },
        'remark-zenn-code-block': { instance: remarkZennCodeBlock },
        'remark-zenn-image': { instance: remarkZennImage },
        'remark-image-caption': { instance: remarkImageCaption },
        'remark-math': { instance: remarkMath },
        ...(convertsLineBreaks
          ? { 'remark-line-break': { instance: remarkLineBreak } }
          : {}),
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
}
