import { routes, norm } from './model.js'
import { guideDate } from './official.js'
import { eastServices } from './services-east.js'
import { westServices } from './services-west.js'
import { jrServices } from './services-jr.js'

export const patterns = [...jrServices, ...eastServices, ...westServices]

// Only on demand. Stop patterns are a view of the graph, never another set of ride keys.
export function resolveService(net, spec, index) {
  const lines = [], path = [], keys = new Set()
  const fail = (reason) => { throw new Error(spec.name + ' / ' + reason) }
  for (const [id, from, to] of spec.parts) {
    const line = net.lines.get(id)
    if (!line) fail('路線なし ' + id)
    const endpoint = (name) => {
      const ids = line.stations.filter((s) => net.stations.get(s).name === name)
      if (ids.length !== 1) fail(line.name + ' ' + name)
      return ids[0]
    }
    let at = endpoint(from)
    const end = endpoint(to)
    if (!path.length) path.push({ id: at, line })
    if (path.at(-1).id !== at) fail('接続駅の不一致 ' + from)
    const choices = routes(line, at, end, 2)
    if (!choices.length || (choices.length > 1 && choices[0].length === choices[1].length))
      fail('経路不明 ' + from + '〜' + to)
    if (!lines.includes(line)) lines.push(line)
    for (const key of choices[0]) {
      const e = net.edges.get(key)
      if (!e || keys.has(key)) fail('区間の重複・欠損 ' + key)
      keys.add(key)
      at = e.a === at ? e.b : e.a
      path.push({ id: at, line })
    }
  }
  const names = path.map(({ id }) => net.stations.get(id).name)
  const resolve = (value) => {
    const set = new Set()
    if (!value) return set
    for (const name of value.trim().split(/\s+/)) {
      const i = names.indexOf(name)
      if (i < 0 || names.lastIndexOf(name) !== i) fail('停車駅不明 ' + name)
      if (set.has(path[i].id)) fail('停車駅の重複 ' + name)
      set.add(path[i].id)
    }
    return set
  }
  // Some edges are split by a nearby station served only by a parallel
  // line (e.g. 今宮戎 on the approach to 難波). It isn't a stop even for locals.
  const platforms = new Set(path.filter(({ line, id }, i) =>
    line.stations.includes(id) || path[i + 1]?.line.stations.includes(id)).map((s) => s.id))
  const stops = spec.stops === '*' ? platforms : resolve(spec.stops)
  const some = resolve(spec.some)
  const boardOnly = resolve(spec.boardOnly), exitOnly = resolve(spec.exitOnly)
  for (const id of [...stops, ...some]) if (!platforms.has(id)) fail('停車位置なし')
  for (const id of [...boardOnly, ...exitOnly])
    if ((!stops.has(id) && !some.has(id)) || (boardOnly.has(id) && exitOnly.has(id))) fail('乗降条件の不一致')
  if (!stops.has(path[0].id) || !stops.has(path.at(-1).id)) fail('始終着駅の欠損')
  for (const id of some) if (stops.has(id)) fail('停車と一部停車が重複')
  return {
    ...spec, index, lines, path, boardOnly, exitOnly,
    section: names[0] + '〜' + names.at(-1),
    through: lines.length > 1,
    query: norm(spec.name),
    // Only this compact subset goes to the renderer.
    display: { index, keys, stops, some },
  }
}

export function serviceIndex(net, specs = patterns) {
  const all = new Map(), byLine = new Map()
  if (net.date === guideDate) {
    specs.forEach((spec, index) => {
      try {
        const item = resolveService(net, spec, index)
        all.set(index, item)
        for (const l of item.lines) {
          if (!byLine.has(l.id)) byLine.set(l.id, [])
          byLine.get(l.id).push(item)
        }
      } catch (error) {
        // Don't show partial or guessed routes if the source atlas changes.
        console.warn(error.message)
      }
    })
  }
  return { all, byLine }
}

// "From" and "to" are the only passenger actions. An intermediate operator
// boundary (possibly passed nonstop) must never create a boarding or a visit.
export function serviceRide(item, from, to) {
  const { path, display } = item
  const stopIndex = (id) => display.stops.has(id) || display.some.has(id)
    ? path.findIndex((s) => s.id === id) : -1
  const a = stopIndex(from), b = stopIndex(to)
  if (a < 0 || b < 0 || a === b || (item.oneWay && a > b)) return null
  if (item.boardOnly.has(to) || item.exitOnly.has(from)) return null
  const lo = Math.min(a, b), hi = Math.max(a, b)
  const keys = [...display.keys].slice(lo, hi)
  const lines = [...new Set(path.slice(lo + 1, hi + 1).map((s) => s.line))]
  if (b < a) {
    keys.reverse()
    lines.reverse()
  }
  const through = lines.map((l) => l.id)
  return {
    keys, from, to, through, line: through[0],
    name: item.name + '（' + [...new Set(lines.map((l) => l.name))].join('・') + '）',
  }
}
