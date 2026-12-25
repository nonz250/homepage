import { bundledLanguagesInfo } from 'shiki'
import { describe, expect, it, vi } from 'vitest'
import {
  CODE_LANGUAGE_ALIASES,
  CODE_LANGUAGES,
  normalizeCodeLanguage,
} from '../../constants/codeLanguages'
import { listTextColors, renderCodeBlock } from '../support/codeHighlighter'

/**
 * 記事のコードブロックで色分けする言語の契約テスト。
 */

interface SiteConfig {
  content: { build: { markdown: { highlight: { langs: string[] } } } }
}

vi.stubGlobal('defineNuxtConfig', (config: SiteConfig) => config)

const { default: siteConfig } = (await import(
  '../../nuxt.config'
)) as unknown as { default: SiteConfig }

/** 色の付かないコードは、全体が 1 色になる。 */
const MIN_COLORS = 2

const LANGUAGES_COLORED_BY_DEFAULT = [
  'js',
  'jsx',
  'ts',
  'tsx',
  'json',
  'vue',
  'html',
  'css',
  'scss',
  'bash',
  'yaml',
  'yml',
  'md',
  'mdc',
]

/** Shiki が別名として持たず、サイトで足した名前。 */
const SITE_ALIASES: [alias: string, language: string][] = [
  ['env', 'dotenv'],
  ['golang', 'go'],
]

const PHP_CODE = 'final class A { public ?int $a = 1; } // 注釈'

const CODE_OF_DEFAULT_LANGUAGES: [language: string, code: string][] = [
  ['js', "const a = 'b' // 注釈"],
  ['ts', "const a: string = 'b' // 注釈"],
  ['bash', 'echo "$a" | grep b # 注釈'],
  ['yaml', '# 注釈\na: 1'],
  ['md', '# 見出し\n\n本文'],
]

const ADDED_LANGUAGES: [language: string, code: string][] = [
  ['php', PHP_CODE],
  ['python', 'def a(b: int) -> str:\n    return f"{b}"  # 注釈'],
  ['sql', "SELECT id FROM users WHERE name = 'a' -- 注釈"],
  ['blade', "@if ($a)\n  <p>{{ $a->b('c') }}</p>\n@endif"],
  ['twig', '{% if a %}<p class="b">{{ a|upper }}</p>{% endif %}'],
  ['apache', '# 注釈\nRewriteEngine On\nRewriteRule ^a$ /b [L]'],
  ['nginx', 'server {\n  listen 80; # 注釈\n  root /var/www;\n}'],
  ['dotenv', '# 注釈\nAPP_NAME="a"'],
  ['ini', '; 注釈\n[section]\nkey = "value"'],
  ['go', 'func main() { a := "b" } // 注釈'],
  ['rust', 'fn main() { let a: i32 = 1; } // 注釈'],
  ['java', 'public class A { int a = 1; } // 注釈'],
  ['kotlin', 'fun main() { val a = "b" } // 注釈'],
  ['swift', 'func a() -> Int { return 1 } // 注釈'],
  ['dart', "void main() { var a = 'b'; } // 注釈"],
  ['ruby', "def a\n  puts 'b' # 注釈\nend"],
  ['c', '#include <stdio.h>\nint main(void) { return 0; }'],
  ['cpp', 'class A { public: int a = 1; }; // 注釈'],
  ['csharp', 'public class A { string a = "b"; } // 注釈'],
  ['docker', '# 注釈\nFROM node:26\nRUN npm ci'],
  ['toml', '# 注釈\n[a]\nb = "c"'],
  ['xml', '<!-- 注釈 -->\n<a b="c">d</a>'],
  ['graphql', 'type A { b: String! } # 注釈'],
  ['terraform', 'resource "a" "b" {\n  c = 1 # 注釈\n}'],
  ['powershell', '$a = "b" # 注釈\nGet-ChildItem -Path $a'],
  ['make', 'a: b\n\techo "c" # 注釈'],
]

const CODE_BY_LANGUAGE = new Map([
  ...CODE_OF_DEFAULT_LANGUAGES,
  ...ADDED_LANGUAGES,
])

const isCodeLanguage = (name: string) =>
  (CODE_LANGUAGES as readonly string[]).includes(name)

/** 色分けする言語が Shiki で持つ、`CODE_LANGUAGES` に無い名前。 */
const shikiAliases = bundledLanguagesInfo
  .map(({ id, aliases = [] }) => [id, ...aliases])
  .filter((names) => names.some(isCodeLanguage))
  .flatMap((names) => names.filter((name) => !isCodeLanguage(name)))

describe('code languages contract', () => {
  it('is what the site uses', () => {
    expect(siteConfig.content.build.markdown.highlight.langs).toEqual(
      CODE_LANGUAGES,
    )
  })

  it('has only the languages that this test covers', () => {
    expect([...CODE_LANGUAGES].sort()).toEqual(
      [
        ...LANGUAGES_COLORED_BY_DEFAULT,
        ...ADDED_LANGUAGES.map(([language]) => language),
      ].sort(),
    )
  })

  it.each(ADDED_LANGUAGES)('colors %s', async (language, code) => {
    const colors = listTextColors(await renderCodeBlock(language, code))

    expect(colors.length).toBeGreaterThanOrEqual(MIN_COLORS)
  })

  it('colors PHP in the same way with and without <?php', async () => {
    const colorsOf = async (code: string) =>
      listTextColors(await renderCodeBlock('php', code))
    const colors = await colorsOf(PHP_CODE)

    expect(colors.length).toBeGreaterThanOrEqual(MIN_COLORS)
    expect(await colorsOf(`<?php\n${PHP_CODE}`)).toEqual(
      expect.arrayContaining(colors),
    )
  })
  describe('other names', () => {
    it('cover every alias that Shiki has for the languages', () => {
      expect([...CODE_LANGUAGE_ALIASES.keys()].sort()).toEqual(
        [...shikiAliases, ...SITE_ALIASES.map(([alias]) => alias)].sort(),
      )
    })

    it.each([...CODE_LANGUAGE_ALIASES])(
      '%s is colored in the same way as %s',
      async (alias, language) => {
        const code = CODE_BY_LANGUAGE.get(language) ?? ''
        const original = await renderCodeBlock(language, code)

        expect(listTextColors(original).length).toBeGreaterThanOrEqual(
          MIN_COLORS,
        )
        expect(await renderCodeBlock(alias, code)).toEqual(original)
      },
    )

    it.each([
      ['py', 'python'],
      ['c++', 'cpp'],
      ['c#', 'csharp'],
      ['PY', 'python'],
      ['C++', 'cpp'],
      ...SITE_ALIASES,
    ])('%s means %s', (alias, language) => {
      expect(normalizeCodeLanguage(alias)).toBe(language)
    })

    it.each(['foobar', '', 'python', 'mermaid', 'constructor'])(
      'do not include %j',
      (name) => {
        expect(normalizeCodeLanguage(name)).toBe(name)
      },
    )
  })
})
