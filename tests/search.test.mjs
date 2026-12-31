import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network } from '../src/model.js'
import { searchNetwork, stationSubtitle } from '../src/search.js'

const dir = new URL('../packs/', import.meta.url)
const catalog = JSON.parse(readFileSync(new URL('catalog.json', dir)))
const load = (key) => network(JSON.parse(gunzipSync(readFileSync(new URL(catalog[key].url, dir)))))
const net = load('atlas')
const top = (q, n, model = net) =>
  searchNetwork(model, q)
    .slice(0, n)
    .map((s) => s.name)

test('会社名を省いた駅名・読みは路線や事業者の部分一致より上に表示する', () => {
  for (const q of ['名古屋駅', 'ナゴヤ', 'ＮＡＧＯＹＡ']) {
    assert.deepEqual(top(q, 3), ['名古屋', '近鉄名古屋', '名鉄名古屋'], q)
  }
  for (const q of ['四日市', 'よっかいち', 'Yokkaichi']) {
    assert.deepEqual(top(q, 3), ['近鉄四日市', '四日市', 'あすなろう四日市'], q)
  }
  assert.deepEqual(top('ＪＲ 四日市駅', 1), ['四日市'])
  assert.deepEqual(top('船橋', 2), ['船橋', '京成船橋'])
  assert.deepEqual(top('名古屋', 3, load('y2021')), ['名古屋', '近鉄名古屋', '名鉄名古屋'])
})

test('同じ通称の駅でも駅IDをまとめず、会社名で絞れる', () => {
  const umeda = searchNetwork(net, '梅田').slice(0, 3)
  assert.deepEqual(
    umeda.map((s) => s.name),
    ['梅田', '大阪梅田', '大阪梅田'],
  )
  assert.equal(new Set(umeda.map((s) => s.id)).size, 3)
  for (const company of ['阪急', '阪神']) {
    const first = searchNetwork(net, company + '梅田')[0]
    assert.equal(first.name, '大阪梅田')
    assert.ok(stationSubtitle(first).includes(company))
  }
  for (const q of ['難波', 'なんば', 'Namba']) {
    const stations = searchNetwork(net, q).slice(0, 4)
    assert.deepEqual(stations.map((s) => s.name).sort(), ['JR難波', '大阪難波', '難波', '難波'])
    assert.equal(new Set(stations.map((s) => s.id)).size, 4)
  }
  assert.deepEqual(top('近鉄難波', 1), ['大阪難波'])
  assert.match(stationSubtitle(searchNetwork(net, '南海なんば')[0]), /南海/)
  assert.deepEqual(
    top('大阪', 6)
      .filter((n) => n === '大阪難波' || n === '大阪梅田')
      .sort(),
    ['大阪梅田', '大阪梅田', '大阪難波'],
  )
})

test('路線名・会社名付き路線名・駅番号・旧表記を維持し、同一駅は重複しない', () => {
  for (const [q, name] of [
    ['近鉄名古屋線', '名古屋線'],
    ['阪急京都線', '京都線'],
    ['Ｅ３９', '津'],
    ['３号線鶴舞線', '鶴舞線'],
    ['御茶ノ水駅', '御茶ノ水'],
    ['ｵﾁｬﾉﾐｽﾞ', '御茶ノ水'],
  ]) {
    assert.deepEqual(top(q, 1), [name], q)
  }
  for (const q of ['京成', 'うめだ', '神戸三宮', '名古屋', '四日市', '難波', '新宿']) {
    const results = searchNetwork(net, q)
    assert.equal(new Set(results).size, results.length, q)
  }
  assert.deepEqual(searchNetwork(net, ' '), [])
  assert.deepEqual(searchNetwork(net, '阪急四日市'), [])
  assert.deepEqual(searchNetwork(net, '近鉄梅田'), [])
})
