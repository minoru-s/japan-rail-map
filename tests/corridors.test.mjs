import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { empty, network, routes, stats } from '../src/model.js'
import { searchNetwork } from '../src/search.js'
import { MapPainter, my, paintData } from '../src/painter.js'

const packs = new URL('../packs/', import.meta.url)
const catalog = JSON.parse(readFileSync(new URL('catalog.json', packs)))
const atlas = JSON.parse(gunzipSync(readFileSync(new URL(catalog.atlas.url, packs))))
const net = network(atlas)
const painter = new MapPainter({ land: [], water: [], rivers: [], airports: [] }, {}, () => {})
painter.setData(paintData(net), true)

// Distances in tenths of a km. Through tracks without a stop do not split a ride.
for (const [id, donor, section, km] of [
  ['lea2e37fa', 'lfa969916', 's7048 s6967', [24]],
  ['l9bed9bc9', 'l38e6e5e3', 's4245 s4261 s4287 s4297 s4322 s4351', [8, 13, 5, 13, 15]],
  ['l4f6f1470', 'lb3ba4d30', 's4177 s4238', [20]],
  ['l2c6e30d7', 'l7833e499', 's7323 s7330 s7342 s7347', [11, 17, 13]],
  ['l85c77733', 'lb42f6dae', 's4173 s4203 s4201', [undefined, undefined]],
  ['l9cb0b99d', 'l7c1e95f5', 's3123 s3163 s3186 s3228 s3261 s3294', [22, 14, 18, 14, 15]],
]) {
  const line = net.lines.get(id)
  test(line.name + 'の延伸後も既存の乗車記録を維持し、並行路線と独立に営業キロを集計する', () => {
    const stops = section.split(' ')
    const keys = stops.slice(1).map((to, i) => id + ':' + [stops[i], to].sort().join('/'))
    const original = atlas.lines.find((l) => l.id === id)
    assert.deepEqual(
      line.keys.filter((key) => !keys.includes(key)),
      original.keys,
    )
    assert.deepEqual(routes(line, stops[0], stops.at(-1)), [keys])
    assert.deepEqual(routes(line, stops.at(-1), stops[0]), [[...keys].reverse()])
    assert.deepEqual(routes(line, line.stations[0], line.stations.at(-1))[0], line.keys)
    for (const [i, key] of keys.entries()) {
      const e = net.edges.get(key)
      assert.equal(e.line.id, id)
      assert.equal(e.km, km[i] === undefined ? undefined : km[i] / 10)
      const drawn = painter.net.lines.get(id).edges[e.index]
      assert.equal(drawn.key, key)
      let at = e.a
      for (const [part, reverse] of drawn.parts) {
        assert.equal(part.line.id, donor)
        assert.equal(reverse ? part.b : part.a, at)
        at = reverse ? part.a : part.b
      }
      assert.equal(at, e.b)
      assert.ok(drawn.offset)
    }
    const book = empty()
    const ride = (keys) => ({ line: id, name: line.name, date: '', keys })
    book.rides.push(ride(keys), ride(keys))
    const group = stats(net, book, '全体', 'line').group
    assert.equal(group.get(donor).done, 0)
    assert.equal(group.get(id).done, keys.length)
    assert.equal(
      group.get(id).used,
      km.reduce((total, value) => total + (value ?? 0), 0),
    )
    book.rides.push(ride(original.keys))
    assert.equal(stats(net, book, '全体', 'line').group.get(id).done, line.keys.length)
  })
}

// Compare in a common travel direction, including routes stored in reverse.
// Check the painter's copy so missing offsets in worker messages also fail.
function lane(id, stops) {
  const line = painter.net.lines.get(id)
  const shifts = stops.slice(1).map((to, i) => {
    const from = stops[i]
    const e = line.edges.find(
      (edge) => (edge.a === from && edge.b === to) || (edge.b === from && edge.a === to),
    )
    assert.ok(e && !e.omit, line.name + ': ' + from + '–' + to)
    const forward = e.a === from
    if (i > 0) assert.ok(!(e.taper & (forward ? 1 : 2)))
    if (i < stops.length - 2) assert.ok(!(e.taper & (forward ? 2 : 1)))
    return (forward ? 1 : -1) * (e.offset ?? 0)
  })
  assert.equal(new Set(shifts).size, 1, line.name)
  return shifts[0]
}

// 錦糸町–新小岩 represents the standard spacing of local and rapid lines.
const sobuSpacing = lane('jr-jo-rapid', ['s3639', 's3486']) -
  lane('jr-jb', ['s3639', 's3635', 's3561', 's3486'])

test('常磐線の快速と各駅停車は松戸の前後も総武線と同じ間隔で並ぶ', () => {
  const rapid = lane('jr-jj', net.lines.get('jr-jj').stations.slice(4)) // 北千住–取手
  const local = lane('jr-jl', net.lines.get('jr-jl').stations)
  assert.equal(rapid - local, sobuSpacing)
  assert.equal(rapid - lane('lbba340f7', ['s3260', 's3214']), sobuSpacing) // 北千住–綾瀬
})

test('近鉄奈良線と副都心線の共用駅はそれぞれの案内番号で検索できる', () => {
  for (const [id, numbers] of [
    ['l2c6e30d7', ['A03', 'A04', 'A05', 'A06']],
    ['l9cb0b99d', ['F01', 'F02', 'F03', 'F04', 'F05', 'F06']],
  ]) {
    const line = net.lines.get(id)
    for (const [i, number] of numbers.entries()) {
      const stop = line.stations[i]
      assert.equal(line.numbers[stop], number)
      assert.ok(searchNetwork(net, number).some((station) => station.id === stop))
    }
  }
})

test('阪急大阪梅田〜十三は3本を並べ、中津の停車・乗換対象は神戸線と宝塚線のみ', () => {
  const all = ['s7048', 's7026', 's6967']
  const kyoto = net.lines.get('lea2e37fa')
  assert.deepEqual(kyoto.stations.slice(0, 2), ['s7048', 's6967'])
  assert.ok(!kyoto.adj.has('s7026'))
  assert.deepEqual(routes(kyoto, 's7048', 's7026'), [])
  const nakatsu = painter.net.stations.get('s7026')
  assert.deepEqual(nakatsu.lines.map((l) => l.name).sort(), ['宝塚線', '神戸線'])
  assert.deepEqual(new Set(nakatsu.approaches.map((e) => e.line.name)), new Set(['宝塚線', '神戸線']))
  const middle = lane('lfa969916', all)
  assert.ok(middle - lane('lf89cef35', all) >= 1)
  assert.ok(lane(kyoto.id, ['s7048', 's6967']) - middle >= 1)
})

test('北総線の途中駅を京成の停車駅と区別し、京成高砂〜印旛日本医大と空港区間で線を分ける', () => {
  const local = net.lines.get('l194f63be')
  const access = net.lines.get('l4c271322')
  assert.equal(local.code, 'HS')
  assert.equal(access.code, 'KS')
  assert.notEqual(local.color, access.color)
  assert.equal(local.stations.length, 15)
  assert.deepEqual(
    local.stations.map((id) => local.numbers[id]),
    'KS10 HS01 HS02 HS03 HS04 HS05 HS06 HS07 HS08 HS09 HS10 HS11 HS12 HS13 HS14'.split(' '),
  )
  assert.deepEqual(
    access.stations.map((id) => access.numbers[id]),
    'KS10 HS05 HS08 HS12 HS14 KS43 KS41 KS42'.split(' '),
  )
  const shared = local.stations.filter((id) => access.stations.includes(id))
  assert.deepEqual(
    shared.map((id) => net.stations.get(id).name),
    ['京成高砂', '東松戸', '新鎌ヶ谷', '千葉ニュータウン中央', '印旛日本医大'],
  )
  assert.deepEqual(
    net.stations.get('s3244').lines.map((l) => l.name),
    ['北総線'],
  )
  assert.equal(lane(local.id, local.stations) - lane(access.id, shared), sobuSpacing)
  const airport = ['s3173', 's3203']
  const main = lane('l3de85e1c', airport)
  assert.equal(main - lane(access.id, airport), sobuSpacing)
  assert.equal(lane('l8727ab1e', airport) - main, sobuSpacing)
})

test('ナゴヤドーム前矢田は別々にタップでき、近接時は駅名を共有し、拡大時は路線名で区別する', (t) => {
  const ids = ['s5389', 's5392']
  assert.deepEqual(
    ids.map((id) => net.stations.get(id).lines[0].name),
    ['名城線', 'ゆとりーとライン'],
  )
  assert.ok(net.walks.some((pair) => ids.every((id) => pair.includes(id))))
  assert.ok(
    lane('lca036c68', ['s5387', 's5389', 's5397']) - lane('l9ce3ae91', ['s5387', 's5392', 's5397']) >= 1,
  )

  const old = globalThis.Path2D
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
  }
  t.after(() => {
    if (old) globalThis.Path2D = old
    else delete globalThis.Path2D
  })
  const w = 800,
    h = 500
  const texts = []
  const noop = () => {}
  const ctx = new Proxy(
    {
      canvas: { width: w, height: h },
      measureText: (s) => ({ width: 14 * s.length }),
      fillText: (s) => texts.push(s),
    },
    { get: (obj, key) => obj[key] ?? noop },
  )
  const state = { kinds: ['公営', 'その他'], done: new Set(), dark: false }
  for (const z of [14, 17]) {
    texts.length = 0
    const origin = { lon: 136.9457, cy: my(35.1906), z, a: 0, co: (256 * 2 ** z) / 360, si: 0 }
    const { stops, labels } = painter.paint(ctx, { w, h, pad: 0, origin, state })
    assert.deepEqual(new Set(stops.map((s) => s[2]).filter((id) => ids.includes(id))), new Set(ids))
    assert.equal(labels.filter((label) => ids.includes(label[4])).length, z === 14 ? 1 : 2)
    if (z === 17) assert.ok(texts.includes('名城線') && texts.includes('ゆとりーとライン'))
  }
})
