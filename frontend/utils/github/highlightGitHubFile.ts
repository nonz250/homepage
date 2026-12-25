import type { Element, ElementContent } from 'hast'
import { bundledLanguages, codeToHast } from 'shiki'
import { normalizeCodeLanguage } from '../../constants/codeLanguages'
import { CODE_THEME } from '../../constants/codeTheme'
import { GITHUB_FILE_LANGUAGES } from '../../constants/githubFile'
import type { GitHubFile } from './parseGitHubFileUrl'

const PLAIN_TEXT_LANGUAGE = 'text'
const LINE_CLASS = 'line'
const FIRST_LINE_NUMBER = 1

/**
 * ファイル全体を色分けし、表示する行だけを入れた `<code>` を返す。
 *
 * 記事のコードブロックの変換には渡さない。先頭と末尾の空行と、`// [!code ++]` の
 * ようなコメントが消え、行番号と中身が元のファイルと合わなくなるため。
 */
export async function highlightGitHubFile(
  lines: readonly string[],
  file: Pick<GitHubFile, 'filename' | 'lines'>,
): Promise<Element> {
  // 表示する行だけを色分けすると、複数行のコメントや文字列の途中の行の色が変わる。
  const { children } = await codeToHast(lines.join('\n'), {
    lang: selectLanguage(file.filename),
    theme: CODE_THEME.default,
  })
  const { start, end } =
    typeof file.lines === 'string'
      ? { start: FIRST_LINE_NUMBER, end: lines.length }
      : file.lines
  return {
    type: 'element',
    tagName: 'code',
    properties: { style: `--line-number-width: ${String(end).length}ch` },
    children: listLines(children as ElementContent[])
      .slice(start - FIRST_LINE_NUMBER, end)
      .map((line, index) => numberLine(line, start + index)),
  }
}

/** `Dockerfile` のように拡張子の無いファイルは、名前全体で言語を探す。 */
function selectLanguage(filename: string): string {
  const name = filename.slice(filename.lastIndexOf('.') + 1).toLowerCase()
  const language = GITHUB_FILE_LANGUAGES.get(name) ?? normalizeCodeLanguage(name)
  return Object.hasOwn(bundledLanguages, language)
    ? language
    : PLAIN_TEXT_LANGUAGE
}

function listLines(nodes: readonly ElementContent[]): Element[] {
  return nodes.flatMap((node) => {
    if (node.type !== 'element') {
      return []
    }
    return node.properties.class === LINE_CLASS
      ? [node]
      : listLines(node.children)
  })
}

/** 改行の文字を入れる。入れないと、コードをコピーしたときに空行が消える。 */
function numberLine(line: Element, lineNumber: number): Element {
  const properties = { class: LINE_CLASS, 'data-line': lineNumber }
  const lastText = findLastText(line)
  if (lastText === null || lastText.value === '') {
    return {
      ...line,
      // @nuxtjs/mdc は、この指定の無い要素から、改行だけの文字を取り除く。真偽値の
      // true は、途中の処理で空文字に変わり、指定が無いとみなされる。
      properties: { ...properties, emptyLinePlaceholder: 'true' },
      children: [{ type: 'text', value: '\n' }],
    }
  }
  lastText.value += '\n'
  return { ...line, properties }
}

function findLastText(element: Element) {
  const last = element.children.at(-1)
  if (last?.type === 'element') {
    return findLastText(last)
  }
  return last?.type === 'text' ? last : null
}
