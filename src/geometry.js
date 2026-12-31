import { extraTracks, sharedEnds, branchEnds } from './track-limits.js'

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

const route = (operator, name) => operator + '/' + name.replace(/^\d+号線/, '')
// The overview stores coordinates to 4 decimal places. Keep the check just
// as strict on both ends and only apply it to shapes without a ride key.
const point = (x, y) => x.toFixed(4) + ',' + y.toFixed(4)
const signature = (p) => [point(p[0], p[1]), point(p.at(-2), p.at(-1))].sort().join('/')
const omitted = new Set(
  extraTracks.flatMap(([op, line, , ...paths]) =>
    paths.map((p) => route(op, line) + '/' + signature(p)),
  ),
)
const turns = new Map(sharedEnds.map(([op, line, ...names]) => [route(op, line), new Set(names)]))
const branches = new Set(
  branchEnds.map(([op, line, a, b, x, y]) => [route(op, line), a, b, point(x, y)].join('/')),
)

export function setTrackLimits(line, stations) {
  const key = route(line.operator, line.atlasName || line.name)
  function terminal(id, other, x, y) {
    const s = stations.get(id)
    if (!Number.isFinite(s.lon) || !Number.isFinite(s.lat)) return
    // Align the old terminus and the added approach without marking a terminus.
    if (line.pivot === id) return [s.lon, s.lat]
    if (
      line.adj.get(id)?.length !== 1 &&
      !turns.get(key)?.has(s.name) &&
      !branches.has([key, s.name, stations.get(other).name, point(x, y)].join('/'))
    )
      return
    s.terminal = true
    return [s.lon, s.lat]
  }
  for (const e of line.edges) {
    const p = e.path
    if (!p?.length) continue
    if (!e.key) {
      e.omit = !!e.replaced || omitted.has(key + '/' + signature(p))
      continue
    }
    e.startStop = terminal(e.a, e.b, p[0], p[1])
    e.endStop = terminal(e.b, e.a, p.at(-2), p.at(-1))
  }
}

// Walk inward only as far as the terminal area. A later loop may come back
// near the same station. Project onto segments, not just vertices, so that
// even a multi-vertex siding disappears without doubling back at the stop.
function trim(path, [lon, lat], fromEnd) {
  const step = fromEnd ? -2 : 2
  const first = fromEnd ? path.length - 2 : 0
  const last = fromEnd ? 0 : path.length - 2
  const sx = 111320 * Math.cos((lat * Math.PI) / 180),
    sy = 111320
  let best = Math.hypot((path[first] - lon) * sx, (path[first + 1] - lat) * sy)
  if (!best) return
  let cut = first,
    dx = lon - path[first],
    dy = lat - path[first + 1],
    distance = 0
  const limit = best * 1.75 + 10
  for (let i = first; i !== last && distance < limit; i += step) {
    const j = i + step
    const ux = (path[j] - path[i]) * sx,
      uy = (path[j + 1] - path[i + 1]) * sy
    const len = Math.hypot(ux, uy)
    if (!len) continue
    const x = (lon - path[i]) * sx,
      y = (lat - path[i + 1]) * sy
    const t = Math.max(0, Math.min(1, (x * ux + y * uy) / (len * len)))
    const d = Math.hypot(x - t * ux, y - t * uy)
    if (d <= best && distance + t * len <= limit) {
      best = d
      dx = (x - t * ux) / sx
      dy = (y - t * uy) / sy
      cut = i
    }
    distance += len
  }
  // Blend the lateral displacement of a shared station marker into the
  // approach. Preserve the far endpoint even on very short station pairs.
  let along = 0,
    px = lon - dx,
    py = lat - dy
  for (let i = cut + step; i !== last; i += step) {
    along += Math.hypot((path[i] - px) * sx, (path[i + 1] - py) * sy)
    px = path[i]
    py = path[i + 1]
    if (along < 1) {
      cut = i
      continue
    }
    if (along >= 2 * best) break
    path[i] += dx * (1 - along / (2 * best))
    path[i + 1] += dy * (1 - along / (2 * best))
  }
  if (fromEnd) path.splice(cut, path.length - cut, lon, lat)
  else path.splice(0, cut + 2, lon, lat)
}

// Two approaches in N02 double back across the station area. Select the
// inbound segment by a surveyed vertex, in either direction. The simplified
// overview has no such bend. Never shorten an unrelated switchback or loop.
const approaches = new Map([
  ['s3743/s3700', [139.70243, 35.68387]], // 代々木 → 新宿
  ['s3526/s3524', [139.81378, 35.71096]], // 押上 → とうきょうスカイツリー
])
function trimApproach(path, stop, fromEnd, id, other) {
  const anchor = approaches.get(id + '/' + other)
  if (anchor) {
    for (let i = 2; i < path.length - 2; i += 2) {
      if (path[i] !== anchor[0] || path[i + 1] !== anchor[1]) continue
      if (fromEnd) path.splice(i + 2, path.length - i - 2, ...stop)
      else path.splice(0, i, ...stop)
      return
    }
  }
  trim(path, stop, fromEnd)
}

// Computed only when loading the network or tile, never on pan/zoom.
// Leave the source shape and edge indices untouched for storage and picking.
export function displayPath(edge, raw = edge.path) {
  if (!edge.startStop && !edge.endStop) return raw
  const path = raw.slice()
  if (edge.startStop) trimApproach(path, edge.startStop, false, edge.a, edge.b)
  if (edge.endStop) trimApproach(path, edge.endStop, true, edge.b, edge.a)
  return path
}
