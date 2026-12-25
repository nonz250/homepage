/**
 * HTML のテキストと、二重引用符で囲んだ属性値に入れる文字列をエスケープする。
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
