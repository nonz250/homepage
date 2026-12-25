/**
 * 色は `assets/scss/_color.scss` と同じ値を書き写している。SCSS の値は
 * TypeScript から読めないため、`_color.scss` を変えるときは両方を直す。
 */
const WHITE = '#ffffff'
const BLACK = '#000000'
const DARK_GRAY = '#5b5b5b'
const RED = '#c81414'
const CREASE_GRAY = '#b0b0b0'
const RULE_GRAY = '#dcdcdc'
const SURFACE_GRAY = '#f0f0f0'

/**
 * mermaid の図を白と黒の配色にする `themeVariables`。
 *
 * `primaryColor` は変えない。円グラフやマインドマップの色分けも `primaryColor`
 * から作られるため、変えると項目の色の見分けがつかなくなる。
 */
export const MERMAID_THEME_VARIABLES = {
  mainBkg: WHITE,
  nodeBorder: BLACK,
  canvasNodeBkg: SURFACE_GRAY,
  rowOdd: WHITE,
  rowEven: SURFACE_GRAY,

  textColor: BLACK,
  primaryTextColor: BLACK,
  // 原稿が図に暗いテーマを指定すると、白い図形の上の文字まで薄い色になる。
  nodeTextColor: BLACK,
  titleColor: BLACK,
  noteTextColor: BLACK,
  signalTextColor: BLACK,

  lineColor: DARK_GRAY,
  signalColor: DARK_GRAY,
  actorLineColor: DARK_GRAY,
  labelBoxBorderColor: DARK_GRAY,
  activationBorderColor: DARK_GRAY,

  compositeBackground: WHITE,
  compositeTitleBackground: SURFACE_GRAY,
  clusterBkg: SURFACE_GRAY,
  noteBkgColor: SURFACE_GRAY,
  activationBkgColor: SURFACE_GRAY,
  clusterBorder: CREASE_GRAY,
  noteBorderColor: CREASE_GRAY,

  // 帯は不透明度 0.2 で描かれる。SURFACE_GRAY では、白い帯と見分けがつかない。
  sectionBkgColor: CREASE_GRAY,
  gridColor: RULE_GRAY,
  taskBkgColor: WHITE,
  taskBorderColor: BLACK,
  activeTaskBkgColor: SURFACE_GRAY,
  activeTaskBorderColor: BLACK,
  doneTaskBkgColor: RULE_GRAY,
  doneTaskBorderColor: DARK_GRAY,
  critBkgColor: WHITE,
  critBorderColor: RED,
  todayLineColor: RED,
} as const
