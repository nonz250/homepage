/**
 * Zenn Connect 互換の画像参照パスを Nuxt の公開アセットパスへ書き換える
 * remark プラグイン (Phase 1 最小版)。
 *
 * 記事中の `![](/images/foo.png)` のような参照は、Zenn CLI / Zenn Connect が
 * repo root 直下の `images/foo.png` を指す絶対パスとして解釈する。一方、
 * 本サイトでは `nitro.publicAssets` で root の `images/` を `/articles-images/`
 * に マウントしているため、配信パスを差し替える必要がある。
 *
 * `![](/images/foo.png =250x)` のように幅を付けた画像は、`image` ノードに
 * 変えてから同じ検査と書き換えをする。
 *
 * Phase 1 スコープ:
 *   - `/images/...` (= `ARTICLES_IMAGES_SOURCE_PATH`) で始まる URL のみ書換
 *   - `data:` で始まる URL はビルドを fail させる (XSS / データ埋め込み防止)
 *   - `//` で始まる URL (プロトコル相対) はビルドを fail させる
 *     (bash スクリプト `assert-no-external-images.sh` と同じ契約)
 *   - `http://` / `https://` の URL に幅を付けた書き方は、ビルドを fail させる
 *   - 幅の無い `http://` / `https://` と、`../` / `./` 等の相対パスは素通し
 *     (path traversal の厳格化は Phase 2 の sanitize 強化で扱う)
 */
import { SKIP, visit } from 'unist-util-visit'
import type { Root, Image, Link, Nodes, Text } from 'mdast'
import {
  ARTICLES_IMAGES_PUBLIC_PATH,
  ARTICLES_IMAGES_SOURCE_PATH,
} from '../../constants/content-security'
import { invalidImageWidthError, parseImageSize } from './parseImageSize'

/**
 * ビルド fail の対象となる URL プレフィックス。
 * Nuxt Content の markdown パイプラインからビルド時に throw するため、
 * 攻撃者が混入させた危険な画像参照はデプロイ前に必ず検知される。
 */
const FORBIDDEN_URL_PREFIXES = ['data:', '//'] as const

/**
 * エラーメッセージ。テストや運用ログで同一トークンを検索できるよう
 * 定数化しておく。
 */
export const FORBIDDEN_IMAGE_URL_ERROR_PREFIX =
  '[remarkZennImage] forbidden image URL:'

export const EXTERNAL_IMAGE_WIDTH_ERROR_PREFIX =
  '[remarkZennImage] external image with a width:'

const EXTERNAL_URL_PATTERN = /^https?:\/\//i
const IMAGE_START_PATTERN = /!\[[^[]*\]\(\s*$/
const WIDTH_AFTER_URL_PATTERN =
  /^\s+(?:(?:"[^"]*"|'[^']*'|\([^)]*\))\s+)?=[^)]*\)?/

const SIZE_IN_URL_PATTERN = /\.\w+\s*=/

const REPLACED_NODE_COUNT = 1

/**
 * remark プラグイン本体。Nuxt Content v3 の markdown パイプラインから
 * `remarkPlugins` として渡される。
 *
 * 実装は幅付きの画像を image ノードに変えたあと、mdast を走査して
 * image ノードの `url` を検査し、禁止プレフィックスに該当すれば throw、
 * `ARTICLES_IMAGES_SOURCE_PATH` で始まる場合のみパス置換する。
 */
export default function remarkZennImage() {
  return (tree: Root): void => {
    assertNoSizedExternalImage(tree)
    replaceSizedImages(tree)
    visit(tree, 'image', (node: Image) => {
      const url = node.url
      if (typeof url !== 'string' || url.length === 0) {
        return
      }
      assertNotForbidden(url)
      // リンクの中の URL は自動リンクにならず、幅を持つ image になる。
      const width = node.data?.hProperties?.width
      if (width !== undefined && EXTERNAL_URL_PATTERN.test(url)) {
        throw externalImageWidthError(`![${node.alt ?? ''}](${url} =${width}x)`)
      }
      if (shouldRewrite(url)) {
        // `=250x` の前の空白が無いか全角だと、幅まで URL として読まれる。
        if (SIZE_IN_URL_PATTERN.test(url)) {
          throw invalidImageWidthError(`![${node.alt ?? ''}](${url})`)
        }
        node.url = rewriteImagePath(url)
      }
    })
  }
}

// URL が自動リンクになって文章が 3 つのノードに分かれるので、1 つの text だけを
// 読む parseImageSize では見つけられない。
function assertNoSizedExternalImage(tree: Root): void {
  visit(tree, 'link', (node: Link, index, parent) => {
    if (parent === undefined || index === undefined) {
      return
    }
    const textBefore = parent.children.slice(0, index).map(toTextValue).join('')
    const [, next] = parent.children.slice(index)
    const start = textBefore.match(IMAGE_START_PATTERN)
    const end = next && toTextValue(next).match(WIDTH_AFTER_URL_PATTERN)
    if (start && end) {
      throw externalImageWidthError(`${start[0]}${node.url}${end[0]}`)
    }
  })
}

function externalImageWidthError(source: string): Error {
  return new Error(
    `${EXTERNAL_IMAGE_WIDTH_ERROR_PREFIX} ${source} ` +
      '(ほかのサイトの画像は使えない。画像を images/ に置き、' +
      '![代替テキスト](/images/sample.png =250x) のように書く)',
  )
}

function toTextValue(node: Nodes): string {
  return node.type === 'text' ? node.value : ''
}

function replaceSizedImages(tree: Root): void {
  visit(tree, 'text', (node: Text, index, parent) => {
    if (parent === undefined || index === undefined) {
      return
    }
    const replacement = parseImageSize(node.value)
    parent.children.splice(index, REPLACED_NODE_COUNT, ...replacement)
    return [SKIP, index + replacement.length]
  })
}

/**
 * URL が禁止プレフィックスに該当する場合、説明的なエラーを throw する。
 *
 * `data:` と `//` はビルド時点で混入を拒否する契約。`data:` は記事
 * Markdown 中に base64 画像を直接埋め込まれるリスクを、`//` は
 * プロトコル相対 URL による外部ホスト読み込みを、それぞれブロックする。
 */
function assertNotForbidden(url: string): void {
  for (const prefix of FORBIDDEN_URL_PREFIXES) {
    if (url.startsWith(prefix)) {
      throw new Error(`${FORBIDDEN_IMAGE_URL_ERROR_PREFIX} ${url}`)
    }
  }
}

/**
 * URL を書き換え対象として扱うか判定する。
 *
 * `ARTICLES_IMAGES_SOURCE_PATH` (= `/images/`) で始まる URL のみ対象。
 * それ以外 (絶対 URL、相対パス、空文字) は素通しする。
 * 禁止プレフィックス (`data:` / `//`) は `assertNotForbidden` で事前に
 * 排除されているため、ここに到達する時点でいずれかの「安全な」形式である。
 */
function shouldRewrite(url: string): boolean {
  return url.startsWith(ARTICLES_IMAGES_SOURCE_PATH)
}

/**
 * `/images/foo.png` → `/articles-images/foo.png` への純粋な置換。
 *
 * 先頭の `ARTICLES_IMAGES_SOURCE_PATH` 分だけを剥がし、
 * `ARTICLES_IMAGES_PUBLIC_PATH` に連結する。クエリやフラグメントも
 * そのまま保持する (文字列操作のみで副作用なし)。
 */
function rewriteImagePath(url: string): string {
  return (
    ARTICLES_IMAGES_PUBLIC_PATH + url.slice(ARTICLES_IMAGES_SOURCE_PATH.length)
  )
}
