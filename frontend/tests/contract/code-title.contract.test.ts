// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createSSRApp, h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ZennCodeBlock from '../../components/content/ZennCodeBlock.vue'
import ZennEmbedGitHub from '../../components/content/ZennEmbedGitHub.vue'

/**
 * コードの上の見出しの契約テスト。
 */

const FILE_URL =
  'https://github.com/octocat/Spoon-Knife/blob/main/README.md#L1-L3'

async function render(component: Component, props: Record<string, string>) {
  const app = createSSRApp({ render: () => h(component, props) })
  const host = document.createElement('div')
  host.innerHTML = await renderToString(app)
  return host
}

describe('code title contract', () => {
  it.each([
    [{}, 'octocat/Spoon-Knife · README.md'],
    [
      { 'start-line': '3', 'end-line': '3' },
      'octocat/Spoon-Knife · README.md · 3 行目',
    ],
    [
      { 'start-line': '1', 'end-line': '3' },
      'octocat/Spoon-Knife · README.md · 1〜3 行目',
    ],
  ])('of a GitHub file with %j links to GitHub', async (lineProps, text) => {
    const host = await render(ZennEmbedGitHub, {
      repository: 'octocat/Spoon-Knife',
      filename: 'README.md',
      url: FILE_URL,
      ...lineProps,
    })

    const link = host.querySelector('a')
    expect(link?.textContent).toBe(text)
    expect(link?.getAttribute('href')).toBe(FILE_URL)
    expect(link?.target).toBe('_blank')
    expect(link?.rel).toBe('noopener noreferrer')
  })

  it('of a code block is its filename without a link', async () => {
    const host = await render(ZennCodeBlock, { filename: 'fooBar.js' })

    expect(host.textContent).toBe('fooBar.js')
    expect(host.querySelector('a')).toBeNull()
  })
})
