import type {
  FootnoteDefinition,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Text,
} from 'mdast'
import type { Join } from 'mdast-util-to-markdown'
import type { Point } from 'unist'
import { SKIP, visit } from 'unist-util-visit'
import { FOOTNOTE_INDENT } from './transformInlineFootnote'

/**
 * `:::message` の最後に `[^名前]: 内容` を書いたとき、閉じる `:::` から後ろを
 * 脚注の外に出す mdast transform。
 *
 * remark-parse は `:::` を知らず、空行を挟まずに続く行を脚注の内容として読む。
 * そのまま書き出すと `:::` が脚注の内容と一緒に字下げされ、メッセージが閉じない。
 */

declare module 'mdast' {
  interface ParagraphData {
    /** 直前の脚注との間に、原稿では空行が無い */
    followsFootnote?: boolean
  }
}

const CONTAINER_END = ':::'
const LINE_ENDING = '\n'
/** 構文木の位置の情報は、行を 1 から数える。 */
const FIRST_LINE_NUMBER = 1
const FIRST_COLUMN = 1
const TAB = '\t'
const NO_BLANK_LINE = 0

export function transformFootnoteContainerEnd(
  tree: Root,
  source: string,
): void {
  const sourceLines = source.split(LINE_ENDING)
  visit(tree, 'footnoteDefinition', (definition, index, parent) => {
    const paragraph = findLastParagraph(definition)
    if (paragraph === undefined || index === undefined || parent === undefined) {
      return
    }
    const end = findContainerEnd(definition, paragraph, sourceLines)
    if (end === undefined) {
      return
    }
    parent.children.splice(index + 1, 0, {
      type: 'paragraph',
      children: takeFrom(end, paragraph, sourceLines),
      data: { followsFootnote: true },
    })
    return SKIP
  })
}

function findLastParagraph(
  definition: FootnoteDefinition,
): Paragraph | undefined {
  let last: RootContent | undefined = definition
  while (last !== undefined && last.type !== 'paragraph') {
    last = 'children' in last ? last.children.at(-1) : undefined
  }
  return last
}

interface ContainerEnd {
  readonly text: Text
  readonly start: Point
  /** 0 から数える */
  readonly lineInText: number
  /** 0 から数える */
  readonly lineInSource: number
}

/**
 * 脚注の中のメッセージを閉じる `:::` は、脚注の内容と同じ幅で字下げされている。
 * 構文木では字下げが消えているので、原稿の行を見て区別する。
 */
function findContainerEnd(
  definition: FootnoteDefinition,
  paragraph: Paragraph,
  sourceLines: readonly string[],
): ContainerEnd | undefined {
  const definitionStart = definition.position?.start
  if (definitionStart === undefined) {
    return undefined
  }
  const contentIndent =
    definitionStart.column - FIRST_COLUMN + FOOTNOTE_INDENT.length
  for (const text of paragraph.children) {
    const start = text.position?.start
    if (text.type !== 'text' || start === undefined) {
      continue
    }
    for (const [lineInText, line] of text.value.split(LINE_ENDING).entries()) {
      const lineInSource = start.line - FIRST_LINE_NUMBER + lineInText
      const [indent = ''] = sourceLines[lineInSource]?.split(CONTAINER_END) ?? []
      if (
        line.trimEnd() === CONTAINER_END &&
        indent.replaceAll(TAB, FOOTNOTE_INDENT).length < contentIndent
      ) {
        return { text, start, lineInText, lineInSource }
      }
    }
  }
  return undefined
}

function takeFrom(
  { text, start, lineInText, lineInSource }: ContainerEnd,
  paragraph: Paragraph,
  sourceLines: readonly string[],
): PhrasingContent[] {
  const index = paragraph.children.indexOf(text)
  const following = paragraph.children.splice(index).slice(1)
  const lines = text.value.split(LINE_ENDING)
  const inside = lines.slice(0, lineInText).join(LINE_ENDING).trimEnd()
  if (inside !== '') {
    const offset = sourceLines.slice(0, lineInSource).join(LINE_ENDING).length
    paragraph.children.push({
      ...text,
      value: inside,
      position: { start, end: { ...start, offset } },
    })
  }
  // 残すと、脚注の末尾に `\` が表示される。
  while (paragraph.children.at(-1)?.type === 'break') {
    paragraph.children.pop()
  }
  return [
    { type: 'text', value: lines.slice(lineInText).join(LINE_ENDING) },
    ...following,
  ]
}

/** `:::` の前に、原稿に無い空行を足さない。 */
export const joinFootnoteContainerEnd: Join = (_left, right) =>
  right.type === 'paragraph' && right.data?.followsFootnote
    ? NO_BLANK_LINE
    : undefined
