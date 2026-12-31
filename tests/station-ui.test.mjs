import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { esc, network } from '../src/model.js'
import { stationResources } from '../src/official.js'
import { stationContent } from '../src/station-ui.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const net = network(JSON.parse(gunzipSync(readFileSync('packs/' + catalog.atlas.url))))
const find = (name) => net.ranked.find((s) => s.name === name)

test('現行地図の全駅で路線・徒歩連絡・公式リンクを過不足なく表示する', () => {
  for (const s of net.ranked) {
    const ui = stationContent(net, s, true, false)
    const guides = stationResources(s)
    const walks = net.walks.filter((pair) => pair.includes(s.id))
    assert.equal(ui.match(/data-act="line"/g)?.length || 0, s.lines.length, s.name)
    assert.equal(ui.match(/data-act="station"/g)?.length || 0, walks.length, s.name)
    assert.equal(ui.includes('id="tab-walk"'), !!walks.length, s.name)
    assert.equal(ui.match(/<a class="row"/g)?.length || 0, guides.length, s.name)
    assert.equal(ui.includes('時刻表・駅情報'), guides.some((g) => g.label.includes('時刻表')), s.name)
    assert.ok(ui.includes('id="tab-routes"') && ui.includes('aria-selected="true"'), s.name)
    for (const g of guides) assert.ok(ui.includes('href="' + esc(g.url) + '" target="_blank" rel="noopener noreferrer"'))
    assert.ok(!ui.includes('d="undefined"'))
  }
})
test('同一事業者の時刻表と駅情報、複数の駅番号、徒歩での乗換先を区別する', () => {
  const tokyo = stationContent(net, find('東京'), true, false)
  assert.match(tokyo, /駅情報・構内図/)
  assert.match(tokyo, /<small>時刻表<\/small>/)
  const toride = stationContent(net, find('取手'), true, false)
  assert.match(toride, />JJ10<\/em>/)
  assert.match(toride, />JL32<\/em>/)
  const nagoya = stationContent(net, find('名古屋'), true, true)
  assert.match(nagoya, /徒歩乗換<span>2/)
  assert.match(nagoya, /近鉄名古屋/)
  assert.match(nagoya, /名鉄名古屋/)
  assert.match(nagoya, /aria-pressed="true"/)
  assert.match(stationContent(net, find('岩瀬浜'), true, false), />路線案内<\/button>/)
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
