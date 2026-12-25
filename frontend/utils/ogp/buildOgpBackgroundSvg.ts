import { OGP_IMAGE_HEIGHT, OGP_IMAGE_WIDTH } from '../../constants/ogp'

/** 画像の端から紙までの距離 (px) */
export const OGP_PAPER_MARGIN = 32

/** 右上の折り目の一辺 (px) */
export const OGP_PAPER_FOLD_SIZE = 88

const PAPER_COLOR = '#ffffff'

/**
 * 方眼紙の線。太い線と細い線を重ねる。
 *
 * `assets/scss/app.scss` の `.graph` と同じ値を書き写している。SCSS の値は
 * TypeScript から読めないため、`.graph` を変えるときは両方を直す。
 */
const GRID_LINES = [
  { interval: 100, thickness: 2, opacity: 0.06 },
  { interval: 20, thickness: 1, opacity: 0.03 },
] as const

/** 折り目の色。折り目の斜めの線に向かって薄いグレーから濃いグレーに変える */
const FOLD_COLOR_STOPS = [
  { offset: 0.46, color: '#dcdcdc' },
  { offset: 0.5, color: '#b0b0b0' },
] as const

/** 白い紙と白い地の方眼紙の境目を見せる影 */
const PAPER_SHADOW = { offsetY: 2, blur: 6, opacity: 0.2 } as const

/**
 * 方眼紙の上に、右上の角を折った白い紙を置いた背景の SVG を返す。
 *
 * Satori の CSS で描かないのは、要素とグラデーションの指定が増え、対応して
 * いない CSS に左右されるため。題名など原稿の文字列は SVG に入れない。
 *
 * サイト共通の `public/images/homepage-ogp.png` は、この背景を焼き込んだ画像で
 * ある。ビルドでは作り直さないので、背景を変えても自動では変わらない。
 */
export function buildOgpBackgroundSvg(): string {
  const left = OGP_PAPER_MARGIN
  const top = OGP_PAPER_MARGIN
  const right = OGP_IMAGE_WIDTH - OGP_PAPER_MARGIN
  const bottom = OGP_IMAGE_HEIGHT - OGP_PAPER_MARGIN
  const foldLeft = right - OGP_PAPER_FOLD_SIZE
  const foldBottom = top + OGP_PAPER_FOLD_SIZE

  const stops = FOLD_COLOR_STOPS.map(
    ({ offset, color }) => `<stop offset="${offset}" stop-color="${color}"/>`,
  ).join('')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OGP_IMAGE_WIDTH}" height="${OGP_IMAGE_HEIGHT}">`,
    '<defs>',
    `<filter id="shadow"><feDropShadow dx="0" dy="${PAPER_SHADOW.offsetY}" stdDeviation="${PAPER_SHADOW.blur}" flood-opacity="${PAPER_SHADOW.opacity}"/></filter>`,
    `<linearGradient id="fold" gradientUnits="userSpaceOnUse" x1="${foldLeft}" y1="${foldBottom}" x2="${right}" y2="${top}">${stops}</linearGradient>`,
    '</defs>',
    `<rect width="${OGP_IMAGE_WIDTH}" height="${OGP_IMAGE_HEIGHT}" fill="${PAPER_COLOR}"/>`,
    ...GRID_LINES.map(
      ({ interval, thickness, opacity }) =>
        `<path d="${buildGridPath(interval, thickness)}" fill-opacity="${opacity}"/>`,
    ),
    `<path d="M${left} ${top}H${foldLeft}L${right} ${foldBottom}V${bottom}H${left}Z" fill="${PAPER_COLOR}" filter="url(#shadow)"/>`,
    `<path d="M${foldLeft} ${top}V${foldBottom}H${right}Z" fill="url(#fold)"/>`,
    '</svg>',
  ].join('')
}

/** 方眼紙の 1 種類の線を、縦横 1 つの path にまとめる */
function buildGridPath(interval: number, thickness: number): string {
  const segments: string[] = []
  const first = interval - thickness
  for (let x = first; x < OGP_IMAGE_WIDTH; x += interval) {
    segments.push(`M${x} 0h${thickness}v${OGP_IMAGE_HEIGHT}h-${thickness}z`)
  }
  for (let y = first; y < OGP_IMAGE_HEIGHT; y += interval) {
    segments.push(`M0 ${y}h${OGP_IMAGE_WIDTH}v${thickness}h-${OGP_IMAGE_WIDTH}z`)
  }
  return segments.join('')
}
