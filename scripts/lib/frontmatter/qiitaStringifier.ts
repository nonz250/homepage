import matter from 'gray-matter'
import type { QiitaFrontmatter } from './toQiitaFrontmatter'

/**
 * Qiita 向け `public/<slug>.md` の stringifier。
 *
 * 設計方針:
 *   - js-yaml を直接使わず、qiita-cli (`dist/lib/file-system-repo.js`) の
 *     `toSaveFormat` と同じ `matter.stringify` で書き出す。長いタイトルの改行の
 *     入れ方が qiita-cli と違うと、投稿したあとの生成で差分が出る。
 *   - ignorePublish は true / false いずれも許容する (二段防御の最終判定は
 *     `toQiitaFrontmatter.resolveIgnorePublish` が行う)。本 stringifier では
 *     **bool であること**のみを fail-closed で検査し、未定義 / string / null
 *     など想定外の型が渡されたら throw する。
 */

/**
 * Qiita CLI が期待するキー順 (qiita-cli `toSaveFormat` の order に合わせる)。
 */
const QIITA_KEY_ORDER: ReadonlyArray<keyof QiitaFrontmatter> = [
  'title',
  'tags',
  'private',
  'updated_at',
  'id',
  'organization_url_name',
  'slide',
  'ignorePublish',
]

/**
 * frontmatter と本文から、`public/<slug>.md` の内容を組み立てる。
 */
export function stringifyQiitaArticle(
  fm: QiitaFrontmatter,
  body: string,
): string {
  if (typeof fm.ignorePublish !== 'boolean') {
    throw new Error(
      '[qiitaStringifier] ignorePublish must be a boolean for public/*.md output (fail-closed)',
    )
  }
  const ordered: Record<string, unknown> = {}
  for (const key of QIITA_KEY_ORDER) {
    const value = fm[key]
    if (value === undefined) {
      continue
    }
    ordered[key] = value
  }
  return matter.stringify(`\n${body}`, ordered)
}
