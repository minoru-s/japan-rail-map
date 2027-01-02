import { addService } from './split.js'
import { joinPaths } from './corridors.js'

// JR East's two numbered services, including the split at Ayase and
// the common terminus at Toride. https://www.jreast.co.jp/press/2016/20160402.pdf
const source = 'l740678f5'
const rapid = 's3505 s3417 s3359 s3363 s3260 s3136 s2984 s2965 s2967 s2925'.split(' ')
const local = 's3214 s3199 s3191 s3136 s3089 s3064 s3045 s3032 s3012 s2984 s2959 s2965 s2967 s2925'.split(' ')
const edgeKey = (id, a, b) => id + ':' + [a, b].sort().join('/')

export function splitJoban(lines, edges, current) {
  const base = lines.get(source)
  const approach = lines.get('jr-jk') || lines.get('lfa0b4cb6')
  if (base?.name !== '常磐線' || !approach) return
  const corridor = [...rapid.slice(1, 5), ...local]
  const chain = (id, ids) => ids.slice(1).map((b, i) => edges.get(edgeKey(id, ids[i], b)))
  const track = chain(source, corridor)
  const ueno = chain(approach.id, ['s3505', 's3460', 's3417'])
  if ([...track, ...ueno].some((e) => !e)) return

  // Keep the old intervals available for saved journeys of unknown service.
  // In particular, 柏–我孫子 in a pre-split backup does not imply a JL ride.
  const legacy = new Map(track.map((e) => [e.key, e]))
  for (const key of legacy.keys()) edges.delete(key)
  const north = base.edges.filter((e) => !legacy.has(e.key) &&
    // Stationless second crossing of the Edo river, next to 金町–松戸.
    !(e.index === 85 && !e.key && Math.abs(e.path[0] - 139.8759) < 0.001))

  function install(id, name, code, color, stations, shapes) {
    const numbers = {}
    const links = current ? { ...base.links, s3505: approach.links.s3505 } : undefined
    for (const s of stations) {
      const number = s === 's3505' ? 'JJ01' :
        base.numbers?.[s]?.split('・').find((n) => n.startsWith(code))
      if (current && number) numbers[s] = number
    }
    const brand = {
      source: 'https://www.jreast.co.jp/map/pdf/map_tokyo.pdf',
      note: '東京近郊路線図の' + code + 'の案内色。',
      sections: [],
    }
    addService(lines, edges, base, {
      id, name, code, color, brand, stations, numbers, links,
      edges: shapes, formal: base.name, pivot: code === 'JJ' ? 's3417' : undefined,
    })
  }

  // Use the same centreline for the offset pair. Of the duplicate Toride
  // approaches only the second one joins the continuation towards Fujishiro.
  const last = track.at(-1)
  const intoToride = base.edges.find((e) => e.key === last.key && e.index === 19)
  if (intoToride) track[track.length - 1] = { ...last, index: intoToride.index, path: intoToride.path }
  // A saved, user-updated guide can still mark 日暮里–取手 green.
  // Copy the physical interval only. The new service owns its colour and code.
  const direct = (id, { a, b, path, index, km, kmProvisional }) => ({
    a, b, path, index, km, kmProvisional, key: edgeKey(id, a, b),
  })
  const jl = track.slice(4).map((e) => direct('jr-jl', e))
  // Retain the detail tile slot for 北千住–綾瀬. Only JJ passes through
  // this shape. The local connection here is the existing 千代田線 C18–C19.
  jl.push({ index: track[3].index, path: track[3].path, replaced: true })

  function express(a, b, parts, parent) {
    const paths = [], via = []
    let at = a
    for (const e of parts) {
      const reverse = e.b === at
      if (!reverse && e.a !== at) throw Error('Unconnected Joban approach')
      paths.push([e.path, reverse])
      via.push([parent, e.index, reverse])
      at = reverse ? e.a : e.b
    }
    if (at !== b) throw Error('Joban stop mismatch')
    const leg = { a, b, key: edgeKey('jr-jj', a, b), path: joinPaths(paths), via }
    if (parts.every((e) => e.km > 0)) {
      leg.km = parts.reduce((sum, e) => sum + Math.round(e.km * 10), 0) / 10
      if (parts.some((e) => e.kmProvisional)) leg.kmProvisional = true
    }
    return leg
  }
  const jj = [express(rapid[0], rapid[1], ueno, approach.id)]
  for (let i = 2; i < rapid.length; i++) {
    const a = rapid[i - 1], b = rapid[i]
    const parts = track.slice(corridor.indexOf(a), corridor.indexOf(b))
    jj.push(i <= 4 ? direct('jr-jj', parts[0]) : express(a, b, parts, source))
  }
  addService(lines, edges, base, {
    id: source, edges: north, numbers: {},
    brand: base.brand && { ...base.brand, sections: [] },
    stations: base.stations.filter((s) => s === 's2925' || !corridor.includes(s)),
  })
  install('jr-jj', '常磐線快速', 'JJ', '#00c18a', rapid, jj)
  install('jr-jl', '常磐線各駅停車', 'JL', '#a8a49e', local, jl)
  return legacy
}

// Only map a complete old journey when exactly one service fits both endpoints.
// Leave multi-service and ambiguous records intact, including the original date.
export function resolveJobanRide(ride, net) {
  if (ride.line !== source || !ride.keys.every((k) => net.legacyEdges.has(k))) return ride
  const ends = new Set()
  for (const k of ride.keys) {
    const { a, b } = net.legacyEdges.get(k)
    for (const id of [a, b]) if (!ends.delete(id)) ends.add(id)
  }
  if (ends.size !== 2) return ride
  const [a, b] = ends
  const fits = ['jr-jj', 'jr-jl'].map((id) => net.lines.get(id))
    .filter((l) => l.adj.has(a) && l.adj.has(b))
  if (fits.length !== 1) return ride
  const line = fits[0]
  const [start, end] = [line.stations.indexOf(a), line.stations.indexOf(b)].sort((x, y) => x - y)
  return { ...ride, line: line.id, name: line.name, keys: line.keys.slice(start, end) }
}
