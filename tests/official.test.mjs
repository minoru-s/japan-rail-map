import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { empty, network, reconcileBook, routes, stats } from '../src/model.js'
import { searchNetwork } from '../src/search.js'
import { paintData } from '../src/painter.js'
import { guides } from '../src/official-data.js'
import { guideDate, stationResources } from '../src/official.js'

const packs = JSON.parse(readFileSync('packs/catalog.json'))
const load = (k) => JSON.parse(gunzipSync(readFileSync('packs/' + packs[k].url)))
const atlas = load('atlas')
const net = network(atlas)
const lines = [...net.lines.values()]
const station = (l, name) =>
  net.stations.get(l.stations.find((id) => net.stations.get(id).name === name))
const line = (op, name) => lines.find((l) => l.operator === op && l.name === name)

test('全国の収録系統に参照先があり、駅別リンク・番号は当該系統の停車駅に限定される', () => {
  assert.equal(net.date, guideDate)
  assert.equal(new Set(lines.map((l) => l.operator)).size, 176)
  const used = new Set()
  function check(url) {
    const u = new URL(url)
    assert.ok(
      u.protocol === 'https:' ||
        (u.protocol === 'http:' &&
          ['seikan-tunnel-museum.jp', 'www.nagatetsu.co.jp'].includes(u.hostname)),
      url,
    )
    assert.equal(u.username + u.password, '')
  }
  for (const l of lines) {
    const id = l.splitFrom || l.id
    used.add(id)
    for (const part of l.continuations || []) used.add(part.id)
    assert.equal(l.guide, guides[id].source)
    check(l.guide)
    assert.ok(guides[id].verified || guides[id].note)
    if (l.brand) {
      check(l.brand.source)
      assert.ok(l.brand.note)
      assert.match(l.color, /^#[\da-f]{6}$/i)
    }
    const unique = new Set()
    for (const [s, code] of Object.entries(l.numbers)) {
      assert.ok(l.stations.includes(s))
      assert.ok(code && !unique.has(code), l.name + ' ' + code)
      unique.add(code)
    }
    for (const [s, url] of Object.entries(l.links)) {
      assert.ok(l.stations.includes(s))
      check(url)
    }
  }
  assert.deepEqual(used, new Set(Object.keys(guides)))
  for (const g of Object.values(guides)) for (const ref of g.extraSources || []) check(ref)
  let numbered = 0,
    direct = 0
  for (const s of net.ranked) {
    const resources = stationResources(s)
    assert.ok(resources.length)
    assert.equal(resources.length, new Set(resources.map((r) => r.url)).size)
    if (s.lines.some((l) => l.numbers?.[s.id])) numbered++
    if (resources.some((r) => r.direct)) direct++
  }
  assert.ok(numbered >= 5219 && direct >= 8516)
  assert.ok(lines.filter((l) => l.brand).length >= 539)
  assert.ok(!JSON.stringify(paintData(net)).includes('https://'))
})

test('路線案内に一駅だけのページを流用しない。全駅が同一ページ内のときは許容する', () => {
  for (const l of lines) {
    const pages = Object.values(l.links)
    if (pages.includes(l.guide)) {
      assert.ok(pages.every((url) => url.split('#')[0] === l.guide), l.operator + l.name)
    }
  }
  assert.equal(net.lines.get('l5b5196ca').guide, 'https://www.yurikamome.co.jp/station-timetable/search.html')
  assert.equal(net.lines.get('l732999af').guide, 'https://www.manyosen.co.jp/ride/')
  assert.equal(net.lines.get('lbd774ec3').guide, 'https://www.meitetsu.co.jp/train/station_info/index.html')
  // 岡山駅前は東山行きと清輝橋行きで別のPDF。両方を選べる一覧へ。
  assert.equal(stationResources(net.stations.get('s7337'))[0].url, 'https://okayama-kido.co.jp/tram/route-map/')
})

test('函館市電は全4区間が公式の路線案内、26電停が各電停の時刻表を開く', () => {
  const tram = lines.filter((l) => l.operator === '函館市')
  assert.equal(tram.length, 4)
  const stops = new Set()
  for (const l of tram) {
    assert.equal(l.guide, 'https://www.city.hakodate.hokkaido.jp/docs/2014012100267/')
    for (const id of l.stations) {
      const number = l.numbers[id].slice(-2)
      const url = 'https://icas.hakodatecitytram.com/time/T/' + number + '.html'
      assert.equal(l.links[id], url)
      const resources = stationResources(net.stations.get(id)).filter((r) => r.operator === '函館市電')
      assert.deepEqual(resources.map((r) => r.url), [url])
      stops.add(url)
    }
  }
  assert.equal(stops.size, 26)
})

test('松浦鉄道と長崎電気軌道は公式の駅別時刻表へ。野中の個別IDと市役所の系統を区別する', () => {
  const matsuura = net.lines.get('ledf95dc1')
  assert.equal(matsuura.guide, 'https://matutetu.com/pages/920/')
  assert.equal(Object.keys(matsuura.links).length, 57)
  assert.equal(matsuura.links[station(matsuura, '野中').id], 'https://matutetu.com/pages/565/')
  const tram = lines.filter((l) => l.operator === '長崎電気軌道')
  const urls = new Set()
  for (const l of tram) {
    assert.equal(l.guide, 'https://www.naga-den.com/pages/9')
    for (const id of l.stations) {
      assert.match(l.links[id], /^https:\/\/www\.naga-den\.com\/pages\/\d+\/$/)
      urls.add(l.links[id])
    }
  }
  assert.equal(urls.size, 39)
  const cityHall = station(net.lines.get('l1a975e3e'), '市役所')
  assert.deepEqual(stationResources(cityHall).map((r) => r.url).sort(),
    ['https://www.naga-den.com/pages/1434/', 'https://www.naga-den.com/pages/1440/'])
})

test('名古屋、東京、北陸、四国の駅番号を検索し、異なる事業者と時刻表を区別する', () => {
  for (const [op, route, name, code] of [
    ['名古屋市', '鶴舞線', '鶴舞', 'T10'],
    ['東海旅客鉄道', '中央線', '鶴舞', 'CF02'],
    ['名古屋市', '上飯田線', '上飯田', 'K01'],
    ['名古屋市', '上飯田線', '平安通', 'K02'],
    ['東京地下鉄', '丸ノ内線', '後楽園', 'M22'],
    ['東京地下鉄', '南北線', '後楽園', 'N11'],
    ['名古屋鉄道', '犬山線', '名鉄名古屋', 'NH36'],
    ['名古屋鉄道', '各務原線', '犬山', 'IY15'],
    ['名古屋鉄道', '豊田線', '豊田市', 'MY07'],
    ['北陸鉄道', '浅野川線', '内灘', 'A12'],
    ['高松琴平電気鉄道', '琴平線', '伏石', 'K04A'],
    ['高松琴平電気鉄道', '琴平線', '三条', 'K04'],
  ]) {
    const l = line(op, route),
      s = station(l, name)
    assert.equal(l.numbers[s.id], code, op + route + name)
    assert.ok(searchNetwork(net, code).includes(s))
  }
  const res = (op, route, name) => stationResources(station(line(op, route), name))
  const korakuen = res('東京地下鉄', '丸ノ内線', '後楽園')
  assert.equal(korakuen.filter((r) => r.operator === '東京メトロ').length, 1)
  assert.match(korakuen[0].url, /tokyometro\.jp\/station\/korakuen\//)
  const tsurumai = res('名古屋市', '鶴舞線', '鶴舞')
  assert.ok(tsurumai.some((r) => decodeURI(r.url).endsWith('name=鶴舞')))
  assert.ok(tsurumai.some((r) => r.url.includes('jr-central.co.jp/')))
  assert.ok(
    res('三岐鉄道', '三岐線', '大矢知').some((r) => !r.direct && r.label.includes('路線案内')),
  )
})

test('JR東日本は全駅で路線を一つの駅情報ページにまとめ、駅IDの先頭の0を除く', () => {
  const urls = new Set()
  for (const s of net.ranked) {
    const east = s.lines.filter((l) => l.operator === '東日本旅客鉄道')
    if (!east.length) continue
    const links = stationResources(s).filter((r) => r.operator === 'JR東日本')
    assert.equal(links.length, 1, s.name)
    const [link] = links
    assert.match(link.url, /^https:\/\/www\.jreast\.co\.jp\/estation\/station\/info\.aspx\?StationCd=[1-9]\d*$/, s.name)
    assert.deepEqual(link.lineIds, east.map((l) => l.id), s.name)
    assert.ok(!urls.has(link.url), s.name)
    urls.add(link.url)
  }
  assert.ok(urls.size >= 1626)
  const ochanomizu = station(net.lines.get('jr-jc'), '御茶ノ水')
  assert.ok(stationResources(ochanomizu).some((r) => r.url.endsWith('StationCd=384')))
})

test('運行系統の統合・延伸後も旧区間の記録を維持し、途中の通過駅に誤った停車記号を置かない', () => {
  for (const [id, start, end] of [
    ['l258fa3f0', '盛', '久慈'],
    ['l732999af', '高岡駅', '越ノ潟'],
    ['ld45edee8', '近鉄富田', '西藤原'],
    ['lb5aaf0c8', '名鉄名古屋', '新鵜沼'],
    ['l9721c360', '犬山', '名鉄岐阜'],
    ['le28c1a8e', '赤池', '豊田市'],
    ['jr-sagano', '京都', '園部'],
    ['jr-takarazuka', '大阪', '篠山口'],
    ['jr-kinokuni', '新宮', '和歌山'],
    ['jr-wadamisaki', '兵庫', '和田岬'],
  ]) {
    const l = net.lines.get(id)
    const path = routes(l, station(l, start).id, station(l, end).id)
    assert.equal(path.length, 1, l.name)
    assert.deepEqual(new Set(path[0]), new Set(l.keys))
    assert.equal(l.stations.length, l.keys.length + 1)
    assert.ok(searchNetwork(net, l.name).includes(l))
  }
  for (const name of ['今宮戎', '萩ノ茶屋']) {
    const s = station(net.lines.get('l5af6b9d7'), name)
    assert.deepEqual(
      s.lines.map((l) => l.name),
      ['高野線'],
    )
    assert.ok(!net.lines.get('l16227e20').stations.includes(s.id))
  }
  const old = atlas.lines.find((l) => l.id === 'l66379019')
  const book = reconcileBook(
    {
      ...empty(),
      favorites: ['l:' + old.id],
      rides: [{ line: old.id, name: old.name, keys: old.keys, date: '2024-05-01' }],
    },
    net,
  )
  assert.equal(book.favorites[0], 'l:l258fa3f0')
  assert.equal(book.rides[0].name, 'リアス線')
  assert.equal(stats(net, book, '全体', 'line').group.get('l258fa3f0').done, old.keys.length)
  const keys = lines.flatMap((l) => l.keys)
  assert.equal(keys.length, net.edges.size)
  assert.equal(new Set(keys).size, keys.length)
  for (const l of lines) for (const k of l.keys) assert.equal(net.edges.get(k).line.id, l.id)
  const oldMap = network(load('y2021'))
  assert.ok([...oldMap.lines.values()].every((l) => !l.guide && !l.links))
})
