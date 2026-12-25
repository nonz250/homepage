/**
 * 脚注の見出しを、日本語の「脚注」に変える rehype プラグイン。
 *
 * `remark-rehype` の `footnoteLabel` では変えられない。`@nuxt/content` は
 * `remark-rehype` の設定を外から受け取らないため。
 */
import type { Root } from 'hast'
import { EXIT, visit } from 'unist-util-visit'

const FOOTNOTE_LABEL_ID = 'footnote-label'
const FOOTNOTE_LABEL_TEXT = '脚注'
const FOOTNOTE_LABEL_CLASS = 'footnotes-title'

export default function rehypeFootnoteLabel() {
  return (tree: Root): void => {
    visit(tree, 'element', (element) => {
      if (element.properties.id !== FOOTNOTE_LABEL_ID) {
        return
      }
      // h2 のままにすると、本文の見出しと同じ大きさと線が付き、目次にも入る。
      element.tagName = 'p'
      element.properties.className = [FOOTNOTE_LABEL_CLASS]
      element.children = [{ type: 'text', value: FOOTNOTE_LABEL_TEXT }]
      return EXIT
    })
  }
}
