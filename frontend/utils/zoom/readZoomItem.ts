/** 拡大表示に出す中身。 */
export interface ZoomItem {
  readonly src: string
  readonly alt: string
  /** 画像の画素数（px） */
  readonly width: number
  readonly height: number
  readonly captionHtml: string
}

/** 記事の画像から、拡大表示に出す中身を読み取る。 */
export function readZoomItem(image: HTMLImageElement): ZoomItem {
  return {
    src: image.src,
    alt: image.alt,
    width: image.naturalWidth,
    height: image.naturalHeight,
    captionHtml:
      image.closest('figure')?.querySelector('figcaption')?.innerHTML ?? '',
  }
}
