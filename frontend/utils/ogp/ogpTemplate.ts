/**
 * Satori OGP 画像の固定レイアウトテンプレート。
 *
 * Satori は JSX を受け取るが、本プロジェクトは Vue ベースで React ランタイムを
 * 持たないため、JSX を避けて `React.createElement` 相当のプレーンなオブジェクト
 * ツリーを返す純関数として実装する。Satori は `{ type, props: { children, style,
 * ... } }` 形式のオブジェクトを受け付けるため、同じ形を返せば JSX と機能的に等価
 * である。
 *
 * 設計原則:
 *   - コンテンツ由来の値は **テキスト子要素のみ** に閉じ込め、動的属性
 *     (特に `<img src>`) には一切入れない (設計 v4 Sec M-8)
 *   - 入力は `SafeOgpInput` (brand 型) 限定。事前に `toSafeText` でサニタイズ
 *     されている前提
 *   - スタイルはインラインに固定。Satori は外部 CSS をサポートしない
 *
 * レイアウト (1200x630):
 *   - 背景: 方眼紙と、右上の角を折った白い紙 (`buildOgpBackgroundSvg`)
 *   - 中央: 絵文字 (emoji があるときのみ) と、その右のタイトル
 *     (`wrapOgpTitle` で算出した行ごとに `<div>` を並べる)
 *   - タイトルの下: 黒い斜めの短い線
 *   - 左下: サイト名 (Nozomi Hosaka)
 *   - 右下: ロゴアイコン (square)
 *
 * 紙の上の要素は `padding` ではなく位置と大きさで置く。Satori では `padding`
 * が幅と高さの外側に足され、サイト名とロゴが画像の外に出るため。
 */
import { SITE_TITLE } from '../../constants/rss'
import { OGP_IMAGE_HEIGHT, OGP_IMAGE_WIDTH } from '../../constants/ogp'
import type { SafeOgpInput } from '../../types/ogp-input'
import {
  buildOgpBackgroundSvg,
  OGP_PAPER_FOLD_SIZE,
  OGP_PAPER_MARGIN,
} from './buildOgpBackgroundSvg'
import {
  wrapOgpTitle,
  OGP_TITLE_LINE_HEIGHT_RATIO,
} from './wrapOgpTitle'

/** Satori が受け付ける element オブジェクトの最小型 */
export interface SatoriElement {
  readonly type: string
  readonly props: {
    readonly children?: SatoriElement | string | readonly (SatoriElement | string)[]
    readonly style?: Record<string, string | number>
    readonly [key: string]: unknown
  }
}

/** テキスト色 (タイトル) */
const TEXT_COLOR = '#000000'

/** テキスト色 (サイト名) */
const MUTED_TEXT_COLOR = '#5b5b5b'

/** タイトルの下の線の色 */
const RULE_COLOR = '#000000'

/** 紙の内側の余白 (px) */
const PAPER_PADDING_X = 56
const PAPER_PADDING_Y = 40

/** 絵文字の大きさ (px) */
const EMOJI_SIZE = 80

/** 絵文字とタイトルの間隔 (px) */
const EMOJI_GAP = 24

/** タイトルの下の線の大きさ (px) */
const RULE_WIDTH = 96
const RULE_HEIGHT = 8

const RULE_SKEW_DEG = 45

const RADIANS_PER_DEGREE = Math.PI / 180

/** 線を傾けたときに、左右それぞれに広がる幅 (px) */
const RULE_SKEW_OVERHANG =
  (RULE_HEIGHT / 2) * Math.tan(RULE_SKEW_DEG * RADIANS_PER_DEGREE)

/** タイトルと下の線の間隔 (px) */
const RULE_GAP = 24

/** サイト名のフォントサイズ (px) */
const FOOTER_FONT_SIZE = 32

/** footer に焼き込むロゴ (`<img>`) の一辺 (px)。square アイコン (1024x1024) を縮小 */
const OGP_LOGO_SIZE = 72

/** 紙の上に要素を置ける範囲 (px) */
const CONTENT_LEFT = OGP_PAPER_MARGIN + PAPER_PADDING_X
const CONTENT_TOP = OGP_PAPER_MARGIN + PAPER_PADDING_Y
const CONTENT_WIDTH = OGP_IMAGE_WIDTH - CONTENT_LEFT * 2
const FOOTER_TOP = OGP_IMAGE_HEIGHT - CONTENT_TOP - OGP_LOGO_SIZE

/** タイトルの右端 (px)。縦の位置に関わらず折り目と重ならないよう、折り目の左端にする */
const TITLE_RIGHT = OGP_IMAGE_WIDTH - OGP_PAPER_MARGIN - OGP_PAPER_FOLD_SIZE

const BACKGROUND_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(
  buildOgpBackgroundSvg(),
).toString('base64')}`

/**
 * `createOgpElement` の任意オプション。
 */
export interface CreateOgpElementOptions {
  /**
   * footer 右端に焼き込むロゴ画像の data URI。
   *
   * - null / undefined: ロゴなし (1 セルだけの footer)
   * - 文字列: `<img src={...}>` を footer 右端 (2 つ目の cell) に追加
   *
   * caller (`generateArticleOgp`) は `normalizeLogoDataUri` で
   * 検証済みの値を渡すこと。テンプレート側では prefix チェックを
   * 行わない (二重検証コストの回避と SRP)。
   */
  readonly logoDataUri?: string | null
}

/**
 * Satori 用の element ツリーを構築する純関数。
 *
 * 戻り値はそのまま `satori(element, options)` に渡せる。
 *
 * @param input サニタイズ済みの入力
 * @param options 任意の追加オプション (logo data URI など)
 * @returns Satori 用の element (React.createElement 相当のオブジェクト)
 */
export function createOgpElement(
  input: SafeOgpInput,
  options?: CreateOgpElementOptions,
): SatoriElement {
  const titleLeft = input.emoji
    ? CONTENT_LEFT + EMOJI_SIZE + EMOJI_GAP
    : CONTENT_LEFT
  const wrapped = wrapOgpTitle(input.title, {
    contentWidthPx: TITLE_RIGHT - titleLeft,
  })
  const titleLineHeightPx = Math.round(
    wrapped.fontSizePx * OGP_TITLE_LINE_HEIGHT_RATIO,
  )

  const emojiBlock: SatoriElement | null = input.emoji
    ? {
        type: 'div',
        props: {
          style: {
            width: `${EMOJI_SIZE}px`,
            height: `${EMOJI_SIZE}px`,
            marginRight: `${EMOJI_GAP}px`,
            // 1 行目の高さの中央にそろえる。行が絵文字より低いときは、
            // 上にはみ出さないよう行の上端にそろえる。
            marginTop: `${Math.max(0, (titleLineHeightPx - EMOJI_SIZE) / 2)}px`,
            fontSize: `${EMOJI_SIZE}px`,
            lineHeight: 1,
          },
          children: input.emoji,
        },
      }
    : null

  const titleLineElements: SatoriElement[] = wrapped.lines.map((line) => ({
    type: 'div',
    props: {
      style: {
        fontSize: `${wrapped.fontSizePx}px`,
        lineHeight: `${titleLineHeightPx}px`,
        color: TEXT_COLOR,
        // Satori に改行させると、wrapOgpTitle が決めた行数を超えることがある。
        whiteSpace: 'nowrap',
      },
      children: line,
    },
  }))
  const titleRule: SatoriElement = {
    type: 'div',
    props: {
      style: {
        width: `${RULE_WIDTH}px`,
        height: `${RULE_HEIGHT}px`,
        marginTop: `${RULE_GAP}px`,
        // 傾けると左にも広がるので、左端をタイトルにそろえる。
        marginLeft: `${RULE_SKEW_OVERHANG}px`,
        background: RULE_COLOR,
        transform: `skewX(-${RULE_SKEW_DEG}deg)`,
      },
      children: '',
    },
  }
  const titleBlock: SatoriElement = {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
      },
      children: [...titleLineElements, titleRule],
    },
  }

  const main: SatoriElement = {
    type: 'div',
    props: {
      style: {
        position: 'absolute',
        left: `${CONTENT_LEFT}px`,
        top: `${CONTENT_TOP}px`,
        width: `${CONTENT_WIDTH}px`,
        height: `${FOOTER_TOP - CONTENT_TOP}px`,
        display: 'flex',
        alignItems: 'center',
      },
      children: [
        {
          type: 'div',
          props: {
            style: { display: 'flex', alignItems: 'flex-start' },
            children: emojiBlock ? [emojiBlock, titleBlock] : [titleBlock],
          },
        },
      ],
    },
  }

  const siteName: SatoriElement = {
    type: 'div',
    props: {
      style: {
        fontSize: `${FOOTER_FONT_SIZE}px`,
        color: MUTED_TEXT_COLOR,
      },
      children: SITE_TITLE,
    },
  }

  const logoDataUri = options?.logoDataUri ?? null
  const logo: SatoriElement | null = logoDataUri
    ? {
        type: 'img',
        props: {
          src: logoDataUri,
          width: OGP_LOGO_SIZE,
          height: OGP_LOGO_SIZE,
          style: {
            // Satori の <img> は明示的に width/height を持たせると
            // 寸法を反映する。display flex 配下で歪まないよう
            // object-fit: contain で安全側に倒す。
            objectFit: 'contain',
          },
        },
      }
    : null

  const footer: SatoriElement = {
    type: 'div',
    props: {
      style: {
        position: 'absolute',
        left: `${CONTENT_LEFT}px`,
        top: `${FOOTER_TOP}px`,
        width: `${CONTENT_WIDTH}px`,
        height: `${OGP_LOGO_SIZE}px`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      children: logo ? [siteName, logo] : [siteName],
    },
  }

  const background: SatoriElement = {
    type: 'img',
    props: {
      src: BACKGROUND_DATA_URI,
      width: OGP_IMAGE_WIDTH,
      height: OGP_IMAGE_HEIGHT,
      style: { position: 'absolute', left: 0, top: 0 },
    },
  }

  return {
    type: 'div',
    props: {
      style: {
        width: `${OGP_IMAGE_WIDTH}px`,
        height: `${OGP_IMAGE_HEIGHT}px`,
        display: 'flex',
        fontFamily: 'Noto Sans JP',
      },
      children: [background, main, footer],
    },
  }
}
