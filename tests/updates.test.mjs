import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { gzipSync } from 'node:zlib'

const worker = readFileSync('scripts/sw.js', 'utf8')
const scope = 'https://example.test/japan-rail-map/'
const url = (req) => new URL(req.url ?? req, scope).href
const hash = (body) => createHash('sha256').update(body).digest('hex')
const groups = {
  map: ['base', 'atlas', 'tile68_17', 'tile68_18', 'tile67_17', 'tile64_16'],
  東海: ['base', 'atlas', 'tile68_17', 'tile68_18'],
  近畿: ['base', 'atlas', 'tile68_17', 'tile67_17'],
  九州: ['base', 'atlas', 'tile64_16'],
  history: ['y2024'],
}

// Keep the human-readable beta version constant. A name correction alone
// must be observable even if release numbers and map files are unchanged.
function release(app = '初版', changes = {}) {
  const files = {}, catalog = {}, bodies = {}
  for (const group of ['map', 'history']) {
    for (const key of groups[group]) {
      const body = gzipSync(JSON.stringify({ key, revision: changes[key] || 1 }))
      const path = 'data/' + key + '.' + hash(body).slice(0, 12) + '.bin'
      catalog[key] = { url: path, bytes: body.length, group }
      bodies[path] = body
    }
  }
  for (const [path, text] of Object.entries({
    'index.html': '<script type="module" src="./src/app.js"></script>',
    'src/app.js': 'export { label } from "./passenger-names.js"',
    'src/passenger-names.js': 'export const label = ' + JSON.stringify(app),
    'catalog.json': JSON.stringify(catalog),
  })) {
    bodies[path] = Buffer.from(text)
    files[path] = { hash: hash(text), bytes: bodies[path].length }
  }
  const id = hash(JSON.stringify(files)).slice(0, 12)
  bodies['release.json'] = Buffer.from(JSON.stringify({ schema: 1, id, version: '0.1.0-beta', files, groups, catalog }))
  return { id, files, catalog, bodies }
}

// Use clone-on-read so repeated checks cannot consume the stored response.
function cacheStorage() {
  const stores = new Map()
  return {
    async open(name) {
      if (!stores.has(name)) {
        const entries = new Map()
        stores.set(name, {
          async match(key) { return entries.get(url(key))?.clone() },
          async put(key, response) { entries.set(url(key), response.clone()) },
          async keys() { return [...entries.keys()].map((k) => new Request(k)) },
          async delete(key) { return entries.delete(url(key)) },
        })
      }
      return stores.get(name)
    },
    async match(key) {
      for (const cache of stores.values()) {
        const response = await cache.match(key)
        if (response) return response
      }
    },
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
  }
}

async function browser(saved = []) {
  const initial = release()
  const caches = cacheStorage(), requests = []
  let server = initial, listeners
  async function fetch(req) {
    const { origin, pathname } = new URL(url(req))
    assert.ok((origin + pathname).startsWith(scope))
    const path = (origin + pathname).slice(scope.length)
    requests.push(path)
    if (!server) throw new TypeError('offline')
    const body = server.bodies[path]
    if (!body) return new Response(null, { status: 404 })
    return new Response(body)
  }
  function restart() {
    listeners = {}
    const self = {
      registration: { scope }, location: new URL('sw.js', scope),
      clients: { async claim() {}, async matchAll() { return [] } },
      async skipWaiting() {},
      addEventListener(type, fn) { listeners[type] = fn },
    }
    runInNewContext(worker, {
      self, caches, fetch, URL, Request, Response, Headers, AbortSignal, AbortController,
      crypto: webcrypto, TextEncoder, TextDecoder, setTimeout, clearTimeout, console,
    })
  }
  async function dispatch(type, event = {}) {
    const pending = []
    listeners[type]({ ...event, waitUntil(promise) { pending.push(promise) } })
    await Promise.all(pending)
  }
  async function message(type, id) {
    const replies = []
    const port = { postMessage(data) { replies.push(structuredClone(data)) } }
    await dispatch('message', { data: { type, id }, ports: [port] })
    const final = replies.filter((r) => r.status !== 'progress')
    assert.equal(final.length, 1, JSON.stringify(replies))
    return final[0]
  }
  async function read(path) {
    let response
    const request = new Request(url(path))
    await dispatch('fetch', { request, respondWith(r) { response = r } })
    const result = await response
    assert.ok(result?.ok, path)
    return Buffer.from(await result.arrayBuffer())
  }
  async function reinstall() {
    restart()
    await dispatch('install')
    await dispatch('activate')
  }
  await reinstall()
  for (const selection of saved) {
    for (const key of groups[selection]) {
      const file = initial.catalog[key]
      const c = await caches.open('tetsuro-data-' + file.group)
      await c.put(file.url, new Response(initial.bodies[file.url]))
    }
  }
  const regions = saved.filter((name) => name !== 'history')
  if (regions.length) {
    const map = await caches.open('tetsuro-data-map')
    await map.put('offline-regions.json', Response.json(regions))
  }
  requests.length = 0
  return {
    initial, requests, caches, restart, reinstall, read,
    serve(revision) { server = revision; requests.length = 0 },
    check: () => message('check'),
    apply: (id) => message('apply', id),
  }
}

async function legacyBrowser() {
  const app = await browser(['東海', 'history'])
  for (const key of await app.caches.keys())
    if (key.startsWith('tetsuro-releases-')) await app.caches.delete(key)
  const legacy = await app.caches.open('tetsuro-shell-123456789abc')
  for (const key of Object.keys(app.initial.files))
    await legacy.put(key, new Response(app.initial.bodies[key]))
  return app
}

test('旧プレビューから更新機能を導入するとき、保存データの補充や整理を行わない', async () => {
  const app = await legacyBrowser()
  const map = await app.caches.open('tetsuro-data-map')
  await map.delete(app.initial.catalog.tile68_17.url)
  await map.put('data/extra.123456789abc.bin', new Response('old'))
  const keys = async () => (await map.keys()).map((r) => r.url)
  const before = await keys()
  const next = release('更新対応版')
  app.serve(next)
  await app.reinstall()
  assert.deepEqual(await keys(), before)
  assert.ok(!app.requests.some((key) => key.endsWith('.bin')))
  assert.equal((await app.check()).status, 'current')
  assert.deepEqual(await app.read('src/passenger-names.js'), next.bodies['src/passenger-names.js'])
})

test('旧プレビューと地図の版が違う場合も新UIで承認するまで地域と年代の地図は旧版を維持', async () => {
  const app = await legacyBrowser()
  const next = release('更新対応版', { atlas: 2, y2024: 2 })
  app.serve(next)
  await app.reinstall()
  const update = await app.check()
  assert.equal(update.status, 'available')
  assert.equal(update.map, true)
  assert.ok(!app.requests.some((key) => key.endsWith('.bin')))
  app.serve(null)
  app.restart()
  for (const path of ['catalog.json', app.initial.catalog.atlas.url, app.initial.catalog.y2024.url])
    assert.deepEqual(await app.read(path), app.initial.bodies[path])
  assert.deepEqual(await app.read('src/passenger-names.js'), next.bodies['src/passenger-names.js'])
  app.serve(next)
  assert.equal((await app.apply(update.id)).status, 'updated')
  app.serve(null)
  for (const path of ['catalog.json', next.catalog.atlas.url, next.catalog.y2024.url])
    assert.deepEqual(await app.read(path), next.bodies[path])
})

test('表示名のみの修正も通知し、後回しにした間は通信なしで旧版を使える', async () => {
  const app = await browser(['東海'])
  assert.equal((await app.check()).status, 'current')
  const next = release('つくばエクスプレス')
  app.serve(next)
  const update = await app.check()
  assert.equal(update.status, 'available')
  assert.equal(update.id, next.id)
  assert.equal(update.names, true)
  assert.equal(update.map, false)
  assert.equal(update.bytes, next.files['src/passenger-names.js'].bytes)
  assert.deepEqual(app.requests, ['release.json'])
  app.serve(null)
  app.restart()
  assert.deepEqual(await app.read('src/passenger-names.js'), app.initial.bodies['src/passenger-names.js'])
  assert.deepEqual(app.requests, [])
  app.serve(next)
  assert.equal((await app.apply(next.id)).status, 'updated')
  assert.deepEqual(app.requests, ['release.json', 'src/passenger-names.js'])
  assert.equal((await app.check()).status, 'current')
  app.serve(null)
  app.restart()
  assert.deepEqual(await app.read('src/passenger-names.js'), next.bodies['src/passenger-names.js'])
})

test('保存した地方と年代だけを更新し、共通タイルを重複取得しない', async () => {
  const app = await browser(['東海', '近畿', 'history'])
  const next = release('初版', { atlas: 2, tile68_17: 2, tile64_16: 2, y2024: 2 })
  app.serve(next)
  const update = await app.check()
  assert.equal(update.status, 'available')
  assert.deepEqual(app.requests, ['release.json'])
  const expected = ['atlas', 'tile68_17', 'y2024'].map((key) => next.catalog[key].url)
  assert.equal(update.map, true)
  assert.equal(update.names, false)
  assert.equal(update.bytes, expected.reduce((n, path) => n + next.bodies[path].length, next.files['catalog.json'].bytes))
  assert.equal((await app.apply(update.id)).status, 'updated')
  assert.deepEqual(app.requests.filter((path) => path.endsWith('.bin')).sort(), expected.sort())
  const map = await app.caches.open('tetsuro-data-map')
  assert.deepEqual(await (await map.match('offline-regions.json')).json(), ['東海', '近畿'])
  app.serve(null)
  app.restart()
  for (const key of new Set([...groups.東海, ...groups.近畿, ...groups.history])) {
    const path = next.catalog[key].url
    assert.deepEqual(await app.read(path), next.bodies[path])
  }
  assert.deepEqual(await app.read('catalog.json'), next.bodies['catalog.json'])
  assert.deepEqual(app.requests, [])
})

test('地図を保存していない端末は更新しても全国版や過去版をダウンロードしない', async () => {
  const app = await browser()
  const next = release('新表示', { atlas: 2, y2024: 2 })
  app.serve(next)
  const update = await app.check()
  assert.equal((await app.apply(update.id)).status, 'updated')
  assert.ok(!app.requests.some((path) => path.endsWith('.bin')))
})

test('同サイズでも破損したデータは採用せず、旧版と乗車用地図を保持したまま再試行できる', async () => {
  const app = await browser(['東海', 'history'])
  const next = release('修正版', { atlas: 2, tile68_17: 2, y2024: 2 })
  const path = next.catalog.y2024.url
  const bad = Buffer.from(next.bodies[path])
  bad[bad.length - 1] ^= 1
  app.serve({ ...next, bodies: { ...next.bodies, [path]: bad } })
  const update = await app.check()
  assert.equal((await app.apply(update.id)).status, 'error')
  app.serve(null)
  app.restart()
  const old = app.initial
  for (const key of ['index.html', 'src/passenger-names.js', 'catalog.json', old.catalog.atlas.url, old.catalog.y2024.url])
    assert.deepEqual(await app.read(key), old.bodies[key])
  assert.deepEqual(app.requests, [])
  app.serve(next)
  assert.equal((await app.apply(update.id)).status, 'updated')
  app.serve(null)
  assert.deepEqual(await app.read(path), next.bodies[path])
})

test('通知から適用までに配信版が変わった場合は、別の版を無断で適用しない', async () => {
  const app = await browser(['東海'])
  app.serve(release('第2版'))
  const update = await app.check()
  const newer = release('第3版')
  app.serve(newer)
  assert.equal((await app.apply(update.id)).status, 'error')
  assert.deepEqual(await app.read('src/passenger-names.js'), app.initial.bodies['src/passenger-names.js'])
  assert.equal((await app.check()).id, newer.id)
  assert.equal((await app.apply(newer.id)).status, 'updated')
})

test('更新を見送った後にワーカーが再インストールされても未承認の版に切り替わらない', async () => {
  const app = await browser(['東海'])
  const next = release('新版', { atlas: 2 })
  app.serve(next)
  assert.equal((await app.check()).status, 'available')
  await app.reinstall()
  const old = app.initial
  for (const key of ['src/passenger-names.js', 'catalog.json', old.catalog.atlas.url])
    assert.deepEqual(await app.read(key), old.bodies[key])
  assert.deepEqual(app.requests, ['release.json'])
  assert.equal((await app.check()).id, next.id)
})

test('更新されたアプリ本体のハッシュが異なる場合は版を確定せず再取得できる', async () => {
  const app = await browser(['東海'])
  const next = release('新版', { atlas: 2 })
  const path = 'src/passenger-names.js'
  const corrupt = Buffer.alloc(next.files[path].bytes)
  app.serve({ ...next, bodies: { ...next.bodies, [path]: corrupt } })
  assert.equal((await app.apply((await app.check()).id)).status, 'error')
  assert.ok(!app.requests.some((p) => p.endsWith('.bin')))
  app.serve(null)
  app.restart()
  assert.deepEqual(await app.read(path), app.initial.bodies[path])
  assert.deepEqual(await app.read('catalog.json'), app.initial.bodies['catalog.json'])
  app.serve(next)
  assert.equal((await app.apply(next.id)).status, 'updated')
  app.serve(null)
  assert.deepEqual(await app.read(path), next.bodies[path])
})
