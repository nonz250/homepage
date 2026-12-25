/**
 * URL だけの段落を、`@[tweet](URL)`・`@[youtube](URL)`・`@[card](URL)` と
 * 書いたときと同じ構文木に書き換える remark プラグイン。
 *
 * 部品への変換は行わない。URL の検査と OGP の取得を `@[ ]` のプラグインに
 * 任せ、`@[ ]` で書いたときと表示が違わないようにするため。
 */
import type { Link, Paragraph, Parent, Root, RootContent } from 'mdast'
import type { VFile } from 'vfile'
import { ZENN_DETAILS_TAG } from '../../constants/zenn-mdc'
import { isYouTubeVideoUrl } from './remarkZennEmbed'
import { validateCardUrl, validateTweetUrl } from './validateEmbedId'

const URL_SCHEME_PATTERN = /^https?:\/\//i
const NON_ASCII_PUNCTUATION_PATTERN = /(?![!-~])\p{P}/u
const UNDERSCORES_PATTERN = /^_+$/

type EmbedName = 'tweet' | 'youtube' | 'card'

export default function remarkZennBareUrl() {
  return (tree: Root, file: VFile): void => {
    rewriteBareUrls(tree, String(file.value))
  }
}

function rewriteBareUrls(parent: Parent, source: string): void {
  for (const child of parent.children as RootContent[]) {
    if (child.type === 'paragraph') {
      rewriteBareUrl(child, source)
      continue
    }
    // 引用と `:::message` の中はたどらない。Zenn でもカードにならないため。
    if (child.type === 'containerComponent' && child.name === ZENN_DETAILS_TAG) {
      rewriteBareUrls(child, source)
    }
  }
}

function rewriteBareUrl(paragraph: Paragraph, source: string): void {
  const link = findBareUrl(paragraph, source)
  if (link === null) {
    return
  }
  const name = selectEmbedName(link.url)
  if (name === null) {
    return
  }
  paragraph.children = [
    { type: 'text', value: '@' },
    { ...link, children: [{ type: 'text', value: name }] },
  ]
}

function findBareUrl(paragraph: Paragraph, source: string): Link | null {
  const [link, trailing, ...rest] = paragraph.children
  if (link?.type !== 'link' || rest.length > 0 || !startsWithUrl(link, source)) {
    return null
  }
  if (trailing === undefined) {
    return link
  }
  // GFM の自動リンクは、URL の末尾の `_` を URL に含めない。YouTube の動画 ID は
  // `_` で終わることがあるので、URL に戻す。
  return trailing.type === 'text' && UNDERSCORES_PATTERN.test(trailing.value)
    ? { ...link, url: `${link.url}${trailing.value}` }
    : null
}

/**
 * 構文木の形だけでは判定しない。`<https://…>` と `[URL](URL)` だけの段落も、
 * URL だけの段落と同じ形になるため。
 */
function startsWithUrl(link: Link, source: string): boolean {
  const start = link.position?.start.offset
  return start !== undefined && URL_SCHEME_PATTERN.test(source.slice(start))
}

function selectEmbedName(url: string): EmbedName | null {
  // GFM の自動リンクは「、」や「。」で終わらず、後ろに続く文まで URL に含める。
  // カードにすると文が読めなくなるため、Zenn と同じくリンクのまま残す。
  if (NON_ASCII_PUNCTUATION_PATTERN.test(url)) {
    return null
  }
  if (validateTweetUrl(url).valid) {
    return 'tweet'
  }
  if (isYouTubeVideoUrl(url)) {
    return 'youtube'
  }
  // カードで使えない URL は、今までどおりビルドが成功するようにリンクのまま残す。
  return validateCardUrl(url).valid ? 'card' : null
}
