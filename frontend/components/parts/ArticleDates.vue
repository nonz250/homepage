<template>
  <div v-if="dates.length > 0" class="v-ArticleDates">
    <span v-for="date in dates" :key="date.label" class="date">
      {{ date.label }} <time :datetime="date.datetimeAttribute">{{ date.text }}</time>
    </span>
  </div>
</template>

<script setup lang="ts">
/**
 * 記事の作成日時と更新日時を並べる presentational コンポーネント。
 *
 * 記事カードと記事ページで、語・大きさ・色がずれないように共用する。
 */
import { computed } from 'vue'
import { formatArticleDateTime } from '~/utils/article/formatArticleDate'

const props = defineProps<{
  publishedAt?: string
  updatedAt?: string
}>()

const dates = computed(() =>
  [
    { label: '作成', value: props.publishedAt },
    { label: '更新', value: props.updatedAt },
  ].flatMap(({ label, value }) => {
    const dateTime = formatArticleDateTime(value)
    return dateTime === null ? [] : [{ label, ...dateTime }]
  }),
)
</script>

<style scoped lang="scss">
@use "assets/scss/color";

.v-ArticleDates {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  font-size: 0.75rem;
  color: color.$gray;
}

.date {
  white-space: nowrap;
}
</style>
