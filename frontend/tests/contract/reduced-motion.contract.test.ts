// @vitest-environment happy-dom
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from 'sass'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import routerOptions from '../../app/router.options'

vi.mock('#imports', () => ({ useNuxtApp: vi.fn() }))

type MotionSetting = 'no-preference' | 'reduce'

// new URL(…, import.meta.url) は happy-dom の URL になり、fileURLToPath が受け取れない。
const APP_SCSS_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../assets/scss/app.scss',
)
const APP_CSS = compile(APP_SCSS_PATH).css
const TARGET_ID = 'works'

describe('reduced motion contract', () => {
  const { device } = (
    window as unknown as {
      happyDOM: {
        settings: { device: { prefersReducedMotion: MotionSetting } }
      }
    }
  ).happyDOM.settings

  function openPage(setting: MotionSetting) {
    device.prefersReducedMotion = setting
    // happy-dom は計算済みのスタイルを使い回すので、設定を変えるたびに入れ直す。
    document.head.innerHTML = `<style>${APP_CSS}</style>`
    document.body.innerHTML = `<section id="${TARGET_ID}"></section>`
  }

  async function motionOfMenuJump() {
    const position = await routerOptions.scrollBehavior?.(
      { path: '/', hash: `#${TARGET_ID}` } as RouteLocationNormalized,
      { path: '/', hash: '' } as RouteLocationNormalized,
      null,
    )
    expect(position).toMatchObject({ el: `#${TARGET_ID}` })
    const { behavior } = position as ScrollToOptions
    return (
      behavior ?? getComputedStyle(document.documentElement).scrollBehavior
    )
  }

  afterEach(() => {
    device.prefersReducedMotion = 'no-preference'
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  it.each([
    ['smoothly', 'no-preference', 'smooth'],
    ['without motion', 'reduce', 'auto'],
  ] as const)(
    'moves to the target %s when the motion setting is %s',
    async (_, setting, motion) => {
      openPage(setting)

      expect(await motionOfMenuJump()).toBe(motion)
    },
  )

  it('follows the setting changed while the page is open', async () => {
    const motions = []
    for (const setting of ['no-preference', 'reduce', 'no-preference'] as const) {
      openPage(setting)
      motions.push(await motionOfMenuJump())
    }

    expect(motions).toEqual(['smooth', 'auto', 'smooth'])
  })
})
