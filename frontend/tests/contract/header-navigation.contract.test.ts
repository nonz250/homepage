// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, type App } from 'vue'
import { createMemoryHistory, createRouter, RouterLink, useRoute } from 'vue-router'
import TheHeader from '../../components/TheHeader.vue'

// Anchor は Nuxt の自動 import に頼っていて、Vitest ではそのまま描画できない。
vi.mock('~/components/atoms/Anchor.vue', () => ({
  default: { render: () => null },
}))

describe('header navigation contract', () => {
  let app: App

  async function currentLinksAt(path: string): Promise<(string | null)[][]> {
    vi.stubGlobal('useRoute', useRoute)
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })
    await router.push(path)
    const host = document.createElement('div')
    app = createApp(TheHeader)
    app.use(router)
    app.component('NuxtLink', RouterLink)
    app.mount(host)
    return [...host.querySelectorAll('[aria-current]')].map((link) => [
      link.textContent?.trim() ?? null,
      link.getAttribute('aria-current'),
    ])
  }

  afterEach(() => {
    app.unmount()
    vi.unstubAllGlobals()
  })

  it.each(['/articles', '/articles/'])(
    'marks Articles as the current page at %s',
    async (path) => {
      expect(await currentLinksAt(path)).toEqual([['Articles', 'page']])
    },
  )

  it.each(['/articles/sample', '/articles/sample/', '/articles/tags/nuxt'])(
    'marks Articles as the current section at %s',
    async (path) => {
      expect(await currentLinksAt(path)).toEqual([['Articles', 'true']])
    },
  )

  it.each(['/', '/#about', '/terms', '/articles-archive'])(
    'marks no menu item outside the articles at %s',
    async (path) => {
      expect(await currentLinksAt(path)).toEqual([])
    },
  )
})
