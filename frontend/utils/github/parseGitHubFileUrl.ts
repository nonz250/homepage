import { GITHUB_HOSTS, GITHUB_RAW_ORIGIN } from '../../constants/githubFile'

const FILE_PATH_PATTERN =
  /^\/([\w-]+\/[\w.-]+)\/blob\/((?:[^/]+\/)+([^/]+))$/
const LINE_HASH_PREFIX_PATTERN = /^#L\d/
const LINE_HASH_PATTERN = /^#L([1-9]\d*)(?:-L([1-9]\d*))?$/

export interface GitHubLineRange {
  readonly start: number
  readonly end: number
}

export interface GitHubFile {
  /** `octocat/Spoon-Knife` のように、所有者を含めた名前。 */
  readonly repository: string
  /** フォルダを除いた名前。 */
  readonly filename: string
  readonly rawUrl: string
  readonly lines: GitHubLineRange | 'all' | 'invalid'
}

/**
 * GitHub のファイルのページの URL を読み取る。ほかの URL なら null を返す。
 */
export function parseGitHubFileUrl(url: string): GitHubFile | null {
  if (!URL.canParse(url)) {
    return null
  }
  const { host, pathname, hash } = new URL(url)
  const path = FILE_PATH_PATTERN.exec(pathname)
  if (!GITHUB_HOSTS.includes(host) || path === null) {
    return null
  }
  const [, repository = '', refAndPath = '', encodedFilename = ''] = path
  const filename = decodeFilename(encodedFilename)
  if (filename === null) {
    return null
  }
  return {
    repository,
    filename,
    rawUrl: `${GITHUB_RAW_ORIGIN}/${repository}/${refAndPath}`,
    lines: parseLineHash(hash),
  }
}

function decodeFilename(encoded: string): string | null {
  try {
    return decodeURIComponent(encoded)
  }
  catch {
    return null
  }
}

function parseLineHash(hash: string): GitHubFile['lines'] {
  if (!LINE_HASH_PREFIX_PATTERN.test(hash)) {
    return 'all'
  }
  const match = LINE_HASH_PATTERN.exec(hash)
  if (match === null) {
    return 'invalid'
  }
  const start = Number(match[1])
  const end = Number(match[2] ?? match[1])
  return start <= end ? { start, end } : 'invalid'
}
