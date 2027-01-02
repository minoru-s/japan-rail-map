import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { empty, network, reconcileBook, routes, stats } from '../src/model.js'
import { MapPainter, my, paintData } from '../src/painter.js'
import { stationResources } from '../src/official.js'
import { searchNetwork } from '../src/search.js'
import { serviceIndex, serviceRide } from '../src/services.js'
import { badge } from '../src/station-ui.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const bytes = (key) => readFileSync('packs/' + catalog[key].url)
const load = (key) => JSON.parse(gunzipSync(bytes(key)))
const net = network(load('atlas'))
const jj = net.lines.get('jr-jj'), jl = net.lines.get('jr-jl')
const north = net.lines.get('l740678f5')
const names = (line) => line.stations.map((id) => net.stations.get(id).name).join(' ')
const kita = 's2959', kashiwa = 's2984', abiko = 's2965', matsudo = 's3136'

test('常磐線の色・駅順・駅番号・検索・案内ページを運行系統に合わせる', () => {
  assert.equal(names(jj), '上野 日暮里 三河島 南千住 北千住 松戸 柏 我孫子 天王台 取手')
  assert.equal(names(jl), '綾瀬 亀有 金町 松戸 北松戸 馬橋 新松戸 北小金 南柏 柏 北柏 我孫子 天王台 取手')
  assert.deepEqual([jj.color, jl.color, north.color], ['#00c18a', '#a8a49e', '#007ac1'])
  assert.equal(north.stations[0], jj.stations.at(-1))
  assert.equal(north.stations[0], jl.stations.at(-1))
  assert.equal(jj.stations.filter((s) => jl.adj.has(s)).length, 5)
  for (const [l, base] of [[jj, 1], [jl, 19]]) {
    for (const [i, id] of l.stations.entries()) {
      const code = l.code + String(i + base).padStart(2, '0')
      assert.equal(l.numbers[id], code)
      assert.match(badge(l, id), new RegExp(l.color + '">' + code + '<'))
      assert.ok(l.links[id]?.startsWith('https://www.jreast.co.jp/'))
      // JJ01–06 also occur on JR Kyushu's 後藤寺線.
      assert.ok(searchNetwork(net, code).some((s) => s.id === id))
    }
  }
  for (const s of jl.stations.filter((id) => !jj.stations.includes(id))) {
    assert.ok(!jj.adj.has(s) && !jj.numbers[s] && !jj.links[s])
    assert.ok(!net.stations.get(s).lines.includes(jj))
  }
  assert.deepEqual(stationResources(net.stations.get(kita))[0].lines, ['常磐線各駅停車'])
  assert.deepEqual(stationResources(net.stations.get(kashiwa)).find((r) =>
    r.operator === 'JR東日本').lineIds, ['jr-jj', 'jr-jl'])
  assert.equal(searchNetwork(net, '常磐線快速')[0].id, 'jr-jj')
})

test('柏〜我孫子は快速で1区間・各停で2区間。乗車済みは他方に付けない', () => {
  const rapid = routes(jj, kashiwa, abiko)[0]
  const local = routes(jl, kashiwa, abiko)[0]
  assert.deepEqual(routes(jj, kashiwa, kita), [])
  assert.equal(rapid.length, 1)
  assert.equal(local.length, 2)
  assert.ok(jj.keys.every((key) => !jl.keys.includes(key)))
  assert.equal(net.edges.get(rapid[0]).km, 4.4)
  const book = empty()
  book.rides.push({ keys: rapid })
  const { group } = stats(net, book, 'JR', 'line')
  assert.equal(group.get(jj.id).km, 396)
  assert.equal(group.get(jl.id).km, 297)
  assert.equal(group.get(jj.id).used, 44)
  assert.equal(group.get(jl.id).used, 0)
  assert.ok([...jj.keys, ...jl.keys].every((k) => net.edges.get(k).kmProvisional))
})

test('千代田線直通は北柏に停車し、品川から土浦への直通は快速側だけを走る', () => {
  const { byLine } = serviceIndex(net)
  const local = byLine.get(jl.id).find((s) => s.section === '代々木上原〜我孫子')
  const rapid = byLine.get(jj.id).find((s) => s.section === '品川〜土浦')
  assert.deepEqual(serviceRide(local, local.path[0].id, kita).through, ['lbba340f7', jl.id])
  assert.equal(serviceRide(rapid, rapid.path[0].id, kita), null)
  assert.deepEqual(serviceRide(rapid, kashiwa, rapid.path.at(-1).id).through, [jj.id, north.id])
})

test('旧常磐線の記録は系統を特定できる場合だけ移行し、共通駅間は履歴に残す', () => {
  const book = empty()
  const old = (ids) => ({
    name: '常磐線', line: north.id, date: '2024-02-29',
    keys: ids.slice(1).map((b, i) => north.id + ':' + [ids[i], b].sort().join('/')),
  })
  book.rides = [old([kita, kashiwa]), old(['s3260', ...jl.stations.slice(0, 4)]),
    old([kashiwa, kita, abiko])]
  const after = reconcileBook(book, net)
  assert.deepEqual(after.rides[0].keys, routes(jl, kita, kashiwa)[0])
  assert.deepEqual(after.rides[1].keys, routes(jj, 's3260', matsudo)[0])
  assert.deepEqual(after.rides[2], book.rides[2])
  assert.equal(after.rides[2].keys.reduce((v, k) => v + net.legacyEdges.get(k).km, 0), 4.4)
  assert.deepEqual(reconcileBook(after, net), after)
})

test('2020〜2024年も各停側の駅だけに接続し、現行の営業キロを流用しない', () => {
  for (const key of Object.keys(catalog).filter((s) => /^y\d{4}$/.test(s))) {
    const raw = load(key)
    raw.lines = raw.lines.filter((l) => [north.id, 'lfa0b4cb6'].includes(l.id))
    const old = network(raw)
    assert.deepEqual(old.lines.get(jj.id).stations, jj.stations)
    assert.deepEqual(old.stations.get(kita).lines.map((l) => l.id), [jl.id])
    assert.ok(old.lines.get(jj.id).edges.every((e) => !e.km))
  }
})

// Compare the actual paths used for touch selection with the station targets,
// not just the geographic coordinates before offsets and rotation.
test('北柏のタップ位置は回転・拡大・詳細タイル読み込み後もグレー線上にある', async (t) => {
  const urls = {}
  const painter = new MapPainter({ land: [], water: [], rivers: [], airports: [] }, urls, () => {})
  painter.setData(paintData(net), true)
  const before = globalThis.Path2D
  globalThis.Path2D = class { moveTo() {} lineTo() {} }
  t.after(() => {
    if (before) globalThis.Path2D = before
    else delete globalThis.Path2D
    for (const url of Object.values(urls)) URL.revokeObjectURL(url)
  })
  const w = 390, h = 756
  const ctx = new Proxy({ canvas: { width: w, height: h }, measureText: (s) => ({ width: 14 * s.length }) },
    { get: (o, key) => o[key] ?? (() => {}) })
  const edges = [...net.lines.values()].flatMap((l) => l.edges)
  for (const detail of [false, true]) {
    if (detail) {
      for (const key of ['tile69_17', 'tile70_17']) {
        urls[key] = URL.createObjectURL(new Blob([bytes(key)]))
        await painter.loadTile(key)
      }
      assert.ok(painter.net.geoms.filter((e) => e.line.id === jj.id).every((e) => e.overview))
    }
    for (const [z, a] of [[10.8, 0], [12, 0.42], [13.6, 0], [16, -1.4]]) {
      const { lon, lat } = net.stations.get(kita)
      const k = 256 * 2 ** z / 360
      const origin = { lon, cy: my(lat), z, a, co: k * Math.cos(a), si: k * Math.sin(a) }
      const state = { kinds: ['JR'], focus: kita, done: new Set(), dark: false }
      const { paths, stops } = painter.paint(ctx, { w, h, pad: 0, origin, state, tracking: true })
      const markers = stops.filter(([, , id]) => id === kita)
      assert.ok(markers.length)
      const closest = new Map([[jj, Infinity], [jl, Infinity]])
      for (let i = 0; i < paths.length;) {
        const e = edges[paths[i++]], n = paths[i++]
        if (closest.has(e.line)) {
          for (let j = i; j < i + n - 2; j += 2) {
            const x = paths[j], y = paths[j + 1], dx = paths[j + 2] - x, dy = paths[j + 3] - y
            for (const [u, v] of markers) {
              const f = Math.max(0, Math.min(1, ((u-x)*dx + (v-y)*dy) / (dx*dx + dy*dy || 1)))
              closest.set(e.line, Math.min(closest.get(e.line), Math.hypot(u-x-f*dx, v-y-f*dy)))
            }
          }
        }
        i += n
      }
      const context = JSON.stringify({ z, a, detail, jj: closest.get(jj), jl: closest.get(jl) })
      assert.ok(closest.get(jl) < 0.01, context)
      const width = (z - 7.1) * 0.68
      assert.ok(Math.abs(closest.get(jj) / width - 1.1) < 0.02, context)
    }
  }
})

test('旧オフライン案内の日暮里〜取手の緑色指定を各駅停車に引き継がない', () => {
  // Reproduce the edge-level override emitted by the pre-split branding module.
  const atlas = load('atlas')
  const original = atlas.lines.find((l) => l.id === north.id)
  for (const e of original.edges.slice(0, 20)) e.color = jj.color
  const { lines } = paintData(network(atlas))
  for (const service of [jj, jl]) {
    const l = lines.find((line) => line.id === service.id)
    assert.ok(l.edges.filter((e) => e.key).every((e) => (e.color || l.color) === service.color))
  }
})
