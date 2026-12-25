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
