import {
  createShikiHighlighter,
  parseMarkdown,
  rehypeHighlight,
} from '@nuxtjs/mdc/runtime'
import { bundledLanguages, createOnigurumaEngine } from 'shiki'
import { CODE_LANGUAGES } from '../../constants/codeLanguages'
import { CODE_THEME } from '../../constants/codeTheme'
import mdcConfig from '../../mdc.config'
import remarkZennCodeBlock from '../../utils/markdown/remarkZennCodeBlock'

// 指定しないと、サイトが使わない JavaScript 版になる。C++ の文法の準備が遅く、
// 負荷の高い環境では Shiki の時間の上限を超えて、色が途中で消える。
const engine = createOnigurumaEngine(import('shiki/wasm'))

const TEXT_COLOR_PATTERN = /--shiki-default:(#[\da-f]{6})/gi

/**
 * サイトと同じ言語だけを読み込める、色分けの処理を作る。
 *
 * Shiki の全言語を渡すと、サイトでは色が付かない名前にも色が付き、漏れに
 * 気付けない。
 */
export const createCodeHighlighter = () =>
  createShikiHighlighter({
    bundledLangs: Object.fromEntries(
      CODE_LANGUAGES.map((language) => [language, bundledLanguages[language]]),
    ),
    engine,
    getMdcConfigs: async () => [mdcConfig],
  })

/**
 * コードブロックを 1 つだけ書いた記事を解析する。
 *
 * 色分けの処理は毎回作り直す。使い回すと、先に読み込んだ言語の別名にも色が付き、
 * 結果がテストの順番で変わる。
 */
export async function renderCodeBlock(info: string, code: string) {
  const { body } = await parseMarkdown(`\`\`\`${info}\n${code}\n\`\`\``, {
    remark: {
      plugins: { 'remark-zenn-code-block': { instance: remarkZennCodeBlock } },
    },
    rehype: {
      plugins: {
        highlight: {
          instance: rehypeHighlight,
          options: { highlighter: createCodeHighlighter(), theme: CODE_THEME },
        },
      },
    },
  })
  return body
}

export function listTextColors(tree: unknown): string[] {
  const colors = [...JSON.stringify(tree).matchAll(TEXT_COLOR_PATTERN)].map(
    ([, color]) => color!.toLowerCase(),
  )
  return [...new Set(colors)]
}
