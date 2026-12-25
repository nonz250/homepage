import type { Element, ElementContent } from 'hast'
import { describe, expect, it } from 'vitest'
import { CODE_COLOR_REPLACEMENTS } from '../../constants/codeTheme'
import {
  GITHUB_FILE_MAX_BYTES,
  GITHUB_FILE_TIMEOUT_MS,
} from '../../constants/githubFile'
import { fetchGitHubFile } from '../../utils/github/fetchGitHubFile'
import { loadGitHubCode } from '../../utils/github/loadGitHubCode'
import { parseGitHubFileUrl } from '../../utils/github/parseGitHubFileUrl'
import { FakeHttpClient } from '../../utils/ogp/httpClient.fake'

/**
 * GitHub のファイルを記事に表示する処理の契約テスト。
 *
 * 外部に接続しないよう、通信は偽のクライアントに差し替える。
 */

const FILE_URL = 'https://github.com/octocat/Spoon-Knife/blob/main/README.md'
const RAW_URL =
  'https://raw.githubusercontent.com/octocat/Spoon-Knife/main/README.md'

const STATUS_OK = 200
const STATUS_NOT_FOUND = 404
const STATUS_TOO_MANY_REQUESTS = 429
const STATUS_SERVER_ERROR = 500

const NO_REDIRECTS = 0

const INVALID_UTF8 = Uint8Array.of(0xff, 0xfe)

interface FakeFile {
  readonly body?: string | Uint8Array
  readonly status?: number
  readonly contentType?: string
}

function createClient({
  body = '',
  status = STATUS_OK,
  contentType = 'text/plain; charset=utf-8',
}: FakeFile) {
  const response = {
    status,
    headers: { 'content-type': contentType },
    body: typeof body === 'string' ? new TextEncoder().encode(body) : body,
    finalUrl: RAW_URL,
  }
  return new FakeHttpClient({ responses: new Map([[RAW_URL, response]]) })
}

function parse(url: string) {
  const file = parseGitHubFileUrl(url)
  if (file === null) {
    throw new Error(`GitHub のファイルの URL ではありません: ${url}`)
  }
  return file
}

const fetchFile = (file: FakeFile, hash = '') =>
  fetchGitHubFile(parse(`${FILE_URL}${hash}`), createClient(file))

async function loadCode(body: string, { hash = '', filename = 'a.txt' } = {}) {
  const file = { ...parse(`${FILE_URL}${hash}`), filename }
  const result = await loadGitHubCode(file, createClient({ body }))
  if (!result.ok) {
    throw new Error(result.reason)
  }
  return result.code
}

function textOf(node: ElementContent): string {
  if (node.type === 'text') {
    return node.value
  }
  return node.type === 'element' ? node.children.map(textOf).join('') : ''
}

const readLines = (code: Element) =>
  code.children.map((line) => [
    line.type === 'element' ? line.properties['data-line'] : undefined,
    textOf(line),
  ])

describe('GitHub file contract', () => {
  describe('file URL', () => {
    it.each([
      ['', 'all'],
      ['#L3', { start: 3, end: 3 }],
      ['#L1-L3', { start: 1, end: 3 }],
      ['#L3-L3', { start: 3, end: 3 }],
      ['?plain=1#L3', { start: 3, end: 3 }],
      ['#readme', 'all'],
      ['#L0', 'invalid'],
      ['#L5-L3', 'invalid'],
      ['#L10-20', 'invalid'],
      ['#L1-L0', 'invalid'],
      ['#L3C1-L5C2', 'invalid'],
    ])('with %j points to the lines %j', (suffix, lines) => {
      expect(parseGitHubFileUrl(`${FILE_URL}${suffix}`)).toEqual({
        repository: 'octocat/Spoon-Knife',
        filename: 'README.md',
        rawUrl: RAW_URL,
        lines,
      })
    })

    it.each([
      'http://github.com/octocat/Spoon-Knife/blob/main/README.md',
      'https://www.github.com/octocat/Spoon-Knife/blob/main/README.md',
      'https://user:pass@github.com/octocat/Spoon-Knife/blob/main/README.md',
    ])('%s is fetched from the same place', (url) => {
      expect(parse(url).rawUrl).toBe(RAW_URL)
    })

    it.each([
      ['a/b.c/blob/v1.0/src/[id].vue', '[id].vue', 'a/b.c/v1.0/src/[id].vue'],
      [
        'a/b/blob/main/%E6%97%A5%E6%9C%AC.md',
        '日本.md',
        'a/b/main/%E6%97%A5%E6%9C%AC.md',
      ],
      [
        'a/b/blob/main/日本.md',
        '日本.md',
        'a/b/main/%E6%97%A5%E6%9C%AC.md',
      ],
      ['a/b/blob/main/x/../../y/z.ts', 'z.ts', 'a/b/y/z.ts'],
    ])('for %s shows the filename %s', (path, filename, rawPath) => {
      const file = parse(`https://github.com/${path}`)

      expect(file.filename).toBe(filename)
      expect(file.rawUrl).toBe(`https://raw.githubusercontent.com/${rawPath}`)
    })

    it.each([
      'https://github.com/octocat/Spoon-Knife',
      'https://github.com/octocat/Spoon-Knife/tree/main/src',
      'https://github.com/octocat/Spoon-Knife/pull/1',
      'https://github.com/octocat/Spoon-Knife/blob/main',
      'https://github.com/octocat/Spoon-Knife/blob/main/',
      'https://github.com/octocat/Spoon-Knife/blob/main/src/',
      'https://github.com/octocat/Spoon-Knife/blob/main/%E6.md',
      'https://github.com/a/../../blob/main/README.md',
      'https://gist.github.com/octocat/Spoon-Knife/blob/main/README.md',
      'https://github.com.example.com/octocat/Spoon-Knife/blob/main/README.md',
      'https://github.com:8443/octocat/Spoon-Knife/blob/main/README.md',
      'https://example.com/https://github.com/a/b/blob/main/README.md',
      'https://',
    ])('is not %s', (url) => {
      expect(parseGitHubFileUrl(url)).toBeNull()
    })
  })

  describe('fetching', () => {
    it('asks only raw.githubusercontent.com, with limits and no redirect', async () => {
      const client = createClient({ body: 'a' })

      await fetchGitHubFile(parse(FILE_URL), client)

      expect(client.getCallLog()).toEqual([
        {
          url: RAW_URL,
          opts: expect.objectContaining({
            maxRedirects: NO_REDIRECTS,
            maxBytes: GITHUB_FILE_MAX_BYTES,
            timeoutMs: GITHUB_FILE_TIMEOUT_MS,
          }),
        },
      ])
    })

    it.each([
      ['a missing file', { body: 'a', status: STATUS_NOT_FOUND }],
      ['too many requests', { body: 'a', status: STATUS_TOO_MANY_REQUESTS }],
      ['a server error', { body: 'a', status: STATUS_SERVER_ERROR }],
      ['an image', { body: 'a', contentType: 'image/png' }],
      ['an SVG image', { body: '<svg />', contentType: 'image/svg+xml' }],
      ['a binary file', { body: 'a', contentType: 'application/octet-stream' }],
      ['a file without a content type', { body: 'a', contentType: '' }],
      ['a text that is not UTF-8', { body: INVALID_UTF8 }],
      ['a text with a NUL character', { body: 'a\0b' }],
      ['an empty file', { body: '' }],
      [
        'a file stored in Git LFS',
        {
          body: 'version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 1\n',
        },
      ],
    ])('reports %s as a failure', async (_, file) => {
      expect(await fetchFile(file)).toEqual({
        ok: false,
        reason: expect.stringMatching(/./),
      })
    })

    it('reports a connection error as a failure', async () => {
      const client = new FakeHttpClient({
        responses: new Map([[RAW_URL, new Error('connection refused')]]),
      })

      expect(await fetchGitHubFile(parse(FILE_URL), client)).toEqual({
        ok: false,
        reason: 'connection refused',
      })
    })

    it('does not connect when the line range is not valid', async () => {
      const client = createClient({ body: 'a' })

      expect((await fetchGitHubFile(parse(`${FILE_URL}#L0`), client)).ok).toBe(
        false,
      )
      expect(client.getCallLog()).toEqual([])
    })

    it.each([
      ['', true],
      ['#L3', true],
      ['#L1-L3', true],
      ['#L4', false],
      ['#L3-L4', false],
      ['#L99999999999999999999', false],
    ])('of a file with 3 lines and %j succeeds: %s', async (hash, ok) => {
      expect((await fetchFile({ body: 'a\nb\nc\n' }, hash)).ok).toBe(ok)
    })

    it.each([
      ['a line break at the end', 'a\nb\n', ['a', 'b']],
      ['no line break at the end', 'a\nb', ['a', 'b']],
      ['CRLF line breaks', 'a\r\nb\r\n', ['a', 'b']],
      ['blank lines at both ends', '\na\n\n', ['', 'a', '']],
      ['only a line break', '\n', ['']],
      ['a byte order mark', '\uFEFFa', ['a']],
    ])('splits a file with %s into lines', async (_, body, lines) => {
      expect(await fetchFile({ body })).toEqual({ ok: true, lines })
    })
  })

  describe('code', () => {
    it.each<[string, string, string, [number, string][]]>([
      ['the whole file', 'a\nb', '', [[1, 'a\n'], [2, 'b\n']]],
      ['a line', 'a\nb\nc', '#L2', [[2, 'b\n']]],
      ['a range', 'a\nb\nc', '#L2-L3', [[2, 'b\n'], [3, 'c\n']]],
      ['a leading blank line', '\nb\nc', '#L1-L2', [[1, '\n'], [2, 'b\n']]],
      ['a line after a blank line', '\nb\nc', '#L2', [[2, 'b\n']]],
      ['a trailing blank line', 'a\n\n', '', [[1, 'a\n'], [2, '\n']]],
      ['CRLF line breaks', 'a\r\n\r\nc\r\n', '', [[1, 'a\n'], [2, '\n'], [3, 'c\n']]],
    ])('keeps the original line numbers of %s', async (_, body, hash, lines) => {
      expect(readLines(await loadCode(body, { hash }))).toEqual(lines)
    })

    it.each([
      ['a.html', '<script>alert(1)</script>'],
      ['a.html', '<img src="x" onerror="alert(1)">'],
      ['a.md', ':::warning'],
      ['a.md', '@[figma](x)'],
      ['a.md', '```js'],
      ['a.ts', 'const a = 1 // [!code ++]'],
      ['a.ts', '\t  indent  '],
      ['a.unknown', '{{ a }} &amp; $x$'],
    ])('of %s shows %j as written', async (filename, body) => {
      const code = await loadCode(body, { filename })

      expect(readLines(code)).toEqual([[1, `${body}\n`]])
      expect(JSON.stringify(code)).not.toMatch(
        /"tagName":"(?!code"|span")/,
      )
    })

    it.each(['a.js', 'a.JS', '.a.js', 'src.test.js'])(
      'of %s is colored in the same way as a code block',
      async (filename) => {
        const code = JSON.stringify(await loadCode('const a = 1', { filename }))

        expect(code.toLowerCase()).toContain(CODE_COLOR_REPLACEMENTS['#d73a49'])
        expect(code.toLowerCase()).not.toContain('#d73a49')
      },
    )

    it('of a file without an extension is colored by its name', async () => {
      const dockerfile = await loadCode('FROM a', { filename: 'Dockerfile' })
      const plain = await loadCode('FROM a')

      expect(dockerfile).not.toEqual(plain)
    })

    it.each([
      ['a.h', 'a.c', 'int a = 1;'],
      ['a.H', 'a.c', 'int a = 1;'],
      ['a.test.h', 'a.c', 'int a = 1;'],
      ['a.hpp', 'a.cpp', 'class A {};'],
      ['a.cc', 'a.cpp', 'class A {};'],
      ['a.pl', 'a.perl', 'my $a = 1;'],
      ['a.ex', 'a.elixir', 'def a, do: 1'],
      ['a.exs', 'a.elixir', 'def a, do: 1'],
      ['a.pyi', 'a.py', 'def a() -> int: ...'],
      ['a.patch', 'a.diff', '+a'],
      ['Gemfile', 'a.rb', "gem 'a'"],
      ['.env', 'a.dotenv', 'A="b" # 注釈'],
      ['a.py', 'a.python', 'def a(): ...'],
      ['a.cs', 'a.csharp', 'class A {}'],
    ])('of %s is colored in the same way as %s', async (filename, same, body) => {
      const [code, expected, plain] = await Promise.all([
        loadCode(body, { filename }),
        loadCode(body, { filename: same }),
        loadCode(body),
      ])

      expect(code).toEqual(expected)
      expect(code).not.toEqual(plain)
    })

    it.each(['a.unknown', 'LICENSE', 'Gemfile.lock', 'a.h.unknown'])(
      'of %s, whose language is not known, is shown without colors',
      async (filename) => {
        const body = 'int a = 1;'

        expect(await loadCode(body, { filename })).toEqual(await loadCode(body))
      },
    )

    it('keeps the color of a line in the middle of a comment', async () => {
      const file = { filename: 'a.js' }
      const [whole, part] = await Promise.all([
        loadCode('/*\nconst a = 1\n*/', file),
        loadCode('/*\nconst a = 1\n*/', { ...file, hash: '#L2' }),
      ])

      expect(part.children).toEqual([whole.children[1]])
    })

    it.each(['constructor', 'a.toString', 'a.', '.'])(
      'of a file named %j is shown without failing',
      async (filename) => {
        expect(readLines(await loadCode('a', { filename }))).toEqual([
          [1, 'a\n'],
        ])
      },
    )

    it('reports a file that cannot be fetched', async () => {
      const client = createClient({ status: STATUS_NOT_FOUND })

      expect(await loadGitHubCode(parse(FILE_URL), client)).toEqual({
        ok: false,
        reason: 'status 404',
      })
    })
  })
})
