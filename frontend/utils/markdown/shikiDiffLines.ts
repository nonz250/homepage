import type { ShikiTransformer } from 'shiki'

/** 差分のコードブロックだと transformer に伝える、コードブロックの meta の値。 */
export const DIFF_META = 'diff'

const DIFF_BLOCK_CLASS = 'diff-block'
const HUNK_PREFIX = '@@'
const HUNK_CLASS = 'diff-hunk'
const CONTEXT_PREFIX = ' '
const FIRST_LINE_NUMBER = 1
const CLASS_BY_PREFIX: Readonly<Record<string, string>> = {
  '+': 'diff-add',
  '-': 'diff-remove',
}

interface DiffLine {
  readonly prefix: string
  readonly code: string
  readonly className?: string
}

function parseDiffLine(line: string): DiffLine {
  if (line.startsWith(HUNK_PREFIX)) {
    return { prefix: line, code: '', className: HUNK_CLASS }
  }
  const [prefix = ''] = line
  const className = CLASS_BY_PREFIX[prefix]
  if (className === undefined && prefix !== CONTEXT_PREFIX) {
    return { prefix: '', code: line }
  }
  return { prefix, code: line.slice(prefix.length), className }
}

/**
 * 差分の行に class を付ける transformer。
 *
 * 行の情報を持つので、コードブロックごとに作る。
 */
export function shikiDiffLines(): ShikiTransformer {
  let diffLines: DiffLine[] = []
  let source = ''

  return {
    name: 'diff-lines',
    // 付けたまま色分けすると、先頭の - が yaml では箇条書き、bash ではコマンド名と読まれる。
    preprocess(code) {
      diffLines = code.split('\n').map(parseDiffLine)
      source = diffLines.map((line) => line.code).join('\n')
      return source
    },
    // Shiki は preprocess が空文字を返すと元のコードを色分けするので、文字が二重に出る。
    tokens(tokens) {
      return source === '' ? [[]] : tokens
    },
    pre(node) {
      this.addClassToHast(node, DIFF_BLOCK_CLASS)
    },
    line(node, lineNumber) {
      const diffLine = diffLines[lineNumber - FIRST_LINE_NUMBER]
      if (diffLine === undefined) {
        return
      }
      if (diffLine.className !== undefined) {
        this.addClassToHast(node, diffLine.className)
      }
      if (diffLine.prefix !== '') {
        node.children.unshift({
          type: 'element',
          tagName: 'span',
          properties: {},
          children: [{ type: 'text', value: diffLine.prefix }],
        })
      }
    },
  }
}
