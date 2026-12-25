import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import { describe, expect, it, vi } from 'vitest'

/**
 * 同じコードブロックを扱う変換の、順番の契約テスト。
 *
 * 順番を書き写すと登録との違いに気付けないので、`nuxt.config.ts` に登録した
 * 変換をそのまま使う。
 */

type ParseOptions = NonNullable<Parameters<typeof parseMarkdown>[1]>
type RemarkPlugins = NonNullable<ParseOptions['remark']>['plugins']

interface SiteConfig {
  content: { build: { markdown: { remarkPlugins: RemarkPlugins } } }
}

vi.stubGlobal('defineNuxtConfig', (config: SiteConfig) => config)

const { default: siteConfig } = (await import(
  '../../../nuxt.config'
)) as unknown as { default: SiteConfig }

async function parse(info: string, code: string) {
  const { body } = await parseMarkdown(`\`\`\`${info}\n${code}\n\`\`\``, {
    remark: { plugins: siteConfig.content.build.markdown.remarkPlugins },
  })
  const [block, ...others] = body.children
  if (block?.type !== 'element' || others.length > 0) {
    throw new Error(`1 つの要素になりません: ${info}`)
  }
  return block
}

describe('code block plugins registered in nuxt.config.ts', () => {
  it.each([
    'html-embed',
    'html-embed:sample',
    'html-embed:index.html',
    'diff html-embed',
    'diff html-embed:sample',
  ])('show ```%s as an embed', async (info) => {
    const block = await parse(info, '<p>図</p>')

    expect(block.tag).toBe('zenn-html-embed')
    expect(block.props?.html).toContain('<body><p>図</p></body>')
  })

  it.each(['html:index.html', 'diff html:index.html'])(
    'show ```%s as code with the filename',
    async (info) => {
      const block = await parse(info, '+<p>図</p>')

      expect(block.tag).toBe('zenn-code-block')
      expect(block.props?.filename).toBe('index.html')
    },
  )
})
