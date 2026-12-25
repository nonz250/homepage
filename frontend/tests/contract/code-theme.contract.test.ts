import { readFileSync } from 'node:fs'
import { bundledLanguages, codeToHast } from 'shiki'
import githubLight from 'shiki/themes/github-light.mjs'
import { describe, expect, it } from 'vitest'
import { CODE_LANGUAGES } from '../../constants/codeLanguages'
import { CODE_COLOR_REPLACEMENTS, CODE_THEME } from '../../constants/codeTheme'

/**
 * 記事のコードの色分けが、読みやすい濃さであることを確かめる契約テスト。
 *
 * 記事で使う言語が増えても検査から漏れないよう、記事に出る色ではなく
 * テーマの全色を調べる。
 */

type Rgb = readonly [number, number, number]

/** WCAG 2 の達成基準 1.4.3（AA）が本文の文字に求めるコントラスト比 */
const MIN_CONTRAST_RATIO = 4.5
const MAX_CONTRAST_RATIO = 21
const SAME_COLOR_CONTRAST_RATIO = 1

const WHITE = '#ffffff'
const BLACK = '#000000'

const HEX_RADIX = 16
const RGB_MAX = 255
const PERCENT = 100

// WCAG 2 の相対輝度とコントラスト比の定義に出る値。
const LINEAR_THRESHOLD = 0.04045
const LINEAR_DIVISOR = 12.92
const GAMMA_OFFSET = 0.055
const GAMMA_DIVISOR = 1.055
const GAMMA = 2.4
const RED_WEIGHT = 0.2126
const GREEN_WEIGHT = 0.7152
const BLUE_WEIGHT = 0.0722
const CONTRAST_OFFSET = 0.05

const LOW_CONTRAST_COLORS = ['#22863a', '#6a737d', '#d73a49', '#e36209']

/**
 * テーマが濃い背景と組にしている、白に近い文字色。shiki は背景を出力しないため、
 * 使われれば読めない。サイトで色分けする言語には出ないので、検査から外す。
 */
const COLORS_FOR_DARK_BACKGROUND = ['#fafbfc', '#f6f8fa']

function parseHex(color: string): Rgb {
  const channels = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color)
  if (channels === null) {
    throw new Error(`6 桁の 16 進数の色ではありません: ${color}`)
  }
  const [, red, green, blue] = channels
  return [
    Number.parseInt(red!, HEX_RADIX),
    Number.parseInt(green!, HEX_RADIX),
    Number.parseInt(blue!, HEX_RADIX),
  ]
}

function overlay(top: Rgb, bottom: Rgb, opacity: number): Rgb {
  const mix = (index: 0 | 1 | 2) =>
    top[index] * opacity + bottom[index] * (1 - opacity)
  return [mix(0), mix(1), mix(2)]
}

function relativeLuminance(color: Rgb): number {
  const toLinear = (channel: number) => {
    const value = channel / RGB_MAX
    return value <= LINEAR_THRESHOLD
      ? value / LINEAR_DIVISOR
      : ((value + GAMMA_OFFSET) / GAMMA_DIVISOR) ** GAMMA
  }
  const [red, green, blue] = color
  return (
    RED_WEIGHT * toLinear(red) +
    GREEN_WEIGHT * toLinear(green) +
    BLUE_WEIGHT * toLinear(blue)
  )
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const luminances = [relativeLuminance(a), relativeLuminance(b)]
  return (
    (Math.max(...luminances) + CONTRAST_OFFSET) /
    (Math.min(...luminances) + CONTRAST_OFFSET)
  )
}

/** 背景の指定が変わったときに古い値のまま成功しないよう、ソースから読む。 */
function readStyleValue(path: string, pattern: RegExp): string {
  const source = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
  const value = pattern.exec(source)?.[1]
  if (value === undefined) {
    throw new Error(`${path} に ${pattern} に合う指定がありません`)
  }
  return value
}

function readScssColor(name: string): Rgb {
  return parseHex(
    readStyleValue(
      'assets/scss/_color.scss',
      new RegExp(`^\\$${name}:\\s*(#[\\da-f]{6});`, 'im'),
    ),
  )
}

const PAPER = readScssColor('white')
const CODE_BACKGROUND_OPACITY = Number(
  readStyleValue(
    'pages/articles/[...slug].vue',
    /:deep\(pre\) \{[^}]*background-color: rgba\(0, 0, 0, ([\d.]+)\);/,
  ),
)
const MESSAGE_TINT =
  Number(
    readStyleValue(
      'components/content/ZennMessage.vue',
      /^\$surface-tint: ([\d.]+)%;/m,
    ),
  ) / PERCENT

const codeBackgroundOn = (surface: Rgb) =>
  overlay(parseHex(BLACK), surface, CODE_BACKGROUND_OPACITY)

const messageSurface = (colorName: string) =>
  overlay(readScssColor(colorName), PAPER, MESSAGE_TINT)

const replaceColor = (color: string): string =>
  (CODE_COLOR_REPLACEMENTS as Record<string, string>)[color.toLowerCase()] ??
  color

const themeColors = (githubLight.tokenColors ?? []).flatMap(
  ({ settings }) => settings.foreground?.toLowerCase() ?? [],
)

const scopesForDarkBackground = (githubLight.tokenColors ?? [])
  .filter(({ settings }) =>
    COLORS_FOR_DARK_BACKGROUND.includes(
      settings.foreground?.toLowerCase() ?? '',
    ),
  )
  .flatMap(({ scope }) => scope ?? [])

const isReadable = (color: string, background: Rgb) =>
  contrastRatio(parseHex(color), background) >= MIN_CONTRAST_RATIO

type HastNode = Awaited<ReturnType<typeof codeToHast>>['children'][number]

function readText(node: HastNode): string {
  if (node.type === 'text') {
    return node.value
  }
  return 'children' in node ? node.children.map(readText).join('') : ''
}

/** 行と行の間にも改行の文字が入るため、行の要素だけを読む。 */
function readLines(node: { children: HastNode[] }): string[] {
  return node.children.flatMap((child) => {
    if (child.type !== 'element') {
      return []
    }
    return child.properties.class === 'line'
      ? [readText(child)]
      : readLines(child)
  })
}

function readColors(root: { children: HastNode[] }): string[] {
  return [...JSON.stringify(root).matchAll(/--shiki-default:(#[\da-f]{6})/gi)].map(
    ([, color]) => color!,
  )
}

describe('code theme contract', () => {
  describe('contrast ratio', () => {
    it.each([
      [BLACK, WHITE, MAX_CONTRAST_RATIO],
      [WHITE, BLACK, MAX_CONTRAST_RATIO],
      [WHITE, WHITE, SAME_COLOR_CONTRAST_RATIO],
    ])('of %s and %s is %d', (a, b, expected) => {
      expect(contrastRatio(parseHex(a), parseHex(b))).toBeCloseTo(expected)
    })
  })

  it('makes every text color of the theme readable on the code background', () => {
    const unreadable = themeColors.filter(
      (color) =>
        !COLORS_FOR_DARK_BACKGROUND.includes(color) &&
        !isReadable(replaceColor(color), codeBackgroundOn(PAPER)),
    )

    expect(themeColors).not.toHaveLength(0)
    expect(unreadable).toEqual([])
  })

  it.each([
    [':::message', 'lab-blue'],
    [':::message alert', 'red'],
  ])('keeps code readable inside %s', (_syntax, colorName) => {
    const background = codeBackgroundOn(messageSurface(colorName))
    const unreadable = themeColors.filter(
      (color) =>
        !COLORS_FOR_DARK_BACKGROUND.includes(color) &&
        !isReadable(replaceColor(color), background),
    )

    expect(unreadable).toEqual([])
  })

  it.each(['diff-add', 'diff-remove'])(
    'keeps code readable on the %s line',
    (colorName) => {
      const unreadable = themeColors.filter(
        (color) =>
          !COLORS_FOR_DARK_BACKGROUND.includes(color) &&
          !isReadable(replaceColor(color), readScssColor(colorName)),
      )

      expect(unreadable).toEqual([])
    },
  )

  it.each(CODE_LANGUAGES)(
    'never uses the colors for a dark background in %s',
    async (language) => {
      const { default: grammars } = await bundledLanguages[language]()
      const source = JSON.stringify(grammars)

      expect(scopesForDarkBackground).not.toHaveLength(0)
      expect(
        scopesForDarkBackground.filter((scope) => source.includes(scope)),
      ).toEqual([])
    },
  )

  it('keeps the filename and the @@ line readable', () => {
    expect(
      contrastRatio(readScssColor('white'), readScssColor('footer')),
    ).toBeGreaterThanOrEqual(MIN_CONTRAST_RATIO)
    expect(
      contrastRatio(readScssColor('lnk-black'), codeBackgroundOn(PAPER)),
    ).toBeGreaterThanOrEqual(MIN_CONTRAST_RATIO)
  })

  it('replaces only the colors that were hard to read', () => {
    expect(Object.keys(CODE_COLOR_REPLACEMENTS).sort()).toEqual(
      LOW_CONTRAST_COLORS,
    )
    expect(themeColors).toEqual(expect.arrayContaining(LOW_CONTRAST_COLORS))
  })

  describe.each([
    [
      'ts',
      "// 合計\nfunction add(a: number, b = 1): number {\n  if (a > 0) {\n    return a + b\n  }\n\n\treturn 0\n}",
    ],
    [
      'js',
      "// 通知\nasync function notify(done) {\n  try {\n    await done('ok')\n  } catch {}\n\n\treturn null\n}",
    ],
    [
      'bash',
      '# 一覧\nif [ -d "$HOME" ]; then\n  for f in *; do\n    echo "$f"\n  done\nfi\n\n\tls -la',
    ],
    ['json', '{\n  "a": {\n    "b": [1, true, null]\n  },\n\n\t"c": "d"\n}'],
    ['yaml', '# 設定\na:\n  b:\n    - "c"\n    - 1\n\nd: true # 後ろの空白  '],
    ['ts', ''],
  ])('%s code %j', (lang, code) => {
    const highlight = () =>
      codeToHast(code, { lang, themes: CODE_THEME, defaultColor: false })

    it('keeps the text, line breaks and indentation', async () => {
      expect(readLines(await highlight()).join('\n')).toBe(code)
    })

    it('is rendered only in readable colors', async () => {
      const colors = readColors(await highlight())
      const unreadable = colors.filter(
        (color) => !isReadable(color, codeBackgroundOn(PAPER)),
      )

      expect(colors).not.toHaveLength(0)
      expect(unreadable).toEqual([])
    })
  })
})
