/**
 * Zenn の ` ```html-embed ` のコードブロックを、`ZennHtmlEmbed` MDC コンポーネントの
 * `containerComponent` mdast ノードに書き換える remark プラグイン。
 *
 * ほかの言語名のコードブロックは変えない。
 */
import { visit } from 'unist-util-visit'
import type { Code, Parent, Root } from 'mdast'
import { HTML_EMBED_CODE_LANGUAGE } from '../../constants/zenn-embed'
import { ZENN_HTML_EMBED_TAG } from '../../constants/zenn-mdc'
import { buildHtmlEmbedDocument } from './buildHtmlEmbedDocument'

export const INVALID_HTML_EMBED_ERROR_PREFIX = '[remarkZennHtmlEmbed]'

interface ContainerComponentNode extends Parent {
  type: 'containerComponent'
  name: string
  attributes?: Record<string, string>
  fmAttributes?: Record<string, unknown>
}

declare module 'mdast' {
  interface RootContentMap {
    containerComponent: ContainerComponentNode
  }
}

export default function remarkZennHtmlEmbed() {
  return (tree: Root): void => {
    visit(tree, 'code', (node: Code, index, parent) => {
      if (!isHtmlEmbed(node) || parent === undefined || index === undefined) {
        return
      }
      const children = parent.children
      children[index] = buildHtmlEmbedContainer(node) as typeof children[number]
    })
  }
}

/**
 * Zenn と同じ規則で判定する。大文字と小文字を区別せず、`html-embed:名前` と
 * `diff html-embed` も含む。
 */
function isHtmlEmbed(node: Code): boolean {
  const info = `${node.lang ?? ''} ${node.meta ?? ''}`
  const [languages = ''] = info.split(':')
  const language = languages
    .split(' ')
    .find((name) => name !== '' && name !== 'diff')
  return language?.toLowerCase() === HTML_EMBED_CODE_LANGUAGE
}

function buildHtmlEmbedContainer(node: Code): ContainerComponentNode {
  // 属性の名前を srcdoc にすると、MDC が安全のために取り除く。
  const attributes = { html: buildDocument(node) }
  return {
    type: 'containerComponent',
    name: ZENN_HTML_EMBED_TAG,
    attributes,
    children: [],
    data: {
      hName: ZENN_HTML_EMBED_TAG,
      hProperties: { ...attributes },
    },
  }
}

function buildDocument(node: Code): string {
  try {
    return buildHtmlEmbedDocument(node.value)
  }
  catch (error) {
    const line = node.position?.start.line ?? 'unknown'
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `${INVALID_HTML_EMBED_ERROR_PREFIX} 本文の ${line} 行目の ${HTML_EMBED_CODE_LANGUAGE} を表示できません。${reason}`,
    )
  }
}
