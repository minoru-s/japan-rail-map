// The worker is a stable loader. Browser-driven worker replacement must never
// decide when to switch the application or the user's saved maps.
const scope = self.registration.scope
const url = (path) => new URL(path, scope).href
const stateName = 'tetsuro-releases-' + scope
const shellName = (id) => stateName + '-' + id
const dataName = (group) => 'tetsuro-data-' + group
const releaseKey = url('release.json')
const regionKey = url('offline-regions.json')
const lock = (work) => self.navigator?.locks
  ? self.navigator.locks.request('tetsuro-offline', work) : work()

async function active() {
  const stored = await (await caches.open(stateName)).match(releaseKey)
  return stored?.json ? stored.json() : null
}
async function download(path) {
  const address = url(path)
  if (!address.startsWith(scope)) throw Error('scope')
  const response = await fetch(address, { cache: 'no-store', signal: AbortSignal.timeout(45000) })
  if (!response.ok) throw Error('network')
  return response
}
async function latest() {
  const next = await (await download('release.json')).json()
  if (next.schema !== 1 || !/^[a-f0-9]{12}$/.test(next.id) ||
      !next.files?.['index.html'] || !next.files['catalog.json'] || !next.catalog || !next.groups)
    throw Error('metadata')
  return next
}
async function digest(bytes) {
  const parts = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(parts, (v) => v.toString(16).padStart(2, '0')).join('')
}

async function verified(path, file) {
  const response = await download(path)
  const bytes = await response.clone().arrayBuffer()
  const hash = await digest(bytes)
  if (path === 'index.html' && hash !== file.hash && file.uiHash) {
    // The host may add tags in the head/footer. Verify the application
    // markup separately and keep the complete host-provided response.
    const html = new TextDecoder().decode(bytes)
    const start = html.indexOf('<canvas')
    const end = html.lastIndexOf('src="./src/app.js"></script>')
    if (start < 0 || end < start || !html.includes('</html>') ||
        await digest(new TextEncoder().encode(html.slice(start, end))) !== file.uiHash)
      throw Error('mismatch')
  } else {
    if (bytes.byteLength !== file.bytes) throw Error('incomplete')
    if (file.hash ? hash !== file.hash : hash.slice(0, 12) !== path.split('.')[1]) throw Error('mismatch')
  }
  if (response.redirected && path === 'index.html')
    return new Response(bytes, { headers: response.headers })
  return response
}

async function plan(current, next) {
  const previous = await caches.open(shellName(current.id))
  const reuse = new Set((await previous.keys()).map((r) => r.url))
  const shell = Object.entries(next.files).map(([path, file]) => ({
    path, file, cached: reuse.has(url(path)) && current.files[path]?.hash === file.hash,
  }))
  const packs = []
  const prune = []
  for (const group of ['map', 'history']) {
    const cache = await caches.open(dataName(group))
    const existing = new Set((await cache.keys()).map((r) => r.url).filter((u) => u.startsWith(url('data/'))))
    const saved = group === 'map' && await cache.match(regionKey)
    const groups = saved ? await saved.json() : existing.size ? [group] : []
    const required = new Set(groups.flatMap((g) => {
      if (!Array.isArray(next.groups[g])) throw Error('region')
      return next.groups[g]
    }))
    for (const key of required) {
      const file = next.catalog[key]
      if (file.group !== group || !/^data\/[a-z0-9_]+\.[a-f0-9]{12}\.bin$/.test(file.url))
        throw Error('catalog')
      if (!existing.delete(url(file.url))) packs.push({ path: file.url, file, cache })
    }
    for (const address of existing) prune.push({ address, cache })
  }
  const bytes = [...shell.filter((e) => !e.cached), ...packs].reduce((n, item) => n + item.file.bytes, 0)
  return { previous, shell, packs, prune, bytes }
}

// A complete shell is staged separately. Data URLs are immutable and include
// their digest, so old and new versions safely coexist until the single commit.
async function install(next, change, progress = () => {}) {
  const name = shellName(next.id)
  const staged = await caches.open(name)
  const added = []
  const total = change.shell.length + change.packs.length
  let done = 0
  try {
    for (const { path, file, cached } of change.shell) {
      const response = cached ? await change.previous.match(url(path)) : await verified(path, file)
      await staged.put(url(path), response)
      progress(++done, total)
    }
    for (const { path, file, cache } of change.packs) {
      await cache.put(url(path), await verified(path, file))
      added.push({ cache, path })
      progress(++done, total)
    }
    await (await caches.open(stateName)).put(releaseKey, Response.json(next))
  } catch (error) {
    await Promise.allSettled([caches.delete(name), ...added.map((x) => x.cache.delete(url(x.path)))])
    throw error
  }
  // Cleanup is best effort. A cleanup error cannot roll back a committed update.
  await Promise.allSettled(change.prune.map((x) => x.cache.delete(x.address)))
  for (const key of await caches.keys().catch(() => [])) {
    if (key !== name && key.startsWith(stateName + '-')) await caches.delete(key).catch(() => {})
  }
}

// Older previews have no update UI. Install the UI once, without touching
// any saved pack. If the catalog changed, pin the old catalog alongside
// the new shell until the user approves the actual data migration.
const legacyShell = /^tetsuro-shell-[a-f0-9]{12}$/
async function bootstrap(next) {
  let previous
  for (const key of (await caches.keys()).reverse()) {
    if (!legacyShell.test(key)) continue
    const cache = await caches.open(key)
    const response = await cache.match(url('catalog.json'))
    if (!response || !await cache.match(url('index.html'))) continue
    const bytes = await response.arrayBuffer()
    const hash = await digest(bytes)
    if (hash !== next.files['catalog.json'].hash) {
      previous = cache
      next.catalog = JSON.parse(new TextDecoder().decode(bytes))
      next.files['catalog.json'] = { hash, bytes: bytes.byteLength }
      next.id = (await digest(new TextEncoder().encode(next.id + hash))).slice(0, 12)
    }
    break
  }
  const shell = Object.entries(next.files).map(([path, file]) => ({
    path, file, cached: !!previous && path === 'catalog.json',
  }))
  await install(next, { shell, previous, packs: [], prune: [] })
}

self.addEventListener('install', (event) => event.waitUntil(lock(async () => {
  if (await active()) return
  await bootstrap(await latest())
})))
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  await self.clients.claim()
  // Legacy caches can still serve the old tab during installation.
  for (const key of await caches.keys()) {
    if (legacyShell.test(key)) {
      const old = await caches.open(key)
      if (await old.match(url('index.html'))) await caches.delete(key).catch(() => {})
    }
  }
})()))

async function update(data, send) {
  const current = await active()
  if (!current) throw Error('missing')
  if (data.type === 'version') return { status: 'version', id: current.id, version: current.version }
  const next = await latest()
  if (next.id === current.id) return { status: 'current', id: current.id }
  const change = await plan(current, next)
  if (data.type === 'check') {
    const changed = change.shell.filter((e) => !e.cached).map((e) => e.path)
    return {
      status: 'available', id: next.id, bytes: change.bytes, version: next.version,
      map: changed.includes('catalog.json') || !!change.packs.length,
      names: changed.some((p) => /\/(passenger-names|official-data|branding|line-colors|services-data)\.js$/.test(p)),
      app: changed.some((p) => p !== 'catalog.json' && p !== 'sources.txt'),
    }
  }
  if (next.id !== data.id || (data.bytes != null && change.bytes > data.bytes)) throw Error('changed')
  await install(next, change, (done, total) => send({ status: 'progress', done, total }))
  return { status: 'updated', id: next.id }
}

let busy = false
self.addEventListener('message', (event) => {
  const port = event.ports[0]
  if (!port || !['version', 'check', 'apply'].includes(event.data?.type)) return
  const send = (data) => port.postMessage(data)
  async function run() {
    if (busy) return send({ status: 'error', reason: 'busy' })
    busy = true
    try {
      send(await update(event.data, send))
    } catch (error) {
      send({ status: 'error', reason: error.name === 'QuotaExceededError' ? 'quota' : error.message })
    } finally {
      busy = false
    }
  }
  event.waitUntil(event.data.type === 'apply' ? lock(run) : run())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(scope) || req.url === releaseKey) return
  const home = url('index.html')
  const path = new URL(req.url).pathname
  const atHome = path === new URL(scope).pathname || path === new URL(home).pathname
  const key = req.mode === 'navigate' && atHome ? home : req.url
  event.respondWith((async () => {
    if (key.startsWith(url('data/'))) return (await caches.match(key)) || fetch(req)
    const current = await active()
    const shell = await caches.open(shellName(current?.id))
    return (await shell.match(key)) || fetch(req)
  })())
})
