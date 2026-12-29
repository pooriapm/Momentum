// Serves the built site on a plain Node host (Runflare). It runs the same handler as the Cloudflare
// Worker (workers/ops.ts) and stands in for Cloudflare's static assets: _headers rules, compressed
// copies, byte ranges and the single-page fallback. No dependencies, so the image needs no npm.
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
}
const ENCODINGS = [['br', '.br'], ['gzip', '.gz']]
const MAX_BODY_BYTES = 16_384
const SITE_HOST = 'momentumfit.ir'

/** Rules of a _headers file, broad patterns first. A narrower rule replaces a header of a broader one. */
export function parseHeaderRules(text) {
  const rules = []
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) { rules.push({ pattern: line.trim(), set: [] }); continue }
    const header = line.trim()
    if (header.startsWith('! ')) continue
    const colon = header.indexOf(':')
    rules.at(-1).set.push([header.slice(0, colon).trim(), header.slice(colon + 1).trim()])
  }
  return rules.sort((a, b) => (a.pattern < b.pattern ? -1 : 1))
}

function headersFor(rules, path) {
  const headers = new Headers()
  for (const { pattern, set } of rules) {
    const hit = pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern
    if (hit) for (const [name, value] of set) headers.set(name, value)
  }
  return headers
}

/** Only files listed at start are ever served, so a request path never reaches the disk. */
function listFiles(root) {
  const files = new Map()
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = join(entry.parentPath, entry.name)
    const etag = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 20)
    files.set(`/${relative(root, file).split(sep).join('/')}`, { file, size: statSync(file).size, etag })
  }
  return files
}

function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value ?? '')
  if (!match || (!match[1] && !match[2])) return undefined
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  return start <= end ? { start, end } : null
}

export function createAssets(root) {
  const files = listFiles(root)
  const rules = parseHeaderRules(readFileSync(join(root, '_headers'), 'utf8'))

  return {
    async fetch(request) {
      let path
      try { path = decodeURIComponent(new URL(request.url).pathname) } catch { return new Response('Bad request\n', { status: 400 }) }
      const headers = headersFor(rules, path)
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        headers.set('allow', 'GET, HEAD')
        return new Response(null, { status: 405, headers })
      }

      let name = path
      if (path === '/_headers' || /\.(br|gz)$/.test(path) || !files.has(path)) {
        if (extname(path)) {
          headers.set('cache-control', 'no-store')
          headers.set('content-type', 'text/plain; charset=utf-8')
          return new Response('Not found\n', { status: 404, headers })
        }
        name = '/index.html'
      }

      let asset = files.get(name)
      headers.set('content-type', TYPES[extname(name)] ?? 'application/octet-stream')
      const accepted = (request.headers.get('accept-encoding') ?? '').split(',').map((part) => part.trim().split(';')[0])
      if (ENCODINGS.some(([, suffix]) => files.has(name + suffix))) headers.set('vary', 'Accept-Encoding')
      const encoding = ENCODINGS.find(([token, suffix]) => accepted.includes(token) && files.has(name + suffix))
      if (encoding) {
        asset = files.get(name + encoding[1])
        headers.set('content-encoding', encoding[0])
      } else {
        headers.set('accept-ranges', 'bytes')
      }

      const etag = `"${asset.etag}"`
      headers.set('etag', etag)
      if (request.headers.get('if-none-match')?.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag)) {
        return new Response(null, { status: 304, headers })
      }

      const range = encoding ? undefined : byteRange(request.headers.get('range'), asset.size)
      if (range === null) {
        headers.set('content-range', `bytes */${asset.size}`)
        return new Response(null, { status: 416, headers })
      }
      headers.set('content-length', String(range ? range.end - range.start + 1 : asset.size))
      if (range) headers.set('content-range', `bytes ${range.start}-${range.end}/${asset.size}`)
      const body = request.method === 'HEAD' ? null : Readable.toWeb(createReadStream(asset.file, range))
      return new Response(body, { status: range ? 206 : 200, headers })
    },
  }
}

async function readBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export function createSite(worker, root) {
  const env = { ASSETS: createAssets(root) }
  return createServer(async (incoming, outgoing) => {
    try {
      // Runflare's proxy ends TLS and also passes plain http through. Only the site's own name is
      // redirected, so a forged Host header cannot send anyone elsewhere.
      if (incoming.headers['x-forwarded-proto'] === 'http' && incoming.headers.host === SITE_HOST) {
        outgoing.writeHead(308, { location: `https://${SITE_HOST}/${incoming.url.replace(/^\/+/, '')}`, 'cache-control': 'no-store' }).end()
        return
      }
      const hasBody = incoming.method !== 'GET' && incoming.method !== 'HEAD'
      const body = hasBody ? await readBody(incoming) : undefined
      if (body === null) {
        outgoing.writeHead(413, { connection: 'close' }).end()
        return
      }
      const headers = new Headers()
      for (const [name, value] of Object.entries(incoming.headers)) if (typeof value === 'string') headers.set(name, value)
      // The fixed host keeps a forged Host header out of the handler; it only reads the path.
      const url = `http://site.internal/${incoming.url.replace(/^\/+/, '')}`
      const response = await worker.fetch(new Request(url, { method: incoming.method, headers, body }), env)
      outgoing.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing)
      else outgoing.end()
    } catch (error) {
      // A visitor leaving in the middle of a download is normal.
      if (error?.code !== 'ERR_STREAM_PREMATURE_CLOSE' && error?.code !== 'ECONNRESET') console.error('request_failed', error?.name, error?.code ?? '')
      if (!outgoing.headersSent) outgoing.writeHead(500)
      outgoing.end()
    }
  })
}
