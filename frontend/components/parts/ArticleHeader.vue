<template>
  <header class="v-ArticleHeader">
    <div class="title-row">
      <h1 class="title">
        <span v-if="article.emoji" class="emoji" aria-hidden="true">{{ article.emoji }}</span>
        <span>{{ article.title }}</span>
      </h1>
      <span v-if="isDraft" class="draft-badge">Draft</span>
    </div>
    <div class="meta">
      <div class="dates-row">
        <RssLink />
        <ArticleDates :published-at="article.published_at" :updated-at="article.updated_at" />
      </div>
      <ArchiveMark v-if="article.archived" class="archive-mark" />
      <ul v-if="article.topics.length > 0" class="topics">
        <li v-for="topic in article.topics" :key="topic" class="topic">
          {{ topic }}
        </li>
      </ul>
    </div>
  </header>
</template>

<script setup lang="ts">
/**
 * 記事詳細ページ上部に配置するヘッダ。
 *
 * タイトル / RSS フィードへのリンク / 作成日時 / 更新日時 / アーカイブマーク / topics /
 * Draft バッジのみを表示する presentational コンポーネント。判定ロジックは持たず、`isDraft` は親 (詳細ページ) から
 * preview 状態と `published` フラグで導出して渡す。
 */
import type { Article } from '~/utils/article/articleVisibility'
import ArchiveMark from '~/components/parts/ArchiveMark.vue'
import ArticleDates from '~/components/parts/ArticleDates.vue'
import RssLink from '~/components/parts/RssLink.vue'

withDefaults(
  defineProps<{
    article: Article
    isDraft?: boolean
  }>(),
  {
    isDraft: false,
  },
)
</script>

<style scoped lang="scss">
@use "assets/scss/color";

// ArticleDates.vue の文字の大きさに合わせる。
$dates-font-size: 0.75rem;
$dates-gap: 0.75rem;
$archive-mark-font-size: 0.8rem;

.title-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
}

.title {
  margin: 0;
  font-size: 1.75rem;
  font-weight: bold;
  line-height: 1.4;
  color: color.$black;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  overflow-wrap: anywhere;

  @media screen and (max-width: 600px) {
    font-size: 1.4rem;
  }
}

.emoji {
  font-size: 1.9rem;
  line-height: 1;

  @media screen and (max-width: 600px) {
    font-size: 1.5rem;
  }
}

.draft-badge {
  flex-shrink: 0;
  padding: 0.25rem 0.6rem;
  font-size: 0.75rem;
  font-weight: bold;
  color: color.$white;
  background-color: color.$red;
  border-radius: 0.25rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.meta {
  margin-top: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

// 狭い画面で日時だけが次の行に落ちないように、リンクと日時を 1 つにまとめる。
.dates-row {
  display: flex;
  align-items: flex-start;
  gap: $dates-gap;
  font-size: $dates-font-size;
}

.archive-mark {
  font-size: $archive-mark-font-size;
}

.topics {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.topic {
  padding: 0.15rem 0.55rem;
  font-size: 0.8rem;
  color: color.$lnk-black;
  background-color: color.$white;
  border-radius: 0.25rem;
}
</style>
