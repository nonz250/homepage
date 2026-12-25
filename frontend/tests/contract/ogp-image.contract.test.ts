import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import satori from 'satori'
import { describe, expect, it } from 'vitest'
import { ARTICLE_TITLE_MAX_LENGTH } from '../../constants/article'
import { OGP_IMAGE_HEIGHT, OGP_IMAGE_WIDTH } from '../../constants/ogp'
import { OGP_FONT_SOURCE_RELATIVE } from '../../constants/ogpFont'
import { SITE_TITLE } from '../../constants/rss'
import { toSafeText, type SafeOgpInput } from '../../types/ogp-input'
import { buildOgpInputs } from '../../utils/ogp/buildOgpInputs'
import { generateArticleOgp } from '../../utils/ogp/generateArticleOgp'
import { createOgpElement } from '../../utils/ogp/ogpTemplate'

/**
 * 記事の OGP 画像の契約テスト。
 *
 * 文字の幅の見積もりではなく、実際に描かれる幅で判定するため、サイトと同じ
 * フォントを Satori に渡し、Satori が計算した位置と大きさを確かめる。
 */

type SatoriOptions = Parameters<typeof satori>[1]
type DetectedNode = Parameters<NonNullable<SatoriOptions['onNodeDetected']>>[0]

const EMOJI = '📝'
const ELLIPSIS = '…'

/** 紙の内側の左端 (px) */
const CONTENT_LEFT = 88

/** 紙の内側の上端 (px) */
const CONTENT_TOP = 72

/** 折り目の左端 (px) */
const FOLD_LEFT = 1080

/** 名前とアイコンの行の上端 (px) */
const FOOTER_TOP = 486

/** 絵文字のある題名で、最小の文字の大きさのときに 1 行に入る全角の文字数 */
const FULLWIDTH_CHARS_PER_LINE = 22

/** 絵文字のある題名で、最小の文字の大きさのときに 1 行に入る `W` の文字数 */
const WIDE_LETTERS_PER_LINE = 21

/** SNS に渡す画像の大きさ (px) */
const EXPECTED_WIDTH = 1200
const EXPECTED_HEIGHT = 630

/** PNG の IHDR にある幅と高さの位置 (byte) */
const PNG_WIDTH_OFFSET = 16
const PNG_HEIGHT_OFFSET = 20

const FONT = readFileSync(
  fileURLToPath(new URL(`../../${OGP_FONT_SOURCE_RELATIVE}`, import.meta.url)),
)

function repeatToMaxLength(unit: string): string {
  return unit
    .repeat(ARTICLE_TITLE_MAX_LENGTH)
    .slice(0, ARTICLE_TITLE_MAX_LENGTH)
}

const FULLWIDTH_TITLE = repeatToMaxLength('あ')
const WIDE_WORD_TITLE = repeatToMaxLength('W')
const SEPARATED_TITLE = repeatToMaxLength('十二文字ごとの読点です、')
const PUNCTUATION_AFTER_FULL_LINE_TITLE = `${'あ'.repeat(
  FULLWIDTH_CHARS_PER_LINE,
)}」。）！${FULLWIDTH_TITLE}`.slice(0, ARTICLE_TITLE_MAX_LENGTH)
const BRACKET_AT_LINE_END_TITLE = `${'W'.repeat(
  WIDE_LETTERS_PER_LINE,
)}(${WIDE_WORD_TITLE}`.slice(0, ARTICLE_TITLE_MAX_LENGTH)
const FULLWIDTH_LINE = 'あ'.repeat(FULLWIDTH_CHARS_PER_LINE)
const COLON_AT_LINE_START_TITLE = `${FULLWIDTH_LINE}:${FULLWIDTH_LINE}${FULLWIDTH_LINE}${FULLWIDTH_LINE}${FULLWIDTH_LINE}`
const SHORT_TITLE = '短い題名'
const PUBLISHED_TITLE =
  '育成論はAIと並走する時代へ。ポケモンバトルアドバイザー「ai-rotom」を作ってみた'

function toInput(title: string, emoji?: string): SafeOgpInput {
  return {
    title: toSafeText(title, ARTICLE_TITLE_MAX_LENGTH),
    tags: [],
    emoji: emoji === undefined ? undefined : toSafeText(emoji, emoji.length),
    theme: 'light',
  }
}

async function layOut(input: SafeOgpInput) {
  const nodes: DetectedNode[] = []
  const element = createOgpElement(input)
  await satori(element as unknown as Parameters<typeof satori>[0], {
    width: OGP_IMAGE_WIDTH,
    height: OGP_IMAGE_HEIGHT,
    fonts: [{ name: 'Noto Sans JP', data: FONT }],
    onNodeDetected: (node) => nodes.push(node),
  })
  const lines = nodes.filter(
    ({ textContent }) =>
      textContent && textContent !== input.emoji && textContent !== SITE_TITLE,
  )
  const emoji = nodes.find(
    ({ textContent }) => textContent && textContent === input.emoji,
  )
  const rule = nodes.find(({ props }) => props.style?.transform !== undefined)
  if (rule === undefined) throw new Error('題名の下の線が無い')
  return {
    texts: lines.map(({ textContent }) => textContent ?? ''),
    left: Math.min(...lines.map(({ left }) => left)),
    right: Math.max(...lines.map(({ left, width }) => left + width)),
    top: Math.min(...lines.map(({ top }) => top)),
    ruleBottom: rule.top + rule.height,
    emojiLeft: emoji?.left,
  }
}

describe('ogp image contract', () => {
  it('passes a title of the maximum length without truncating it', () => {
    const entries = buildOgpInputs(
      [
        {
          slug: 'max-title',
          title: FULLWIDTH_TITLE,
          published: true,
          topics: [],
          site: true,
        },
      ],
      { preview: false, nodeEnv: 'production', buildTime: new Date() },
    )

    expect(entries.map(({ input }) => input.title)).toEqual([FULLWIDTH_TITLE])
  })

  it.each([
    { name: 'a short title', title: SHORT_TITLE, emoji: EMOJI },
    { name: 'a published title', title: PUBLISHED_TITLE, emoji: EMOJI },
    { name: 'full-width characters', title: FULLWIDTH_TITLE, emoji: EMOJI },
    { name: 'a word of wide letters', title: WIDE_WORD_TITLE, emoji: EMOJI },
    { name: 'a comma every 12 characters', title: SEPARATED_TITLE, emoji: EMOJI },
    {
      name: 'punctuation right after a full line',
      title: PUNCTUATION_AFTER_FULL_LINE_TITLE,
      emoji: EMOJI,
    },
    { name: 'no emoji', title: FULLWIDTH_TITLE, emoji: undefined },
  ])(
    'keeps the title clear of the fold, the name and the icon for $name',
    async ({ title, emoji }) => {
      const { right, top, ruleBottom } = await layOut(toInput(title, emoji))

      expect(right).toBeLessThanOrEqual(FOLD_LEFT)
      expect(top).toBeGreaterThanOrEqual(CONTENT_TOP)
      expect(ruleBottom).toBeLessThanOrEqual(FOOTER_TOP)
    },
  )

  it('draws a short title on one line', async () => {
    const { texts } = await layOut(toInput(SHORT_TITLE, EMOJI))

    expect(texts).toEqual([SHORT_TITLE])
  })

  it('keeps an opening bracket with the next word when breaking a title', async () => {
    const { texts } = await layOut(toInput(PUBLISHED_TITLE, EMOJI))

    expect(texts).toEqual([
      '育成論はAIと並走する時代へ。',
      'ポケモンバトルアドバイザー',
      '「ai-rotom」を作ってみた',
    ])
  })

  it.each([
    { mark: '】', title: '個人開発の裏話【完全な版】', emoji: EMOJI },
    { mark: '】', title: '個人サイトを作る方法【Nuxt】', emoji: undefined },
    { mark: '!', title: 'TypeScriptで型安全に書く!', emoji: undefined },
    { mark: '?', title: 'TypeScriptで型安全に書く?', emoji: undefined },
    { mark: ')', title: '個人サイトを作った方法(前編)', emoji: undefined },
    { mark: ':', title: '個人サイトを作り直した話:前編', emoji: EMOJI },
    { mark: ',', title: '個人サイトを作り直した話,前編', emoji: EMOJI },
  ])('does not start a line with $mark in $title', async ({ mark, title, emoji }) => {
    const { texts } = await layOut(toInput(title, emoji))

    expect(texts.join('')).toBe(title)
    expect(texts.filter((text) => text.startsWith(mark))).toEqual([])
  })

  it.each([
    { bracket: '(', lines: ['Nuxtで作る個人サイト', '(前編)'] },
    { bracket: '(', lines: ['個人サイトを作るNuxt', '(前編)'] },
    { bracket: '【', lines: ['Nuxtで作る個人サイト', '【前編】'] },
  ])('breaks before $bracket in $lines', async ({ lines }) => {
    const { texts } = await layOut(toInput(lines.join(''), EMOJI))

    expect(texts).toEqual(lines)
  })

  it('does not leave an opening bracket at the end of a line when a long word is split', async () => {
    const lines = ['Node.js(v22),Nuxt(v4)', 'で作り直した話']
    const { texts } = await layOut(toInput(lines.join(''), EMOJI))

    expect(texts).toEqual(lines)
  })

  it.each([
    { mark: ':', lines: ['個人サイトを作り直した話:', 'TypeScript移行'] },
    { mark: ',', lines: ['個人サイトを作り直した話,', 'TypeScript移行'] },
  ])('breaks after $mark that follows a full-width character', async ({ lines }) => {
    const { texts } = await layOut(toInput(lines.join(''), EMOJI))

    expect(texts).toEqual(lines)
  })

  it('draws all characters when a colon starts a line even at the smallest size', async () => {
    const { texts } = await layOut(toInput(COLON_AT_LINE_START_TITLE, EMOJI))

    expect(texts.some((text) => text.startsWith(':'))).toBe(true)
    expect(texts.join('')).toBe(COLON_AT_LINE_START_TITLE)
  })

  it('draws all characters when a bracket ends a line even at the smallest size', async () => {
    const { texts } = await layOut(toInput(BRACKET_AT_LINE_END_TITLE, EMOJI))

    expect(texts.some((text) => text.endsWith('('))).toBe(true)
    expect(texts.join('')).toBe(BRACKET_AT_LINE_END_TITLE)
  })

  it.each([
    {
      name: 'a function call',
      title: 'ReactではuseEffect()を使う',
      lines: ['Reactでは', 'useEffect()を使う'],
    },
    {
      name: 'a half-width bracket and the comma after it',
      title: 'サイトを作り直した(v22),続編',
      lines: ['サイトを作り直した', '(v22),続編'],
    },
    {
      name: 'a word that starts with a colon',
      title: '疑似クラスの使い方まとめ :has()',
      lines: ['疑似クラスの使い方まとめ:has()'],
    },
    {
      name: 'a word that starts with a colon right after a full-width character',
      title: '親要素を選べるCSSの:has()を使う',
      lines: ['親要素を選べるCSSの:has()', 'を使う'],
    },
  ])('does not break inside $name', async ({ title, lines }) => {
    const { texts } = await layOut(toInput(title, EMOJI))

    expect(texts).toEqual(lines)
  })

  it.each([
    { name: 'full-width characters', title: FULLWIDTH_TITLE },
    { name: 'a word of wide letters', title: WIDE_WORD_TITLE },
  ])('draws all characters of $name at the maximum length', async ({ title }) => {
    const { texts } = await layOut(toInput(title, EMOJI))

    expect(texts.join('')).toBe(title)
  })

  it('ends with an ellipsis when the title does not fit', async () => {
    const { texts } = await layOut(toInput(SEPARATED_TITLE, EMOJI))

    expect(texts.at(-1)?.endsWith(ELLIPSIS)).toBe(true)
  })

  it('starts the title where the emoji would be when there is no emoji', async () => {
    const withEmoji = await layOut(toInput(SHORT_TITLE, EMOJI))
    const withoutEmoji = await layOut(toInput(SHORT_TITLE))

    expect(withEmoji.emojiLeft).toBe(CONTENT_LEFT)
    expect(withoutEmoji.left).toBe(CONTENT_LEFT)
  })

  it('generates a PNG of 1200x630', async () => {
    const png = await generateArticleOgp(toInput(SHORT_TITLE, EMOJI), {
      fontBuffer: FONT,
    })

    expect(png.readUInt32BE(PNG_WIDTH_OFFSET)).toBe(EXPECTED_WIDTH)
    expect(png.readUInt32BE(PNG_HEIGHT_OFFSET)).toBe(EXPECTED_HEIGHT)
  })
})
