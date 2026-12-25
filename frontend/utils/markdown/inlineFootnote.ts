/**
 * 文の中に `^[内容]` と書く脚注の、字句解析と構文木への変換。
 *
 * サイトと Qiita 用の生成の両方から読み込む。Qiita 用の生成は
 * `frontend/node_modules` の無い環境でも動かすため、型以外を import しない。
 *
 * `remark-inline-footnote` は使わない。`]` を含むコードの途中で内容が切れ、
 * 空の `^[]` で原因のわからないエラーになるため。
 */
import type { Parent, PhrasingContent } from 'mdast'
import type { Extension as FromMarkdownExtension } from 'mdast-util-from-markdown'
import type {
  Code,
  Construct,
  Effects,
  Event,
  Extension as MicromarkExtension,
  State,
  Token,
} from 'micromark-util-types'

const INLINE_FOOTNOTE = 'inlineFootnote'

const CARET = 94
const LEFT_SQUARE_BRACKET = 91
const RIGHT_SQUARE_BRACKET = 93
const BACKSLASH = 92
const GRAVE_ACCENT = 96
/** micromark は改行を -5 から -3 の負の数で表し、-2 以上はタブと文字に使う。 */
const LAST_LINE_ENDING = -3

const FOOTNOTE_LABEL_PATTERN = /\[\^([^\]]+)\]/g
const FIRST_FOOTNOTE_NUMBER = 1

export interface InlineFootnote extends Parent {
  type: typeof INLINE_FOOTNOTE
  children: PhrasingContent[]
}

declare module 'mdast' {
  interface PhrasingContentMap {
    inlineFootnote: InlineFootnote
  }
  interface RootContentMap {
    inlineFootnote: InlineFootnote
  }
}

declare module 'micromark-util-types' {
  interface TokenTypeMap {
    inlineFootnote: 'inlineFootnote'
    inlineFootnoteMarker: 'inlineFootnoteMarker'
    inlineFootnoteLookahead: 'inlineFootnoteLookahead'
  }
}

interface SyntaxExtensions {
  micromarkExtensions?: unknown[]
  fromMarkdownExtensions?: unknown[]
}

export function addInlineFootnoteSyntax(data: SyntaxExtensions): void {
  data.micromarkExtensions = [
    ...(data.micromarkExtensions ?? []),
    inlineFootnoteSyntax,
  ]
  data.fromMarkdownExtensions = [
    ...(data.fromMarkdownExtensions ?? []),
    inlineFootnoteFromMarkdown,
  ]
}

/**
 * 脚注の内容を、前後の空白と改行を除いて返す。内容が無ければ throw する。
 *
 * `extraLineCount` は、解析した文章の先頭にある、原稿の本文に含まれない行の数。
 */
export function takeInlineFootnoteContent(
  footnote: InlineFootnote,
  extraLineCount = 0,
): PhrasingContent[] {
  const content = trimEdgeWhitespace(footnote.children)
  if (content.length === 0) {
    throw createInlineFootnoteError(
      footnote,
      '^[] に脚注の内容がありません。',
      extraLineCount,
    )
  }
  return content
}

/**
 * 内容が改行で始まると、Qiita では脚注が空になり、内容が脚注の外の段落になる。
 * 強制改行で終わると、末尾に `\` が表示される。
 */
function trimEdgeWhitespace(content: PhrasingContent[]): PhrasingContent[] {
  const trimmed = [...content]
  while (isBlank(trimmed[0])) {
    trimmed.shift()
  }
  while (isBlank(trimmed.at(-1))) {
    trimmed.pop()
  }
  const first = trimmed[0]
  if (first?.type === 'text') {
    first.value = first.value.trimStart()
  }
  const last = trimmed.at(-1)
  if (last?.type === 'text') {
    last.value = last.value.trimEnd()
  }
  return trimmed
}

function isBlank(node: PhrasingContent | undefined): boolean {
  return (
    node?.type === 'break' ||
    (node?.type === 'text' && node.value.trim() === '')
  )
}

export function createInlineFootnoteError(
  node: Pick<InlineFootnote, 'position'>,
  reason: string,
  extraLineCount = 0,
): Error {
  const parsedLine = node.position?.start.line
  const line = parsedLine === undefined ? '不明' : parsedLine - extraLineCount
  return new Error(
    `[inlineFootnote] frontmatter を除いた本文の ${line} 行目: ${reason}`,
  )
}

/**
 * 原稿の `[^名前]` と重ならない脚注の名前を、呼ぶたびに 1 つずつ返す関数を作る。
 *
 * 名前の末尾は数字にしない。同じ脚注を 2 回参照したときのリンク先の ID には
 * `-2` が付くため、`inline-2` のような名前だと ID が重なる。
 */
export function createFootnoteNamer(source: string): () => string {
  const usedNames = new Set(
    [...source.matchAll(FOOTNOTE_LABEL_PATTERN)].map(([, name]) =>
      name?.toLowerCase(),
    ),
  )
  let number = FIRST_FOOTNOTE_NUMBER
  return () => {
    while (usedNames.has(toFootnoteName(number))) {
      number += 1
    }
    const name = toFootnoteName(number)
    number += 1
    return name
  }
}

function toFootnoteName(number: number): string {
  return `${number}-inline`
}

const inlineFootnoteConstruct: Construct = {
  name: INLINE_FOOTNOTE,
  tokenize: tokenizeInlineFootnote,
  resolve: linkContentChunks,
}

const closedCodeConstruct: Construct = {
  partial: true,
  tokenize: tokenizeClosedCode,
}

const inlineFootnoteSyntax: MicromarkExtension = {
  text: { [CARET]: inlineFootnoteConstruct },
}

const inlineFootnoteFromMarkdown: FromMarkdownExtension = {
  // 指定しないと、内容の途中の改行が構文木から消える。
  canContainEols: [INLINE_FOOTNOTE],
  enter: {
    inlineFootnote(token) {
      this.enter({ type: INLINE_FOOTNOTE, children: [] }, token)
    },
  },
  exit: {
    inlineFootnote(token) {
      this.exit(token)
    },
  },
}

function isLineEnding(code: Code): boolean {
  return code !== null && code <= LAST_LINE_ENDING
}

function tokenizeInlineFootnote(effects: Effects, ok: State, nok: State): State {
  let depth = 0
  let openingRunSize = 0
  let runSize = 0

  return start

  function start(code: Code): State | undefined {
    effects.enter('inlineFootnote')
    effects.enter('inlineFootnoteMarker')
    effects.consume(code)
    return openBracket
  }

  function openBracket(code: Code): State | undefined {
    if (code !== LEFT_SQUARE_BRACKET) {
      return nok(code)
    }
    effects.consume(code)
    effects.exit('inlineFootnoteMarker')
    return beforeChunk
  }

  function beforeChunk(code: Code): State | undefined {
    if (code === null) {
      return nok(code)
    }
    if (code === RIGHT_SQUARE_BRACKET && depth === 0) {
      return close(code)
    }
    effects.enter('chunkText', { contentType: 'text' })
    return content(code)
  }

  function content(code: Code): State | undefined {
    if (code === null) {
      return nok(code)
    }
    if (isLineEnding(code)) {
      return endLine(code, beforeChunk)
    }
    if (code === GRAVE_ACCENT) {
      return effects.check(closedCodeConstruct, openCode, literalRun)(code)
    }
    if (code === RIGHT_SQUARE_BRACKET) {
      if (depth === 0) {
        effects.exit('chunkText')
        return close(code)
      }
      depth -= 1
    }
    if (code === LEFT_SQUARE_BRACKET) {
      depth += 1
    }
    effects.consume(code)
    return code === BACKSLASH ? escaped : content
  }

  function escaped(code: Code): State | undefined {
    if (code === null || isLineEnding(code)) {
      return content(code)
    }
    effects.consume(code)
    return content
  }

  function literalRun(code: Code): State | undefined {
    if (code !== GRAVE_ACCENT) {
      return content(code)
    }
    effects.consume(code)
    return literalRun
  }

  function openCode(code: Code): State | undefined {
    openingRunSize = 0
    return openingRun(code)
  }

  function openingRun(code: Code): State | undefined {
    if (code !== GRAVE_ACCENT) {
      return insideCode(code)
    }
    effects.consume(code)
    openingRunSize += 1
    return openingRun
  }

  function insideCode(code: Code): State | undefined {
    if (isLineEnding(code)) {
      return endLine(code, beforeCodeChunk)
    }
    if (code === GRAVE_ACCENT) {
      runSize = 0
      return closingRun(code)
    }
    effects.consume(code)
    return insideCode
  }

  function beforeCodeChunk(code: Code): State | undefined {
    effects.enter('chunkText', { contentType: 'text' })
    return insideCode(code)
  }

  function closingRun(code: Code): State | undefined {
    if (code === GRAVE_ACCENT) {
      effects.consume(code)
      runSize += 1
      return closingRun
    }
    return runSize === openingRunSize ? content(code) : insideCode(code)
  }

  function endLine(code: Code, next: State): State {
    effects.consume(code)
    effects.exit('chunkText')
    return next
  }

  function close(code: Code): State {
    effects.enter('inlineFootnoteMarker')
    effects.consume(code)
    effects.exit('inlineFootnoteMarker')
    effects.exit('inlineFootnote')
    return ok
  }
}

/** 同じ長さのバッククォートで閉じたコードが続くかを、先読みで確かめる。 */
function tokenizeClosedCode(effects: Effects, ok: State, nok: State): State {
  let openingRunSize = 0
  let runSize = 0

  return start

  function start(code: Code): State | undefined {
    effects.enter('inlineFootnoteLookahead')
    return openingRun(code)
  }

  function openingRun(code: Code): State | undefined {
    if (code !== GRAVE_ACCENT) {
      return inside(code)
    }
    effects.consume(code)
    openingRunSize += 1
    return openingRun
  }

  function inside(code: Code): State | undefined {
    if (code === null) {
      return nok(code)
    }
    if (code === GRAVE_ACCENT) {
      runSize = 0
      return closingRun(code)
    }
    effects.consume(code)
    return inside
  }

  function closingRun(code: Code): State | undefined {
    if (code === GRAVE_ACCENT) {
      effects.consume(code)
      runSize += 1
      return closingRun
    }
    if (runSize !== openingRunSize) {
      return inside(code)
    }
    effects.exit('inlineFootnoteLookahead')
    return ok(code)
  }
}

/** 行ごとに分けた内容をつなぎ、行をまたぐ太字やコードも 1 続きに解析させる。 */
function linkContentChunks(events: Event[]): Event[] {
  let previous: Token | undefined
  for (const [phase, token] of events) {
    if (phase !== 'enter' || token.type !== 'chunkText') {
      continue
    }
    if (previous !== undefined) {
      token.previous = previous
      previous.next = token
    }
    previous = token
  }
  return events
}
