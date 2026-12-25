import type { Element } from 'hast'
import type { HttpClient } from '../ogp/httpClient'
import { fetchGitHubFile, type GitHubFileFailure } from './fetchGitHubFile'
import { highlightGitHubFile } from './highlightGitHubFile'
import type { GitHubFile } from './parseGitHubFileUrl'

export type GitHubCode =
  | { readonly ok: true; readonly code: Element }
  | GitHubFileFailure

export type LoadGitHubCodeFn = (file: GitHubFile) => Promise<GitHubCode>

/** GitHub のファイルを取得し、表示する行を色分けして返す。 */
export async function loadGitHubCode(
  file: GitHubFile,
  client: HttpClient,
): Promise<GitHubCode> {
  const content = await fetchGitHubFile(file, client)
  return content.ok
    ? { ok: true, code: await highlightGitHubFile(content.lines, file) }
    : content
}
