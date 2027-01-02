import { updateManager } from './updates.js'
import { installNotice } from './install.js'
import { analytics } from './analytics.js'
import {
  passengerOperator, operatorDetail, operatorLabels, routeName, lineSubtitle, hasSkytreeSection,
} from './passenger-names.js'
import { serviceIndex, serviceRide } from './services.js'
import {
  badge, stationContent, visitLabel, switchStationTab, bindDetailSheet, grabber, resizeStation,
} from './station-ui.js'
import { searchNetwork, stationSubtitle } from './search.js'
import { RailMap } from './map.js'
import { icon } from './icons.js'
import {
  loadManifest,
  unpack,
  hasFile,
  catalogFiles,
  offlineStatus,
  regions,
  saveMap,
  removeMap,
} from './assets.js'
import {
  network,
  covered,
  validBook,
  reconcileBook,
  empty,
  clamp,
  stats,
  routes,
  kinds,
  norm,
  esc as h,
} from './model.js'
document.querySelectorAll('[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)))
const $ = (q) => document.querySelector(q),
  sheet = $('#sheet'),
  guide = $('#guide')
const installer = installNotice($('#install-notice'), showInstallSteps)
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('tn-' + key)) ?? fallback
  } catch {
    return fallback
  }
}
function persist(key, data) {
  try {
    localStorage.setItem('tn-' + key, JSON.stringify(data))
    return true
  } catch {
    toast('端末に保存できません。設定と空き容量を確認してください')
    return false
  }
}
const book = read('book', empty()),
  options = read('options', {})
const start = { lon: 139.765, lat: 35.686, z: innerWidth > 740 ? 12.85 : 12.55, a: 0 }
const t = {
  ...options,
  book: validBook(book) ? book : empty(),
  view: read('view', start),
  mark: new Set(),
  dark: options.dark ?? matchMedia('(prefers-color-scheme: dark)').matches,
  north: options.north ?? true,
  kinds: options.kinds || [...kinds],
  riding: false,
  edit: false,
  year: 2025,
  diff: null,
}
if (new URLSearchParams(location.search).has('_rail_migrate')) {
  const clean = new URL(location.href)
  clean.searchParams.delete('_rail_migrate')
  history.replaceState(history.state, '', clean)
}
const hash = location.hash.slice(1).split(',').map(Number)
if (hash.length === 3 && hash.every(Number.isFinite))
  t.view = {
    lon: clamp(hash[0], 122, 148),
    lat: clamp(hash[1], 23, 47),
    z: clamp(hash[2], 3.5, 17.5),
    a: 0,
  }
t.done = covered(t.book)
let map,
  net,
  present,
  services,
  mode = '',
  toastTimer,
  saveTimer,
  lastMiss = 0,
  watch = null,
  follow = false,
  oldView = null
let kind = '全体',
  by = 'operatorName',
  primaryOnly = read('primaryOnly', true),
  placeDraft = null,
  historyYear = 2020
const live = () => t.year === 2025
const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })
function hasMappedRides() {
  for (const key of t.done) if (present.edges.has(key)) return true
  return false
}
function update() {
  persist('book', t.book)
  t.done = covered(t.book)
  // Deleting the last ride or restoring an empty backup must not leave a grey map.
  if (t.riding && !hasMappedRides()) {
    t.riding = false
    showMapMode()
  }
  map.render()
}
const appIcon = () => t.dark ? './icon-192-dark.png' : './icon-192.png'
function theme() {
  document.documentElement.classList.toggle('dark', t.dark)
  $('meta[name=theme-color]').content = t.dark ? '#162334' : '#f8faf8'
  $('link[rel=icon]').href = t.dark ? './favicon-dark.png' : './favicon.png'
  $('#load img').src = appIcon()
  $('#install-notice img').src = appIcon()
}
theme()
function toast(s) {
  const el = $('#toast')
  el.textContent = s
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.hidden = true), 3000)
}
const btn = (act, body, cls = 'action', id = '') =>
  '<button class="' + cls + '" data-act="' + act + '" data-id="' + h(id) + '">' + body + '</button>'
const row = (act, id, s, sub = '', ic = '') =>
  btn(
    act,
    ic +
      '<span><b>' +
      h(s) +
      '</b>' +
      (sub ? '<small>' + h(sub) + '</small>' : '') +
      '</span>' +
      icon('chevron'),
    'row',
    id,
  )
const chip = (act, id, s, on) => btn(act, h(s), 'chip' + (on ? ' on' : ''), id)
const lrow = (l, action = 'line') => row(action, l.id, routeName(l), lineSubtitle(l), badge(l))
const srow = (s, l) =>
  row(
    'station',
    s.id,
    s.name,
    [s.pref, s.en].filter(Boolean).join('　'),
    l ? badge(l, s.id) : icon('pin'),
  )
const para = (s) => '<p>' + h(s) + '</p>'
let unbindDetail
function clearDetailSheet() {
  unbindDetail?.()
  unbindDetail = null
}
function panel(key, title, body, extra = '', cls = '', sub = '') {
  clearDetailSheet()
  const detail = ['line', 'station', 'choose'].includes(key)
  mode = key
  $('#flag').hidden = key !== 'paint'
  sheet.dataset.mode = key
  sheet.setAttribute('aria-label', title || '検索')
  sheet.className = cls || (detail ? 'peek' : '')
  sheet.hidden = false
  document.body.classList.add('panel')
  sheet.innerHTML =
    (key === 'station' ? grabber : '') +
    '<div class="bar">' +
    (key === 'menu' ? '<img src="' + appIcon() + '" alt="" width="44" height="44">' : '') +
    (key === 'search'
      ? '<label class="search-field">' + icon('search') + '<input type="search" id="query" placeholder="駅・路線・駅番号・列車" aria-label="駅名・路線名・駅番号・列車名"></label>'
      : '<h2>' + h(title) + (sub ? '<small>' + h(sub) + '</small>' : '') + '</h2>') +
    extra +
    '<button data-act="close" aria-label="閉じる">' +
    icon('close') +
    '</button></div><div class="body">' +
    body +
    '</div>'
  // A long press can also open the place form before the finger lifts.
  if (detail || key === 'place') unbindDetail = bindDetailSheet(sheet, close)
}
const body = () => sheet.querySelector('.body')
function close() {
  clearDetailSheet()
  sheet.hidden = true
  $('#flag').hidden = true
  mode = ''
  document.body.classList.remove('panel')
  t.service = null
  t.selected = null
  t.focus = null
  t.edit = false
  t.mark.clear()
  oldView = null
  map.render()
}
function pause() {
  if (!follow) return
  follow = false
  $('#gps').classList.remove('on')
}
function go(p, z) {
  pause()
  t.view = { lon: p.lon, lat: p.lat, z: z ?? p.z ?? 14, a: 0 }
  map.render()
}
function showMapMode() {
  const label = t.riding ? '乗りつぶしマップ'
    : t.diff ? '現在 ＋ ' + historyYear + '年の旧線候補'
    : !live() ? t.year + '年の路線図' : ''
  $('#map-mode').hidden = !label
  $('#map-mode-label').innerHTML = label ? icon(t.riding ? 'train' : 'time') + h(label) : ''
}
// Only explicit map actions change the presentation. Sheets and their drafts
// can open and close independently, without moving the camera.
function showMap({ riding = false, year = 2025, past, overlay = false } = {}) {
  const next = past && !overlay ? network(past) : present
  close()
  net = next
  if (past) historyYear = year
  t.year = overlay ? 2025 : year
  t.diff = overlay ? past.diff : null
  t.riding = riding
  map.setData(net)
  showMapMode()
  map.render()
}
const scaleBar = $('#scale'),
  compass = $('#north')
let scaleWidth, scaleDistance, compassAngle, analyticsReady = false
const metersPerPixel = (lat, k) => (111319 * Math.cos((lat * Math.PI) / 180)) / k
function emit(event, value) {
  if (event === 'ready') {
    $('#load').hidden = true
    installer.ready()
    if (!analyticsReady) {
      analyticsReady = true
      analytics()
    }
    return
  }
  if (event === 'draw') {
    const { k, lat } = value,
      mpp = metersPerPixel(lat, k)
    const target = 70 * mpp,
      base = 10 ** Math.floor(Math.log10(target)),
      m = (target / base >= 5 ? 5 : target / base >= 2 ? 2 : 1) * base
    const width = Math.round(m / mpp)
    if (scaleWidth !== width) {
      scaleWidth = width
      scaleBar.style.width = width + 'px'
    }
    if (scaleDistance !== m) {
      scaleDistance = m
      scaleBar.textContent = m >= 1000 ? m / 1000 + ' km' : m + ' m'
    }
    if (compassAngle !== t.view.a) {
      compassAngle = t.view.a
      compass.hidden = Math.abs(compassAngle) < 0.005
      compass.style.transform = 'rotate(' + compassAngle + 'rad)'
    }
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => persist('view', t.view), 250)
    return
  }
  if (event === 'pan') {
    pause()
    return
  }
  if (event === 'missing') {
    if (Date.now() - lastMiss > 30000) {
      lastMiss = Date.now()
      toast('詳細地図を取得できないため概略表示中です')
    }
    return
  }
  pause()
  if (event === 'station') station(value, t.service?.path.some((s) => s.id === value.id) ? t.service : null)
  if (event === 'line') linePanel(value)
  if (event === 'empty') close()
  if (event === 'lines') {
    if (value.length === 1) linePanel(value[0])
    else panel('choose', '路線を選択', value.map((l) => lrow(l)).join(''))
  }
  if (event === 'place') placeForm(value)
  if (event === 'edge') {
    t.mark.has(value.key) ? t.mark.delete(value.key) : t.mark.add(value.key)
    $('#count').textContent = t.mark.size + ' 区間'
    map.render()
  }
}
function search() {
  panel('search', '', '', '', 'search')
  const q = $('#query')
  q.oninput = () => {
    const k = norm(q.value)
    if (!k) {
      body().innerHTML =
        '<div class="area-heading"><h3>エリアへ移動</h3>' +
        btn('addArea', icon('star') + '今の表示を保存', 'area-save') +
        '</div><div class="chips city-list">' +
        Object.keys(cities)
          .map((city) => chip('city', city, city, false))
          .join('') +
        '</div>' +
        areaShortcuts() +
        '<h3>主要駅</h3>' +
        ['東京', '名古屋', '大阪', '博多', '札幌', '仙台', '広島']
          .map((n) => net.ranked.find((s) => s.name === n))
          .filter(Boolean)
          .map((s) => srow(s))
          .join('')
      return
    }
    const trains = live() ? [...services.all.values()].filter((p) => p.query.includes(k)) : []
    const trainResults = trains.map(serviceRow).join('')
    const results = searchNetwork(net, q.value)
        .slice(0, 70)
        .map((item) =>
          item.edges
            ? lrow(item, 'findLine')
            : row('findStation', item.id, item.name, stationSubtitle(item), icon('pin')),
        )
        .join('')
    body().innerHTML = (trains.some((p) => p.query === k) || (k.length >= 2 && !results)
      ? trainResults + results : results + trainResults) || para('該当する駅・路線・列車がありません。')
    body().scrollTop = 0
  }
  q.oninput()
  q.focus()
}
const cities = {
  全国: [136.5, 36.3, 4.6],
  札幌: [141.35, 43.06, 11.6],
  仙台: [140.88, 38.26, 12],
  東京: [139.765, 35.686, 12.55],
  横浜: [139.62, 35.46, 12.2],
  名古屋: [136.895, 35.167, 12.4],
  京都: [135.755, 35, 12],
  大阪: [135.502, 34.68, 12.5],
  広島: [132.46, 34.396, 12.5],
  福岡: [130.41, 33.59, 12.4],
  那覇: [127.69, 26.215, 12.4],
}
function fav(id) {
  return live()
    ? '<button data-act="favorite" data-id="' +
        h(id) +
        '" aria-label="お気に入り" aria-pressed="' + t.book.favorites.includes(id) + '" class="' +
        (t.book.favorites.includes(id) ? 'fav' : '') +
        '">' +
        icon('star') +
        '</button>'
    : ''
}
function ensure(l) {
  if (l && !t.kinds.includes(l.kind)) {
    t.kinds.push(l.kind)
    persistOptions()
  }
}
function guideLink(url, title, sub) {
  if (!/^https?:\/\//.test(url)) return ''
  const warning = url.startsWith('http:') ? '（HTTP）' : ''
  return (
    '<a class="row" target="_blank" rel="noopener noreferrer" href="' +
    h(url) +
    '"><span><b>' +
    h(title) +
    '</b><small>' +
    h(sub + warning) +
    '</small></span><b aria-hidden="true">↗</b></a>'
  )
}
function station(s, item = null) {
  if (!s) return
  if (!item) close()
  pause()
  t.focus = s
  const content = stationContent(net, s, live(), t.book.visits.includes(s.id), item)
  const subtitle = [s.en || s.kana, s.pref].filter(Boolean).join(' · ')
  const display = s.name.length >= 9 ? 'station long-title' : 'station'
  panel('station', s.name, content, fav('s:' + s.id), display, subtitle)
  map.render()
}
function linePanel(l, keep = false) {
  if (!l) return
  if (!keep) close()
  ensure(l)
  pause()
  t.selected = l
  t.edit = false
  t.focus = null
  const used = l.keys.filter((k) => t.done.has(k)).length
  const complete = used === l.keys.length && used
  const known = l.keys.map((k) => net.edges.get(k).km).filter((k) => k > 0)
  const rides = t.book.rides.filter((r) => r.keys.some((k) => net.edges.get(k)?.line === l))
  const first = rides
    .map((r) => r.date)
    .filter(Boolean)
    .sort()[0]
  let html =
    '<div class="actions">' +
    btn('fit', icon('fit') + (oldView ? '元の表示に戻る' : '全区間を表示')) +
    (live() && l.keys.length ? btn('record', icon('edit') + '乗車を記録', 'primary') : '') +
    '</div>'
  html += serviceChips(l)
  if (live() && used)
    html +=
      '<div class="card">' +
      (complete ? '全区間乗車済み' : used + ' / ' + l.keys.length + ' 区間を乗車') +
      (first ? '<small>　最初の記録 ' + h(first) + '</small>' : '') +
      '</div>'
  if (known.length)
    html += para(
      (l.keys.some((k) => net.edges.get(k).kmProvisional) ? '営業キロ（暫定）　' : '営業キロ　') +
        km(known.reduce((s, n) => s + Math.round(n * 10), 0)) +
        ' km' +
        (known.length < l.keys.length ? '（一部区間のみ）' : ''),
    )
  if (live() && l.id === 'l7861cc47')
    html += para('山陽新幹線はJR西日本の営業線区で集計します。岩徳線を経由する運賃計算とは異なります。')
  if (l.id === 'l9ce3ae91') html += para('高架の専用区間（大曽根〜小幡緑地）を表示しています。')
  if (l.id === 'lea2e37fa' && l.pivot)
    html += para('京都線は中津にホームがなく、全列車が通過します。')
  if (l.id === 'l4f6f1470' && l.pivot)
    html += para(
      '二子新地・高津は田園都市線の駅として表示しています。大井町線の一部の各駅停車も停車します。',
    )
  if (l.id === 'l16227e20' && live()) html += para('今宮戎・萩ノ茶屋は高野線のみ停車します。')
  if (hasSkytreeSection(l))
    html += para('浅草・押上〜東武動物公園は「東武スカイツリーライン」と案内されます。')
  const brand = passengerOperator(l)
  if (l.guide && live())
    html += guideLink(l.guide, brand + ' 公式サイト', '路線案内・駅情報（要通信）')
  for (const service of new Set(Object.values(l.stationServices || {})))
    html += guideLink(service.guide, service.brand + ' 公式サイト', '路線案内・駅情報（要通信）')
  const operator = operatorDetail(l)
  if (operator !== brand) html += para('運営事業者　' + operator)
  if (l.formal && String(l.formal) !== l.name)
    html +=
      '<details class="colors"><summary>原典路線名</summary>' +
      para(String(l.formal)) +
      '</details>'
  if (l.brand) {
    const source = (item, title) =>
      '<p><a target="_blank" rel="noopener" href="' +
      h(item.source) +
      '">' +
      h(title) +
      ' ↗</a>　' +
      h(item.note) +
      '</p>'
    html +=
      '<details class="colors"><summary>路線色の出典</summary>' +
      source(l.brand, '公式資料（要通信）') +
      l.brand.sections.map((s) => source(s, s.from + '〜' + s.to)).join('') +
      '</details>'
  }
  html +=
    '<h3>駅一覧　' +
    l.stations.length +
    '駅</h3>' +
    l.stations
      .map(
        (id, i) =>
          (i === l.branchAt ? '<h3>汐見橋方面（岸里玉出で接続）</h3>' : '') +
          srow(net.stations.get(id), l),
      )
      .join('')
  panel('line', routeName(l), html, fav('l:' + l.id), '', [lineSubtitle(l), l.code].filter(Boolean).join('　'))
  map.render()
}
function serviceChips(line) {
  const items = live() && services.byLine.get(line.id)
  if (!items) return ''
  return '<h3>種別・直通先を選択</h3><div class="chips patterns">' +
    items.map((item) => {
      const detail = item.through || items.some((p) => p !== item && p.name === item.name)
      return btn('service', h(item.name) + (detail ? '<small>' + h(item.section) + '</small>' : ''),
        'pattern', item.index)
    }).join('') + '</div>'
}
function serviceRow(item) {
  const sub = [...new Set(item.lines.map((l) => routeName(l)))].join('・')
  return row('findService', item.index, item.name + '　' + item.section, sub, badge(item.lines[0]))
}
function serviceList(filter) {
  if (!live()) showMap()
  const items = [...services.all.values()]
  const render = (through) => {
    panel('services', '列車の停車駅',
      '<div class="chips">' + chip('showServices', 'all', 'すべて', !through) +
      chip('showServices', 'through', '他社直通', through) + '</div>' +
      para('収録済みの代表例です。列車名や種別は地図の検索欄からも探せます。') +
      items.filter((p) => !through || new Set(p.lines.map((l) => l.operator)).size > 1)
        .map(serviceRow).join(''))
  }
  render(filter === 'through')
}
function servicePanel(item, fit = false) {
  if (!item || !live()) return
  if (!item.lines.includes(t.selected)) t.selected = item.lines[0]
  pause()
  t.service = item
  t.edit = false
  t.focus = null
  const { stops, some } = item.display
  const operator = new Set(item.lines.map((l) => l.operator)).size > 1
  let html = '<div class="actions">' +
    btn('fit', icon('fit') + (oldView ? '元の表示に戻る' : '全区間を表示')) +
    btn('serviceRecord', icon('edit') + '乗車を記録', 'primary') + '</div>' +
    '<div class="service-route">' +
    item.lines.map((l) => btn('line', '<i style="background:' + l.color + '"></i>' +
      h([lineSubtitle(l), routeName(l)].filter(Boolean).join(' ')), 'route-part', l.id)).join('') + '</div>' +
    '<div class="legend"><span><i></i>停車 ' + stops.size + '駅</span>' +
    (some.size ? '<span><i class="some"></i>一部停車 ' + some.size + '駅</span>' : '') +
    '<span><i class="pass"></i>通過</span></div>' +
    (item.note ? para(item.note) : '')
  html += '<div class="stop-list">' + item.path.map(({ id, line }, i) => {
    const s = net.stations.get(id)
    const partial = some.has(id)
    const state = partial ? 'some' : stops.has(id) ? 'stop' : 'pass'
    const next = item.path[i + 1]?.line
    return btn('serviceStation',
      '<span class="stem" style="--before:' + (i ? line.color : 'transparent') +
      ';--after:' + (next?.color || 'transparent') + '"><i class="' + state + '"></i></span>' +
      '<b>' + h(s.name) + '</b>' +
      (t.english && s.en ? '<small>' + h(s.en) + '</small>' : '') +
      '<span>' + (item.exitOnly.has(id) ? '降車専用' : item.boardOnly.has(id) ? '乗車専用'
        : partial ? '一部停車' : stops.has(id) ? '停車' : '通過') + '</span>',
      'stop-row ' + state, id)
  }).join('') + '</div>'
  html += para('代表的な停車パターンです。運転日・行先による違いは公式案内でご確認ください。') +
    item.sources.map((url) => guideLink(url, '公式の停車駅・時刻表', new URL(url).hostname + '（要通信）')).join('')
  panel('service', item.name, html,
    btn('serviceBack', '路線へ', 'action'), 'peek', (operator ? '他社直通　' : '') + item.section)
  if (fit) fitService()
  else map.render()
}
function fitService() {
  map.fit({ edges: [...t.service.display.keys].map((k) => net.edges.get(k)) },
    sheet.getBoundingClientRect().height)
}
function distanceSummary(keys) {
  const segment = (key) => present.edges.get(key) || present.legacyEdges?.get(key)
  let distance = 0, unknown = 0
  for (const key of keys) {
    const value = segment(key)?.km
    if (value > 0) distance += Math.round(value * 10)
    else unknown++
  }
  return keys.length + '区間　' + (unknown === keys.length ? '営業キロ未収録'
    : (keys.some((key) => segment(key)?.kmProvisional) ? '暫定 ' : '') + km(distance) + ' km' + (unknown ? '（ほか' + unknown + '区間は未集計）' : ''))
}
function serviceRecord() {
  const item = t.service
  const { stops, some } = item.display
  const options = item.path.filter(({ id }) => stops.has(id) || some.has(id))
  const pick = (id, label) => '<select id="' + id + '" aria-label="' + label + '">' +
    '<option value="">' + label + '</option>' +
    options.filter((s) => id === 'from' ? !item.exitOnly.has(s.id) : !item.boardOnly.has(s.id))
      .map(({ id }) => '<option value="' + h(id) + '">' + h(net.stations.get(id).name) +
      (some.has(id) ? '（一部停車）' : '') + '</option>').join('') + '</select>'
  panel('serviceRecord', item.name + 'の乗車記録',
    '<div class="actions">' + btn('serviceReturn', '停車駅に戻る') +
    btn('serviceWhole', '全区間を選択') + '</div>' +
    pick('from', '乗車駅') + pick('to', '降車駅') + '<div id="ways"></div>' +
    dateField() + btn('serviceSave', 'この区間を保存', 'primary') +
    (item.note ? para(item.note) : '') +
    para(item.oneWay ? '表示の方向で記録できます。' : '記録用に逆方向も選べます。実際の運転方向・乗降条件は公式案内をご確認ください。') +
    para('乗り入れた各路線に乗車区間を反映します。訪問済みの駅は手動で指定できます。'),
    '', '', item.section)
  $('#from').onchange = $('#to').onchange = () => {
    const ride = serviceRide(item, $('#from').value, $('#to').value)
    $('#ways').innerHTML = ride ? para(distanceSummary(ride.keys)) +
      (some.has(ride.from) || some.has(ride.to) ? para('一部の列車だけが停車する駅を含みます。') : '')
      : $('#from').value && $('#to').value ? para(item.oneWay ? '表示方向に沿って乗降駅を選んでください' : '異なる駅を選んでください') : ''
  }
}
function record() {
  const l = t.selected
  t.edit = false
  const choices = l.stations
    .map((id) => '<option value="' + h(id) + '">' + h(net.stations.get(id).name) + '</option>')
    .join('')
  const pick = (id, label) =>
    '<select id="' +
    id +
    '" aria-label="' +
    label +
    '"><option value="">' +
    label +
    '</option>' +
    choices +
    '</select>'
  panel(
    'record',
    '乗車区間を記録',
    '<div class="actions">' +
      btn('paint', icon('map') + '地図で選択') +
      btn('whole', '全線を一括登録') +
      '</div><h3>乗降駅を指定</h3>' +
      pick('from', '乗車駅') +
      pick('to', '降車駅') +
      '<div id="ways"></div>' +
      dateField() +
      btn('routeSave', 'この区間を保存', 'primary'),
    '',
    '',
    routeName(l),
  )
  const choicesChanged = () => {
    const routesFound = routes(l, $('#from').value, $('#to').value)
    $('#ways').innerHTML =
      routesFound.length > 1
        ? '<select aria-label="経路" id="way">' +
          routesFound
            .map(
              (a, i) =>
                '<option value="' +
                i +
                '">' +
                distanceSummary(a) +
                '　' +
                h(
                  net.stations.get(
                    l.edges.find((e) => e.key === a[0]).a === $('#from').value
                      ? net.edges.get(a[0]).b
                      : net.edges.get(a[0]).a,
                  )?.name,
                ) +
                '方面</option>',
            )
            .join('') +
          '</select>'
        : routesFound.length
          ? para(distanceSummary(routesFound[0]))
          : $('#from').value && $('#to').value
            ? para('この組み合わせでは経路を特定できません。地図から区間を選択できます。')
            : ''
  }
  $('#from').onchange = $('#to').onchange = choicesChanged
}
function dateField() {
  return (
    '<label class="date">乗車日（任意）<input type="date" id="date" max="' + day() + '"></label>'
  )
}
function paint(all) {
  t.edit = true
  t.mark = new Set(all ? t.selected.keys : [])
  panel(
    'paint',
    all ? '全線を記録' : '地図上の区間を選択',
    '<div class="actions">' +
      btn('record', '戻る') +
      btn('paintSave', '<span id="count">' + t.mark.size + ' 区間</span>を保存', 'primary') +
      '</div>' +
      dateField(),
    '',
    'tiny',
    routeName(t.selected),
  )
  map.render()
}
function addRide(keys, from = '', to = '') {
  if (!keys?.length) return toast('記録できる区間を選択してください')
  const date = $('#date').value
  if (!$('#date').checkValidity() || date > day()) return toast('乗車日を確認してください')
  const l = t.selected
  t.book.rides.unshift({ line: l.id, name: l.name, date, keys: [...keys], from, to, year: t.year })
  update()
  linePanel(l)
  toast('乗車記録を保存しました')
}
// Areas share the backup format of long-pressed points. A missing type
// identifies a point saved by an earlier version of the application.
function areaShortcuts() {
  const chips = t.book.places
    .map((p, i) =>
      p.type === 'area'
        ? btn('placeGo', icon('star') + '<span>' + h(p.name) + '</span>', 'chip area-chip', i)
        : '',
    )
    .join('')
  return chips ? '<h3>お気に入りのエリア</h3><div class="chips">' + chips + '</div>' : ''
}
function areaWidth({ lat, z }) {
  const m = metersPerPixel(lat, (2 ** z * 256) / 360) * map.w
  const distance =
    m < 1000
      ? Math.round(m) + ' m'
      : (m / 1000).toLocaleString('ja', { maximumFractionDigits: m < 10000 ? 1 : 0 }) + ' km'
  return '表示幅 約' + distance
}
function placeForm(place, index = null) {
  // Snapshot the view before opening the keyboard or receiving a GPS update.
  placeDraft = { place, index }
  const area = place.type === 'area'
  const label = area ? 'エリア' : '地点'
  const edit = index !== null
  const title = label + (edit ? 'を編集' : 'を保存')
  const input =
    '<input id="placeName" aria-label="' +
    label +
    '名" placeholder="' +
    (area ? 'エリア名（例：東京駅周辺）' : '地点名') +
    '" maxlength="50">'
  panel(
    'place',
    title,
    input +
      '<div class="actions">' +
      (edit ? btn('placeDelete', '削除', 'action', index) : '') +
      btn('savePlace', edit ? '変更を保存' : 'お気に入りに追加', 'primary') +
      '</div>',
    '',
    '',
    area ? (edit ? areaWidth(place) : '中心位置と縮尺を保存　' + areaWidth(place)) : '',
  )
  const el = $('#placeName')
  el.value = place.name || ''
  el.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) savePlace()
  }
  el.focus()
}
function savePlaces(places) {
  const next = { ...t.book, places }
  if (!persist('book', next)) return false
  t.book = next
  return true
}
function savePlace() {
  const { place, index } = placeDraft
  const label = place.type === 'area' ? 'エリア' : '地点'
  const places = [...t.book.places]
  let name = $('#placeName').value.trim() || place.name
  if (!name) {
    const names = new Set(places.map((p) => p.name))
    let n = 1
    do {
      name = label + ' ' + n++
    } while (names.has(name))
  }
  places[index ?? places.length] = { ...place, name }
  if (!savePlaces(places)) return
  if (index === null) close()
  else starred()
  toast(label + 'を保存しました')
}
function starred() {
  const rows = t.book.favorites
    .map((k) => {
      const id = k.slice(2),
        s = present.stations.get(id),
        l = present.lines.get(id)
      return k.startsWith('s:') && s
        ? row('findStation', s.id, s.name, s.pref, icon('pin'))
        : l
          ? lrow(l, 'findLine')
          : ''
    })
    .join('')
  const saved = (area) =>
    t.book.places
      .map((p, i) => {
        if ((p.type === 'area') !== area) return ''
        return (
          '<div class="saved-place">' +
          row('placeGo', i, p.name, area ? areaWidth(p) : '', icon(area ? 'map' : 'pin')) +
          btn('editPlace', '編集', 'action', i) +
          '</div>'
        )
      })
      .join('')
  const areas = saved(true)
  const points = saved(false)
  panel(
    'starred',
    'お気に入り',
    '<div class="actions">' +
      btn('addArea', icon('plus') + '表示中のエリアを保存', 'primary') +
      '</div>' +
      (areas ? '<h3>エリア</h3>' + areas : '') +
      (rows ? '<h3>駅・路線</h3>' + rows : '') +
      (points ? '<h3>地点</h3>' + points : '') +
      (areas || rows || points
        ? ''
        : para('駅や路線は詳細画面の星印から、地点は地図を長押しして保存できます。')),
  )
}
const pct = (u, d) => (d ? ((100 * u) / d).toFixed(1) + '%' : '—')
const km = (x) => (x / 10).toLocaleString('ja', { maximumFractionDigits: 1 })
function dashboard() {
  const { group, total: s, visits, stations } = stats(present, t.book, kind, by, primaryOnly)
  let html = hasMappedRides()
    ? row('rideMap', '', '乗りつぶしマップを表示', '乗った区間を路線の色で表示します', icon('map'))
    : '<div class="ride-intro"><b>' +
      (t.book.rides.length ? '現行の地図に表示できる乗車記録がありません' : 'まだ乗車記録がありません') +
      '</b>' + para('路線を選び、「乗車を記録」から乗った区間を登録すると、地図で確認できます。') +
      btn('findRide', icon('search') + '路線を探す', 'ride-search') + '</div>'
  html +=
    '<div class="chips">' +
    ['全体', ...kinds].map((k) => chip('kind', k, k, kind === k)).join('') +
    '</div><div class="chips">' +
    chip('mileage', 'primary', '公式資料で確認済みのみ', primaryOnly) +
    chip('mileage', 'all', '暫定値を含む', !primaryOnly) +
    '</div>'
  html +=
    '<div class="card"><small>踏破率　' +
    (s.unknown || s.provisional ? '暫定 ・ 集計対象の営業キロのみ' : '営業キロ') +
    '</small><strong>' +
    pct(s.used, s.km) +
    '</strong><progress max="' +
    (s.km || 1) +
    '" value="' +
    s.used +
    '"></progress>' +
    km(s.used) +
    ' / ' +
    km(s.km) +
    ' km<small>　未集計 ' +
    s.unknown +
    '区間</small>' +
    (s.provisional ? '<small>　集計対象のうち暫定値 ' + s.provisional + '区間</small>' : '') + '</div>'
  html +=
    '<div class="card"><small>駅訪問率 ・ 手動登録</small><strong>' +
    pct(visits, stations) +
    '</strong>' +
    visits +
    ' / ' +
    stations +
    ' 駅</div>'
  if (t.book.rides.length) html += row('log', '', '生涯の乗車記録', '', icon('time'))
  html +=
    '<div class="chips">' +
    [
      ['operatorName', '事業者'],
      ['pref', '都道府県'],
      ['line', '路線'],
    ]
      .map(([id, label]) => chip('by', id, label, id === by))
      .join('') +
    '</div>'
  html += para(
    (primaryOnly ? '駅間の営業キロを公式資料で確認できた区間のみ集計します。JRの大半は「暫定値を含む」で加算されます。' :
      'JRの駅間距離は補助資料による暫定値を含みます。') +
    '距離の集計対象外でも乗車区間は地図・区間数に反映されます。都道府県は駅位置から推定しています。',
  )
  const labels = by === 'operatorName' ? operatorLabels(present) : null
  html += [...group.entries()]
    .sort((a, b) => b[1].done - a[1].done || b[1].km - a[1].km)
    .map(([name, o]) => {
      const l = by === 'line' ? present.lines.get(name) : null
      const subtitle = l && lineSubtitle(l)
      const block =
        '<span><b>' +
        h(l ? routeName(l) : labels?.get(name) || name) +
        '</b><small>' +
        (subtitle ? h(subtitle) + '　' : '') +
        o.done +
        ' / ' +
        o.count +
        ' 区間' +
        (o.km ? '　' + km(o.used) + ' / ' + km(o.km) + ' km' : '') +
        '</small></span>' +
        (o.km ? (o.unknown || o.provisional ? '暫定 ' : '') + pct(o.used, o.km) : '<small>未集計</small>')
      return l ? btn('statsLine', block, 'row', l.id) : '<div class="row">' + block + '</div>'
    })
    .join('')
  panel('stats', '乗りつぶし', html)
}
function log() {
  panel(
    'log',
    '生涯の乗車記録',
    para('訪問駅は駅の詳細画面から手動で登録できます。日付は記録ごとに変更できます。') +
      (t.book.rides
        .map((r, i) => {
          const a = present.stations.get(r.from),
            b = present.stations.get(r.to)
          return (
            '<div class="card"><b>' +
            h(r.name) +
            '</b>　' +
            distanceSummary(r.keys) +
            (a && b ? para(a.name + ' → ' + b.name) : '') +
            '<label class="date">乗車日<input type="date" data-date="' +
            i +
            '" max="' +
            day() +
            '" value="' +
            h(r.date) +
            '"></label>' +
            btn('delRide', '記録を削除', 'action', i) +
            '</div>'
          )
        })
        .join('') ||
        para('まだ記録がありません。地図で路線を選び「乗車を記録」から追加できます。')) +
      btn('stats', '統計へ'),
  )
}

function showInstallSteps(steps) {
  panel('installApp', 'アプリをインストール',
    '<ol class="install-steps">' + steps.map((step) => '<li>' + h(step) + '</li>').join('') + '</ol>')
  sheet.querySelector('[data-act="close"]').focus()
}
function menu() {
  panel(
    'menu',
    'シンプル路線図',
    row('city', '全国', '全国を表示', '', icon('fit')) +
      row('showServices', '', '列車の停車駅', '種別・他社線への直通', icon('train')) +
      row('starred', '', 'お気に入り', 'エリア・駅・路線・地点', icon('star')) +
      row('stats', '', '乗りつぶし', '乗車区間・踏破率・訪問駅', icon('stats')) +
      row('log', '', '生涯の乗車記録', '', icon('time')) +
      row('installApp', '', 'アプリをインストール', '', icon('addCircle')) +
      row('offline', '', 'オフライン地図', updates.available ? '更新があります' : '全国・地域別・過去年の保存と削除', icon('download')) +
      row('share', '', 'この場所を共有', '', icon('share')) +
      row('backup', '', '個人記録のバックアップ', '', icon('train')) +
      row('about', '', '使い方・データと出典', 'プライバシー・収録範囲・注意事項', icon('info')),
    '',
    '',
    '日本全国の鉄道路線図',
  )
  installer.bindMenu(sheet.querySelector('[data-act="installApp"]'))
}
function toggle(key, label) {
  return '<button class="row" role="switch" aria-checked="' + !!t[key] +
    '" data-act="toggle" data-id="' + key + '"><span>' + label + '</span><i class="switch ' +
    (t[key] ? 'on' : '') + '"></i></button>'
}
function persistOptions() {
  const { dark, major, north, english, kinds } = t
  persist('options', { dark, major, north, english, kinds })
}
function layers() {
  panel(
    'layers',
    '表示設定',
    row('time', '', '年代・旧線の重ね合わせ', '', icon('time')) +
      '<h3>表示する事業者</h3><div class="chips">' +
      kinds.map((k) => chip('filter', k, k, t.kinds.includes(k))).join('') +
      '</div>' +
      toggle('major', '広域で幹線を太くする') +
      toggle('english', '駅名を日英併記') +
      toggle('dark', 'ダークモード') +
      toggle('north', '北向きに固定') +
      para('北向き固定を解除すると、2本指で回転できます。') +
      row('offline', '', 'オフライン地図', '', icon('download')),
  )
}
function timePanel(compare = !!t.diff, selected = historyYear) {
  const years = [2020, 2021, 2022, 2023, 2024].filter((y) => hasFile('y' + y))
  if (!years.length) return panel('time', '年代', para('過去のデータがありません。'))
  panel(
    'time',
    '年代を比較',
    '<div class="chips">' +
      chip('compare', '0', '当時の路線図', !compare) +
      chip('compare', '1', '現在に旧線を重ねる', compare) +
      '</div><div class="card"><b id="yearText">' +
      selected +
      '年版</b><input type="range" aria-label="表示年" min="' +
      years[0] +
      '" max="2024" step="1" value="' +
      selected +
      '"></div><div class="actions">' +
      btn('applyYear', '表示する', 'primary', compare ? '1' : '0') +
      '</div>' +
      para(
        '現行版の線路や駅の位置は2025年12月31日時点です。路線名や停車駅の案内には、それ以降の資料も使っています。旧年版は地下鉄など一部を除き、国交省の原典路線名で表示します。破線は旧線形と現行線形の差で、移設・資料の精度差も含みます。廃止認定や当時の運行を示すものではありません。',
      ) +
      para(
        '初回は選択した年のデータを取得します（約' +
          mb(catalogFiles('history').reduce((a, b) => a + b.bytes, 0) / years.length) +
          '）。',
      ),
  )
  sheet.querySelector('input').oninput = (e) => {
    $('#yearText').textContent = e.target.value + '年版'
  }
}
async function applyYear(id, button) {
  const slider = sheet.querySelector('input')
  const year = +slider.value
  // Closing, reopening or changing the comparison replaces this request's controls.
  const current = () => mode === 'time' && button.isConnected
  slider.disabled = button.disabled = true
  button.textContent = '読み込み中…'
  try {
    const past = await unpack('y' + year)
    if (!current()) return
    showMap({ year, past, overlay: id === '1' })
    if (t.diff) toast('旧線の候補を破線で表示しています')
  } catch {
    if (!current()) return
    slider.disabled = button.disabled = false
    button.textContent = '表示する'
    toast('この年のデータを取得できません')
  }
}
const mb = (n) => (n / 1e6).toFixed(1) + ' MB'
let saving = false
const updates = updateManager({ open: offline, toast, saving: () => saving })
const offlineLock = (work) => navigator.locks ? navigator.locks.request('tetsuro-offline', work) : work()
async function offline() {
  panel('offline', 'オフライン地図', para('保存状態を確認中…'))
  const state = await offlineStatus().catch(() => ({}))
  if (mode !== 'offline') return
  const card = (group, title) => {
    const files = catalogFiles(group)
    const { selected, bytes } = state[group] || { bytes: files.reduce((a, f) => a + f.bytes, 0) }
    const info = !bytes ? (selected ? '保存済み' : '保存済みの範囲内')
      : (selected ? '更新あり　' : 'ダウンロード　') + (bytes < 100000 ? Math.ceil(bytes / 1000) + ' KB' : mb(bytes))
    return '<div class="download-row"><span><b>' + title + '</b><small>' + info + '</small></span>' +
      (bytes || !selected ? btn('save', bytes ? (selected ? '更新' : '保存') : '個別に保持', 'primary', group) : '') +
      (selected ? btn('remove', '削除', 'action', group) : '') + '</div>'
  }
  body().innerHTML = '<section id="release" aria-label="アプリと地図の更新" aria-live="polite"></section>' +
    '<div id="progress" role="status"></div>' +
    card('map', '全国の路線図・駅検索') +
    '<h3>地域を選んで保存</h3>' +
    para('最初の地域には全国の概略図と駅検索を含みます。2つ目からは追加で必要な容量を表示します。') +
    Object.keys(regions).map((g) => card(g, g)).join('') +
    '<h3>過去の地図</h3>' + card('history', '年代別データ 2020〜2024') +
    para('圏外での起動には全国版または1地域以上の保存が必要です。地域外は概略表示になります。共有するデータは最後の地域を削除するまで残ります。')
  updates.draw()
}
async function saveOffline(group) {
  if (saving) return
  saving = true
  try {
    await offlineLock(() => saveMap(group, (n, m) => {
      if ($('#progress'))
        $('#progress').innerHTML =
          '<progress max="' + m + '" value="' + n + '"></progress>' + n + ' / ' + m
    }))
    if (mode === 'offline') await offline()
    toast('地図を保存しました')
  } catch (e) {
    toast('保存できませんでした。' + e.message)
  } finally {
    saving = false
  }
}
let watchActive = false
function gps() {
  if (!navigator.geolocation) return toast('位置情報を利用できません')
  if (watchActive && follow) {
    navigator.geolocation.clearWatch(watch)
    watchActive = false
    pause()
    t.gps = null
    map.render()
    return
  }
  const track = watchActive && !!t.gps
  if (track) {
    follow = true
    $('#gps').classList.add('on')
    t.view = { ...t.view, ...t.gps }
    map.render()
    toast('現在地を追従中')
    return
  }
  if (watchActive) return
  watchActive = true
  toast('現在地を確認しています')
  watch = navigator.geolocation.watchPosition(
    ({ coords }) => {
      const first = !t.gps
      t.gps = { lat: coords.latitude, lon: coords.longitude, acc: coords.accuracy }
      if (first || follow)
        t.view = { ...t.view, lat: t.gps.lat, lon: t.gps.lon, z: Math.max(t.view.z, 12) }
      if (first) toast('もう一度押すと現在地を追従します')
      map.render()
    },
    () => {
      pause()
      watchActive = false
      navigator.geolocation.clearWatch(watch)
      toast('現在地を取得できません。位置情報の許可を確認してください')
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
  )
}
function about() {
  panel(
    'about',
    '使い方・データと出典',
    '<h3>収録範囲と注意事項（ベータ版）</h3>' + para(
      '線路・駅の位置の基準日 ' +
        net.date +
        ' ／ ' +
        net.lines.size.toLocaleString() +
        ' 路線・系統 ／ ' +
        net.stations.size.toLocaleString() +
        ' 駅グループ',
    ) +
      para(
        '路線名や運行区間は各社の旅客案内に合わせて一部調整しています。駅番号や停車駅などの案内には基準日より後の資料も使っています。駅の順序・色・乗換・県名には推定を含みます。運休、直通、列車の停車駅や訪問先は各社の公式案内でご確認ください。',
      ) +
      para('乗換の記号や点線は実際の歩行経路とは異なります。') +
      para(
        '営業キロ未収録の区間は距離と踏破率の対象外。JRの駅間距離は補助資料による暫定値を含みます。駅訪問は手動です。個人の記録はこのブラウザ内に保存されます。',
      ) +
      '<p>駅番号と公式リンクは確認できた駅に表示します。個別ページがない場合は路線案内を表示します。リンク先は地図の基準日以降の変更を含みます。</p><p>路線色は各社の路線記号や公式路線図を参考にしています。PDF・画像からの近似色を含みます。出典のない路線は仮の配色で、過去の地図にも現在の色を使っています。</p>' +
      '<h3>出典・加工</h3><p>国土交通省 <a href="https://nlftp.mlit.go.jp/ksj/" target="_blank" rel="noopener">国土数値情報</a>（鉄道 N02、行政区域 N03、湖沼 W09、空港 C28）、国土地理院 <a href="https://www.gsi.go.jp/kankyochiri/gm_jpn.html">地球地図日本</a>・<a href="https://maps.gsi.go.jp/development/vt_expt.html">地理院地図Vector</a> をシンプル路線図が加工。鉄道・行政区域は <a href="https://creativecommons.org/licenses/by/4.0/deed.ja">CC BY 4.0</a>。湖沼・空港は<a href="https://nlftp.mlit.go.jp/ksj/other/agreement_02.html" target="_blank" rel="noopener">国土数値情報の旧約款準拠版</a>に基づき使用しています。位置や時点のずれ、欠落があるため、測量・航法・各種証明には使用しないでください。</p>' +
      para(
        '都道府県の目安は Natural Earth、駅の英語・読みは Wikidata 等。旅客案内は事業者資料に基づく独自編集。',
      ) +
      '<p>JR在来線の暫定営業キロは日本語版ウィキペディアの各記事を基にシンプル路線図が加工しました（<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja">CC BY-SA 4.0</a>）。各記事の版と執筆者へのリンクは出典の詳細に掲載しています。</p>' +
      '<a class="row" href="./sources.txt" target="_blank">出典と収録範囲の詳細 ↗</a>',
  )
  body().prepend(guide)
}
function gpsShare() {
  const v = t.view,
    u = new URL('./', location.href)
  u.hash = [v.lon.toFixed(5), v.lat.toFixed(5), v.z.toFixed(2)].join(',')
  panel(
    'share',
    'この場所を共有',
    para(
      '地図の中心と縮尺を共有します。現在地が中心の場合は場所が相手に伝わります。お気に入りや乗車記録は含みません。',
    ) +
      '<input id="url" readonly value="' +
      h(u.href) +
      '"><div class="actions">' +
      btn('copy', 'URLをコピー') +
      (navigator.share ? btn('send', '共有先を選択', 'primary') : '') +
      '</div>',
  )
}
function backup() {
  panel(
    'backup',
    '個人記録のバックアップ',
    para(
      'お気に入り、訪問駅、乗車記録をJSONファイルに書き出します。機種変更やブラウザのデータ削除の前に保存してください。',
    ) +
      '<div class="actions">' +
      btn('export', '書き出す', 'primary') +
      btn('import', '読み込む') +
      '</div>',
  )
}
$('#import').onchange = async (e) => {
  try {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 20e6) throw Error()
    const data = JSON.parse(await file.text())
    if (data.schema !== 1 || !validBook(data.book)) throw Error()
    if (confirm('今の個人記録を読み込んだファイルの内容で置き換えますか？')) {
      t.book = reconcileBook(data.book, present)
      update()
      toast('個人記録を復元しました')
    }
  } catch {
    toast('ファイルを確認してください')
  } finally {
    e.target.value = ''
  }
}
function flip(list, id) {
  const i = list.indexOf(id)
  if (i < 0) list.push(id)
  else list.splice(i, 1)
}
function findLine(l) {
  if (l) {
    linePanel(l)
    map.fit(l, innerHeight * 0.42)
  }
}
function findStation(s) {
  if (s) {
    ensure(s.lines[0] || { kind: 'JR' })
    go(s, 14)
    station(s)
  }
}
const handlers = {
  close,
  search,
  menu,
  installApp: installer.request,
  layers,
  gps,
  about,
  offline,
  backup,
  share: gpsShare,
  stats: dashboard,
  log,
  time: () => timePanel(),
  applyYear,
  home: () => showMap(),
  rideMap: () => showMap({ riding: true }),
  findRide: () => {
    if (!live()) showMap()
    search()
  },
  statsLine: (id) => {
    if (!live()) showMap()
    findLine(present.lines.get(id))
  },
  in: () => map.zoom(1),
  out: () => map.zoom(-1),
  north: () => {
    t.view.a = 0
    map.render()
  },
  city: (id) => {
    close()
    const [lon, lat, z] = cities[id]
    go({
      lon,
      lat,
      z:
        id === '全国'
          ? clamp(Math.log2((Math.min(innerWidth / 26, innerHeight / 31) * 360) / 256), 3.5, 5.8)
          : z,
    })
  },
  filter: (id) => {
    if (t.kinds.length === 1 && t.kinds[0] === id) return toast('1種類以上選択してください')
    flip(t.kinds, id)
    persistOptions()
    layers()
    map.render()
  },
  toggle: (id) => {
    t[id] = !t[id]
    if (t.north) t.view.a = 0
    theme()
    persistOptions()
    layers()
    map.render()
  },
  line: (id) => linePanel(net.lines.get(id)),
  station: (id) => findStation(net.stations.get(id)),
  findLine: (id) => findLine(net.lines.get(id)),
  findStation: (id) => findStation(net.stations.get(id)),
  showServices: serviceList,
  service: (id) => {
    oldView = null
    servicePanel(services.all.get(+id))
  },
  findService: (id) => {
    close()
    servicePanel(services.all.get(+id), true)
  },
  serviceStation: (id) => {
    const s = net.stations.get(id)
    go(s, 14)
    station(s, t.service)
  },
  serviceReturn: () => servicePanel(t.service),
  serviceBack: () => linePanel(t.selected),
  serviceRecord,
  serviceWhole: () => {
    $('#from').value = t.service.path[0].id
    $('#to').value = t.service.path.at(-1).id
    $('#from').onchange()
  },
  serviceSave: () => {
    const ride = serviceRide(t.service, $('#from').value, $('#to').value)
    if (!ride) return toast('乗車駅と降車駅を選択してください')
    const date = $('#date').value
    if (!$('#date').checkValidity() || date > day()) return toast('乗車日を確認してください')
    t.book.rides.unshift({ ...ride, date, year: t.year })
    update()
    servicePanel(t.service)
    toast('乗車記録を保存しました')
  },
  fit: () => {
    if (oldView) {
      t.view = oldView
      oldView = null
      map.render()
    } else {
      oldView = { ...t.view }
      if (t.service) fitService()
      else map.fit(t.selected, sheet.getBoundingClientRect().height)
    }
    if (t.service) servicePanel(t.service)
    else linePanel(t.selected, true)
  },
  favorite: (id, b) => {
    flip(t.book.favorites, id)
    b.setAttribute('aria-pressed', String(b.classList.toggle('fav')))
    update()
  },
  guide: () => switchStationTab(sheet, 'guide'),
  stationTab: (id) => switchStationTab(sheet, id),
  resizeStation: () => resizeStation(sheet, !sheet.classList.contains('expanded')),
  visit: (id, button) => {
    flip(t.book.visits, id)
    const visited = t.book.visits.includes(id)
    button.setAttribute('aria-pressed', String(visited))
    button.innerHTML = visitLabel(visited)
    update()
  },
  starred: () => {
    if (!live()) showMap()
    starred()
  },
  addArea: () => {
    const { lon, lat, z } = t.view
    placeForm({ type: 'area', lon, lat, z })
  },
  editPlace: (id) => placeForm(t.book.places[+id], +id),
  savePlace,
  placeGo: (id) => {
    go(t.book.places[+id])
    close()
  },
  placeDelete: (id) => {
    if (!confirm('「' + t.book.places[+id].name + '」をお気に入りから削除しますか？')) return
    if (savePlaces(t.book.places.filter((_, i) => i !== +id))) starred()
  },
  record,
  paint: () => paint(false),
  whole: () => paint(true),
  paintSave: () => addRide([...t.mark]),
  routeSave: () => {
    const a = $('#from').value,
      b = $('#to').value
    addRide(routes(t.selected, a, b)[+($('#way')?.value || 0)], a, b)
  },
  mileage: (id) => {
    primaryOnly = id === 'primary'
    persist('primaryOnly', primaryOnly)
    dashboard()
  },
  kind: (id) => {
    kind = id
    dashboard()
  },
  by: (id) => {
    by = id
    dashboard()
  },
  delRide: (id) => {
    if (confirm('この乗車記録を削除しますか？')) {
      t.book.rides.splice(+id, 1)
      update()
      log()
    }
  },
  checkUpdate: updates.check,
  updateDetails: updates.open,
  applyUpdate: updates.apply,
  later: () => {
    updates.defer()
    if (mode === 'offline') close()
  },
  save: saveOffline,
  remove: async (id) => {
    if (saving || !confirm('選択した地図の保存を解除しますか？ ほかの保存地域と乗車記録は残ります。')) return
    saving = true
    try {
      await offlineLock(() => removeMap(id))
      if (mode === 'offline') await offline()
    } catch {
      toast('地図を削除できませんでした')
    } finally {
      saving = false
    }
  },
  compare: (id) => timePanel(id === '1', +sheet.querySelector('input').value),
  copy: async () => {
    const input = $('#url')
    input.select()
    try {
      await navigator.clipboard.writeText(input.value)
      toast('コピーしました')
    } catch {
      toast('選択したURLをコピーしてください')
    }
  },
  send: async () => {
    try {
      await navigator.share({ title: 'シンプル路線図', url: $('#url').value })
    } catch {}
  },
  export: () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ schema: 1, book: t.book })], { type: 'application/json' }),
    )
    a.download = 'tetsuro-' + day() + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  },
  import: () => $('#import').click(),
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (!b || (!map && !b.closest('#load #release'))) return
  if (updates.applying) return toast('更新しています。完了後に再読み込みします')
  const { act, id } = b.dataset
  if (t.edit && ['menu', 'layers', 'time', 'starred', 'search'].includes(act)) close()
  handlers[act]?.(id, b)
})
document.addEventListener('change', (e) => {
  if (e.target.dataset.date != null && e.target.checkValidity()) {
    t.book.rides[+e.target.dataset.date].date = e.target.value
    update()
    toast('乗車日を更新しました')
  }
})
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && map) {
    if (!mode && !$('#map-mode').hidden) showMap()
    else close()
  }
  if (mode !== 'station' || !e.target.closest?.('[role=tab]')) return
  const tabs = [...sheet.querySelectorAll('[role=tab]')]
  const i = tabs.indexOf(e.target)
  const next = {
    Home: 0, End: tabs.length - 1, ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length,
  }[e.key]
  if (tabs[next]) {
    e.preventDefault()
    switchStationTab(sheet, tabs[next].dataset.id, true)
  }
})
addEventListener('pagehide', () => persist('view', t.view))
async function startApp() {
  if ('serviceWorker' in navigator)
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .catch(() => toast('オフライン機能を開始できませんでした'))
  try {
    await loadManifest()
    const [raw, base] = await Promise.all([unpack('atlas'), unpack('base')])
    net = present = network(raw)
    services = serviceIndex(present)
    t.book = reconcileBook(t.book, present)
    map = new RailMap($('#map'), t, base, net, emit)
    showMap()
    updates.start()
  } catch (err) {
    console.error(err)
    $('#load p').textContent = '地図を開けませんでした。通信環境を確認して再読み込みしてください。'
    // An older, unsaved map pack may have disappeared from the server.
    // Keep the update controls reachable even when the map cannot start.
    const release = document.createElement('section')
    release.id = 'release'
    release.setAttribute('aria-label', 'アプリと地図の更新')
    release.setAttribute('aria-live', 'polite')
    $('#load').append(release)
    updates.start()
    const retry = document.createElement('button')
    retry.className = 'primary'
    retry.textContent = '再読み込み'
    retry.onclick = () => location.reload()
    $('#load').append(retry)
  }
}
startApp()
