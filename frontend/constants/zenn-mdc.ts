/**
 * Zenn 独自記法を MDC 記法に変換する際に使用する、MDC コンポーネントの
 * kebab-case タグ名を集約するモジュール。
 *
 * Nuxt Content v3 / `@nuxtjs/mdc` の `MDCRenderer` は、MDC 記法の tag 名を
 * `scule.pascalCase(tag)` で Vue コンポーネント名に解決する。そのため
 * kebab-case のタグ名は PascalCase の SFC ファイル名と 1:1 で対応しなければ
 * 描画に失敗する。
 *
 * 対応関係:
 *   - `ZennMessage.vue`              ⇄ `zenn-message`
 *   - `ZennDetails.vue`              ⇄ `zenn-details`
 *   - `ZennCodeBlock.vue`            ⇄ `zenn-code-block`
 *   - `ZennEmbedYouTube.vue`         ⇄ `zenn-embed-you-tube`
 *   - `ZennEmbedCodePen.vue`         ⇄ `zenn-embed-code-pen`
 *   - `ZennEmbedCodeSandbox.vue`     ⇄ `zenn-embed-code-sandbox`
 *   - `ZennEmbedStackBlitz.vue`      ⇄ `zenn-embed-stack-blitz`
 *   - `ZennEmbedSlideShare.vue`      ⇄ `zenn-embed-slide-share`
 *   - `ZennEmbedSpeakerDeck.vue`     ⇄ `zenn-embed-speaker-deck`
 *   - `ZennEmbedDocswell.vue`        ⇄ `zenn-embed-docswell`
 *   - `ZennEmbedJsFiddle.vue`        ⇄ `zenn-embed-js-fiddle`
 *   - `ZennEmbedFigma.vue`           ⇄ `zenn-embed-figma`
 *   - `ZennEmbedBlueprintUe.vue`     ⇄ `zenn-embed-blueprint-ue`
 *   - `ZennHtmlEmbed.vue`            ⇄ `zenn-html-embed`
 *   - `ZennEmbedGitHub.vue`          ⇄ `zenn-embed-git-hub`
 *
 * 注意: `scule.kebabCase('ZennEmbedYouTube')` は `zenn-embed-you-tube` を返す
 * (連続大文字 `YT` が `Y`+`T` の単語境界として分割される) 仕様のため、
 * SFC 名が `YouTube` と `Youtube` のどちらかで結果が変わる。本プロジェクトでは
 * `ZennEmbedYouTube` を採用しているため、対応 kebab は `zenn-embed-you-tube`
 * となる。
 */

/**
 * `:::message` コンテナ記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_MESSAGE_TAG = 'zenn-message'

/**
 * `:::details` コンテナ記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_DETAILS_TAG = 'zenn-details'

/**
 * `@[youtube]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 *
 * `ZennEmbedYouTube.vue` の kebab-case 解決結果。`YouTube` の連続大文字は
 * `scule` の splitByCase で `You` + `Tube` に分割されるため、`youtube` では
 * なく `you-tube` になる点に注意。
 */
export const ZENN_EMBED_YOUTUBE_TAG = 'zenn-embed-you-tube'

/**
 * `@[codepen]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_CODEPEN_TAG = 'zenn-embed-code-pen'

/**
 * `@[codesandbox]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_CODESANDBOX_TAG = 'zenn-embed-code-sandbox'

/**
 * `@[stackblitz]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_STACKBLITZ_TAG = 'zenn-embed-stack-blitz'

/**
 * `@[slideshare]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_SLIDESHARE_TAG = 'zenn-embed-slide-share'

/**
 * `@[speakerdeck]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_SPEAKERDECK_TAG = 'zenn-embed-speaker-deck'

/**
 * `@[docswell]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_DOCSWELL_TAG = 'zenn-embed-docswell'

/**
 * `@[jsfiddle]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_JSFIDDLE_TAG = 'zenn-embed-js-fiddle'

/**
 * `@[figma]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_FIGMA_TAG = 'zenn-embed-figma'

/**
 * `@[blueprintue]` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_EMBED_BLUEPRINTUE_TAG = 'zenn-embed-blueprint-ue'

/**
 * `@[card](URL)` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 *
 * `ZennEmbedCard.vue` と対応する。build 時に OGP を取得し、成功時は
 * 取得したメタデータ、失敗時は URL ホスト名を fallback として props に載せる。
 */
export const ZENN_EMBED_CARD_TAG = 'zenn-embed-card'

/**
 * ` ```mermaid ... ``` ` コードフェンスを変換した先の MDC コンポーネントタグ名。
 *
 * `ZennMermaid.vue` と対応する。build 時に変換のみ行い、SVG 描画はクライアント
 * 側の `onMounted` で `await import('mermaid')` して行う。
 *
 * 注意: `@[mermaid]` inline directive 形式は本プロジェクトではサポートしない。
 * コードフェンス記法のみを正式な入力形式とする。inline 形式が残留した場合は
 * `rehypeAssertNoZennLeftovers` が build fail させる。
 */
export const ZENN_MERMAID_TAG = 'zenn-mermaid'

/**
 * ` ```html-embed ... ``` ` コードフェンスを変換した先の MDC コンポーネントタグ名。
 */
export const ZENN_HTML_EMBED_TAG = 'zenn-html-embed'

/**
 * `@[tweet](URL)` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 *
 * `ZennEmbedTweet.vue` と対応する。Twitter / X widgets.js をクライアント側で
 * 動的に読み込み、`<blockquote class="twitter-tweet">` を iframe 化する。
 * SSR / JS 無効環境では fallback として `<a>` で Tweet への外部リンクを出す。
 */
export const ZENN_EMBED_TWEET_TAG = 'zenn-embed-tweet'

/**
 * `@[gist](URL)` 埋め込み記法を変換した先の MDC コンポーネントタグ名。
 *
 * `ZennEmbedGist.vue` と対応する。`<script src="https://gist.github.com/
 * <user>/<id>.js">` をクライアント側で動的挿入する。SSR / JS 無効環境では
 * fallback として Gist への外部リンクを出す。
 */
export const ZENN_EMBED_GIST_TAG = 'zenn-embed-gist'

/**
 * ファイル名の付いたコードブロックを包む MDC コンポーネントのタグ名。
 */
export const ZENN_CODE_BLOCK_TAG = 'zenn-code-block'

/**
 * GitHub のファイルの URL だけの段落を変換した先の MDC コンポーネントのタグ名。
 */
export const ZENN_EMBED_GITHUB_TAG = 'zenn-embed-git-hub'
