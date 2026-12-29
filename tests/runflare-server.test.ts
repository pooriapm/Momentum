import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { request as httpRequest, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSite } from '../deploy/runflare/server.mjs'
import worker from '../workers/ops'

let root: string
let server: Server
let base: string

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'momentum-site-'))
  const site = join(root, 'site')
  mkdirSync(join(site, 'assets'), { recursive: true })
  writeFileSync(join(root, 'secret.txt'), 'secret')
  writeFileSync(join(site, '_headers'), '/*\n  Cache-Control: no-store\n  X-Frame-Options: DENY\n\n/assets/*\n  ! Cache-Control\n  Cache-Control: public, immutable\n')
  writeFileSync(join(site, 'index.html'), '<html>app</html>')
  writeFileSync(join(site, 'assets/app.js'), 'console.log(1)')
  writeFileSync(join(site, 'assets/app.js.gz'), gzipSync('console.log(1)'))
  writeFileSync(join(site, 'assets/clip.mp4'), '0123456789')
  server = createSite(worker, site)
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done) })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
  rmSync(root, { recursive: true, force: true })
})

/** fetch() tidies the path before sending; this sends it as written. */
function rawStatus(path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status?: number; location?: string; body: string }>((done, fail) => {
    const { port } = server.address() as AddressInfo
    httpRequest({ host: '127.0.0.1', port, path, headers }, (response) => {
      let body = ''
      response.on('data', (chunk) => { body += chunk })
      response.on('end', () => done({ status: response.statusCode, location: response.headers.location, body }))
    }).on('error', fail).end()
  })
}

describe('Runflare site server', () => {
  it('serves the app for page addresses and 404 for missing files', async () => {
    const page = await fetch(`${base}/fa/plan`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('app')
    expect(page.headers.get('x-frame-options')).toBe('DENY')
    expect((await fetch(`${base}/assets/old.js`)).status).toBe(404)
  })

  it('applies the narrower cache rule and answers repeat visits with 304', async () => {
    const first = await fetch(`${base}/assets/app.js`)
    expect(first.headers.get('cache-control')).toBe('public, immutable')
    expect(first.headers.get('content-encoding')).toBe('gzip')
    expect(await first.text()).toBe('console.log(1)')
    const again = await fetch(`${base}/assets/app.js`, { headers: { 'if-none-match': first.headers.get('etag')! } })
    expect(again.status).toBe(304)
  })

  it('sends byte ranges for video', async () => {
    const part = await fetch(`${base}/assets/clip.mp4`, { headers: { range: 'bytes=2-4' } })
    expect([part.status, part.headers.get('content-range'), await part.text()]).toEqual([206, 'bytes 2-4/10', '234'])
    expect(await (await fetch(`${base}/assets/clip.mp4`, { headers: { range: 'bytes=-3' } })).text()).toBe('789')
    expect((await fetch(`${base}/assets/clip.mp4`, { headers: { range: 'bytes=50-' } })).status).toBe(416)
  })

  it('never leaves the site folder or shows its own setup files', async () => {
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '//../secret.txt', '/_headers', '/assets/app.js.gz']) {
      const { body } = await rawStatus(path)
      expect(body, path).not.toMatch(/secret|Cache-Control/)
    }
    expect((await rawStatus('/%zz')).status).toBe(400)
  })

  it('moves plain http visits of the site to https, and only for its own name', async () => {
    const visit = (host: string, proto: string) => rawStatus('/fa/auth/sign-in?next=1', { host, 'x-forwarded-proto': proto })
    expect(await visit('momentumfit.ir', 'http')).toMatchObject({ status: 308, location: 'https://momentumfit.ir/fa/auth/sign-in?next=1' })
    expect((await visit('momentumfit.ir', 'https')).status).toBe(200)
    expect((await visit('evil.example', 'http')).status).toBe(200)
  })

  it('keeps the health check, the error intake and its size limit', async () => {
    expect(await (await fetch(`${base}/ops/health`)).json()).toMatchObject({ status: 'ok' })
    const post = (body: string) => fetch(`${base}/ops/client-errors`, { method: 'POST', body })
    expect((await post(JSON.stringify({ event: 'fatal_render', code: 'fatal_render', message: 'fatal_render' }))).status).toBe(204)
    expect((await post('x'.repeat(9_000))).status).toBe(413)
    expect((await post('x'.repeat(60_000))).status).toBe(413)
  })
})
