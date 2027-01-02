import { splitJoban, resolveJobanRide } from './joban.js'
import { splitKeio, resolveKeioRide } from './keio.js'
import { splitOgaki, resolveOgakiRide } from './ogaki.js'
import { applyJrKm } from './jr-km.js'
import { attachGuides, guideDate, regionalServices } from './official.js'
import { connectGuides, throughServices, separateServices } from './corridors.js'
import { setTrackLimits } from './geometry.js'
import { walkingLinks } from './transfers.js'
import { applyBranding, passengerLines } from './branding.js'

export const kinds = ['JR', '私鉄', '公営', 'その他']
export { clamp } from './geometry.js'
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export function norm(s) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replaceAll('ヶ', 'ケ')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[\s・ー-]/g, '')
    .replace('中央線総武線', '中央総武線')
    .replace(/駅$/, '')
}
export const company = (o) =>
  ({
    東日本旅客鉄道: 'JR東日本',
    東海旅客鉄道: 'JR東海',
    西日本旅客鉄道: 'JR西日本',
    九州旅客鉄道: 'JR九州',
    北海道旅客鉄道: 'JR北海道',
    四国旅客鉄道: 'JR四国',
    東京地下鉄: '東京メトロ',
    東京都: '東京都交通局',
    横浜市: '横浜市交通局',
    近畿日本鉄道: '近鉄',
    名古屋鉄道: '名鉄',
  })[o] || o
export const empty = () => ({ rides: [], visits: [], favorites: [], places: [] })
export const covered = (book) => new Set(book.rides.flatMap((r) => r.keys))
export const stationPriority = new Set(
  '水戸 岐阜 大津 新山口 佐賀 大分 東京 新宿 池袋 品川 上野 大宮 横浜 川崎 千葉 新橋 渋谷 秋葉原 北千住 大阪 梅田 天王寺 京都 名古屋 札幌 仙台 広島 博多 福岡空港 鹿児島中央 函館 小田原 浜松 静岡 三島 岡山 金沢 長野 長崎 熊本 旭川 青森 盛岡 福島 新潟 神戸 三ノ宮 津 桑名 四日市 近鉄四日市 伊勢市 松阪 松山 奈良 高松 姫路 那覇空港 松本 豊橋 敦賀 富山 高崎 山形 宇都宮 小倉 釧路 高知 徳島 宮崎 和歌山 鳥取 甲府 秋田 松江'.split(
    ' ',
  ),
)
// Only the intended hub gets the national-scale boost, e.g. 神戸 in Hyogo.
const hubPrefectures = new Map(
  Object.entries({
    大宮: '埼玉県',
    長崎: '長崎県',
    福島: '福島県',
    神戸: '兵庫県',
    松山: '愛媛県',
    高松: '香川県',
    小倉: '福岡県',
  }),
)
function hubWeight({ name, pref }) {
  return stationPriority.has(name) &&
    (!hubPrefectures.has(name) || hubPrefectures.get(name) === pref)
    ? 12
    : 0
}
export function network(raw) {
  const stations = new Map(
    raw.stations.map((s) => [s.id, { ...s, lines: [], weight: hubWeight(s) }]),
  )
  const edges = new Map()
  for (const line of raw.lines) {
    line.stations = [...new Set(line.stations)].filter((id) => stations.has(id))
    line.operatorName = company(line.operator)
    line.adj = new Map()
    for (const [i, e] of line.edges.entries()) {
      e.index = i
      if (!e.a || !e.b || e.a === e.b || !stations.has(e.a) || !stations.has(e.b)) continue
      e.key = line.id + ':' + [e.a, e.b].sort().join('/')
      // Keep all geometry for rendering, but traverse each station pair only once.
      const prior = edges.get(e.key)
      if (prior) {
        if (e.km > 0 && !prior.km) prior.km = e.km
        continue
      }
      edges.set(e.key, e)
      for (const id of [e.a, e.b]) {
        if (!line.adj.has(id)) line.adj.set(id, [])
        line.adj.get(id).push(e)
      }
    }
    line.keys = [...new Set(line.edges.map((e) => e.key).filter(Boolean))]
    applyBranding(line, stations, routes)
  }
  let lines = passengerLines(raw.lines)
  const current = raw.date === guideDate
  if (current) {
    attachGuides(lines, stations)
    connectGuides(lines, edges)
    regionalServices(lines, routes)
  }
  throughServices(lines, stations, edges, current)
  // Distances refer to the source station pairs, before assembling express legs.
  if (current) applyJrKm({ lines, stations, edges })
  const order = new Map([...lines.keys()].map((id, i) => [id, i]))
  const legacyEdges = splitJoban(lines, edges, current)
  splitKeio(lines, stations, edges, current)
  splitOgaki(lines, stations, edges)
  // Keep each new service next to its parent in station sheets.
  const rank = (l) => order.get(l.id) ?? order.get(l.splitFrom)
  lines = new Map([...lines].sort((a, b) => rank(a[1]) - rank(b[1])))
  for (const line of lines.values()) {
    if (line.pivot && line.operator === '近畿日本鉄道') applyBranding(line, stations, routes)
    for (const e of line.edges) e.line = line
    for (const id of line.stations) {
      const s = stations.get(id)
      // Shared approaches do not make a second interchange (名鉄名古屋).
      // Keep the weight of independent branches even with a shared number (犬山).
      if (!line.sharedApproach?.includes(id)) s.weight += line.name.includes('新幹線') ? 4 : 1
      s.lines.push(line)
    }
    setTrackLimits(line, stations)
    line.query = norm(
      [line.name, line.formal, line.operator, line.operatorName, line.code].join(' '),
    )
  }
  separateServices(lines)
  const ranked = [...stations.values()].sort((a, b) => b.weight - a.weight)
  for (const s of ranked)
    s.query = norm([s.name, s.en, s.kana, ...s.lines.map((l) => l.numbers?.[s.id])].join(' '))
  return {
    date: raw.date,
    lines,
    stations,
    edges,
    ranked,
    legacyEdges,
    walks: walkingLinks(stations),
    diff: raw.diff || [],
  }
}
// Traverse only actual connections. Each simple route is a separate candidate, including loops.
export function routes(line, from, to, limit = 4) {
  if (!from || !to || from === to) return []
  const results = [],
    queue = [[from, [], new Set([from])]]
  for (let i = 0; i < queue.length && i < 4000 && results.length < limit; i++) {
    const [node, path, seen] = queue[i]
    for (const e of line.adj.get(node) || []) {
      if (e.oneWay && e.a !== node) continue
      const next = e.a === node ? e.b : e.a
      if (seen.has(next)) continue
      if (next === to) {
        const keys = [...path, e.key]
        if (!results.some((a) => a.join() === keys.join())) results.push(keys)
      } else queue.push([next, [...path, e.key], new Set([...seen, next])])
    }
  }
  return results
}
export function stats(net, book, kind = '全体', by = 'operatorName', primaryOnly = false) {
  const done = covered(book),
    visits = new Set(book.visits)
  const group = new Map(),
    total = { km: 0, used: 0, unknown: 0, count: 0, done: 0 }
  const all = new Set()
  function add(obj, e, known) {
    obj.count++
    if (known && e.kmProvisional) obj.provisional = (obj.provisional || 0) + 1
    if (known) obj.km += Math.round(10 * e.km)
    else obj.unknown++
    if (done.has(e.key)) {
      obj.done++
      if (known) obj.used += Math.round(e.km * 10)
    }
  }
  for (const l of net.lines.values()) {
    if (kind !== '全体' && l.kind !== kind) continue
    l.stations.forEach((id) => all.add(id))
    for (const k of l.keys) {
      const e = net.edges.get(k),
        a = net.stations.get(e.a),
        b = net.stations.get(e.b)
      const name =
        by === 'pref'
          ? a.pref && a.pref === b.pref
            ? a.pref
            : '県境・未配分'
          : by === 'line'
            ? l.id
            : l.operatorName
      if (!group.has(name)) group.set(name, { km: 0, used: 0, unknown: 0, count: 0, done: 0 })
      const known = e.km > 0 && (!primaryOnly || !e.kmProvisional)
      add(total, e, known)
      add(group.get(name), e, known)
    }
  }
  return {
    group,
    total,
    visits: [...all].filter((id) => visits.has(id)).length,
    stations: all.size,
  }
}
// Resolve renamed, joined and split passenger lines without assigning
// ambiguous records to both of the new services.
export function reconcileBook(book, net) {
  const ids = new Map()
  for (const line of net.lines.values()) {
    if (line.continuation) ids.set(line.continuation.id, line.id)
    for (const part of line.continuations || []) ids.set(part.id, line.id)
  }
  const favorites = book.favorites.map((k) =>
    k.startsWith('l:') && ids.has(k.slice(2)) ? 'l:' + ids.get(k.slice(2)) : k,
  )
  const rides = book.rides.map((r) => {
    if (net.legacyEdges && r.keys.some((k) => net.legacyEdges.has(k))) return resolveJobanRide(r, net)
    r = resolveKeioRide(r, net)
    r = resolveOgakiRide(r, net)
    const line = net.lines.get(ids.get(r.line) || r.line)
    return line &&
      (r.line !== line.id ||
        (line.atlasName === r.name && line.name !== r.name) ||
        String(line.formal || '')
          .split('・')
          .includes(r.name))
      ? { ...r, line: line.id, name: line.name }
      : r
  })
  return { ...book, favorites: [...new Set(favorites)], rides }
}
export function validBook(b) {
  return (
    b &&
    ['rides', 'visits', 'favorites', 'places'].every((k) => Array.isArray(b[k])) &&
    b.rides.every(
      (r) =>
        r &&
        Array.isArray(r.keys) &&
        r.keys.every((x) => typeof x === 'string') &&
        typeof r.name === 'string' &&
        typeof r.date === 'string' &&
        (!r.date || /^\d{4}-\d\d-\d\d$/.test(r.date)),
    ) &&
    [...b.visits, ...b.favorites].every((x) => typeof x === 'string') &&
    b.places.every(
      (p) => p && typeof p.name === 'string' && [p.lon, p.lat, p.z].every(Number.isFinite),
    )
  )
}
