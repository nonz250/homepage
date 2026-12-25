import type { Root } from 'mdast'
import {
  createGithubAlertError,
  findGithubAlerts,
  takeGithubAlertContent,
  type GithubAlert,
  type GithubAlertKind,
} from '../../../../frontend/utils/markdown/githubAlert'

const NOTE_OPENERS = {
  note: ':::note info',
  tip: ':::note info',
  important: ':::note info',
  warning: ':::note warn',
  caution: ':::note alert',
} as const satisfies Record<GithubAlertKind, string>

const NOTE_END = ':::'
const CONTAINER_LINE_PATTERN = /^[ \t]*:::/
const REPLACED_NODE_COUNT = 1

/**
 * `> [!NOTE]` の囲みを、Qiita の `:::note info` などに変える mdast transform。
 *
 * 副作用: Root の children を in-place で置換する。
 */
export function transformAlert(tree: Root, source: string): void {
  for (const alert of findGithubAlerts(tree, source)) {
    rejectContainerLine(alert)
    tree.children.splice(
      tree.children.indexOf(alert.blockquote),
      REPLACED_NODE_COUNT,
      { type: 'html', value: NOTE_OPENERS[alert.kind] },
      ...takeGithubAlertContent(alert, source),
      { type: 'html', value: NOTE_END },
    )
  }
}

/**
 * Zenn と違い、Qiita では外側の `:` を増やしても、コードブロックの中も含めた最初の
 * `:::` の行で囲みが閉じる。
 */
function rejectContainerLine({ lines }: GithubAlert): void {
  const line = lines.find(({ text }) => CONTAINER_LINE_PATTERN.test(text))
  if (line !== undefined) {
    throw createGithubAlertError(
      line.lineNumber,
      'Qiita では、囲みの中で行の先頭に ::: を書けません。::: の部分を囲みの外に出すか、原稿の qiita を false にします。',
    )
  }
}
