/**
 * OGP タイトルを描画用に折り返す純関数。
 *
 * Satori は `-webkit-line-clamp` で 2 行に切り詰めて末尾を `…` にできるが、
 * 全文を見せたい要件 (長いタイトルでも省略させない) には合わない。本関数は
 * フォントサイズ候補を順番に試し、許容行数に収まる最大サイズで「単語境界」
 * での greedy pack を行って lines を返す。最小サイズでも収まらないときだけ、
 * 末尾を `…` にする。
 *
 * フォント幅は実フォント計測なしで見積もる (Satori 描画前に呼ぶので CSS の
 * font metrics を取れない)。文字の種類ごとの倍率を `fontSizePx` に掛け、
 * 実際の幅を下回らない値にする。
 *
 * 分割は atom 単位 (= 不可分な文字塊) で行う。atom 分割の break opportunity
 * は次のとおり:
 *   - `。、！？` の直後
 *   - `「『（[【(` の直前。ただし `useEffect()` のような語を分けないため、
 *     前後がどちらも半角の `[` と `(` の直前では切らない
 *   - `」』）]】` の直後
 *   - 全角の直後にある `:` と `,` の直後。ただし `:has()` のような語は切らない
 *   - 半角スペース (atom には含めず純粋な区切りとして消費)
 *   - 全角 ↔ 半角 (CJK ↔ ASCII) の境界
 *
 * atom 内で不可分扱いするもの:
 *   - ASCII 英数字 + `-` `_` `.` 等の連続 (例: `ai-rotom` は 1 atom。実装上は
 *     code point < 0x80 を全部 ASCII kind に含めることで達成する)
 *   - CJK 連続 (約物以外) は 1 atom
 *   - 開き括弧と直後の文字 (開き括弧だけが行末に残るのを防ぐ)
 *
 * 行頭禁則: 「`」』）]】、。！？・…ー)!?:,`」 が行頭に来るサイズは採用せず、次に
 * 小さいサイズを試す。最小サイズでは行頭に来ることを許す。前の行末に
 * ぶら下げないのは、利用可能幅を超えて紙からはみ出すため。
 *
 * 行末禁則: 「`「『（[【(`」 が行末に来るサイズも採用しない。長い ASCII の語を
 * 文字単位で分けると起きる。最小サイズでは行末に来ることを許す。
 */
import type { SafeText } from '../../types/ogp-input'

/** タイトル描画に試すフォントサイズ候補 (px、大きい順) */
const OGP_TITLE_FONT_SIZES_PX = [72, 64, 56, 48, 40] as const

/** 各フォントサイズで許容する最大行数。OGP_TITLE_FONT_SIZES_PX と同 index で対応 */
const OGP_TITLE_MAX_LINES_PER_SIZE = [2, 3, 4, 5, 7] as const

/** line-height (font-size に対する倍率) */
export const OGP_TITLE_LINE_HEIGHT_RATIO = 1.3

/**
 * ASCII 文字の推定幅 (fontSizePx に対する倍率)。先に一致したものを使う。
 *
 * 全体の平均を使わないのは、大文字の続く単語が見積もりより広く描かれ、
 * 紙からはみ出すため。
 */
const ASCII_WIDTH_RATIOS: readonly {
  readonly pattern: RegExp
  readonly ratio: number
}[] = [
  { pattern: /[%@MWmw]/, ratio: 1.02 },
  { pattern: /[A-Z&]/, ratio: 0.78 },
]

/** 上のどれにも一致しない ASCII 文字の推定幅 (fontSizePx に対する倍率) */
const DEFAULT_ASCII_WIDTH_RATIO = 0.65

/** CJK・全角 1 文字の推定幅 (fontSizePx に対する倍率) */
const FULLWIDTH_WIDTH_RATIO = 1.0

/** ellipsis フォールバック時に末尾に挿入する文字 (HORIZONTAL ELLIPSIS) */
const ELLIPSIS_CHAR = '…'

/** 行頭禁則対象 */
const FORBIDDEN_LINE_START_CHARS = '」』）]】、。！？・…ー)!?:,'

/** atom 分割の break-after 集合 (この文字の直後で切れる) */
const BREAK_AFTER_CHARS = '。、！？'

/** atom 分割の break-before 集合 (この文字の直前で切れる) */
const BREAK_BEFORE_CHARS = '「『（[【('

/** atom 分割の break-after 集合 (閉じ括弧。閉じた直後で切れる) */
const CLOSING_BRACKET_CHARS = '」』）]】'

/**
 * 全角の直後にあるときだけ、直後で切れる半角の記号。
 *
 * 英小文字と `:` が続く `:` を外すのは、`:has()` や `::before` のような語を
 * 分けないため。
 */
const SEPARATOR_PATTERN = /^(?:,|:(?![a-z:]))/

/** 半角スペース。atom には含めず区切りとして消費する */
const SPACE_CHAR = ' '

export interface WrapOgpTitleOpts {
  /** タイトル描画に使える幅 (px)。テンプレが絵文字と折り目を避けた値を渡す */
  readonly contentWidthPx: number
}

export interface WrapOgpTitleResult {
  readonly lines: readonly SafeText[]
  readonly fontSizePx: number
}

/**
 * SafeText を fontSizePx で折り返す。
 *
 * @param title サニタイズ済みタイトル
 * @param opts 利用可能な描画幅
 * @returns 各行 (SafeText) と採用したフォントサイズ
 */
export function wrapOgpTitle(
  title: SafeText,
  opts: WrapOgpTitleOpts,
): WrapOgpTitleResult {
  if (title.length === 0) {
    return {
      lines: ['' as SafeText],
      fontSizePx: OGP_TITLE_FONT_SIZES_PX[0],
    }
  }

  const atoms = splitIntoAtoms(title)

  for (let i = 0; i < OGP_TITLE_FONT_SIZES_PX.length; i++) {
    const fontSizePx = OGP_TITLE_FONT_SIZES_PX[i]!
    const maxLines = OGP_TITLE_MAX_LINES_PER_SIZE[i]!
    const lines = packAtomsIntoLines(atoms, fontSizePx, opts.contentWidthPx)
    const isFloorSize = i === OGP_TITLE_FONT_SIZES_PX.length - 1
    if (
      lines.length <= maxLines &&
      (isFloorSize ||
        (!hasForbiddenLineStart(lines) && !hasForbiddenLineEnd(lines)))
    ) {
      // 各 line は SafeText 由来の substring/concat なので、制御文字混入の
      // 不変条件は維持される。brand 型へは unknown 経由で再封入する。
      return { lines: lines as unknown as readonly SafeText[], fontSizePx }
    }
  }

  // フロアサイズでも収まらないケース。最終手段として末尾を ellipsis で
  // 切り詰める。SafeText の不変条件 (制御文字なし) は維持される (… は U+2026)。
  const floorFontSizePx =
    OGP_TITLE_FONT_SIZES_PX[OGP_TITLE_FONT_SIZES_PX.length - 1]!
  const floorMaxLines =
    OGP_TITLE_MAX_LINES_PER_SIZE[OGP_TITLE_MAX_LINES_PER_SIZE.length - 1]!
  const lines = packAtomsIntoLines(atoms, floorFontSizePx, opts.contentWidthPx)
  const truncated = lines.slice(0, floorMaxLines)
  const last = truncated[truncated.length - 1] ?? ''
  truncated[truncated.length - 1] = appendEllipsis(
    last,
    floorFontSizePx,
    opts.contentWidthPx,
  )
  return {
    lines: truncated as unknown as readonly SafeText[],
    fontSizePx: floorFontSizePx,
  }
}

/** 2 行目以降の行頭に、行頭禁則の文字があるか */
function hasForbiddenLineStart(lines: readonly string[]): boolean {
  return lines
    .slice(1)
    .some((line) => FORBIDDEN_LINE_START_CHARS.includes(line.charAt(0)))
}

function hasForbiddenLineEnd(lines: readonly string[]): boolean {
  return lines
    .slice(0, -1)
    .some((line) => BREAK_BEFORE_CHARS.includes(line.charAt(line.length - 1)))
}

type AtomKind = 'ascii' | 'cjk'

/**
 * 文字列を atom 列に分解する。
 *
 * atom はそれ以上分割しない最小単位。半角スペースは atom には含めず捨てる
 * (連続スペースも 1 つの区切りと等価)。
 */
function splitIntoAtoms(text: string): string[] {
  const codepoints = Array.from(text)
  const atoms: string[] = []
  let buf = ''
  // buf が空か、開き括弧だけの間は null。次の文字の種類を問わず同じ atom にする。
  let bufKind: AtomKind | null = null

  const flush = (): void => {
    if (buf.length > 0) {
      atoms.push(buf)
      buf = ''
      bufKind = null
    }
  }

  for (const [i, ch] of codepoints.entries()) {
    if (ch === SPACE_CHAR) {
      flush()
      continue
    }

    const next = codepoints[i + 1]
    const isInsideAsciiWord =
      bufKind === 'ascii' &&
      classifyChar(ch) === 'ascii' &&
      next !== undefined &&
      classifyChar(next) === 'ascii'
    if (BREAK_BEFORE_CHARS.includes(ch) && !isInsideAsciiWord) {
      if (bufKind !== null) flush()
      buf += ch
      continue
    }

    const kind = classifyChar(ch)
    if (bufKind !== null && bufKind !== kind) {
      flush()
    }
    buf += ch
    bufKind = kind

    const prev = codepoints[i - 1]
    const isSeparator =
      SEPARATOR_PATTERN.test(ch + (next ?? '')) &&
      prev !== undefined &&
      classifyChar(prev) === 'cjk'
    if (
      BREAK_AFTER_CHARS.includes(ch) ||
      CLOSING_BRACKET_CHARS.includes(ch) ||
      isSeparator
    ) {
      flush()
    }
  }
  flush()
  return atoms
}

function classifyChar(ch: string): AtomKind {
  const cp = ch.codePointAt(0) ?? 0
  // ASCII 範囲 (0x00-0x7F) は英数字も `-` `_` `.` 等の連結子も等しく 1 atom に
  // まとめたいので一括で ascii kind とする。`ai-rotom` のような ASCII 語の中で
  // ハイフンを挟んでも 1 atom になる。
  if (cp < 0x80) {
    return 'ascii'
  }
  return 'cjk'
}

/**
 * atom 列を fontSizePx に対する availableWidthPx に収まる行配列にパックする。
 *
 * greedy: 各行に入るだけ atom を詰め、入らなくなったら改行する。
 */
function packAtomsIntoLines(
  atoms: readonly string[],
  fontSizePx: number,
  availableWidthPx: number,
): string[] {
  const lines: string[] = []
  let current = ''

  const widthOf = (s: string): number => estimateWidthPx(s, fontSizePx)

  const pushOversized = (atom: string): void => {
    // atom 単独で利用可能幅を超える場合の救済。pieces[0..n-2] を確定行として
    // emit し、最終 piece を新たな current にする (current は呼び出し元で更新)。
    const pieces = splitOversizedAtom(atom, fontSizePx, availableWidthPx)
    lines.push(...pieces.slice(0, -1))
    current = pieces[pieces.length - 1] ?? ''
  }

  for (const atom of atoms) {
    if (widthOf(atom) > availableWidthPx) {
      // 単独で幅を超える atom: 現在行をまず確定 (空でなければ) → 強制分割。
      // これにより current が「単独で超過したまま」次の atom と結合される
      // バグを避ける。
      if (current.length > 0) {
        lines.push(current)
        current = ''
      }
      pushOversized(atom)
      continue
    }

    const candidate = current + atom
    if (widthOf(candidate) <= availableWidthPx) {
      current = candidate
      continue
    }

    lines.push(current)
    current = atom
  }
  if (current.length > 0) {
    lines.push(current)
  }
  return lines
}

/**
 * 単独 atom が利用可能幅を超える場合の救済。
 *
 * codepoint 単位で利用可能幅以内になるまで切る。`Array.from` で
 * サロゲートペアを壊さない単位に分解する。
 */
function splitOversizedAtom(
  atom: string,
  fontSizePx: number,
  availableWidthPx: number,
): string[] {
  const codepoints = Array.from(atom)
  const pieces: string[] = []
  let buf = ''
  for (const ch of codepoints) {
    const candidate = buf + ch
    const overflow =
      estimateWidthPx(candidate, fontSizePx) > availableWidthPx && buf !== ''
    if (overflow) {
      pieces.push(buf)
      buf = ch
    } else {
      buf = candidate
    }
  }
  if (buf.length > 0) {
    pieces.push(buf)
  }
  return pieces
}

/** 文字列の描画幅を、実際の幅を下回らないように見積もる (px)。 */
function estimateWidthPx(text: string, fontSizePx: number): number {
  let widthPx = 0
  for (const ch of text) {
    widthPx += fontSizePx * widthRatioOf(ch)
  }
  return widthPx
}

function widthRatioOf(ch: string): number {
  if (classifyChar(ch) === 'cjk') return FULLWIDTH_WIDTH_RATIO
  return (
    ASCII_WIDTH_RATIOS.find(({ pattern }) => pattern.test(ch))?.ratio ??
    DEFAULT_ASCII_WIDTH_RATIO
  )
}

/**
 * 行末に ellipsis (`…`) を付けた string を返す。
 *
 * 利用可能幅を超えるときは、収まるまで末尾の文字を削る。codepoint 単位で
 * 扱うためサロゲートペアを壊さない。
 */
function appendEllipsis(
  line: string,
  fontSizePx: number,
  availableWidthPx: number,
): string {
  const codepoints = Array.from(line)
  while (
    codepoints.length > 0 &&
    estimateWidthPx(codepoints.join('') + ELLIPSIS_CHAR, fontSizePx) >
      availableWidthPx
  ) {
    codepoints.pop()
  }
  return codepoints.join('') + ELLIPSIS_CHAR
}
