// Offline: everything is served from the cache, then updated in the background on each launch.
// The new page only replaces the old one once all its files are cached: never a blank screen.
// CouchDB (/db) is never intercepted.
const CACHE = 'app'

async function update() {
  const page = await fetch('/', { cache: 'no-cache' })
  // Fails the install: the previous version and its cache stay in place
  if (!page.ok) throw new Error(`Page unavailable (${page.status})`)
  const files = ['/favicon.svg', '/manifest.webmanifest', ...new Set((await page.clone().text()).match(/\/assets\/[^"']+/g))]
  const cache = await caches.open(CACHE)
  await cache.addAll(files)
  await cache.put('/', page)
  // Remove files from previous versions
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname
    if (path !== '/' && !files.includes(path)) await cache.delete(request)
  }
}

// Remove caches with another name (e.g. the former "caisse" cache)
async function removeOtherCaches() {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name)
}

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(update())
})
self.addEventListener('activate', (e) => e.waitUntil(removeOtherCaches().then(() => self.clients.claim())))

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/db/')) return

  const navigation = e.request.mode === 'navigate'
  if (navigation) e.waitUntil(update().catch(() => {}))
  e.respondWith(caches.match(navigation ? '/' : e.request).then((cached) => cached || fetch(e.request)))
})
