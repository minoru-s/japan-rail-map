import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network } from '../src/model.js'
import { displayPath } from '../src/geometry.js'
import { MapPainter, my, paintData } from '../src/painter.js'
import { walkingLinks } from '../src/transfers.js'

const packs = new URL('../packs/', import.meta.url)
const catalog = JSON.parse(readFileSync(new URL('catalog.json', packs)))
const bytes = (key) => readFileSync(new URL(catalog[key].url, packs))
const read = (key) => JSON.parse(gunzipSync(bytes(key)))
const net = network(read('atlas'))
const line = (name, operator) =>
  [...net.lines.values()].find((l) => l.name === name && (!operator || l.operator === operator))
const base = { land: [], water: [], rivers: [] }

test('複数頂点の余分な線を両端で切り、途中のループと元データを残す', () => {
  const path = [
    139, 35, 139.0002, 35, 139.0006, 35, 139.004, 35, 139.005, 35.01, 139.004, 35, 139.0096, 35,
    139.01, 35,
  ]
  const orig = path.slice()
  const startStop = [139.001, 35],
    endStop = [139.009, 35]
  assert.deepEqual(displayPath({ path, startStop, endStop }), [
    ...startStop,
    139.004,
    35,
    139.005,
    35.01,
    139.004,
    35,
    ...endStop,
  ])
  assert.deepEqual(path, orig)
  assert.deepEqual(displayPath({ path: [139, 35, 139.01, 35], startStop, endStop }), [
    ...startStop,
    ...endStop,
  ])
  assert.equal(displayPath({ path }), path)
})

function check(model, painter, detail = false) {
  const source = [...model.lines.values()].flatMap((l) => l.edges)
  const shown = painter.net.geoms
  assert.equal(shown.length, source.filter((e) => !e.omit).length)
  const terminals = new Set(),
    extra = new Set()
  for (const e of shown) {
    const raw = source[e.seq]
    assert.equal(raw.line.id, e.line.id)
    assert.equal(raw.key, e.key)
    assert.ok(!raw.omit)
    if (detail) assert.ok(e.overview)
    if (!e.key) continue
    const xy = e.geo.xy
    assert.ok(xy.length >= 4 && xy.every(Number.isFinite))
    for (const [id, i, stop] of [
      [e.a, 0, e.startStop],
      [e.b, xy.length - 2, e.endStop],
    ]) {
      const terminal = raw.line.adj.get(id).length === 1
      if (!terminal && !stop) continue
      const s = model.stations.get(id)
      const label = raw.line.name + ' ' + s.name
      assert.deepEqual(stop, [s.lon, s.lat], label)
      assert.equal(xy[i], s.lon, label)
      assert.equal(xy[i + 1], my(s.lat), label)
      ;(terminal ? terminals : extra).add(raw.line.id + '/' + id)
    }
  }
  for (const e of source) if (e.omit) assert.ok(!e.key && !e.a && !e.b)
  assert.ok(terminals.size > 1200)
  return [terminals.size, extra.size]
}

// Check detailed geometry, including intervals with different stop patterns.
// Canonicalize each segment's direction so reversed polylines compare correctly.
function checkOverlap(geoms) {
  const segments = new Map()
  const totals = new Map()
  for (const e of geoms) {
    if (!e.key) continue
    const xy = e.geo.xy
    const summary = { key: e.key, id: e.line.id, length: 0, shared: 0 }
    totals.set(e, summary)
    for (let i = 2; i < xy.length; i += 2) {
      const ax = xy[i - 2],
        ay = xy[i - 1],
        bx = xy[i],
        by = xy[i + 1]
      const length = Math.hypot(ax - bx, ay - by)
      if (!length) continue
      summary.length += length
      const reverse = ax > bx || (ax === bx && ay > by)
      const key = reverse ? [bx, by, ax, ay].join() : [ax, ay, bx, by].join()
      const segment = { summary, shift: (e.offset || 0) * (reverse ? -1 : 1), covered: false }
      if (!segments.has(key)) segments.set(key, [])
      const others = segments.get(key)
      for (const other of others) {
        if (other.summary.id === summary.id || Math.abs(segment.shift - other.shift) > 0.9) continue
        if (!segment.covered) summary.shared += length
        if (!other.covered) other.summary.shared += length
        segment.covered = other.covered = true
      }
      others.push(segment)
    }
  }
  const hidden = [...totals.values()]
    .filter((e) => e.length && e.shared / e.length >= 0.75)
    .map((e) => e.key)
  assert.deepEqual(hidden, [], '重なったままの駅間があるため、並行表示と停車駅を確認してください')
}

test('全国の全系統で広域・詳細ともに終端を駅に合わせ、非表示の線形でタップ判定をずらさない', async () => {
  const urls = {}
  const messages = []
  const painter = new MapPainter(base, urls, (type) => messages.push(type))
  painter.setData(paintData(net), true)
  const counts = check(net, painter)
  // 金山・大曽根 are through stops on the circular 名城線.
  // Joined passenger services remove duplicated terminals and add approach anchors.
  // Separate JJ, JL, 京王新線 and 美濃赤坂線. 日暮里 joins the new JJ approach.
  assert.deepEqual(counts, [1243, 38])
  for (const key of Object.keys(catalog).filter((k) => k.startsWith('tile'))) {
    const url = URL.createObjectURL(new Blob([bytes(key)]))
    urls[key] = url
    try {
      await painter.loadTile(key)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  assert.equal(messages.length, Object.keys(urls).length)
  assert.ok(messages.every((type) => type === 'dirty'))
  assert.deepEqual(check(net, painter, true), counts)
  assert.equal(net.edges.size, 9647)
  checkOverlap(painter.net.geoms)
  for (const id of ['s7356', 's7321']) {
    const s = net.stations.get(id)
    const e = painter.net.geoms.find((g) => g.a === id)
    assert.ok(e.path[1] > s.lat)
    // The first retained bend must be south of the terminal.
    assert.ok(e.geo.xy[3] > my(s.lat))
  }
  for (const [name, a, b] of [
    ['中央線・総武線各駅停車', 's3700', 's3743'],
    ['伊勢崎線', 's3524', 's3526'],
  ]) {
    const e = painter.net.geoms.find((g) => g.line.name === name && g.a === a && g.b === b)
    // Both approaches come from the north. They must not curl south of the station first.
    const y = my(net.stations.get(b).lat)
    assert.ok(e.geo.xy.at(-3) < y && e.geo.xy.at(-5) < y)
  }
  for (const name of ['東海道新幹線', '山陽新幹線']) {
    const l = line(name)
    const drawn = painter.net.geoms.filter((e) => e.line.id === l.id)
    assert.equal(drawn.filter((e) => e.key).length, l.keys.length)
    // The parallel through track east of Hiroshima rejoins the line.
    if (name === '山陽新幹線')
      assert.ok(drawn.filter((e) => !e.key).every((e) => e.path[0] === 132.4859))
    if (name === '東海道新幹線') {
      assert.equal(l.stations.length, 17)
      assert.equal(drawn.length, 16)
      assert.ok(l.edges.some((e) => e.omit && e.path[0] === 136.8498))
    }
  }
  assert.ok(painter.net.geoms.some((e) => e.line.id === line('石北線').id && !e.key))
  // What used to be five anonymous shapes now carries the S01–S02 ride key.
  const sangi = painter.net.geoms.filter((e) => e.line.id === 'ld45edee8')
  assert.ok(sangi.every((e) => e.key))
  assert.equal(sangi.find((e) => e.a === 's5982' && e.b === 's5906').parts.length, 5)
  for (const [name, station] of [
    ['池袋線', '飯能'],
    ['江ノ島線', '藤沢'],
    ['石北線', '遠軽'],
    ['上越線', '越後湯沢'],
  ]) {
    const l = line(name)
    const id = l.stations.find((id) => net.stations.get(id).name === station)
    assert.ok(l.adj.get(id).length >= 2)
    assert.ok(
      l.edges.some((e) => (e.a === id && e.startStop) || (e.b === id && e.endStop)),
      name,
    )
  }
  assert.equal(line('空港線', '名古屋鉄道').color, '#0072bc')
})

test('全過年度の始発・終着と折り返しを検査し、駅を結ぶ区間はすべて残す', () => {
  const painter = new MapPainter(base, {}, () => {})
  for (const key of Object.keys(catalog).filter((k) => /^y\d{4}$/.test(k))) {
    const old = network(read(key))
    painter.setData(paintData(old), false)
    check(old, painter)
    assert.ok(painter.net.geoms.every((e) => e.line.name !== '東海道新幹線' || e.key))
  }
})

test('後楽園・春日と難波などの徒歩乗換を駅IDで区別し、別の同名駅にはつながない', () => {
  const links = new Set()
  for (const [a, b] of net.walks) {
    const s = net.stations.get(a),
      d = net.stations.get(b)
    assert.notEqual(a, b)
    assert.ok(
      Math.hypot((s.lon - d.lon) * 92000, (s.lat - d.lat) * 111320) < 1000,
      s.name + '/' + d.name,
    )
    links.add([a, b].sort().join('/'))
  }
  assert.equal(links.size, net.walks.length)
  assert.equal(links.size, 269)
  for (const [a, b] of [
    ['s3542', 's3529'],
    ['s7321', 's7356'],
    ['s7305', 's7356'],
  ])
    assert.ok(links.has([a, b].sort().join('/')))
  const other = [...net.stations.values()].find((s) => s.name === '春日' && s.id !== 's3529')
  assert.ok(other)
  assert.ok(!links.has([other.id, 's3542'].sort().join('/')))
  const changed = new Map(net.stations)
  changed.set('s3529', { name: '別駅' })
  assert.ok(!walkingLinks(changed).some((p) => p.includes('s3529')))
})

test('全国の全駅間で、回転・拡大後に各路線の両端に駅のタップ判定が残る', () => {
  // Project the whole country at street level without allocating a bitmap.
  // Compare hit coordinates to the packed paths actually used for picking.
  const painter = new MapPainter({ ...base, airports: [] }, {}, () => {})
  painter.setData(paintData(net), true)
  const w = 6e6,
    h = 6e6,
    z = 17.5,
    a = 0.41,
    k = (256 * 2 ** z) / 360
  const origin = { lon: 137, cy: my(36), z, a, co: k * Math.cos(a), si: k * Math.sin(a) }
  const state = { kinds: ['JR', '私鉄', '公営', 'その他'], done: new Set(), dark: false }
  const noop = () => {}
  const ctx = new Proxy(
    { canvas: { width: w, height: h }, measureText: (text) => ({ width: 15 * text.length }) },
    { get: (obj, prop) => obj[prop] ?? noop },
  )
  const original = globalThis.Path2D
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
  }
  try {
    const { stops, paths } = painter.paint(ctx, { w, h, pad: 0, origin, state, tracking: true })
    const markers = new Map()
    for (const [x, y, id] of stops) {
      if (!markers.has(id)) markers.set(id, [])
      markers.get(id).push([x, y])
    }
    assert.equal(markers.size, net.stations.size)
    const edges = [...net.lines.values()].flatMap((l) => l.edges)
    let checked = 0
    for (let i = 0; i < paths.length; ) {
      const e = edges[paths[i++]],
        n = paths[i++]
      if (e.key) {
        for (const [id, j] of [
          [e.a, i],
          [e.b, i + n - 2],
        ]) {
          // These two internal vertices preserve saved ride keys. Only
          // the parallel Koya tracks have platforms at these stations.
          if (e.line.id === 'l16227e20' && ['s7402', 's7452'].includes(id)) {
            assert.ok(!e.line.stations.includes(id))
            assert.ok(
              !markers.get(id).some(([x, y]) => Math.hypot(x - paths[j], y - paths[j + 1]) <= 2.5),
            )
            continue
          }
          assert.ok(
            markers.get(id).some(([x, y]) => Math.hypot(x - paths[j], y - paths[j + 1]) <= 2.5),
            e.line.name + '/' + net.stations.get(id).name,
          )
        }
        checked++
      }
      i += n
    }
    assert.equal(checked, edges.filter((e) => e.key).length)
  } finally {
    if (original) globalThis.Path2D = original
    else delete globalThis.Path2D
  }
})
