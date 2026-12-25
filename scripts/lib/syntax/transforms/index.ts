import type { Root } from 'mdast'
import { transformAlert } from './transformAlert'
import { transformBareUrl } from './transformBareUrl'
import { transformCard } from './transformCard'
import { transformDetails } from './transformDetails'
import { transformDiffCode } from './transformDiffCode'
import { transformFootnoteContainerEnd } from './transformFootnoteContainerEnd'
import { transformFootnoteUrl } from './transformFootnoteUrl'
import { transformImage, type TransformImageOptions } from './transformImage'
import { transformImageSize } from './transformImageSize'
import { transformInlineFootnote } from './transformInlineFootnote'
import { transformMath } from './transformMath'
import { transformMessage } from './transformMessage'
import { rejectUnconvertibleInlineFootnote } from '../rejectUnconvertibleInlineFootnote'
import { rejectUnsupportedZennSyntax } from '../rejectUnsupportedZennSyntax'

/**
 * Zenn → Qiita 変換パイプラインの適用順序 (名前とハンドラのペア)。
 *
 * 設計上、順序は意味を持つ:
 *   1. rejectUnsupportedZennSyntax — 早期 fail。後段で text が書き換えられて
 *      しまうと検出が難しくなるため、最初に未対応記法の throw を済ませる。
 *   2. rejectUnconvertibleInlineFootnote — Qiita の脚注に変換できない `^[内容]`
 *      を throw する。原稿の中の位置を使うため、ノードを作り直す transform より
 *      先に置く。
 *   3. transformFootnoteContainerEnd — `:::message` の最後に書いた脚注から、閉じる
 *      `:::` を外に出す。ノードの位置から原稿の行を読むため、位置の無いノードを
 *      作る transform より先に置く。transformCard は記事の直下の段落だけを対象に
 *      するので、`:::` の後ろの `@[card]` を外に出すためにも先に置く。
 *   4. transformAlert — `> [!NOTE]` などの囲みを `:::note info` などに変え、内容を
 *      記事の直下に出す。transformCard と transformBareUrl は記事の直下の段落だけを
 *      対象にするため、先に置く。
 *   5. transformCard — `@[service](url)` を裸 URL + 空行に置換。
 *      これより後の transforms が link / text を前提に走るため、embed を
 *      先に potrait-free 化しておく。
 *   6. transformMessage — `:::message` → `:::note info/warn`。text 置換のみ。
 *   7. transformImageSize — `![](/images/... =250x)` の text を image ノードに
 *      変える。transformDetails より後に置くと、トグルの中の幅の指定が文字の
 *      まま投稿される。前に置けば、トグルの中の普通の画像と同じく、公開前の
 *      検査 `scripts/grep-forbidden-patterns.sh` で失敗する。
 *   8. transformDetails — `:::details title\n...\n:::` → `<details>` 展開。
 *      transformMessage より後に置くのは message 系の重複 text を残さない
 *      ためだが、現段階では両者独立なので依存は弱い。
 *   9. transformBareUrl — URL だけの段落を原稿の文字のまま出力する。記事の直下と、
 *      `[^名前]: 内容` の脚注の直下の段落を対象にする。
 *      transformCard と transformDetails が作った段落も対象にするため両者の
 *      後、URL の中の `$` を書き換えられないように transformMath の前に置く。
 *  10. transformImage — image ノードの URL を raw.githubusercontent 化。
 *      画像ごとの commit SHA が必要なため options を取るバリアント。
 *  11. transformInlineFootnote — `^[内容]` を `[^名前]` と `[^名前]: 内容` の組に
 *      する。`[^名前]: 内容` の先頭の `~~` も、`\` が付かないようにする。脚注の
 *      内容にある数式も変換するため、transformMath より前に置く。
 *  12. transformMath — インライン $expr$ → $`expr`$ を html ノード化。
 *      transformImage 前に走らせると、image 内の $ を誤検知する可能性が
 *      あるため image 系より後ろに置く。
 *  13. transformFootnoteUrl — `[^名前]: 内容` の脚注で文に続く URL を、原稿の文字の
 *      まま出力する。URL を含む数式を途中で切らないように、transformMath の後に
 *      置く。
 *  14. transformDiffCode — fenced code の言語指定を diff_js:fooBar.js 形式に。
 *      コードブロックは独立なので順序依存は弱いが、list の末尾で一括
 *      処理する。
 *
 * `ZENN_TO_QIITA_TRANSFORMS_NAMES` は順序検証テストで参照する名前配列。
 * 一部の transform は options を取るため、パイプラインを実行する generator
 * (PR-B) は name → 実体のマッピングを使って必要な options を注入する。
 */

/**
 * パイプラインを構成する transform の名前と適用順。
 *
 * `as const` で tuple 型を保ち、順序検証テストで === 比較ができるようにする。
 */
export const ZENN_TO_QIITA_TRANSFORM_NAMES = [
  'rejectUnsupportedZennSyntax',
  'rejectUnconvertibleInlineFootnote',
  'transformFootnoteContainerEnd',
  'transformAlert',
  'transformCard',
  'transformMessage',
  'transformImageSize',
  'transformDetails',
  'transformBareUrl',
  'transformImage',
  'transformInlineFootnote',
  'transformMath',
  'transformFootnoteUrl',
  'transformDiffCode',
] as const

/**
 * transform 名の静的型。順序検証や generator からの参照で使う。
 */
export type ZennToQiitaTransformName =
  (typeof ZENN_TO_QIITA_TRANSFORM_NAMES)[number]

/**
 * 各 transform を適用できる共通シグネチャ (option あり / なし両対応)。
 *
 * generator は、画像ごとの commit SHA を返す関数と原稿の本文を、このレコードに
 * 入れてパイプラインを駆動する。
 */
export interface PipelineOptions {
  readonly image: TransformImageOptions
  /** 構文木の元になった原稿。ノードの位置から原稿の文字を取り出すのに使う。 */
  readonly source: string
}

/**
 * 名前 → 実体の transform 関数のマッピング。
 *
 * 各関数は Root を mutate する純関数 (I/O なし)。options を
 * 必要とする transform には、クロージャで渡す。
 */
export function buildTransformRegistry(
  options: PipelineOptions,
): Readonly<Record<ZennToQiitaTransformName, (tree: Root) => void>> {
  return {
    rejectUnsupportedZennSyntax,
    rejectUnconvertibleInlineFootnote: (tree) =>
      rejectUnconvertibleInlineFootnote(tree, options),
    transformFootnoteContainerEnd: (tree) =>
      transformFootnoteContainerEnd(tree, options.source),
    transformAlert: (tree) => transformAlert(tree, options.source),
    transformCard,
    transformMessage,
    transformImageSize,
    transformDetails,
    transformBareUrl: (tree) => transformBareUrl(tree, options.source),
    transformImage: (tree) => transformImage(tree, options.image),
    transformInlineFootnote: (tree) => transformInlineFootnote(tree, options),
    transformMath,
    transformFootnoteUrl: (tree) => transformFootnoteUrl(tree, options.source),
    transformDiffCode,
  }
}

/**
 * 与えられた AST に対し、登録順で transforms を適用する。
 *
 * generator からの利用を想定する薄いヘルパ。テスト側ではこの関数を
 * 直接呼び出さず、個別の transform を単体テストで検証する。
 */
export function applyZennToQiitaPipeline(
  tree: Root,
  options: PipelineOptions,
): void {
  const registry = buildTransformRegistry(options)
  for (const name of ZENN_TO_QIITA_TRANSFORM_NAMES) {
    registry[name](tree)
  }
}
