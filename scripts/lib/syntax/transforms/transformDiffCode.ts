import type { Code, Root } from 'mdast'
import { visit } from 'unist-util-visit'

/**
 * Zenn の書き方の差分コードブロックを、Qiita の書き方に変える mdast transform。
 *
 * Zenn は ` ```diff js:fooBar.js `、Qiita は ` ```diff_js:fooBar.js ` と書く。
 * ` ```diff ` と ` ```js:fooBar.js ` は同じ書き方なので変えない。
 *
 * ` ```js :fooBar.js ` のような `:` の前後の空白は消す。Qiita は `:` の前の空白も
 * 言語名に含めるので、残すと色分けされない。
 */

const DIFF_KEYWORD = 'diff'
const FILENAME_SEPARATOR = ':'
const WHITESPACE_PATTERN = /\s+/
const FIRST_WHITESPACE_PATTERN = /[ \t]+(.*)/

/** Qiita の `diff_<言語名>` に使える言語名の形式。 */
const DIFF_META_LANG_PATTERN = /^[A-Za-z0-9+#_-]+$/

/** Qiita はファイル名を HTML として扱うので、`<` があると表示が崩れる。 */
const UNSAFE_FILENAME_CHARACTER = '<'

const UNSUPPORTED_CODE_FENCE_ERROR_PREFIX =
  '[transformDiffCode] unsupported code fence:'

export function transformDiffCode(tree: Root): void {
  visit(tree, 'code', (node: Code) => {
    const info = [node.lang, node.meta].filter(Boolean).join(' ')
    const [languageInfo = '', ...filenameParts] = info.split(FILENAME_SEPARATOR)
    const words = languageInfo.split(WHITESPACE_PATTERN).filter(Boolean)
    const isDiff = words.includes(DIFF_KEYWORD)
    if (!isDiff && !info.includes(FILENAME_SEPARATOR)) {
      return
    }

    const [language, ...extraLanguages] = words.filter(
      (word) => word !== DIFF_KEYWORD,
    )
    const filename = filenameParts.join(FILENAME_SEPARATOR).trim()
    if (extraLanguages.length > 0) {
      throw buildError(
        node,
        info,
        `言語名を 1 つだけ書いてください。最初の ${FILENAME_SEPARATOR} より後ろはファイル名になります。`,
      )
    }
    if (filename.includes(UNSAFE_FILENAME_CHARACTER)) {
      throw buildError(
        node,
        info,
        `ファイル名から ${UNSAFE_FILENAME_CHARACTER} を消してください。`,
      )
    }
    if (!isDiff || language === undefined) {
      if (info.includes(FILENAME_SEPARATOR)) {
        const [qiitaLanguage = ''] = words
        setInfo(node, `${qiitaLanguage}${FILENAME_SEPARATOR}${filename}`)
      }
      return
    }
    if (!DIFF_META_LANG_PATTERN.test(language)) {
      throw buildError(
        node,
        info,
        '言語名は、半角の英数字と + # _ - だけで書いてください。',
      )
    }

    const qiitaLanguage = `${DIFF_KEYWORD}_${language}`
    setInfo(
      node,
      filename === ''
        ? qiitaLanguage
        : `${qiitaLanguage}${FILENAME_SEPARATOR}${filename}`,
    )
  })
}

function setInfo(node: Code, info: string): void {
  // 空白のある文字列を lang だけに入れると、空白が文字参照に変わる。
  const [lang, meta = null] = info.split(FIRST_WHITESPACE_PATTERN)
  node.lang = lang
  node.meta = meta
}

function buildError(node: Code, info: string, advice: string): Error {
  const line = node.position?.start.line ?? 'unknown'
  return new Error(
    `${UNSUPPORTED_CODE_FENCE_ERROR_PREFIX} \`\`\`${info} at line ${line} of the body: ${advice}`,
  )
}
