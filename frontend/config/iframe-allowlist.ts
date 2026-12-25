/**
 * iframe 埋め込みサービス別のサンドボックス/allow/origin の単一ソース。
 *
 * iframe で表示する Zenn 独自の埋め込み記法の部品から参照され、CSP
 * (`frame-src`) 生成時にも origin 一覧として参照される。値の追加・変更は
 * 必ず本モジュールを起点に行い、設計 v4 の「iframe sandbox ホスト別ポリシー」
 * 表と整合させること。
 *
 * 各ポリシーは以下を厳格に宣言する:
 *   - `origin`: iframe src と CSP frame-src に使う https origin
 *   - `sandbox`: iframe の sandbox 属性値 (スペース区切りのフラグ列)
 *   - `allow`: iframe の allow 属性値 (機能ポリシー、必要ないサービスは空文字)
 *
 * 実装方針:
 *   - 読み取り専用 (`as const`) で公開し、呼び出し側での変更を防止
 *   - `getIframePolicy(service)` で安全に取得。未知の service は throw
 *   - `listIframeOrigins()` で origin 一覧を返し、CSP ヘッダー生成側が
 *     ハードコードせずに一元参照できるようにする
 */
import {
  BLUEPRINTUE_EMBED_ORIGIN,
  CODEPEN_EMBED_ORIGIN,
  CODESANDBOX_EMBED_ORIGIN,
  DOCSWELL_EMBED_ORIGIN,
  FIGMA_EMBED_ORIGIN,
  FIGMA_PAGE_ORIGIN,
  JSFIDDLE_EMBED_ORIGIN,
  SLIDESHARE_EMBED_ORIGIN,
  SPEAKERDECK_EMBED_ORIGIN,
  STACKBLITZ_EMBED_ORIGIN,
  YOUTUBE_EMBED_ORIGIN,
} from '../constants/zenn-embed'

/**
 * サポートする埋め込みサービスの識別子。ここに列挙されていないサービスは
 * `getIframePolicy` で throw となり、未登録のホストへの iframe 生成を防ぐ。
 */
export type IframeService =
  | 'youtube'
  | 'codepen'
  | 'codesandbox'
  | 'stackblitz'
  | 'slideshare'
  | 'speakerdeck'
  | 'docswell'
  | 'jsfiddle'
  | 'figma'
  | 'blueprintue'

/**
 * iframe 1 件分のホストポリシー。`readonly` を徹底し、ポリシーテーブルが
 * 呼び出し側で書き換えられないよう型で保証する。
 */
export interface IframeHostPolicy {
  readonly service: IframeService
  readonly origin: string
  readonly sandbox: string
  readonly allow: string
}

/**
 * YouTube の sandbox フラグ。
 *
 * - `allow-scripts`: プレイヤー制御に必要
 * - `allow-same-origin`: cookie 無しとはいえ、プレイヤーが同一オリジンと
 *   して動作するために必要 (無しだと再生不可)
 * - `allow-presentation`: フルスクリーン再生のため
 */
const YOUTUBE_SANDBOX =
  'allow-scripts allow-same-origin allow-presentation'

/**
 * YouTube の allow 属性。設計 v4 表に記載の最小セット。
 */
const YOUTUBE_ALLOW =
  'encrypted-media; picture-in-picture; fullscreen'

/**
 * CodePen / CodeSandbox / StackBlitz で共通の sandbox フラグ。
 *
 * いずれも埋め込み UI 内で以下が必要:
 *   - `allow-scripts`: コードエディタ・プレビュー実行
 *   - `allow-same-origin`: 内部 API 通信
 *   - `allow-forms`: リモート保存ボタン等の操作
 *   - `allow-popups`: 「Open in new tab」等のリンク挙動
 *
 * allow 属性は不要 (カメラ / マイク等の権限は使わない)。
 */
const CODE_SANDBOX_FLAGS =
  'allow-scripts allow-same-origin allow-forms allow-popups'

const FULLSCREEN_ALLOW = 'fullscreen'

/**
 * `allow-popups` だけにしない。リンクで開いたタブにも iframe の制限が引き継がれ、
 * 開いたページで Cookie の読み取りやフォームの送信ができなくなるため。
 */
const POPUP_FLAGS = 'allow-popups allow-popups-to-escape-sandbox'

/**
 * `allow-same-origin` が無いと、ページ送りのボタンが出ない。`POPUP_FLAGS` は、
 * 元のページを開ける唯一のリンク「View on Slideshare」に要る。
 */
const SLIDESHARE_SANDBOX = `allow-scripts allow-same-origin ${POPUP_FLAGS}`

/**
 * `allow-same-origin` が無いと、ボタンのアイコンが消える。
 *
 * `allow-top-navigation` は渡さない。埋め込みの中のリンクは記事のページ自体を
 * 移動させる作りで、押すと記事が読めなくなるため。
 */
const SPEAKERDECK_SANDBOX = 'allow-scripts allow-same-origin'

/** `POPUP_FLAGS` は、埋め込みの中にある元のページへのリンクに要る。 */
const DOCSWELL_SANDBOX = `allow-scripts ${POPUP_FLAGS}`

/**
 * `allow-same-origin` が無いと、アイコンと色分けが出ない。`allow-forms` が無いと、
 * フォームの送信を使う作品で、送信のボタンを押しても何も起きない。`POPUP_FLAGS` は、
 * 埋め込みの中の「Edit in JSFiddle」と、作品の中の新しいタブで開くリンクに要る。
 */
const JSFIDDLE_SANDBOX = `allow-scripts allow-same-origin allow-forms ${POPUP_FLAGS}`

/**
 * `allow-same-origin` が無いと、読み込み中の表示から進まない。`POPUP_FLAGS` は、
 * 埋め込みの中にある Figma へのリンクに要る。
 */
const FIGMA_SANDBOX = `allow-scripts allow-same-origin ${POPUP_FLAGS}`

/**
 * `embed.figma.com` は `www.figma.com` へ転送される。`fullscreen` だけを書くと、
 * 転送先で全画面表示が無効になる。
 */
const FIGMA_ALLOW = `fullscreen ${FIGMA_EMBED_ORIGIN} ${FIGMA_PAGE_ORIGIN}`

const BLUEPRINTUE_SANDBOX = 'allow-scripts'

/**
 * ポリシーテーブル本体。`Record<IframeService, ...>` にしていないのは、
 * `as const` で immutable な構造化リテラルを保ちつつ `getIframePolicy`
 * 側で型安全な lookup を行うため。
 */
const IFRAME_HOST_POLICIES: Readonly<Record<IframeService, IframeHostPolicy>> = {
  youtube: {
    service: 'youtube',
    origin: YOUTUBE_EMBED_ORIGIN,
    sandbox: YOUTUBE_SANDBOX,
    allow: YOUTUBE_ALLOW,
  },
  codepen: {
    service: 'codepen',
    origin: CODEPEN_EMBED_ORIGIN,
    sandbox: CODE_SANDBOX_FLAGS,
    allow: '',
  },
  codesandbox: {
    service: 'codesandbox',
    origin: CODESANDBOX_EMBED_ORIGIN,
    sandbox: CODE_SANDBOX_FLAGS,
    allow: '',
  },
  stackblitz: {
    service: 'stackblitz',
    origin: STACKBLITZ_EMBED_ORIGIN,
    sandbox: CODE_SANDBOX_FLAGS,
    allow: '',
  },
  slideshare: {
    service: 'slideshare',
    origin: SLIDESHARE_EMBED_ORIGIN,
    sandbox: SLIDESHARE_SANDBOX,
    allow: FULLSCREEN_ALLOW,
  },
  speakerdeck: {
    service: 'speakerdeck',
    origin: SPEAKERDECK_EMBED_ORIGIN,
    sandbox: SPEAKERDECK_SANDBOX,
    allow: FULLSCREEN_ALLOW,
  },
  docswell: {
    service: 'docswell',
    origin: DOCSWELL_EMBED_ORIGIN,
    sandbox: DOCSWELL_SANDBOX,
    allow: FULLSCREEN_ALLOW,
  },
  jsfiddle: {
    service: 'jsfiddle',
    origin: JSFIDDLE_EMBED_ORIGIN,
    sandbox: JSFIDDLE_SANDBOX,
    allow: '',
  },
  figma: {
    service: 'figma',
    origin: FIGMA_EMBED_ORIGIN,
    sandbox: FIGMA_SANDBOX,
    allow: FIGMA_ALLOW,
  },
  blueprintue: {
    service: 'blueprintue',
    origin: BLUEPRINTUE_EMBED_ORIGIN,
    sandbox: BLUEPRINTUE_SANDBOX,
    allow: FULLSCREEN_ALLOW,
  },
} as const

/**
 * 登録済みの全サービス名。`listIframeOrigins` や単体テストでの網羅検証に使う。
 */
const REGISTERED_SERVICES: readonly IframeService[] = Object.freeze([
  'youtube',
  'codepen',
  'codesandbox',
  'stackblitz',
  'slideshare',
  'speakerdeck',
  'docswell',
  'jsfiddle',
  'figma',
  'blueprintue',
])

/**
 * 未知のサービス名が指定された場合のエラーメッセージ接頭辞。
 * 運用ログ / テストから grep しやすいよう文字列定数として公開する。
 */
export const UNKNOWN_IFRAME_SERVICE_ERROR_PREFIX =
  '[iframe-allowlist] unknown iframe service:'

/**
 * 指定した service の iframe ホストポリシーを返す。
 *
 * 未登録の service 名が渡された場合は throw。呼び出し側が catch せず
 * ビルド fail に導くことで、不正な埋め込みサービスの混入を早期に検知する。
 */
export function getIframePolicy(service: IframeService): IframeHostPolicy {
  const policy = IFRAME_HOST_POLICIES[service]
  if (policy === undefined) {
    throw new Error(`${UNKNOWN_IFRAME_SERVICE_ERROR_PREFIX} ${String(service)}`)
  }
  return policy
}

/**
 * 登録済み全サービスの origin を配列で返す。
 *
 * CSP ヘッダーの `frame-src` / `child-src` 生成側がこの値を参照して
 * 一元管理することで、origin の追加漏れを防ぐ。戻り値は `readonly`。
 */
export function listIframeOrigins(): readonly string[] {
  return REGISTERED_SERVICES.map((service) => IFRAME_HOST_POLICIES[service].origin)
}
