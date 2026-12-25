// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import routerOptions from '../../app/router.options'

const TARGET_ID = 'works'
const SCROLL_MARGIN_PX = 64

describe('hash scroll contract', () => {
  const scrollTo = (hash: string) =>
    routerOptions.scrollBehavior?.(
      { hash } as RouteLocationNormalized,
      {} as RouteLocationNormalized,
      null,
    )

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('stops short of the target by its scroll margin', () => {
    document.body.innerHTML = `<section id="${TARGET_ID}" style="scroll-margin-top: ${SCROLL_MARGIN_PX}px"></section>`

    expect(scrollTo(`#${TARGET_ID}`)).toMatchObject({
      el: `#${TARGET_ID}`,
      top: SCROLL_MARGIN_PX,
    })
  })

  it.each(['', '<section id="works" style="scroll-margin-top: 0px"></section>'])(
    'leaves no space when the page has only %j',
    (html) => {
      document.body.innerHTML = html

      expect(scrollTo(`#${TARGET_ID}`)).toMatchObject({ top: 0 })
    },
  )

  it('goes back to the top of the page without a hash', () => {
    expect(scrollTo('')).toEqual({ top: 0 })
  })
})
