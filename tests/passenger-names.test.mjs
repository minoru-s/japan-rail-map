import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network, stats, empty } from '../src/model.js'
import { stationResources } from '../src/official.js'
import { stationContent } from '../src/station-ui.js'
import { searchNetwork, stationSubtitle } from '../src/search.js'
import {
  passengerOperator, operatorDetail, operatorLabels, routeName, lineSubtitle,
} from '../src/passenger-names.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const load = (key) => network(JSON.parse(gunzipSync(readFileSync('packs/' + catalog[key].url))))
const net = load('atlas')
const station = (name) => net.ranked.find((s) => s.name === name)
const top = (query) => searchNetwork(net, query)[0]
const guides = (name) => stationResources(station(name))

test('北千住の路線・時刻表・検索でTXの名称を揃え、会社名は路線詳細と検索で維持', () => {
  const kita = station('北千住')
  const tx = kita.lines.find((l) => l.code === 'TX')
  const html = stationContent(net, kita, true, false)
  assert.doesNotMatch(html + stationSubtitle(kita), /首都圏新都市鉄道/)
  assert.equal(html.match(/<b>つくばエクスプレス<\/b>/g).length, 2)
  assert.equal(lineSubtitle(tx, kita.id), '')
  assert.equal(operatorDetail(tx), '首都圏新都市鉄道')
  for (const q of ['つくばエクスプレス', 'ＴＸ', '首都圏新都市鉄道']) {
    assert.equal(top(q)?.id, tx.id, q)
    assert.equal(top(q + ' 北千住駅')?.id, kita.id, q)
  }
  assert.equal(top('常磐新線')?.id, tx.id)
  assert.equal(top('TX05')?.id, kita.id)
})

test('都営地下鉄・都電・ライナーを区別し、過年の上野懸垂線を地下鉄にしない', () => {
  const s = station('新御徒町')
  assert.match(stationSubtitle(s), /都営地下鉄・つくばエクスプレス/)
  assert.doesNotMatch(stationContent(net, s, true, false), /東京都交通局|首都圏新都市鉄道/)
  for (const q of ['東京都交通局', '都営地下鉄', '都営']) {
    assert.equal(top(q + '大江戸線')?.name, '大江戸線')
    assert.equal(top(q + '新御徒町')?.id, s.id)
  }
  assert.deepEqual(guides('熊野前').map((r) => r.operator).sort(),
    ['日暮里・舎人ライナー', '東京さくらトラム（都電荒川線）'].sort())
  assert.equal(top('都電荒川線熊野前')?.name, '熊野前')
  assert.equal(top('都営地下鉄熊野前'), undefined)
  const past = load('y2021')
  const ueno = [...past.lines.values()].find((l) => l.name === '上野懸垂線')
  assert.notEqual(passengerOperator(ueno), '都営地下鉄')
  assert.equal(searchNetwork(past, 'TX北千住')[0]?.name, '北千住')
})

test('東武の愛称は伊勢崎線のTS区間に限り、押上・境界駅・TI区間・支線を区別', () => {
  const line = top('東武スカイツリーライン')
  assert.equal(line.id, top('伊勢崎線').id)
  assert.equal(routeName(line, station('北千住').id), '東武スカイツリーライン')
  assert.equal(top('スカイツリーライン押上')?.name, '押上')
  assert.equal(routeName(line, station('東武動物公園').id), '東武スカイツリーライン・伊勢崎線')
  assert.equal(routeName(line, station('久喜').id), '伊勢崎線')
  assert.equal(top('東武スカイツリーライン久喜'), undefined)
  assert.equal(routeName(top('東武大師線'), station('西新井').id), '大師線')
})

test('旅客向け名称と運営者名から同じ路線を検索できる', () => {
  for (const [brand, operator, name] of [
    ['大阪メトロ', '大阪市高速電気軌道', '御堂筋線'],
    ['Osaka Metro', '大阪市高速電気軌道', '御堂筋線'],
    ['名古屋市営地下鉄', '名古屋市交通局', '鶴舞線'],
    ['嵐電', '京福電気鉄道', '北野線'],
    ['ことでん', '高松琴平電気鉄道', '琴平線'],
    ['京都丹後鉄道', 'WILLER TRAINS', '宮福線'],
    ['北九州モノレール', '北九州高速鉄道', '小倉線'],
  ]) {
    assert.equal(top(brand + name)?.name, name, brand)
    assert.equal(top(operator + name)?.id, top(brand + name).id, operator)
  }
  assert.equal(top('ゆいレール那覇空港')?.name, '那覇空港')
  assert.equal(passengerOperator(top('名古屋ガイドウェイバス')), 'ゆとりーとライン')
  assert.equal(passengerOperator(top('叡山ケーブル')), '叡山ケーブル')
  assert.match(stationContent(net, station('後楽園'), true, false), /都営地下鉄/)
})

test('共有駅ページに両者を載せ、別ブランドの案内や市内電車のリンクを落とさない', () => {
  assert.equal(guides('小竹向原').length, 1)
  assert.equal(guides('小竹向原')[0].operator, '東京メトロ・西武')
  assert.ok(guides('新開地').some((r) => r.operator.includes('阪急') && r.operator.includes('阪神')))
  assert.ok(guides('古町').some((r) => !r.direct && r.operator === '伊予鉄 市内電車'))
  assert.equal(guides('電鉄富山駅・エスタ前').length, 1)
  assert.equal(guides('南富山駅前')[0].url, guides('岩瀬浜')[0].url)
  assert.equal(guides('電鉄富山')[0].operator, '富山地鉄')
  assert.equal(top('富山地鉄市内電車南富山駅前')?.name, '南富山駅前')
  assert.equal(top('富山地鉄市内電車宇奈月温泉'), undefined)
})

test('全国の表示名を検証し、乗車距離の事業者別集計は元の単位を保つ', () => {
  const labels = operatorLabels(net)
  for (const l of net.lines.values()) {
    assert.ok(passengerOperator(l) && operatorDetail(l) && labels.get(l.operatorName), l.id)
    assert.notEqual(routeName(l), lineSubtitle(l), l.id)
  }
  for (const s of net.ranked) {
    const links = stationResources(s)
    assert.equal(new Set(links.map((r) => r.url)).size, links.length, s.name)
  }
  const { group } = stats(net, empty())
  assert.equal(labels.get('東京都交通局'), '都営交通')
  assert.ok(group.has('東京都交通局') && group.has('首都圏新都市鉄道'))
  assert.equal(group.has('都営地下鉄'), false)
  assert.equal(group.has('つくばエクスプレス'), false)
})
