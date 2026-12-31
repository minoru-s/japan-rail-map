import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { covered, empty, network, norm, reconcileBook, routes, stats, validBook } from '../src/model.js'

// Small artificial graphs keep unit tests independent of the downloaded data.
// stats() exposes integer tenths of a kilometre.
function line(id, pairs, extra = {}) {
  return {
    id,
    name: id,
    operator: '東日本旅客鉄道',
    kind: 'JR',
    stations: [...new Set(pairs.flatMap(([a, b]) => [a, b]).filter(Boolean))],
    edges: pairs.map(([a, b, km]) => ({ a, b, km, path: [139, 35, 139.1, 35] })),
    ...extra,
  }
}
function setup(lines, labels = {}) {
  const stations = [...new Set(lines.flatMap((l) => l.stations))].map((id) => ({
    id,
    name: id,
    pref: '東京都',
    ...labels[id],
  }))
  return network({ date: '2025-12-31', lines, stations })
}
function ride(keys, date = '') {
  return { name: '試験用の乗車', keys: [...keys], date }
}

test('同一路線の往復、重なる登録、並行する線形の重複を一度だけ数える', () => {
  const net = setup([
    line('甲', [
      ['a', 'b', 4],
      ['b', 'a', 4],
      ['b', 'c', 6],
      ['', ''],
    ]),
    line('乙', [
      ['a', 'b', 4],
      ['b', 'c', 6],
    ]),
  ])
  const book = empty()
  const first = net.lines.get('甲')
  assert.equal(first.keys.length, 2)
  assert.equal(first.edges.at(-1).key, undefined)
  book.rides.push(ride(first.keys), ride(routes(first, 'c', 'a')[0], '2023-11-05'))
  assert.equal(covered(book).size, 2)
  const { total, group } = stats(net, book, '全体', 'line')
  assert.deepEqual(total, { km: 200, used: 100, count: 4, done: 2, unknown: 0 })
  assert.equal(group.get('甲').used, 100)
  assert.equal(group.get('乙').used, 0)
  book.rides.shift()
  assert.equal(stats(net, book).total.used, 100)
  book.rides.push(ride(net.lines.get('乙').keys))
  assert.equal(stats(net, book).total.used, 200)
})

test('営業キロの欠損を距離に含めず、後から補った値は再登録せず反映する', () => {
  const net = setup([
    line('甲', [
      ['a', 'b', 4],
      ['b', 'c', 6],
      ['c', 'd'],
    ]),
  ])
  const book = empty()
  book.rides.push(ride(['甲:a/b', '甲:c/d']))
  assert.deepEqual(stats(net, book).total, { km: 100, used: 40, count: 3, done: 2, unknown: 1 })
  net.edges.get('甲:c/d').km = 2
  assert.deepEqual(stats(net, book).total, { km: 120, used: 60, count: 3, done: 2, unknown: 0 })
})

test('一部が重なる区間を登録後、一方を削除しても共通区間は残る', () => {
  const net = setup([
    line('甲', [
      ['a', 'b', 4],
      ['b', 'c', 2],
      ['c', 'd', 4],
    ]),
  ])
  const l = net.lines.get('甲')
  const book = empty()
  book.rides.push(ride(routes(l, 'a', 'c')[0]), ride(routes(l, 'b', 'd')[0]))
  assert.equal(stats(net, book).total.used, 100)
  book.rides.shift()
  assert.equal(stats(net, book).total.used, 60)
  assert.deepEqual(covered(book), new Set(['甲:b/c', '甲:c/d']))
})

test('全国の踏破率は事業者ごとの比率を平均せず営業キロを合算して求める', () => {
  const net = setup([
    line('甲', [
      ['a', 'b', 30],
      ['b', 'c', 30],
    ]),
    line('乙', [['d', 'e', 10]], { kind: '私鉄', operator: '近畿日本鉄道' }),
  ])
  const book = empty()
  book.rides.push(ride(['甲:a/b', '乙:d/e']))
  const ratio = (kind) => {
    const { used, km } = stats(net, book, kind).total
    return used / km
  }
  assert.equal(ratio('JR'), 0.5)
  assert.equal(ratio('私鉄'), 1)
  assert.equal(ratio('全体'), 4 / 7)
})

test('県境区間を県別の未配分に含め、会社別と県別の合計を全国に合わせる', () => {
  const net = setup(
    [
      line('甲', [
        ['a', 'b', 1.1],
        ['b', 'c', 10],
      ]),
      line('乙', [['c', 'd', 2.2]], { kind: '私鉄', operator: '近畿日本鉄道' }),
    ],
    { c: { pref: '神奈川県' }, d: { pref: '神奈川県' } },
  )
  const book = empty()
  book.rides.push(ride(['甲:b/c', '乙:c/d']))
  const snapshot = structuredClone(book)
  const pref = stats(net, book, '全体', 'pref')
  assert.equal(pref.group.get('県境・未配分').used, 100)
  assert.equal(pref.group.get('東京都').km, 11)
  assert.equal(pref.group.get('神奈川県').km, 22)
  for (const report of [pref, stats(net, book), stats(net, book, '全体', 'line')]) {
    for (const k of Object.keys(report.total)) {
      assert.equal(
        [...report.group.values()].reduce((sum, g) => sum + g[k], 0),
        report.total[k],
        k,
      )
    }
  }
  assert.equal(stats(net, book).group.get('近鉄').used, 22)
  assert.equal(stats(net, book, 'JR').total.used, 100)
  assert.equal(stats(net, book, '公営').total.count, 0)
  assert.deepEqual(book, snapshot)
})

test('駅訪問は乗車、履歴削除、乗入会社の数とは独立している', () => {
  const net = setup([
    line('甲', [
      ['a', 'b', 1],
      ['b', 'c', 2],
      ['c', 'd', 3],
      ['d', 'e', 4],
    ]),
    line('乙', [['c', 'd']], { kind: '公営', operator: '東京都' }),
  ])
  const book = empty()
  book.rides.push({ ...ride(net.lines.get('甲').keys), from: 'a', to: 'e' })
  assert.equal(stats(net, book).stations, 5)
  assert.equal(stats(net, book).visits, 0)
  book.visits.push('c', 'c', '旧駅')
  assert.equal(stats(net, book).visits, 1)
  assert.equal(stats(net, book, '公営').stations, 2)
  assert.equal(stats(net, book, '公営').visits, 1)
  assert.equal(stats(net, book).total.used, 100)
  book.rides.length = 0
  assert.equal(stats(net, book).visits, 1)
  assert.equal(stats(net, book).total.used, 0)
  book.visits.length = 0
  assert.equal(stats(net, book).visits, 0)
})

test('全線登録時点の駅間を保持し、延伸は未乗車、廃止は現行集計から外す', () => {
  const old = setup([
    line('甲', [
      ['a', 'b', 4],
      ['b', 'c', 4],
      ['c', 'd', 2],
    ]),
  ])
  const book = empty()
  book.rides.push(ride(old.lines.get('甲').keys, '2023-05-12'))
  const extended = setup([
    line('甲', [
      ['a', 'b', 4],
      ['b', 'c', 4],
      ['c', 'd', 2],
      ['d', 'e', 2],
    ]),
  ])
  const after = stats(extended, book).total
  assert.deepEqual([after.used, after.km], [100, 120])
  const closed = setup([
    line('甲', [
      ['a', 'b', 4],
      ['b', 'c', 4],
    ]),
  ])
  assert.equal(stats(closed, book).total.used, 80)
  assert.equal(book.rides[0].keys.length, 3)
  assert.equal(book.rides[0].date, '2023-05-12')
})

test('分岐・環状線では接続済みの駅間だけを通り、逆回りも候補にする', () => {
  const l = setup([
    line('環', [
      ['a', 'b'],
      ['b', 'c'],
      ['b', 'd'],
      ['d', 'c'],
      ['u', 'v'],
    ]),
  ]).lines.get('環')
  assert.deepEqual(routes(l, 'a', 'c'), [
    ['環:a/b', '環:b/c'],
    ['環:a/b', '環:b/d', '環:c/d'],
  ])
  assert.deepEqual(routes(l, 'd', 'a', 1), [['環:b/d', '環:a/b']])
  for (const [a, b] of [
    ['a', 'a'],
    ['a', 'v'],
    ['a', ''],
    ['x', 'y'],
  ])
    assert.deepEqual(routes(l, a, b), [])
})

test('同じ駅間に複数の線形があっても長距離の経路を失わない', () => {
  const pairs = Array.from({ length: 16 }, (_, i) => [
    [String(i), String(i + 1)],
    [String(i + 1), String(i)],
  ]).flat()
  const l = setup([line('複', pairs)]).lines.get('複')
  const paths = routes(l, '0', '16')
  assert.equal(paths.length, 1)
  assert.equal(paths[0].length, 16)
})

test('駅名、かな、全角駅番号、ローマ字、事業者の略称で検索できる', () => {
  const net = setup(
    [line('中央線快速', [['a', 'b']], { code: 'JC', formal: '中央本線', numbers: { a: 'JC03' } })],
    { a: { name: '御茶ノ水', kana: 'おちゃのみず', en: 'Ochanomizu' } },
  )
  for (const q of ['御茶ノ水駅', 'オチャノミズ', 'ｵﾁｬﾉﾐｽﾞ', 'ＪＣ０３', 'OCHANOMIZU']) {
    assert.ok(net.stations.get('a').query.includes(norm(q)), q)
  }
  for (const q of ['中央本線', 'JR東日本', '東日本旅客鉄道', '中央線快速']) {
    assert.ok(net.lines.get('中央線快速').query.includes(norm(q)), q)
  }
  assert.equal(norm('Ōmi'), norm('omi'))
  assert.equal(norm('市ヶ谷駅'), norm('市ケ谷'))
})

test('バックアップは日付不明も含めて復元でき、不正な型を拒否する', () => {
  const book = empty()
  book.rides.push(ride(['甲:a/b']), ride(['甲:b/c'], '2023-08-04'))
  book.places.push({ name: '地点', lon: 136, lat: 35, z: 12 })
  assert.ok(validBook(JSON.parse(JSON.stringify(book))))
  for (const invalid of [
    {},
    { ...book, visits: [null] },
    { ...book, rides: [ride([null])] },
    { ...book, rides: [ride([], '2023')] },
    { ...book, places: [{ name: '欠損', lon: 0 }] },
  ])
    assert.ok(!validBook(invalid))
})

const dist = new URL('../dist/', import.meta.url)
const index = new URL('catalog.json', dist)
test(
  '配布データの駅、駅間、詳細タイル、過年度地図の参照を確認する',
  {
    skip: existsSync(index) ? false : 'ビルド前は単体テストのみ実行',
  },
  () => {
    const catalog = JSON.parse(readFileSync(index, 'utf8'))
    function load(key) {
      const entry = catalog[key]
      assert.ok(entry, key)
      const compressed = readFileSync(new URL(entry.url, dist))
      assert.equal(compressed.length, entry.bytes)
      return JSON.parse(gunzipSync(compressed))
    }
    function check(data) {
      const ids = new Set(data.stations.map((s) => s.id))
      assert.equal(ids.size, data.stations.length)
      assert.ok(ids.size > 8000)
      assert.equal(new Set(data.lines.map((l) => l.id)).size, data.lines.length)
      for (const l of data.lines) {
        const local = new Set(l.stations)
        assert.ok(
          [...local].every((id) => ids.has(id)),
          l.name,
        )
        for (const e of l.edges) {
          assert.ok(
            e.path.length >= 4 && e.path.length % 2 === 0 && e.path.every(Number.isFinite),
            l.name,
          )
          if (e.a || e.b) assert.ok(local.has(e.a) && local.has(e.b) && e.a !== e.b, l.name)
          if (e.km !== undefined) assert.ok(e.km > 0 && Number.isFinite(e.km), l.name)
        }
      }
    }
    const raw = load('atlas')
    check(raw)
    const net = network(raw)
    const sources = new Map(raw.lines.map((l) => [l.id, l]))
    const tiles = new Set()
    for (const key in catalog) {
      if (key.startsWith('tile')) {
        for (const [lid, i, p] of load(key)) {
          assert.ok(sources.get(lid)?.edges[i], lid + '/' + i)
          assert.ok(p.length >= 4 && p.length % 2 === 0 && p.every(Number.isFinite))
          tiles.add(lid + '/' + i)
        }
      } else if (/^y\d{4}$/.test(key)) {
        const past = load(key)
        check(past)
        assert.equal(past.date.slice(0, 4), key.slice(1))
        assert.ok(Array.isArray(past.diff))
      }
    }
    assert.equal(
      tiles.size,
      raw.lines.reduce((n, l) => n + l.edges.length, 0),
    )
    const station = (name) => net.ranked.find((s) => s.name === name)
    const ochanomizu = station('御茶ノ水').id
    const mitaka = station('三鷹').id
    const rapid = net.lines.get('jr-jc'),
      local = net.lines.get('jr-jb')
    assert.equal(rapid.numbers[ochanomizu], 'JC03')
    assert.equal(local.numbers[ochanomizu], 'JB18')
    assert.equal(rapid.numbers[mitaka], 'JC12')
    assert.equal(local.numbers[mitaka], 'JB01')
    assert.ok(!rapid.stations.includes(station('水道橋').id))
    const path = routes(rapid, ochanomizu, mitaka)[0]
    assert.ok(path?.length)
    assert.ok(routes(local, ochanomizu, mitaka)[0].length > path.length)
    const book = empty()
    book.rides.push(ride(path))
    const report = stats(net, book, 'JR', 'line')
    assert.equal(report.group.get(local.id).done, 0)
    assert.equal(report.group.get(rapid.id).done, path.length)
    assert.equal(report.visits, 0)
    const osaka = station('大阪').id
    const kyoto = net.lines.get('jr-kyoto'),
      kobe = net.lines.get('jr-kobe')
    assert.equal(kyoto.code, 'A')
    assert.equal(kobe.code, 'A')
    assert.equal(kyoto.stations.at(-1), osaka)
    assert.equal(kobe.stations[0], osaka)
    assert.notEqual(station('桑名').id, station('西桑名').id)
    const ginza = raw.lines.find((l) => l.name === '銀座線' && l.operator === '東京地下鉄')
    assert.equal(stats(net, book, '全体', 'line').group.get(ginza.id).km, 142)
    const chuo = raw.lines.find((l) => l.name === '中央線' && l.operator === '東日本旅客鉄道')
    const takao = chuo.stations.find((s) => net.stations.get(s).name === '高尾')
    assert.ok(routes(chuo, takao, station('みどり湖').id).length)
    assert.ok(local.query.includes(norm('中央・総武線各駅停車')))
  },
)

test('案内名と原典名の検索、名城線一周と旧区間の乗車記録・お気に入りを両立する', () => {
  const dir = new URL('../packs/', import.meta.url)
  const catalog = JSON.parse(readFileSync(new URL('catalog.json', dir)))
  for (const key of Object.keys(catalog).filter((k) => k === 'atlas' || /^y\d{4}$/.test(k))) {
    const raw = JSON.parse(gunzipSync(readFileSync(new URL(catalog[key].url, dir))))
    const net = network(raw)
    const lines = [...net.lines.values()]
    const byName = (name) => lines.find((l) => l.name === name)
    const numbers = lines.filter((l) => l.name.includes('号線'))
    assert.deepEqual(numbers.map((l) => [l.operator, l.name]).sort(), [
      ['千葉都市モノレール', '1号線'],
      ['千葉都市モノレール', '2号線'],
    ])
    for (const name of [
      '御堂筋線',
      '今里筋線',
      '七隈線',
      'アストラムライン',
      '銀座線',
      '名港線',
      'グリーンライン',
    ])
      assert.ok(byName(name), key + name)
    assert.equal(byName('ブルーライン').stations.length, 32)
    const tsuru = byName('鶴舞線')
    assert.equal(tsuru.color, '#00a1e9')
    assert.ok(tsuru.query.includes(norm('３号線鶴舞線')))
    const m = byName('名城線')
    assert.equal(lines.filter((l) => l.name === '名城線').length, 1)
    assert.equal(m.stations.length, 28)
    assert.equal(m.keys.length, 28)
    for (const id of m.stations) {
      assert.equal(m.adj.get(id).length, 2)
      assert.equal(net.stations.get(id).lines.filter((l) => l.name === '名城線').length, 1)
    }
    const ways = routes(m, m.stations[0], m.stations[11])
    assert.deepEqual(
      ways.map((p) => p.length).sort((a, b) => a - b),
      [11, 17],
    )
    const old = raw.lines.find((l) => l.name === '4号線名城線')
    const book = empty()
    book.favorites = ['l:' + m.id, 'l:' + old.id, 's:' + m.stations[3]]
    book.rides = [{ line: old.id, name: old.name, date: '2024-11-11', keys: old.keys }]
    const restored = reconcileBook(book, net)
    assert.deepEqual(restored.favorites, ['l:' + m.id, 's:' + m.stations[3]])
    assert.deepEqual(restored.rides, [{ ...book.rides[0], line: m.id, name: '名城線' }])
    assert.equal(stats(net, restored, '全体', 'line').group.get(m.id).done, 17)
    assert.deepEqual(reconcileBook(restored, net), restored)
  }
})
