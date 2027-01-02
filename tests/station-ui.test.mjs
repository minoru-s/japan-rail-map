import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { esc, network } from '../src/model.js'
import { stationResources } from '../src/official.js'
import { badge, bindDetailSheet, stationContent } from '../src/station-ui.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const net = network(JSON.parse(gunzipSync(readFileSync('packs/' + catalog.atlas.url))))
const find = (name) => net.ranked.find((s) => s.name === name)
const guidePage = (ui) => ui.split('id="page-guide"')[1].split('<div class="station-page"')[0]
const guide = (name) => guidePage(stationContent(net, find(name), true, false))

test('地図から開いたパネルはタップを引き継がず、リンクやボタンの直接操作だけに反応する', (t) => {
  const before = globalThis.ResizeObserver
  globalThis.ResizeObserver = class { observe() {} disconnect() {} }
  t.after(() => {
    if (before) globalThis.ResizeObserver = before
    else delete globalThis.ResizeObserver
  })
  const sheet = Object.assign(new EventTarget(), {
    dataset: {},
    style: { removeProperty() {} },
    querySelector: () => ({ children: [] }),
    querySelectorAll: (selector) => selector === 'a[href]' ? sheet.links : [],
    replaceChildren() { this.links = [] },
  })
  function open(mode) {
    const link = { tag: 'a', href: 'https://example.org/', removeAttribute(key) { delete this[key] } }
    sheet.dataset.mode = mode
    sheet.links = [link]
    return { link, close: bindDetailSheet(sheet, () => {}) }
  }
  function send(target, type, detail = 1, props = {}) {
    sheet.closest = (selector) => selector.split(/,\s*/).includes(target.tag) ? target : null
    return sheet.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { detail, ...props }))
  }
  const actions = {
    station: ['favorite', 'stationTab', 'visit', 'line', 'station'],
    line: ['favorite', 'fit', 'record', 'station'],
    choose: ['line'],
    place: ['savePlace'],
  }
  for (const [mode, names] of Object.entries(actions)) {
    const { link, close } = open(mode)
    const buttons = [...names, 'close'].map((act) => ({ tag: 'button', dataset: { act } }))
    for (const control of [link, ...buttons, { tag: 'summary' }]) {
      assert.equal(send(control, 'click'), false)
      assert.equal(send(control, 'click', 0, { pointerType: 'touch' }), false)
      assert.equal(send(control, 'click', 0, { sourceCapabilities: { firesTouchEvents: true } }), false)
      send(control, 'pointerdown')
      assert.equal(send(control, 'click'), true)
      assert.equal(send(control, 'click'), false) // one activation per press
      send(control, 'pointerdown')
      send(control, 'pointercancel')
      assert.equal(send(control, 'click'), false)
      assert.equal(send(control, 'click', 0), true) // keyboard
    }
    const [button] = buttons
    send(link, 'pointerdown')
    assert.equal(send(button, 'click'), false)
    send(button, 'pointerdown')
    assert.equal(send(link, 'click'), false)
    send(link, 'pointerdown')
    close()
    assert.equal(link.href, undefined)
    assert.equal(sheet.links.length, 0)
  }
})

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
test('複数の駅番号、徒歩での乗換先、駅別リンクがない路線を区別する', () => {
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
test('案内先が一つの行は、駅番号と路線名を含む行全体を押せる', () => {
  const entries = [...guide('天王寺').matchAll(/<a class="guide-link".*?<\/a>/g)].map(([link]) => link)
  assert.equal(entries.length, 3)
  assert.match(entries[0], /m23\/index\.php.*>M23<.*御堂筋線.*>駅情報</)
  assert.match(entries[1], /t27\/index\.php.*>T27<.*谷町線.*>駅情報</)
  assert.match(entries[2], />JR-R20<.*>JR-O01<.*>JR-Q20<.*>時刻表・駅情報</)
  for (const link of entries) assert.doesNotMatch(link.slice(2), /<a |<button/)
})
test('東京駅のJR東日本も他社と同じく、駅番号と路線名を含む一つのリンクから駅情報を開く', () => {
  const tokyo = guide('東京')
  assert.equal(tokyo.match(/<b>JR東日本<\/b>/g).length, 1)
  assert.doesNotMatch(tokyo, /timetables\.jreast|guide-actions|>駅情報・構内図<|>時刻表</)
  const entries = [...tokyo.matchAll(/<a class="guide-link".*?<\/a>/g)].map(([link]) => link)
  assert.equal(entries.length, 3)
  for (const link of entries) assert.match(link, /class="guide-routes".*>時刻表・駅情報</)
  const east = entries.find((link) => link.includes('www.jreast.co.jp/'))
  assert.match(east, /StationCd=1039".*>JY01<.*山手線.*>JC01<.*中央線快速/)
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
