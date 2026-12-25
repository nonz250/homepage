import { createServer, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import type { HttpGetOptions } from '../../utils/ogp/httpClient'
import { createNodeHttpClient } from '../../utils/ogp/httpClient.node'

/**
 * ビルド中の通信に付けた、待ち時間と大きさの上限の契約テスト。
 *
 * 接続を切る動作まで確かめるため、偽の fetch ではなく、テストの中で起動した
 * サーバーに接続する。
 */

const LOOPBACK_HOST = '127.0.0.1'
const ANY_FREE_PORT = 0
const PUBLIC_IP = '93.184.216.34'
const STATUS_OK = 200
const STATUS_FOUND = 302
const MAX_BYTES = 10
const NO_REDIRECTS = 0
const SHORT_TIMEOUT_MS = 100
const LONG_TIMEOUT_MS = 5000

let server: Server | undefined

async function serve(listener: RequestListener): Promise<string> {
  const started = createServer(listener)
  server = started
  await new Promise<void>((resolve) => {
    started.listen(ANY_FREE_PORT, LOOPBACK_HOST, resolve)
  })
  const { port } = started.address() as AddressInfo
  return `http://${LOOPBACK_HOST}:${port}/`
}

function get(url: string, options: Partial<HttpGetOptions> = {}) {
  const client = createNodeHttpClient({
    validateUrl: () => ({ ok: true }),
    resolveDns: async () => [PUBLIC_IP],
  })
  return client.get(url, {
    timeoutMs: LONG_TIMEOUT_MS,
    maxBytes: MAX_BYTES,
    maxRedirects: NO_REDIRECTS,
    userAgent: 'test',
    credentials: 'omit',
    ...options,
  })
}

afterEach(() => {
  server?.closeAllConnections()
  server?.close()
  server = undefined
})

describe('HTTP client contract', () => {
  it.each<[string, RequestListener]>([
    ['the headers never arrive', () => {}],
    [
      'the body stops halfway',
      (_, response) => {
        response.writeHead(STATUS_OK)
        response.write('a')
      },
    ],
  ])('fails after the timeout when %s', async (_, listener) => {
    const url = await serve(listener)

    await expect(get(url, { timeoutMs: SHORT_TIMEOUT_MS })).rejects.toThrow(
      /abort/i,
    )
  })

  it('returns a body of exactly the maximum size', async () => {
    const body = 'a'.repeat(MAX_BYTES)
    const url = await serve((_, response) => response.end(body))

    const response = await get(url)

    expect(new TextDecoder().decode(response.body)).toBe(body)
  })

  it('fails when the body is one byte larger than the maximum', async () => {
    const url = await serve((_, response) =>
      response.end('a'.repeat(MAX_BYTES + 1)),
    )

    await expect(get(url)).rejects.toThrow('exceeded maxBytes')
  })

  it('fails on a redirect when no redirect is allowed', async () => {
    const url = await serve((_, response) => {
      response.writeHead(STATUS_FOUND, { location: '/moved' }).end()
    })

    await expect(get(url)).rejects.toThrow('too many redirects')
  })
})
