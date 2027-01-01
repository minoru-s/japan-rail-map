import { passengerOperator, routeName } from './passenger-names.js'
import { guides } from './official-data.js'

// IDs in the atlas are specific to this release. Never infer an association
// from a station name (or a recycled ID in an older map).
export const guideDate = '2025-12-31'

export function attachGuides(lines, stations) {
  for (const [id, original] of lines) {
    const g = guides[id]
    if (!g) continue
    const line = {
      ...original,
      guide: g.source,
      numbers: { ...g.numbers, ...original.numbers },
      links: {},
      atlasName: original.name,
    }
    if (g.name && g.name !== line.name) {
      line.formal ??= line.name
      line.name = g.name
    }
    if (g.code) line.code = g.code
    if (g.color && g.colorSource && g.colorNote) {
      line.color = g.color
      line.brand = {
        source: g.colorSource,
        note: g.colorNote,
        sections: original.brand?.sections || [],
      }
    }
    for (const sid of line.stations) {
      const station = stations.get(sid)
      const page = station.kintetsuPage
      if (line.operator === '近畿日本鉄道' && page)
        line.links[sid] = 'https://www.kintetsu.co.jp/station/station_info/station' + page + '.html'
      else if (g.links?.[sid] !== undefined) line.links[sid] = g.base + g.links[sid]
    }
    lines.set(id, line)
  }
  // 富山地方鉄道 has two disconnected 本線 in the same atlas record. The
  // 南富山駅前–電鉄富山駅・エスタ前 component uses the city tram guide.
  const main = lines.get('l34c2fa25')
  const tram = lines.get('l16071e0a')
  if (main && tram) {
    const pending = new Set(['s1991']) // 南富山駅前
    const service = { brand: passengerOperator(tram), guide: tram.guide }
    main.stationServices = {}
    for (const id of pending) {
      main.stationServices[id] = service
      for (const edge of main.adj.get(id) || []) pending.add(edge.a === id ? edge.b : edge.a)
    }
  }
}

// A station can have several operators, each with multiple services. Give a
// specific station or timetable page priority over the operator-wide index.
export function stationResources(station) {
  const direct = new Map(),
    indexes = new Map(),
    stationPages = new Map()
  const brandKey = (l) => l.operator + '/' + passengerOperator(l, station.id)
  // Joint stations sometimes use a single page for two companies. Keep
  // both names. Conversely, a municipal tram can have its own guide even
  // when a sister service has a station-specific page.
  function collect(group, url, line) {
    const item = group.get(url) || { brands: new Set(), lines: new Set(), lineIds: [] }
    item.brands.add(passengerOperator(line, station.id))
    item.lines.add(routeName(line, station.id))
    item.lineIds.push(line.id)
    group.set(url, item)
  }
  for (const l of station.lines) {
    const url = l.links?.[station.id]
    if (!url) continue
    const key = brandKey(l)
    // Only inherit a page when there is a single unambiguous destination.
    if (!stationPages.has(key)) stationPages.set(key, url)
    else if (stationPages.get(key) !== url) stationPages.set(key, null)
  }
  for (const l of station.lines) {
    // Some lines share their operator's station page without their own URL
    // (e.g. 東急目黒線 at 武蔵小杉). Keep their badges on the common page.
    const url = l.links?.[station.id] || stationPages.get(brandKey(l))
    if (url) collect(direct, url, l)
    else {
      const guide = l.stationServices?.[station.id]?.guide || l.guide
      if (guide) collect(indexes, guide, l)
    }
  }
  const result = []
  for (const [url, { brands, lines, lineIds }] of direct) {
    const item = { operator: [...brands].join('・'), url, direct: true, lines: [...lines], lineIds }
    // The official JR East station index and timetable use the same station
    // IDs. All 1,626 matched the operator's three regional maps on 2026-12-31.
    const jrEast = item.url.match(
      /^https:\/\/timetables\.jreast\.co\.jp\/timetable\/list(\d{4})\.html$/,
    )
    if (jrEast) {
      result.push({ ...item, label: '時刻表' }, {
        ...item,
        url: 'https://www.jreast.co.jp/estation/station/info.aspx?StationCd=' + Number(jrEast[1]),
        label: '駅情報・構内図',
      })
      continue
    }
    if ([...direct.values()].some((x) =>
      x.brands !== brands && [...brands].some((b) => x.brands.has(b)),
    )) {
      item.label = item.lines.join('・') + 'の駅情報'
    } else item.label = '駅情報・時刻表'
    result.push(item)
  }
  for (const [url, { brands, lines, lineIds }] of indexes) {
    if (direct.has(url)) continue
    const operator = [...brands].join('・')
    const name = [...lines].join('・')
    result.push({ operator, label: name === operator ? '路線案内' : name + 'の路線案内', url, direct: false, lineIds })
  }
  return result
}
// The JR West map names only part of these routes. Partition the existing
// intervals rather than cloning a second set of ride keys. The identifiers
// on the old detail tiles still refer to the full, original edge array.
export function regionalServices(lines, routes) {
  function split(parent, id, name, code, from, to) {
    const original = lines.get(parent)
    if (!original) return
    const paths = routes(original, from, to, 2)
    if (paths.length !== 1) throw Error('Ambiguous passenger section: ' + name)
    const keys = new Set(paths[0])
    const group = (e) => keys.has(e.key) || (!e.key && id === 'jr-kinokuni')
    for (const portion of [true, false]) {
      const edges = original.edges.filter((e) => group(e) === portion)
      const adj = new Map()
      for (const [sid, list] of original.adj) {
        const retained = list.filter((e) => group(e) === portion)
        if (retained.length) adj.set(sid, retained)
      }
      const stations = original.stations.filter((sid) => adj.has(sid))
      const pick = (values) =>
        Object.fromEntries(stations.filter((s) => values[s]).map((s) => [s, values[s]]))
      const line = {
        ...original,
        id: portion ? id : parent,
        splitFrom: parent,
        stations,
        edges,
        adj,
        keys: original.keys.filter((k) => keys.has(k) === portion),
        links: pick(original.links),
        numbers: pick(original.numbers),
      }
      if (portion) {
        line.name = name
        line.formal = id === 'jr-takarazuka' ? '東海道線・福知山線' : original.name
        line.code = code
        line.color = edges.find((e) => e.key)?.color || original.color
        if (id === 'jr-sagano') {
          const section = line.brand.sections.find((s) => s.from === '京都')
          line.brand = { source: section.source, note: section.note, sections: [] }
        }
      } else {
        // A terminal may be shared; keep its number on the numbered service.
        if (id === 'jr-sagano' || id === 'jr-takarazuka') delete line.numbers[to]
      }
      lines.set(line.id, line)
    }
  }
  split('l48e83336', 'jr-sagano', '嵯峨野線', 'E', 's6079', 's5695')
  split('l01d22bb6', 'jr-takarazuka', 'JR宝塚線', 'G', 's6918', 's5815')
  split('lb71820bf', 'jr-kinokuni', 'きのくに線', 'W', 's8874', 's8365')
  split('lba82ebeb', 'jr-wadamisaki', '和田岬線', undefined, 's7298', 's7385')
}
