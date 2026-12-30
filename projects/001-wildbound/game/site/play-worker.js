// Compiled with the exact inventory for a single game build.
const PREFIX = 'wildbound-play:' + encodeURIComponent(self.registration.scope) + ':'
const CACHE = PREFIX + BUILD
const home = new URL('index.html', self.registration.scope).href
const urls = new Map(
  Object.entries(INVENTORY).map(([path, digest]) => [new URL(path, self.registration.scope).href, digest])
)
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      // Do not make a half-uploaded build available, even if a CDN returns 200.
      const pairs = [...urls]
      for (let i = 0; i < pairs.length; i += 5)
        await Promise.all(
          pairs.slice(i, i + 5).map(async ([url, digest]) => {
            const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' })
            if (!res.ok || res.redirected) throw Error('Incomplete release')
            const hash = await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer())
            const hex = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
            if (hex !== digest) throw Error('Mixed release')
            await cache.put(url, res)
          })
        )
    })()
  )
)
self.addEventListener('message', (event) => {
  if (event.data === 'VERSION') event.source?.postMessage({ kind: 'READY', version: VERSION })
  if (event.data === 'APPLY')
    event.waitUntil(
      (async () => {
        const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        if (tabs.some((t) => t.url.startsWith(self.registration.scope) && t.id !== event.source?.id)) {
          event.source?.postMessage({ kind: 'BUSY' })
          return
        }
        await self.skipWaiting()
      })()
    )
})
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const key of await caches.keys())
        if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key)
    })()
  )
)
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (!url.href.startsWith(self.registration.scope)) return
  const path = url.origin + url.pathname
  const key = path === self.registration.scope ? home : path
  if (!urls.has(key)) return
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(key))
      .then((hit) => hit || fetch(request))
  )
})
