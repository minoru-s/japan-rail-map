import { joinPaths } from './corridors.js'
import { displayPath, clamp } from './geometry.js'
import { unpackUrl } from './assets.js'
const R = Math.PI / 180
export const my = (lat) => -Math.asinh(Math.tan(lat * R)) / R
export const latitude = (y) => Math.atan(Math.sinh(-y * R)) / R
const font = 'system-ui,"Hiragino Sans","Noto Sans CJK JP",sans-serif'
const palette = [
  {
    land: '#f9faf7',
    water: '#bfe3ef',
    ink: '#192942',
    halo: '#ffffff',
    muted: '#c0c8d0',
    river: '#b7deeb',
    sea: '#5597b6',
    old: '#825c56',
  },
  {
    land: '#162334',
    water: '#0a1522',
    ink: '#edf4fc',
    halo: '#162334',
    muted: '#414e5e',
    river: '#0b1826',
    sea: '#7394ac',
    old: '#ffbb80',
  },
]
const waterNames = [
  ['東京湾', 139.852, 35.576],
  ['伊勢湾', 136.751, 34.745],
  ['大阪湾', 135.22, 34.534],
  ['琵琶湖', 136.112, 35.265],
  ['瀬戸内海', 133.66, 34.28],
  ['日本海', 134.15, 38.2],
  ['太平洋', 143, 33.5],
]
const blockSize = 128 // 64 longitude/latitude pairs
export function prep(arr, chunk = false) {
  const xy = new Float64Array(arr.length)
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let i = 0; i < arr.length; i += 2) {
    const x = (xy[i] = arr[i]),
      y = (xy[i + 1] = my(arr[i + 1]))
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  // Long coastlines can cross the viewport while almost all vertices are
  // hundreds of kilometres away. Adjacent blocks share their end vertex.
  const blocks = chunk && xy.length > 4 * blockSize ? [] : null
  if (blocks) {
    for (let i = 0; i < xy.length - 2; i += blockSize) {
      const end = Math.min(i + blockSize, xy.length - 2)
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity
      for (let j = i; j <= end; j += 2) {
        x0 = Math.min(x0, xy[j])
        y0 = Math.min(y0, xy[j + 1])
        x1 = Math.max(x1, xy[j])
        y1 = Math.max(y1, xy[j + 1])
      }
      blocks.push({ x0, y0, x1, y1, end })
    }
  }
  return { xy, x0, y0, x1, y1, blocks }
}

// Only paint data crosses the worker boundary. Do not clone the cyclic
// routing graph, user history or search index on each view change.
export function paintData(net) {
  return {
    walks: net.walks,
    lines: [...net.lines.values()].map(
      ({
        id,
        name,
        code,
        color,
        kind,
        operatorName,
        stations,
        edges,
        solidBadge,
        continuation,
        continuations,
        splitFrom,
      }) => ({
        id,
        name,
        code,
        color,
        kind,
        operatorName,
        stations,
        solidBadge,
        continuation,
        continuations,
        splitFrom,
        edges: edges.map(
          ({
            path,
            a,
            b,
            key,
            color,
            code,
            offset,
            startStop,
            endStop,
            omit,
            via,
            prefix,
            taper,
            index,
          }) => ({
            via,
            prefix,
            slot: splitFrom && !via ? index : undefined,
            taper,
            startStop,
            endStop,
            omit,
            path,
            a,
            b,
            key,
            color,
            code,
            offset,
          }),
        ),
      }),
    ),
    ranked: net.ranked.map(({ lon, lat, name, en, weight, id, terminal }) => ({
      lon,
      lat,
      name,
      en,
      weight,
      id,
      terminal,
    })),
  }
}

// Regional centers that would otherwise be treated like one-line local stops.
// This affects map placement only, not search order, stop counts or ride data.
const regionalCenters = new Set(
  '小樽 稚内 北見 帯広 倶知安 東室蘭 酒田 鶴岡 成田 茂原 土浦 つくば 佐原 茅野 高山 下呂 中津川 尾張一宮 豊田市 東岡崎 半田 出雲市 尾道 坂出 宇和島 今治 新居浜 延岡 佐伯'.split(
    ' ',
  ),
)

// [minimum rank, zoom for a marker, zoom for a name even in dense areas].
// Actual text must still fit the collision grid at every zoom.
const levels = [
  [14, 3.5, 3.5],
  [12, 5.5, 6.1],
  [5, 7.6, 8.6],
  [4, 8, 8.95],
  [3, 9.55, 9.7],
  [2, 9.8, 10.55],
  [1, 10.9, 11.4],
]
// [zoom, minimum rank, desired spacing in CSS pixels].
// Each pass fills gaps without displacing any of the previous choices.
const fillLevels = [
  [4.25, 12, 14],
  [5.5, 5, 58],
  [6.5, 3, 56],
  [7.25, 2, 60],
  [8, 2, 54],
  [8.5, 1.25, 54],
  [8.75, 3, 23],
  [9, 1.25, 49],
  [9.5, 1, 61],
  [9.95, 1, 46],
  [10.35, 1, 42],
  [10.8, 1, 36],
  [11.1, 1, 28],
]

// Work in projected world coordinates once per network, independent of the
// viewport, rotation, device density and detail tile availability.
function stationLevels(stations) {
  for (const s of stations) {
    const airport = s.terminal && (/空港$/.test(s.name) || s.name.startsWith('羽田空港'))
    s.rank = Math.max(
      s.weight + (s.terminal ? 0.25 : 0),
      airport ? 3.5 : regionalCenters.has(s.name) ? 2.5 : 1,
    )
    const [, marker, label] = levels.find(([min]) => s.rank >= min)
    s.labelZoom = label
    s.markerZoom = marker
  }
  const ranked = stations.sort((a, b) => b.rank - a.rank)
  for (const [z, minRank, gap] of fillLevels) {
    const unit = (2 ** z * 256) / (360 * gap)
    const cells = new Map()
    const key = (u, v) => u * 65536 + v
    const add = (s) => {
      const k = key(Math.floor(s.lon * unit), Math.floor(s.y * unit))
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(s)
    }
    for (const s of ranked) {
      if (s.rank < minRank) break
      if (s.labelZoom <= z) add(s)
    }
    station: for (const s of ranked) {
      if (s.rank < minRank) break
      if (s.labelZoom <= z) continue
      const x = Math.floor(s.lon * unit),
        y = Math.floor(s.y * unit)
      for (let u = x - 1; u <= x + 1; u++)
        for (let v = y - 1; v <= y + 1; v++) {
          const neighbors = cells.get(key(u, v))
          if (!neighbors) continue
          for (const p of neighbors) {
            const dx = (s.lon - p.lon) * unit,
              dy = (s.y - p.y) * unit
            if (dx * dx + dy * dy < 1) continue station
          }
        }
      s.labelZoom = z
      s.markerZoom = Math.min(s.markerZoom, z)
      add(s)
    }
  }
  return ranked
}

// Sparse overview paths can have just two vertices. Give a parallel
// section room to separate even when both ends converge at a station.
const taperFraction = 0.14
function trackGeometry(e, path) {
  let p = displayPath(e, path)
  if (e.taper && p.length <= 8) {
    const pts = p.slice(0, 2)
    for (let i = 2; i < p.length; i += 2) {
      for (const f of [taperFraction, 1 - taperFraction]) {
        if (f < 0.5 ? i !== 2 || !(e.taper & 1) : i !== p.length - 2 || !(e.taper & 2)) continue
        pts.push(p[i - 2] + (p[i] - p[i - 2]) * f, p[i - 1] + (p[i + 1] - p[i - 1]) * f)
      }
      pts.push(p[i], p[i + 1])
    }
    p = pts
  }
  const geo = prep(p)
  if (e.offset && (e.taper || e.startStop || e.endStop)) {
    // Cache the projected length once per shape, including detail tile replacements.
    const { xy } = geo
    geo.taperLength = taperFraction * Math.hypot(xy.at(-2) - xy[0], xy.at(-1) - xy[1])
  }
  return geo
}

function prepare({ lines, ranked, walks = [] }) {
  const stations = new Map(ranked.map((s) => [s.id, { ...s, y: my(s.lat), lines: [] }]))
  const geoms = [],
    tileEdges = new Map()
  let seq = 0
  for (const l of lines) {
    if (l.splitFrom) {
      const slots = tileEdges.get(l.splitFrom) || []
      for (const e of l.edges) if (e.slot !== undefined) slots[e.slot] = e
      tileEdges.set(l.splitFrom, slots)
    } else tileEdges.set(l.id, l.edges)
    if (l.continuation) tileEdges.set(l.continuation.id, l.edges.slice(l.continuation.offset))
    for (const part of l.continuations || []) tileEdges.set(part.id, l.edges.slice(part.offset))
    for (const id of l.stations) stations.get(id).lines.push(l)
    for (const e of l.edges) {
      // seq indexes the original model, including hidden shapes.
      e.seq = seq++
      if (e.omit) continue
      e.line = l
      e.geo = trackGeometry(e, e.path)
      geoms.push(e)
      if (e.key)
        for (const id of [e.a, e.b]) {
          const s = stations.get(id)
          if (!s.lines.includes(l)) continue
          ;(s.approaches ??= []).push(e)
          if (e.offset) s.hasOffset = true
          const i = e.a === id ? 0 : e.geo.xy.length - 2
          // Cull by all stop positions, even when the representative station
          // coordinate is entirely outside the canvas at high zoom.
          s.reach = Math.max(
            s.reach || 0,
            Math.abs(e.geo.xy[i] - s.lon),
            Math.abs(e.geo.xy[i + 1] - s.y),
          )
        }
    }
  }
  // Detail tiles keep the original line/index keys. Rebuild derived services
  // when any constituent section arrives, even across a tile boundary.
  for (const e of geoms)
    if (e.via) {
      e.parts = e.via.map(([id, i, reverse]) => {
        const part = tileEdges.get(id)[i]
        ;(part.dependents ??= []).push(e)
        return [part, reverse]
      })
    }
  for (const [a, b] of walks) {
    const s = stations.get(a),
      d = stations.get(b)
    ;(s.peers ??= []).push(d)
    ;(d.peers ??= []).push(s)
  }
  return {
    walks,
    lines: new Map(lines.map((l) => [l.id, l])),
    ranked: stationLevels([...stations.values()]),
    stations,
    geoms,
    tileEdges,
  }
}

// Join nearby stops into a single band. Longer links keep a distinct circle
// on each track. A minimum spanning tree avoids a web of lines at large hubs.
function stationLinks(points) {
  const links = []
  const reached = [points[0]],
    remaining = points.slice(1)
  while (remaining.length) {
    let from,
      next,
      distance = Infinity
    for (const p of reached)
      for (const [i, q] of remaining.entries()) {
        const d = Math.hypot(p[0] - q[0], p[1] - q[1])
        if (d < distance) {
          from = p
          next = i
          distance = d
        }
      }
    const [to] = remaining.splice(next, 1)
    reached.push(to)
    links.push([from, to, distance])
  }
  return links
}

// Dense hubs can block all eight standard positions with their own platforms.
// Slide the name along each side of the local platform cluster. Keep it close
// to the anchor, even when another platform is a whole screen away.
function hubOffsets(points, x, y, tw, th, gap) {
  let left = 0, right = 0, top = 0, bottom = 0
  for (const [u, v] of points) {
    if (Math.abs(u - x) > 24 || Math.abs(v - y) > 24) continue
    left = Math.min(left, u - x)
    right = Math.max(right, u - x)
    top = Math.min(top, v - y)
    bottom = Math.max(bottom, v - y)
  }
  const offsets = []
  for (const d of [gap, gap + 6, gap + 12]) {
    for (const shift of [0, -0.25, 0.25, -0.5, 0.5]) {
      const u = tw * (shift - 0.5), v = th * (shift - 0.5)
      offsets.push([right + d, v], [left - d - tw, v], [u, top - d - th], [u, bottom + d])
    }
  }
  return offsets
}

function drawStops(c, points, radius, outline, fill, stroke, mark) {
  if (mark) {
    c.fillStyle = '#3478ff35'
    c.beginPath()
    for (const [x, y] of points) {
      c.moveTo(x + 18, y)
      c.arc(x, y, 18, 0, Math.PI * 2)
    }
    c.fill()
  }
  if (points.length === 1) {
    const [[x, y]] = points
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.lineWidth = stroke
    c.fillStyle = fill
    c.strokeStyle = outline
    c.fill()
    c.stroke()
    return
  }
  const links = stationLinks(points)
  for (const outer of [true, false]) {
    c.strokeStyle = c.fillStyle = outer ? outline : fill
    for (const [[x, y], [u, v], length] of links) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(u, v)
      c.lineWidth = (length <= 24 ? 2 * radius : 2) + (outer ? 2 : 0)
      c.stroke()
    }
    c.beginPath()
    const r = radius + (outer ? 1 : 0)
    for (const [x, y] of points) {
      c.moveTo(x + r, y)
      c.arc(x, y, r, 0, Math.PI * 2)
    }
    c.fill()
  }
}

export class MapPainter {
  constructor(base, urls, notify) {
    this.base = { ...base }
    for (const k of ['land', 'water', 'rivers']) this.base[k] = base[k].map((p) => prep(p, true))
    this.urls = urls
    this.notify = notify
    this.tileStatus = new Set()
  }
  setData(data, live) {
    if (live && data) this.current = prepare(data)
    this.net = live ? this.current : prepare(data)
    this.stationLayout = null
  }
  async loadTile(key) {
    if (!this.urls[key] || this.tileStatus.has(key)) return
    this.tileStatus.add(key)
    try {
      const tile = await unpackUrl(this.urls[key])
      const changed = new Set()
      for (const [id, i, p] of tile) {
        const e = this.current.tileEdges.get(id)?.[i]
        if (e && (!e.omit || e.dependents)) {
          if (!e.omit) {
            e.overview ??= e.geo
            e.geo = trackGeometry(e, p)
          }
          if (e.dependents) {
            e.detail = p
            for (const target of e.dependents) changed.add(target)
          }
        }
      }
      for (const e of changed) {
        e.overview ??= e.geo
        e.geo = trackGeometry(e, [
          ...(e.prefix || []),
          ...joinPaths(e.parts.map(([part, rev]) => [part.detail || part.path, rev])),
        ])
      }
      if (this.net === this.current) this.notify('dirty')
    } catch {
      this.notify('missing')
      setTimeout(() => this.tileStatus.delete(key), 15000)
    }
  }
  paint(c, request) {
    const { base, net } = this
    const { w, h, pad, origin, state, coarse, tracking } = request
    const { lon, cy, a, z, co, si } = origin
    const k = (2 ** z * 256) / 360
    const t = {
      ...state,
      selected: net.lines.get(state.selected),
      focus: net.stations.get(state.focus),
      diff: this.diff,
    }
    const P = (x, y) => [
      w / 2 + (x - lon) * co - (y - cy) * si,
      h / 2 + (x - lon) * si + (y - cy) * co,
    ]
    const W = w + 2 * pad,
      H = h + 2 * pad
    const rx = (Math.abs(co) * W + Math.abs(si) * H) / 2 / k / k + 35 / k,
      ry = (Math.abs(si) * W + Math.abs(co) * H) / 2 / k / k + 35 / k
    const inside = (g) => g.x1 >= lon - rx && g.x0 <= lon + rx && g.y1 >= cy - ry && g.y0 <= cy + ry
    if (!coarse && !tracking && z > 8.2 && net === this.current) {
      for (let x = Math.floor((lon - rx) / 2); x <= Math.floor((lon + rx) / 2); x++)
        for (let y = Math.floor(latitude(cy + ry) / 2); y <= Math.floor(latitude(cy - ry) / 2); y++)
          this.loadTile('tile' + x + '_' + y)
    }
    const color = palette[+t.dark]
    const sx = c.canvas.width / W,
      sy = c.canvas.height / H
    c.setTransform(sx, 0, 0, sy, pad * sx, pad * sy)
    c.fillStyle = color.water
    c.fillRect(-pad, -pad, W, H)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    const polygon = (items, fill, stroke) => {
      c.fillStyle = fill
      c.strokeStyle = fill
      c.lineWidth = clamp(z - 10, 0.7, 4)
      for (const g of items) {
        if (!inside(g) || Math.max(g.x1 - g.x0, g.y1 - g.y0) * k < 0.7) continue
        c.beginPath()
        const xy = g.xy
        let x = 0,
          y = 0
        for (let i = 0; i < xy.length; i += 2) {
          // A block entirely outside one edge can be replaced by its chord:
          // both endpoints are on that side, so the visible fill is unchanged.
          if (g.blocks && i && (i - 2) % blockSize === 0) {
            const block = g.blocks[(i - 2) / blockSize]
            if (!inside(block)) i = block.end
          }
          if (
            i % blockSize &&
            i < xy.length - 2 &&
            (Math.abs(xy[i] - x) + Math.abs(xy[i + 1] - y)) * k < 1.3
          )
            continue
          x = xy[i]
          y = xy[i + 1]
          const px = w / 2 + (x - lon) * co - (y - cy) * si,
            py = h / 2 + (x - lon) * si + (y - cy) * co
          if (!i) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        if (stroke) c.stroke()
        else c.fill('evenodd')
      }
    }
    polygon(base.land, color.land)
    polygon(base.water, color.water)
    if (!coarse && z > 8) polygon(base.rivers, color.river, true)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color.sea
    for (const [name, x, y] of waterNames)
      if (!coarse && z > 7) {
        c.font = '600 16px ' + font
        c.fillText(name, ...P(x, my(y)))
      }
    if (!coarse && t.diff) {
      for (const s of t.diff) s.geo ??= prep(s.path)
      c.setLineDash([4, 5])
      polygon(
        t.diff.map((d) => d.geo),
        color.old,
        true,
      )
      c.setLineDash([])
    }
    const width = clamp((z - 7.1) * 0.68, coarse ? 3 : 1.15, 6.8),
      stops = [],
      labels = [],
      traces = [],
      tags = []
    const groups = new Map()
    const offsetScale = width * clamp((z - 7.5) / 2, 0, 1)
    // A fixed 24px ramp at each end would collapse short parallel sections.
    const rampFor = (geo) => geo.taperLength ? clamp(geo.taperLength * k, 3, 24) : 24
    // Project stops with the same rotation, service offsets and terminal
    // taper as the rendered polyline, including approaches beyond the frame.
    const vertex = (e, xy, i, offset, ramp) => {
      let [x, y] = P(xy[i], xy[i + 1])
      if (offset) {
        const i0 = Math.max(0, i - 2),
          i1 = Math.min(xy.length - 2, i + 2)
        const ux = xy[i1] - xy[i0],
          uy = xy[i1 + 1] - xy[i0 + 1],
          d = Math.hypot(ux, uy) * k || 1
        // Parallel services meet at the terminal marker.
        let shift = offset
        if (e.startStop || e.taper & 1)
          shift *= Math.min(1, (Math.hypot(xy[i] - xy[0], xy[i + 1] - xy[1]) * k) / ramp)
        if (e.endStop || e.taper & 2)
          shift *= Math.min(1, (Math.hypot(xy[i] - xy.at(-2), xy[i + 1] - xy.at(-1)) * k) / ramp)
        x -= (shift * (ux * si + uy * co)) / d
        y += (shift * (ux * co - uy * si)) / d
      }
      return [x, y]
    }
    // Use identical geometry for station dots and lines during gestures.
    const geometry = (e) => (z <= 7 || coarse) && e.overview ? e.overview : e.geo
    for (const e of net.geoms) {
      const geo = geometry(e)
      if (!inside(geo) || !t.kinds.includes(e.line.kind)) continue
      const l = e.line,
        selected = t.service ? t.service.keys.has(e.key) : l === t.selected,
        done = t.done.has(e.key),
        editing = selected && t.edit
      const highlight = editing ? t.mark.has(e.key) : selected
      const faded = t.selected ? !selected || (editing && !highlight) : t.riding && !done
      const ink = faded ? color.muted : highlight && editing ? '#1556ef' : e.color || l.color
      const thick =
        width *
        (highlight
          ? 1.38
          : t.major && z < 10
            ? l.name.includes('新幹線')
              ? 1.8
              : l.kind === 'JR'
                ? 1.2
                : 0.7
            : 1)
      const order = faded
        ? 0
        : highlight
          ? 4
          : l.code === 'HS'
            ? 3
            : l.code || l.name === 'ゆとりーとライン'
              ? 2
              : 1
      const key = ink + thick + ':' + order
      if (!groups.has(key)) groups.set(key, { ink, thick, order, path: new Path2D() })
      const group = groups.get(key),
        xy = geo.xy,
        offset = (e.offset || 0) * offsetScale,
        ramp = rampFor(geo)
      const pts = []
      for (let i = 0; i < xy.length; i += 2) {
        if (
          i > 0 &&
          i < xy.length - 2 &&
          Math.abs(xy[i] - xy[i - 2]) + Math.abs(xy[i + 1] - xy[i - 1]) < 0.1 / k &&
          !offset
        )
          continue
        const [x, y] = vertex(e, xy, i, offset, ramp)
        if (i === 0) group.path.moveTo(x, y)
        else group.path.lineTo(x, y)
        if (!coarse) pts.push(x, y)
      }
      if (coarse) continue
      traces.push([e, pts])
      if (!faded && (l.code || l.name === 'ゆとりーとライン') && z >= 10.9 && pts.length >= 4) {
        const j = Math.floor(pts.length / 4) * 2
        tags.push([l, pts[j], pts[j + 1], e.color || l.color, e.code || l.code])
      }
    }
    const layers = [...groups.values()].sort((a, b) => a.order - b.order)
    for (const g of layers) {
      if (coarse || !g.order) continue
      c.strokeStyle = color.halo
      c.lineWidth = g.thick + clamp((z - 7) * 0.35, 0, 2)
      c.stroke(g.path)
    }
    for (const g of layers) {
      c.strokeStyle = g.ink
      c.lineWidth = g.thick
      c.stroke(g.path)
    }
    if (coarse) return {}
    // Station labels are anchored to the map, independent of viewport edges,
    // floating controls, tile resolution, and the distance travelled during a pan.
    const layoutKey = [z, a, t.english, t.selected?.id, t.service?.index, t.focus?.id, ...t.kinds].join('|')
    if (this.stationLayout?.key !== layoutKey) {
      this.stationLayout = {
        key: layoutKey,
        centers: new Map(),
        occupied: new Set(),
        entries: new Map(),
      }
    }
    const { centers, occupied, entries } = this.stationLayout
    const x0 = w / 2 - lon * co + cy * si
    const y0 = h / 2 - lon * si - cy * co
    // A whole-Japan, rotated Mercator grid fits in two signed 26-bit cell indices.
    const cell = (u, v) => u * 67108864 + v
    const cellAt = (x, y) => cell(Math.floor((x - x0) / 6), Math.floor((y - y0) / 6))
    const transient = new Set()
    const reserve = (x, y, X, Y, station = false, minRank = 0) => {
      const keys = []
      for (let u = Math.floor((x - x0) / 6); u <= Math.floor((X - x0) / 6); u++)
        for (let v = Math.floor((y - y0) / 6); v <= Math.floor((Y - y0) / 6); v++) {
          const f = cell(u, v)
          if (occupied.has(f) || (!station && transient.has(f)) || centers.get(f) >= minRank)
            return false
          keys.push(f)
        }
      const target = station ? occupied : transient
      for (const f of keys) target.add(f)
      return true
    }
    const lead = t.selected, service = t.service
    const serves = (s) => service
      ? service.stops.has(s.id) || service.some.has(s.id)
      : s.lines.includes(lead)
    const list = service
      ? [
          ...[...service.stops, ...service.some].map((id) => net.stations.get(id))
            .sort((a, b) => b.weight - a.weight),
          ...net.ranked.filter((s) => !serves(s)),
        ]
      : lead
      ? [
          ...lead.stations.map((id) => net.stations.get(id)).sort((a, b) => b.weight - a.weight),
          ...net.ranked.filter((s) => !s.lines.includes(lead)),
        ]
      : net.ranked
    const positions = new Map()
    const stopPositions = (s) => {
      if (positions.has(s)) return positions.get(s)
      const [x, y] = P(s.lon, s.y)
      const points = []
      if (s.approaches && (z > 10.9 || (offsetScale && s.hasOffset))) {
        for (const e of s.approaches) {
          if (!t.kinds.includes(e.line.kind)) continue
          if (service && serves(s) && !service.keys.has(e.key)) continue
          const geo = geometry(e)
          const xy = geo.xy
          const [u, v] = vertex(
            e,
            xy,
            e.a === s.id ? 0 : xy.length - 2,
            (e.offset || 0) * offsetScale,
            rampFor(geo),
          )
          if (!points.some(([a, b]) => (a - u) ** 2 + (b - v) ** 2 <= 4)) points.push([u, v])
        }
        // Opposite service offsets can be equidistant (e.g. 四ツ谷).
        // Break subpixel ties by source order to prevent flipping on pan.
        const distance = ([u, v]) => Math.round(100 * ((x - u) ** 2 + (y - v) ** 2))
        if (points.length > 1) points.sort((a, b) => distance(a) - distance(b))
      }
      if (!points.length) points.push([x, y])
      positions.set(s, points)
      return points
    }
    const visible = (s) =>
      s &&
      Math.abs(s.lon - lon) < rx + 320 / k + (s.reach || 0) &&
      Math.abs(s.y - cy) < ry + 320 / k + (s.reach || 0) &&
      s.lines.some((l) => t.kinds.includes(l.kind))
    if (z > 11) {
      // At large hubs draw the shortest connecting set, plus the focused
      // station's direct links. Keep every pair in the station sheet.
      const links = []
      for (const [a, b] of net.walks) {
        const s = net.stations.get(a),
          d = net.stations.get(b)
        if (!visible(s) || !visible(d)) continue
        const [x, y] = stopPositions(s)[0],
          [u, v] = stopPositions(d)[0]
        links.push({ s, d, x, y, u, v, length: Math.hypot(x - u, y - v) })
      }
      const parents = new Map()
      const root = (s) => (parents.has(s) ? root(parents.get(s)) : s)
      const dotted = new Path2D()
      for (const { s, d, x, y, u, v, length } of links.sort((a, b) => a.length - b.length)) {
        const from = root(s),
          to = root(d)
        if (from === to && t.focus !== s && t.focus !== d) continue
        if (from !== to) parents.set(from, to)
        if (length < 8) continue
        dotted.moveTo(x, y)
        dotted.lineTo(u, v)
      }
      c.strokeStyle = color.halo
      c.lineWidth = 4
      c.stroke(dotted)
      c.strokeStyle = color.ink
      c.lineWidth = 2
      c.setLineDash([1.5, 4])
      c.stroke(dotted)
      c.setLineDash([])
    }
    // Walking transfers remain distinct, independently tappable stations.
    // Share a name while both stops fit close together. Choose the primary
    // by rank and ID, independently of panning, and honor line filters.
    const sharedNames = new Set(),
      paired = new Map()
    for (const [a, b] of net.walks) {
      const s = net.stations.get(a),
        d = net.stations.get(b)
      if (s.name !== d.name || !visible(s) || !visible(d)) continue
      const [x, y] = stopPositions(s)[0],
        [u, v] = stopPositions(d)[0]
      if (Math.hypot(x - u, y - v) > 180) continue
      const first = s.rank > d.rank || (s.rank === d.rank && a < b)
      const main = first ? s : d,
        other = first ? d : s
      if (other === t.focus || serves(other)) {
        sharedNames.add(main)
        paired.set(other, main)
      } else if (z >= main.labelZoom || main === t.focus || serves(main)) {
        sharedNames.add(other)
        paired.set(main, other)
      }
    }
    // Keep the strongest marker in each cell. Selected stops and major hubs
    // cannot be displaced by less important names, even between zoom levels.
    const candidates = []
    for (const s of list) {
      if (!lead && s !== t.focus && z < s.markerZoom) continue
      if (!visible(s)) continue
      const points = stopPositions(s)
      if (
        !points.some(
          ([x, y]) => x >= -pad - 216 && x <= w + pad + 216 && y >= -pad - 96 && y <= h + pad + 96,
        )
      )
        continue
      const active = s === t.focus || serves(s)
      if (lead && !active && (z < s.markerZoom || z < 11.3)) continue
      if (
        !service && z < 8.6 &&
        active &&
        lead &&
        s.weight < 3 &&
        s.id !== lead.stations[0] &&
        s.id !== lead.stations.at(-1)
      )
        continue
      if (z > 8) {
        const rank = active || s.weight > 10 ? Infinity : s.rank
        for (const [x, y] of points) {
          const key = cellAt(x, y)
          centers.set(key, Math.max(rank, centers.get(key) || 0))
        }
      }
      candidates.push({ points, s, active, anchor: 0 })
      // At street scale the primary name can be a whole screen away.
      // Repeat it on distant platforms using map distances, never viewport edges.
      if (points.length > 1) {
        const named = [points[0]]
        for (let i = 1; i < points.length; i++) {
          const [x, y] = points[i]
          if (named.some(([u, v]) => Math.hypot(x - u, y - v) < 180)) continue
          named.push(points[i])
          candidates.push({ points, s, active, anchor: i })
        }
      }
    }
    // The selected station must be able to claim a slot before other
    // stations, including when it belongs to a highlighted service.
    if (t.focus) candidates.sort((a, b) => (b.s === t.focus) - (a.s === t.focus))
    for (const { points, s, active, anchor } of candidates) {
      const [x, y] = points[anchor]
      const labelKey = anchor ? s.id + '/' + anchor : s
      const hot = s.weight > 2 || active,
        major = s.weight > 10,
        visit = t.riding && t.visits.has(s.id)
      const radius = clamp((z - 8) * 0.6, 1.45, 4) + (service && active ? 2 : hot ? 1 : 0)
      const faded = !!lead && !active
      const partial = service?.some.has(s.id)
      const entry = entries.get(labelKey)
      if (entry === false) continue
      if (!entry && !major && !active && occupied.has(cellAt(x, y)) && (anchor || points.length === 1)) {
        entries.set(labelKey, false)
        continue
      }
      const mark = t.focus === s
      if (
        !anchor &&
        (points.length > 1 ||
          (x >= -pad - 34 && x <= w + pad + 34 && y >= -pad - 34 && y <= h + pad + 34))
      ) {
        const visiblePoints = major || active || points.length === 1
          ? points
          : points.filter(([u, v]) => !occupied.has(cellAt(u, v)))
        if (!visiblePoints.length) continue
        drawStops(
          c,
          visiblePoints,
          radius,
          mark ? '#165ae7' : faded ? color.muted : color.ink,
          partial ? '#ffb441' : visit && !service ? '#ffd152' : color.halo,
          hot ? 1.6 : 1.05,
          mark,
        )
        for (const [u, v] of visiblePoints) stops.push([u, v, s])
        if (visiblePoints[0] !== points[0]) continue
      }
      if (sharedNames.has(s) || (faded && z < 12.5)) continue
      if (!active && z < s.labelZoom) continue
      const size = Math.round(clamp(z * 0.7 + 4, 10, 15) + (major ? 3 : hot ? 1 : 0))
      const peer = !anchor && paired.get(s)
      const distinguish =
        !peer &&
        z > 11 &&
        s.lines.length === 1 &&
        s.peers?.some((p) => p.name === s.name && p.lines.some((l) => t.kinds.includes(l.kind)))
      const en = (t.english && s.en) || (distinguish && s.lines[0].name)
      const ft = (hot ? '700 ' : '500 ') + size + 'px ' + font
      let placement = entry
      if (!placement) {
        c.font = ft
        let tw = c.measureText(s.name).width
        if (en) {
          c.font = '500 10px ' + font
          tw = Math.max(tw, c.measureText(en).width)
        }
        tw += 4
        const th = size + (en ? 13 : 0)
        const gap = radius + 4
        const side = [
          [gap, -th / 2],
          [-tw - gap, -th / 2],
        ]
        const vertical = [
          [-tw / 2, -gap - th],
          [-tw / 2, gap],
        ]
        const options =
          distinguish || (active && z < 11.5) ? [...vertical, ...side] : [...side, ...vertical]
        options.push([gap, -gap - th], [-gap - tw, gap])
        if (z >= 11.3) options.push([-gap - tw, -gap - th], [gap, gap])
        if (points.length > 1 || (z > 11 && s.peers)) {
          // Prefer the side away from the walking link, independent of pan.
          const priority = ([u, v]) =>
            points.some(([a, b]) => (a - x) * (u + tw / 2) + (b - y) * (v + th / 2) > 0) ||
            !!s.peers?.some((peer) => {
              const x = peer.lon - s.lon,
                y = peer.y - s.y
              return (x * co - y * si) * (u + tw / 2) + (x * si + y * co) * (v + th / 2) > 0
            })
          options.sort((a, b) => priority(a) - priority(b))
        }
        // Center a shared label beside the dotted link. Keep both stop hits.
        if (peer) {
          const [px, py] = stopPositions(peer)[0]
          const dx = px - x,
            dy = py - y
          if (Math.abs(dx) >= Math.abs(dy)) {
            options.unshift(
              [dx / 2 - tw / 2, Math.min(0, dy) - gap - th - 3],
              [dx / 2 - tw / 2, Math.max(0, dy) + gap + 3],
            )
          } else {
            options.unshift(
              [Math.max(0, dx) + gap + 3, dy / 2 - th / 2],
              [Math.min(0, dx) - gap - tw - 3, dy / 2 - th / 2],
            )
          }
        }
        placement = { offset: null }
        const important = (major || mark) && !faded
        const fit = ([u, v], minRank) =>
          reserve(x + u, y + v, x + u + tw, y + v + th, true, minRank)
        let offset = options.find((p) => fit(p, 0))
        if (!offset && z > 8 && !faded && (important || s.rank >= 5)) {
          const extra = hubOffsets(points, x, y, tw, th, gap)
          // Try open space first. Only then let a hub name take the place
          // of a minor dot. Never overwrite another station name.
          offset = extra.find((p) => fit(p, 0))
          for (const limit of [2, 5, 11]) {
            if (offset || (!important && limit > s.rank)) break
            offset = options.find((p) => fit(p, limit)) || extra.find((p) => fit(p, limit))
          }
        }
        if (offset) placement = { offset, tw, th }
        // Keep negative decisions too. A missing neighbor must never make a
        // label jump to another side of a station on a later redraw.
        entries.set(labelKey, placement)
      }
      if (!placement.offset) continue
      const {
        offset: [u, v],
        tw,
        th,
      } = placement
      const tx = x + u,
        ty = y + v
      if (tx + tw < -pad - 3 || ty + th < -pad - 3 || tx > w + pad + 3 || ty > h + pad + 3) continue
      c.font = ft
      labels.push([tx, ty, tx + tw, ty + th, s])
      c.lineWidth = 3.6
      c.strokeStyle = color.halo
      const drawText = (text, x, y) => {
        // Text outlines are costly on some Android GPUs. Reuse the browser's
        // glyph cache during gestures, then restore the complete vector halo.
        if (tracking) {
          c.fillStyle = color.halo
          c.fillText(text, x - 1.35, y)
          c.fillText(text, x + 1.35, y)
          c.fillText(text, x, y - 1.35)
          c.fillText(text, x, y + 1.35)
        } else c.strokeText(text, x, y)
        c.fillStyle = faded ? '#778694' : color.ink
        c.fillText(text, x, y)
      }
      drawText(s.name, tx + tw / 2, ty + size / 2)
      if (en) {
        c.font = '500 10px ' + font
        drawText(en, tx + tw / 2, ty + size + 6)
      }
    }
    const tagged = new Set()
    for (const [l, x, y, ink, code] of tags) {
      const symbol = l.id + code + ink
      if (tagged.has(symbol) || x < -pad || x > w + pad || y < -pad || y > h + pad) continue
      if (!code) {
        c.font = '700 12px ' + font
        const half = c.measureText(l.name).width / 2
        for (const ty of [y - 14, y + 14]) {
          if (!reserve(x - half, ty - 8, x + half, ty + 8)) continue
          tagged.add(symbol)
          c.lineWidth = 3.5
          c.strokeStyle = color.halo
          c.fillStyle = ink
          c.strokeText(l.name, x, ty)
          c.fillText(l.name, x, ty)
          labels.push([x - half, ty - 8, x + half, ty + 8, l])
          break
        }
        continue
      }
      if (!reserve(x - 13, y - 12, x + 13, y + 12)) continue
      tagged.add(symbol)
      labels.push([x - 13, y - 12, x + 13, y + 12, l])
      c.fillStyle = l.solidBadge ? ink : '#fff'
      c.strokeStyle = ink
      c.lineWidth = 2.8
      c.beginPath()
      if (l.solidBadge) c.roundRect(x - 9, y - 9, 18, 18, 3)
      else if (code.length === 1) c.arc(x, y, 9, 0, 7)
      else c.roundRect(x - 11, y - 9, 22, 18, 4)
      c.fill()
      c.stroke()
      c.font = '800 10px ' + font
      c.fillStyle = l.solidBadge ? '#fff' : '#202a3b'
      c.fillText(code, x, y + 0.25)
      // Prefer an unobstructed line label beside the badge. Station names win conflicts.
      if (z >= 11.2) {
        c.font = '700 12px ' + font
        const name =
          (l.operatorName.startsWith('JR') && !l.name.startsWith('JR') ? 'JR' : '') + l.name
        const tw = c.measureText(name).width
        for (const tx of [x + 21 + tw / 2, x - 21 - tw / 2]) {
          if (!reserve(tx - tw / 2, y - 8, tx + tw / 2, y + 8)) continue
          c.lineWidth = 3.5
          c.strokeStyle = color.halo
          c.fillStyle = ink
          c.strokeText(name, tx, y)
          c.fillText(name, tx, y)
          labels.push([tx - tw / 2, y - 8, tx + tw / 2, y + 8, l])
          break
        }
      }
    }
    for (const s of base.airports)
      if (z > 9.4) {
        const [x, y] = P(s.lon, my(s.lat))
        if (
          x < -pad - 60 ||
          x > w + pad + 60 ||
          y < -pad - 10 ||
          y > h + pad + 10 ||
          !reserve(x - 34, y - 9, x + 34, y + 9)
        )
          continue
        c.font = 'bold 12px ' + font
        c.strokeStyle = color.halo
        c.lineWidth = 3
        c.fillStyle = '#326596'
        c.strokeText('✈ ' + s.name, x, y)
        c.fillText('✈ ' + s.name, x, y)
      }
    if (t.gps) {
      const [x, y] = P(t.gps.lon, my(t.gps.lat))
      c.beginPath()
      c.fillStyle = '#1675ff28'
      c.arc(x, y, clamp(((t.gps.acc / 111320) * k) / Math.cos(latitude(cy) * R), 16, 180), 0, 7)
      c.fill()
      c.beginPath()
      c.arc(x, y, 7, 0, 7)
      c.fillStyle = '#1675ff'
      c.strokeStyle = '#fff'
      c.lineWidth = 3
      c.fill()
      c.stroke()
    }
    // Transfer the hit geometry as one packed buffer, never an object
    // graph of thousands of edges. Its order matches paintData().
    const paths = new Float32Array(traces.reduce((n, [, p]) => n + 2 + p.length, 0))
    let i = 0
    for (const [e, p] of traces) {
      paths[i++] = e.seq
      paths[i++] = p.length
      paths.set(p, i)
      i += p.length
    }
    return {
      labels: labels.map(([x, y, X, Y, s]) => [x, y, X, Y, s.id, !!s.edges]),
      stops: stops.map(([x, y, s]) => [x, y, s.id]),
      paths,
    }
  }
}
