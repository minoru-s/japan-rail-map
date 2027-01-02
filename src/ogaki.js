import { addService } from './split.js'
import { joinPaths } from './corridors.js'

const source = 'laf753565'
const branch = 'jr-mino-akasaka'
const ogaki = 's4923', arao = 's4907', mino = 's4873'
const key = (a, b) => source + ':' + [a, b].sort().join('/')
const onward = ['s4914', 's4934'] // 垂井 and the separate westbound bypass to 関ヶ原
const replacement = new Map(onward.map((id) => [key(arao, id), key(ogaki, id)]))

// Only 美濃赤坂線 serves 荒尾. JR Central's own timetable for this branch:
// https://railway.jr-central.co.jp/time-schedule/srch/_pdf/data/202503/tokaido_Mino-akasaka_B_wh_u.pdf
// The other two approaches both start at 大垣. Retain the 新垂井 route for
// westbound limited expresses: https://travel.watch.impress.co.jp/docs/series/inoue/1524011.html
export function splitOgaki(lines, stations, edges) {
  const base = lines.get(source)
  if (!base || lines.has(branch) || stations.get(arao)?.name !== '荒尾') return
  const first = edges.get(key(ogaki, arao)), last = edges.get(key(arao, mino))
  const via = onward.map((to) => edges.get(key(arao, to)))
  if (
    first?.a !== ogaki || last?.a !== arao ||
    !via.every((e) => e?.a === arao && !edges.has(replacement.get(e.key)))
  ) return

  // Only the two original branch sections have provisional mileage in
  // this pack. The derived intervals have no length until independently
  // verified. Use the original tile slots to reconstruct detailed geometry.
  const direct = new Map()
  for (const e of via) {
    const next = {
      a: ogaki, b: e.b, key: replacement.get(e.key),
      path: joinPaths([[first.path, false], [e.path, false]]),
      via: [[source, first.index, false], [source, e.index, false]],
    }
    if (e.b === onward[1]) next.oneWay = true
    direct.set(e, next)
    edges.delete(e.key)
  }
  const shapes = []
  for (const e of base.edges) {
    if (e === first || e === last) continue
    if (direct.has(e)) {
      shapes.push({ index: e.index, path: e.path, replaced: true }, direct.get(e))
    } else shapes.push(e)
  }
  addService(lines, edges, base, {
    id: source, edges: shapes, stations: base.stations.filter((s) => s !== arao && s !== mino),
  })
  addService(lines, edges, base, {
    id: branch, name: '美濃赤坂線', formal: '東海道本線', code: undefined,
    stations: [ogaki, arao, mino], edges: [first, last], numbers: {},
  })
}

// Old journeys through 大垣 counted the approach to 荒尾. Keep that
// section only on branch journeys and historic whole-line registrations.
export function resolveOgakiRide(ride, net) {
  const local = net.lines.get(branch)
  if (!local || ride.line !== source || !ride.keys.length) return ride
  const [first, last] = local.keys
  if (ride.keys.every((k) => local.keys.includes(k)))
    return { ...ride, line: branch, name: local.name }
  if (!ride.keys.some((k) => replacement.has(k))) return ride
  const keys = ride.keys.map((k) => replacement.get(k) || k)
  if (keys.includes(first) && !keys.includes(last))
    return { ...ride, keys: keys.filter((k) => k !== first) }
  if (!keys.includes(first) && (keys.includes(last) || ride.from === arao || ride.to === arao)) {
    if (keys.includes(last)) keys.splice(keys.indexOf(last) === 0 ? 1 : keys.length - 1, 0, first)
    else if (ride.from === arao) keys.unshift(first)
    else keys.push(first)
  }
  return { ...ride, keys }
}
