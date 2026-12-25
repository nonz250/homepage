/**
 * GitHub と同じ `> [!NOTE]` の囲みを、`:::message` と同じ構文木に変える remark
 * プラグイン。
 */
import type { Root } from 'mdast'
import type { VFile } from 'vfile'
import { ZENN_MESSAGE_TAG } from '../../constants/zenn-mdc'
import { countFrontmatterRemainder } from './countFrontmatterRemainder'
import {
  findGithubAlerts,
  takeGithubAlertContent,
  type GithubAlertKind,
} from './githubAlert'

const MESSAGE_TYPES = {
  note: 'info',
  tip: 'info',
  important: 'info',
  warning: 'alert',
  caution: 'alert',
} as const satisfies Record<GithubAlertKind, string>

export default function remarkGithubAlert() {
  return (tree: Root, file: VFile): void => {
    const source = String(file)
    for (const alert of findGithubAlerts(
      tree,
      source,
      countFrontmatterRemainder(source),
    )) {
      const attributes = { type: MESSAGE_TYPES[alert.kind] }
      tree.children[tree.children.indexOf(alert.blockquote)] = {
        type: 'containerComponent',
        name: ZENN_MESSAGE_TAG,
        attributes,
        children: takeGithubAlertContent(alert, source),
        data: { hName: ZENN_MESSAGE_TAG, hProperties: { ...attributes } },
      }
    }
  }
}
