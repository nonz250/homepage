import type { BundledLanguage } from 'shiki'

/**
 * 記事のコードブロックで色分けする言語。
 *
 * 指定すると `@nuxtjs/mdc` の既定の言語が使われなくなるので、`js` や `json` の
 * ような、指定しなくても色が付いていた言語も省けない。
 */
export const CODE_LANGUAGES = [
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
  'php',
  'python',
  'sql',
  'blade',
  'twig',
  'apache',
  'nginx',
  'dotenv',
  'ini',
  'go',
  'rust',
  'java',
  'kotlin',
  'swift',
  'dart',
  'ruby',
  'c',
  'cpp',
  'csharp',
  'docker',
  'toml',
  'xml',
  'graphql',
  'terraform',
  'powershell',
  'make',
] as const satisfies readonly BundledLanguage[]

export type CodeLanguage = (typeof CODE_LANGUAGES)[number]

/**
 * コードブロックに書ける別の名前。小文字で書く。
 *
 * `CODE_LANGUAGES` には書かない。`c++` と `c#` は読み込みがエラーになり、ほかの
 * 名前も、元の言語とどちらを先に読み込んだかで色が消えるため。
 *
 * Nuxt Content は、原稿の解析結果を frontend/.data に残して使い回す。この表だけを
 * 変えても作り直されないので、変えたら frontend/.data を消す。
 */
export const CODE_LANGUAGE_ALIASES: ReadonlyMap<string, CodeLanguage> = new Map(
  [
    ['javascript', 'js'],
    ['mjs', 'js'],
    ['cjs', 'js'],
    ['typescript', 'ts'],
    ['mts', 'ts'],
    ['cts', 'ts'],
    ['sh', 'bash'],
    ['shell', 'bash'],
    ['zsh', 'bash'],
    ['shellscript', 'bash'],
    ['markdown', 'md'],
    ['py', 'python'],
    ['env', 'dotenv'],
    ['properties', 'ini'],
    ['golang', 'go'],
    ['rs', 'rust'],
    ['kt', 'kotlin'],
    ['kts', 'kotlin'],
    ['rb', 'ruby'],
    ['c++', 'cpp'],
    ['cs', 'csharp'],
    ['c#', 'csharp'],
    ['dockerfile', 'docker'],
    ['gql', 'graphql'],
    ['tf', 'terraform'],
    ['tfvars', 'terraform'],
    ['ps', 'powershell'],
    ['ps1', 'powershell'],
    ['pwsh', 'powershell'],
    ['makefile', 'make'],
  ],
)

export function normalizeCodeLanguage(name: string): string {
  return CODE_LANGUAGE_ALIASES.get(name.toLowerCase()) ?? name
}
