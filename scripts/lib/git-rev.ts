import { execFileSync } from 'node:child_process'
import {
  CANONICAL_GITHUB_OWNER,
  CANONICAL_GITHUB_REPO,
} from './constants'

/**
 * git 由来の commit SHA、画像の blob ID、repository 判定を扱う薄い adapter。
 *
 * 設計:
 *   - 画像 URL の SHA には、CI でもローカルでも checkout 済みの HEAD を使う。
 *     `CONTENT_COMMIT_SHA` env は、別のコミットを指したいときだけ渡す。
 *   - fork CI では `GITHUB_REPOSITORY` が canonical と一致しないため、画像 URL
 *     生成を skip する判定フックを提供する (raw.githubusercontent を他人の
 *     リポジトリ向けに生成しないための措置)。
 *
 * env と fallback は引数で注入できる。
 */

/**
 * `git rev-parse --verify --quiet` が、指定した object が無いときに返す終了コード。
 */
const GIT_OBJECT_NOT_FOUND_EXIT_CODE = 1

/**
 * resolveCommitSha に渡す依存注入コンテナ。
 *
 * - `env`: プロセス環境変数レコード。省略時は `process.env`。
 * - `fallback`: env 未設定時に呼ぶ関数。省略時は `git rev-parse HEAD` を実行。
 */
export interface ResolveCommitShaOptions {
  readonly env?: NodeJS.ProcessEnv
  readonly fallback?: () => string
}

/**
 * 本番 generator が使う commit SHA 解決のエントリポイント。
 *
 * 優先順位:
 *   1. env.CONTENT_COMMIT_SHA (trim 後が非空なら採用)
 *   2. fallback() (デフォルトは git rev-parse HEAD)
 *
 * どちらも空文字なら throw で fail-closed。
 */
export function resolveCommitSha(
  options: ResolveCommitShaOptions = {},
): string {
  const env = options.env ?? process.env
  const injected = (env.CONTENT_COMMIT_SHA ?? '').trim()
  if (injected.length > 0) {
    return injected
  }
  const fallback = options.fallback ?? defaultFallback
  const resolved = fallback().trim()
  if (resolved.length === 0) {
    throw new Error(
      '[resolveCommitSha] could not resolve commit SHA: neither CONTENT_COMMIT_SHA nor git fallback returned a value',
    )
  }
  return resolved
}

/**
 * デフォルトの fallback 実装: `git rev-parse HEAD` を同期実行する。
 *
 * child_process の単一呼び出しに閉じるため、shell 経由ではなく execFileSync を
 * 使って引数インジェクションの余地を断つ。
 */
function defaultFallback(): string {
  try {
    const stdout = execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return stdout
  } catch (error) {
    throw new Error(
      `[resolveCommitSha] git rev-parse HEAD failed: ${(error as Error).message}`,
    )
  }
}

/**
 * 指定コミットの時点でのファイルの blob ID を返す。
 *
 * コミットが履歴に無いときと、そのコミットにファイルが無いときは undefined を
 * 返す。それ以外の失敗まで undefined にすると、git を実行できない環境で全画像の
 * URL が変わるため、例外のまま上げる。
 */
export function resolveBlobId(
  rootDir: string,
  commitSha: string,
  repoRelativePath: string,
): string | undefined {
  try {
    return execFileSync(
      'git',
      ['rev-parse', '--verify', '--quiet', `${commitSha}:${repoRelativePath}`],
      { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim()
  } catch (error) {
    if (
      (error as { status?: number | null }).status ===
      GIT_OBJECT_NOT_FOUND_EXIT_CODE
    ) {
      return undefined
    }
    throw error
  }
}

/**
 * 履歴の一部しか取得していない clone かどうかを判定する。
 */
export function isShallowRepository(rootDir: string): boolean {
  const stdout = execFileSync(
    'git',
    ['rev-parse', '--is-shallow-repository'],
    { cwd: rootDir, encoding: 'utf8' },
  )
  return stdout.trim() === 'true'
}

/**
 * isCanonicalRepository 用の依存注入コンテナ。
 */
export interface IsCanonicalRepositoryOptions {
  readonly env?: NodeJS.ProcessEnv
}

/**
 * 現在の実行環境が canonical リポジトリ (`nonz250/homepage`) かを判定する。
 *
 * - GitHub Actions では `GITHUB_REPOSITORY=owner/repo` が設定されるため、
 *   値が `CANONICAL_GITHUB_OWNER/CANONICAL_GITHUB_REPO` と一致するかで
 *   canonical / fork を見分ける。
 * - 未設定 (= ローカル開発や他の CI) の場合は canonical 扱い (true)。
 *   fork 対策はあくまで raw.githubusercontent URL を他人のリポジトリ向けに
 *   生成してしまう事故を防ぐためで、env が未設定なら通常パスを走らせる。
 */
export function isCanonicalRepository(
  options: IsCanonicalRepositoryOptions = {},
): boolean {
  const env = options.env ?? process.env
  const repository = env.GITHUB_REPOSITORY
  if (repository === undefined || repository.length === 0) {
    return true
  }
  return repository === `${CANONICAL_GITHUB_OWNER}/${CANONICAL_GITHUB_REPO}`
}
