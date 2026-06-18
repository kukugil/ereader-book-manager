const CACHE_NAME = 'ereader-v2'

self.addEventListener('install', (event) => {
  // Purge old cache
  event.waitUntil(
    caches.keys().then(names => Promise.all(names.map(n => caches.delete(n))))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)

  // 不缓存 API 请求
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/dl/')) {
    return
  }

  // Network-first: always try server, fall back to cache
  event.respondWith(
    fetch(event.request).then((response) => {
      if (response.ok) {
        const clone = response.clone()
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone)
        })
      }
      return response
    }).catch(() => caches.match(event.request))
  )
})
