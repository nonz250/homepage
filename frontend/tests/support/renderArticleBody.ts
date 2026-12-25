import { h, type Component, type VNode } from 'vue'
import ProseImg from '../../components/content/ProseImg.vue'
import ZennDetails from '../../components/content/ZennDetails.vue'
import ZennEmbedCard from '../../components/content/ZennEmbedCard.vue'
import ZennMermaid from '../../components/content/ZennMermaid.vue'
import type { parseArticleMarkdown } from './parseArticleMarkdown'

type ParsedBody = Awaited<ReturnType<typeof parseArticleMarkdown>>['body']
type ParsedNode = ParsedBody['children'][number]

const COMPONENTS: Readonly<Record<string, Component>> = {
  img: ProseImg,
  'zenn-details': ZennDetails,
  'zenn-embed-card': ZennEmbedCard,
  'zenn-mermaid': ZennMermaid,
}

function renderNodes(nodes: readonly ParsedNode[]): (VNode | string)[] {
  return nodes.flatMap<VNode | string>((node) => {
    if (node.type === 'text') {
      return [node.value]
    }
    if (node.type !== 'element') {
      return []
    }
    const { className, ...props } = node.props ?? {}
    return [
      h(
        COMPONENTS[node.tag] ?? node.tag,
        { ...props, class: className },
        { default: () => renderNodes(node.children) },
      ),
    ]
  })
}

/**
 * 解析した記事の本文を、拡大に関わる部品を使って描画する。
 *
 * Nuxt Content の `ContentRenderer` は Nuxt の外では動かないので、要素と部品の
 * 対応をここにも書く。
 */
export function renderArticleBody(body: ParsedBody): VNode {
  return h('div', renderNodes(body.children))
}
