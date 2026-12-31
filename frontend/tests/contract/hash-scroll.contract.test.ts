// @vitest-environment happy-dom
import { parseMarkdown } from '@nuxtjs/mdc/runtime'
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

const NUMBERED_HEADING = '1. 見出し'
const NUMBERED_LINK_ID = '1-見出し'
const NUMBERED_ID = '_1-見出し'
const REPEATED_LINK_ID = '1-見出し-1'
const REPEATED_ID = '_1-見出し-1'

const toHeadingsHtml = (...ids: string[]) =>
  ids
    .map(
      (id) =>
        `<h2 id="${id}" style="scroll-margin-top: ${SCROLL_MARGIN_PX}px"></h2>`,
    )
    .join('')

type SavedPosition = typeof SAVED_POSITION | null

describe('hash scroll contract', () => {
  const locationOf = (url: string) => {
    const { pathname, hash } = new URL(url, 'https://example.com')
    // vue-router は、デコードした hash を scrollBehavior に渡す。
    return { path: pathname, hash: decodeURIComponent(hash) } as RouteLocationNormalized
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

  describe('to a heading that starts with a digit', () => {
    it('is given an ID with an underscore by the parser of the site', async () => {
      const { toc } = await parseMarkdown(
        `## ${NUMBERED_HEADING}\n\n## ${NUMBERED_HEADING}`,
      )

      expect(toc?.links.map(({ id }) => id)).toEqual([NUMBERED_ID, REPEATED_ID])
    })

    it.each([
      ['the heading', NUMBERED_LINK_ID, NUMBERED_ID],
      ['the second of the same headings', REPEATED_LINK_ID, REPEATED_ID],
      ['the heading by its actual ID', NUMBERED_ID, NUMBERED_ID],
    ])('moves to %s from #%s', async (_, linkId, headingId) => {
      document.body.innerHTML = toHeadingsHtml(NUMBERED_ID, REPEATED_ID)

      expect(
        await scrollTo(`/articles/sample#${linkId}`, '/articles/sample'),
      ).toEqual({ el: `#${headingId}`, top: SCROLL_MARGIN_PX })
    })

    it('moves to the heading when the URL is opened directly', async () => {
      document.body.innerHTML = toHeadingsHtml(NUMBERED_ID)

      expect(
        await scrollTo(`/articles/sample#${NUMBERED_LINK_ID}`, START_LOCATION),
      ).toEqual({ el: `#${NUMBERED_ID}`, top: SCROLL_MARGIN_PX })
    })

    it('prefers the element whose ID is exactly as written', async () => {
      document.body.innerHTML = toHeadingsHtml(NUMBERED_ID, NUMBERED_LINK_ID)

      expect(
        await scrollTo(
          `/articles/sample#${NUMBERED_LINK_ID}`,
          '/articles/sample',
        ),
      ).toEqual({ el: `#${NUMBERED_LINK_ID}`, top: SCROLL_MARGIN_PX })
    })

    it.each([
      ['no heading matches', '9-無い', NUMBERED_ID],
      ['the link does not start with a digit', '見出し', '_見出し'],
      ['the link starts with a full-width digit', '１-見出し', '_１-見出し'],
    ])('goes to the top of the page when %s', async (_, linkId, headingId) => {
      document.body.innerHTML = toHeadingsHtml(headingId)

      expect(
        await scrollTo(`/articles/sample#${linkId}`, '/articles/sample'),
      ).toEqual({ top: 0 })
    })
  })

  describe('from another page', () => {
    function finishRendering(html: string) {
      document.body.innerHTML = html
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
      html = PAGE_HTML,
    ) {
      const position = scrollTo(to, from, savedPosition)
      await expectUndecided(position)
      finishRendering(html)
      return position
    }

    it('jumps to the target after the new page is rendered', async () => {
      expect(await scrollAfterRender(`/#${TARGET_ID}`, '/articles')).toEqual({
        el: `#${TARGET_ID}`,
        top: SCROLL_MARGIN_PX,
        behavior: 'instant',
      })
    })

    it('jumps to a heading that starts with a digit after the article is rendered', async () => {
      expect(
        await scrollAfterRender(
          `/articles/sample#${NUMBERED_LINK_ID}`,
          '/articles',
          null,
          toHeadingsHtml(NUMBERED_ID),
        ),
      ).toEqual({
        el: `#${NUMBERED_ID}`,
        top: SCROLL_MARGIN_PX,
        behavior: 'instant',
      })
    })

    it('restores the saved position after the previous page is rendered', async () => {
      expect(
        await scrollAfterRender('/articles', `/#${TARGET_ID}`, SAVED_POSITION),
      ).toEqual({ ...SAVED_POSITION, behavior: 'instant' })
    })

    it.each(['/articles', '/#nothing'])(
      'jumps to the top of the page at %s',
      async (to) => {
        expect(await scrollAfterRender(to, '/articles/sample')).toEqual({
          top: 0,
          behavior: 'instant',
        })
      },
    )

    it.each([TARGET_ID, NEXT_TARGET_ID])(
      'jumps to #%s when it is chosen again before the new page is rendered',
      async (nextId) => {
        void scrollTo(`/#${TARGET_ID}`, '/articles')
        const position = scrollTo(`/#${nextId}`, `/#${TARGET_ID}`)
        await expectUndecided(position)
        finishRendering(PAGE_HTML)

        expect(await position).toEqual({
          el: `#${nextId}`,
          top: SCROLL_MARGIN_PX,
          behavior: 'instant',
        })
      },
    )

    it('leaves the motion to CSS from the top of the new page after it is rendered', async () => {
      await scrollAfterRender(`/#${TARGET_ID}`, '/articles')

      expect(
        await scrollTo(`/#${NEXT_TARGET_ID}`, `/#${TARGET_ID}`),
      ).toEqual({ el: `#${NEXT_TARGET_ID}`, top: SCROLL_MARGIN_PX })
    })
  })
})
