import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { after, describe, it } from 'node:test'

const SCRIPT_PATH = 'scripts/assert-no-external-images.sh'
const HTML_PATH = 'frontend/.output/public/articles/sample/index.html'
const REPO_ROOT = resolve(__dirname, '../..')

const EXIT_SUCCESS = 0
const EXIT_LEAKED = 1
const EXECUTABLE_MODE = 0o755

const EXTERNAL_HOST = 'external.example'
const EXTERNAL_IMAGE = `https://${EXTERNAL_HOST}/a.png`
const DATA_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
const SVG_NAMESPACE_RULE = '@namespace svg url(http://www.w3.org/2000/svg);'

const tempDirs: string[] = []

after(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const embed = (html: string) =>
  `<iframe title="図" srcdoc="${escapeHtml(html)}" class="frame"></iframe>`

function checkPage(
  body: string,
  { commandDir }: { commandDir?: string } = {},
): { exitCode: number | null; stderr: string } {
  const root = mkdtempSync(join(tmpdir(), 'homepage-external-images-'))
  tempDirs.push(root)
  for (const path of [SCRIPT_PATH, HTML_PATH]) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
  }
  copyFileSync(join(REPO_ROOT, SCRIPT_PATH), join(root, SCRIPT_PATH))
  writeFileSync(
    join(root, HTML_PATH),
    `<!DOCTYPE html><html><body>${body}</body></html>`,
  )
  const result = spawnSync('bash', [join(root, SCRIPT_PATH)], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: [commandDir, process.env.PATH].filter(Boolean).join(delimiter),
    },
  })
  return { exitCode: result.status, stderr: result.stderr }
}

function createFailingCommand(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'homepage-failing-command-'))
  tempDirs.push(dir)
  writeFileSync(join(dir, name), '#!/bin/sh\nexit 1\n')
  chmodSync(join(dir, name), EXECUTABLE_MODE)
  return dir
}

describe('ビルドした HTML の外部画像の検査', () => {
  it('埋め込みを取り出せなければ失敗する', () => {
    const { exitCode } = checkPage(embed('<p>図</p>'), {
      commandDir: createFailingCommand('perl'),
    })

    assert.notEqual(exitCode, EXIT_SUCCESS)
  })

  for (const { place, body } of [
    { place: '記事の <img>', body: `<img src="${EXTERNAL_IMAGE}">` },
    { place: '埋め込みの中の <img>', body: embed(`<img src="${EXTERNAL_IMAGE}">`) },
    {
      place: '埋め込みの中の、途中で改行した <img>',
      body: embed(`<p>図</p>\n<img\n  alt="図"\n  src="${EXTERNAL_IMAGE}">`),
    },
    {
      place: '埋め込みの中の、スキームを省いた <img>',
      body: embed(`<img src="//${EXTERNAL_HOST}/a.png">`),
    },
    {
      place: '埋め込みの <style> の url()',
      body: embed(`<style>\np { background: url(${EXTERNAL_IMAGE}) }\n</style>`),
    },
    {
      place: '埋め込みの <style> の、引用符と大文字で書いた url()',
      body: embed(`<style>p { background: URL( "${EXTERNAL_IMAGE}" ) }</style>`),
    },
    {
      place: '埋め込みの style 属性の、引用符で囲んだ url()',
      body: embed(`<p style="background: url(&quot;${EXTERNAL_IMAGE}&quot;)">図</p>`),
    },
    {
      place: '埋め込みの <style> の、@namespace のあとの url()',
      body: embed(
        `<style>${SVG_NAMESPACE_RULE} p { background: url(${EXTERNAL_IMAGE}) }</style>`,
      ),
    },
    {
      place: 'コメントに挟まれた <img>',
      body: embed(`<!-- 前 --><img src="${EXTERNAL_IMAGE}"><!-- 後 -->`),
    },
    {
      place: '<style> に書いた <!-- と --> に挟まれた url()',
      body: embed(
        `<style>/* <!-- */ p { background: url(${EXTERNAL_IMAGE}) } /* --> */</style>`,
      ),
    },
    {
      place: 'title と data-src もある <img> の src',
      body: embed(
        `<img title="図" data-src="${DATA_IMAGE}" src="${EXTERNAL_IMAGE}">`,
      ),
    },
    {
      place: '2 つ目の埋め込みの <img>',
      body: embed('<p>図</p>') + embed(`<img src="${EXTERNAL_IMAGE}">`),
    },
  ]) {
    it(`${place}が外部の画像を指していれば、ホスト名を出して失敗する`, () => {
      const { exitCode, stderr } = checkPage(body)

      assert.equal(exitCode, EXIT_LEAKED)
      assert.match(stderr, new RegExp(`disallowed external host '${EXTERNAL_HOST}'`))
    })
  }

  for (const { content, body } of [
    { content: '空の埋め込み', body: embed('') },
    {
      content: '埋め込みの中の data: の画像',
      body: embed(
        `<img src="${DATA_IMAGE}"><style>p { background: url("${DATA_IMAGE}") }</style>`,
      ),
    },
    {
      content: '埋め込みの中の、文書内への参照',
      body: embed('<svg><rect fill="url(#gradient)" /></svg>'),
    },
    {
      content: '埋め込みの文章に書いた URL',
      body: embed(`<p>${EXTERNAL_IMAGE}</p>`),
    },
    {
      content: '埋め込みの文章に書いた url()',
      body: embed(`<p>background: url(${EXTERNAL_IMAGE})</p>`),
    },
    {
      content: '埋め込みの HTML のコメントに書いた <img> と <style>',
      body: embed(
        `<!-- <img src="${EXTERNAL_IMAGE}">\n<style>p { background: url(${EXTERNAL_IMAGE}) }</style> -->`,
      ),
    },
    {
      content: '埋め込みの title 属性に書いた url()',
      body: embed(`<p title="background: url(${EXTERNAL_IMAGE})">図</p>`),
    },
    {
      content: '埋め込みの data-src 属性に書いた URL',
      body: embed(`<img data-src="${EXTERNAL_IMAGE}" src="${DATA_IMAGE}">`),
    },
    {
      content: '埋め込みの CSS のコメントと文字列に書いた url()',
      body: embed(
        `<style>/* url(${EXTERNAL_IMAGE}) */\np::before { content: "url(${EXTERNAL_IMAGE})" }</style>`,
      ),
    },
    {
      content: '埋め込みの CSS の @namespace に書いた url()',
      body: embed(`<style>${SVG_NAMESPACE_RULE}</style>`),
    },
    {
      content: 'コードブロックに書いた <img> と url() の例',
      body: `<pre><code>${escapeHtml(
        `<img src="${EXTERNAL_IMAGE}">\n<style>p { background: url(${EXTERNAL_IMAGE}) }</style>`,
      )}</code></pre>`,
    },
    {
      content: 'コードブロックに書いた srcdoc の例',
      body: `<pre><code>${escapeHtml(embed(`<img src="${EXTERNAL_IMAGE}">`))}</code></pre>`,
    },
  ]) {
    it(`${content}では失敗しない`, () => {
      const { exitCode, stderr } = checkPage(body)

      assert.equal(exitCode, EXIT_SUCCESS, stderr)
    })
  }
})
