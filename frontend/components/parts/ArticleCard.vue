<template>
  <nuxt-link :to="`/articles/${article.slug}`" class="v-ArticleCard">
    <article class="card">
      <div v-if="article.emoji" class="emoji-slot" aria-hidden="true">
        <span class="emoji">{{ article.emoji }}</span>
      </div>
      <div class="body">
        <header class="card-header">
          <h3 class="title">
            {{ article.title }}
          </h3>
          <span v-if="isDraft" class="draft-badge">Draft</span>
        </header>
        <div class="meta">
          <ArticleDates :published-at="article.published_at" :updated-at="article.updated_at" />
          <ArchiveMark v-if="article.archived" class="archive-mark" />
          <ul v-if="article.topics.length > 0" class="topics">
            <li v-for="topic in article.topics" :key="topic" class="topic">
              {{ topic }}
            </li>
          </ul>
        </div>
      </div>
    </article>
  </nuxt-link>
</template>

<script setup lang="ts">
/**
 * 記事カード (一覧表示用) の presentational コンポーネント。
 *
 * props だけで表示が決まり、取得や公開判定などのロジックは一切持たない。
 * `isDraft` は親 (一覧ページや index.vue) が preview 状態と `published`
 * フラグから導出して渡す。
 */
import type { Article } from '~/utils/article/articleVisibility'
import ArchiveMark from '~/components/parts/ArchiveMark.vue'
import ArticleDates from '~/components/parts/ArticleDates.vue'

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
@use "assets/scss/fold";
@use "assets/scss/size";

$archive-mark-font-size: 0.75rem;
$card-outline: drop-shadow(0 0 1px rgba(0, 0, 0, 0.45));

.v-ArticleCard {
  display: block;
  width: 100%;
  color: color.$black;
  text-decoration: none;
}

.card {
  width: 100%;
  padding: 1.25rem calc(#{size.$card-fold} + 0.5rem) 1.25rem 1.5rem;
  transition: transform 0.2s ease;
  display: flex;
  align-items: center;
  gap: 1.25rem;
  @include fold.folded-corner(size.$card-fold, color.$white);

  // 折った角に沿わせるため、枠線も影で描く。
  &::before {
    filter: $card-outline;
    transition: filter 0.2s ease;
  }

  @media screen and (max-width: 600px) {
    padding: 1rem calc(#{size.$card-fold} + 0.25rem) 1rem 1.1rem;
    gap: 0.85rem;
  }

  &:hover {
    transform: translateY(-2px);

    &::before {
      filter: $card-outline drop-shadow(0 4px 6px rgba(0, 0, 0, 0.12));
    }
  }
}

.emoji-slot {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3.5rem;
  height: 3.5rem;
  background-color: rgba(0, 0, 0, 0.04);
  border-radius: 0.5rem;

  @media screen and (max-width: 600px) {
    width: 2.75rem;
    height: 2.75rem;
  }
}

.emoji {
  font-size: 2rem;
  line-height: 1;

  @media screen and (max-width: 600px) {
    font-size: 1.5rem;
  }
}

.body {
  flex: 1 1 auto;
  min-width: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
}

.title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: bold;
  line-height: 1.5;
  color: color.$black;
  overflow-wrap: anywhere;
}

.draft-badge {
  flex-shrink: 0;
  padding: 0.15rem 0.5rem;
  font-size: 0.7rem;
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
  padding: 0.1rem 0.5rem;
  font-size: 0.75rem;
  color: color.$lnk-black;
  background-color: rgba(0, 0, 0, 0.05);
  border-radius: 0.25rem;
}
</style>
