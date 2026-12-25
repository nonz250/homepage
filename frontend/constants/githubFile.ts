/** ファイルのページの URL として受け付けるホスト。 */
export const GITHUB_HOSTS: readonly string[] = ['github.com', 'www.github.com']

/** ファイルの中身を取得する、ただ 1 つの接続先。 */
export const GITHUB_RAW_ORIGIN = 'https://raw.githubusercontent.com'

/** 表示するファイルの大きさの上限。2,500 行前後のコードに当たる。 */
export const GITHUB_FILE_MAX_BYTES = 100_000

export const GITHUB_FILE_TIMEOUT_MS = 5000

/** たどると、接続先を `GITHUB_RAW_ORIGIN` だけに限れなくなる。 */
export const GITHUB_FILE_MAX_REDIRECTS = 0
