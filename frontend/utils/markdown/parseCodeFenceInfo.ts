export const FILENAME_SEPARATOR = ':'
const DIFF_KEYWORD = 'diff'
const WHITESPACE_PATTERN = /\s+/

export interface CodeFenceInfo {
  readonly language: string | null
  readonly filename: string | null
  readonly isDiff: boolean
}

/**
 * コードブロックの言語指定を、Zenn と同じ読み方で分ける。
 */
export function parseCodeFenceInfo(info: string): CodeFenceInfo {
  const [languageInfo = '', ...filenameParts] = info.split(FILENAME_SEPARATOR)
  const words = languageInfo.split(WHITESPACE_PATTERN).filter(Boolean)
  const [language = null] = words.filter((word) => word !== DIFF_KEYWORD)
  return {
    language,
    filename: filenameParts.join(FILENAME_SEPARATOR).trim() || null,
    isDiff: words.includes(DIFF_KEYWORD),
  }
}
