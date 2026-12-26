import { ARTICLES_TAG_ROUTE_PREFIX } from '../../constants/tags'

const UNROUTABLE_TAG_PATTERN = /[#%/?\\]/

export function buildTagRoutes(tags: readonly string[]): string[] {
  // encodeURIComponent で変換すれば除かずに済むように見えるが、Nuxt がもう一度
  // 変換するため、今は出力できる「C++」などのページまで 404 になる。
  return tags
    .filter((tag) => !UNROUTABLE_TAG_PATTERN.test(tag))
    .map((tag) => `${ARTICLES_TAG_ROUTE_PREFIX}${tag}`)
}
