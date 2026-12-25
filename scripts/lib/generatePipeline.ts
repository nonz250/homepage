import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import matter from 'gray-matter'
import { unified, type Processor } from 'unified'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import { gfmFootnoteFromMarkdown } from 'mdast-util-gfm-footnote'
import { gfmFootnote } from 'micromark-extension-gfm-footnote'
import type { Root } from 'mdast'
import {
  ARTICLES_DIR_NAME,
  CANONICAL_GITHUB_OWNER,
  CANONICAL_GITHUB_REPO,
  COMMIT_SHA_PATTERN_SOURCE,
  IMAGES_DIR_NAME,
  PUBLIC_DIR_NAME,
  RAW_GITHUBUSERCONTENT_HOST,
  SITE_ARTICLES_DIR_NAME,
} from './constants'
import { addInlineFootnoteSyntax } from '../../frontend/utils/markdown/inlineFootnote'
import type { Clock } from './clock'
import { isFuturePublish, systemClock } from './clock'
import { resolveBlobId } from './git-rev'
import { listSourceArticles } from './io/listSourceArticles'
import { readArticleFile } from './io/readArticleFile'
import { removeObsoleteFile } from './io/removeObsoleteFile'
import { writeArticleFile } from './io/writeArticleFile'
import { toZennFrontmatter } from './frontmatter/toZennFrontmatter'
import { stringifyZennFrontmatter } from './frontmatter/zennStringifier'
import {
  toQiitaFrontmatter,
  type QiitaMergeSource,
} from './frontmatter/toQiitaFrontmatter'
import { stringifyQiitaArticle } from './frontmatter/qiitaStringifier'
import {
  applyZennToQiitaPipeline,
  type PipelineOptions,
} from './syntax/transforms'
import { joinFootnoteContainerEnd } from './syntax/transforms/transformFootnoteContainerEnd'
import { footnoteUrlHandlers } from './syntax/transforms/transformFootnoteUrl'
import { footnoteHandlers } from './syntax/transforms/transformInlineFootnote'
import { stringifyImage } from './syntax/stringifyImage'
import { detectSlugCollisions, type SlugEntry } from './slug'

/**
 * generator コアの純粋ロジック。
 *
 * - fs を使うのは `io/` 配下のユーティリティ経由のみ
 * - 時刻判定は Clock を引数で受けて純関数化
 * - 最新の commit SHA は resolve 済みの文字列を引数で受ける
 * - 画像の中身の比較だけは `git-rev.ts` 経由で git を呼ぶ
 *
 * オーケストレーション:
 *   1. site-articles/*.md を列挙
 *   2. 各記事を readArticleFile → zod 検証
 *   3. published !== true はスキップ (articles / public 共に新しく出さない)
 *   4. zenn: true の記事 → stringifyZennFrontmatter + 本文 (未加工) で
 *      articles/<zennSlug>.md に書き出す
 *   5. qiita: true の記事 → 本文に Zenn → Qiita pipeline を適用し、
 *      stringifyQiitaArticle で public/<qiitaSlug>.md に書き出す
 *      (未来日なら書き出さない)
 *   6. Qiita に公開しない記事の public/<qiitaSlug>.md が既にあれば、記事 ID の
 *      入ったファイルは ignorePublish: true にして残し、無いファイルは削除する
 *   7. public/.allowlist マニフェストを書き出す (assert-public-allowlist.sh
 *      が参照)
 *   8. slug 衝突検出
 */

/**
 * runGenerator の引数。
 */
export interface GeneratorOptions {
  /** リポジトリルートのパス (CI/本番では `process.cwd()`、テストでは tmp) */
  readonly rootDir: string
  /** 新しい画像と、中身の変わった画像の URL に使う最新の commit SHA */
  readonly commitSha: string
  /** 時刻 (テスト時は fixedClock を注入) */
  readonly clock?: Clock
  /** fork CI 対応: 画像 URL 生成を skip するかどうか (true のときは素通し) */
  readonly skipImageUrlRewrite?: boolean
}

/**
 * runGenerator の結果サマリ。
 */
export interface GeneratorResult {
  /** Zenn 向けに書き出した articles/<slug>.md の相対パス配列 */
  readonly zennOutputs: readonly string[]
  /** Qiita 向けに書き出した public/<slug>.md の相対パス配列 */
  readonly qiitaOutputs: readonly string[]
  /** 公開しない記事のうち、記事 ID が無いため削除した public/<slug>.md のパス配列 */
  readonly removedQiitaOutputs: readonly string[]
  /**
   * 公開しない記事のうち、記事 ID があるため残した public/<slug>.md のパス配列。
   * 前回までの生成で投稿を止めた記事も含む
   */
  readonly suspendedQiitaOutputs: readonly string[]
  /** 下書き扱いで変換しなかった原典パスの配列 */
  readonly skippedDrafts: readonly string[]
}

/**
 * Qiita pipeline を適用して本文を書き換える純関数。
 *
 * `remark-parse → pipeline transforms → remark-stringify` の順に実行する。
 * `skipImageUrlRewrite` が true のときは transformImage が副作用として
 * 吐き出す URL 書き換えをスキップするため、image 変換だけ抜いた pipeline を
 * 適用する (fork CI 対策)。
 */
function applyQiitaPipeline(
  body: string,
  options: Omit<PipelineOptions, 'source'>,
): string {
  function footnoteSyntaxPlugin(this: Processor): void {
    const data = this.data()
    // remark-gfm は表の書き出しも変え、原稿を変えていない記事まで Qiita で更新
    // されるため、脚注の構文だけを登録する。
    data.micromarkExtensions = [gfmFootnote()]
    data.fromMarkdownExtensions = [gfmFootnoteFromMarkdown()]
    addInlineFootnoteSyntax(data)
  }
  const transformPlugin = () => (tree: Root) => {
    applyZennToQiitaPipeline(tree, { ...options, source: body })
  }
  const processed = unified()
    .use(remarkParse)
    .use(footnoteSyntaxPlugin)
    .use(transformPlugin)
    .use(remarkStringify, {
      bullet: '-',
      fences: true,
      incrementListMarker: false,
      listItemIndent: 'one',
      emphasis: '_',
      strong: '*',
      handlers: {
        ...footnoteHandlers,
        ...footnoteUrlHandlers,
        image: stringifyImage,
      },
      join: [joinFootnoteContainerEnd],
    })
    .processSync(body)
  return String(processed)
}

/**
 * 生成済みの画像 URL から、commit SHA と `/images/...` 形式のパスを取り出す
 * 正規表現。
 */
const RAW_IMAGE_URL_PATTERN = new RegExp(
  `https://${RAW_GITHUBUSERCONTENT_HOST.replaceAll('.', '\\.')}` +
    `/${CANONICAL_GITHUB_OWNER}/${CANONICAL_GITHUB_REPO}` +
    `/(${COMMIT_SHA_PATTERN_SOURCE})(/${IMAGES_DIR_NAME}/[^\\s)"]+)`,
  'g',
)

/**
 * 既存の public/<slug>.md から引き継ぐ値。
 */
interface ExistingQiitaArticle {
  readonly merge: QiitaMergeSource
  /** `/images/...` 形式のパスから、記事に入っている commit SHA への対応 */
  readonly imageShas: ReadonlyMap<string, string>
}

function collectImageShas(body: string): ReadonlyMap<string, string> {
  const shas = new Map<string, string>()
  for (const [, sha, imagePath] of body.matchAll(RAW_IMAGE_URL_PATTERN)) {
    if (sha !== undefined && imagePath !== undefined && !shas.has(imagePath)) {
      shas.set(imagePath, sha)
    }
  }
  return shas
}

/**
 * 画像 URL に入れる commit SHA を決める。
 *
 * 常に最新の SHA を使うと、画像を変えていない記事まで URL が変わり、Qiita の
 * 記事が更新される。
 */
function selectImageSha(
  rootDir: string,
  imagePath: string,
  existingSha: string | undefined,
  latestSha: string,
): string {
  if (existingSha === undefined) {
    return latestSha
  }
  const repoRelativePath = imagePath.replace(/^\//, '')
  const existingBlobId = resolveBlobId(rootDir, existingSha, repoRelativePath)
  // どちらのコミットにも画像が無いと undefined どうしが一致するため、先に除く。
  if (existingBlobId === undefined) {
    return latestSha
  }
  const latestBlobId = resolveBlobId(rootDir, latestSha, repoRelativePath)
  return existingBlobId === latestBlobId ? existingSha : latestSha
}

/**
 * 既存の public/<slug>.md から、frontmatter の merge 対象と画像の commit SHA を
 * 読み込む。
 */
function readExistingQiitaArticle(filePath: string): ExistingQiitaArticle {
  if (!existsSync(filePath)) {
    return { merge: {}, imageShas: new Map() }
  }
  const raw = readFileSync(filePath, 'utf8')
  const parsed = matter(raw)
  const data = parsed.data as Record<string, unknown>
  const result: Record<string, unknown> = {}
  if (typeof data.id === 'string') {
    result.id = data.id
  }
  if (
    Array.isArray(data.tags) &&
    data.tags.every((tag) => typeof tag === 'string')
  ) {
    result.tags = data.tags
  }
  if (
    typeof data.organization_url_name === 'string' ||
    data.organization_url_name === null
  ) {
    result.organization_url_name = data.organization_url_name
  }
  if (typeof data.slide === 'boolean') {
    result.slide = data.slide
  }
  if (typeof data.updated_at === 'string') {
    result.updated_at = data.updated_at
  }
  return {
    merge: result as QiitaMergeSource,
    imageShas: collectImageShas(parsed.content),
  }
}

type SuspendResult = 'absent' | 'removed' | 'suspended'

/**
 * 既存の public/<slug>.md を、記事 ID を残したまま qiita-cli の投稿の対象から外す。
 * 記事 ID の無いファイルは削除する。
 *
 * 原稿から作り直さないのは、Qiita で使えない記法が下書きにあると生成が失敗し、
 * ほかの記事の公開まで止まるためである。
 */
function suspendQiitaArticle(filePath: string): SuspendResult {
  if (!existsSync(filePath)) {
    return 'absent'
  }
  const { data, content } = matter(readFileSync(filePath, 'utf8'))
  if (typeof data.id !== 'string' || data.id === '') {
    removeObsoleteFile(filePath)
    return 'removed'
  }
  // gray-matter は同じ内容の解析結果を使い回すため、data を直接は書き換えない。
  const composed = matter.stringify(content, { ...data, ignorePublish: true })
  writeArticleFile(filePath, composed, { id: data.id, ignorePublish: 'true' })
  return 'suspended'
}

/**
 * public/.allowlist マニフェストを書き出す純関数 I/O。
 *
 * basename (qiitaSlug) を 1 行 1 件でソート済みの形で出力する。末尾改行無し
 * (空ファイル時は `""` をそのまま書く)。
 */
function writeQiitaAllowlist(
  publicDir: string,
  basenames: readonly string[],
): void {
  const sorted = [...basenames].sort()
  const content = sorted.length === 0 ? '' : sorted.join('\n') + '\n'
  // 出力先 public/ が未作成のケース (generator 初回実行時など) に備えて
  // mkdir -p する。冪等。
  mkdirSync(publicDir, { recursive: true })
  writeFileSync(join(publicDir, '.allowlist'), content)
}

/**
 * runGenerator のメイン (純ロジック部)。
 *
 * 副作用は io/ 層に閉じ、戻り値で結果サマリを返す。
 */
export function runGenerator(options: GeneratorOptions): GeneratorResult {
  const clock = options.clock ?? systemClock
  const siteDir = join(options.rootDir, SITE_ARTICLES_DIR_NAME)
  const articlesDir = join(options.rootDir, ARTICLES_DIR_NAME)
  const publicDir = join(options.rootDir, PUBLIC_DIR_NAME)

  const sources = listSourceArticles(siteDir)

  const zennOutputs: string[] = []
  const qiitaOutputs: string[] = []
  const removedQiitaOutputs: string[] = []
  const suspendedQiitaOutputs: string[] = []
  const skippedDrafts: string[] = []
  const zennSlugEntries: SlugEntry[] = []
  const qiitaSlugEntries: SlugEntry[] = []
  const qiitaAllowlist: string[] = []

  const suspend = (qiitaSlug: string): SuspendResult => {
    const qiitaPath = join(publicDir, `${qiitaSlug}.md`)
    const result = suspendQiitaArticle(qiitaPath)
    if (result === 'removed') {
      removedQiitaOutputs.push(qiitaPath)
    }
    if (result === 'suspended') {
      suspendedQiitaOutputs.push(qiitaPath)
    }
    return result
  }
  const suspendAndRegister = (qiitaSlug: string, source: string): void => {
    qiitaSlugEntries.push({ slug: qiitaSlug, source })
    if (suspend(qiitaSlug) === 'suspended') {
      qiitaAllowlist.push(qiitaSlug)
    }
  }

  for (const src of sources) {
    const { frontmatter, body } = readArticleFile(src)
    if (frontmatter.published !== true) {
      skippedDrafts.push(src)
      if (typeof frontmatter.qiitaSlug === 'string') {
        suspendAndRegister(frontmatter.qiitaSlug, src)
      }
      continue
    }

    // --- Zenn 側 -----------------------------------------------------------
    if (frontmatter.zenn === true && typeof frontmatter.zennSlug === 'string') {
      zennSlugEntries.push({ slug: frontmatter.zennSlug, source: src })
      const zennFm = toZennFrontmatter(frontmatter)
      // Zenn 向け出力は本文を **加工しない**。frontmatter だけを再直列化し、
      // body は gray-matter が parse した `parsed.content` をそのまま貼る。
      // body は先頭に `\n` が付く (frontmatter 末尾の --- の直後改行) ため、
      // stringifyZennFrontmatter の結果 `---\n` にそのまま連結するだけで
      // 既存ファイルと byte 一致になる。
      const composed = stringifyZennFrontmatter(zennFm) + body
      const outPath = join(articlesDir, `${frontmatter.zennSlug}.md`)
      // expected frontmatter: byte-parity と独立 parse で一致確認
      writeArticleFile(outPath, composed, {
        title: zennFm.title,
        type: zennFm.type,
        topics: zennFm.topics,
        published: zennFm.published ? 'true' : 'false',
        published_at: zennFm.published_at,
      })
      zennOutputs.push(outPath)
    }

    // --- Qiita 側 ----------------------------------------------------------
    if (frontmatter.qiita === true && typeof frontmatter.qiitaSlug === 'string') {
      qiitaSlugEntries.push({ slug: frontmatter.qiitaSlug, source: src })
      qiitaAllowlist.push(frontmatter.qiitaSlug)
      const qiitaPath = join(publicDir, `${frontmatter.qiitaSlug}.md`)
      if (isFuturePublish(frontmatter.published_at, clock)) {
        // slug は上で登録済みのため、ここで登録すると衝突として失敗する。
        suspend(frontmatter.qiitaSlug)
        continue
      }
      const { merge, imageShas } = readExistingQiitaArticle(qiitaPath)
      // ignorePublish の最終判定は toQiitaFrontmatter に集約する。
      // clock を渡すことで「qiita:true かつ published:true かつ過去日」の
      // 条件下でのみ false に上書きされる。
      const qiitaFm = toQiitaFrontmatter(frontmatter, merge, clock)
      const transformedBody = options.skipImageUrlRewrite
        ? body
        : applyQiitaPipeline(body, {
            image: {
              resolveCommitSha: (imagePath) =>
                selectImageSha(
                  options.rootDir,
                  imagePath,
                  imageShas.get(imagePath),
                  options.commitSha,
                ),
            },
          })
      const composed = stringifyQiitaArticle(qiitaFm, transformedBody)
      writeArticleFile(qiitaPath, composed, {
        title: qiitaFm.title,
        tags: qiitaFm.tags,
        private: qiitaFm.private ? 'true' : 'false',
        ignorePublish: qiitaFm.ignorePublish ? 'true' : 'false',
      })
      qiitaOutputs.push(qiitaPath)
      continue
    }

    if (frontmatter.qiita === false && typeof frontmatter.qiitaSlug === 'string') {
      suspendAndRegister(frontmatter.qiitaSlug, src)
    }
  }

  // --- slug 衝突検出 ------------------------------------------------------
  detectSlugCollisions(zennSlugEntries)
  detectSlugCollisions(qiitaSlugEntries)

  // --- public allowlist manifest -----------------------------------------
  writeQiitaAllowlist(publicDir, qiitaAllowlist)

  // 原典から消えた slug の public/<slug>.md は上のループで拾えないため、
  // allowlist 検査で検出する。
  return {
    zennOutputs,
    qiitaOutputs,
    removedQiitaOutputs,
    suspendedQiitaOutputs,
    skippedDrafts,
  }
}
