#!/usr/bin/env node
/**
 * `scripts/generate.ts` — 記事コンテンツパイプライン v4 の CLI エントリポイント。
 *
 * 役割:
 *   - CI / ローカルから `npm run generate` で呼び出される
 *   - commit SHA の解決 (env / git fallback) と実行環境の検査のみ担当し、
 *     変換は `scripts/lib/generatePipeline.ts` に委譲する
 *   - fork CI (GITHUB_REPOSITORY が canonical と異なる) では画像 URL 書き換えを
 *     skip する (raw.githubusercontent が他リポジトリ向けにならないよう保護)
 *
 * 実行:
 *   tsx scripts/generate.ts
 *   CONTENT_COMMIT_SHA=xxx tsx scripts/generate.ts
 */

import { runGenerator } from './lib/generatePipeline'
import {
  isCanonicalRepository,
  isShallowRepository,
  resolveCommitSha,
} from './lib/git-rev'
import { systemClock } from './lib/clock'

/**
 * CLI 実行時のメイン処理。例外は stderr に出して exit 1 で止める。
 */
function main(): void {
  const rootDir = process.cwd()
  // 警告だけで進むと、履歴に無い SHA と判定された画像の URL がすべて変わり、
  // 変えていない Qiita の記事まで更新される。
  if (isShallowRepository(rootDir)) {
    throw new Error(
      'shallow clone detected; fetch the full history (git fetch --unshallow) before running generate',
    )
  }
  const commitSha = resolveCommitSha()
  const canonical = isCanonicalRepository()
  if (!canonical) {
    // fork CI では canonical と不一致なので、raw.githubusercontent への
    // 書き換えを skip する (他人のリポジトリ向けに永続 URL を生成しない)。
    console.warn(
      '[generate] GITHUB_REPOSITORY is not canonical; image URL rewrite will be skipped.',
    )
  }
  const result = runGenerator({
    rootDir,
    commitSha,
    clock: systemClock,
    skipImageUrlRewrite: !canonical,
  })
  console.log(
    `[generate] wrote ${result.zennOutputs.length} zenn + ${result.qiitaOutputs.length} qiita articles, ` +
      `removed ${result.removedQiitaOutputs.length} obsolete qiita outputs, ` +
      `kept ${result.suspendedQiitaOutputs.length} suspended qiita outputs, ` +
      `skipped ${result.skippedDrafts.length} drafts.`,
  )
}

try {
  main()
} catch (error) {
  const message = (error as Error).stack ?? String(error)
  process.stderr.write(`[generate] failed:\n${message}\n`)
  process.exit(1)
}
