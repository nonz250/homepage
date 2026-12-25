import type { Root, Text } from 'mdast'
import { SKIP, visit } from 'unist-util-visit'
import { parseImageSize } from '../../../../frontend/utils/markdown/parseImageSize'

const REPLACED_NODE_COUNT = 1

/**
 * `![代替テキスト](URL =250x)` と書いた text を、幅を持つ image ノードに変える。
 *
 * 副作用: 親ノードの children を in-place で置換する。
 */
export function transformImageSize(tree: Root): void {
  visit(tree, 'text', (node: Text, index, parent) => {
    if (parent === undefined || index === undefined) {
      return
    }
    const replacement = parseImageSize(node.value)
    // 画像の無い text まで作り直すと、原稿での位置が消える。transformBareUrl が
    // 位置を使うので、元のノードを残す。
    if (replacement.every(({ type }) => type === 'text')) {
      return
    }
    // transformInlineFootnote が、脚注の先頭の text の開始位置から原稿を読む。
    // 終わりは画像の後ろまで含むが、終わりを使う transformBareUrl は、画像の
    // ある段落を対象にしない。
    const [first] = replacement
    if (first?.type === 'text') {
      first.position = node.position
    }
    parent.children.splice(index, REPLACED_NODE_COUNT, ...replacement)
    return [SKIP, index + replacement.length]
  })
}
