import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network, routes, stats, empty } from '../src/model.js'
import { applyJrKm } from '../src/jr-km.js'

const packs = JSON.parse(readFileSync('packs/catalog.json'))
const load = (k) => JSON.parse(gunzipSync(readFileSync('packs/' + packs[k].url)))
const net = network(load('atlas'))

function path(id, from, to) {
  const line = net.lines.get(id)
  const find = (name) => line.stations.find((s) => net.stations.get(s).name === name)
  const result = routes(line, find(from), find(to))[0]
  assert.ok(result?.length, id + ' ' + from + ' → ' + to)
  return result
}

test('新幹線の営業キロは全駅間を積み上げ、東京〜名古屋の重複乗車は一度だけ数える', () => {
  const book = empty()
  const id = 'l6b423752'
  book.rides.push({ keys: path(id, '名古屋', '東京') })
  assert.equal(stats(net, book, 'JR').total.used, 3660)
  book.rides.push({ keys: path(id, '東京', '新大阪') })
  const {group,total} = stats(net, book, 'JR', 'line')
  assert.equal(total.used, 5526)
  for (const [key, value] of Object.entries({
    [id]: 5526, l7861cc47: 6440, ld8fac3db: 2889, lb8708bd8: 696, leabde099: 7137,
    l4e8e0dec: 1488, l6d760d1f: 3036, l771bbe87: 1769, l91ffa7c4: 2936,
    'jr-kyoto': 428, 'jr-kobe': 879, 'jr-jy': 345, 'jr-osaka-loop': 217, lcd91dee7: 599,
  })) {
    assert.equal(group.get(key).km, value, key)
    assert.equal(group.get(key).unknown, 0, key)
  }
})

test('御茶ノ水〜三鷹は各駅停車・快速とも21.5 kmだが別記録', () => {
  const book = empty()
  for (const id of ['jr-jb', 'jr-jc']) {
    book.rides.push({ keys: path(id, '御茶ノ水', '三鷹') })
    assert.equal(stats(net, book, 'JR').total.used, 215 * book.rides.length)
  }
})

test('基準年以外への混入、未確認分岐への補間、既存距離の上書きを防ぐ', () => {
  const old = network(load('y2024'))
  assert.ok(![...old.lines.values()].filter(l => l.kind === 'JR').some(l => l.keys.some(k => old.edges.get(k).km > 0)))
  const all = stats(net, empty(), 'JR')
  assert.ok(all.total.count - all.total.unknown >= 4315)
  assert.equal(all.group.size, 6)
  for (const group of all.group.values()) assert.ok(group.km > 0)
  const branch = path('laf753565', '大垣', '垂井')
  assert.ok(!net.edges.get(branch[0]).km)
  const key = path('jr-kyoto', '新大阪', '大阪')[0]
  const edge = net.edges.get(key)
  const original = edge.km
  try {
    edge.km = 7
    applyJrKm(net)
    assert.equal(edge.km, 7)
  } finally {
    edge.km = original
  }
})

test('各駅間の一次資料がある区間と路線の合計しか照合できない区間を分ける', () => {
  const direct = (id, a, b) => {
    const edges = path(id, a, b).map(k => net.edges.get(k))
    return edges.every(e => e.km > 0 && !e.kmProvisional)
  }
  assert.equal(direct('l4e8e0dec', '新青森', '新函館北斗'), true)
  assert.equal(direct('l771bbe87', '長野', '上越妙高'), true)
  assert.equal(direct('l771bbe87', '高崎', '上越妙高'), false)
  assert.equal(direct('l97d3c718', '鳳', '東羽衣'), true)
  assert.equal(direct('l97d3c718', '鳳', '富木'), false)
  assert.equal(direct('l6b423752', '東京', '新大阪'), false)
  assert.equal(direct('jr-kyoto', '京都', '大阪'), false)
  const pairs = [...net.edges.values()].filter(e => e.line?.kind === 'JR' && e.km > 0)
  assert.equal(pairs.filter(e => !e.kmProvisional).length, 26)
  assert.equal(pairs.filter(e => e.kmProvisional).length, 4289)
})
