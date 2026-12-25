/**
 * Zenn の書き方でファイル名を付けたコードブロックを、`ZennCodeBlock` で包む
 * remark プラグイン。
 */
import { SKIP, visit } from 'unist-util-visit'
import type { Code, Parent, Root } from 'mdast'
import { ZENN_CODE_BLOCK_TAG } from '../../constants/zenn-mdc'
import { FILENAME_SEPARATOR, parseCodeFenceInfo } from './parseCodeFenceInfo'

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

export default function remarkZennCodeBlock() {
  return (tree: Root): void => {
    visit(tree, 'code', (node: Code, index, parent) => {
      const info = [node.lang, node.meta].filter(Boolean).join(' ')
      const { language, filename, isDiff } = parseCodeFenceInfo(info)
      if (isDiff || !info.includes(FILENAME_SEPARATOR)) {
        return
      }
      node.lang = language
      node.meta = null
      if (filename === null || parent === undefined || index === undefined) {
        return
      }
      parent.children[index] = wrapWithFilename(node, filename)
      return SKIP
    })
  }
}

/**
 * `js [fooBar.js]` という Nuxt Content の書き方には変えない。ファイル名に
 * `{ }` があると、強調する行の指定と読まれるため。
 */
function wrapWithFilename(
  code: Code,
  filename: string,
): ContainerComponentNode {
  const attributes = { filename }
  return {
    type: 'containerComponent',
    name: ZENN_CODE_BLOCK_TAG,
    attributes,
    children: [code],
    data: {
      hName: ZENN_CODE_BLOCK_TAG,
      hProperties: { ...attributes },
    },
  }
}
