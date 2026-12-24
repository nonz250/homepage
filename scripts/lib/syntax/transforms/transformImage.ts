import type { Image, Root } from 'mdast'
import { visit } from 'unist-util-visit'
import {
  CANONICAL_GITHUB_OWNER,
  CANONICAL_GITHUB_REPO,
  IMAGE_PATH_PATTERN,
  RAW_GITHUBUSERCONTENT_HOST,
} from '../../constants'
import { assertSafeImagePath } from '../../image-path-validator'

/**
 * 記事中の `/images/foo.png` 参照を `raw.githubusercontent.com` 経由の
 * 永続 URL に書き換える mdast transform。
 *
 * 用途:
 *   - Qiita 側で記事を配信する際、画像 URL は **絶対 URL** かつ外部ホスティング
 *     されている必要がある。本サイトではリポジトリ直下の `images/` 配下に
 *     画像を置いているため、commit SHA 付きの `raw.githubusercontent.com`
 *     URL に書き換えて参照させる。
 *
 * 契約:
 *   - 入力 `/images/<path>.ext` は `IMAGE_PATH_PATTERN` に合致し、さらに
 *     `assertSafeImagePath` の canonical form 検査 (posix.normalize 同一性
 *     および禁止部分文字列) もパスする必要がある。いずれか 1 つでも違反が
 *     あれば reject (throw) する二段防御。
 *   - 出力 URL:
 *     `https://<RAW_HOST>/<owner>/<repo>/<sha>/images/<path>.ext`
 *   - commit SHA は、画像のパスから SHA を返す関数として受け取る。画像ごとに
 *     違うコミットを指せるようにするため、全画像で共通の値にはしない。
 *   - 既に絶対 URL や相対パス (`./`, `../`) の画像は素通し。
 *   - `data:` / `//protocol-relative` / `http:` 混入時は他 transform
 *     (`transformImagePathForQiita` や PR-B 以降) で検査するため、
 *     本 transform ではそれらを素通しする (責務分離)。
 */

/**
 * 対象とするローカル画像パスの接頭辞 (= `/images/` で始まる)。
 *
 * 厳密な allowlist は `IMAGE_PATH_PATTERN` で行うが、そもそも `/images/` で
 * 始まらない画像は書き換え対象外として素通しするために接頭辞チェックを
 * 先に行う。
 */
const LOCAL_IMAGE_PATH_PREFIX = '/images/'

/**
 * エラーメッセージの共通接頭辞。運用ログと単体テストで grep しやすくする。
 */
export const INVALID_LOCAL_IMAGE_PATH_ERROR_PREFIX =
  '[transformImage] invalid local image path:'

/**
 * transformImage のオプション。
 *
 * `resolveCommitSha` は `/images/...` 形式のパスを受け取り、その画像の URL に
 * 入れる git commit SHA を返す。
 */
export interface TransformImageOptions {
  readonly resolveCommitSha: (imagePath: string) => string
  /**
   * オプショナル: owner/repo を差し替えるためのフック。default は
   * `CANONICAL_GITHUB_OWNER/REPO`。テストで他リポジトリを指す URL を生成
   * したい場合に上書きする。
   */
  readonly owner?: string
  readonly repo?: string
}

/**
 * `/images/...` ローカル画像パスを、commit SHA 入りの絶対 URL に書き換える。
 *
 * 副作用: image ノードの url フィールドを in-place で更新する。冪等性は
 * image url が既に絶対 URL の場合にスキップすることで担保される。
 */
export function transformImage(
  tree: Root,
  options: TransformImageOptions,
): void {
  const owner = options.owner ?? CANONICAL_GITHUB_OWNER
  const repo = options.repo ?? CANONICAL_GITHUB_REPO
  visit(tree, 'image', (node: Image) => {
    const url = node.url
    if (typeof url !== 'string' || url.length === 0) {
      return
    }
    if (!url.startsWith(LOCAL_IMAGE_PATH_PREFIX)) {
      return
    }
    if (!IMAGE_PATH_PATTERN.test(url)) {
      throw new Error(`${INVALID_LOCAL_IMAGE_PATH_ERROR_PREFIX} ${url}`)
    }
    // 二段防御: regex 通過後に posix.normalize / 禁止部分文字列の検査を
    // 独立経路で行い、どちらか一方でも違反を検出すれば throw する。
    // assertSafeImagePath が throw した場合は上位で fail-closed で止める
    // ことが目的のため、ここでは捕捉しない。
    assertSafeImagePath(url)
    const sha = options.resolveCommitSha(url)
    if (sha.length === 0) {
      throw new Error(
        `${INVALID_LOCAL_IMAGE_PATH_ERROR_PREFIX} commit SHA must be a non-empty string: ${url}`,
      )
    }
    node.url = buildRawImageUrl(owner, repo, sha, url)
  })
}

/**
 * owner / repo / sha / local path から絶対 URL を組み立てる純関数。
 *
 * local path は `/images/...` で始まる想定。先頭スラッシュを剥がして
 * `${host}/${owner}/${repo}/${sha}${path}` に連結する (path は先頭スラッシュ
 * 込みでそのまま末尾に付ける)。
 */
function buildRawImageUrl(
  owner: string,
  repo: string,
  sha: string,
  localPath: string,
): string {
  return `https://${RAW_GITHUBUSERCONTENT_HOST}/${owner}/${repo}/${sha}${localPath}`
}
