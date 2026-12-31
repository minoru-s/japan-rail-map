import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { setTimeout as timeout } from 'node:timers'
import { regions, catalogFiles, loadManifest, saveMap, removeMap, offlineStatus } from '../src/assets.js'

const packs = JSON.parse(readFileSync('packs/catalog.json'))
const byPrefecture = {
  北海道: '北海道',
  東北: '青森県 岩手県 秋田県 宮城県 山形県 福島県',
  関東: '茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県',
  甲信越: '山梨県 長野県 新潟県',
  北陸: '富山県 石川県 福井県',
  東海: '静岡県 愛知県 岐阜県 三重県',
  近畿: '滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県',
  中国: '鳥取県 島根県 岡山県 広島県 山口県',
  四国: '香川県 愛媛県 高知県 徳島県',
  九州: '福岡県 佐賀県 長崎県 大分県 宮崎県 熊本県 鹿児島県',
  沖縄: '沖縄県',
}

test('地方別の保存で全国の全タイルと47都道府県の各駅をカバーする', () => {
  const atlas = JSON.parse(gunzipSync(readFileSync('packs/' + packs.atlas.url)))
  const expected = new Map()
  const union = new Set()
  for (const [region, prefectures] of Object.entries(byPrefecture)) {
    const files = catalogFiles(region, packs)
    assert.equal(files.length, new Set(files).size)
    assert.ok(files.includes(packs.base) && files.includes(packs.atlas))
    assert.ok(files.length < catalogFiles('map', packs).length)
    for (const f of files) union.add(f)
    for (const pref of prefectures.split(' ')) expected.set(pref, files)
  }
  assert.equal(expected.size, 47)
  assert.deepEqual(Object.keys(regions).sort(), Object.keys(byPrefecture).sort())
  assert.deepEqual(union, new Set(catalogFiles('map', packs)))
  for (const { name, lat, lon, pref } of atlas.stations) {
    if (!pref) continue // Some stations in the source have no prefecture assignment.
    const tile = 'tile' + Math.floor(lon / 2) + '_' + Math.floor(lat / 2)
    assert.ok(expected.get(pref)?.includes(packs[tile]), pref + name + ' / ' + tile)
  }
})

// A scoped app resolves relative keys against its own base URL. Cache matches must
// return fresh, consumable responses like the browser does for repeated manifest reads.
const baseURI = 'https://example.org/rail/'
const url = (key) => new URL(key.url ?? key, baseURI).href
const size = (files) => files.reduce((n, file) => n + file.bytes, 0)
const save = (group) => saveMap(group, () => {})
async function browser(t) {
  const stores = new Map()
  const requests = []
  const data = structuredClone(packs)
  // Keep real hashed paths and distinguishable byte counts with tiny payloads.
  Object.values(data).forEach((f, i) => { f.bytes = 10 + i })
  const fault = {}
  const caches = {
    async open(name) {
      if (!stores.has(name)) {
        const entries = new Map()
        stores.set(name, {
          async match(key) { return entries.get(url(key))?.clone() },
          async put(key, response) {
            if (url(key) === fault.write) throw new DOMException('Full', 'QuotaExceededError')
            entries.set(url(key), response.clone())
          },
          async keys() { return [...entries.keys()].map((u) => new Request(u)) },
          async delete(key) { return entries.delete(url(key)) },
        })
      }
      return stores.get(name)
    },
    async delete(name) { return stores.delete(name) },
  }
  async function fetch(key) {
    if (url(key) === url('./catalog.json')) return Response.json(data)
    const file = Object.values(data).find((f) => url(f) === url(key))
    assert.ok(file, 'Unexpected download: ' + url(key))
    requests.push(file.url)
    if (url(key) === fault.network) throw new TypeError('Offline')
    const bytes = file.bytes - Number(url(key) === fault.truncate)
    return new Response(new Uint8Array(bytes))
  }
  const globals = { document: { baseURI }, window: { caches }, caches, navigator: { serviceWorker: { ready: Promise.resolve() } }, fetch }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key])
  }
  // The service worker is already ready. Don't keep Node alive for the fallback timeout.
  t.mock.method(globalThis, 'setTimeout', (...args) => timeout(...args).unref())
  await loadManifest()
  return { data, caches, requests, fault }
}

test('近畿と東海の重複分は一度だけ取得し、地域削除後も他地域と年代別の保存を維持する', async (t) => {
  const { requests } = await browser(t)
  const tokai = catalogFiles('東海'), kinki = catalogFiles('近畿')
  const added = kinki.filter((f) => !tokai.includes(f))
  assert.ok(added.length > 0 && added.length < kinki.length)
  assert.deepEqual((await offlineStatus()).東海, { selected: false, bytes: size(tokai) })
  await save('history')
  await save('東海')
  assert.deepEqual((await offlineStatus()).近畿, { selected: false, bytes: size(added) })
  requests.length = 0
  await save('近畿')
  assert.deepEqual(requests, added.map((f) => f.url))
  await removeMap('東海')
  const state = await offlineStatus()
  assert.deepEqual(state.近畿, { selected: true, bytes: 0 })
  assert.deepEqual(state.東海, { selected: false, bytes: size(tokai.filter((f) => !kinki.includes(f))) })
  await removeMap('近畿')
  assert.deepEqual((await offlineStatus()).map, { selected: false, bytes: size(catalogFiles('map')) })
  assert.deepEqual((await offlineStatus()).history, { selected: true, bytes: 0 })
  await save('関東')
  await removeMap('history')
  assert.deepEqual((await offlineStatus()).関東, { selected: true, bytes: 0 })
  assert.deepEqual((await offlineStatus()).history, { selected: false, bytes: size(catalogFiles('history')) })
})

test('別タブが地図を更新した後は古い画面で保存・削除しても新しいデータを失わない', async (t) => {
  const { data, caches, requests } = await browser(t)
  const state = await caches.open('tetsuro-releases-' + baseURI)
  await state.put('release.json', Response.json({ catalog: data }))
  await save('東海')
  const cache = await caches.open('tetsuro-data-map')
  await cache.delete(data.atlas.url)
  data.atlas.url = 'data/atlas.9876543210ab.bin'
  await cache.put(data.atlas.url, new Response('updated'))
  await state.put('release.json', Response.json({ catalog: data }))
  requests.length = 0
  await assert.rejects(save('近畿'), /再読み込み/)
  await assert.rejects(removeMap('東海'), /再読み込み/)
  assert.equal(requests.length, 0)
  assert.equal(await (await cache.match(data.atlas.url)).text(), 'updated')
  assert.deepEqual(await (await cache.match('offline-regions.json')).json(), ['東海'])
  await loadManifest()
  await removeMap('東海')
  assert.equal(await cache.match(data.atlas.url), undefined)
})

test('旧版の全国保存から個別保持に移行し、全国版だけを削除できる', async (t) => {
  const { caches, requests } = await browser(t)
  const cache = await caches.open('tetsuro-data-map')
  for (const f of catalogFiles('map')) await cache.put(f.url, new Response(new Uint8Array(f.bytes)))
  const state = await offlineStatus()
  assert.deepEqual(state.map, { selected: true, bytes: 0 })
  assert.deepEqual(state.北海道, { selected: false, bytes: 0 })
  await save('北海道')
  assert.equal(requests.length, 0)
  await removeMap('map')
  const after = await offlineStatus()
  assert.deepEqual(after.北海道, { selected: true, bytes: 0 })
  assert.deepEqual(after.map, { selected: false, bytes: size(catalogFiles('map')) - size(catalogFiles('北海道')) })
  await save('map')
  await removeMap('北海道')
  assert.deepEqual((await offlineStatus()).map, { selected: true, bytes: 0 })
})

test('タイル更新で差分容量を表示し、通信中断・不完全な応答では旧データを保持する', async (t) => {
  const { data, caches, fault, requests } = await browser(t)
  await save('関東')
  const cache = await caches.open('tetsuro-data-map')
  const old = [data.atlas, data.tile70_17].map((f) => f.url)
  data.atlas.url = 'data/atlas.next.bin'
  data.tile70_17.url = 'data/tile70_17.next.bin'
  await loadManifest()
  const pending = { selected: true, bytes: data.atlas.bytes + data.tile70_17.bytes }
  assert.deepEqual((await offlineStatus()).関東, pending)
  for (const kind of ['network', 'truncate']) {
    fault[kind] = url(data.tile70_17)
    await assert.rejects(save('関東'))
    delete fault[kind]
    for (const key of old) assert.ok(await cache.match(key))
    assert.equal(await cache.match(data.atlas.url), undefined)
    assert.deepEqual((await offlineStatus()).関東, pending)
  }
  requests.length = 0
  await save('関東')
  assert.deepEqual(requests, [data.atlas.url, data.tile70_17.url])
  for (const key of old) assert.equal(await cache.match(key), undefined)
  assert.deepEqual((await offlineStatus()).関東, { selected: true, bytes: 0 })
})

test('初回保存で地域リストの書き込みに失敗しても全国保存と誤認しない', async (t) => {
  const { fault } = await browser(t)
  fault.write = url('./offline-regions.json')
  await assert.rejects(save('沖縄'), { name: 'QuotaExceededError' })
  const state = await offlineStatus()
  assert.deepEqual(state.map, { selected: false, bytes: size(catalogFiles('map')) })
  assert.deepEqual(state.沖縄, { selected: false, bytes: size(catalogFiles('沖縄')) })
  delete fault.write
  await save('沖縄')
  assert.deepEqual((await offlineStatus()).沖縄, { selected: true, bytes: 0 })
})

test('隣接地域の追加に失敗した場合は共有タイルと元の地域を残し、追加分だけを戻す', async (t) => {
  const { fault, requests } = await browser(t)
  await save('近畿')
  const before = await offlineStatus()
  const missing = catalogFiles('東海').filter((f) => !catalogFiles('近畿').includes(f))
  assert.ok(missing.length >= 2)
  fault.write = url(missing.at(-1))
  await assert.rejects(save('東海'), { name: 'QuotaExceededError' })
  assert.deepEqual(await offlineStatus(), before)
  requests.length = 0
  delete fault.write
  await save('東海')
  assert.deepEqual(requests, missing.map((f) => f.url))
})

test('共有URLのナビゲーションだけをホームにまとめ、資料リンクには元のファイルを返す', async () => {
  const { runInNewContext } = await import('node:vm')
  const scope = 'https://example.test/map/'
  const events = {}
  runInNewContext(readFileSync('scripts/sw.js', 'utf8'), {
    URL, self: { registration: { scope }, addEventListener: (name, fn) => { events[name] = fn } },
    caches: { open: async () => ({ match: async (key) => key }) },
  })
  const navigate = async (path) => {
    let result
    events.fetch({
      request: { method: 'GET', mode: 'navigate', url: scope + path },
      respondWith: (response) => { result = response },
    })
    return result
  }
  assert.equal(await navigate('?lat=35'), scope + 'index.html')
  assert.equal(await navigate('index.html?z=12'), scope + 'index.html')
  assert.equal(await navigate('sources.txt'), scope + 'sources.txt')
})

test('同じドメインの別の配信先を保存済みとみなさず、別の配信先の地図を消さない', async (t) => {
  const { caches } = await browser(t)
  for (const group of ['map', 'history']) {
    const c = await caches.open('tetsuro-data-' + group)
    const other = new URL('/another/' + catalogFiles(group)[0].url, baseURI).href
    await c.put(other, new Response('other'))
    assert.equal((await offlineStatus())[group].selected, false)
    const target = group === 'map' ? '東海' : 'history'
    await save(target)
    assert.equal((await c.match(other)).ok, true)
    await removeMap(target)
    assert.equal((await c.match(other)).ok, true)
    assert.equal((await offlineStatus())[target].selected, false)
  }
})
