import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { normalizePreviewFlag } from './utils/env/isPreview'
import { loadArticlesFromFs } from './utils/prerender/loadArticlesFromFs'
import { buildPrerenderRoutes } from './utils/prerender/buildPrerenderRoutes'
import { buildTagsIndex } from './utils/prerender/buildTagsIndex'
import { collectSlugEntriesFromDirs } from './utils/prerender/collectSlugEntriesFromDirs'
import {
  detectSlugCollisions,
  formatSlugCollisionError,
} from './utils/prerender/detectSlugCollisions'
import { ARTICLES_TAG_ROUTE_PREFIX } from './constants/tags'
import { RSS_FEED_PATH } from './constants/rss'
import { CODE_LANGUAGES } from './constants/codeLanguages'
import { CODE_THEME } from './constants/codeTheme'
import { buildOgpInputs } from './utils/ogp/buildOgpInputs'
import { writeArticleOgpPngs } from './utils/ogp/writeArticleOgpPngs'
import { buildOgpFontBuffer } from './utils/ogp/buildOgpFontBuffer'
import { loadOgpLogoBuffer } from './utils/ogp/loadOgpLogoBuffer'
import {
  OGP_FONT_FIXED_CHARACTERS,
  OGP_FONT_SOURCE_RELATIVE,
} from './constants/ogpFont'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import remarkInlineFootnote from './utils/markdown/remarkInlineFootnote'
import remarkZennImage from './utils/markdown/remarkZennImage'
import remarkImageCaption from './utils/markdown/remarkImageCaption'
import remarkZennContainer from './utils/markdown/remarkZennContainer'
import remarkGithubAlert from './utils/markdown/remarkGithubAlert'
import remarkZennBareUrl from './utils/markdown/remarkZennBareUrl'
import remarkZennEmbed from './utils/markdown/remarkZennEmbed'
import remarkZennCard from './utils/markdown/remarkZennCard'
import remarkZennTweet from './utils/markdown/remarkZennTweet'
import remarkZennGist from './utils/markdown/remarkZennGist'
import remarkZennHtmlEmbed from './utils/markdown/remarkZennHtmlEmbed'
import remarkZennMermaid from './utils/markdown/remarkZennMermaid'
import remarkZennCodeBlock from './utils/markdown/remarkZennCodeBlock'
import remarkLineBreak from './utils/markdown/remarkLineBreak'
import rehypeFootnoteLabel from './utils/markdown/rehypeFootnoteLabel'
import rehypeAssertNoZennLeftovers from './utils/markdown/rehypeAssertNoZennLeftovers'
import type { FetchOgpFn } from './utils/markdown/remarkZennCard'
import type { OgpFailure } from './utils/ogp/fetchOgp'
import { loadGitHubCode, type LoadGitHubCodeFn } from './utils/github/loadGitHubCode'
import { fetchOgp } from './utils/ogp/fetchOgp'
import { createNodeHttpClient } from './utils/ogp/httpClient.node'
import { createFileSystemOgpCache } from './utils/ogp/ogpCache'
import { extractOgp } from './utils/ogp/extractOgp'
import { downloadImage } from './utils/ogp/downloadImage'
import { sanitizeOgp } from './utils/ogp/sanitizeOgp'
import {
  OGP_FETCH_MAX_BYTES,
  OGP_FETCH_MAX_REDIRECTS,
  OGP_FETCH_TIMEOUT_MS,
  OGP_IMAGE_HEIGHT,
  OGP_IMAGE_WIDTH,
  OGP_USER_AGENT,
} from './constants/ogp'
import {
  DEFAULT_OG_IMAGE_PATH,
  OGP_IMAGE_MIME_TYPE,
  SITE_DEFAULT_OG_IMAGE_ALT,
} from './constants/seo'
import { assertBaseUrl } from './utils/seo/assertBaseUrl'
import { buildAbsoluteUrl } from './utils/seo/buildAbsoluteUrl'

// CONTENT_PREVIEW 環境変数を正規化した上で、本番ビルドでは常に無効化する。
// `normalizePreviewFlag` は純関数なのでここで評価して runtimeConfig に固める。
const isPreviewEnv = normalizePreviewFlag(process.env.CONTENT_PREVIEW)
const isProductionBuild = process.env.NODE_ENV === 'production'
const isContentPreviewEnabled = isPreviewEnv && !isProductionBuild

/**
 * サイト baseUrl の単一ソース。
 *
 * `runtimeConfig.public.baseUrl` と `app.head.meta` の og:image 等を
 * 全て同一の literal から組み立てるためにトップレベル定数として固める。
 * production build の検証は `assertBaseUrl` を即時実行することで build 時に
 * fail-closed する。
 */
const SITE_BASE_URL = 'https://nozomi.bike'
assertBaseUrl(SITE_BASE_URL, { isProduction: isProductionBuild })

/** 既定 OG 画像の絶対 URL (記事ページが上書きしない場合の fallback) */
const DEFAULT_OG_IMAGE_ABSOLUTE_URL = buildAbsoluteUrl(
  SITE_BASE_URL,
  DEFAULT_OG_IMAGE_PATH,
)

// ES Module 上で __dirname を取得するための定型処理。
// nuxt.config.ts は Nuxt ランタイム経由で評価されるため、
// import.meta.url が利用できる。
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// リポジトリ root 直下の記事ソースディレクトリ (v4)。
// v3 まで参照していた articles/ は generator の出力 (scripts/) になり、
// frontend は原典である site-articles/ のみを読み込む。`articles/` 側は
// Zenn Connect の入力として残るが、本サイトのビルドでは使わない。
const SITE_ARTICLES_DIR = resolve(__dirname, '../site-articles')
// Zenn CLI (`npx zenn preview`) は `/images/*` を repo root 直下の `images/`
// から配信する仕様。articles/ と site-articles/ の双方で同じパス記法
// (`/images/<slug>/foo.png`) を使えるよう、Nuxt 側の static 配信元も root の
// `images/` に合わせる。
const ARTICLES_IMAGES_DIR = resolve(__dirname, '../images')

/**
 * 記事 slug 衝突検知の対象ディレクトリ一覧 (v4)。
 * v4 では source が単一ディレクトリ (site-articles/) に統一されたため、
 * 異ディレクトリ間の衝突は起こらない。純関数 API を維持しつつ単一要素で
 * 呼び出す (slugs が OS 側で重複することは FS の仕様上起こり得ないので
 * 実質 no-op の安全網として残す)。
 */
const ARTICLE_SOURCE_DIRS = [SITE_ARTICLES_DIR] as const

// 自作 remark プラグイン (Zenn 互換画像パス書き換え) の絶対パス。
// @nuxtjs/mdc が生成する `mdc-imports.mjs` は `src` が指定されていれば
// そこから import するため、package 解決に失敗する警告を避けられる。
const REMARK_ZENN_IMAGE_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennImage.ts',
)

/**
 * 自作 remark プラグイン (`remarkZennContainer`) の絶対パス。
 * Zenn 独自のコンテナ記法 (`:::message` / `:::details`) を MDC
 * コンポーネント (`zenn-message` / `zenn-details`) に橋渡しする。
 */
const REMARK_ZENN_CONTAINER_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennContainer.ts',
)

const REMARK_ZENN_BARE_URL_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennBareUrl.ts',
)

/**
 * 自作 remark プラグイン (`remarkZennEmbed`) の絶対パス。
 * Zenn 独自の埋め込み記法 (`@[youtube](...)` 等) を MDC 埋め込み
 * コンポーネントに橋渡しし、URL/ID の正規化とバリデーションも行う。
 */
const REMARK_ZENN_EMBED_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennEmbed.ts',
)

/**
 * 自作 remark プラグイン (`remarkZennCard`) の絶対パス。
 * Zenn 独自の外部リンクカード記法 (`@[card](url)`) を build 時に
 * OGP 取得付きで MDC コンポーネントに変換する。
 */
const REMARK_ZENN_CARD_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennCard.ts',
)

/**
 * 自作 remark プラグイン (`remarkZennTweet`) の絶対パス。
 * `@[tweet](URL)` を `<zenn-embed-tweet>` MDC コンポーネントに変換する。
 */
const REMARK_ZENN_TWEET_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennTweet.ts',
)

/**
 * 自作 remark プラグイン (`remarkZennGist`) の絶対パス。
 * `@[gist](URL)` を `<zenn-embed-gist>` MDC コンポーネントに変換する。
 */
const REMARK_ZENN_GIST_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennGist.ts',
)

const REMARK_ZENN_HTML_EMBED_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennHtmlEmbed.ts',
)

/**
 * 自作 remark プラグイン (`remarkZennMermaid`) の絶対パス。
 * ` ```mermaid ` コードフェンスを `<zenn-mermaid>` MDC コンポーネントに
 * 変換し、クライアント側での動的 import 描画に橋渡しする。
 */
const REMARK_ZENN_MERMAID_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennMermaid.ts',
)

const REMARK_ZENN_CODE_BLOCK_PATH = resolve(
  __dirname,
  './utils/markdown/remarkZennCodeBlock.ts',
)

const REMARK_INLINE_FOOTNOTE_PATH = resolve(
  __dirname,
  './utils/markdown/remarkInlineFootnote.ts',
)

const REMARK_GITHUB_ALERT_PATH = resolve(
  __dirname,
  './utils/markdown/remarkGithubAlert.ts',
)

const REMARK_IMAGE_CAPTION_PATH = resolve(
  __dirname,
  './utils/markdown/remarkImageCaption.ts',
)

const REMARK_LINE_BREAK_PATH = resolve(
  __dirname,
  './utils/markdown/remarkLineBreak.ts',
)

const REHYPE_FOOTNOTE_LABEL_PATH = resolve(
  __dirname,
  './utils/markdown/rehypeFootnoteLabel.ts',
)

/**
 * 自作 rehype プラグイン (`rehypeAssertNoZennLeftovers`) の絶対パス。
 * 未対応 Zenn 記法 (`@[card]` / `:::warning` 等) が rehype 段階で残留
 * していた場合にビルドを fail させる安全網。
 */
const REHYPE_ASSERT_NO_ZENN_LEFTOVERS_PATH = resolve(
  __dirname,
  './utils/markdown/rehypeAssertNoZennLeftovers.ts',
)

/**
 * KaTeX の組み込み CSS へのパス。`katex` パッケージが提供する
 * `dist/katex.min.css` を Nuxt の `css` オプションで読み込むことで、
 * `rehype-katex` が生成する `.katex` 要素に適切なフォント/レイアウトが
 * 適用される。直書きせず named 定数として切り出し、依存先パスが変わった
 * ときの影響範囲を 1 箇所に閉じ込める。
 */
const KATEX_CSS_PATH = 'katex/dist/katex.min.css'

/** articles 画像を公開配信するパス */
const ARTICLES_IMAGES_BASE_URL = '/articles-images'

/**
 * OGP 画像を書き出す publicDir 配下のサブディレクトリ名。
 * nitro の publicDir (`.output/public`) 配下に `/ogp/<slug>.png` として配置される。
 */
const OGP_OUTPUT_SUBDIR = 'ogp'

/**
 * Satori に渡す Noto Sans JP のソースフォント (WOFF) の絶対パス。
 *
 * 旧来は subset 済みの woff を public/fonts に commit していたが、
 * 新規記事タイトルの追従漏れで豆腐化する事故を避けるため、
 * `nitro:build:public-assets` hook 内で `buildOgpFontBuffer` が
 * このソース WOFF を読み込んで都度 subset 化する設計に変更した。
 */
const OGP_FONT_SOURCE_PATH = resolve(__dirname, OGP_FONT_SOURCE_RELATIVE)

/**
 * Satori OGP テンプレートの footer に焼き込むロゴ画像 (PNG) の絶対パス。
 * `loadOgpLogoBuffer` で Buffer を取り、`data:image/png;base64,...` の
 * data URI に変換して `writeArticleOgpPngs` に渡す。
 *
 * favicon (`/icon.png`) と同一ファイルを共用するため、
 * 差し替え時は OGP 画像への影響も併せて確認すること。
 */
const OGP_LOGO_PATH = resolve(__dirname, 'public/icon.png')

/** OGP テンプレートに焼き込むロゴ data URI の MIME prefix */
const OGP_LOGO_DATA_URI_PREFIX = 'data:image/png;base64,'

/** 予約投稿判定などに用いる prerender 実行時刻は常に現在時刻とする */
const getBuildTime = (): Date => new Date()

/**
 * OGP 取得関数を組み立てる。
 *
 *   - `NO_NETWORK_FETCH=1` (CI, ユニットテスト等) のときは常に failure を
 *     返す stub を返す (外部 fetch を 1 回も呼ばない)。
 *   - それ以外は `createNodeHttpClient` + `createFileSystemOgpCache` +
 *     `extractOgp` + `downloadImage` + `sanitizeOgp` を合成した本番実装を返す。
 *
 * 失敗時は remarkZennCard が fallback カードに倒すため、generate 全体は
 * 継続する。
 */
function buildFetchOgp(): FetchOgpFn {
  if (process.env.NO_NETWORK_FETCH === '1') {
    return async (url: string) => {
      const failure: OgpFailure = {
        ok: false,
        url,
        reason: 'no_network_fetch',
      }
      return failure
    }
  }
  const client = createNodeHttpClient()
  const cache = createFileSystemOgpCache()
  const imageDownloader = async (imageUrl: string): Promise<string | null> => {
    return downloadImage(imageUrl, { client })
  }
  return async (url: string) =>
    fetchOgp(url, {
      client,
      cache,
      sanitize: sanitizeOgp,
      // `extractOgp` は async (`Promise<RawOgp>`) だが fetchOgp 側は sync /
      // async 両対応 (`await` する) なのでそのまま渡せる。
      extractOgp,
      httpOptions: {
        timeoutMs: OGP_FETCH_TIMEOUT_MS,
        maxBytes: OGP_FETCH_MAX_BYTES,
        maxRedirects: OGP_FETCH_MAX_REDIRECTS,
        userAgent: OGP_USER_AGENT,
        credentials: 'omit',
      },
      now: () => Date.now(),
      imageDownloader,
    })
}

function buildLoadGitHubCode(): LoadGitHubCodeFn {
  if (process.env.NO_NETWORK_FETCH === '1') {
    return async () => ({ ok: false, reason: 'no_network_fetch' })
  }
  const client = createNodeHttpClient()
  return (file) => loadGitHubCode(file, client)
}

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  // SSG (prerender) を有効化するため、SSR を明示的に true に設定する。
  // Nuxt 3 のデフォルトは true だが、設計 v4 の 6.3 節に従って明示する。
  ssr: true,

  // 省略すると、Nuxt 4 は app/ に router.options.ts 以外のファイルが
  // 置かれた時点で srcDir を app/ に切り替え、pages/ などを読まなくなる。
  srcDir: '.',

  modules: [
    '@nuxt/content',
  ],

  // Nuxt Content v3 のモジュールオプション。
  // remarkZennImage は Zenn 互換の `/images/...` 参照を
  // `/articles-images/...` に書き換える最小プラグイン (Phase 1)。
  //
  // `@nuxt/content` の parser は `instance` を優先し、未指定なら
  // key 名 (`remark-zenn-image`) から dynamic import しようとする。
  // `@nuxtjs/mdc` の mdc-imports 生成は `src` を見る。
  // 両パイプラインを満たすため instance / src の両方を指定する。
  content: {
    build: {
      markdown: {
        highlight: { theme: CODE_THEME, langs: [...CODE_LANGUAGES] },
        // Zenn 互換記法を Nuxt Content の MDC / HAST パイプラインに繋ぐ
        // プラグイン群。Nuxt Content v3 (`@nuxtjs/mdc`) のデフォルトには
        // `remark-mdc` / `remark-gfm` / `remark2rehype` が含まれるため、
        // ここに追加したユーザー plugin はそれらの **後** に走る。
        //
        // remark の適用順序 (`Object.entries` 挿入順で `processor.use`):
        //   1. `remark-inline-footnote`: 文の中の `^[内容]` を `[^1]` と同じ脚注に
        //      変換。脚注の内容も後ろのプラグインに処理させるため、先頭に置く
        //   2. `remark-github-alert`:   `> [!NOTE]` などの囲みを、`:::message` と
        //      同じ `zenn-message` に変換。`[!NOTE]` のすぐ下の行に書いた
        //      `:::details 題名` は、`[!NOTE]` の行を先に取り除かないと 3 が
        //      読み取れないため、3 の前に置く
        //   3. `remark-zenn-container`: `:::message` / `:::details` を
        //      `zenn-*` MDC コンテナに昇格 / リネーム
        //   4. `remark-zenn-bare-url`:  URL だけの段落を `@[service](url)` と
        //      同じ形に書き換える。GitHub のファイルの URL は、build 時に
        //      中身を取得して `<zenn-embed-git-hub>` に変換する。
        //      `:::details` の中の段落を見つけるために 3 より後、書き換えた
        //      段落を渡すために `@[ ]` の処理より前に置く
        //   5. `remark-zenn-embed`:     `@[service](url)` を
        //      `zenn-embed-*` MDC コンテナに昇格 (URL 正規化 + バリデーション)
        //   6. `remark-zenn-card`:      `@[card](url)` を `zenn-embed-card` に
        //      昇格し、build 時に OGP を取得して props を埋め込む
        //      (NO_NETWORK_FETCH=1 時は failure stub で fallback)
        //   7. `remark-zenn-tweet`:     `@[tweet](url)` を `zenn-embed-tweet` に
        //      昇格 (Twitter/X URL から Tweet ID 抽出 + バリデーション)
        //   8. `remark-zenn-gist`:      `@[gist](url)` を `zenn-embed-gist` に
        //      昇格 (Gist URL から user/id 抽出 + バリデーション)
        //   9. `remark-zenn-html-embed`: ` ```html-embed ` コードフェンスを
        //      `<zenn-html-embed>` に昇格 (使えない URL と大きさは build fail)
        //  10. `remark-zenn-mermaid`:   ` ```mermaid ` コードフェンスを
        //      `<zenn-mermaid>` MDC コンポーネントに昇格 (クライアント側で
        //      動的 import して描画)
        //  11. `remark-zenn-code-block`: コードブロックの言語指定から
        //      ファイル名と差分の指定を取り出し、ファイル名があれば
        //      `<zenn-code-block>` で包む。`html-embed` と `mermaid` の図を
        //      対象にしないよう、`remark-zenn-html-embed` と
        //      `remark-zenn-mermaid` の後に置く
        //  12. `remark-zenn-image`:     Zenn の `/images/...` を
        //      `/articles-images/...` に書き換え、`=250x` の幅を画像に付ける
        //  13. `remark-image-caption`:  画像のすぐ下の行の `*文章*` を
        //      `figcaption` に変換。幅付きの画像は 12 より前では画像に
        //      なっておらず、15 より後では画像の次の行かどうかを判定
        //      できないため、12 の直後に置く
        //  14. `remark-math`:           `$...$` / `$$...$$` を math ノードに
        //                               昇格 (後段 rehype-katex が HTML 化)
        //  15. `remark-line-break`:     段落の中の改行を `<br>` に変換。
        //      先に変換すると `:::message alert` と `:::details` の本文の
        //      前後に余分な `<br>` が付くため、最後に置く
        //
        // rehype:
        //   1. `rehype-katex`:                     math ノードを KaTeX HTML に変換
        //   2. `rehype-footnote-label`:            脚注の見出しを日本語に変換
        //   3. `rehype-assert-no-zenn-leftovers`:  末尾に配置。未対応記法が
        //                                          残っていれば throw して
        //                                          build fail させる安全網
        remarkPlugins: {
          'remark-inline-footnote': {
            instance: remarkInlineFootnote,
            src: REMARK_INLINE_FOOTNOTE_PATH,
            options: {},
          },
          'remark-github-alert': {
            instance: remarkGithubAlert,
            src: REMARK_GITHUB_ALERT_PATH,
            options: {},
          },
          'remark-zenn-container': {
            instance: remarkZennContainer,
            src: REMARK_ZENN_CONTAINER_PATH,
            options: {},
          },
          'remark-zenn-bare-url': {
            instance: remarkZennBareUrl,
            src: REMARK_ZENN_BARE_URL_PATH,
            options: {
              loadGitHubCode: buildLoadGitHubCode(),
            },
          },
          'remark-zenn-embed': {
            instance: remarkZennEmbed,
            src: REMARK_ZENN_EMBED_PATH,
            options: {},
          },
          'remark-zenn-card': {
            instance: remarkZennCard,
            src: REMARK_ZENN_CARD_PATH,
            options: {
              fetchOgp: buildFetchOgp(),
            },
          },
          'remark-zenn-tweet': {
            instance: remarkZennTweet,
            src: REMARK_ZENN_TWEET_PATH,
            options: {},
          },
          'remark-zenn-gist': {
            instance: remarkZennGist,
            src: REMARK_ZENN_GIST_PATH,
            options: {},
          },
          'remark-zenn-html-embed': {
            instance: remarkZennHtmlEmbed,
            src: REMARK_ZENN_HTML_EMBED_PATH,
            options: {},
          },
          'remark-zenn-mermaid': {
            instance: remarkZennMermaid,
            src: REMARK_ZENN_MERMAID_PATH,
            options: {},
          },
          'remark-zenn-code-block': {
            instance: remarkZennCodeBlock,
            src: REMARK_ZENN_CODE_BLOCK_PATH,
            options: {},
          },
          'remark-zenn-image': {
            instance: remarkZennImage,
            src: REMARK_ZENN_IMAGE_PATH,
            options: {},
          },
          'remark-image-caption': {
            instance: remarkImageCaption,
            src: REMARK_IMAGE_CAPTION_PATH,
            options: {},
          },
          'remark-math': {
            instance: remarkMath,
            options: {},
          },
          'remark-line-break': {
            instance: remarkLineBreak,
            src: REMARK_LINE_BREAK_PATH,
            options: {},
          },
        },
        rehypePlugins: {
          'rehype-katex': {
            instance: rehypeKatex,
            options: {},
          },
          'rehype-footnote-label': {
            instance: rehypeFootnoteLabel,
            src: REHYPE_FOOTNOTE_LABEL_PATH,
            options: {},
          },
          'rehype-assert-no-zenn-leftovers': {
            instance: rehypeAssertNoZennLeftovers,
            src: REHYPE_ASSERT_NO_ZENN_LEFTOVERS_PATH,
            options: {},
          },
        },
      },
    },
  },

  runtimeConfig: {
    // ビルド時に書き出すタグ index (JSON 文字列)。
    // 実値は `nitro:config` hook で決定し、server handler
    // (`server/routes/tags.json.get.ts`) から参照する。
    // server 専用の情報なので `public` 配下には置かない。
    tagsIndexJson: '{}',
    // server handler の import.meta.url は bundle 先の buildDir を指すため、
    // そこからの相対パスでは記事ディレクトリを解決できない。
    articlesSourceDir: SITE_ARTICLES_DIR,
    public: {
      // サーバ/クライアントで共有されるプレビュー制御フラグ。
      // `CONTENT_PREVIEW` の正規化結果と NODE_ENV の組み合わせで決定する。
      // クライアント側からも参照するため `public` に配置する。
      contentPreview: isContentPreviewEnabled,
      baseUrl: SITE_BASE_URL,
      // GTM コンテナ ID。未設定時は空文字フォールバック、plugins/gtm.client.ts 側で fail-closed。
      gtmId: process.env.NUXT_PUBLIC_GTM_ID ?? '',
    },
  },

  nitro: {
    // Zenn Connect / Zenn CLI 互換のため、リポジトリ root 直下の
    // `images/` を `/articles-images/` として静的配信する。remarkZennImage が
    // Markdown 内の `/images/...` を `/articles-images/...` に書換える。
    publicAssets: [
      {
        dir: ARTICLES_IMAGES_DIR,
        baseURL: ARTICLES_IMAGES_BASE_URL,
      },
    ],
    prerender: {
      // 参照切れ (dead link) がある場合、静的ホスティングで 404 を
      // 生みやすいので build 時に検知して失敗させる。
      failOnError: true,
      // ページ内の <a> 要素をたどって追加ルートを検出する。
      // 既知の動的ルートは `routes` / `nitro:config` hook で明示する。
      crawlLinks: true,
      // 明示的に prerender する静的ルート。articles 個別ページの
      // 動的ルートは `nitro:config` hook 内で追加する。
      // `/feed.xml` は Phase 4 Batch A の RSS 配信パス。generate 時に
      // `.output/public/feed.xml` として emit される。
      routes: ['/', '/articles', RSS_FEED_PATH],
    },
  },

  hooks: {
    // ビルド時に articles の frontmatter を列挙し、prerender 対象に追加する。
    // Nuxt Content v3 の `queryCollection` は server runtime API なので
    // build hook からは使えない。gray-matter で frontmatter を直接パースする
    // fallback を採用。
    //
    // タグ index は nitro server handler (`server/routes/tags.json.get.ts`)
    // 経由で `/tags.json` として配信する。prerender 時に `crawlLinks` で
    // 踏まれたときにも静的ファイル `.output/public/tags.json` が emit される。
    // その生データ (JSON 文字列) は `runtimeConfig.tagsIndexJson` としてここで
    // 固めて server handler に渡す。
    'nitro:config'(nitroConfig) {
      // @nuxtjs/mdc はテーマの全データを公開用の設定に写す。
      // 残すと、コードの無いページも含めて全ページの HTML に埋め込まれる。
      // 元のオブジェクトは @nuxtjs/mdc の生成ファイルにも使われるので、書き換えない。
      const publicMdc = nitroConfig.runtimeConfig?.public?.mdc
      if (publicMdc?.highlight) {
        publicMdc.highlight = { ...publicMdc.highlight, theme: undefined }
      }
      // dev モード (nuxt dev) では prerender 経路自体が無効なため早期 return。
      if (nitroConfig.dev) {
        return
      }
      // articles/ と site-articles/ に同じ slug の記事が存在するとどちらが
      // 優先されるか不定になるため、ビルドを明示的に失敗させる。
      const collisions = detectSlugCollisions(
        collectSlugEntriesFromDirs(ARTICLE_SOURCE_DIRS),
      )
      if (collisions.length > 0) {
        throw new Error(formatSlugCollisionError(collisions))
      }
      const nodeEnv = process.env.NODE_ENV
      // production build では preview を必ず false に倒す (fail-closed)。
      // それ以外 (local generate 等) は CONTENT_PREVIEW の値を尊重する。
      const preview =
        nodeEnv === 'production'
          ? false
          : normalizePreviewFlag(process.env.CONTENT_PREVIEW)
      const articles = loadArticlesFromFs(ARTICLE_SOURCE_DIRS)
      const buildTime = getBuildTime()
      const routes = buildPrerenderRoutes(articles, buildTime, {
        preview,
        nodeEnv,
      })
      // タグ index をビルド時点で確定し、prerender 対象のタグページ URL と
      // server handler が返す JSON の両方を同じデータから生成する
      // (両者がズレるとタグページ 404 の原因になる)。
      const tagsIndex = buildTagsIndex(articles, buildTime, {
        preview,
        nodeEnv,
      })
      const tagRoutes = Object.keys(tagsIndex).map(
        (tag) => `${ARTICLES_TAG_ROUTE_PREFIX}${tag}`,
      )
      nitroConfig.prerender = nitroConfig.prerender ?? {}
      nitroConfig.prerender.routes = [
        ...(nitroConfig.prerender.routes ?? []),
        ...routes,
        ...tagRoutes,
        // `/tags.json` 自体も prerender 対象に含めることで、
        // generate 成果物 `.output/public/tags.json` として emit される。
        '/tags.json',
      ]
      // server handler がランタイムで参照するデータ。`tagsIndex` そのものでも
      // 良いが、runtimeConfig 上は JSON 文字列として固めた方が h3 側で
      // `JSON.parse` → 返却の単純な経路で済む。
      nitroConfig.runtimeConfig = nitroConfig.runtimeConfig ?? {}
      nitroConfig.runtimeConfig.tagsIndexJson = JSON.stringify(tagsIndex)
    },

    // 公開対象の記事ごとに OGP PNG を並列生成し、`.output/public/ogp/<slug>.png`
    // に書き出す。`nitro:build:public-assets` は public/ の初期コピー後、
    // Nitro server ビルドの前に呼ばれるため、ここで書き込めば static asset と
    // して扱える。preview モードでは素の content が OGP に漏れるリスクを避け
    // るためスキップする (設計 v4 C-B)。
    async 'nitro:build:public-assets'(nitro) {
      const nodeEnv = process.env.NODE_ENV
      const preview =
        nodeEnv === 'production'
          ? false
          : normalizePreviewFlag(process.env.CONTENT_PREVIEW)
      if (preview) {
        return
      }
      const articles = loadArticlesFromFs(ARTICLE_SOURCE_DIRS)
      const buildTime = getBuildTime()
      const entries = buildOgpInputs(articles, {
        preview,
        nodeEnv,
        buildTime,
      })
      if (entries.length === 0) {
        return
      }
      // 公開対象記事のタイトル文字を集約し、build 時に Noto Sans JP を subset
      // 化したフォント Buffer を作る。新規記事に subset 漏れの漢字が混じって
      // 豆腐化する事故を防ぐため、毎回 build 時に再計算する (設計 v2 Step 6)。
      const fontBuffer = await buildOgpFontBuffer(
        {
          entries: entries.map((e) => ({
            slug: e.slug,
            title: e.input.title,
          })),
          fixedCharacters: OGP_FONT_FIXED_CHARACTERS,
        },
        {
          readSourceFont: () => readFileSync(OGP_FONT_SOURCE_PATH),
        },
      )
      // OGP テンプレートに焼き込むサイトアイコンを data URI 化する。
      // loadOgpLogoBuffer は失敗時に throw するため、
      // ロゴ抜きの OGP が量産されることはない (fail-closed)。
      const logoBuffer = loadOgpLogoBuffer(OGP_LOGO_PATH)
      const logoDataUri = `${OGP_LOGO_DATA_URI_PREFIX}${logoBuffer.toString('base64')}`
      const publicDir: string = nitro.options.output.publicDir
      const outputDir = resolve(publicDir, OGP_OUTPUT_SUBDIR)
      await writeArticleOgpPngs(entries, {
        outputDir,
        fontBuffer,
        logoDataUri,
        logger: (msg) => console.info(msg),
      })
    },
  },

  css: [
    '@/assets/scss/app.scss',
    '@fortawesome/fontawesome-svg-core/styles.css',
    'material-icons/iconfont/material-icons.css',
    '@fontsource/noto-sans-jp/japanese.css',
    KATEX_CSS_PATH,
  ],

  app: {
    head: {
      htmlAttrs: {
        lang: 'ja'
      },
      title: 'Nozomi Hosaka',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: SITE_BASE_URL },
        { name: 'format-detection', content: 'telephone=no' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:site', content: '@nonz250' },
        { property: 'fb:app_id', content: '370746857063202' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Nozomi Hosaka' },
        { property: 'og:title', content: 'Nozomi Hosaka' },
        { property: 'og:description', content: SITE_BASE_URL },
        { property: 'og:url', content: SITE_BASE_URL },
        // Slack や Twitter / X のクローラは絶対 URL + 寸法 + MIME + alt が
        // 揃っていることを前提にカードを unfurl する。Step 12 で全項目を
        // 静的値で固める (動的値は記事ページ側 useSeoMeta で上書き)。
        { property: 'og:image', content: DEFAULT_OG_IMAGE_ABSOLUTE_URL },
        { property: 'og:image:secure_url', content: DEFAULT_OG_IMAGE_ABSOLUTE_URL },
        { property: 'og:image:type', content: OGP_IMAGE_MIME_TYPE },
        { property: 'og:image:width', content: String(OGP_IMAGE_WIDTH) },
        { property: 'og:image:height', content: String(OGP_IMAGE_HEIGHT) },
        { property: 'og:image:alt', content: SITE_DEFAULT_OG_IMAGE_ALT },
        { name: 'twitter:image', content: DEFAULT_OG_IMAGE_ABSOLUTE_URL },
        { name: 'twitter:image:alt', content: SITE_DEFAULT_OG_IMAGE_ALT },
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/icon.png' }
      ]
    },
  },

  compatibilityDate: '2024-09-20'
})
