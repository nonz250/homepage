import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'
import matter from 'gray-matter'
import { fixedClock } from '../lib/clock'
import { runGenerator } from '../lib/generatePipeline'

const SLUG = 'sample-article'
const SOURCE_PATH = `site-articles/${SLUG}.md`
const ZENN_PATH = `articles/${SLUG}.md`
const QIITA_PATH = `public/${SLUG}.md`
const ALLOWLIST_PATH = 'public/.allowlist'

const DEFAULT_TITLE = 'サンプル記事'
const DEFAULT_PUBLISHED_AT = '2026-01-01T00:00:00Z'

const FIRST_IMAGE = '/images/sample/first_image.png'
const SECOND_IMAGE = '/images/sample/second.png'

const EXPECTED_ZENN_ARTICLE = `---
title: "サンプル記事"
emoji: "🤖"
type: "tech"
topics: ["ai", "typescript"]
published: true
published_at: '2026-01-01T00:00:00Z'
---

本文

![画像](${FIRST_IMAGE})
`

const COMMIT_SHA_LENGTH = 40
const UNKNOWN_SHA = '0'.repeat(COMMIT_SHA_LENGTH)

const REPO_ROOT = resolve(__dirname, '../..')
const TSX_CLI = join(REPO_ROOT, 'node_modules/tsx/dist/cli.mjs')
const GENERATE_SCRIPT = join(REPO_ROOT, 'scripts/generate.ts')
const EXIT_SUCCESS = 0
const SHALLOW_CLONE_DEPTH = 1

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
  {
    topics,
    images,
    title = DEFAULT_TITLE,
    publishedAt = DEFAULT_PUBLISHED_AT,
  }: {
    topics: readonly string[]
    images: readonly string[]
    title?: string
    publishedAt?: string
  },
): void {
  write(
    repo,
    SOURCE_PATH,
    [
      '---',
      `title: ${title}`,
      'emoji: "🤖"',
      'type: tech',
      `topics: ${JSON.stringify(topics)}`,
      'published: true',
      `published_at: '${publishedAt}'`,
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
    titleLines = [`title: ${DEFAULT_TITLE}`],
  }: {
    tags: readonly string[]
    organizationUrlName?: string | null
    imageUrls?: readonly string[]
    titleLines?: readonly string[]
  },
): void {
  write(
    repo,
    QIITA_PATH,
    [
      '---',
      ...titleLines,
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

function readGeneratedFiles(repo: string): Record<string, string> {
  const paths = [ZENN_PATH, QIITA_PATH, ALLOWLIST_PATH]
  return Object.fromEntries(paths.map((path) => [path, read(repo, path)]))
}

function runGenerateScript(repo: string): {
  exitCode: number | null
  stderr: string
} {
  const env = { ...process.env }
  delete env.GITHUB_REPOSITORY
  delete env.CONTENT_COMMIT_SHA
  const result = spawnSync(process.execPath, [TSX_CLI, GENERATE_SCRIPT], {
    cwd: repo,
    encoding: 'utf8',
    env,
  })
  return { exitCode: result.status, stderr: result.stderr }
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

  it('大文字・小文字と順序だけが違うときは、Qiita の記事のタグをそのまま残す', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai', 'typescript'], images: [] })
    writePublishedQiita(repo, { tags: ['TypeScript', 'AI'] })
    commitAll(repo)

    generate(repo)

    assert.deepEqual(qiitaFrontmatter(repo).tags, ['TypeScript', 'AI'])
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

describe('投稿済みの記事', () => {
  it('原稿も画像も変えていなければ、生成したファイルが 1 バイトも変わらない', () => {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai', 'typescript'], images: [FIRST_IMAGE] })
    const published = commitAll(repo)
    writePublishedQiita(repo, {
      tags: ['TypeScript', 'AI'],
      organizationUrlName: null,
      imageUrls: [rawUrl(published, FIRST_IMAGE)],
    })
    write(repo, ZENN_PATH, EXPECTED_ZENN_ARTICLE)
    write(repo, ALLOWLIST_PATH, `${SLUG}\n`)
    commitAll(repo)
    const before = readGeneratedFiles(repo)

    generate(repo)

    assert.deepEqual(readGeneratedFiles(repo), before)
    assert.equal(git(repo, 'status', '--porcelain'), '')
  })

  it('qiita-cli が折り返さずに保存する最長のタイトルでも、記事が変わらない', () => {
    const repo = createRepo()
    writeSource(repo, {
      topics: ['ai'],
      images: [],
      title:
        'Build a small command line tool with TypeScript and publish it to npm for free',
    })
    writePublishedQiita(repo, {
      tags: ['ai'],
      titleLines: [
        'title: Build a small command line tool with TypeScript and publish it to npm for free',
      ],
    })
    commitAll(repo)
    const before = read(repo, QIITA_PATH)

    generate(repo)

    assert.equal(read(repo, QIITA_PATH), before)
  })

  it('qiita-cli が折り返して保存した長いタイトルでも、記事が変わらない', () => {
    const repo = createRepo()
    writeSource(repo, {
      topics: ['ai'],
      images: [],
      title:
        'Build a small command line tool with TypeScript and publish it to npm for teams',
    })
    writePublishedQiita(repo, {
      tags: ['ai'],
      titleLines: [
        'title: >-',
        '  Build a small command line tool with TypeScript and publish it to npm for',
        '  teams',
      ],
    })
    commitAll(repo)
    const before = read(repo, QIITA_PATH)

    generate(repo)

    assert.equal(read(repo, QIITA_PATH), before)
  })

  it('組織の名前が入っていれば、そのまま残す', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [] })
    writePublishedQiita(repo, {
      tags: ['ai'],
      organizationUrlName: 'sample-org',
    })
    commitAll(repo)

    generate(repo)

    assert.equal(qiitaFrontmatter(repo).organization_url_name, 'sample-org')
  })
})

describe('投稿済みの記事の画像 URL', () => {
  it('変えた画像の URL だけが最新のコミットを指し、ほかの行は変わらない', () => {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    write(repo, SECOND_IMAGE, 'second')
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE, SECOND_IMAGE] })
    const published = commitAll(repo)
    writePublishedQiita(repo, {
      tags: ['ai'],
      organizationUrlName: 'sample-org',
      imageUrls: [
        rawUrl(published, FIRST_IMAGE),
        rawUrl(published, SECOND_IMAGE),
      ],
    })
    write(repo, FIRST_IMAGE, 'first (updated)')
    const head = commitAll(repo)
    const before = read(repo, QIITA_PATH)

    generate(repo)

    assert.equal(
      read(repo, QIITA_PATH),
      before.replace(rawUrl(published, FIRST_IMAGE), rawUrl(head, FIRST_IMAGE)),
    )
  })

  it('記事に入っているコミットが履歴に無ければ、最新のコミットを指す', () => {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE] })
    writePublishedQiita(repo, {
      tags: ['ai'],
      imageUrls: [rawUrl(UNKNOWN_SHA, FIRST_IMAGE)],
    })
    const head = commitAll(repo)

    generate(repo)

    const generated = read(repo, QIITA_PATH)
    assert.ok(generated.includes(rawUrl(head, FIRST_IMAGE)))
    assert.ok(!generated.includes(UNKNOWN_SHA))
  })

  it('記事に入っているコミットの時点に画像が無ければ、最新のコミットを指す', () => {
    const repo = createRepo()
    const beforeImage = commitAll(repo)
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE] })
    writePublishedQiita(repo, {
      tags: ['ai'],
      imageUrls: [rawUrl(beforeImage, FIRST_IMAGE)],
    })
    const head = commitAll(repo)

    generate(repo)

    const generated = read(repo, QIITA_PATH)
    assert.ok(generated.includes(rawUrl(head, FIRST_IMAGE)))
    assert.ok(!generated.includes(beforeImage))
  })

  it('どちらのコミットにも画像が無ければ、最新のコミットを指す', () => {
    const repo = createRepo()
    const published = commitAll(repo)
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE] })
    writePublishedQiita(repo, {
      tags: ['ai'],
      imageUrls: [rawUrl(published, FIRST_IMAGE)],
    })
    const head = commitAll(repo)

    generate(repo)

    assert.ok(read(repo, QIITA_PATH).includes(rawUrl(head, FIRST_IMAGE)))
  })

  it('画像を足すと、足した画像だけが最新のコミットを指す', () => {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    const published = commitAll(repo)
    write(repo, SECOND_IMAGE, 'second')
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE, SECOND_IMAGE] })
    writePublishedQiita(repo, {
      tags: ['ai'],
      imageUrls: [rawUrl(published, FIRST_IMAGE)],
    })
    const head = commitAll(repo)

    generate(repo)

    const generated = read(repo, QIITA_PATH)
    assert.ok(generated.includes(rawUrl(published, FIRST_IMAGE)))
    assert.ok(generated.includes(rawUrl(head, SECOND_IMAGE)))
  })
})

describe('原稿の公開日時', () => {
  for (const publishedAt of [
    '2024-02-29 21:00',
    '2024-02-29T21:00:00+09:00',
    '2024-02-29T12:00:00Z',
  ]) {
    it(`うるう日の ${publishedAt} は、書いたとおりに Zenn の記事に入る`, () => {
      const repo = createRepo()
      writeSource(repo, { topics: ['ai'], images: [], publishedAt })
      commitAll(repo)

      generate(repo)

      assert.equal(matter(read(repo, ZENN_PATH)).data.published_at, publishedAt)
    })
  }

  for (const publishedAt of [
    '2025-02-29 21:00',
    '2025-02-29T21:00:00+09:00',
    '2025-02-29T12:00:00Z',
    '2025-04-31 21:00',
    '2025-01-01 25:00',
    'abc',
  ]) {
    it(`実在しない日時の ${publishedAt} は、エラーになる`, () => {
      const repo = createRepo()
      writeSource(repo, { topics: ['ai'], images: [], publishedAt })
      commitAll(repo)

      assert.throws(() => generate(repo), /published_at は実在する日時を/)
    })
  }
})

describe('generate コマンド', () => {
  function createPublishedRepo(): string {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    const published = commitAll(repo)
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE] })
    writePublishedQiita(repo, {
      tags: ['ai'],
      imageUrls: [rawUrl(published, FIRST_IMAGE)],
    })
    commitAll(repo)
    return repo
  }

  it('履歴がすべてある repo では成功する', () => {
    const repo = createPublishedRepo()

    const { exitCode, stderr } = runGenerateScript(repo)

    assert.equal(exitCode, EXIT_SUCCESS, stderr)
  })

  it('履歴が一部しか無い repo では失敗し、public/ を変えない', () => {
    const origin = createPublishedRepo()
    const shallow = join(createTempDir(), 'shallow')
    git(
      origin,
      'clone',
      '--quiet',
      `--depth=${SHALLOW_CLONE_DEPTH}`,
      pathToFileURL(origin).href,
      shallow,
    )

    const { exitCode, stderr } = runGenerateScript(shallow)

    assert.notEqual(exitCode, EXIT_SUCCESS)
    assert.match(stderr, /shallow clone/)
    assert.equal(git(shallow, 'status', '--porcelain'), '')
  })
})
