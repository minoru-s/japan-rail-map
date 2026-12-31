import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { empty, network, stats, reconcileBook, validBook } from '../src/model.js'
import { patterns, resolveService, serviceIndex, serviceRide } from '../src/services.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const net = network(JSON.parse(gunzipSync(readFileSync('packs/' + catalog.atlas.url))))
const { all, byLine } = serviceIndex(net)
const find = (name, section) => [...all.values()].find((p) =>
  p.name === name && (!section || p.section === section))
const station = (item, name) => item.path.find((s) => net.stations.get(s.id).name === name).id

test('全列車が駅順・実際の隣接・出典・乗車キーに対応する', () => {
  assert.equal(all.size, patterns.length)
  assert.ok(byLine.size >= 100)
  for (const item of all.values()) {
    const { path, display } = item
    assert.ok(item.sources.length > 0)
    for (const url of item.sources) assert.equal(new URL(url).protocol, 'https:')
    const names = path.map(({ id }) => net.stations.get(id).name)
    assert.equal(new Set(path.map((s) => s.id)).size, path.length)
    if (item.stops !== '*') {
      assert.deepEqual(names.filter((_, i) => display.stops.has(path[i].id)), item.stops.split(/\s+/))
    }
    assert.equal(display.keys.size, path.length - 1)
    const keys = [...display.keys]
    for (let i = 1; i < path.length; i++) {
      const e = net.edges.get(keys[i - 1])
      assert.equal(e.line.id, path[i].line.id)
      assert.ok(e.a === path[i].id && e.b === path[i-1].id || e.a === path[i-1].id && e.b === path[i].id)
    }
    for (const l of item.lines) assert.ok(byLine.get(l.id).includes(item))
  }
})
test('時点差・乗り換えの混入・未知の駅を黙って補完しない', () => {
  assert.equal(serviceIndex({ ...net, date: '2024-12-31' }).all.size, 0)
  const nozomi = patterns[find('のぞみ').index]
  assert.throws(() => resolveService(net, { ...nozomi, some: '静岡 架空' }), /停車駅不明/)
  assert.throws(() => resolveService(net, { ...nozomi, some: '東京' }), /重複/)
  assert.throws(() => resolveService(net, {
    ...nozomi, parts: [...nozomi.parts, ['l7861cc47', '岡山', '広島']],
  }), /接続駅/)
})
test('ひかりの一部停車と通過を区別し、快速の平日・土休日差も反映', () => {
  const p = find('ひかり')
  const tokyo = station(p, '東京')
  assert.ok(p.display.some.has(station(p, '三島')))
  assert.ok(serviceRide(p, tokyo, station(p, '静岡')))
  assert.equal(serviceRide(p, tokyo, station(p, '掛川')), null)
  assert.equal(serviceRide(p, tokyo, tokyo), null)
  for (const [name, flag] of [['快速（平日）',true], ['快速（土休日）',false]]) {
    const jc = find(name, '東京〜高尾')
    assert.equal(jc.display.stops.has(station(jc, '高円寺')), flag)
  }
})
test('直通乗車を一度だけ保存。逆方向や再乗車で重複せず、乗入先だけの登録も可能', () => {
  const p = find('のぞみ9号')
  const tokyo = station(p, '東京'), osaka = station(p, '新大阪'), hiroshima = station(p, '広島')
  const ride = serviceRide(p, tokyo, hiroshima)
  const reverse = serviceRide(p, hiroshima, tokyo)
  assert.deepEqual(ride.keys, reverse.keys.toReversed())
  assert.deepEqual(ride.through, ['l6b423752', 'l7861cc47'])
  assert.deepEqual(serviceRide(p, osaka, hiroshima).through, ['l7861cc47'])
  const book = empty()
  book.rides = [ride, reverse].map((r) => ({ ...r, date: '', year: 2025 }))
  assert.ok(validBook(book))
  assert.deepEqual(reconcileBook(book, net), book)
  const result = stats(net, book, 'JR', 'line')
  assert.equal(result.group.get('l6b423752').used, 5526)
  assert.equal(result.group.get('l7861cc47').used, 3416)
  assert.equal(result.total.used, 8942)
  assert.equal(result.visits, 0)
})
test('神戸三宮〜近鉄奈良は4系統連続し、通過駅で乗り換え扱いにならない', () => {
  const p = find('快速急行', '神戸三宮〜近鉄奈良')
  const full = serviceRide(p, p.path[0].id, p.path.at(-1).id)
  assert.equal(full.through.length, 4)
  assert.equal(new Set(p.lines.map((l) => l.operator)).size, 2)
  const f = find('Fライナー')
  assert.equal(f.lines.length, 4)
})

test('並走線だけにホームがある駅は普通列車でも通過。乗降専用駅と列車の方向を尊重する', () => {
  const nankai = find('普通', '難波〜和歌山市')
  for (const name of ['今宮戎', '萩ノ茶屋']) {
    assert.ok(!nankai.display.stops.has(station(nankai, name)))
    assert.equal(serviceRide(nankai, station(nankai, name), nankai.path.at(-1).id), null)
  }
  const th = find('THライナー（恵比寿行き）')
  const ride = (a, b) => serviceRide(th, station(th, a), station(th, b))
  assert.ok(ride('久喜', '上野'))
  assert.equal(ride('上野', '久喜'), null)
  assert.equal(ride('上野', '恵比寿'), null)
  assert.equal(ride('久喜', '新越谷'), null)
  assert.equal(ride('恵比寿', '霞ヶ関'), null)
})

test('補助資料の駅間距離を集計から外しても、通った区間や乗車履歴は維持する', () => {
  const p = find('のぞみ')
  const book = empty()
  book.rides.push(serviceRide(p, p.path[0].id, p.path.at(-1).id))
  const any = stats(net, book, 'JR', 'line').total
  const direct = stats(net, book, 'JR', 'line', true).total
  assert.ok(any.provisional > 0)
  assert.equal(direct.unknown, any.unknown + any.provisional)
  assert.equal(direct.done, any.done)
  assert.equal(direct.count, any.count)
  assert.equal(book.rides[0].keys.length, 16)
})
test('ブラウザーの起動に必要なモジュールがすべて解決できる', async () => {
  // Module linking must finish before the entry point first touches the DOM.
  await assert.rejects(import('../src/app.js'), /document is not defined/)
})
