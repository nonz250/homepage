/**
 * Zenn の書き方の言語指定を、言語名、ファイル名、差分かどうかに分ける remark
 * プラグイン。ファイル名があれば `ZennCodeBlock` で包む。言語の別の名前は、
 * 色分けできる名前に直す。
 */
import { SKIP, visit } from 'unist-util-visit'
import type { Code, Parent, Root } from 'mdast'
import { normalizeCodeLanguage } from '../../constants/codeLanguages'
import { ZENN_CODE_BLOCK_TAG } from '../../constants/zenn-mdc'
import { FILENAME_SEPARATOR, parseCodeFenceInfo } from './parseCodeFenceInfo'
import { DIFF_META } from './shikiDiffLines'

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

const PLAIN_TEXT_LANGUAGE = 'text'

// 言語が無いか text だと @nuxtjs/mdc が色分けの処理を飛ばし、行の要素が作られない。
const PLAIN_DIFF_LANGUAGE = 'diff'

export default function remarkZennCodeBlock() {
  return (tree: Root): void => {
    visit(tree, 'code', (node: Code, index, parent) => {
      const info = [node.lang, node.meta].filter(Boolean).join(' ')
      const { language: name, filename, isDiff } = parseCodeFenceInfo(info)
      if (!isDiff && !info.includes(FILENAME_SEPARATOR)) {
        node.lang = node.lang && normalizeCodeLanguage(node.lang)
        return
      }
      const language = name && normalizeCodeLanguage(name)
      node.lang = isDiff ? toDiffLanguage(language) : language
      node.meta = isDiff ? DIFF_META : null
      if (filename === null || parent === undefined || index === undefined) {
        return
      }
      parent.children[index] = wrapWithFilename(node, filename)
      return SKIP
    })
  }
}

function toDiffLanguage(language: string | null): string {
  return language === null || language === PLAIN_TEXT_LANGUAGE
    ? PLAIN_DIFF_LANGUAGE
    : language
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
