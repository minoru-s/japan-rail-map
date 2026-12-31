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
}

// A station can have several operators, each with multiple services. Give a
// specific station or timetable page priority over the operator-wide index.
export function stationResources(station) {
  const direct = new Map(),
    indexes = new Map(),
    found = new Set()
  for (const l of station.lines) {
    const url = l.links?.[station.id]
    if (!url) continue
    const operator = l.operatorName
    const item = direct.get(url) || { operator, url, direct: true, lines: [] }
    if (!item.lines.includes(l.name)) item.lines.push(l.name)
    direct.set(url, item)
    found.add(l.operator)
  }
  const result = []
  for (const item of direct.values()) {
    // The official JR East station index and timetable use the same station
    // IDs. All 1,626 matched the operator's three regional maps on 2026-12-31.
    const jrEast = item.url.match(
      /^https:\/\/timetables\.jreast\.co\.jp\/timetable\/list(\d{4})\.html$/,
    )
    if (jrEast) {
      result.push({
        ...item,
        url: 'https://www.jreast.co.jp/estation/station/info.aspx?StationCd=' + Number(jrEast[1]),
        label: '駅情報・構内図',
      })
      item.label = '時刻表'
    } else if ([...direct.values()].some((x) => x !== item && x.operator === item.operator)) {
      item.label = item.lines.join('・') + 'の駅情報'
    } else item.label = '駅情報・時刻表'
    result.push(item)
  }
  for (const l of station.lines)
    if (l.guide && !found.has(l.operator) && !indexes.has(l.guide))
      indexes.set(l.guide, {
        operator: l.operatorName,
        label: l.name + 'の路線案内',
        url: l.guide,
        direct: false,
      })
  return [...result, ...indexes.values()]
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
