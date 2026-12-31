import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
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
import { runGenerator, type GeneratorResult } from '../lib/generatePipeline'

const SLUG = 'sample-article'
const SOURCE_PATH = `site-articles/${SLUG}.md`
const ZENN_PATH = `articles/${SLUG}.md`
const QIITA_PATH = `public/${SLUG}.md`
const ALLOWLIST_PATH = 'public/.allowlist'

const DEFAULT_TITLE = 'サンプル記事'
const DEFAULT_PUBLISHED_AT = '2026-01-01T00:00:00Z'
const FUTURE_PUBLISHED_AT = '2026-02-01T00:00:00Z'
const NOW = '2026-01-02T00:00:00Z'
const ONE_SECOND_AFTER_NOW = '2026-01-02T00:00:01Z'

const PUBLISHED_ARTICLE_ID = 'published-article-id'

const FIRST_IMAGE = '/images/sample/first_image.png'
const SECOND_IMAGE = '/images/sample/second.png'

const EXPECTED_ZENN_ARTICLE = `---
title: "サンプル記事"
emoji: "🤖"
type: "tech"
topics: ["ai", "typescript"]
published: true
published_at: '2026-01-01 09:00'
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
const ALLOWLIST_CHECK = ['bash', 'scripts/assert-public-allowlist.sh'] as const
/** publish-qiita.yml が投稿の前に実行する検査。 */
const PRE_PUBLISH_CHECKS = [
  ['bash', 'scripts/assert-frontmatter-size.sh', 'site-articles'],
  [process.execPath, 'scripts/verify-generated-frontmatter.js'],
  ['bash', 'scripts/grep-forbidden-patterns.sh', 'public'],
  ALLOWLIST_CHECK,
  ['bash', 'scripts/assert-no-qiita-leaked-drafts.sh'],
] as const
const SHALLOW_CLONE_DEPTH = 1

const CLOCK = fixedClock(NOW)

/** frontmatter の後の空行を 1 行目と数えたときの、2 つ目の段落の行番号。 */
const FOOTNOTE_LINE_NUMBER = 4

const TOPIC_MAX_COUNT = 5
const ZENN_TOPIC_MAX_LENGTH = 18

const UNPUBLISHED_STATES = [
  { state: 'published を false にした状態', source: { published: false } },
  { state: 'qiita を false にした状態', source: { qiita: false } },
  {
    state: 'published_at を未来の日時にした状態',
    source: { publishedAt: FUTURE_PUBLISHED_AT },
  },
] as const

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
    published = true,
    publishedAt = DEFAULT_PUBLISHED_AT,
    archived,
    zenn = true,
    qiita = true,
    zennSlug = SLUG,
    qiitaSlug = SLUG,
    body = '本文',
    path = SOURCE_PATH,
  }: {
    topics: readonly string[]
    images: readonly string[]
    title?: string
    published?: boolean
    publishedAt?: string
    archived?: string
    zenn?: boolean
    qiita?: boolean
    zennSlug?: string
    qiitaSlug?: string
    body?: string
    path?: string
  },
): void {
  write(
    repo,
    path,
    [
      '---',
      `title: ${title}`,
      'emoji: "🤖"',
      'type: tech',
      `topics: ${JSON.stringify(topics)}`,
      `published: ${published}`,
      `published_at: '${publishedAt}'`,
      ...(archived === undefined ? [] : [`archived: ${archived}`]),
      `zenn: ${zenn}`,
      `zennSlug: ${zennSlug}`,
      `qiita: ${qiita}`,
      `qiitaSlug: ${qiitaSlug}`,
      '---',
      '',
      body,
      '',
      ...images.flatMap((image) => [`![画像](${image})`, '']),
    ].join('\n'),
  )
}

function writePublishedQiita(
  repo: string,
  {
    tags,
    id = PUBLISHED_ARTICLE_ID,
    organizationUrlName = null,
    imageUrls = [],
    titleLines = [`title: ${DEFAULT_TITLE}`],
  }: {
    tags: readonly string[]
    id?: string | null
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
      `id: ${id === '' ? "''" : id}`,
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

function generate(repo: string): GeneratorResult {
  return runGenerator({
    rootDir: repo,
    commitSha: git(repo, 'rev-parse', 'HEAD'),
    clock: CLOCK,
  })
}

function generateWithBody(body: string): string {
  const repo = createRepo()
  writeSource(repo, { topics: ['ai'], images: [], body })
  commitAll(repo)
  generate(repo)
  return repo
}

function convertBody(body: string): string {
  return matter(read(generateWithBody(body), QIITA_PATH)).content.trim()
}

function runInRepo(
  repo: string,
  [command, script, ...args]: readonly [string, string, ...string[]],
): { exitCode: number | null; stdout: string; stderr: string } {
  const result = spawnSync(command, [join(REPO_ROOT, script), ...args], {
    cwd: repo,
    encoding: 'utf8',
  })
  return {
    exitCode: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }
}

function readGeneratedFiles(repo: string): Record<string, string> {
  const paths = [ZENN_PATH, QIITA_PATH, ALLOWLIST_PATH]
  return Object.fromEntries(paths.map((path) => [path, read(repo, path)]))
}

function runGenerateScript(repo: string): {
  exitCode: number | null
  stdout: string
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
  return {
    exitCode: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }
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

  it('日本語のタグがあっても、違いが大文字・小文字と順序だけなら、Qiita の記事のタグをそのまま残す', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['vue', '個人開発'], images: [] })
    writePublishedQiita(repo, { tags: ['個人開発', 'Vue'] })
    commitAll(repo)

    generate(repo)

    assert.deepEqual(qiitaFrontmatter(repo).tags, ['個人開発', 'Vue'])
  })

  it('大文字・小文字と順序のほかにも違いがあれば、原稿に書いた表記と順序に変わる', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['vue', '個人開発', 'ai'], images: [] })
    writePublishedQiita(repo, { tags: ['個人開発', 'Vue'] })
    commitAll(repo)

    generate(repo)

    assert.deepEqual(qiitaFrontmatter(repo).tags, ['vue', '個人開発', 'ai'])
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

describe('原稿の archived', () => {
  const article = { topics: ['ai'], images: [] }

  for (const archived of ['true', 'false']) {
    it(`${archived} と書いても、生成したファイルは archived を書かないときと 1 バイトも変わらない`, () => {
      const repo = createRepo()
      writeSource(repo, article)
      commitAll(repo)
      generate(repo)
      const withoutArchived = readGeneratedFiles(repo)

      writeSource(repo, { ...article, archived })
      generate(repo)

      assert.deepEqual(readGeneratedFiles(repo), withoutArchived)
    })
  }

  for (const archived of ['"true"', '1', 'null']) {
    it(`真偽値でない ${archived} は、エラーになる`, () => {
      const repo = createRepo()
      writeSource(repo, { ...article, archived })
      commitAll(repo)

      assert.throws(() => generate(repo), { message: /"archived"/ })
    })
  }
})

describe('原稿の topics', () => {
  const generateWithTopics = (
    topics: readonly string[],
    source: {
      zenn?: boolean
      qiita?: boolean
      published?: boolean
      publishedAt?: string
    } = {},
  ): string => {
    const repo = createRepo()
    writeSource(repo, { topics, images: [], ...source })
    commitAll(repo)
    generate(repo)
    return repo
  }

  it('Zenn に出さない記事では、日本語、大文字、記号を書いたとおりに Qiita のタグにする', () => {
    const topics = ['Twitter', 'Laravel', 'Vue.js', 'Webサービス', '個人開発']

    const repo = generateWithTopics(topics, { zenn: false })

    assert.deepEqual(qiitaFrontmatter(repo).tags, topics)
  })

  it('Zenn に出す記事では、日本語を書いたとおりに Zenn と Qiita のタグにする', () => {
    const topics = ['vue', '個人開発']

    const repo = generateWithTopics(topics)

    assert.deepEqual(matter(read(repo, ZENN_PATH)).data.topics, topics)
    assert.deepEqual(qiitaFrontmatter(repo).tags, topics)
  })

  for (const topic of ['Vue.js', 'my-topic', 'a_b', 'C#']) {
    it(`半角の記号を含む ${topic} は、Zenn に出す記事だけでエラーになる`, () => {
      assert.throws(() => generateWithTopics(['ai', topic]), {
        message: /"topics"/,
      })
      assert.doesNotThrow(() =>
        generateWithTopics(['ai', topic], { zenn: false }),
      )
    })
  }

  for (const { label, letter } of [
    { label: '日本語', letter: 'あ' },
    { label: '英字', letter: 'a' },
  ]) {
    const longest = letter.repeat(ZENN_TOPIC_MAX_LENGTH)
    const tooLong = `${longest}${letter}`

    it(`${label}の ${longest.length} 文字は、Zenn に出す記事に書ける`, () => {
      assert.doesNotThrow(() => generateWithTopics([longest]))
    })

    it(`${label}の ${tooLong.length} 文字は、Zenn に出す記事だけでエラーになる`, () => {
      assert.throws(() => generateWithTopics([tooLong]), {
        message: /"topics"/,
      })
      assert.doesNotThrow(() => generateWithTopics([tooLong], { zenn: false }))
    })
  }

  for (const zenn of [true, false]) {
    for (const { label, topic } of [
      { label: '空文字', topic: '' },
      { label: '半角の空白を含むトピック', topic: 'Vue js' },
      { label: '全角の空白を含むトピック', topic: 'Vue　js' },
      { label: '空白で始まるトピック', topic: ' Vue' },
      { label: '改行で終わるトピック', topic: 'Vue\n' },
    ]) {
      it(`zenn が ${zenn} の記事では、${label}はエラーになる`, () => {
        assert.throws(() => generateWithTopics(['ai', topic], { zenn }), {
          message: /"topics"/,
        })
      })
    }
  }

  it(`${TOPIC_MAX_COUNT} 個まで書けて、1 個増やすとエラーになる`, () => {
    const topics = Array.from(
      { length: TOPIC_MAX_COUNT },
      (_, index) => `topic${index}`,
    )

    assert.doesNotThrow(() => generateWithTopics(topics))
    assert.throws(() => generateWithTopics([...topics, 'extra']), {
      message: /"topics"/,
    })
  })

  for (const { state, source } of UNPUBLISHED_STATES) {
    it(`${state}でも、Zenn に出す記事に半角の記号を書くとエラーになる`, () => {
      assert.throws(() => generateWithTopics(['Vue.js'], source), {
        message: /"topics"/,
      })
    })
  }

  it('Qiita に出す記事では、1 個も書かないとエラーになる', () => {
    assert.throws(() => generateWithTopics([]), { message: /"topics"/ })
    assert.doesNotThrow(() => generateWithTopics(['ai']))
  })

  it('Qiita に出さない記事では、1 個も書かなくてよい', () => {
    assert.doesNotThrow(() => generateWithTopics([], { qiita: false }))
  })

  for (const { state, source } of UNPUBLISHED_STATES.filter(
    ({ source }) => !('qiita' in source),
  )) {
    it(`${state}でも、Qiita に出す記事に 1 個も書かないとエラーになる`, () => {
      assert.throws(() => generateWithTopics([], source), {
        message: /"topics"/,
      })
    })
  }

  for (const { label, line, field } of [
    { label: '項目ごと書かない原稿', line: '', field: 'topics' },
    { label: '値の無い項目', line: 'topics:\n', field: 'topics' },
    { label: '引用符で囲まない数字', line: 'topics: [2024]\n', field: 'topics' },
    {
      label: 'qiitaTags の項目',
      line: 'topics: ["ai"]\nqiitaTags: ["Vue.js"]\n',
      field: 'qiitaTags',
    },
  ]) {
    it(`${label}は、${field} を示すエラーになる`, () => {
      const repo = createRepo()
      writeSource(repo, { topics: ['ai'], images: [] })
      const source = read(repo, SOURCE_PATH)
      write(repo, SOURCE_PATH, source.replace('topics: ["ai"]\n', line))
      commitAll(repo)

      assert.throws(() => generate(repo), {
        message: new RegExp(`"${field}"`),
      })
    })
  }
})

describe('Qiita に公開しない記事', () => {
  for (const { state, source } of UNPUBLISHED_STATES) {
    it(`${state}で、まだ投稿していなければ public/ に出ない`, () => {
      const repo = createRepo()
      writeSource(repo, { topics: ['ai'], images: [], ...source })
      commitAll(repo)

      const result = generate(repo)

      assert.equal(existsSync(join(repo, QIITA_PATH)), false)
      assert.deepEqual(result.suspendedQiitaOutputs, [])
    })

    for (const { label, id } of [
      { label: '空文字', id: '' },
      { label: 'null', id: null },
    ]) {
      it(`${state}で、記事 ID が${label}のファイルがあれば消える`, () => {
        const repo = createRepo()
        writeSource(repo, { topics: ['ai'], images: [], ...source })
        writePublishedQiita(repo, { tags: ['ai'], id })
        commitAll(repo)

        const result = generate(repo)

        assert.equal(existsSync(join(repo, QIITA_PATH)), false)
        assert.deepEqual(result.suspendedQiitaOutputs, [])
        assert.deepEqual(result.removedQiitaOutputs, [join(repo, QIITA_PATH)])
      })
    }
  }

  for (const { state, source } of UNPUBLISHED_STATES) {
    for (const { order, path } of [
      { order: '前', path: 'site-articles/a-unpublished.md' },
      { order: '後', path: 'site-articles/z-unpublished.md' },
    ]) {
      it(`${state}でまだ投稿していない記事が、qiitaSlug の同じ公開する記事よりファイル名の順で${order}にあれば、1 回目の生成から失敗する`, () => {
        const repo = createRepo()
        const article = { topics: ['ai'], images: [] }
        writeSource(repo, article)
        writeSource(repo, {
          ...article,
          ...source,
          path,
          zennSlug: 'unpublished-article',
        })
        commitAll(repo)

        assert.throws(() => generate(repo), {
          message: new RegExp(`slug collision detected:\\n  - ${SLUG}: `),
        })
      })
    }
  }

  it('published を false にしても、Zenn 用の記事は変わらない', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [], published: false })
    write(repo, ZENN_PATH, EXPECTED_ZENN_ARTICLE)
    commitAll(repo)

    generate(repo)

    assert.equal(read(repo, ZENN_PATH), EXPECTED_ZENN_ARTICLE)
  })
})

describe('投稿済みの記事の公開をやめる', () => {
  const ARTICLE = { topics: ['ai', 'typescript'], images: [FIRST_IMAGE] }

  function createPublishedRepo(): string {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, ARTICLE)
    const published = commitAll(repo)
    writePublishedQiita(repo, {
      tags: ['TypeScript', 'AI'],
      imageUrls: [rawUrl(published, FIRST_IMAGE)],
    })
    commitAll(repo)
    return repo
  }

  for (const { state, source } of UNPUBLISHED_STATES) {
    describe(`${state}のとき`, () => {
      it('記事 ID の入ったファイルが残り、ignorePublish だけが true に変わる', () => {
        const repo = createPublishedRepo()
        const before = read(repo, QIITA_PATH)
        writeSource(repo, { ...ARTICLE, ...source })

        generate(repo)

        assert.equal(
          read(repo, QIITA_PATH),
          before.replace('ignorePublish: false', 'ignorePublish: true'),
        )
        assert.equal(qiitaFrontmatter(repo).ignorePublish, true)
      })

      it('続けて 2 回生成しても、2 回目に差分が出ない', () => {
        const repo = createPublishedRepo()
        writeSource(repo, { ...ARTICLE, ...source })
        generate(repo)
        commitAll(repo)

        generate(repo)

        assert.equal(git(repo, 'status', '--porcelain'), '')
      })

      it('投稿を止めた記事として結果に入り、続けて生成しても入り続ける', () => {
        const repo = createPublishedRepo()
        writeSource(repo, { ...ARTICLE, ...source })

        const first = generate(repo)
        const second = generate(repo)

        for (const result of [first, second]) {
          assert.deepEqual(result.suspendedQiitaOutputs, [
            join(repo, QIITA_PATH),
          ])
          assert.deepEqual(result.removedQiitaOutputs, [])
          assert.deepEqual(result.qiitaOutputs, [])
        }
      })

      it('投稿前の検査がすべて成功する', () => {
        const repo = createPublishedRepo()
        writeSource(repo, { ...ARTICLE, ...source })

        generate(repo)

        assert.equal(read(repo, ALLOWLIST_PATH), `${SLUG}\n`)
        for (const check of PRE_PUBLISH_CHECKS) {
          const { exitCode, stderr } = runInRepo(repo, check)
          assert.equal(exitCode, EXIT_SUCCESS, stderr)
        }
      })

      it('公開に戻すと、元の記事に戻る', () => {
        const repo = createPublishedRepo()
        const before = read(repo, QIITA_PATH)
        writeSource(repo, { ...ARTICLE, ...source })
        generate(repo)
        commitAll(repo)
        writeSource(repo, ARTICLE)

        generate(repo)

        assert.equal(read(repo, QIITA_PATH), before)
        assert.equal(qiitaFrontmatter(repo).id, PUBLISHED_ARTICLE_ID)
        assert.equal(qiitaFrontmatter(repo).ignorePublish, false)
      })
    })
  }

  it('公開に戻すと、投稿を止めた記事として結果に入らなくなる', () => {
    const repo = createPublishedRepo()
    writeSource(repo, { ...ARTICLE, published: false })
    generate(repo)
    writeSource(repo, ARTICLE)

    const result = generate(repo)

    assert.deepEqual(result.suspendedQiitaOutputs, [])
    assert.deepEqual(result.qiitaOutputs, [join(repo, QIITA_PATH)])
  })

  it('下書きの間に変えたタイトルは、公開に戻すと同じ記事 ID のまま反映される', () => {
    const repo = createPublishedRepo()
    const title = '変えたタイトル'
    writeSource(repo, { ...ARTICLE, title, published: false })
    generate(repo)
    assert.equal(qiitaFrontmatter(repo).title, DEFAULT_TITLE)
    commitAll(repo)
    writeSource(repo, { ...ARTICLE, title })

    generate(repo)

    assert.equal(qiitaFrontmatter(repo).title, title)
    assert.equal(qiitaFrontmatter(repo).id, PUBLISHED_ARTICLE_ID)
    assert.equal(qiitaFrontmatter(repo).ignorePublish, false)
  })

  for (const { state, source } of [
    { state: 'published を false にした状態', source: { published: false } },
    { state: 'qiita を false にした状態', source: { qiita: false } },
  ]) {
    it(`${state}なら、Qiita で使えない記法が原稿にあっても生成が成功する`, () => {
      const repo = createPublishedRepo()
      writeSource(repo, {
        ...ARTICLE,
        ...source,
        body: '@[speakerdeck](sample-deck-id)',
      })

      generate(repo)

      assert.equal(qiitaFrontmatter(repo).id, PUBLISHED_ARTICLE_ID)
      assert.equal(qiitaFrontmatter(repo).ignorePublish, true)
    })
  }

  it('公開日時の 1 秒前までは投稿の対象から外れ、同時刻に対象に戻る', () => {
    const repo = createPublishedRepo()

    writeSource(repo, { ...ARTICLE, publishedAt: ONE_SECOND_AFTER_NOW })
    generate(repo)
    assert.equal(qiitaFrontmatter(repo).ignorePublish, true)

    writeSource(repo, { ...ARTICLE, publishedAt: NOW })
    generate(repo)
    assert.equal(qiitaFrontmatter(repo).ignorePublish, false)
  })

  for (const { state, source } of UNPUBLISHED_STATES) {
    it(`${state}の記事と公開する記事の qiitaSlug が同じなら失敗する`, () => {
      const repo = createPublishedRepo()
      writeSource(repo, { ...ARTICLE, ...source })
      writeSource(repo, {
        ...ARTICLE,
        path: 'site-articles/another-article.md',
        zennSlug: 'another-article',
      })

      assert.throws(() => generate(repo), {
        message: new RegExp(`slug collision detected:\\n  - ${SLUG}: `),
      })
    })
  }
})

/** frontmatter のあとの空行を 1 行目と数えたときの、コードブロックの行。 */
const EMBED_BODY_LINE = 4
const embedBody = (language: string) =>
  ['説明', '', `\`\`\`${language}`, '<p>図</p>', '```'].join('\n')

describe('html-embed のコードブロックがある記事', () => {
  function createArticleRepo(
    body: string,
    source: Partial<Parameters<typeof writeSource>[1]> = {},
  ): string {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [], body, ...source })
    commitAll(repo)
    return repo
  }

  for (const language of [
    'html-embed',
    'HTML-Embed',
    'html-embed:sample',
    'diff html-embed',
  ]) {
    it(`Qiita に公開する記事に ${language} と書くと、行番号と直し方を示すエラーになる`, () => {
      const repo = createArticleRepo(embedBody(language))

      assert.throws(() => generate(repo), {
        message: new RegExp(
          `html-embed at line ${EMBED_BODY_LINE} of the body.*qiita を false にするか、図を画像に`,
        ),
      })
    })
  }

  for (const { place, body } of [
    { place: '箇条書き', body: '- 項目\n\n  ```html-embed\n  <p>図</p>\n  ```' },
    { place: ':::details', body: ':::details 題名\n```html-embed\n<p>図</p>\n```\n:::' },
  ]) {
    it(`${place}の中に書いても、Qiita に公開する記事ではエラーになる`, () => {
      const repo = createArticleRepo(body)

      assert.throws(() => generate(repo), { message: /html-embed at line/ })
    })
  }

  for (const { state, source } of UNPUBLISHED_STATES) {
    it(`${state}なら、Qiita 用の記事を作らずに生成が成功する`, () => {
      const repo = createArticleRepo(embedBody('html-embed'), source)

      generate(repo)

      assert.equal(existsSync(join(repo, QIITA_PATH)), false)
    })
  }

  it('Zenn 用の記事には、原稿と同じコードブロックが入る', () => {
    const repo = createArticleRepo(embedBody('html-embed'), { qiita: false })

    generate(repo)

    assert.ok(read(repo, ZENN_PATH).includes(embedBody('html-embed')))
  })

  for (const language of ['html', 'html:html-embed', '']) {
    it(`言語名が「${language}」のコードブロックは、Qiita 用の記事にそのまま入る`, () => {
      const repo = createArticleRepo(embedBody(language))

      generate(repo)

      assert.ok(read(repo, QIITA_PATH).includes(embedBody(language)))
    })
  }
})

/** frontmatter のあとの空行を 1 行目と数えたときの、埋め込みの行。 */
const SERVICE_EMBED_BODY_LINE = 4

describe('スライドやデザインのサービスの埋め込みがある記事', () => {
  function createArticleRepo(body: string): string {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [], body })
    commitAll(repo)
    return repo
  }

  const EMBEDS = [
    { service: 'slideshare', value: 'EP6Yf9I2idPXCb' },
    { service: 'speakerdeck', value: '4f926da9cb4cd0001f00a1ff?slide=24' },
    {
      service: 'docswell',
      value: 'https://www.docswell.com/s/ku-suke/LK7J5V-hello-docswell#p13',
    },
    { service: 'jsfiddle', value: 'https://jsfiddle.net/9wkngdue/' },
    {
      service: 'figma',
      value: 'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4/Sample',
    },
    {
      service: 'blueprintue',
      value: 'https://blueprintue.com/render/xmdvzpam/',
    },
  ]

  for (const { service, value } of EMBEDS) {
    const embed = `@[${service}](${value})`

    for (const { place, line } of [
      { place: '段落', line: embed },
      { place: '箇条書き', line: `- ${embed}` },
      { place: '引用', line: `> ${embed}` },
      { place: '見出し', line: `## ${embed}` },
      { place: '脚注の内容', line: `[^1]: ${embed}` },
    ]) {
      it(`${place}に @[${service}] と書くと、記法、行番号、直し方を示すエラーになる`, () => {
        const repo = createArticleRepo(`説明\n\n${line}`)

        assert.throws(
          () => generate(repo),
          (error: Error) =>
            error.message.includes(
              `${embed} at line ${SERVICE_EMBED_BODY_LINE} of the body.`,
            ) && error.message.includes('qiita を false にするか、リンクに'),
        )
        assert.equal(existsSync(join(repo, QIITA_PATH)), false)
      })
    }

    it(`コードの中に書いた @[${service}] は、Qiita 用の記事にそのまま入る`, () => {
      const body = `\`${embed}\`\n\n\`\`\`md\n${embed}\n\`\`\``
      const repo = createArticleRepo(body)

      generate(repo)

      assert.ok(read(repo, QIITA_PATH).includes(body))
    })
  }

  for (const { service, url } of [
    { service: 'codepen', url: 'https://codepen.io/user/pen/abc123' },
    { service: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
  ]) {
    it(`@[${service}] は、URL だけの段落になる`, () => {
      const repo = createArticleRepo(`@[${service}](${url})`)

      generate(repo)

      assert.equal(matter(read(repo, QIITA_PATH)).content.trim(), url)
    })
  }
})

describe('使わなくなった slug のファイル', () => {
  it('原稿を消しても public/ のファイルは変わらず、投稿前の検査が失敗する', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [] })
    writePublishedQiita(repo, { tags: ['ai'] })
    commitAll(repo)
    const before = read(repo, QIITA_PATH)
    rmSync(join(repo, SOURCE_PATH))

    generate(repo)

    assert.equal(read(repo, QIITA_PATH), before)
    const { exitCode, stderr } = runInRepo(repo, ALLOWLIST_CHECK)
    assert.notEqual(exitCode, EXIT_SUCCESS)
    assert.ok(stderr.includes(QIITA_PATH))
  })

  it('git mv をせずに qiitaSlug を変えると元のファイルは変わらず、投稿前の検査が失敗する', () => {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [], qiitaSlug: 'new-slug' })
    writePublishedQiita(repo, { tags: ['ai'] })
    commitAll(repo)
    const before = read(repo, QIITA_PATH)

    generate(repo)

    assert.equal(read(repo, QIITA_PATH), before)
    const { exitCode, stderr } = runInRepo(repo, ALLOWLIST_CHECK)
    assert.notEqual(exitCode, EXIT_SUCCESS)
    assert.ok(stderr.includes(QIITA_PATH))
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

describe('文の中に書く脚注', () => {
  it('[^1] と混ぜて書いても、どちらも Qiita の脚注の形になる', () => {
    assert.equal(
      convertBody('あ^[一]い[^1]う^[三]\n\n[^1]: 二'),
      [
        'あ[^1-inline]い[^1]う[^2-inline]',
        '[^1]: 二',
        '[^1-inline]: 一',
        '[^2-inline]: 三',
      ].join('\n\n'),
    )
  })

  for (const { label, content, expected = content } of [
    { label: 'リンク', content: '[名前](https://example.com/)' },
    { label: '太字', content: '**太字**' },
    { label: '角括弧の閉じを含むコード', content: '`a]b` c' },
    { label: '空白', content: 'a b' },
    { label: 'URL', content: 'https://example.com/' },
    { label: '改行', content: '一\n二' },
    { label: '数式', content: '$x$ です', expected: '$`x`$ です' },
    { label: '角括弧の組', content: '[角] 文', expected: '\\[角] 文' },
  ]) {
    it(`内容に書いた${label}が、欠けずに残る`, () => {
      assert.equal(
        convertBody(`あ^[${content}]い`),
        `あ[^1-inline]い\n\n[^1-inline]: ${expected}`,
      )
    })
  }

  for (const { label, content, expected = '注' } of [
    { label: '改行', content: '\n注' },
    { label: 'CRLF の改行', content: '\r\n注' },
    { label: '空白', content: ' 注' },
    { label: '空白 2 つと改行', content: '  \n注' },
    { label: '\\ と改行', content: '\\\n注' },
    { label: '改行と太字', content: '\n**注**', expected: '**注**' },
    { label: '空白と太字', content: ' **注**', expected: '**注**' },
    {
      label: '改行とリンク',
      content: '\n[注](https://example.com/)',
      expected: '[注](https://example.com/)',
    },
    { label: '改行とコード', content: '\n`注`', expected: '`注`' },
    { label: '空白と箇条書きの記号', content: ' - 注', expected: '\\- 注' },
    {
      label: '改行と脚注',
      content: '\n^[注]',
      expected: '[^2-inline]\n\n[^2-inline]: 注',
    },
  ]) {
    it(`${label}で始まる内容が、脚注の名前と同じ行から始まる`, () => {
      assert.equal(
        convertBody(`あ^[${content}]い`),
        `あ[^1-inline]い\n\n[^1-inline]: ${expected}`,
      )
    })
  }

  for (const { label, content, expected = '注' } of [
    { label: '改行', content: '注\n' },
    { label: '空白', content: '注 ' },
    { label: '空白 2 つと改行', content: '注  \n' },
    { label: '\\ と改行', content: '注\\\n' },
    { label: '太字と強制改行', content: '**注**\\\n', expected: '**注**' },
  ]) {
    it(`${label}で終わる内容の後ろに、余分な文字が付かない`, () => {
      assert.equal(
        convertBody(`あ^[${content}]い`),
        `あ[^1-inline]い\n\n[^1-inline]: ${expected}`,
      )
    })
  }

  for (const content of ['~~打ち消し~~', '~~打ち消し~~ 文', '~5 度']) {
    it(`「${content}」で始まる内容の先頭に \\ が付かない`, () => {
      assert.equal(
        convertBody(`あ^[${content}]`),
        `あ[^1-inline]\n\n[^1-inline]: ${content}`,
      )
    })
  }

  it('\\ を付けた ~ で始まる内容が、打ち消し線にならない', () => {
    assert.equal(
      convertBody('あ^[\\~~文~~]'),
      'あ[^1-inline]\n\n[^1-inline]: \\~~文~~',
    )
  })

  it('「~~~」で始まる内容が、コードブロックにならない', () => {
    assert.equal(
      convertBody('あ^[~~~ 注]'),
      'あ[^1-inline]\n\n[^1-inline]: \\~~~ 注',
    )
  })

  for (const content of ['- 5 度', '1. 一', '# 番号', '> 引用']) {
    it(`「${content}」のように始まる内容が、箇条書きや見出しにならない`, () => {
      const escaped = content.replace(/[-.#>]/, '\\$&')

      assert.equal(
        convertBody(`あ^[${content}]`),
        `あ[^1-inline]\n\n[^1-inline]: ${escaped}`,
      )
    })
  }

  it('原稿にある脚注と名前が重なるときは、別の名前になる', () => {
    assert.equal(
      convertBody('あ[^1-INLINE]い^[文の中]\n\n[^1-INLINE]: 組'),
      'あ[^1-INLINE]い[^2-inline]\n\n[^1-INLINE]: 組\n\n[^2-inline]: 文の中',
    )
  })

  it('脚注の中に書いた脚注の内容が、1 回だけ出る', () => {
    assert.equal(
      convertBody('あ^[い^[う]え]'),
      'あ[^1-inline]\n\n[^1-inline]: い[^2-inline]え\n\n[^2-inline]: う',
    )
  })

  for (const { label, body } of [
    { label: '文の中のコード', body: '`^[x]`' },
    { label: 'コードブロック', body: '```md\n^[x]\n```' },
    {
      label: 'ファイル名の付いたコードブロック',
      body: '```js:a^[x].js\n^[x]\n^[]\n```',
    },
    { label: '差分のコードブロック', body: '```diff\n+ ^[x]\n- ^[]\n```' },
    { label: '[^1] の脚注の内容のコード', body: '本文[^1]\n\n[^1]: `^[x]`' },
  ]) {
    it(`${label}に書いた ^[ ] は変わらない`, () => {
      assert.equal(convertBody(body), body)
    })
  }

  for (const { label, following } of [
    { label: '丸括弧', following: '(https://example.com)' },
    { label: 'コロン', following: ': 本文' },
  ]) {
    it(`行の先頭の脚注の後ろに${label}が続いても、リンクや脚注の内容として読まれない`, () => {
      assert.equal(
        convertBody(`^[注]${following}`),
        `[^1-inline]\\${following}\n\n[^1-inline]: 注`,
      )
    })
  }

  for (const { label, body, expected } of [
    {
      label: '段落の 2 行目',
      body: '一行目\n^[注]二行目',
      expected: '一行目\n[^1-inline]二行目',
    },
    {
      label: '段落の 2 行目の、後ろにコロンが続く位置',
      body: '一行目\n^[注]: 二行目',
      expected: '一行目\n[^1-inline]\\: 二行目',
    },
    {
      label: '強制改行の次の行',
      body: '一行目\\\n^[注]二行目',
      expected: '一行目\\\n[^1-inline]二行目',
    },
    {
      label: ':::message の次の行',
      body: ':::message\n^[注]本文\n:::',
      expected: ':::note info\n[^1-inline]本文\n:::',
    },
    {
      label: '画像の次の行',
      body: '![図](https://example.com/a.png)\n^[注]',
      expected: '![図](https://example.com/a.png)\n[^1-inline]',
    },
    {
      label: '箇条書きの中の 2 行目',
      body: '- 一行目\n  ^[注]二行目',
      expected: '- 一行目\n  [^1-inline]二行目',
    },
    {
      label: '引用の中の 2 行目',
      body: '> 一行目\n> ^[注]二行目',
      expected: '> 一行目\n> [^1-inline]二行目',
    },
  ]) {
    it(`${label}に書いた脚注の前の改行が残る`, () => {
      assert.equal(convertBody(body), `${expected}\n\n[^1-inline]: 注`)
    })
  }

  for (const body of ['すごい!^[注]!', 'a ^[注] b', 'a)^[注].']) {
    it(`「${body}」の番号の前後の文字に \\ が付かない`, () => {
      assert.equal(
        convertBody(body),
        `${body.replace('^[注]', '[^1-inline]')}\n\n[^1-inline]: 注`,
      )
    })
  }

  for (const { label, body, expected } of [
    {
      label: 'URL だけを内容に書いた脚注',
      body: 'あ^[https://example.com/]',
      expected: 'あ[^1-inline]\n\n[^1-inline]: https://example.com/',
    },
    {
      label: 'URL だけを内容に書いた脚注だけの段落',
      body: '^[https://example.com/]',
      expected: '[^1-inline]\n\n[^1-inline]: https://example.com/',
    },
    {
      label: 'URL だけの段落の次の段落に書いた脚注',
      body: 'https://example.com/a_b\n\n^[note]',
      expected:
        'https://example.com/a_b\n\n[^1-inline]\n\n[^1-inline]: note',
    },
    {
      label: 'URL の後ろに空白を入れて書いた脚注',
      body: 'https://example.com/ ^[note]',
      expected: 'https://example.com/ [^1-inline]\n\n[^1-inline]: note',
    },
  ]) {
    it(`${label}が、Qiita の脚注の形になる`, () => {
      assert.equal(convertBody(body), expected)
    })
  }

  for (const url of [
    'https://example.com/^[note]',
    'https://example.com/?re=^[a-z]&x_y=1',
  ]) {
    it(`URL だけの段落の ${url} は、脚注にならず原稿と同じ文字列で出る`, () => {
      assert.equal(convertBody(url), url)
    })
  }

  it(':::message の中では番号だけが残り、内容は記事の最後に出る', () => {
    assert.equal(
      convertBody(':::message\n本文^[注]\n:::\n\n後の段落'),
      ':::note info\n本文[^1-inline]\n:::\n\n後の段落\n\n[^1-inline]: 注',
    )
  })

  it(':::details の中に書くと、投稿前の検査が失敗する', () => {
    const repo = generateWithBody(':::details 題\n本文^[注]\n:::')

    const results = PRE_PUBLISH_CHECKS.map((check) => runInRepo(repo, check))

    assert.ok(results.some(({ exitCode }) => exitCode !== EXIT_SUCCESS))
  })

  for (const { label, body } of [
    { label: '前後にある数式', body: '$a$ と^[注] $b$' },
    { label: '前後にあるコードの中の $', body: '`$a` と^[注] `$b`' },
    { label: 'リンクの URL の中の $', body: '[a](https://a/$b) と^[注] $5' },
    { label: '別の行にある $', body: '$5 と^[注]\n$6' },
    { label: '\\ を付けた $', body: '\\$5 と^[注] $6' },
  ]) {
    it(`${label}は、数式の中の脚注とみなさない`, () => {
      assert.match(convertBody(body), /と\[\^1-inline\]/)
    })
  }

  for (const { label, footnote, reason } of [
    { label: '内容の無い脚注', footnote: '^[]', reason: '内容がありません' },
    { label: '空白だけの脚注', footnote: '^[ ]', reason: '内容がありません' },
    {
      label: '\\ と改行だけの脚注',
      footnote: '^[\\\n]',
      reason: '内容がありません',
    },
    { label: '$ の数式の中の脚注', footnote: '$x^[2]$', reason: '\\$ で囲んだ中' },
    {
      label: '数式の後ろにある数式の中の脚注',
      footnote: '$a$ $x^[2]$',
      reason: '\\$ で囲んだ中',
    },
    {
      label: '太字をまたぐ数式の中の脚注',
      footnote: '$x**a^[2]**$',
      reason: '\\$ で囲んだ中',
    },
    {
      label: '$$ の数式の中の脚注',
      footnote: '$$ x^[2] $$',
      reason: '\\$ で囲んだ中',
    },
    {
      label: '脚注の内容にある数式の中の脚注',
      footnote: '^[$x^[2]$]',
      reason: '\\$ で囲んだ中',
    },
  ]) {
    it(`${label}は、行番号と理由のわかるエラーになる`, () => {
      assert.throws(
        () => generateWithBody(`一段落目\n\n${footnote}`),
        new RegExp(`${FOOTNOTE_LINE_NUMBER} 行目: .*${reason}`),
      )
    })
  }

  for (const { label, body } of [
    { label: '文', body: '$5^[税抜] と $10' },
    {
      label: '表の別々のセル',
      body: '| a | b | c |\n| --- | --- | --- |\n| $5 | 月額^[税抜] | $10 |',
    },
  ]) {
    it(`${label}で金額の $ に挟まれた脚注のエラーから、金額の書き方がわかる`, () => {
      assert.throws(
        () => generateWithBody(body),
        /金額は \$ を使わずに「5 ドル」のように書きます。/,
      )
    })
  }

  it('Zenn 用の記事の本文は、原稿と 1 バイトも変わらない', () => {
    const repo = generateWithBody('あ^[一]い[^1]\n\n[^1]: 二')

    assert.equal(
      matter(read(repo, ZENN_PATH)).content,
      matter(read(repo, SOURCE_PATH)).content,
    )
  })
})

describe('[^名前] の組で書く脚注', () => {
  for (const { label, content, expected = content } of [
    { label: '半角の空白', content: '内容 です' },
    { label: '空白を含むリンク', content: '[名 前](https://example.com/a_b) です' },
    { label: '空白の無いリンク', content: '[名前](https://example.com/a_b)' },
    { label: '太字', content: '内容 **太 字** です' },
    { label: '文の中のコード', content: '内容 `a_b c` です' },
    { label: '数式', content: '$x_1$ です', expected: '$`x_1`$ です' },
    { label: '2 行の文', content: '一行目 です\n二行目 です' },
    { label: '2 つの段落', content: '一段落目 です\n\n    二段落目 です' },
    {
      label: '箇条書きとコードブロック',
      content:
        '内容 です\n\n    - 一 つ\n    - 二 つ\n\n    ```js\n    const a = 1\n\n    a_b()\n    ```',
    },
    {
      label: '記号を含む URL',
      content: 'https://example.com/a_b?x=1&y=2',
    },
    {
      label: '文と URL',
      content: '公式ドキュメント https://example.com/a_b?x=1&y=2 です',
    },
    {
      label: '文に空白なしで続く URL',
      content: '公式ドキュメント：https://example.com/a_b',
    },
    {
      label: '2 つの URL',
      content: 'https://example.com/a_b と https://example.com/c_d',
    },
    { label: 'URL の次の行の文', content: 'https://example.com/a_b\n後ろの文' },
    { label: '文の次の行の URL', content: '前の文\nhttps://example.com/a_b' },
    {
      label: '太字の中の文と URL',
      content: '**参照：https://example.com/a_b**',
    },
    {
      label: '\\ を付けた記号のある URL',
      content: '参照 https://example.com/\\*a\\* です',
    },
    {
      label: 'URL の直後の数式',
      content: '参照 https://example.com/a_b$x_1$',
      expected: '参照 https://example.com/a_b$`x_1`$',
    },
    {
      label: 'URL を含む数式',
      content: '$\\href{https://example.com/a_b}{x}$ です',
      expected: '$`\\href{https://example.com/a_b}{x}`$ です',
    },
    {
      label: '強調の中の、_ を含む URL',
      content: '*参照 https://example.com/a_/b* です',
      expected: '_参照 https://example.com/a\\_/b_ です',
    },
    { label: '打ち消し線', content: '~~打消~~' },
    { label: '空白を含む打ち消し線', content: '~~打 消~~ です' },
  ]) {
    it(`内容に書いた${label}が、脚注のまま出る`, () => {
      const toBody = (text: string) => `本文です[^1]。\n\n[^1]: ${text}\n\n後の段落`

      assert.equal(convertBody(toBody(content)), toBody(expected))
    })
  }

  for (const { label, body } of [
    {
      label: '2 か所から参照した脚注',
      body: 'あ[^1]い[^1]\n\n[^1]: 内容 です',
    },
    {
      label: '名前に大文字を含む脚注',
      body: 'あ[^Note]\n\n[^Note]: 内容 です',
    },
    {
      label: '引用の中に書いた、内容が URL だけの脚注',
      body: '> あ[^1]\n>\n> [^1]: https://example.com/a_b',
    },
    {
      label: '! の後ろに書いた脚注',
      body: 'すごい![^1]\n\n[^1]: 内容 です',
    },
  ]) {
    it(`${label}は、原稿と同じ形で出る`, () => {
      assert.equal(convertBody(body), body)
    })
  }

  for (const { label, content } of [
    { label: '空白の無い文', content: '内容' },
    { label: '全角の空白', content: '内容　です' },
    { label: '引用符で囲んだ文字', content: '内容 "題 名"' },
    { label: '\\ を付けた ~', content: '\\~~文~~' },
  ]) {
    it(`内容に書いた${label}が、変わらずに出る`, () => {
      const body = `あ[^1]\n\n[^1]: ${content}`

      assert.equal(convertBody(body), body)
    })
  }

  it('内容の無い脚注があっても、生成が成功する', () => {
    const body = 'あ[^1]\n\n[^1]:'

    assert.equal(convertBody(body), body)
  })

  for (const { label, body } of [
    { label: '文の中のコード', body: '`[^1]` と `[^1]: 内容 です`' },
    { label: 'コードブロック', body: '```md\nあ[^1]\n\n[^1]: 内容 です\n```' },
  ]) {
    it(`同じ名前の脚注があっても、${label}に書いた [^1] は変わらない`, () => {
      const bodyWithFootnote = `あ[^1]\n\n${body}\n\n[^1]: 内容 です`

      assert.equal(convertBody(bodyWithFootnote), bodyWithFootnote)
    })
  }

  for (const { label, body, expected } of [
    { label: '[^1]', body: '本文[^1]です', expected: '本文\\[^1]です' },
    {
      label: '正規表現',
      body: '[^a-z] と [^0-9]+',
      expected: '\\[^a-z] と \\[^0-9]+',
    },
  ]) {
    it(`対応する内容が無い${label}は、脚注にならず文字のまま表示される形で出る`, () => {
      assert.equal(convertBody(body), expected)
    })
  }

  for (const { label, content } of [
    { label: '1 段落の脚注', content: '内容 です' },
    { label: '2 段落の脚注', content: '一段落目 です\n\n    二段落目 です' },
    { label: '箇条書きで終わる脚注', content: '内容 です\n\n    - 一 つ' },
    { label: '引用で終わる脚注', content: '内容 です\n\n    > 引 用' },
    {
      label: '内容が URL だけの脚注',
      content: 'https://example.com/a_b?x=1&y=2',
    },
    { label: '文の中のコードで終わる脚注', content: '内容 `a_b`' },
    {
      label: '中にメッセージのある脚注',
      content: '内容 です\n\n    :::note info\n    中\n    :::',
    },
  ]) {
    for (const { position, after } of [
      { position: '空行を挟んで', after: '\n\n後の段落' },
      { position: 'すぐ次の行に', after: '\n後の `a_b` です' },
    ]) {
      it(`:::message の最後に${label}を書き、${position}文を続けても、メッセージが閉じる`, () => {
        const toBody = (opener: string) =>
          `${opener}\n本文[^1]\n\n[^1]: ${content}\n:::${after}`

        assert.equal(convertBody(toBody(':::message')), toBody(':::note info'))
      })
    }
  }

  it(':::message を閉じる行の前にある、脚注の末尾の強制改行は消える', () => {
    assert.equal(
      convertBody(':::message\nあ[^1]\n\n[^1]: 内容 です  \n:::'),
      ':::note info\nあ[^1]\n\n[^1]: 内容 です\n:::',
    )
  })

  it('字下げした ::: でも、2 段落の脚注の後ろのメッセージが閉じる', () => {
    assert.equal(
      convertBody(':::message\nあ[^1]\n\n[^1]: 一 つ\n\n    二 つ\n   :::'),
      ':::note info\nあ[^1]\n\n[^1]: 一 つ\n\n    二 つ\n:::',
    )
  })

  it('引用の中の :::message の最後に脚注を書いても、メッセージが閉じる', () => {
    const toBody = (opener: string) =>
      `> ${opener}\n> あ[^1]\n>\n> [^1]: 一 つ\n>\n>     二 つ\n> :::`

    assert.equal(convertBody(toBody(':::message')), toBody(':::note info'))
  })

  for (const { label, indent } of [
    { label: '半角の空白 4 つ', indent: '    ' },
    { label: 'タブ', indent: '\t' },
  ]) {
    it(`脚注の中に${label}の字下げで書いた :::message が、脚注の中で閉じる`, () => {
      const toBody = (opener: string, contentIndent: string) =>
        `あ[^1]\n\n[^1]: 内容 です\n\n${contentIndent}${opener}\n${contentIndent}中\n${contentIndent}:::\n\n後の段落`

      assert.equal(
        convertBody(toBody(':::message', indent)),
        toBody(':::note info', '    '),
      )
    })
  }

  it('脚注があっても、本文の文に続く URL の出力は変わらない', () => {
    assert.equal(
      convertBody('参照 https://example.com/a_b[^1]\n\n[^1]: 内容 です'),
      '参照 https://example.com/a_b[^1]\n\n[^1]: 内容 です',
    )
  })

  it('^[ ] と混ぜて書いても、どちらも脚注になる', () => {
    assert.equal(
      convertBody('あ[^1]い^[文 中]\n\n[^1]: 内容 です'),
      'あ[^1]い[^1-inline]\n\n[^1]: 内容 です\n\n[^1-inline]: 文 中',
    )
  })

  it('内容に書いた ^[ ] が、別の脚注になる', () => {
    assert.equal(
      convertBody('あ[^1]\n\n[^1]: 内容^[補足]'),
      'あ[^1]\n\n[^1]: 内容[^1-inline]\n\n[^1-inline]: 補足',
    )
  })

  it('閉じる ::: のすぐ次の行に書いた @[card] が、URL だけの段落になる', () => {
    const body = convertBody(
      ':::message\nあ[^1]\n\n[^1]: 内容 です\n:::\n@[card](https://example.com/a_b)',
    )

    // 続けて並ぶ空行の数は、表示に影響しない。
    assert.equal(
      body.replaceAll(/\n{2,}/g, '\n\n'),
      ':::note info\nあ[^1]\n\n[^1]: 内容 です\n:::\n\nhttps://example.com/a_b',
    )
  })

  function convertBodyWithImage(toBody: (url: string) => string): {
    body: string
    imageUrl: string
  } {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai'], images: [], body: toBody(FIRST_IMAGE) })
    const head = commitAll(repo)
    generate(repo)
    return {
      body: matter(read(repo, QIITA_PATH)).content.trim(),
      imageUrl: rawUrl(head, FIRST_IMAGE),
    }
  }

  for (const { label, toContent } of [
    {
      label: '文と一緒に書いた画像',
      toContent: (url: string) => `図 ![a b](${url}) です`,
    },
    { label: '画像だけの内容', toContent: (url: string) => `![a](${url})` },
  ]) {
    it(`${label}の URL が、Qiita 用の URL に変わる`, () => {
      const toBody = (url: string) => `あ[^1]\n\n[^1]: ${toContent(url)}`

      const { body, imageUrl } = convertBodyWithImage(toBody)

      assert.equal(body, toBody(imageUrl))
    })
  }

  it('内容に書いた、幅を指定した画像が、Qiita でも幅の付いた画像になる', () => {
    const { body, imageUrl } = convertBodyWithImage(
      (url) => `あ[^1]\n\n[^1]: 図 ![a b](${url} =250x) です`,
    )

    assert.equal(
      body,
      `あ[^1]\n\n[^1]: 図 <span><img src="${imageUrl}" alt="a b" width="250"></span> です`,
    )
  })

  it(':::message の最後に、幅を指定した画像で終わる 2 段落の脚注を書いても、メッセージが閉じる', () => {
    const { body, imageUrl } = convertBodyWithImage(
      (url) =>
        `:::message\nあ[^1]\n\n[^1]: 一 つ\n\n    図 ![a](${url} =250x)\n:::`,
    )

    assert.equal(
      body,
      `:::note info\nあ[^1]\n\n[^1]: 一 つ\n\n    図 <span><img src="${imageUrl}" alt="a" width="250"></span>\n:::`,
    )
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

  it('幅の指定を消しても、変えていない画像の URL は変わらない', () => {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai'], images: [FIRST_IMAGE] })
    const published = commitAll(repo)
    writePublishedQiita(repo, { tags: ['ai'] })
    write(
      repo,
      QIITA_PATH,
      `${read(repo, QIITA_PATH)}\n<span><img src="${rawUrl(published, FIRST_IMAGE)}" alt="画像" width="250"></span>\n`,
    )
    commitAll(repo)

    generate(repo)

    assert.ok(read(repo, QIITA_PATH).includes(rawUrl(published, FIRST_IMAGE)))
  })
})

describe('Qiita 用の本文の URL', () => {
  function generateQiitaBody(body: string): string {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [], body })
    commitAll(repo)
    generate(repo)
    return matter(read(repo, QIITA_PATH)).content.trim()
  }

  const URLS_WITH_SYMBOLS = [
    'https://example.com/a_b_c?x=1&y=2',
    'https://example.com/_a_/*b*/**c**',
    'https://example.com/$a$/~~b~~?c[]=1',
    'https://github.com/octocat/Spoon-Knife/blob/main/my_file.md#L1-L3',
    'https://www.youtube.com/watch?v=a_b-c_d-e_f&t=30s',
  ]

  for (const url of URLS_WITH_SYMBOLS) {
    it(`URL だけの段落の ${url} は、原稿と同じ文字列で出る`, () => {
      const body = `あ\n\n${url}\n\nい`

      assert.equal(generateQiitaBody(body), body)
    })
  }

  it('URL の前後に空白があっても、URL だけが原稿と同じ文字列で出る', () => {
    const url = 'https://example.com/a_b_c?x=1&y=2'

    assert.equal(generateQiitaBody(`あ\n\n  ${url}  \n\nい`), `あ\n\n${url}\n\nい`)
  })

  it(':::details の中の URL だけの段落は、原稿と同じ文字列で出る', () => {
    const url = 'https://example.com/a_b_c?x=1&y=2'

    assert.equal(
      generateQiitaBody(`:::details タイトル\n${url}\n:::`),
      `<details><summary>タイトル</summary>\n\n${url}\n\n</details>`,
    )
  })

  it('@[card] に書いた URL は、原稿と同じ文字列で出る', () => {
    const url = 'https://example.com/a_b_c?x=1&y=2'

    assert.equal(generateQiitaBody(`@[card](${url})`), url)
  })

  for (const { place, body, expected } of [
    {
      place: ':::message の中が @[card] だけのとき',
      body: ':::message\n@[card](https://example.com)\n:::',
      expected: ':::note info\n\nhttps://example.com\n\n:::',
    },
    {
      place: '前の文のすぐ次の行に @[card] を書いたとき',
      body: '前の文\n@[card](https://example.com)',
      expected: '前の文\n\nhttps://example.com',
    },
    {
      place: '後の文のすぐ前の行に @[card] を書いたとき',
      body: '@[card](https://example.com)\n後の文',
      expected: 'https://example.com\n\n後の文',
    },
    {
      place: '改行を含む 2 つの文で @[card] を挟んだとき',
      body: '一\n二\n@[card](https://example.com)\n三\n四',
      expected: '一\n二\n\nhttps://example.com\n\n三\n四',
    },
  ]) {
    it(`${place}、URL の前後が空行だけで区切られる`, () => {
      assert.equal(generateQiitaBody(body), expected)
    })
  }

  for (const { image, toBody } of [
    { image: '画像', toBody: (url: string) => `![](${url})` },
    {
      image: 'リンクで囲んだ画像',
      toBody: (url: string) => `[![](${url})](https://example.org)`,
    },
    {
      image: '太字で囲んだ画像',
      toBody: (url: string) => `**![](${url})**`,
    },
    {
      image: '太字とリンクで囲んだ画像',
      toBody: (url: string) => `**[![](${url})](https://example.org)**`,
    },
  ]) {
    it(`URL の直後に続く${image}の URL は、生成で書き換わる`, () => {
      const repo = createRepo()
      write(repo, FIRST_IMAGE, 'first')
      writeSource(repo, {
        topics: ['ai'],
        images: [],
        body: `https://example.com/${toBody(FIRST_IMAGE)}`,
      })
      const head = commitAll(repo)

      generate(repo)

      assert.equal(
        matter(read(repo, QIITA_PATH)).content.trim(),
        `https://example.com/${toBody(rawUrl(head, FIRST_IMAGE))}`,
      )
    })
  }

  for (const { place, body, expected } of [
    {
      place: '直後に文と数式が続く段落',
      body: 'https://example.com/を開くと$x$になる',
      expected: 'https://example.com/を開くと$`x`$になる',
    },
    {
      place: '日本語をそのまま含む段落',
      body: 'https://example.com/日本_a',
      expected: 'https://example.com/日本_a',
    },
    {
      place: '文の途中',
      body: '詳しくは https://example.com/a_b?x=1&y=2 を読む',
      expected: '詳しくは https://example.com/a_b?x=1\\&y=2 を読む',
    },
    {
      place: '前の行に文がある行',
      body: 'あ\nhttps://example.com/a_b',
      expected: 'あ\nhttps://example.com/a_b',
    },
    {
      place: '空行なしで続く 2 行',
      body: 'https://example.com/a_b\nhttps://example.com/c_d',
      expected: 'https://example.com/a_b\nhttps://example.com/c_d',
    },
    {
      place: '箇条書き',
      body: '- https://example.com/a_b',
      expected: '- https://example.com/a_b',
    },
    {
      place: '引用',
      body: '> https://example.com/a_b',
      expected: '> https://example.com/a_b',
    },
    {
      place: '< > の中',
      body: '<https://example.com/a_b>',
      expected: '<https://example.com/a_b>',
    },
  ]) {
    it(`${place}の URL の出力は変わらない`, () => {
      assert.equal(generateQiitaBody(body), expected)
    })
  }
})

describe('Qiita 用の記事の、幅を指定した画像', () => {
  const FORBIDDEN_PATTERNS_CHECK = [
    'bash',
    'scripts/grep-forbidden-patterns.sh',
    'public',
  ] as const

  function createImageRepo(body: string): { repo: string; head: string } {
    const repo = createRepo()
    write(repo, FIRST_IMAGE, 'first')
    writeSource(repo, { topics: ['ai'], images: [], body })
    return { repo, head: commitAll(repo) }
  }

  function sizedImage(sha: string, { alt = '', image = FIRST_IMAGE } = {}): string {
    return `<span><img src="${rawUrl(sha, image)}" alt="${alt}" width="250"></span>`
  }

  function qiitaBody(repo: string): string {
    return matter(read(repo, QIITA_PATH)).content.trim()
  }

  for (const { label, body, expected } of [
    {
      label: '幅だけを指定した画像は、代替テキストと幅の付いた img 要素になる',
      body: `![写真](${FIRST_IMAGE} =250x)`,
      expected: (sha: string) => sizedImage(sha, { alt: '写真' }),
    },
    {
      label: 'キャプションは、画像の次の行の斜体になる',
      body: `![](${FIRST_IMAGE} =250x)\n*説明*`,
      expected: (sha: string) => `${sizedImage(sha)}\n_説明_`,
    },
    {
      label: 'リンクを付けた画像は、リンクの中の img 要素になる',
      body: `[![](${FIRST_IMAGE} =250x)](https://example.com/)`,
      expected: (sha: string) => `[${sizedImage(sha)}](https://example.com/)`,
    },
    {
      label: 'メッセージの中の画像は、メッセージの開始行と別の行に出る',
      body: `:::message\n![](${FIRST_IMAGE} =250x)\n:::`,
      expected: (sha: string) => `:::note info\n${sizedImage(sha)}\n:::`,
    },
    {
      label: '代替テキストの記号は、文字参照になる',
      body: `![a "b" < c & d](${FIRST_IMAGE} =250x)`,
      expected: (sha: string) =>
        sizedImage(sha, { alt: 'a &quot;b&quot; &lt; c &amp; d' }),
    },
    {
      label: '幅を指定していない画像とキャプションは、Markdown のまま出る',
      body: `![写真](${FIRST_IMAGE})\n*説明*`,
      expected: (sha: string) => `![写真](${rawUrl(sha, FIRST_IMAGE)})\n_説明_`,
    },
    {
      label: 'コードの中の幅の指定は、書いたとおりに残る',
      body: `\`![](${FIRST_IMAGE} =0x)\``,
      expected: () => `\`![](${FIRST_IMAGE} =0x)\``,
    },
  ]) {
    it(label, () => {
      const { repo, head } = createImageRepo(body)

      generate(repo)

      assert.equal(qiitaBody(repo), expected(head))
      assert.equal(runInRepo(repo, FORBIDDEN_PATTERNS_CHECK).exitCode, EXIT_SUCCESS)
    })
  }

  const IMAGE_SOURCE = `![](${FIRST_IMAGE} =250x)`

  for (const { label, body, expected } of [
    {
      label: '打ち消し線の後ろに画像がある内容は、打ち消し線のまま出る',
      body: `あ^[~~打ち消し~~ ${IMAGE_SOURCE}]`,
      expected: (image: string) => `~~打ち消し~~ ${image}`,
    },
    {
      label: '本文が ~ で始まっても、画像の前の文は変わらない',
      body: `~~本文~~ あ^[文 ${IMAGE_SOURCE}]`,
      expected: (image: string) => `文 ${image}`,
    },
    {
      label: '\\ を付けた ~ の後ろに画像がある内容は、打ち消し線にならない',
      body: `あ^[\\~~文~~ ${IMAGE_SOURCE}]`,
      expected: (image: string) => `\\~~文~~ ${image}`,
    },
    {
      label: '改行と打ち消し線の後ろに画像がある内容は、打ち消し線のまま出る',
      body: `あ^[\n~~打ち消し~~ ${IMAGE_SOURCE}]`,
      expected: (image: string) => `~~打ち消し~~ ${image}`,
    },
    {
      label: '画像で始まる内容は、画像の後ろの文が変わらない',
      body: `~~本文~~ あ^[${IMAGE_SOURCE} 文]`,
      expected: (image: string) => `${image} 文`,
    },
    {
      label: '画像が 2 枚ある内容は、画像の前と間と後ろの文が変わらない',
      body: `~~本文~~ あ^[一 ${IMAGE_SOURCE} 二 ${IMAGE_SOURCE} 三]`,
      expected: (image: string) => `一 ${image} 二 ${image} 三`,
    },
  ]) {
    it(`脚注の中で、${label}`, () => {
      const { repo, head } = createImageRepo(body)

      generate(repo)

      assert.equal(
        qiitaBody(repo).split('\n\n').at(-1),
        `[^1-inline]: ${expected(sizedImage(head))}`,
      )
    })
  }

  it('URL の直後に続く画像も、img 要素になる', () => {
    const { repo, head } = createImageRepo(`https://example.com/${IMAGE_SOURCE}`)

    generate(repo)

    assert.equal(qiitaBody(repo), `https://example.com/${sizedImage(head)}`)
  })

  for (const size of ['=0x', '=abcx', '=250x100']) {
    it(`正しくない幅の ${size} は、書いた文字を含むエラーになり、public/ に出ない`, () => {
      const image = `![](${FIRST_IMAGE} ${size})`
      const { repo } = createImageRepo(image)

      assert.throws(
        () => generate(repo),
        (error: Error) => error.message.includes(image),
      )
      assert.equal(existsSync(join(repo, QIITA_PATH)), false)
    })
  }

  it('幅を指定した画像のパスの前に空白があれば、エラーになる', () => {
    const { repo } = createImageRepo(`![]( ${FIRST_IMAGE} =250x)`)

    assert.throws(() => generate(repo), { message: /invalid image width/ })
  })

  it('幅を指定した画像のパスに _ で挟んだ名前があれば、エラーになる', () => {
    const { repo } = createImageRepo('![](/images/_sample_/a.png =250x)')

    assert.throws(() => generate(repo), { message: /invalid image width/ })
  })

  it('アコーディオンの中の画像は、投稿前の検査が失敗する', () => {
    const { repo } = createImageRepo(
      `:::details 題名\n![](${FIRST_IMAGE} =250x)\n:::`,
    )

    generate(repo)

    assert.notEqual(
      runInRepo(repo, FORBIDDEN_PATTERNS_CHECK).exitCode,
      EXIT_SUCCESS,
    )
  })

  it('原稿も画像も変えていなければ、次のコミットで生成しても 1 バイトも変わらない', () => {
    const { repo } = createImageRepo(`![](${FIRST_IMAGE} =250x)\n*説明*`)
    generate(repo)
    commitAll(repo)
    const before = readGeneratedFiles(repo)

    generate(repo)

    assert.deepEqual(readGeneratedFiles(repo), before)
  })

  it('変えた画像の URL だけが最新のコミットを指す', () => {
    const { repo } = createImageRepo(
      `![](${FIRST_IMAGE} =250x)\n\n![](${SECOND_IMAGE} =250x)`,
    )
    write(repo, SECOND_IMAGE, 'second')
    const published = commitAll(repo)
    generate(repo)
    write(repo, FIRST_IMAGE, 'first (updated)')
    const head = commitAll(repo)

    generate(repo)

    assert.equal(
      qiitaBody(repo),
      `${sizedImage(head)}\n\n${sizedImage(published, { image: SECOND_IMAGE })}`,
    )
  })
})

const quote = (content: string): string =>
  content
    .split('\n')
    .map((line) => (line === '' ? '>' : `> ${line}`))
    .join('\n')

/** 空行と 1 行の文の後に置いた囲みの、`[!NOTE]` の行番号。 */
const ALERT_LINE_NUMBER = 4

describe('投稿前の検査の、script タグの扱い', () => {
  const FORBIDDEN_PATTERNS_CHECK = [
    'bash',
    'scripts/grep-forbidden-patterns.sh',
    'public',
  ] as const
  const EXIT_LEAKED = 1
  const SCRIPT_TAG = '<script src="a.js"></script>'

  function checkQiitaBody(body: string): number | null {
    const repo = createTempDir()
    write(repo, QIITA_PATH, `---\ntitle: ${DEFAULT_TITLE}\n---\n\n${body}\n`)
    return runInRepo(repo, FORBIDDEN_PATTERNS_CHECK).exitCode
  }

  for (const { place, body } of [
    { place: 'コードブロックの中', body: `\`\`\`html:a.html\n${SCRIPT_TAG}\n\`\`\`` },
    {
      place: '4 つの ` で囲み、``` の行を含むコードブロックの中',
      body: `\`\`\`\`html\n\`\`\`\n${SCRIPT_TAG}\n\`\`\`\``,
    },
    {
      place: ':::note の中のコードブロックの中',
      body: `:::note info\n\`\`\`html\n${SCRIPT_TAG}\n\`\`\`\n:::`,
    },
    {
      place: ':::note の外で、::: の行を含むコードブロックの中',
      body: `\`\`\`md\n:::\n${SCRIPT_TAG}\n\`\`\``,
    },
    {
      place: ':::note を使わない記事で、::: の行を含む 2 つ目のコードブロックの中',
      body: `\`\`\`md\n:::\n\`\`\`\n\n\`\`\`md\n:::\n${SCRIPT_TAG}\n\`\`\``,
    },
  ]) {
    it(`${place}にあれば成功する`, () => {
      assert.equal(checkQiitaBody(body), EXIT_SUCCESS)
    })
  }

  for (const { place, body } of [
    { place: '本文', body: SCRIPT_TAG },
    { place: 'コードブロックの前', body: `${SCRIPT_TAG}\n\n\`\`\`js\na\n\`\`\`` },
    { place: 'コードブロックの後', body: `\`\`\`js\na\n\`\`\`\n\n${SCRIPT_TAG}` },
    {
      place: '閉じる行を字下げしたコードブロックの後',
      body: `\`\`\`js\na\n   \`\`\`\n\n${SCRIPT_TAG}`,
    },
    {
      place: '``` の行を含む HTML の後',
      body: `<div>\n\`\`\`\n</div>\n\n${SCRIPT_TAG}`,
    },
    {
      place: '開始行を字下げしたコードブロックの後',
      body: `  \`\`\`js\na\n\`\`\`\n\n${SCRIPT_TAG}`,
    },
    {
      place: '~~~ で囲み、``` の行を含むコードブロックの後',
      body: `~~~\n\`\`\`\n~~~\n\n${SCRIPT_TAG}`,
    },
    {
      place: '箇条書きの中のコードブロック',
      body: `- a\n\n  \`\`\`html\n  ${SCRIPT_TAG}\n  \`\`\``,
    },
    { place: '文の中のコード', body: `\`${SCRIPT_TAG}\`` },
    { place: '1 行に書いた ``` の後', body: `\`\`\`a\`\`\`\n${SCRIPT_TAG}` },
    { place: 'コードブロックのファイル名', body: '```html:<script>\na\n```' },
    {
      place: ':::note の中で、::: の行を含むコードブロックの中',
      body: `:::note info\n\`\`\`md\n:::\n${SCRIPT_TAG}\n\`\`\`\n:::`,
    },
    {
      place: ':::note の中で、::: の行を含むコードブロックより後のコードブロックの中',
      body: `:::note info\n\`\`\`md\n:::\n\`\`\`\n\n\`\`\`\n${SCRIPT_TAG}\n\`\`\`\n:::`,
    },
    {
      place: ':::note の箇条書きの中で、::: の行を含むコードブロックより後のコードブロックの中',
      body: `:::note info\n- a\n  \`\`\`md\n  :::\n  \`\`\`\n\n\`\`\`\n${SCRIPT_TAG}\n\`\`\`\n:::`,
    },
    {
      place: ':::note の中で、::: の行を含む HTML より後のコードブロックの中',
      body: `:::note info\n<div>\n:::\n\`\`\`\n\n\`\`\`\n${SCRIPT_TAG}\n\`\`\``,
    },
  ]) {
    it(`${place}にあれば失敗する`, () => {
      assert.equal(checkQiitaBody(body), EXIT_LEAKED)
    })
  }

  it('前のファイルのコードブロックが閉じていなくても、次のファイルの本文にあれば失敗する', () => {
    const repo = createTempDir()
    write(repo, 'public/a.md', '```js\na\n')
    write(repo, 'public/b.md', `${SCRIPT_TAG}\n`)

    assert.equal(runInRepo(repo, FORBIDDEN_PATTERNS_CHECK).exitCode, EXIT_LEAKED)
  })

  it('コードブロックの中でも、Zenn の埋め込みの記法があれば失敗する', () => {
    assert.equal(
      checkQiitaBody('```md\n@[card](https://example.com/)\n```'),
      EXIT_LEAKED,
    )
  })
})

describe('Zenn 用の記事の「> [!NOTE]」の囲み', () => {
  function convertForZenn(body: string): string {
    const repo = createRepo()
    writeSource(repo, { topics: ['ai'], images: [], qiita: false, body })
    commitAll(repo)
    generate(repo)
    return matter(read(repo, ZENN_PATH)).content.replace(/^\n|\n$/g, '')
  }

  for (const { kind, opener } of [
    { kind: 'NOTE', opener: ':::message' },
    { kind: 'TIP', opener: ':::message' },
    { kind: 'IMPORTANT', opener: ':::message' },
    { kind: 'WARNING', opener: ':::message alert' },
    { kind: 'CAUTION', opener: ':::message alert' },
    { kind: 'note', opener: ':::message' },
    { kind: 'Warning', opener: ':::message alert' },
  ]) {
    it(`[!${kind}] は ${opener} になる`, () => {
      assert.equal(
        convertForZenn(`> [!${kind}]\n> 内容`),
        `${opener}\n内容\n:::`,
      )
    })
  }

  for (const { label, body } of [
    { label: '種類の後ろに空白 2 つがある', body: '> [!NOTE]  \n> 内容' },
    { label: '種類の前後に「>」だけの行がある', body: '>\n> [!NOTE]\n>\n> 内容\n>' },
    { label: '「>」の後ろに空白が無い', body: '>[!NOTE]\n>内容' },
    { label: '内容の行に「>」が無い', body: '> [!NOTE]\n内容' },
  ]) {
    it(`${label}囲みも、:::message になる`, () => {
      assert.equal(convertForZenn(body), ':::message\n内容\n:::')
    })
  }

  for (const { label, content } of [
    { label: '複数の段落', content: '一つ目\n\n二つ目' },
    {
      label: 'リンク、太字、文の中のコード',
      content: '[リンク](https://example.com/a_b) と **太字** と `code`',
    },
    { label: '入れ子の箇条書き', content: '* 一つ目\n    * 入れ子\n* 二つ目' },
    {
      label: '字下げと「>」のあるコードブロック',
      content: '```js\nconst a = 1\n\n  > b\n\tc\n```',
    },
    { label: '表', content: '| a | b |\n| --- | --- |\n| 1 | 2 |' },
    { label: '入れ子の引用', content: '> 引用\n>\n> 続き' },
    { label: '1 から始まる番号付きの箇条書き', content: '1. 一つ目\n2. 二つ目' },
    {
      label: '空行の下の、2 から始まる箇条書き',
      content: '文\n\n2. 二つ目\n3. 三つ目',
    },
    { label: '脚注', content: '文^[脚注]と文[^1]\n\n[^1]: 脚注 です' },
    {
      label: '幅を指定した画像とキャプション',
      content: `![](${FIRST_IMAGE} =250x)\n*説明*`,
    },
  ]) {
    it(`${label}は、書いたとおりに入る`, () => {
      assert.equal(
        convertForZenn(`> [!NOTE]\n${quote(content)}`),
        `:::message\n${content}\n:::`,
      )
    })
  }

  for (const { label, body, content } of [
    {
      label: '行の先頭',
      body: '> [!NOTE]\n>\t- 項目',
      content: '  - 項目',
    },
    {
      label: '空白で字下げした行',
      body: '> [!NOTE]\n  >\t- 項目',
      content: '- 項目',
    },
  ]) {
    it(`「>」の後ろのタブは、残りの幅の空白になる: ${label}`, () => {
      assert.equal(convertForZenn(body), `:::message\n${content}\n:::`)
    })
  }

  for (const { label, content, fence } of [
    { label: ':::details', content: ':::details 題名\n中の文\n:::', fence: '::::' },
    { label: ':::message alert', content: ':::message alert\n中の文\n:::', fence: '::::' },
    { label: '::::details', content: '::::details 題名\n中の文\n::::', fence: ':::::' },
    { label: 'コードブロックの中の :::', content: '```\n:::\n```', fence: '::::' },
  ]) {
    it(`${label} を書いた囲みは、: を 1 つ増やして囲む`, () => {
      assert.equal(
        convertForZenn(`> [!NOTE]\n${quote(content)}\n>\n> 最後の文`),
        `${fence}message\n${content}\n\n最後の文\n${fence}`,
      )
    })
  }

  it('空行を挟んで続けた 2 つの囲みは、別々の :::message になる', () => {
    assert.equal(
      convertForZenn('> [!NOTE]\n> 一つ目\n\n> [!WARNING]\n> 二つ目'),
      ':::message\n一つ目\n:::\n\n:::message alert\n二つ目\n:::',
    )
  })

  it('空行を挟まずに続けた 2 つの囲みは、GitHub と同じく 1 つの囲みになる', () => {
    assert.equal(
      convertForZenn('> [!NOTE]\n> 一つ目\n> [!TIP]\n> 二つ目'),
      ':::message\n一つ目\n[!TIP]\n二つ目\n:::',
    )
  })

  it('囲みの外は、1 文字も変わらない', () => {
    const before =
      '* 項目\n+ 項目  \n\n\n| a |\n|---|\n\nTitle\n===\n\n文 _強調_ &amp; https://example.com/a_b\n'
    const after = '\n\n\n1) 項目\n***\n:::message\n文\n:::\n文[^1]\n\n[^1]: 脚注  '

    assert.equal(
      convertForZenn(`${before}> [!NOTE]\n> 内容${after}`),
      `${before}:::message\n内容\n:::${after}`,
    )
  })

  it('改行が CRLF の原稿では、囲みの改行も CRLF になる', () => {
    assert.equal(
      convertForZenn('前の文\r\n\r\n> [!NOTE]\r\n> 一行目\r\n> 二行目\r\n\r\n後の文'),
      '前の文\r\n\r\n:::message\r\n一行目\r\n二行目\r\n:::\r\n\r\n後の文',
    )
  })

  for (const { label, body } of [
    { label: '5 種類以外の名前', body: '> [!info]\n> 内容' },
    { label: '種類の前に空白がある書き方', body: '> [! NOTE]\n> 内容' },
    { label: '\\ を付けた書き方', body: '> \\[!NOTE]\n> 内容' },
    { label: '普通の引用', body: '> 内容' },
    { label: 'コードブロック', body: '```\n> [!NOTE]\n> 内容\n```' },
    { label: '文の中のコード', body: '文 `> [!NOTE]` の文' },
    { label: ':::message alert', body: ':::message alert\n内容\n:::' },
  ]) {
    it(`${label}は、原稿のまま出る`, () => {
      assert.equal(convertForZenn(body), body)
    })
  }

  for (const { label, alert, reason } of [
    { label: '内容の無い囲み', alert: '> [!NOTE]', reason: '内容がありません' },
    {
      label: '「>」だけの行が続く囲み',
      alert: '> [!NOTE]\n>\n>',
      reason: '内容がありません',
    },
    {
      label: '種類と同じ行に文がある囲み',
      alert: '> [!NOTE] 内容',
      reason: '同じ行に、文は書けません',
    },
    {
      label: '見出しになる囲み',
      alert: '> [!NOTE]\n> 内容\n> ---',
      reason: '見出しか表になっています',
    },
    {
      label: '種類のすぐ下に 2 から始まる箇条書きがある囲み',
      alert: '> [!NOTE]\n> 2. 項目',
      reason: '「>」だけの行を入れます',
    },
    {
      label: '種類のすぐ下に字下げのコードがある囲み',
      alert: '> [!NOTE]\n>     code',
      reason: '「>」だけの行を入れます',
    },
    {
      label: '種類のすぐ下にリンクの定義がある囲み',
      alert: '> [!NOTE]\n> [名前]: https://example.com/',
      reason: '「>」だけの行を入れます',
    },
    {
      label: '箇条書きの中の囲み',
      alert: '- > [!NOTE]\n  > 内容',
      reason: '中には書けません',
    },
    {
      label: '引用の中の囲み',
      alert: '> > [!NOTE]\n> > 内容',
      reason: '中には書けません',
    },
  ]) {
    it(`${label}は、行番号と理由を示すエラーになる`, () => {
      assert.throws(() => convertForZenn(`文\n\n${alert}`), {
        message: new RegExp(`本文の ${ALERT_LINE_NUMBER} 行目: .*${reason}`),
      })
    })
  }

  for (const { container, body } of [
    { container: ':::details', body: ':::details 題名\n\n> [!NOTE]\n> 内容\n\n:::' },
    { container: ':::message', body: ':::message\n\n> [!NOTE]\n> 内容\n:::' },
    {
      container: '::::details',
      body: '::::details 題名\n:::message\n文\n:::\n\n> [!NOTE]\n> 内容\n\n::::',
    },
    {
      container: '箇条書きにも ::: の記法がある :::details',
      body: ':::details 題名\n- :::message\n  文\n  :::\n\n> [!NOTE]\n> 内容\n\n:::',
    },
  ]) {
    it(`${container} の中の囲みは、エラーになる`, () => {
      assert.throws(() => convertForZenn(body), { message: /中には書けません/ })
    })
  }

  for (const { label, before } of [
    { label: '閉じた :::details', before: ':::details 題名\n文\n:::' },
    {
      label: '最後に脚注を書いた :::message',
      before: ':::message\n文[^1]\n\n[^1]: 脚注\n:::',
    },
    { label: 'HTML で終わる :::message', before: ':::message\n<p>文</p>\n:::' },
    {
      label: '箇条書きで終わる :::message',
      before: ':::message\n- 項目\n:::',
    },
    { label: 'HTML のコメントに書いた :::', before: '<!--\n:::message\n-->' },
    { label: 'コードブロックに書いた :::', before: '```\n:::message\n```' },
  ]) {
    it(`${label} の後ろの囲みは、:::message になる`, () => {
      assert.equal(
        convertForZenn(`${before}\n\n> [!NOTE]\n> 内容`),
        `${before}\n\n:::message\n内容\n:::`,
      )
    })
  }
})

const ALERT_CONTENT_LINE_NUMBER = 5

describe('Qiita 用の記事の「> [!NOTE]」の囲み', () => {
  for (const { kind, opener } of [
    { kind: 'NOTE', opener: ':::note info' },
    { kind: 'TIP', opener: ':::note info' },
    { kind: 'IMPORTANT', opener: ':::note info' },
    { kind: 'WARNING', opener: ':::note warn' },
    { kind: 'CAUTION', opener: ':::note alert' },
    { kind: 'caution', opener: ':::note alert' },
  ]) {
    it(`[!${kind}] は ${opener} になる`, () => {
      assert.equal(
        convertBody(`> [!${kind}]\n> 内容`),
        `${opener}\n\n内容\n\n:::`,
      )
    })
  }

  for (const { label, content } of [
    { label: '複数の段落', content: '一つ目\n\n二つ目' },
    { label: '改行のある段落', content: '一行目\n二行目' },
    {
      label: 'リンクと太字と文の中のコード',
      content: '[リンク](https://example.com/a_b) と **太字** と `code`',
    },
    { label: '2 行目のリンク', content: '文\n[リンク](https://example.com/)' },
    { label: '先頭のリンク', content: '[リンク](https://example.com/)' },
    { label: '箇条書き', content: '* 一つ目\n* 二つ目' },
    { label: 'コードブロック', content: '```js\nconst a = 1\n\n  > b\n```' },
    { label: '表', content: '| a | b |\n| - | - |\n| 1 | 2 |' },
    { label: '入れ子の引用', content: '> 引用' },
    { label: '`@[card]`', content: '@[card](https://example.com/a_b)' },
    { label: '`_` と `&` のある URL', content: 'https://example.com/a_b?x=1&y=2' },
    { label: '数式', content: '$x_1$ の文' },
    { label: '[^名前] の脚注', content: '文[^1]の続き\n\n[^1]: 脚注 です' },
    { label: '画像とキャプション', content: `![写真](${FIRST_IMAGE})\n*説明*` },
    {
      label: '幅を指定した画像とキャプション',
      content: `![](${FIRST_IMAGE} =250x)\n*説明*`,
    },
  ]) {
    it(`${label}は、囲みの外に書いたときと同じ形で入る`, () => {
      const repo = createRepo()
      write(repo, FIRST_IMAGE, 'first')
      const convert = (body: string): string => {
        writeSource(repo, { topics: ['ai'], images: [], body })
        generate(repo)
        return matter(read(repo, QIITA_PATH)).content.trim()
      }
      commitAll(repo)

      assert.equal(
        convert(`> [!NOTE]\n${quote(content)}`),
        `:::note info\n\n${convert(content)}\n\n:::`,
      )
    })
  }

  it('^[ ] の脚注は、番号が囲みの中に、内容が囲みの外に出る', () => {
    assert.equal(
      convertBody('> [!NOTE]\n> 文^[脚注 です]\n\n後の文'),
      ':::note info\n\n文[^1-inline]\n\n:::\n\n後の文\n\n[^1-inline]: 脚注 です',
    )
  })

  it('囲みの外は、囲みの無い原稿と同じ形で出る', () => {
    const before = '前の文 **太字**\n\n* 項目'
    const after = ':::message\n文\n:::\n\n後の文'

    assert.equal(
      convertBody(`${before}\n\n> [!NOTE]\n> 内容\n\n${after}`),
      `${convertBody(before)}\n\n:::note info\n\n内容\n\n:::\n\n${convertBody(after)}`,
    )
  })

  it('空行を挟んで続けた 2 つの囲みは、別々の囲みになる', () => {
    assert.equal(
      convertBody('> [!NOTE]\n> - 一つ目\n\n> [!CAUTION]\n> 二つ目'),
      ':::note info\n\n- 一つ目\n\n:::\n\n:::note alert\n\n二つ目\n\n:::',
    )
  })

  for (const { label, body } of [
    { label: '5 種類以外の名前', body: '> [!info]\n> 内容' },
    { label: '普通の引用', body: '> 内容' },
  ]) {
    it(`${label}は、引用のまま出る`, () => {
      assert.match(convertBody(body), /^> .*\n?/)
      assert.doesNotMatch(convertBody(body), /:::/)
    })
  }

  for (const body of ['```\n> [!NOTE]\n> 内容\n```', '文 `> [!NOTE]` の文']) {
    it(`コードの中の [!NOTE] は、原稿のまま出る: ${JSON.stringify(body)}`, () => {
      assert.equal(convertBody(body), body)
    })
  }

  for (const { label, content } of [
    { label: ':::details', content: ':::details 題名\n中の文\n:::' },
    { label: '::::details', content: '::::details 題名\n中の文\n::::' },
    { label: 'コードブロックの前の行の :::', content: ':::\n```\na\n```' },
    { label: '字下げした :::', content: '   :::message\n文\n:::' },
  ]) {
    it(`${label} を書いた囲みは、行番号と直し方を示すエラーになる`, () => {
      assert.throws(() => convertBody(`文\n\n> [!NOTE]\n${quote(content)}`), {
        message: new RegExp(
          `本文の ${ALERT_CONTENT_LINE_NUMBER} 行目: Qiita では.*qiita を false`,
        ),
      })
    })
  }

  it('コードブロックの中の ::: の行も、エラーになる', () => {
    assert.throws(() => convertBody('> [!NOTE]\n> ```\n> :::\n> ```'), {
      message: /Qiita では、囲みの中で行の先頭に ::: を書けません/,
    })
  })

  it('原稿を変えずにもう一度生成しても、Zenn 用と Qiita 用の記事は変わらない', () => {
    const repo = generateWithBody('> [!NOTE]\n> 内容^[脚注]\n\n後の文')
    const generated = readGeneratedFiles(repo)

    generate(repo)

    assert.deepEqual(readGeneratedFiles(repo), generated)
  })

  it('囲みのある記事は、公開前の検査をすべて通る', () => {
    const repo = generateWithBody(
      '> [!NOTE]\n> 内容\n>\n> - 項目\n\n> [!CAUTION]\n> 内容',
    )

    for (const check of PRE_PUBLISH_CHECKS) {
      assert.equal(runInRepo(repo, check).exitCode, EXIT_SUCCESS)
    }
  })
})

describe('原稿の公開日時', () => {
  for (const { publishedAt, zennPublishedAt } of [
    { publishedAt: '2024-02-29 21:00', zennPublishedAt: '2024-02-29 21:00' },
    {
      publishedAt: '2024-02-29T21:00:00+09:00',
      zennPublishedAt: '2024-02-29 21:00',
    },
    { publishedAt: '2024-02-29T12:00:00Z', zennPublishedAt: '2024-02-29 21:00' },
    { publishedAt: '2024-02-28T15:00:00Z', zennPublishedAt: '2024-02-29 00:00' },
    {
      publishedAt: '2024-12-31T10:00:00-05:00',
      zennPublishedAt: '2025-01-01 00:00',
    },
    {
      publishedAt: '2024-02-29T21:00:59+09:00',
      zennPublishedAt: '2024-02-29 21:00',
    },
  ]) {
    it(`${publishedAt} は、日本時間の ${zennPublishedAt} として Zenn の記事に入る`, () => {
      const repo = createRepo()
      writeSource(repo, { topics: ['ai'], images: [], publishedAt })
      commitAll(repo)

      generate(repo)

      assert.equal(
        matter(read(repo, ZENN_PATH)).data.published_at,
        zennPublishedAt,
      )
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

  for (const { state, line } of [
    { state: '項目が無い', line: '' },
    { state: '値が空の', line: 'published_at:\n' },
    { state: '数値の', line: 'published_at: 20260101\n' },
    {
      state: '引用符で囲まない日時の',
      line: 'published_at: 2026-01-01T21:00:00+09:00\n',
    },
  ]) {
    it(`${state} published_at は、指定できる形式を示すエラーになる`, () => {
      const repo = createRepo()
      writeSource(repo, { topics: ['ai'], images: [] })
      write(
        repo,
        SOURCE_PATH,
        read(repo, SOURCE_PATH).replace(/^published_at: .*\n/m, line),
      )
      commitAll(repo)

      assert.throws(
        () => generate(repo),
        /published_at は実在する日時を.*YYYY-MM-DD HH:mm.*YYYY-MM-DDTHH:mm:ss±HH:mm.*YYYY-MM-DDTHH:mm:ssZ/,
      )
    })
  }
})

describe('コードブロックの言語指定', () => {
  const ARTICLE = { topics: ['ai'], images: [] }
  const codeBlock = (info: string) => `\`\`\`${info}\n+a\n\`\`\``
  const createRepoWithBody = (body: string) => {
    const repo = createRepo()
    writeSource(repo, { ...ARTICLE, body })
    commitAll(repo)
    return repo
  }

  for (const [info, expected] of [
    ['diff js:fooBar.js', 'diff_js:fooBar.js'],
    ['js diff:fooBar.js', 'diff_js:fooBar.js'],
    ['js diff', 'diff_js'],
    ['diff js', 'diff_js'],
    ['diff js:foo bar.js', 'diff_js:foo bar.js'],
    ['diff js:a:b.js', 'diff_js:a:b.js'],
    ['diff js:src/[slug]/{id}_*.js', 'diff_js:src/[slug]/{id}_*.js'],
    ['diff js:', 'diff_js'],
    ['diff c++:main.cpp', 'diff_c++:main.cpp'],
    ['diff', 'diff'],
    ['diff:foo.js', 'diff:foo.js'],
    ['js:fooBar.js', 'js:fooBar.js'],
    ['js:foo bar.js', 'js:foo bar.js'],
    ['js:議事録\u30001.js', 'js:議事録\u30001.js'],
    ['diff js:議事録\u30001.js', 'diff_js:議事録\u30001.js'],
    ['js:', 'js:'],
    ['js :foo.js', 'js:foo.js'],
    ['js: foo.js', 'js:foo.js'],
    ['js :foo bar.js', 'js:foo bar.js'],
    ['js :foo\tbar.js', 'js:foo bar.js'],
    ['js :foo  bar.js', 'js:foo bar.js'],
    ['js :', 'js:'],
    ['diff :foo.js', 'diff:foo.js'],
    [': foo.js', ':foo.js'],
    ['ts {1}', 'ts {1}'],
  ] as const) {
    it(`${info} は、Qiita では ${expected} になり、Zenn ではそのまま残る`, () => {
      const repo = createRepoWithBody(codeBlock(info))

      generate(repo)

      assert.ok(read(repo, QIITA_PATH).includes(`\n${codeBlock(expected)}\n`))
      assert.ok(read(repo, ZENN_PATH).includes(`\n${codeBlock(info)}\n`))
    })
  }

  for (const [info, advice] of [
    ['diff js ts', '言語名を 1 つだけ'],
    ['js ts:foo.js', '言語名を 1 つだけ'],
    ['diff c/c++', '半角の英数字'],
    ['js:<b>.js', 'ファイル名から <'],
    ['diff js:a<b.js', 'ファイル名から <'],
  ] as const) {
    it(`${info} は、行番号と直し方を示すエラーになる`, () => {
      const repo = createRepoWithBody(`本文\n\n${codeBlock(info)}`)
      const [beforeFence = ''] = matter(read(repo, SOURCE_PATH)).content.split(
        codeBlock(info),
      )
      const line = beforeFence.split('\n').length

      assert.throws(
        () => generate(repo),
        ({ message }: Error) =>
          message.includes(`\`\`\`${info} at line ${line} of the body: `) &&
          message.includes(advice),
      )
    })
  }

  it('エラーになる書き方が下書きにあっても、ほかの記事の生成は成功する', () => {
    const repo = createRepoWithBody(codeBlock('diff js'))
    writeSource(repo, {
      ...ARTICLE,
      published: false,
      path: 'site-articles/draft.md',
      zennSlug: 'draft-article',
      qiitaSlug: 'draft-article',
      body: codeBlock('diff js ts'),
    })

    generate(repo)

    assert.ok(read(repo, QIITA_PATH).includes(codeBlock('diff_js')))
  })

  it('コードブロックの中に書いた言語指定の例は変わらない', () => {
    const example = `\`\`\`\`md\n${codeBlock('diff js:fooBar.js')}\n\`\`\`\``
    const repo = createRepoWithBody(example)

    generate(repo)

    assert.ok(read(repo, QIITA_PATH).includes(example))
  })
})

describe('原稿の更新日時', () => {
  function writeSourceUpdatedAt(repo: string, line: string): void {
    writeSource(repo, { topics: ['ai'], images: [] })
    write(
      repo,
      SOURCE_PATH,
      read(repo, SOURCE_PATH).replace(/^(published_at: .*\n)/m, `$1${line}`),
    )
    commitAll(repo)
  }

  for (const updatedAt of [
    '2024-02-29 21:00',
    '2024-02-29T21:00:00+09:00',
    '2024-02-29T12:00:00Z',
  ]) {
    it(`公開日時と同じ形式の ${updatedAt} で書ける`, () => {
      const repo = createRepo()
      writeSourceUpdatedAt(repo, `updated_at: '${updatedAt}'\n`)

      assert.doesNotThrow(() => generate(repo))
    })
  }

  for (const line of [
    "updated_at: '2025-02-29 21:00'\n",
    "updated_at: '2025-01-01 21:00:00+09:00'\n",
    'updated_at:\n',
  ]) {
    it(`${JSON.stringify(line)} は、updated_at の形式を示すエラーになる`, () => {
      const repo = createRepo()
      writeSourceUpdatedAt(repo, line)

      assert.throws(
        () => generate(repo),
        /updated_at は実在する日時を.*YYYY-MM-DD HH:mm/,
      )
    })
  }
})

describe('PR に出る Qiita の記事の一覧', () => {
  const ARTICLE = { topics: ['ai'], images: [] }

  function summarize(repo: string, baseCommit: string): string {
    const { exitCode, stdout, stderr } = runInRepo(repo, [
      'bash',
      'scripts/summarize-qiita-changes.sh',
      baseCommit,
    ])
    assert.equal(exitCode, EXIT_SUCCESS, stderr)
    return stdout
  }

  for (const { state, source } of UNPUBLISHED_STATES) {
    it(`${state}になった投稿済みの記事は、投稿停止と出る`, () => {
      const repo = createRepo()
      writeSource(repo, ARTICLE)
      writePublishedQiita(repo, { tags: ['ai'] })
      const base = commitAll(repo)
      writeSource(repo, { ...ARTICLE, ...source })
      generate(repo)

      assert.ok(
        summarize(repo, base).includes(
          `| 投稿停止（Qiita の記事は公開のまま） | \`${QIITA_PATH}\` |`,
        ),
      )
    })
  }

  it('本文だけに ignorePublish: true の行がある公開中の記事は、更新と出る', () => {
    const repo = createRepo()
    writeSource(repo, ARTICLE)
    writePublishedQiita(repo, { tags: ['ai'] })
    const base = commitAll(repo)
    writeSource(repo, {
      ...ARTICLE,
      body: ['```yaml', '---', 'ignorePublish: true', '---', '```'].join('\n'),
    })
    generate(repo)

    assert.match(read(repo, QIITA_PATH), /^ignorePublish: true$/m)
    assert.ok(summarize(repo, base).includes(`| 更新 | \`${QIITA_PATH}\` |`))
  })

  it('初めて投稿する記事は、新規と出る', () => {
    const repo = createRepo()
    const base = commitAll(repo)
    writeSource(repo, ARTICLE)
    generate(repo)

    assert.ok(summarize(repo, base).includes(`| 新規 | \`${QIITA_PATH}\` |`))
  })

  it('public/ のファイルを消した記事は、削除と出る', () => {
    const repo = createRepo()
    writePublishedQiita(repo, { tags: ['ai'] })
    const base = commitAll(repo)
    rmSync(join(repo, QIITA_PATH))

    assert.ok(
      summarize(repo, base).includes(
        `| 削除（Qiita の記事は残る） | \`${QIITA_PATH}\` |`,
      ),
    )
  })

  it('どの記事も変わらなければ、更新される記事は無いと出る', () => {
    const repo = createRepo()
    writeSource(repo, ARTICLE)
    writePublishedQiita(repo, { tags: ['ai'] })
    const base = commitAll(repo)
    generate(repo)

    assert.ok(
      summarize(repo, base).includes('更新される Qiita の記事はありません。'),
    )
  })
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

  it('投稿を止めた記事が無ければ、ログの件数が 0 になる', () => {
    const repo = createPublishedRepo()

    const { stdout } = runGenerateScript(repo)

    assert.match(stdout, /kept 0 suspended qiita outputs/)
  })

  it('投稿を止めた記事の件数がログに出て、続けて生成しても変わらない', () => {
    const repo = createPublishedRepo()
    writeSource(repo, {
      topics: ['ai'],
      images: [FIRST_IMAGE],
      published: false,
    })

    const first = runGenerateScript(repo)
    const second = runGenerateScript(repo)

    assert.match(first.stdout, /kept 1 suspended qiita outputs/)
    assert.equal(second.stdout, first.stdout)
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
