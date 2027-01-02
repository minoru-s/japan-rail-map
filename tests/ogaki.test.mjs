import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { empty, network, reconcileBook, routes, stats } from '../src/model.js'
import { MapPainter, paintData } from '../src/painter.js'

const packs = JSON.parse(readFileSync('packs/catalog.json'))
const bytes = (name) => readFileSync('packs/' + packs[name].url)
const net = network(JSON.parse(gunzipSync(bytes('atlas'))))
const main = net.lines.get('laf753565')
const local = net.lines.get('jr-mino-akasaka')
const ogaki = 's4923', arao = 's4907', mino = 's4873', tarui = 's4914', seki = 's4934'
const normal = 'laf753565:s4914/s4923'
const bypass = 'laf753565:s4923/s4934'

test('荒尾は美濃赤坂線のみ。東海道線は垂井経由と下り特急の新垂井経由を分離する', () => {
  assert.equal(local.name, '美濃赤坂線')
  assert.deepEqual(local.stations, [ogaki, arao, mino])
  assert.deepEqual(net.stations.get(arao).lines.map((l) => l.id), [local.id])
  assert.match(local.links[arao], /jr-central\.co\.jp/)
  assert.equal(local.code, undefined)
  assert.ok(!main.links[arao] && !main.adj.has(arao))
  assert.equal(main.numbers[ogaki], 'CA77')
  assert.equal(main.numbers[tarui], 'CA78')
  assert.deepEqual(routes(main, ogaki, tarui)[0], [normal])
  const west = routes(main, ogaki, seki)
  assert.ok(west.some((keys) => keys.length === 1 && keys[0] === bypass))
  assert.ok(west.some((keys) => keys[0] === normal && keys[1] === 'laf753565:s4914/s4934'))
  assert.deepEqual(routes(main, seki, ogaki), [['laf753565:s4914/s4934', normal]])
  for (const k of [normal, bypass]) assert.equal(net.edges.get(k).km, undefined)
  const group = stats(net, empty(), 'JR', 'line').group.get(local.id)
  assert.equal(group.km, 50)
  assert.equal(group.provisional, 2)
})

test('旧記録の本線経由で美濃赤坂線の一部が乗車済みにならず、支線や全線の登録は残る', () => {
  const [first, last] = local.keys
  const old = 'laf753565:s4907/s4914'
  const oldBypass = 'laf753565:s4907/s4934'
  const ride = (keys) => ({ line: main.id, name: main.name, date: '2024-01-11', keys })
  const book = empty()
  book.rides = [ride([first, old]), ride([oldBypass, first])]
  const plain = reconcileBook(book, net)
  assert.deepEqual(plain.rides, [ride([normal]), ride([bypass])])
  assert.equal(stats(net, plain, 'JR', 'line').group.get(local.id).done, 0)
  book.rides = [ride([last, first]), ride([first, old, oldBypass, last]), ride([last, old])]
  const all = reconcileBook(book, net)
  assert.equal(all.rides[0].line, local.id)
  assert.deepEqual(all.rides[1].keys, [first, normal, bypass, last])
  assert.deepEqual(all.rides[2].keys, [last, first, normal])
  assert.deepEqual(reconcileBook(all, net), all)
})

test('大垣からの並走区間は詳細タイルでも荒尾に折り返さず、大垣駅で合流する', async () => {
  const url = URL.createObjectURL(new Blob([bytes('tile68_17')]))
  try {
    const painter = new MapPainter({ land: [], water: [], rivers: [] }, { gifu: url }, () => {})
    painter.setData(paintData(net), true)
    await painter.loadTile('gifu')
    const first = painter.net.geoms.find((e) => e.key === local.keys[0])
    for (const key of [normal, bypass]) {
      const e = painter.net.geoms.find((g) => g.key === key)
      assert.ok(e.overview && first.overview)
      assert.ok(e.offset < -1 && (e.taper & 1))
      assert.equal(e.parts[0][0], first)
      const { xy } = e.geo
      for (let i = 4; i < xy.length; i += 2)
        assert.ok(xy[i] !== xy[i - 4] || xy[i + 1] !== xy[i - 3])
    }
  } finally {
    URL.revokeObjectURL(url)
  }
})

test('過年度でも荒尾は支線の駅。現行の営業キロと公式ページは混入しない', () => {
  const raw = JSON.parse(gunzipSync(bytes('y2020')))
  raw.lines = raw.lines.filter((l) => l.id === main.id)
  raw.stations = raw.stations.filter((s) => raw.lines[0].stations.includes(s.id))
  const old = network(raw)
  assert.deepEqual(old.stations.get(arao).lines.map((l) => l.id), [local.id])
  const historic = old.lines.get(local.id)
  assert.ok(!historic.links && historic.edges.every((e) => !e.km))
  assert.ok(old.edges.get(bypass).oneWay)
})
