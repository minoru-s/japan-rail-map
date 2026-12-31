const version = '__VERSION__',
  shell = 'tetsuro-shell-' + version
const scope = self.registration.scope
const assets = '__SHELL_FILES__'
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(shell)
      await cache.addAll(assets.map((u) => new Request(new URL(u, scope), { cache: 'reload' })))
      // Let an active session finish using its matching catalog before replacing it.
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const k of await caches.keys())
        if (k.startsWith('tetsuro-shell-') && k !== shell) await caches.delete(k)
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return
  const url = new URL(req.url)
  const home = new URL('index.html', scope)
  const isHome = url.pathname === new URL(scope).pathname || url.pathname === home.pathname
  const key = req.mode === 'navigate' && isHome ? home.href : url.href
  event.respondWith(
    (async () => {
      const cache = await caches.open(shell)
      const stored = (await cache.match(key)) || (await caches.match(key))
      return stored || fetch(req)
    })(),
  )
})
