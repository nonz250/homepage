/**
 * 記事に関する型定義 + 公開状態判定の純関数群。
 *
 * 記事をサイトに出すかどうかを、画面、RSS、ビルド対象の選択で同じ関数を
 * 使って判定し、仕様の齟齬を防ぐ。
 * 純関数として単体テストも可能にしている。
 */
import type { ArticleFrontmatter } from '../../content/schema/article'
import { parsePublishedAtMs } from './parsePublishedAt'

/**
 * アプリケーション内で扱う記事の最小形。
 *
 * Nuxt Content v3 の PageCollectionItem から UI が必要とする情報だけを
 * 取り出した DTO。`slug` は Zenn 互換でファイル名相当の値を持つ。
 *
 * `ArticleFrontmatter` は `content/schema/article.ts` の zod schema から
 * 派生した single source of truth であり、frontmatter 側を更新すれば
 * UI 層の型も追従する設計となっている。
 */
export interface Article extends ArticleFrontmatter {
  /** 記事の URL パス部分 (例: "welcome") */
  readonly slug: string
  /** 記事のルーティング path (例: "/welcome") */
  readonly path: string
}

/** 公開判定に必要な最小フィールド (入力バリデーション用) */
interface VisibilityInput {
  published?: boolean
  published_at?: string
}

/** サイトに出すかどうかの判定に必要な最小フィールド */
interface SiteVisibilityInput extends VisibilityInput {
  readonly site?: unknown
}

/**
 * `site` フラグが未指定のときに採用するデフォルト値。
 *
 * v4 で導入した配信フラグ。未指定時は「旧挙動と同じくサイト側に出す」ため
 * true に倒す。値が boolean 以外 (文字列等の壊れ frontmatter) でも安全側
 * (true) に寄せ、UI 側での消失を避ける (fail-safe)。
 */
const DEFAULT_SITE_VISIBILITY = true

/**
 * `zenn` / `qiita` フラグが未指定のときに採用するデフォルト値。
 *
 * v4 で導入した配信フラグ。未指定時は「外部配信しない」安全側 (false) に
 * 倒す。壊れた値 (文字列等) も同様に false に正規化する (fail-closed)。
 * scripts 側 schema (`scripts/lib/schema/article.ts`) の `.default(false)` と
 * 揃える意図。
 */
const DEFAULT_EXTERNAL_DISTRIBUTION = false

/**
 * `toArticle` が受け入れる入力型。
 *
 * Nuxt Content v3 が返す `ArticlesCollectionItem` には index signature が
 * ないため、`Record<string, unknown>` 直受けでは TS2345 になる。かつ、
 * テストコードでは frontmatter フィールドを optional で渡したいため、
 * 既知フィールドだけを optional で受け付ける専用型を定義する。
 * 値の妥当性チェックはランタイムで行い、不正値は DTO のデフォルト値で
 * 吸収する (fail-open ではなく、未定義フィールドを安全なデフォルトに
 * 落とす形)。
 */
export interface ToArticleInput {
  readonly stem?: string
  readonly path?: string
  readonly title?: unknown
  readonly type?: unknown
  readonly topics?: unknown
  readonly published?: unknown
  readonly published_at?: unknown
  readonly updated_at?: unknown
  readonly archived?: unknown
  readonly emoji?: unknown
  /**
   * 本サイト配信フラグ (v4)。
   * 未指定時は {@link DEFAULT_SITE_VISIBILITY} に倒す。
   */
  readonly site?: unknown
  /**
   * Zenn 配信フラグ (v4)。
   * 未指定 / 非 boolean 値は {@link DEFAULT_EXTERNAL_DISTRIBUTION} (false) に倒す。
   */
  readonly zenn?: unknown
  /**
   * Qiita 配信フラグ (v4)。
   * 未指定 / 非 boolean 値は {@link DEFAULT_EXTERNAL_DISTRIBUTION} (false) に倒す。
   */
  readonly qiita?: unknown
}

/** `type` frontmatter のデフォルト値 */
const DEFAULT_ARTICLE_TYPE: Article['type'] = 'tech'

/** `type` frontmatter の受理可能値 */
const ARTICLE_TYPE_VALUES: ReadonlyArray<Article['type']> = ['tech', 'idea']

/**
 * 現在時刻 (ミリ秒) における記事の公開可視性を判定する。
 *
 * - `published !== true` は常に非公開
 * - `published_at` が undefined / 空文字なら「日付未指定・公開扱い」で true
 * - `published_at` が valid なら `nowMs` 以下で true
 * - `parsePublishedAtMs` が NaN (不正な文字列) なら false (fail-closed)
 */
export function isArticleVisibleNow(
  item: VisibilityInput,
  nowMs: number,
): boolean {
  if (item.published !== true) {
    return false
  }
  if (typeof item.published_at !== 'string' || item.published_at === '') {
    return true
  }
  const publishedAtMs = parsePublishedAtMs(item.published_at)
  if (Number.isNaN(publishedAtMs)) {
    return false
  }
  return publishedAtMs <= nowMs
}

/**
 * `site` フラグによるサイト上の可視性判定 (v4)。
 *
 * - `site` フィールドが真偽値で存在する場合はその値
 * - 未指定 (undefined) / 壊れた値 (string 等) の場合は
 *   {@link DEFAULT_SITE_VISIBILITY} に倒す
 */
function isArticleSiteVisible(item: SiteVisibilityInput): boolean {
  return coerceSiteVisibility(item.site)
}

/**
 * 現在時刻 (ミリ秒) において、記事をサイトに出すかどうかを判定する。
 *
 * preview モードのときに本判定をスキップするのは、呼び出し側の責務。
 */
export function isArticlePublishedOnSite(
  item: SiteVisibilityInput,
  nowMs: number,
): boolean {
  return isArticleVisibleNow(item, nowMs) && isArticleSiteVisible(item)
}

/**
 * 未知の値を Article['type'] に正規化する。
 *
 * zod schema で `'tech' | 'idea'` に絞っているが、DB 側から取得する経路では
 * 型の保証がないためランタイム側でも narrow する。不明値は `tech` に倒す。
 */
function coerceArticleType(value: unknown): Article['type'] {
  return ARTICLE_TYPE_VALUES.includes(value as Article['type'])
    ? (value as Article['type'])
    : DEFAULT_ARTICLE_TYPE
}

/**
 * topics フィールドを安全に string[] に正規化する。
 */
function coerceTopics(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter((v): v is string => typeof v === 'string')
}

/**
 * `site` フラグを boolean に正規化する。
 *
 * `true` / `false` の明示的な boolean のみ受理し、それ以外 (undefined, 文字列,
 * 数値など) は {@link DEFAULT_SITE_VISIBILITY} に倒す。
 *
 * fail-safe 方針: 壊れた frontmatter で site が誤った型になったとしても、
 * 既定値 (true) に寄せることで「既存記事が突然消える」事故を避ける。明確に
 * `site: false` が指定されたときだけ非表示にする。
 */
function coerceSiteVisibility(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value
  }
  return DEFAULT_SITE_VISIBILITY
}

/**
 * `zenn` / `qiita` 等の外部配信フラグを boolean に正規化する。
 *
 * 明示的な boolean のみ受理し、それ以外 (undefined, 文字列, 数値, null 等) は
 * {@link DEFAULT_EXTERNAL_DISTRIBUTION} (false) に倒す。
 *
 * fail-closed 方針: `site` と異なり、外部配信は「誤って `true` 扱い」された
 * 場合の事故 (意図しないクロスポスト) のほうが深刻なため、壊れた値は常に
 * 非配信 (false) に寄せる。scripts 側 schema の `.default(false)` と揃える。
 */
function coerceExternalDistribution(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value
  }
  return DEFAULT_EXTERNAL_DISTRIBUTION
}

/**
 * Nuxt Content のレコードから UI 向け Article DTO に変換する純関数。
 *
 * `stem` を slug として採用し (Zenn 互換)、UI が扱いやすい形に正規化する。
 * 未知のフィールドは切り落とし、API 境界を安定化させる目的。
 */
export function toArticle(item: ToArticleInput): Article {
  const stem = typeof item.stem === 'string' ? item.stem : ''
  const path = typeof item.path === 'string' ? item.path : `/${stem}`
  return {
    slug: stem,
    path,
    title: typeof item.title === 'string' ? item.title : String(item.title ?? ''),
    type: coerceArticleType(item.type),
    topics: coerceTopics(item.topics),
    published: item.published === true,
    published_at:
      typeof item.published_at === 'string' ? item.published_at : undefined,
    updated_at:
      typeof item.updated_at === 'string' ? item.updated_at : undefined,
    archived: item.archived === true,
    emoji: typeof item.emoji === 'string' ? item.emoji : undefined,
    site: coerceSiteVisibility(item.site),
    zenn: coerceExternalDistribution(item.zenn),
    qiita: coerceExternalDistribution(item.qiita),
  }
}
