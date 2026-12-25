import { describe, expect, it } from 'vitest'
import {
  GITHUB_FILE_MAX_BYTES,
  GITHUB_FILE_TIMEOUT_MS,
} from '../../constants/githubFile'
import { fetchGitHubFile } from '../../utils/github/fetchGitHubFile'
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
      ['a binary file', { body: 'a', contentType: 'application/octet-stream' }],
      ['a file without a content type', { body: 'a', contentType: '' }],
      ['a text that is not UTF-8', { body: INVALID_UTF8 }],
      ['a text with a NUL character', { body: 'a\0b' }],
      ['an empty file', { body: '' }],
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
})
