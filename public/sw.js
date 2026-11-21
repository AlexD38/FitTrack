const CACHE = 'fittrack-v3'
const ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/pwa-192.svg', '/pwa-512.svg']
const DEV_PATHS = ['/@vite', '/@react-refresh', '/@id/', '/@fs/', '/src/', '/node_modules/']

const isLocalHost =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname === '[::1]' ||
  self.location.hostname.endsWith('.local')

// Leftover workers from a previous build poison Vite HMR on localhost — self-destruct.
if (isLocalHost) {
  self.addEventListener('install', (event) => {
    event.waitUntil(self.skipWaiting())
  })
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keys = await caches.keys()
        await Promise.all(keys.map((k) => caches.delete(k)))
        await self.registration.unregister()
        const clients = await self.clients.matchAll({ type: 'window' })
        for (const client of clients) {
          if ('navigate' in client) client.navigate(client.url)
        }
      })(),
    )
  })
} else {
  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
    )
  })

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()),
    )
  })

  // Network first so a new deploy always wins; cache is only the offline fallback.
  self.addEventListener('fetch', (event) => {
    const { request } = event
    if (request.method !== 'GET') return
    const url = new URL(request.url)
    if (url.origin !== self.location.origin) return
    if (DEV_PATHS.some((p) => url.pathname.startsWith(p))) return

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, clone))
          }
          return response
        })
        .catch(() =>
          caches.match(request).then(
            (cached) =>
              cached || (request.mode === 'navigate' ? caches.match('/index.html') : undefined),
          ),
        ),
    )
  })
}
