import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { esc, network } from '../src/model.js'
import { stationResources } from '../src/official.js'
import { badge, stationContent } from '../src/station-ui.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const net = network(JSON.parse(gunzipSync(readFileSync('packs/' + catalog.atlas.url))))
const find = (name) => net.ranked.find((s) => s.name === name)
const guidePage = (ui) => ui.split('id="page-guide"')[1].split('<div class="station-page"')[0]
const guide = (name) => guidePage(stationContent(net, find(name), true, false))

test('現行地図の全駅で路線・徒歩連絡・公式リンクを過不足なく表示する', () => {
  for (const s of net.ranked) {
    const ui = stationContent(net, s, true, false)
    const guides = stationResources(s)
    const walks = net.walks.filter((pair) => pair.includes(s.id))
    assert.equal(ui.match(/data-act="line"/g)?.length || 0, s.lines.length, s.name)
    assert.equal(ui.match(/data-act="station"/g)?.length || 0, walks.length, s.name)
    const tabs = [...ui.matchAll(/role="tab" id="tab-(\w+)"/g)].map((m) => m[1])
    assert.deepEqual(tabs, walks.length ? ['guide', 'walk', 'routes'] : ['guide', 'routes'], s.name)
    assert.match(ui, /id="tab-guide"[^>]+aria-selected="true" tabindex="0">時刻表・駅情報</, s.name)
    assert.match(ui, /id="page-guide" role="tabpanel" aria-labelledby="tab-guide">/, s.name)
    assert.match(ui, /id="page-routes"[^>]+ hidden>/, s.name)
    const page = guidePage(ui)
    assert.equal(page.match(/<a class="guide-link"/g)?.length || 0, guides.length, s.name)
    assert.equal(page.match(/class="guide-route"/g)?.length || 0, s.lines.length, s.name)
    for (const l of s.lines) assert.ok(page.includes(badge(l, s.id)), s.name + l.name)
    for (const g of guides) assert.ok(page.includes('href="' + esc(g.url) + '" target="_blank" rel="noopener noreferrer"'))
    assert.ok(!ui.includes('d="undefined"'))
  }
})
test('同一事業者の時刻表と駅情報、複数の駅番号、徒歩での乗換先を区別する', () => {
  const tokyo = guide('東京')
  assert.match(tokyo, />時刻表<.*>駅情報・構内図</)
  assert.equal(tokyo.match(/<b>JR東日本<\/b>/g).length, 1)
  const toride = guide('取手')
  assert.match(toride, /--line:#00c18a">JJ10<\/em>/)
  assert.match(toride, /--line:#a8a49e">JL32<\/em>/)
  const nagoya = stationContent(net, find('名古屋'), true, true)
  assert.match(nagoya, /徒歩乗換<span>2/)
  assert.match(nagoya, /近鉄名古屋/)
  assert.match(nagoya, /名鉄名古屋/)
  assert.match(nagoya, /aria-pressed="true"/)
  assert.match(guide('岩瀬浜'), />路線案内</)
  assert.doesNotMatch(guide('岩瀬浜'), /時刻表/)
})
test('案内先ごとに各社の路線色と番号を表示し、共用ページでも所属線を落とさない', () => {
  const kita = guide('北千住')
  assert.match(kita, /東京メトロ.*#c8bfb3">H22<.*日比谷線.*#0ab267">C18<.*千代田線/)
  assert.match(kita, /JR東日本.*#00c18a">JJ05<.*東武鉄道.*#0072bc">TS09<.*#003b83">TX05<.*<b>つくばエクスプレス<\/b>/)
  assert.match(guide('武蔵小杉'), /東急.*>TY11<.*>MG11</)
  assert.match(guide('津'), /badge solid" style="--line:#1b3db0">E39<.*名古屋線/)
  const joint = guide('小竹向原')
  assert.equal(joint.match(/<a /g).length, 1)
  assert.match(joint, /<b>東京メトロ<\/b>.*>F06<.*>Y06<.*<b>西武<\/b>.*>SI37</)
})
test('路線名と駅番号は案内欄にまとめ、外部サイトを開くボタンはリンク先ごとに分ける', () => {
  const entries = guide('天王寺').split('<div class="guide-entry">').slice(1)
  assert.equal(entries.length, 3)
  assert.match(entries[0], />M23<.*御堂筋線.*m23\/index\.php.*aria-label="Osaka Metro 御堂筋線の駅情報"/)
  assert.match(entries[1], />T27<.*谷町線.*t27\/index\.php.*aria-label="Osaka Metro 谷町線の駅情報"/)
  assert.match(entries[2], />JR-R20<.*>JR-O01<.*>JR-Q20<.*aria-label="JR西日本 時刻表・駅情報"/)
  for (const entry of entries) {
    const [routes, actions] = entry.split('<div class="guide-actions">')
    assert.doesNotMatch(routes, /<a /)
    assert.equal(actions.match(/<a /g).length, 1)
    assert.doesNotMatch(actions, /class="guide-route"|class="badge /)
  }
  const jrEast = guide('東京').split('<div class="guide-entry">').find((entry) => entry.includes('<b>JR東日本</b>'))
  assert.equal(jrEast.match(/class="guide-actions"/g).length, 1)
  assert.equal(jrEast.match(/class="guide-link"/g).length, 2)
})
test('過去年の駅に現在の情報や登録ボタンを出さず、現行の列車から開いた場合は停車駅に戻れる', () => {
  const s = find('鶴舞')
  const historical = stationContent(net, s, false, false)
  assert.doesNotMatch(historical, /data-act="visit"|tab-guide|official-links|serviceReturn/)
  const through = stationContent(net, s, true, false, {
    name: '列車<確認用>', display: { some: new Set([s.id]), stops: new Set() },
  })
  assert.match(through, /data-act="serviceReturn"/)
  assert.match(through, /列車&lt;確認用&gt; ・ 一部停車/)
  assert.match(through, />CF02</)
  assert.match(through, />T10</)
})
