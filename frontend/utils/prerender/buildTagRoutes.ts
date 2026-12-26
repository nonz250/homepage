import { ARTICLES_TAG_ROUTE_PREFIX } from '../../constants/tags'

export function buildTagRoutes(tags: readonly string[]): string[] {
  return tags.map((tag) => `${ARTICLES_TAG_ROUTE_PREFIX}${tag}`)
}
