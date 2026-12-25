import type { ThemeRegistrationRaw } from 'shiki'
import githubLight from 'shiki/themes/github-light.mjs'

export const CODE_COLOR_REPLACEMENTS = {
  '#e36209': '#a84807',
  '#d73a49': '#c02736',
  '#6a737d': '#5e666f',
  '#22863a': '#1e7432',
} as const

const LIGHT_THEME = {
  ...githubLight,
  colorReplacements: CODE_COLOR_REPLACEMENTS,
} satisfies ThemeRegistrationRaw

export const CODE_THEME = {
  default: LIGHT_THEME,
  // 画面には出ないが、省くと色を変えない部分のクラス名まで変わる。
  dark: 'github-dark',
} as const
