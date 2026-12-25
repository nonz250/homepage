import { gfmFootnoteFromMarkdown } from 'mdast-util-gfm-footnote'
import { gfmFootnote } from 'micromark-extension-gfm-footnote'
import remarkParse from 'remark-parse'
import { unified, type Processor } from 'unified'
import { addInlineFootnoteSyntax } from '../../../frontend/utils/markdown/inlineFootnote'

export function createArticleParser() {
  return unified().use(remarkParse).use(footnoteSyntaxPlugin)
}

function footnoteSyntaxPlugin(this: Processor): void {
  const data = this.data()
  // remark-gfm は表の書き出しも変え、原稿を変えていない記事まで Qiita で更新
  // されるため、脚注の構文だけを登録する。
  data.micromarkExtensions = [gfmFootnote()]
  data.fromMarkdownExtensions = [gfmFootnoteFromMarkdown()]
  addInlineFootnoteSyntax(data)
}
