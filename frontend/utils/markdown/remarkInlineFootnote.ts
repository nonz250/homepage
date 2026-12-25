/**
 * 文の中に `^[内容]` と書いた脚注を、`[^1]` と同じ構文木に変える remark
 * プラグイン。番号とリンクは、`[^1]` と同じ処理が付ける。
 */
import type { Root } from 'mdast'
import type { Processor } from 'unified'
import { SKIP, visit } from 'unist-util-visit'
import type { VFile } from 'vfile'
import { countFrontmatterRemainder } from './countFrontmatterRemainder'
import {
  addInlineFootnoteSyntax,
  createFootnoteNamer,
  takeInlineFootnoteContent,
} from './inlineFootnote'

export default function remarkInlineFootnote(this: Processor) {
  addInlineFootnoteSyntax(this.data())

  return (tree: Root, file: VFile): void => {
    const source = String(file)
    const nextName = createFootnoteNamer(source)
    const extraLineCount = countFrontmatterRemainder(source)
    // 入れ子の脚注は、末尾に足した内容を同じ走査がたどるときに変換する。
    visit(tree, 'inlineFootnote', (footnote, index, parent) => {
      if (parent === undefined || index === undefined) {
        return
      }
      const content = takeInlineFootnoteContent(footnote, extraLineCount)
      const name = nextName()
      parent.children[index] = {
        type: 'footnoteReference',
        identifier: name,
        label: name,
        position: footnote.position,
      }
      tree.children.push({
        type: 'footnoteDefinition',
        identifier: name,
        label: name,
        children: [{ type: 'paragraph', children: content }],
      })
      return SKIP
    })
  }
}
