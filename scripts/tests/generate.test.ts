import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'
import matter from 'gray-matter'
import { fixedClock } from '../lib/clock'
import { runGenerator } from '../lib/generatePipeline'

const SLUG = 'sample-article'
const SOURCE_PATH = `site-articles/${SLUG}.md`
const QIITA_PATH = `public/${SLUG}.md`
const ALLOWLIST_PATH = 'public/.allowlist'

const FIRST_IMAGE = '/images/sample/first_image.png'
const SECOND_IMAGE = '/images/sample/second.png'

const CLOCK = fixedClock('2026-01-02T00:00:00Z')

const tempDirs: string[] = []

after(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'homepage-generate-'))
  tempDirs.push(dir)
  return dir
}

function git(repo: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      // 開発者ごとの署名や hook の設定でテストの結果が変わらないようにする。
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_AUTHOR_NAME: 'test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  }).trim()
}

function createRepo(): string {
  const repo = createTempDir()
  git(repo, 'init', '--quiet')
  return repo
}

function write(repo: string, path: string, content: string): void {
  const fullPath = join(repo, path)
  mkdirSync(dirname(fullPath), { recursive: true })
  writeFileSync(fullPath, content)
}

function read(repo: string, path: string): string {
  return readFileSync(join(repo, path), 'utf8')
}

function commitAll(repo: string): string {
  git(repo, 'add', '--all')
  git(repo, 'commit', '--quiet', '--allow-empty', '--message', 'update')
  return git(repo, 'rev-parse', 'HEAD')
}

function writeSource(
  repo: string,
  { topics, images }: { topics: readonly string[]; images: readonly string[] },
): void {
  write(
    repo,
    SOURCE_PATH,
    [
      '---',
      'title: サンプル記事',
      'emoji: "🤖"',
      'type: tech',
      `topics: ${JSON.stringify(topics)}`,
      'published: true',
      "published_at: '2026-01-01T00:00:00Z'",
      'zenn: true',
      `zennSlug: ${SLUG}`,
      'qiita: true',
      `qiitaSlug: ${SLUG}`,
      '---',
      '',
      '本文',
      '',
      ...images.flatMap((image) => [`![画像](${image})`, '']),
    ].join('\n'),
  )
}

function writePublishedQiita(
  repo: string,
  {
    tags,
    organizationUrlName = null,
    imageUrls = [],
  }: {
    tags: readonly string[]
    organizationUrlName?: string | null
    imageUrls?: readonly string[]
  },
): void {
  write(
    repo,
    QIITA_PATH,
    [
      '---',
      'title: サンプル記事',
      'tags:',
      ...tags.map((tag) => `  - ${tag}`),
      'private: false',
      "updated_at: '2026-01-01T09:00:00+09:00'",
      'id: published-article-id',
      `organization_url_name: ${organizationUrlName}`,
      'slide: false',
      'ignorePublish: false',
      '---',
      '',
      '本文',
      '',
      ...imageUrls.flatMap((url) => [`![画像](${url})`, '']),
    ].join('\n').replace(/\n+$/, '\n'),
  )
}

function rawUrl(sha: string, image: string): string {
  return `https://raw.githubusercontent.com/nonz250/homepage/${sha}${image}`
}

function generate(repo: string): void {
  runGenerator({
    rootDir: repo,
    commitSha: git(repo, 'rev-parse', 'HEAD'),
    clock: CLOCK,
  })
}

function qiitaFrontmatter(repo: string): Record<string, unknown> {
  return matter(read(repo, QIITA_PATH)).data
}

function sortedTags(repo: string): string[] {
  return (qiitaFrontmatter(repo).tags as string[])
    .map((tag) => tag.toLowerCase())
    .sort()
}

describe('Qiita のタグ', () => {
  it('原稿にタグを足すと、Qiita の記事のタグにも足される', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['typescript', 'ai', 'mcp'], images: [] })
    writePublishedQiita(repo, { tags: ['TypeScript', 'AI'] })
    commitAll(repo)

    generate(repo)

    assert.deepEqual(sortedTags(repo), ['ai', 'mcp', 'typescript'])
  })

  it('原稿からタグを消すと、Qiita の記事のタグからも消える', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['typescript'], images: [] })
    writePublishedQiita(repo, { tags: ['TypeScript', 'AI'] })
    commitAll(repo)

    generate(repo)

    assert.deepEqual(sortedTags(repo), ['typescript'])
  })
})

describe('まだ Qiita に投稿していない記事', () => {
  it('記事 ID が空で、画像が最新のコミットを指す記事を生成する', () => {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE] })
    const head = commitAll(repo)

    generate(repo)

    assert.equal(qiitaFrontmatter(repo).id, '')
    assert.ok(read(repo, QIITA_PATH).includes(rawUrl(head, FIRST_IMAGE)))
    assert.equal(read(repo, ALLOWLIST_PATH), `${SLUG}\n`)
  })
})
