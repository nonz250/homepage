import {
  GITHUB_FILE_MAX_BYTES,
  GITHUB_FILE_MAX_REDIRECTS,
  GITHUB_FILE_TIMEOUT_MS,
} from '../../constants/githubFile'
import { OGP_USER_AGENT } from '../../constants/ogp'
import type { HttpClient, HttpResponse } from '../ogp/httpClient'
import type { GitHubFile } from './parseGitHubFileUrl'

const STATUS_OK = 200
const TEXT_CONTENT_TYPE_PATTERN = /^text\/plain(?:;|$)/i
const NUL = '\0'
const LFS_POINTER_PREFIX = 'version https://git-lfs.github.com/spec/'
const LINE_BREAK_PATTERN = /\r?\n/
const LAST_LINE_BREAK_PATTERN = /\r?\n$/

export interface GitHubFileFailure {
  readonly ok: false
  readonly reason: string
}

export type GitHubFileContent =
  | { readonly ok: true; readonly lines: readonly string[] }
  | GitHubFileFailure

/**
 * GitHub のファイルを取得し、全体を行に分けて返す。
 *
 * 失敗しても例外にしない。記事を変換する処理が、理由をログに出してリンクカードに
 * 切り替え、ビルドを続けるため。
 */
export async function fetchGitHubFile(
  file: GitHubFile,
  client: HttpClient,
): Promise<GitHubFileContent> {
  if (file.lines === 'invalid') {
    return fail('invalid line range')
  }
  let response: HttpResponse
  try {
    response = await client.get(file.rawUrl, {
      timeoutMs: GITHUB_FILE_TIMEOUT_MS,
      maxBytes: GITHUB_FILE_MAX_BYTES,
      maxRedirects: GITHUB_FILE_MAX_REDIRECTS,
      userAgent: OGP_USER_AGENT,
      credentials: 'omit',
    })
  }
  catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
  if (response.status !== STATUS_OK) {
    return fail(`status ${response.status}`)
  }
  const contentType = response.headers['content-type'] ?? ''
  if (!TEXT_CONTENT_TYPE_PATTERN.test(contentType)) {
    return fail(`not a text file (${contentType})`)
  }
  const text = decodeText(response.body)
  if (text === null) {
    return fail('not a UTF-8 text')
  }
  if (text === '') {
    return fail('empty file')
  }
  // Git LFS で管理された画像なども、置き場所を書いた短いテキストとして返ってくる。
  if (text.startsWith(LFS_POINTER_PREFIX)) {
    return fail('stored in Git LFS')
  }
  const lines = text.replace(LAST_LINE_BREAK_PATTERN, '').split(LINE_BREAK_PATTERN)
  if (file.lines !== 'all' && file.lines.end > lines.length) {
    return fail(`line ${file.lines.end} is out of range (${lines.length} lines)`)
  }
  return { ok: true, lines }
}

function fail(reason: string): GitHubFileFailure {
  return { ok: false, reason }
}

function decodeText(body: Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(body)
    return text.includes(NUL) ? null : text
  }
  catch {
    return null
  }
}
