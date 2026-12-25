import {
  findGithubAlerts,
  type GithubAlert,
  type GithubAlertKind,
} from '../../../frontend/utils/markdown/githubAlert'
import { createArticleParser } from './createArticleParser'

const MESSAGE_OPENERS = {
  note: 'message',
  tip: 'message',
  important: 'message',
  warning: 'message alert',
  caution: 'message alert',
} as const satisfies Record<GithubAlertKind, string>

const COLON = ':'
const MIN_FENCE_SIZE = 3
const OUTER_FENCE_EXTRA_SIZE = 1
const LEADING_COLONS_PATTERN = /^[ \t]*(?<colons>:*)/
const LINE_ENDING_PATTERN = /\r\n|\r|\n/

/**
 * `> [!NOTE]` の囲みを `:::message` に変えた本文を返す。
 *
 * 構文木から本文を書き出し直さない。囲み以外の書き方も変わるため、囲みの範囲の
 * 文字だけを置き換える。
 */
export function convertAlertForZenn(body: string): string {
  let converted = ''
  let restStart = 0
  for (const alert of findGithubAlerts(createArticleParser().parse(body), body)) {
    const { start, end } = alert.blockquote.position ?? {}
    if (start?.offset === undefined || end?.offset === undefined) {
      throw new Error('[convertAlertForZenn] 位置の情報がありません。')
    }
    const written = body.slice(start.offset, end.offset)
    converted += body.slice(restStart, start.offset) + toMessage(alert, written)
    restStart = end.offset
  }
  return converted + body.slice(restStart)
}

function toMessage({ kind, lines }: GithubAlert, written: string): string {
  const contents = lines.map(({ text }) => text)
  const fence = COLON.repeat(selectFenceSize(contents))
  const [lineEnding] = written.match(LINE_ENDING_PATTERN) ?? []
  return [`${fence}${MESSAGE_OPENERS[kind]}`, ...contents, fence].join(lineEnding)
}

/**
 * コードブロックの中の行も数える。Zenn は、コードブロックの中でも `:::` だけの行で
 * 囲みを閉じるため。
 */
function selectFenceSize(contents: readonly string[]): number {
  const sizes = contents.map(
    (line) =>
      (line.match(LEADING_COLONS_PATTERN)?.groups?.colons ?? '').length +
      OUTER_FENCE_EXTRA_SIZE,
  )
  return Math.max(MIN_FENCE_SIZE, ...sizes)
}
