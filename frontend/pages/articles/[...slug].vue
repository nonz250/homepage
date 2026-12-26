<script setup lang="ts">
/**
 * 記事個別ページ。
 *
 * 公開判定は `useArticle` に委譲し、下書き / 予約投稿は preview でない
 * 限り null を返すので 404 扱いにする。本文および TOC は `queryCollection`
 * から直接取得して `ContentRenderer` へ渡す。
 *
 * MVVM の観点では、本ページは「取得 + 404 判定 + head 設定 + 描画の束ね」の
 * みを持ち、個別の描画責務は ArticleHeader / ArticleToc / ArticleTocSide /
 * ZoomDialog / ContentRenderer に完全に委譲している。
 */
import { useTemplateRef } from 'vue'
import { queryCollection } from '#imports'
import ArticleHeader from '~/components/parts/ArticleHeader.vue'
import ArticleToc from '~/components/parts/ArticleToc.vue'
import ArticleTocSide from '~/components/parts/ArticleTocSide.vue'
import PaperPage from '~/components/parts/PaperPage.vue'
import ZoomDialog from '~/components/parts/ZoomDialog.vue'
import { useArticle } from '~/composables/useArticle'
import { useContentPreview } from '~/composables/useContentPreview'
import {
  flattenTocLinks,
  type FlatTocHeading,
} from '~/utils/article/flattenTocLinks'
import { normalizeMetaContent } from '~/utils/seo/normalizeMetaContent'
import { buildArticleSeoMeta } from '~/utils/seo/buildArticleSeoMeta'

const NOT_FOUND_MESSAGE = 'Article not found'

const route = useRoute()
// `[...slug]` は配列で渡る可能性があるため文字列に正規化。
// 末尾に `/` の付いた URL では、配列の最後に空文字が入る。残すと useAsyncData の
// キーがビルド時と変わり、ペイロードの本文が使われない。
const slugParam = route.params.slug
const slug = Array.isArray(slugParam)
  ? slugParam.filter((segment) => segment !== '').join('/')
  : String(slugParam)

const preview = useContentPreview()

// 直接 await すると、開発中に原稿を保存しても Nuxt Content が呼ぶ
// refreshNuxtData の対象にならず、表示が更新されない。
const { data, error } = await useAsyncData(`article:${slug}`, async () => {
  // 順に await すると 2 つ目の queryCollection が Nuxt のコンテキストを失う。
  const [article, content] = await Promise.all([
    useArticle(slug, { preview }),
    queryCollection('articles').path(`/${slug}`).first(),
  ])
  // 非公開の記事の本文をペイロードに含めないよう、公開判定を通ったときだけ返す。
  if (article === null || content === null) {
    return null
  }
  return { article, content }
})

if (error.value) {
  throw error.value
}

// 開いたあとに記事が無くなったときは、エラーページに切り替えずに template で表示する。
// 切り替えると、原稿を公開に戻しても、リロードするまで記事が表示されない。
if (!data.value) {
  throw createError({
    statusCode: 404,
    statusMessage: NOT_FOUND_MESSAGE,
    fatal: true,
  })
}

const article = computed(() => data.value?.article ?? null)
const articleContent = computed(() => data.value?.content ?? null)

const tocHeadings = computed<FlatTocHeading[]>(() =>
  flattenTocLinks(articleContent.value?.body.toc?.links),
)
const isDraft = computed(() => preview && article.value?.published === false)
const title = computed(() => article.value?.title ?? NOT_FOUND_MESSAGE)
// `description` は Nuxt Content が本文先頭段落から auto-generate するため
// 改行を含む。`<meta>` の属性値に載せる前に半角スペース 1 つへ正規化する。
const description = computed(() => {
  const raw = articleContent.value?.description
  return (
    normalizeMetaContent(typeof raw === 'string' ? raw : '') ||
    `${title.value} | Nozomi Hosaka`
  )
})

const body = useTemplateRef<HTMLElement>('body')

const runtimeConfig = useRuntimeConfig()
const baseUrl: string = runtimeConfig.public.baseUrl

useHead({
  title: () => `${title.value} - Nozomi Hosaka`,
})
// Slack / Twitter X / Facebook の OGP unfurl 要件 (絶対 URL / 寸法 / MIME /
// alt / Twitter Card 系列) を満たす meta 配列を純関数 `buildArticleSeoMeta`
// で組み立てる。Slack の HTTP Range fetch 対策の tagPriority 付与もこの
// 関数側で完結するため、SFC は組み立て済み配列を useHead に流すだけにする。
useHead({
  meta: () =>
    buildArticleSeoMeta({
      slug,
      title: title.value,
      description: description.value,
      baseUrl,
    }),
})
</script>

<template>
  <div>
    <article v-if="article && articleContent">
      <paper-page>
        <template #head>
          <article-header :article="article" :is-draft="isDraft" />
        </template>
        <template v-if="tocHeadings.length > 0" #side>
          <article-toc-side :headings="tocHeadings" />
        </template>
        <article-toc v-if="tocHeadings.length > 0" :headings="tocHeadings" class="toc" />
        <div ref="body" class="body">
          <ContentRenderer :value="articleContent" />
        </div>
      </paper-page>
      <zoom-dialog :container="body" />
    </article>
    <paper-page v-else>
      <p class="unavailable">
        この記事は、公開されていないか削除されたため表示できません。
      </p>
    </paper-page>
  </div>
</template>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/fold";
@use "assets/scss/size";
@use "assets/scss/typography";

.unavailable {
  margin: 0;
}

.toc {
  margin-bottom: 1.75rem;
}

.body {
  line-height: 1.8;
  color: color.$black;

  // Markdown ヘディング (h1〜h6) の共通設定。
  // scroll-margin-top は、ヘッダーの高さだけでは足りない。スクロールすると
  // ヘッダーの代わりに出る折り目のほうが、縦に長い。
  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4),
  :deep(h5),
  :deep(h6) {
    margin-bottom: typography.$article-heading-margin-bottom;
    line-height: typography.$article-heading-line-height;
    font-weight: bold;
    color: color.$black;
    scroll-margin-top: max(var(--header-height), #{size.$scrolling-fold});
  }

  // MDC (`@nuxt/content` v3) は h2〜h6 内側に `<a href="#id">` を自動挿入し、
  // TOC からのジャンプを成立させる。既定だとブラウザのリンク色 (青系・下線) が
  // 出てしまい「見出しがリンクのまま」に見えるので、親ヘディングのスタイルを
  // そのまま継承させ、ホバー時のみ控えめにリンク性を示す。
  // h1 には挿入されないが、原稿に書いたリンクの見た目を h2〜h6 とそろえる。
  :deep(h1 a),
  :deep(h2 a),
  :deep(h3 a),
  :deep(h4 a),
  :deep(h5 a),
  :deep(h6 a) {
    color: inherit;
    font-weight: inherit;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
      text-underline-offset: typography.$article-heading-anchor-hover-underline-offset;
    }
  }

  :deep(h1) {
    margin-top: typography.$article-heading-margin-top-h1;
    font-size: typography.$article-heading-font-size-h1;
  }

  :deep(h2) {
    margin-top: typography.$article-heading-margin-top-h2;
    padding-bottom: typography.$article-heading-h2-padding-bottom;
    border-bottom: 1px solid color.$rule;
    font-size: typography.$article-heading-font-size-h2;
    position: relative;

    &::after {
      @include fold.slanted-line(size.$slanted-line-height);
      bottom: calc(size.$slanted-line-height / -2);
      left: typography.$article-heading-h2-line-offset;
      width: typography.$article-heading-h2-line-width;
    }
  }

  :deep(h3) {
    margin-top: typography.$article-heading-margin-top-h3;
    font-size: typography.$article-heading-font-size-h3;
  }

  :deep(h4) {
    margin-top: typography.$article-heading-margin-top-h4;
    font-size: typography.$article-heading-font-size-h4;
  }

  :deep(h5) {
    margin-top: typography.$article-heading-margin-top-h5;
    font-size: typography.$article-heading-font-size-h5;
    color: color.$lnk-black;
  }

  :deep(h6) {
    margin-top: typography.$article-heading-margin-top-h6;
    font-size: typography.$article-heading-font-size-h6;
    color: color.$lnk-black;
  }

  // モバイル幅では各ヘディングをやや縮小し、画面占有を抑えつつ階層感は保つ。
  @media screen and (max-width: 600px) {
    :deep(h1) {
      font-size: typography.$article-heading-font-size-mobile-h1;
    }

    :deep(h2) {
      font-size: typography.$article-heading-font-size-mobile-h2;
    }

    :deep(h3) {
      font-size: typography.$article-heading-font-size-mobile-h3;
    }

    :deep(h4) {
      font-size: typography.$article-heading-font-size-mobile-h4;
    }

    :deep(h5) {
      font-size: typography.$article-heading-font-size-mobile-h5;
    }

    :deep(h6) {
      font-size: typography.$article-heading-font-size-mobile-h6;
    }
  }

  :deep(p) {
    margin: 1rem 0;
  }

  :deep(ul),
  :deep(ol) {
    margin: 1rem 0;
    padding-left: typography.$article-list-indent;
  }

  :deep(li),
  :deep(li > ul),
  :deep(li > ol) {
    margin: typography.$article-list-item-gap 0;
  }

  :deep(.task-list-item > input) {
    appearance: none;
    position: relative;
    width: typography.$article-task-checkbox-size;
    height: typography.$article-task-checkbox-size;
    margin: 0;
    border: typography.$article-task-checkbox-border-width solid color.$lnk-black;
    background-color: color.$white;
    font: inherit;
    vertical-align: middle;
    // 付けないと、背景を印刷しない設定のときに黒い地が消え、チェックの印が見えなくなる。
    print-color-adjust: exact;

    &:checked {
      border-color: color.$black;
      background-color: color.$black;

      &::after {
        content: "";
        position: absolute;
        // 45 度に回したチェックの印は下が重く見えるので、中央より少し上に置く。
        inset: 0 0 typography.$article-task-check-line-width;
        width: typography.$article-task-check-width;
        height: typography.$article-task-check-height;
        margin: auto;
        box-sizing: content-box;
        border: solid color.$white;
        border-width: 0 typography.$article-task-check-line-width
          typography.$article-task-check-line-width 0;
        transform: rotate(typography.$article-task-check-angle);
      }
    }
  }

  :deep(ul > .task-list-item) {
    position: relative;
    list-style: none;
  }

  // 文字の流れの中に置くと、input の後ろの空白の幅だけ、1 行目の文字が 2 行目より右にずれる。
  :deep(ul > .task-list-item > input) {
    position: absolute;
    top: calc((1lh - #{typography.$article-task-checkbox-size}) / 2);
    left: calc(typography.$article-task-checkbox-offset * -1);
  }

  // X のポストを除く。X のスクリプトが読み込まれるまでは、ポストも blockquote で表示される。
  :deep(blockquote:not(.twitter-tweet, .twitter-tweet-fallback)) {
    margin: typography.$article-quote-margin 0;
    padding: typography.$article-quote-padding;
    border-left: typography.$article-quote-line-width solid color.$fold-crease;
    color: color.$lnk-black;

    > :first-child {
      margin-top: 0;
    }

    > :last-child {
      margin-bottom: 0;
    }
  }

  :deep(blockquote > blockquote:not(:first-child)) {
    margin-top: typography.$article-quote-nested-margin;
    margin-bottom: typography.$article-quote-nested-margin;
  }

  :deep(hr) {
    margin: typography.$article-rule-margin 0;
    border: 0;
    border-top: size.$rule-width solid color.$fold-crease;
  }

  :deep(.footnotes) {
    margin-top: typography.$article-footnote-margin-top;
    padding-top: typography.$article-footnote-padding-top;
    border-top: size.$rule-width solid color.$rule;
    font-size: typography.$article-footnote-font-size;
    color: color.$lnk-black;
    overflow-wrap: anywhere;

    > ol {
      margin: typography.$article-footnote-title-gap 0 0;
    }
  }

  :deep(.footnotes-title) {
    margin: 0;
    font-weight: bold;
    color: color.$black;
  }

  // 見出しと同じく、スクロール中に出る折り目に、移った先が隠れないようにする。
  :deep([data-footnote-ref]),
  :deep(.footnotes li) {
    scroll-margin-top: max(var(--header-height), #{size.$scrolling-fold});
  }

  :deep([data-footnote-ref]) {
    padding: 0 typography.$article-footnote-ref-padding;
    font-size: typography.$article-footnote-ref-font-size;
    text-decoration: none;

    // 原稿の文章に書き足すと、本文から作るページの説明文にも括弧が入る。
    &::before {
      content: "[";
    }

    &::after {
      content: "]";
    }
  }

  :deep(pre) {
    padding: typography.$article-code-block-padding;
    overflow-x: auto;
    background-color: rgba(0, 0, 0, 0.05);
    font-size: 0.9rem;
    // モバイル端末で長い行の折返しを許容し、
    // どうしても 1 行に収まらないコードだけ横スクロールさせる。
    max-width: 100%;
  }

  :deep(code) {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    word-break: break-word;
  }

  :deep(.diff-block) {
    padding-right: 0;
    padding-left: 0;

    // 幅を最も長い行にそろえないと、横にスクロールしたときに行の地の色が途中で切れる。
    > code {
      display: block;
      width: max-content;
      min-width: 100%;
    }

    .line {
      padding: 0 typography.$article-code-block-padding;
    }

    .diff-add,
    .diff-remove {
      padding-left: calc(
        #{typography.$article-code-block-padding} - #{typography.$article-diff-line-width}
      );
      border-left: typography.$article-diff-line-width solid;
    }

    .diff-add {
      border-left-color: color.$diff-add-line;
      background-color: color.$diff-add;
    }

    .diff-remove {
      border-left-color: color.$diff-remove-line;
      background-color: color.$diff-remove;
    }

    .diff-hunk {
      color: color.$lnk-black;
    }
  }

  :deep(code:not(pre > code, :is(h1, h2, h3, h4, h5, h6) *)) {
    padding: typography.$article-inline-code-padding;
    background-color: color.$surface;
  }

  :deep(del) {
    color: color.$lnk-black;
  }

  :deep(img) {
    max-width: 100%;
    height: auto;
  }

  :deep(p img),
  :deep(a > img),
  :deep(figure > img),
  :deep(img[width]) {
    display: block;
    margin: 0 auto;
  }

  :deep(figure) {
    margin: typography.$article-figure-margin 0;
  }

  :deep(figcaption) {
    margin-top: typography.$article-figcaption-gap;
    font-size: typography.$article-figcaption-font-size;
    line-height: typography.$article-figcaption-line-height;
    text-align: center;
    color: color.$lnk-black;
  }

  :deep(a:has(> img)) {
    display: block;
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
    border: size.$rule-width solid color.$rule;

    &:hover {
      border-color: color.$lab-blue;
    }
  }

  // GFM テーブル (`| col | col |`) の見た目。Markdown パイプラインは
  // 変更せず、記事本文内で出力される素の `<table>` に対してスタイルを
  // 当てるだけに留めている。本文幅を超える場合は横スクロールする。
  :deep(table) {
    display: block;
    width: max-content;
    max-width: 100%;
    margin: 1.5rem 0;
    overflow-x: auto;
    border-collapse: collapse;
    font-size: 0.95rem;
    line-height: 1.6;
  }

  :deep(th),
  :deep(td) {
    padding: typography.$article-table-cell-padding;
    border-bottom: size.$rule-width solid color.$rule;
    vertical-align: top;
  }

  // 列の位置は align 属性で出力される。属性より CSS が優先されるので、
  // すべてのセルには text-align を付けない。
  :deep(th:not([align])),
  :deep(td:not([align])) {
    text-align: left;
  }

  :deep(th) {
    border-bottom: typography.$article-table-head-line-width solid color.$black;
    background-color: color.$surface;
    font-weight: 600;
  }

  :deep(tbody tr:last-child > td) {
    border-bottom: 0;
  }

  // 長い数式は折り返せないので、紙の中で横にスクロールさせる。
  :deep(.katex-display) {
    padding: 0.5em 0;
    overflow-x: auto;
    overflow-y: hidden;
  }
}

// .body の中に書かない。詳細度が上がり、リンクカードのように部品が自分で決めたリンクの見た目を上書きする。
:where(.body) :deep(a) {
  color: color.$lab-blue;
  text-decoration: underline;
  text-decoration-thickness: typography.$article-link-underline-width;
  text-underline-offset: typography.$article-link-underline-offset;
  // 長い URL や外部リンクがモバイル幅で親要素を突き抜けないよう、
  // 折返し許容をデフォルトにする。
  overflow-wrap: anywhere;

  &:hover {
    text-decoration-thickness: typography.$article-link-underline-width-hover;
  }

  &:focus-visible {
    outline: size.$focus-outline-width solid color.$lab-blue;
    outline-offset: size.$focus-outline-offset;
  }
}
</style>
