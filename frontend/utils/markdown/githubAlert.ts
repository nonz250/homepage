/**
 * GitHub と同じ `> [!NOTE]` の囲みを、引用の中から探す。
 *
 * サイトと記事の生成の両方から読み込む。記事の生成は `frontend/node_modules` の
 * 無い環境でも動かすため、型以外を import しない。
 */
import type { Blockquote, Nodes, Paragraph, Root, RootContent } from 'mdast'
import type { Point } from 'unist'

const KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const

export type GithubAlertKind = (typeof KINDS)[number]

export interface GithubAlertLine {
  /** 引用の記号を外した行 */
  readonly text: string
  /** 1 から数えた、`source` の中の行番号 */
  readonly lineNumber: number
}

export interface GithubAlert {
  readonly kind: GithubAlertKind
  readonly blockquote: Blockquote
  /** `[!NOTE]` の行と、内容の前後の空の行を除いた行 */
  readonly lines: readonly GithubAlertLine[]
}

const MARKER_PATTERN = new RegExp(
  `^\\[!(?<kind>${KINDS.join('|')})\\](?<rest>.*)`,
  'i',
)
const LINE_ENDING_PATTERN = /\r\n|\r|\n/
const MARKER_LINE_PATTERN = /^[^\r\n]*(?:\r\n|\r|\n)/
const QUOTE_PREFIX_PATTERN = /^[ \t]*>?[ \t]*/
const QUOTED_LINE_PATTERN = /^(?<indent> {0,3})>(?<separator>[ \t]?)(?<text>.*)$/
const CONTAINER_LINE_PATTERN = /^ {0,3}:{3,}[ \t]*(?<name>[^\s:].*)?$/

/** 文のすぐ下の行に書くと、段落の続きとして読まれる書き方 */
const UNREADABLE_BELOW_TEXT_PATTERN =
  /^(?: {4}| {0,3}\t| {0,3}(?!0*1[.)])\d{1,9}[.)][ \t]| {0,3}\[[^\]]+\]:)/

const NON_BLANK_PATTERN = /\S/
const HTML_COMMENT_START = '<!--'
const TAB = '\t'
const SPACE = ' '
const TAB_SIZE = 4
const QUOTE_MARKER_SIZE = 1
const SEPARATOR_SIZE = 1
const FIRST_LINE_NUMBER = 1
const FIRST_COLUMN = 1
const NEXT_LINE_STEP = 1

/**
 * 囲みとして書かれた引用を、原稿の順に返す。`[!NOTE]` で始まるのに囲みに
 * できない引用があれば throw する。
 *
 * `extraLineCount` は、解析した文章の先頭にある、原稿の本文に含まれない行の数。
 */
export function findGithubAlerts(
  tree: Root,
  source: string,
  extraLineCount = 0,
): GithubAlert[] {
  const alerts: GithubAlert[] = []
  const sourceLines = source.split(LINE_ENDING_PATTERN)
  walk(tree, (node, parent) => {
    if (node.type !== 'blockquote') {
      return
    }
    const marker = readMarker(node, source)
    if (marker === undefined) {
      return
    }
    const fail = (reason: string): never => {
      throw createGithubAlertError(marker.lineNumber, reason, extraLineCount)
    }
    if (marker.rest.trim() !== '') {
      fail('[!NOTE] などの種類と同じ行に、文は書けません。次の行に「> 」を付けて書きます。')
    }
    if (
      parent !== tree ||
      isInsideContainer(tree, sourceLines, marker.lineNumber)
    ) {
      fail(
        '[!NOTE] などの囲みは、箇条書き、引用、脚注、::: の記法、ほかの囲みの中には書けません。外に出して書きます。',
      )
    }
    if (marker.block.type !== 'paragraph') {
      fail(
        '[!NOTE] などの種類の行が、次の行と合わせて見出しか表になっています。種類の行の下に「>」だけの行を入れます。',
      )
    }
    const lines = readContentLines(node, marker.lineNumber, sourceLines)
    if (lines.length === 0) {
      fail('[!NOTE] などの囲みに内容がありません。次の行に「> 」を付けて書きます。')
    }
    if (isUnreadableBelowMarker(marker, lines)) {
      fail(
        '[!NOTE] などの種類のすぐ下の行に、1 以外で始まる番号付きの箇条書き、字下げのコード、リンクの定義は書けません。種類の行の下に「>」だけの行を入れます。',
      )
    }
    alerts.push({ kind: marker.kind, blockquote: node, lines })
  })
  return alerts
}

/** `[!NOTE]` の行を取り除いた、囲みの内容を返す。 */
export function takeGithubAlertContent(
  { blockquote }: GithubAlert,
  source: string,
): RootContent[] {
  const [first, ...rest] = blockquote.children
  if (first?.type !== 'paragraph') {
    return blockquote.children
  }
  const paragraph = removeMarkerLine(first, source)
  return paragraph.children.length === 0 ? rest : [paragraph, ...rest]
}

export function createGithubAlertError(
  lineNumber: number,
  reason: string,
  extraLineCount = 0,
): Error {
  return new Error(
    `[githubAlert] frontmatter を除いた本文の ${lineNumber - extraLineCount} 行目: ${reason}`,
  )
}

interface Marker {
  readonly kind: GithubAlertKind
  readonly rest: string
  readonly lineNumber: number
  readonly block: RootContent
}

/**
 * 構文木の文字ではなく原稿の文字で判定する。サイトのパーサーは `[!NOTE]` を
 * `span` の要素として読み、生成のパーサーは文字として読むため。
 */
function readMarker(
  { children: [block] }: Blockquote,
  source: string,
): Marker | undefined {
  const start = block?.position?.start
  if (block === undefined || start === undefined || block.type === 'code') {
    return undefined
  }
  const [line = ''] = source.slice(start.offset).split(LINE_ENDING_PATTERN)
  const { kind, rest = '' } = line.match(MARKER_PATTERN)?.groups ?? {}
  return kind === undefined
    ? undefined
    : {
        kind: kind.toLowerCase() as GithubAlertKind,
        rest,
        lineNumber: start.line,
        block,
      }
}

/**
 * そのまま変換すると、サイトと Qiita では文になり、`[!NOTE]` の行が `:::message` に
 * 変わる Zenn では箇条書きやコードブロックになる。
 */
function isUnreadableBelowMarker(
  { block, lineNumber }: Marker,
  [first]: readonly GithubAlertLine[],
): boolean {
  const continuesBelowMarker = block.position?.end.line !== lineNumber
  return (
    continuesBelowMarker &&
    first !== undefined &&
    UNREADABLE_BELOW_TEXT_PATTERN.test(first.text)
  )
}

/**
 * 構文木の親だけでは判定できない。生成のパーサーは `:::` を知らず、`:::details` の
 * 中の引用も記事の直下にあるように読むため。
 */
function isInsideContainer(
  tree: Root,
  sourceLines: readonly string[],
  lineNumber: number,
): boolean {
  const ignoredLines = collectIgnoredLines(tree, sourceLines)
  const openContainers: string[] = []
  for (const [index, line] of sourceLines.slice(0, lineNumber).entries()) {
    const container = line.match(CONTAINER_LINE_PATTERN)
    if (container === null || ignoredLines.has(index + FIRST_LINE_NUMBER)) {
      continue
    }
    if (container.groups?.name === undefined) {
      openContainers.pop()
    } else {
      openContainers.push(line)
    }
  }
  return openContainers.length > 0
}

/** `:::` があっても、記事の直下の記法の開始や終わりにはならない行を集める。 */
function collectIgnoredLines(
  tree: Root,
  sourceLines: readonly string[],
): ReadonlySet<number> {
  const ignoredLines = new Set<number>()
  walk(tree, (node) => {
    const { start, end } = node.position ?? {}
    if (start === undefined || end === undefined) {
      return
    }
    for (let lineNumber = start.line; lineNumber <= end.line; lineNumber += NEXT_LINE_STEP) {
      const line = sourceLines[lineNumber - FIRST_LINE_NUMBER] ?? ''
      if (isIgnoredLine(node, line, start)) {
        ignoredLines.add(lineNumber)
      }
    }
  })
  return ignoredLines
}

function isIgnoredLine(node: Nodes, line: string, start: Point): boolean {
  if (node.type === 'code') {
    return true
  }
  if (node.type === 'html') {
    // HTML のすぐ下に書いた閉じる `:::` は無視しない。生成のパーサーは、空行までの
    // 行をすべて HTML に含める。
    return (
      node.value.startsWith(HTML_COMMENT_START) ||
      line.match(CONTAINER_LINE_PATTERN)?.groups?.name !== undefined
    )
  }
  // 項目のすぐ下に字下げせずに書いた `:::` は、記事の直下の記法を閉じる。
  return node.type === 'list' && line.search(NON_BLANK_PATTERN) > start.column - FIRST_COLUMN
}

function readContentLines(
  { position }: Blockquote,
  markerLineNumber: number,
  sourceLines: readonly string[],
): GithubAlertLine[] {
  const lines = sourceLines
    .slice(markerLineNumber, position?.end.line)
    .map((line, index) => ({
      text: removeQuoteMarker(line),
      lineNumber: markerLineNumber + FIRST_LINE_NUMBER + index,
    }))
  const writtenLines = lines.filter(({ text }) => text.trim() !== '')
  const [first] = writtenLines
  const last = writtenLines.at(-1)
  return first === undefined || last === undefined
    ? []
    : lines.slice(lines.indexOf(first), last.lineNumber - markerLineNumber)
}

function removeQuoteMarker(line: string): string {
  const groups = line.match(QUOTED_LINE_PATTERN)?.groups
  if (groups === undefined) {
    return line
  }
  const { indent = '', separator, text = '' } = groups
  if (separator !== TAB) {
    return text
  }
  // 引用の記号に含まれるのは、タブの幅のうち 1 文字分だけである。タブごと消すと、
  // 残りの幅で字下げした内容が変わる。
  const tabWidth = TAB_SIZE - ((indent.length + QUOTE_MARKER_SIZE) % TAB_SIZE)
  return SPACE.repeat(tabWidth - SEPARATOR_SIZE) + text
}

function removeMarkerLine(paragraph: Paragraph, source: string): Paragraph {
  const markerStart = paragraph.position?.start
  if (markerStart === undefined) {
    return paragraph
  }
  const contentStart = findNextLineContent(markerStart, source)
  const children = paragraph.children.flatMap((child) => {
    const { position } = child
    if (position === undefined || position.start.line > markerStart.line) {
      return [child]
    }
    const [markerLine] =
      child.type === 'text' ? (child.value.match(MARKER_LINE_PATTERN) ?? []) : []
    if (child.type !== 'text' || markerLine === undefined) {
      return []
    }
    const value = child.value.slice(markerLine.length)
    return value === ''
      ? []
      : [{ ...child, value, position: { ...position, start: contentStart } }]
  })
  // 位置から原稿の文字を読む変換が、`[!NOTE]` を内容として読まないようにする。
  const position = paragraph.position && {
    ...paragraph.position,
    start: contentStart,
  }
  return { ...paragraph, children, position }
}

function findNextLineContent({ line, offset = 0 }: Point, source: string): Point {
  const [markerLine = ''] = source.slice(offset).match(MARKER_LINE_PATTERN) ?? []
  const lineOffset = offset + markerLine.length
  const [prefix = ''] = source.slice(lineOffset).match(QUOTE_PREFIX_PATTERN) ?? []
  return {
    line: line + NEXT_LINE_STEP,
    column: FIRST_COLUMN + prefix.length,
    offset: lineOffset + prefix.length,
  }
}

function walk(
  node: Nodes,
  visit: (node: Nodes, parent: Nodes | undefined) => void,
  parent?: Nodes,
): void {
  visit(node, parent)
  if ('children' in node) {
    for (const child of node.children) {
      walk(child, visit, node)
    }
  }
}
