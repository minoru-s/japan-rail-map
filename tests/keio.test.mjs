import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { empty, network, reconcileBook, routes, stats } from '../src/model.js'
import { stationResources } from '../src/official.js'
import { MapPainter, paintData } from '../src/painter.js'

const packs = JSON.parse(readFileSync('packs/catalog.json'))
const bytes = (name) => readFileSync('packs/' + packs[name].url)
const net = network(JSON.parse(gunzipSync(bytes('atlas'))))
const main = net.lines.get('l5959054b')
const local = net.lines.get('keio-new')
const stops = ['s3700', 's3764', 's3791', 's3806']

test('初台と幡ヶ谷は京王新線だけに停車し、新宿・笹塚では同じ公式駅ページを案内する', () => {
  assert.equal(local.name, '京王新線')
  assert.equal(local.color, main.color)
  assert.deepEqual(local.stations, stops)
  assert.deepEqual(main.stations.slice(0, 2), [stops[0], stops[3]])
  for (const [i, id] of stops.entries()) {
    const s = net.stations.get(id)
    const both = i === 0 || i === 3
    assert.equal(local.numbers[id], 'KO0' + (i + 1))
    assert.equal(main.numbers[id], both ? local.numbers[id] : undefined)
    assert.equal(main.links[id], both ? local.links[id] : undefined)
    assert.ok(s.lines.includes(local))
    assert.equal(s.lines.includes(main), both)
    const links = stationResources(s).filter((r) => r.url.startsWith('https://www.keio.co.jp/'))
    assert.equal(links.length, 1)
    assert.equal(links[0].url, local.links[id])
    assert.deepEqual(links[0].lines, both ? ['京王線', '京王新線'] : ['京王新線'])
  }
})

test('新宿〜笹塚は本線で1区間、新線で3区間。保存済み区間と営業キロを別々に集計する', () => {
  const direct = 'l5959054b:s3700/s3806'
  const old = ['l5959054b:s3700/s3764', 'l5959054b:s3764/s3791', 'l5959054b:s3791/s3806']
  assert.deepEqual(routes(main, stops[0], stops[3]), [[direct]])
  assert.deepEqual(routes(main, stops[0], stops[2]), [])
  assert.deepEqual(routes(local, stops[0], stops[3]), [old])
  assert.deepEqual(routes(main, stops[0], main.stations.at(-1)), [main.keys])
  assert.equal(net.edges.get(direct).b, stops[3])
  assert.equal(net.edges.get(direct).km, 3.6)
  const book = empty()
  book.rides.push({ line: main.id, name: main.name, keys: old, date: '' })
  const { group } = stats(net, book, '全体', 'line')
  assert.equal(group.get(main.id).used, 0)
  assert.equal(group.get(local.id).used, 36)
})

test('旧京王線の本線経由、幡ヶ谷発着、全線一括の乗車記録を区別して移行する', () => {
  const bypass = 'l5959054b:s3700/s3791'
  const [first, middle, last] = local.keys
  const [direct, next] = main.keys
  const record = (keys, from) => ({ line: main.id, name: main.name, keys, from, date: '2023-08-11' })
  const book = empty()
  book.rides = [
    record([bypass, last, next]),
    record([next, last, bypass]),
    record([bypass], stops[2]),
    record([first, bypass, middle, last, ...main.keys.slice(1)]),
  ]
  const after = reconcileBook(book, net)
  assert.deepEqual(after.rides[0], record([direct, next]))
  assert.deepEqual(after.rides[1], record([next, direct]))
  assert.deepEqual(after.rides[2], {
    ...record([middle, first], stops[2]), line: local.id, name: local.name,
  })
  assert.deepEqual(new Set(after.rides[3].keys), new Set([...main.keys, ...local.keys]))
  assert.deepEqual(reconcileBook(after, net), after)
})

test('詳細タイルの京王線を笹塚まで結合し、幡ヶ谷への折り返しを描かない', async () => {
  const url = URL.createObjectURL(new Blob([bytes('tile69_17')]))
  try {
    const painter = new MapPainter({ land: [], water: [], rivers: [] }, { tokyo: url }, () => {})
    painter.setData(paintData(net), true)
    await painter.loadTile('tokyo')
    const drawn = painter.net.geoms.filter((e) => e.line.splitFrom === main.id)
    const direct = drawn.find((e) => e.line.id === main.id && e.a === stops[0])
    const branches = drawn.filter((e) => e.line.id === local.id)
    assert.equal(branches.length, 3)
    assert.ok(direct.overview && branches.every((e) => e.overview))
    assert.ok(branches.every((e) => Math.abs(e.offset - direct.offset) > 1))
    assert.equal(direct.parts[1][0], branches[2])
    const { xy } = direct.geo
    for (let i = 4; i < xy.length; i += 2)
      assert.ok(xy[i] !== xy[i - 4] || xy[i + 1] !== xy[i - 3])
  } finally {
    URL.revokeObjectURL(url)
  }
})

test('過年度の笹塚・笹塚ともに本線と新線が合流し、現行の営業キロを流用しない', () => {
  for (const year of ['y2020', 'y2024']) {
    const raw = JSON.parse(gunzipSync(bytes(year)))
    raw.lines = raw.lines.filter((l) => l.id === main.id)
    raw.stations = raw.stations.filter((s) => raw.lines[0].stations.includes(s.id))
    const { lines } = network(raw)
    const branch = lines.get('keio-new')
    const direct = lines.get(main.id).edges[0]
    assert.equal(branch.stations.at(-1), direct.b)
    assert.equal(direct.km, undefined)
    assert.ok(branch.edges.every((e) => Math.abs(e.offset - direct.offset) > 1))
  }
})
