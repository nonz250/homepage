/**
 * URL だけの段落を、埋め込みとリンクカードに変える remark プラグイン。
 *
 * GitHub のファイルの URL は、中身を取得して `ZennEmbedGitHub` に変換する。
 * ほかの URL は、`@[tweet](URL)`・`@[youtube](URL)`・`@[card](URL)` と書いた
 * ときと同じ構文木に書き換えるだけで、部品への変換は行わない。URL の検査と
 * OGP の取得を `@[ ]` のプラグインに任せ、`@[ ]` で書いたときと表示が違わない
 * ようにするため。
 */
import type { Element, Text } from 'hast'
import type { Link, Paragraph, Parent, Root, RootContent } from 'mdast'
import type { Node } from 'unist'
import type { VFile } from 'vfile'
import { ZENN_DETAILS_TAG, ZENN_EMBED_GITHUB_TAG } from '../../constants/zenn-mdc'
import type { LoadGitHubCodeFn } from '../github/loadGitHubCode'
import { parseGitHubFileUrl, type GitHubFile } from '../github/parseGitHubFileUrl'
import { isYouTubeVideoUrl } from './remarkZennEmbed'
import { validateCardUrl, validateTweetUrl } from './validateEmbedId'

const URL_SCHEME_PATTERN = /^https?:\/\//i
const NON_ASCII_PUNCTUATION_PATTERN = /(?![!-~])\p{P}/u
const UNDERSCORES_PATTERN = /^_+$/

type EmbedName = 'tweet' | 'youtube' | 'card'

interface ContainerComponentNode extends Parent {
  type: 'containerComponent'
  name: string
  attributes?: Record<string, string>
  fmAttributes?: Record<string, unknown>
}

interface GitHubCodeNode extends Node {
  type: 'githubCode'
  data: { hName: 'pre'; hChildren: [Text, Element] }
}

declare module 'mdast' {
  interface RootContentMap {
    githubCode: GitHubCodeNode
  }
}

export interface RemarkZennBareUrlDeps {
  /**
   * GitHub のファイルを取得する関数。取得と色分けの処理を直接 import しない。
   * このファイルは、ブラウザ用のビルドの対象にも入るため。
   */
  readonly loadGitHubCode: LoadGitHubCodeFn
}

export default function remarkZennBareUrl(deps: RemarkZennBareUrlDeps) {
  return async (tree: Root, file: VFile): Promise<void> => {
    await rewriteBareUrls(tree, String(file.value), deps)
  }
}

async function rewriteBareUrls(
  parent: Parent,
  source: string,
  deps: RemarkZennBareUrlDeps,
): Promise<void> {
  const children = parent.children as RootContent[]
  for (const [index, child] of children.entries()) {
    if (child.type === 'paragraph') {
      const link = findBareUrl(child, source)
      if (link !== null) {
        children[index] = await convertBareUrl(child, link, deps)
      }
      continue
    }
    // 引用と `:::message` の中はたどらない。Zenn でもカードにならないため。
    if (child.type === 'containerComponent' && child.name === ZENN_DETAILS_TAG) {
      await rewriteBareUrls(child, source, deps)
    }
  }
}

async function convertBareUrl(
  paragraph: Paragraph,
  link: Link,
  deps: RemarkZennBareUrlDeps,
): Promise<RootContent> {
  // GFM の自動リンクは「、」や「。」で終わらず、後ろに続く文まで URL に含める。
  // カードにすると文が読めなくなるため、Zenn と同じくリンクのまま残す。
  if (NON_ASCII_PUNCTUATION_PATTERN.test(link.url)) {
    return paragraph
  }
  const githubFile = parseGitHubFileUrl(link.url)
  if (githubFile !== null) {
    const result = await deps.loadGitHubCode(githubFile)
    if (result.ok) {
      return createGitHubEmbed(link.url, githubFile, result.code)
    }
    console.warn(
      `[remarkZennBareUrl] GitHub のファイルのコードを表示できないので、リンクカードにします。URL は ${link.url} 、理由は ${result.reason} です。`,
    )
  }
  const name = selectEmbedName(link.url)
  if (name === null) {
    return paragraph
  }
  return {
    ...paragraph,
    children: [
      { type: 'text', value: '@' },
      { ...link, children: [{ type: 'text', value: name }] },
    ],
  }
}

function createGitHubEmbed(
  url: string,
  file: GitHubFile,
  code: Element,
): ContainerComponentNode {
  const attributes = {
    repository: file.repository,
    filename: file.filename,
    url,
    ...(typeof file.lines === 'string'
      ? {}
      : {
          'start-line': String(file.lines.start),
          'end-line': String(file.lines.end),
        }),
  }
  return {
    type: 'containerComponent',
    name: ZENN_EMBED_GITHUB_TAG,
    attributes,
    // 部品のノードに hChildren を付けても、@nuxtjs/mdc は無視する。
    children: [
      {
        type: 'githubCode',
        data: {
          hName: 'pre',
          // HTML では <pre> の直後の改行が捨てられる。先に捨てられる改行を入れないと、
          // コードが空行で始まるときに、その空行の改行が無くなる。
          hChildren: [{ type: 'text', value: '\n' }, code],
        },
      },
    ],
    data: {
      hName: ZENN_EMBED_GITHUB_TAG,
      hProperties: { ...attributes },
    },
  }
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
  if (validateTweetUrl(url).valid) {
    return 'tweet'
  }
  if (isYouTubeVideoUrl(url)) {
    return 'youtube'
  }
  // カードで使えない URL は、今までどおりビルドが成功するようにリンクのまま残す。
  return validateCardUrl(url).valid ? 'card' : null
}
