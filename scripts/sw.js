// Cache the app under its content ID. The stable state key is the one
// atomic pointer to a verified shell, independent of the user's map packs.
const scope = self.registration.scope
const url = (path) => new URL(path, scope).href
const stateName = 'tetsuro-releases-' + scope
const shellName = (id) => stateName + '-' + id
const dataName = (group) => 'tetsuro-data-' + group
const releaseKey = url('release.json')
const regionKey = url('offline-regions.json')
let queue = Promise.resolve()
function lock(work, optional = false) {
  if (self.navigator?.locks) {
    if (optional) return self.navigator.locks.request('tetsuro-offline', { ifAvailable: true },
      (held) => held ? work() : undefined)
    return self.navigator.locks.request('tetsuro-offline', work)
  }
  const result = queue.then(work)
  queue = result.catch(() => {})
  return result
}

async function active() {
  const stored = await (await caches.open(stateName)).match(releaseKey)
  return stored?.json ? stored.json() : null
}
async function download(path, signal = AbortSignal.timeout(45000)) {
  const address = url(path)
  if (!address.startsWith(scope)) throw Error('scope')
  const response = await fetch(address, { cache: 'no-store', signal })
  if (!response.ok) throw Error('network')
  return response
}
async function latest(signal) {
  const next = await (await download('release.json', signal)).json()
  if (next.schema !== 1 || !/^[a-f0-9]{12}$/.test(next.id) ||
      !next.files?.['index.html'] || !next.files['catalog.json'] || !next.catalog || !next.groups)
    throw Error('metadata')
  return next
}
async function digest(bytes) {
  const parts = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(parts, (v) => v.toString(16).padStart(2, '0')).join('')
}

async function verified(path, file, signal) {
  const response = await download(path, signal)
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

async function planShell(current, next) {
  const previous = await caches.open(shellName(current.id))
  const reuse = new Set((await previous.keys()).map((r) => r.url))
  const shell = Object.entries(next.files).map(([path, file]) => ({
    path, file, cached: reuse.has(url(path)) && current.files[path]?.hash === file.hash,
  }))
  return { previous, shell, packs: [], prune: [] }
}
async function plan(current, next) {
  const { previous, shell } = await planShell(current, next)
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
      change.signal?.throwIfAborted()
      const response = cached ? await change.previous.match(url(path))
        : path === 'catalog.json' && change.catalogBody ? Response.json(change.catalogBody)
        : await verified(path, file, change.signal)
      await staged.put(url(path), response)
      progress(++done, total)
    }
    for (const { path, file, cache } of change.packs) {
      await cache.put(url(path), await verified(path, file))
      added.push({ cache, path })
      progress(++done, total)
    }
    change.signal?.throwIfAborted()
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

// Guide corrections and saved offline packs are still user-controlled.
// Keep these modules API-compatible with the app while an update is deferred.
const guideFile = /^src\/(passenger-names|branding|line-colors|official-data|kintetsu|jr-km|services-(east|west|jr)|track-limits|transfers)\.js$/
async function hasPacks(group) {
  const cache = await caches.open(dataName(group))
  return (await cache.keys()).some((r) => r.url.startsWith(url('data/')))
}
async function launchVersion(current, latest) {
  const files = { ...latest.files }
  const next = { ...latest, files }
  let deferred = false
  for (const path of Object.keys(files)) {
    if (guideFile.test(path) && current.files[path] && files[path].hash !== current.files[path].hash) {
      files[path] = current.files[path]
      deferred = true
    }
  }
  if (files['catalog.json'].hash !== current.files['catalog.json'].hash) {
    // Unsaved groups must use live URLs: old content-addressed files may
    // no longer be on the server. Never fetch a .bin as part of this step.
    const keepMap = await hasPacks('map')
    const keepHistory = await hasPacks('history')
    if (keepMap || keepHistory) {
      const catalog = {}
      for (const [group, keep] of [['map', keepMap], ['history', keepHistory]]) {
        const source = keep ? current : latest
        for (const [key, entry] of Object.entries(source.catalog))
          if (entry.group === group) catalog[key] = entry
      }
      const same = (other) => Object.keys(catalog).length === Object.keys(other).length &&
        Object.keys(catalog).every((key) => catalog[key].url === other[key]?.url)
      if (!same(latest.catalog)) {
        deferred = true
        next.catalog = catalog
        next.groups = { ...(keepMap ? current : latest).groups, history: (keepHistory ? current : latest).groups.history }
        if (same(current.catalog)) files['catalog.json'] = current.files['catalog.json']
        else {
          const bytes = new TextEncoder().encode(JSON.stringify(catalog))
          files['catalog.json'] = { bytes: bytes.byteLength, hash: await digest(bytes) }
        }
      }
    }
  }
  if (!deferred) return next
  if (current.files['sources.txt']) files['sources.txt'] = current.files['sources.txt']
  if (current.version === next.version && current.workerHash === next.workerHash &&
      Object.keys(current.files).length === Object.keys(files).length &&
      Object.entries(files).every(([key, value]) => current.files[key]?.hash === value.hash)) return current
  // A mixed app/data snapshot must not impersonate the full release.
  const identity = JSON.stringify([next.version, next.workerHash, files])
  next.id = (await digest(new TextEncoder().encode(identity))).slice(0, 12)
  return next
}

let launching, justChecked
async function refreshOnLaunch() {
  justChecked = null
  if (self.navigator?.onLine === false) return
  const before = await active()
  if (!before) return
  const remote = await latest(AbortSignal.timeout(3500))
  if (remote.id !== before.id) {
    // Do not strand startup behind a long-running download in another tab.
    await lock(async () => {
      const current = await active()
      if (current?.id !== before.id) return
      const next = await launchVersion(current, remote)
      if (next.id === current.id) return
      const change = await planShell(current, next)
      if (next.catalog !== remote.catalog) change.catalogBody = next.catalog
      change.signal = AbortSignal.timeout(12000)
      await install(next, change)
    }, true)
  }
  justChecked = { remote, time: Date.now() }
}
function launch() {
  // Failed checks or incomplete downloads leave the last good version live.
  launching ??= refreshOnLaunch().catch(() => {}).finally(() => { launching = null })
  return launching
}
function isHome(address) {
  const location = new URL(address)
  return address.startsWith(scope) && (location.pathname === new URL(scope).pathname ||
    location.pathname === new URL('index.html', scope).pathname)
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
  if (!await active()) await bootstrap(await latest())
  await self.skipWaiting()
})))
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  // One migration from the manual-only worker. Its first navigation may
  // already have returned the old HTML before this worker was installed.
  const old = await active()
  const migrate = old && !old.workerHash
  if (migrate) await launch()
  await self.clients.claim()
  if (migrate && (await active())?.workerHash) {
    const pages = (await self.clients.matchAll({ type: 'window' })).filter((c) => isHome(c.url))
    if (pages.length === 1 && pages[0].focused && pages[0].visibilityState === 'visible') {
      const target = new URL(pages[0].url)
      // A same-document fragment jump would leave the old scripts running.
      if (target.hash) target.searchParams.set('_rail_migrate', '1')
      pages[0].navigate(target.href).catch(() => {})
    }
  }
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
  const next = data.type === 'check' && data.startup && justChecked && Date.now() - justChecked.time < 15000
    ? justChecked.remote : await latest()
  if (next.id === current.id) return { status: 'current', id: current.id }
  const change = await plan(current, next)
  if (data.type === 'check') {
    const changed = change.shell.filter((e) => !e.cached).map((e) => e.path)
    return {
      status: 'available', id: next.id, bytes: change.bytes, version: next.version,
      map: changed.includes('catalog.json') || !!change.packs.length,
      names: changed.some((p) => guideFile.test(p)),
      app: current.workerHash !== next.workerHash || changed.some((p) =>
        p !== 'catalog.json' && p !== 'sources.txt' && !guideFile.test(p)),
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
  const opening = req.mode === 'navigate' && isHome(req.url)
  const key = opening ? url('index.html') : req.url
  event.respondWith((async () => {
    if (opening) await launch()
    if (key.startsWith(url('data/'))) return (await caches.match(key)) || fetch(req)
    const current = await active()
    const shell = await caches.open(shellName(current?.id))
    return (await shell.match(key)) || fetch(req)
  })())
})
