// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { START_LOCATION, type RouteLocationNormalized } from 'vue-router'
import routerOptions from '../../app/router.options'
import { HEADER_SHRINK_THRESHOLD_PX } from '../../constants/timing'

const { hookOnce } = vi.hoisted(() => ({ hookOnce: vi.fn() }))
vi.mock('#imports', () => ({ useNuxtApp: () => ({ hooks: { hookOnce } }) }))

const TARGET_ID = 'works'
const SCROLL_MARGIN_PX = 64
const BELOW_MENU_PX = HEADER_SHRINK_THRESHOLD_PX + 1
const SAVED_POSITION = { left: 0, top: 700 }
const TARGET_HTML = `<section id="${TARGET_ID}" style="scroll-margin-top: ${SCROLL_MARGIN_PX}px"></section>`

const NEXT_TARGET_ID = 'contact'
const PAGE_HTML = `${TARGET_HTML}<section id="${NEXT_TARGET_ID}" style="scroll-margin-top: ${SCROLL_MARGIN_PX}px"></section>`

type SavedPosition = typeof SAVED_POSITION | null

describe('hash scroll contract', () => {
  const locationOf = (url: string) => {
    const { pathname, hash } = new URL(url, 'https://example.com')
    return { path: pathname, hash } as RouteLocationNormalized
  }

  const scrollTo = async (
    to: string,
    from: string | typeof START_LOCATION,
    savedPosition: SavedPosition = null,
  ) =>
    routerOptions.scrollBehavior?.(
      locationOf(to),
      typeof from === 'string' ? locationOf(from) : from,
      savedPosition,
    )

  beforeEach(() => {
    hookOnce.mockClear()
  })

  afterEach(() => {
    document.body.innerHTML = ''
    window.scrollTo(0, 0)
  })

  describe('within the same page', () => {
    afterEach(() => {
      expect(hookOnce).not.toHaveBeenCalled()
    })

    it('leaves the motion to CSS and stops short of the target by its scroll margin', async () => {
      document.body.innerHTML = TARGET_HTML

      expect(await scrollTo(`/#${TARGET_ID}`, '/')).toEqual({
        el: `#${TARGET_ID}`,
        top: SCROLL_MARGIN_PX,
      })
    })

    it('leaves no space when the target has no scroll margin', async () => {
      document.body.innerHTML = `<section id="${TARGET_ID}" style="scroll-margin-top: 0px"></section>`

      expect(await scrollTo(`/#${TARGET_ID}`, '/')).toMatchObject({
        el: `#${TARGET_ID}`,
        top: 0,
      })
    })

    it.each(['/', '/#nothing'])(
      'goes to the top of the page at %s',
      async (to) => {
        document.body.innerHTML = TARGET_HTML

        expect(await scrollTo(to, `/#${TARGET_ID}`)).toEqual({ top: 0 })
      },
    )

    it('restores the saved position instead of the target', async () => {
      document.body.innerHTML = TARGET_HTML

      expect(
        await scrollTo(`/#${TARGET_ID}`, '/#about', SAVED_POSITION),
      ).toEqual(SAVED_POSITION)
    })

    it('jumps to the target chosen before the menu hides below the top of the page', async () => {
      document.body.innerHTML = PAGE_HTML
      window.scrollTo(0, BELOW_MENU_PX)

      expect(await scrollTo(`/#${NEXT_TARGET_ID}`, `/#${TARGET_ID}`)).toEqual({
        el: `#${NEXT_TARGET_ID}`,
        top: SCROLL_MARGIN_PX,
        behavior: 'instant',
      })
    })

    it.each([
      ['the page starts', START_LOCATION],
      ['Nuxt repeats the first navigation', `/#${TARGET_ID}`],
    ])(
      'leaves the motion to CSS for the target of the opened URL when %s',
      async (_, from) => {
        document.body.innerHTML = TARGET_HTML
        window.scrollTo(0, BELOW_MENU_PX)

        expect(await scrollTo(`/#${TARGET_ID}`, from)).toEqual({
          el: `#${TARGET_ID}`,
          top: SCROLL_MARGIN_PX,
        })
      },
    )

    it('leaves the motion to CSS from the lowest position where the menu is shown', async () => {
      document.body.innerHTML = PAGE_HTML
      window.scrollTo(0, HEADER_SHRINK_THRESHOLD_PX)

      expect(
        await scrollTo(`/#${NEXT_TARGET_ID}`, `/#${TARGET_ID}`),
      ).toEqual({ el: `#${NEXT_TARGET_ID}`, top: SCROLL_MARGIN_PX })
    })

    it('leaves the motion to CSS for a heading from the middle of an article', async () => {
      document.body.innerHTML = PAGE_HTML
      window.scrollTo(0, BELOW_MENU_PX)

      expect(
        await scrollTo(
          `/articles/sample#${NEXT_TARGET_ID}`,
          `/articles/sample#${TARGET_ID}`,
        ),
      ).toEqual({ el: `#${NEXT_TARGET_ID}`, top: SCROLL_MARGIN_PX })
    })

    it('restores the saved position from below the top of the page', async () => {
      document.body.innerHTML = TARGET_HTML
      window.scrollTo(0, BELOW_MENU_PX)

      expect(
        await scrollTo(`/#${TARGET_ID}`, '/#about', SAVED_POSITION),
      ).toEqual(SAVED_POSITION)
    })

    it.each([
      ['/articles', '/articles/'],
      ['/articles/', '/articles'],
    ])('treats %s and %s as the same page', async (from, path) => {
      document.body.innerHTML = TARGET_HTML

      expect(await scrollTo(`${path}#${TARGET_ID}`, from)).toEqual({
        el: `#${TARGET_ID}`,
        top: SCROLL_MARGIN_PX,
      })
    })

    it.each(['/', '/articles/'])(
      'moves to the target without waiting when %s is opened directly',
      async (path) => {
        document.body.innerHTML = TARGET_HTML

        expect(
          await scrollTo(`${path}#${TARGET_ID}`, START_LOCATION),
        ).toEqual({ el: `#${TARGET_ID}`, top: SCROLL_MARGIN_PX })
      },
    )
  })

  describe('from another page', () => {
    function finishRendering() {
      document.body.innerHTML = PAGE_HTML
      expect(hookOnce).toHaveBeenCalledOnce()
      const [hookName, onFinish] = hookOnce.mock.lastCall ?? []
      expect(hookName).toBe('page:finish')
      onFinish()
    }

    async function expectUndecided(position: Promise<unknown>) {
      const onDecided = vi.fn()
      void position.then(onDecided)
      await new Promise((resolve) => setTimeout(resolve))
      expect(onDecided).not.toHaveBeenCalled()
    }

    async function scrollAfterRender(
      to: string,
      from: string,
      savedPosition: SavedPosition = null,
    ) {
      const position = scrollTo(to, from, savedPosition)
      await expectUndecided(position)
      finishRendering()
      return position
    }

    it('jumps to the target after the new page is rendered', async () => {
      expect(await scrollAfterRender(`/#${TARGET_ID}`, '/terms')).toEqual({
        el: `#${TARGET_ID}`,
        top: SCROLL_MARGIN_PX,
        behavior: 'instant',
      })
    })

    it('restores the saved position after the previous page is rendered', async () => {
      expect(
        await scrollAfterRender('/terms', `/#${TARGET_ID}`, SAVED_POSITION),
      ).toEqual({ ...SAVED_POSITION, behavior: 'instant' })
    })

    it.each(['/articles', '/#nothing'])(
      'jumps to the top of the page at %s',
      async (to) => {
        expect(await scrollAfterRender(to, '/terms')).toEqual({
          top: 0,
          behavior: 'instant',
        })
      },
    )

    it.each([TARGET_ID, NEXT_TARGET_ID])(
      'jumps to #%s when it is chosen again before the new page is rendered',
      async (nextId) => {
        void scrollTo(`/#${TARGET_ID}`, '/terms')
        const position = scrollTo(`/#${nextId}`, `/#${TARGET_ID}`)
        await expectUndecided(position)
        finishRendering()

        expect(await position).toEqual({
          el: `#${nextId}`,
          top: SCROLL_MARGIN_PX,
          behavior: 'instant',
        })
      },
    )

    it('leaves the motion to CSS from the top of the new page after it is rendered', async () => {
      await scrollAfterRender(`/#${TARGET_ID}`, '/terms')

      expect(
        await scrollTo(`/#${NEXT_TARGET_ID}`, `/#${TARGET_ID}`),
      ).toEqual({ el: `#${NEXT_TARGET_ID}`, top: SCROLL_MARGIN_PX })
    })
  })
})
