import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import satori from 'satori'
import { describe, expect, it } from 'vitest'
import { ARTICLE_TITLE_MAX_LENGTH } from '../../constants/article'
import { OGP_IMAGE_HEIGHT, OGP_IMAGE_WIDTH } from '../../constants/ogp'
import { OGP_FONT_SOURCE_RELATIVE } from '../../constants/ogpFont'
import { SITE_TITLE } from '../../constants/rss'
import { toSafeText } from '../../types/ogp-input'
import { buildOgpInputs } from '../../utils/ogp/buildOgpInputs'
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

/** 題名を置ける範囲の右端 (px) */
const TITLE_RIGHT_LIMIT = 1120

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
const PUBLISHED_TITLE =
  '育成論はAIと並走する時代へ。ポケモンバトルアドバイザー「ai-rotom」を作ってみた'

async function renderTitle(title: string, emoji: string | undefined = EMOJI) {
  const nodes: DetectedNode[] = []
  const element = createOgpElement({
    title: toSafeText(title, ARTICLE_TITLE_MAX_LENGTH),
    tags: [],
    emoji: toSafeText(emoji, emoji.length),
    theme: 'light',
  })
  await satori(element as unknown as Parameters<typeof satori>[0], {
    width: OGP_IMAGE_WIDTH,
    height: OGP_IMAGE_HEIGHT,
    fonts: [{ name: 'Noto Sans JP', data: FONT }],
    onNodeDetected: (node) => nodes.push(node),
  })
  const lines = nodes.filter(
    ({ textContent }) =>
      textContent && textContent !== emoji && textContent !== SITE_TITLE,
  )
  return {
    texts: lines.map(({ textContent }) => textContent ?? ''),
    right: Math.max(...lines.map(({ left, width }) => left + width)),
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
    { name: 'a short title', title: '短い題名' },
    { name: 'a published title', title: PUBLISHED_TITLE },
    { name: 'full-width characters', title: FULLWIDTH_TITLE },
    { name: 'a long word of wide letters', title: WIDE_WORD_TITLE },
    { name: 'a comma every 12 characters', title: SEPARATED_TITLE },
  ])('keeps the lines within the title area for $name', async ({ title }) => {
    const { right } = await renderTitle(title)

    expect(right).toBeLessThanOrEqual(TITLE_RIGHT_LIMIT)
  })

  it.each([
    { name: 'full-width characters', title: FULLWIDTH_TITLE },
    { name: 'a long word of wide letters', title: WIDE_WORD_TITLE },
  ])('draws all characters of $name at the maximum length', async ({ title }) => {
    const { texts } = await renderTitle(title)

    expect(texts.join('')).toBe(title)
  })

  it('does not leave an opening bracket at the end of a line', async () => {
    const { texts } = await renderTitle(PUBLISHED_TITLE)

    expect(texts.filter((text) => text.endsWith('「'))).toEqual([])
  })
})
