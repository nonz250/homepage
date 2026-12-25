/**
 * 画像のすぐ下の行に書いた `*文章*` を、画像と一緒に `figure` にまとめる
 * remark プラグイン。
 */
import { SKIP, visit } from 'unist-util-visit'
import type {
  Emphasis,
  Image,
  Link,
  Paragraph,
  PhrasingContent,
  Root,
} from 'mdast'

const FIGURE_TAG = 'figure'
const FIGCAPTION_TAG = 'figcaption'

const LINE_ENDING_ONLY_PATTERN = /^[ \t]*(?:\r\n|\r|\n)[ \t]*$/
const LEADING_LINE_ENDING_PATTERN = /^[ \t]*[\r\n]/
const BLANK_PATTERN = /^\s*$/

const REPLACED_NODE_COUNT = 1

type CaptionedImage = readonly [
  image: Image | Link,
  lineEnding: PhrasingContent,
  caption: Emphasis,
]
const CAPTIONED_IMAGE_NODE_COUNT = 3 satisfies CaptionedImage['length']

export default function remarkImageCaption() {
  return (tree: Root): void => {
    visit(tree, 'paragraph', (paragraph: Paragraph, index, parent) => {
      if (parent === undefined || index === undefined) {
        return
      }
      const replacement = splitByCaptionedImage(paragraph)
      parent.children.splice(index, REPLACED_NODE_COUNT, ...replacement)
      return [SKIP, index + replacement.length]
    })
  }
}

function splitByCaptionedImage(paragraph: Paragraph): Paragraph[] {
  const { children } = paragraph
  const paragraphs: Paragraph[] = []
  let restStart = 0
  let index = 0
  while (index < children.length) {
    const captionedImage = findCaptionedImageAt(children, index)
    if (captionedImage === null) {
      index += 1
      continue
    }
    paragraphs.push(
      ...toParagraphs(children.slice(restStart, index)),
      toFigure(captionedImage),
    )
    index += CAPTIONED_IMAGE_NODE_COUNT
    restStart = index
  }
  if (paragraphs.length === 0) {
    return [paragraph]
  }
  return [...paragraphs, ...toParagraphs(children.slice(restStart))]
}

function findCaptionedImageAt(
  children: readonly PhrasingContent[],
  index: number,
): CaptionedImage | null {
  const [image, lineEnding, caption, next] = children.slice(index)
  if (
    image === undefined ||
    !isImageWithOptionalLink(image) ||
    lineEnding === undefined ||
    !isLineEnding(lineEnding) ||
    caption?.type !== 'emphasis' ||
    !(next === undefined || startsWithLineEnding(next))
  ) {
    return null
  }
  return [image, lineEnding, caption]
}

function isImageWithOptionalLink(node: PhrasingContent): node is Image | Link {
  if (node.type === 'link') {
    const [child, ...others] = node.children
    return child?.type === 'image' && others.length === 0
  }
  return node.type === 'image'
}

function isLineEnding(node: PhrasingContent): boolean {
  return (
    node.type === 'break' ||
    (node.type === 'text' && LINE_ENDING_ONLY_PATTERN.test(node.value))
  )
}

function startsWithLineEnding(node: PhrasingContent): boolean {
  return (
    node.type === 'break' ||
    (node.type === 'text' && LEADING_LINE_ENDING_PATTERN.test(node.value))
  )
}

// 新しい種類のノードにはしない。段落のままにしないと、キャプションの中の改行を
// remarkLineBreak が <br> に変えない。
function toFigure([image, , caption]: CaptionedImage): Paragraph {
  return {
    type: 'paragraph',
    data: { hName: FIGURE_TAG },
    children: [
      image,
      { ...caption, data: { ...caption.data, hName: FIGCAPTION_TAG } },
    ],
  }
}

function toParagraphs(children: readonly PhrasingContent[]): Paragraph[] {
  const start = children.findIndex((node) => !isBlank(node))
  const end = children.findLastIndex((node) => !isBlank(node))
  return start === -1
    ? []
    : [{ type: 'paragraph', children: children.slice(start, end + 1) }]
}

function isBlank(node: PhrasingContent): boolean {
  return (
    node.type === 'break' ||
    (node.type === 'text' && BLANK_PATTERN.test(node.value))
  )
}
