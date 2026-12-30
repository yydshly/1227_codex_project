import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
import { readFileSync, createReadStream, readdirSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, extname, relative } from 'node:path'
import { db, expire, publicDir } from './db.mjs'

const { PORT = '8080', HOST = '127.0.0.1', PUBLIC_ORIGIN = '', TRUST_PROXY = '0' } = process.env
const origin = PUBLIC_ORIGIN ? new URL(PUBLIC_ORIGIN).origin : ''
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}
const files = new Map()
for (const d of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
  const mime = types[extname(d.name)]
  if (!mime || !d.isFile() || d.isSymbolicLink()) continue
  const file = join(d.parentPath, d.name),
    url = '/' + relative(publicDir, file).replaceAll('\\', '/')
  if (url.includes('/.')) continue
  const size = statSync(file).size
  const bytes = readFileSync(file)
  const tag = '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 28) + '"'
  const compressed =
    size > 1000 && /\.(html|js|json|css|svg|txt)$/.test(url) ? gzipSync(bytes, { level: 8 }) : null
  files.set(url, { file, mime, size, tag, compressed })
}
const info = JSON.parse(readFileSync(join(publicDir, 'version.json'), 'utf8'))
const byKey = db.prepare('SELECT reference,version,category,scene,message FROM letters WHERE request=?')
const insert = db.prepare(
  'INSERT INTO letters (reference,request,created,version,category,scene,message) VALUES(?,?,?,?,?,?,?)'
)
expire()
setInterval(expire, 6 * 60 * 60 * 1000).unref()
const limits = new Map()
const ten = 600000
function prune() {
  const now = Date.now()
  for (const [k, v] of limits) if (v.until <= now) limits.delete(k)
}
setInterval(prune, 60000).unref()
function limited(client) {
  const now = Date.now()
  if (limits.size > 10000) prune()
  if (!limits.has(client) && limits.size > 10000) return true
  let l = limits.get(client)
  if (!l || l.until <= now) {
    l = { until: now + ten, n: 0 }
    limits.set(client, l)
  }
  return ++l.n > 6
}
function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(payload))
}
function err(res, n) {
  json(res, n, { error: n })
}
async function receive(req, res) {
  const h = req.headers
  if (req.method !== 'POST') return err(res, 405)
  let from
  try {
    from = new URL(h.origin)
  } catch {
    return err(res, 403)
  }
  if (
    (origin ? from.origin !== origin : from.host !== h.host) ||
    !['https:', 'http:'].includes(from.protocol) ||
    h['x-wildbound'] !== 'feedback' ||
    (h['sec-fetch-site'] && !['same-origin', 'none'].includes(h['sec-fetch-site']))
  )
    return err(res, 403)
  if (h['content-type']?.split(';')[0].trim() !== 'application/json') return err(res, 415)
  if (Number(h['content-length']) > 8192) return err(res, 413)
  let len = 0,
    parts = []
  for await (const buf of req) {
    len += buf.length
    if (len > 8192) return err(res, 413)
    parts.push(buf)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(parts).toString())
  } catch {
    return err(res, 400)
  }
  if (!body || typeof body !== 'object') return err(res, 422)
  const { key, category, scene, version, consent } = body
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (
    consent !== true ||
    body.address ||
    typeof key !== 'string' ||
    !/^[0-9a-f]{32}$/.test(key) ||
    typeof version !== 'string' ||
    !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version) ||
    !['bug', 'idea', 'feeling', 'other'].includes(category) ||
    !['plain', 'delta', 'migration', 'save', 'web', 'other'].includes(scene) ||
    message.length < 5 ||
    message.length > 1000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message)
  )
    return err(res, 422)
  const old = byKey.get(key)
  if (old) {
    if (
      old.message !== message ||
      old.category !== category ||
      old.scene !== scene ||
      old.version !== version
    )
      return err(res, 409)
    return json(res, 200, { reference: old.reference })
  }
  const client =
    TRUST_PROXY === '1' && h['x-forwarded-for']
      ? h['x-forwarded-for'].split(',').at(-1).trim()
      : req.socket.remoteAddress
  if (limited(client)) {
    res.setHeader('Retry-After', '600')
    return err(res, 429)
  }
  const reference = 'WD-' + randomBytes(6).toString('hex').toUpperCase()
  insert.run(reference, key, new Date().toISOString(), version, category, scene, message)
  json(res, 201, { reference })
}
async function handle(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  )
  let url
  try {
    url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  } catch {
    return err(res, 400)
  }
  if (url === '/api/feedback') return receive(req, res)
  if (!['GET', 'HEAD'].includes(req.method)) return err(res, 405)
  if (url === '/healthz') {
    db.prepare('SELECT 1').get()
    return json(res, 200, { ok: true, version: info.version, build: info.build })
  }
  if (url === '/play') {
    res.writeHead(308, { Location: '/play/' })
    return res.end()
  }
  if (url.endsWith('/')) url += 'index.html'
  const item = files.get(url)
  if (!item) return err(res, 404)
  const { mime, size, file, tag, compressed } = item
  const gz = compressed && !req.headers.range && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  const etag = gz ? 'W/' + tag : tag
  res.setHeader(
    'Cache-Control',
    /\/assets\/index-[A-Za-z0-9_-]+\./.test(url) ? 'public, max-age=31536000, immutable' : 'no-cache'
  )
  res.setHeader('Content-Type', mime)
  if (compressed) res.setHeader('Vary', 'Accept-Encoding')
  res.setHeader('ETag', etag)
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304)
    return res.end()
  }
  if (gz) {
    res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Length': compressed.length })
    return res.end(req.method === 'HEAD' ? undefined : compressed)
  }
  let start = 0,
    end = size - 1
  res.setHeader('Accept-Ranges', 'bytes')
  if (req.headers.range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
    if (m?.[1]) {
      start = Number(m[1])
      if (m[2]) end = Math.min(Number(m[2]), end)
    } else if (m?.[2]) start = Math.max(0, size - Number(m[2]))
    if (!m || (!m[1] && !m[2]) || start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size })
      return res.end()
    }
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
    res.statusCode = 206
  }
  res.setHeader('Content-Length', end - start + 1)
  if (req.method === 'HEAD' || !size) return res.end()
  const stream = createReadStream(file, { start, end })
  stream.on('error', () => res.destroy())
  res.once('close', () => stream.destroy())
  stream.pipe(res)
}
const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
  handle(req, res).catch((e) => {
    console.error('Request failed', e.code || 'internal')
    if (!res.headersSent) err(res, 503)
    else res.destroy()
  })
})
server.listen(Number(PORT), HOST, () =>
  console.log('Wildbound ' + info.version + ' http://' + HOST + ':' + server.address().port)
)
function stop() {
  server.close(() => {
    db.close()
    process.exit(0)
  })
  server.closeIdleConnections()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
