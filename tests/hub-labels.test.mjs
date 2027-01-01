import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { network, kinds, stationPriority } from '../src/model.js'
import { MapPainter, my, paintData } from '../src/painter.js'

const packs = new URL('../packs/', import.meta.url)
const catalog = JSON.parse(readFileSync(new URL('catalog.json', packs)))
const net = network(JSON.parse(gunzipSync(readFileSync(new URL(catalog.atlas.url, packs)))))
const hubs = net.ranked.filter(s => s.weight > 10)

function renderer(t) {
  const old = globalThis.Path2D
  globalThis.Path2D = class { moveTo() {} lineTo() {} }
  t.after(() => {
    if (old) globalThis.Path2D = old
    else delete globalThis.Path2D
  })
  const painter = new MapPainter({ land: [], water: [], rivers: [], airports: [] }, {}, () => {})
  painter.setData(paintData(net), true)
  const noop = () => {}
  const ctx = new Proxy({
    canvas: { width: 412, height: 710 },
    measureText(text) {
      const size = parseInt(this.font.split(' ')[1])
      return { width: [...text].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? size : size * 0.55), 0) }
    },
  }, { get: (o, k) => o[k] ?? noop })
  return (z, lon, lat, a = 0, english = false) => {
    const k = 256 * 2 ** z / 360
    return painter.paint(ctx, {
      w: 412, h: 710, pad: 264,
      origin: { lon, cy: my(lat), z, a, co: k * Math.cos(a), si: k * Math.sin(a) },
      state: { kinds, english, dark: false, done: new Set() },
    })
  }
}

test('名古屋の駅名が2 km表示の前後で残り、ドラッグで位置が変わらない', t => {
  const paint = renderer(t)
  const nagoya = hubs.find(s => s.name === '名古屋')
  for (const z of [9.17, 10.9, 10.91, 11.3, 11.63, 11.7, 12, 12.4, 14]) {
    const get = lon => paint(z, lon, 35.166).labels.find(l => l[4] === nagoya.id)
    const before = get(136.8977)
    assert.ok(before, '名古屋 z=' + z)
    const moved = get(136.9077)
    assert.ok(moved)
    assert.ok(Math.abs(before[0] - moved[0] - 0.01 * 256 * 2 ** z / 360) < 0.01)
    assert.deepEqual(get(136.8977), before)
  }
})

test('全国の主要駅を中心に、周辺の駅記号と主要駅名が重ならず両方描画される', t => {
  const paint = renderer(t)
  assert.equal(new Set(hubs.map(s => s.name)).intersection(stationPriority).size, stationPriority.size)
  assert.equal(new Set(hubs.map(s => s.pref)).size, 47)
  for (const [z, a, english] of [[11, 0, false], [11.63, 0, false], [12, 0.61, true], [14, 0, false]]) {
    for (const s of hubs) {
      const note = s.name + ' z=' + z
      const { labels, stops } = paint(z, s.lon, s.lat, a, english)
      const box = labels.find(l => l[4] === s.id)
      assert.ok(box, note)
      assert.ok(stops.some(p => p[2] === s.id), note)
      const [x, y, X, Y] = box
      assert.ok(!stops.some(([u, v]) => x <= u && u <= X && y <= v && v <= Y), note)
      assert.ok(!labels.some(l => l !== box && x < l[2] && X > l[0] && y < l[3] && Y > l[1]), note)
    }
  }
})
