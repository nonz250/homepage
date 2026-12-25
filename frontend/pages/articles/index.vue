<script setup lang="ts">
/**
 * 記事一覧ページ `/articles`。
 *
 * `useArticles` で可視性フィルタ済みの記事配列を取得し、`ArticleCard`
 * を繰り返し描画するだけの薄いページ。下書きフラグは preview 状態に
 * 応じて 1 箇所で導出し、各カードに props として流す。
 *
 * prerender 対象として `nuxt.config.ts` の `nitro.prerender.routes` に
 * `/articles` を含める。個別 `/articles/:slug` は nitro:config フックで
 * 追加済み。
 *
 * 既存ページ (pages/index.vue) と同じく、components は parts/atoms の
 * prefix 付き auto-import ではなく、明示的 import で利用する方針に揃える。
 *
 * レイアウトは index ページと同じくグレーの面と方眼紙を交互に
 * 並べる。ヘッダ (h1) は slant-bg (グレーの面) の上に、記事リストは
 * レイアウトが敷く方眼紙の上に配置する。
 */
import ArticleCard from '~/components/parts/ArticleCard.vue'
import RssLink from '~/components/parts/RssLink.vue'
import { useArticles } from '~/composables/useArticles'
import { useContentPreview } from '~/composables/useContentPreview'
import { ARTICLES_LIST_LIMIT } from '~/constants/article'

const preview = useContentPreview()
const articles = await useArticles({ preview, limit: ARTICLES_LIST_LIMIT })

useHead({
  title: 'Articles - Nozomi Hosaka',
  meta: [
    {
      name: 'description',
      content: 'Nozomi Hosaka のブログ記事一覧です。',
    },
  ],
})
</script>

<template>
  <div>
    <div class="slant-bg slant-bg--first">
      <section class="content articles-header">
        <div class="title-row">
          <h1 class="page-title">
            Articles
          </h1>
          <rss-link />
        </div>
      </section>
    </div>
    <div class="section-block">
      <section class="content articles-list-section">
        <ul v-if="articles.length > 0" class="article-list">
          <li v-for="article in articles" :key="article.slug" class="article-list-item">
            <article-card :article="article" :is-draft="preview && !article.published" />
          </li>
        </ul>
        <p v-else class="empty">
          まだ記事がありません。
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "assets/scss/color";

$rss-link-height: 32px;
$rss-link-gap: 1rem;

.articles-header {
  padding-top: 1rem;
}

.articles-list-section {
  padding-top: 1rem;
  padding-bottom: 1rem;
}

.title-row {
  --rss-link-height: #{$rss-link-height};
  display: flex;
  align-items: center;
  gap: $rss-link-gap;
}

.page-title {
  margin: 0;
  padding: 0;
  font-size: 2rem;
  font-weight: normal;

  @media screen and (max-width: 600px) {
    font-size: 1.6rem;
  }
}

.article-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.article-list-item {
  width: 100%;
}

.empty {
  color: color.$lnk-black;
}
</style>
