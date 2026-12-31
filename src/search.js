import { norm } from './model.js'

// Match an omitted company name only on its own lines. For example, the
// 山陽 in 広電's 山陽女学園前 isn't the name of the operating company.
const companyPrefixes = new Map(
  [
    ['近畿日本鉄道', '近鉄', 'きんてつ', 'kintetsu'],
    ['名古屋鉄道', '名鉄', 'めいてつ', 'meitetsu'],
    ['四日市あすなろう鉄道', 'あすなろう', 'あすなろう', 'asunarou'],
    ['京成電鉄', '京成', 'けいせい', 'keisei'],
    ['京浜急行電鉄', '京急', 'けいきゅう', 'keikyu'],
    ['京王電鉄', '京王', 'けいおう', 'keio'],
    ['小田急電鉄', '小田急', 'おだきゅう', 'odakyu'],
    ['東武鉄道', '東武', 'とうぶ', 'tobu'],
    ['西武鉄道', '西武', 'せいぶ', 'seibu'],
    ['京阪電気鉄道', '京阪', 'けいはん', 'keihan'],
    ['西日本鉄道', '西鉄', 'にしてつ', 'nishitetsu'],
    ['山陽電気鉄道', '山陽', 'さんよう', 'sanyo'],
    ['神戸電鉄', '神鉄', 'しんてつ', 'shintetsu'],
    ['広島電鉄', '広電', 'ひろでん', 'hiroden'],
    ['高松琴平電気鉄道', '琴電', 'ことでん', 'kotoden'],
    ['北陸鉄道', '北鉄', 'ほくてつ', 'hokutetsu'],
    ['東京地下鉄', '地下鉄', 'ちかてつ', 'chikatetsu'],
    ['東葉高速鉄道', '東葉', 'とうよう', 'toyo'],
    ['東京モノレール', 'モノレール', 'ものれーる', 'monorail'],
    ['西日本旅客鉄道', 'JR', 'じぇいあーる', 'jr'],
  ].map(([op, ...names]) => [op, names.map(norm)]),
)

// Destination names whose short form isn't the operator prefix rule.
// Match the complete name, never drop arbitrary geographic prefixes like 東 or 新.
const destinations = new Map([
  ['大阪梅田', ['梅田', 'うめだ', 'umeda']],
  ['大阪難波', ['難波', 'なんば', 'namba']],
  ['大阪上本町', ['上本町', 'うえほんまち', 'uehommachi']],
  ['大阪阿部野橋', ['阿部野橋', 'あべのばし', 'abenobashi']],
  ['京都河原町', ['河原町', 'かわらまち', 'kawaramachi']],
  ['神戸三宮', ['三宮', '三の宮', 'さんのみや', 'sannomiya']],
  ['三ノ宮', ['三宮']],
  ['三宮', ['三の宮']],
  ['西鉄福岡（天神）', ['福岡', 'ふくおか', 'fukuoka', '天神', 'てんじん', 'tenjin']],
])
const shortNames = {
  阪急電鉄: '阪急',
  阪神電気鉄道: '阪神',
  南海電気鉄道: '南海',
  大阪市高速電気軌道: '大阪メトロ',
  東京地下鉄: '東京メトロ',
  西日本旅客鉄道: 'JR西日本',
  東京モノレール: '東京モノレール',
}
const operator = (l) => shortNames[l.operator] || companyPrefixes.get(l.operator)?.[0] || l.operatorName

// Cache per object so a map in another year never inherits a different
// station's names, numbers or operators. Only normalize actual candidates.
const cache = new WeakMap()
function terms(s) {
  if (cache.has(s)) return cache.get(s)
  const names = [s.name, s.kana || '', s.en || ''].map(norm)
  const aliases = [...(destinations.get(s.name) || [])]
  for (const l of s.lines) {
    const prefix = companyPrefixes.get(l.operator)
    if (!prefix || !names[0].startsWith(prefix[0]) || names[0].length <= prefix[0].length + 1) continue
    for (const [i, part] of prefix.entries())
      if (names[i].startsWith(part)) aliases.push(names[i].slice(part.length))
  }
  const codes = s.lines.flatMap((l) => l.numbers?.[s.id]?.split('・').map(norm) || [])
  const result = [...names, ...aliases, ...codes].filter(Boolean)
  cache.set(s, result)
  return result
}

const lineCache = new WeakMap()
function lineTerms(line) {
  if (!lineCache.has(line)) {
    const operators = [operator(line), line.operatorName, line.operator]
    if (line.kind === 'JR') operators.push('JR')
    lineCache.set(line, {
      name: norm(line.name),
      formal: norm(String(line.formal || '')),
      code: norm(line.code || ''),
      operators: [...new Set(operators.map(norm))].sort((a, b) => b.length - a.length),
    })
  }
  return lineCache.get(line)
}

// Exact names and recognized short forms share the existing station rank.
// Keep company-only substring hits behind actual station and line matches.
export function searchNetwork(net, query) {
  const k = norm(query)
  if (!k) return []
  const stations = [],
    exact = [],
    hubs = [],
    prefixes = [],
    partial = [],
    lines = [],
    otherLines = [],
    metadata = []
  const qualified = new Map()
  for (const l of net.lines.values()) {
    const { name, formal, code, operators } = lineTerms(l)
    const op = operators.find((o) => k.startsWith(o))
    const suffix = op ? k.slice(op.length) : ''
    if (suffix) qualified.set(l, suffix)
    if (name === k || name === suffix || formal === k || code === k || op === k) exact.push(l)
    else if (name.startsWith(k) || (suffix && name.startsWith(suffix))) lines.push(l)
    else if (name.includes(k)) otherLines.push(l)
    else if (l.query.includes(k) || operators.some((o) => o.includes(k))) metadata.push(l)
  }
  for (const s of net.ranked) {
    const destination = destinations.has(s.name)
    if (
      !s.query.includes(k) &&
      !destination &&
      !(qualified.size && s.lines.some((l) => qualified.has(l)))
    )
      continue
    const names = terms(s)
    if (
      names.includes(k) ||
      (qualified.size && s.lines.some((l) => qualified.has(l) && names.includes(qualified.get(l))))
    )
      stations.push(s)
    else if (names.some((n) => n.startsWith(k))) (destination ? hubs : prefixes).push(s)
    else if (names.some((n) => n.includes(k))) partial.push(s)
  }
  return [...stations, ...exact, ...hubs, ...lines, ...prefixes, ...partial, ...otherLines, ...metadata]
}

export function stationSubtitle(s) {
  const operators = [...new Set(s.lines.map(operator))]
  const routes = operators.length === 1 ? s.lines.slice(0, 3).map((l) => l.name) : []
  return [s.pref, operators.join('・'), routes.join('・')].filter(Boolean).join('　')
}
