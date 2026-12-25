import type { FootnoteDefinition, Paragraph, Root } from 'mdast'
import { EXIT, visit } from 'unist-util-visit'

/**
 * URL だけの段落を、原稿の文字のまま出力する mdast transform。
 *
 * text のまま remark-stringify に渡すと、URL の `&` や、記号の隣の `_` の前に
 * `\` が入り、Qiita がカードや埋め込みにする URL が原稿と違うものになる。
 */

// 日本語を含めると、URL の直後に続く文も一致し、文の中の数式が変換されない。
const BARE_URL_PATTERN = /^https?:\/\/[!-;=-~]+$/i

export function transformBareUrl(tree: Root, source: string): void {
  keepBareUrls(tree, source)
  visit(tree, 'footnoteDefinition', (definition) => {
    keepBareUrls(definition, source)
  })
}

function keepBareUrls(parent: Root | FootnoteDefinition, source: string): void {
  parent.children.forEach((child, index) => {
    if (child.type !== 'paragraph' || hasImage(child)) {
      return
    }
    const text = readParagraphText(child, source).trim()
    if (BARE_URL_PATTERN.test(text)) {
      parent.children[index] = { type: 'html', value: text }
    }
  })
}

/** `https://example.com/![](/images/a.png)` も、文字だけでは URL と区別できない。 */
function hasImage(paragraph: Paragraph): boolean {
  let found = false
  visit(paragraph, 'image', () => {
    found = true
    return EXIT
  })
  return found
}

/**
 * 段落の子の文字はつなげない。URL の中の `*` が強調として解釈され、
 * 消えていることがあるため。
 *
 * 段落の位置も使わない。transformCard が、埋め込みの無い段落も位置の無い
 * 段落に作り直すため。
 */
function readParagraphText(paragraph: Paragraph, source: string): string {
  const first = paragraph.children[0]
  const last = paragraph.children.at(-1)
  const start = first?.position?.start.offset
  const end = last?.position?.end.offset
  if (start !== undefined && end !== undefined) {
    return source.slice(start, end)
  }
  // ほかの transform が作った text には、原稿での位置が無い。
  return first?.type === 'text' && first === last ? first.value : ''
}
