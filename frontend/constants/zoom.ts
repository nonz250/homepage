/** 記事の画像と図の拡大表示で使う定数。 */

/** 画面に収まる大きさを 1 としたときの、最小の倍率 */
export const MIN_ZOOM_SCALE = 1

/** 指で広げられる最大の倍率 */
export const MAX_ZOOM_SCALE = 5

/** 指を離したときに、この倍率以下なら元の大きさに戻す */
export const SNAP_ZOOM_SCALE = 1.05

/** 指を離すまでの動きが、この距離（px）までなら押したとみなす */
export const TAP_TOLERANCE_PX = 10

/** 開閉したクリックからの時間がこの値（ミリ秒）より短く、位置も近ければ、ダブルタップとみなす */
export const DOUBLE_TAP_INTERVAL_MS = 500

/** ダブルタップの 2 回の位置が、この距離（px）までずれてもよい */
export const DOUBLE_TAP_DISTANCE_PX = 40

/** 指の横の動きが、この距離（px）を超えたらスワイプとみなす */
export const SWIPE_DISTANCE_PX = 50
