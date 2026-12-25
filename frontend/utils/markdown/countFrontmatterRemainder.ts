const LINE_ENDING = '\n'
const FRONTMATTER_LAST_LINE_COUNT = 1

/**
 * `@nuxtjs/mdc` は、frontmatter を閉じる `---` の行の改行を本文に残す。
 * 記事には frontmatter が必ずあるので、先頭の改行だけで見分ける。
 */
export function countFrontmatterRemainder(source: string): number {
  return source.startsWith(LINE_ENDING) ? FRONTMATTER_LAST_LINE_COUNT : 0
}
