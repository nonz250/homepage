interface ZoomItemBase {
  readonly captionHtml: string
  /** 幅を高さで割った値 */
  readonly aspectRatio: number
}

export interface ZoomImage extends ZoomItemBase {
  readonly type: 'image'
  readonly src: string
  readonly alt: string
  /** 画像の幅の画素数（px） */
  readonly naturalWidth: number
}

export interface ZoomDiagram extends ZoomItemBase {
  readonly type: 'diagram'
  readonly svgHtml: string
}

/** 拡大表示に出す中身。 */
export type ZoomItem = ZoomImage | ZoomDiagram

const COPIED_ID_SUFFIX = '-zoom'
const SQUARE_ASPECT_RATIO = 1

function readImage(image: HTMLImageElement): ZoomImage {
  return {
    type: 'image',
    src: image.src,
    alt: image.alt,
    naturalWidth: image.naturalWidth,
    aspectRatio: image.naturalWidth / image.naturalHeight,
    captionHtml:
      image.closest('figure')?.querySelector('figcaption')?.innerHTML ?? '',
  }
}

// 閉じたアコーディオンの中の図は、画面上の大きさが 0 になるので、属性から読む。
function readAspectRatio(svg: SVGSVGElement): number {
  const [, , width, height] = (svg.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  return width && height ? width / height : SQUARE_ASPECT_RATIO
}

function readDiagram(svg: SVGSVGElement): ZoomDiagram {
  const copy = svg.cloneNode(true) as SVGSVGElement
  // mermaid が付けた、元の大きさの上限を外す。
  copy.style.maxWidth = 'none'
  return {
    type: 'diagram',
    // id が重なると、写した図の矢印と色が元の図を参照する。中の要素の id と CSS も
    // <svg> の id を含むので、まとめて置き換える。
    svgHtml: copy.outerHTML.replaceAll(svg.id, `${svg.id}${COPIED_ID_SUFFIX}`),
    aspectRatio: readAspectRatio(svg),
    captionHtml: '',
  }
}

/** `data-zoomable` の付いた記事の画像か図から、拡大表示に出す中身を読み取る。 */
export function readZoomItem(zoomable: HTMLElement): ZoomItem | null {
  if (zoomable instanceof HTMLImageElement) {
    return readImage(zoomable)
  }
  const svg = zoomable.querySelector('svg')
  return svg && readDiagram(svg)
}
