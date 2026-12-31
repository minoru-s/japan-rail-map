import { clamp } from './model.js'
import { unpack, hasFile } from './assets.js'
const R = Math.PI / 180
const my = (lat) => -Math.asinh(Math.tan(lat * R)) / R
const latitude = (y) => Math.atan(Math.sinh(-y * R)) / R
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
function prep(arr, chunk = false) {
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
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const angle = (a, b) => Math.atan2(a[1] - b[1], a[0] - b[0])
const mid = (a, b = a) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
export class RailMap {
  constructor(canvas, state, base, net, notify) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.state = state
    this.notify = notify
    this.tileStatus = new Set()
    this.base = base
    for (const k of ['land', 'water', 'rivers']) this.base[k] = base[k].map((path) => prep(path, true))
    this.current = net
    this.setData(net)
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    this.gestures()
  }
  setData(net) {
    this.stationLayout = null
    this.net = net
    this.geoms = []
    for (const l of net.lines.values())
      for (const e of l.edges) {
        e.geo ??= prep(e.path)
        this.geoms.push(e)
      }
    for (const s of net.stations.values()) s.y = my(s.lat)
    this.render()
  }
  resize() {
    // Draw a margin beyond the viewport. Native compositing moves it between repaints.
    const c = this.canvas
    const width = c.clientWidth - 2 * (this.pad || 0)
    const height = c.clientHeight - 2 * (this.pad || 0)
    const dpr = Math.min(devicePixelRatio, 2.25)
    if (width === this.w && height === this.h && dpr === this.dpr) return
    this.w = width
    this.h = height
    this.dpr = dpr
    this.pad = clamp(Math.round(Math.min(width, height) * 0.64), 96, 268)
    c.style.left = c.style.top = -this.pad + 'px'
    c.style.width = c.style.height = 'calc(100% + ' + this.pad * 2 + 'px)'
    c.style.willChange = 'transform'
    const W = width + 2 * this.pad,
      H = height + 2 * this.pad
    // Bound raster cost on high-density screens without undersampling desktop maps.
    const density = Math.min(dpr, Math.max(1, Math.sqrt(5e6 / (W * H))))
    c.width = Math.round(W * density)
    c.height = Math.round(H * density)
    this.paintOrigin = null
    this.transform = null
    this.render()
  }
  get scale() {
    return (Math.pow(2, this.state.view.z) * 256) / 360
  }
  world(x, y) {
    const { lon, lat, a } = this.state.view,
      dx = (x - this.w / 2) / this.scale,
      dy = (y - this.h / 2) / this.scale
    return [lon + dx * Math.cos(a) + dy * Math.sin(a), my(lat) + dy * Math.cos(a) - dx * Math.sin(a)]
  }
  move(anchor, targetX, targetY, z, a) {
    const v = this.state.view
    v.z = clamp(z, 3.5, 17.5)
    v.a = this.state.north ? 0 : a
    const [nx, ny] = this.world(targetX, targetY)
    v.lon = clamp(v.lon + anchor[0] - nx, 122, 148)
    v.lat = clamp(latitude(my(v.lat) + anchor[1] - ny), 23, 47)
    if (!this.paintOrigin) return this.render()
    this.position()
    clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => this.settle(), 140)
    // Decide whether to repaint after BOTH pointers have moved.
    if (!this.motionFrame)
      this.motionFrame = requestAnimationFrame(() => {
        this.motionFrame = 0
        if (!this.transform || this.frame) return
        if (this.needsPaint()) this.draw(true)
        else this.notify('draw', { k: this.scale, lat: this.state.view.lat })
      })
  }
  position() {
    // Translate, rotate and scale a single raster about the viewport center.
    const v = this.state.view,
      o = this.paintOrigin
    const scale = 2 ** (v.z - o.z)
    const c = Math.cos(v.a - o.a) * scale,
      s = Math.sin(v.a - o.a) * scale
    const dx = o.lon - v.lon,
      dy = o.cy - my(v.lat)
    const u = dx * o.co - dy * o.si,
      r = dx * o.si + dy * o.co
    const x = c * u - s * r,
      y = s * u + c * r
    this.transform = { c, s, x, y, scale }
    this.canvas.style.transform = 'matrix(' + [c, s, -s, c, x, y].join(',') + ')'
  }
  needsPaint() {
    const { c, s, x, y, scale } = this.transform
    // Inverse-transform the viewport to find its farthest corner on each
    // canvas axis. Refill the margin before exposing an unpainted edge.
    const hw = this.w / 2,
      hh = this.h / 2
    const rx = Math.abs(x * c + y * s) + hw * Math.abs(c) + hh * Math.abs(s)
    const ry = Math.abs(y * c - x * s) + hh * Math.abs(c) + hw * Math.abs(s)
    const guard = this.pad * 0.92
    return scale > 2.15 || rx > (hw + guard) * scale ** 2 || ry > (hh + guard) * scale ** 2
  }
  settle() {
    clearTimeout(this.settleTimer)
    this.settleTimer = 0
    const v = this.state.view
    const o = this.paintOrigin
    if (this.tileDirty || !o || v.z !== o.z || v.a !== o.a) this.render()
  }
  zoom(d, x = this.w / 2, y = this.h / 2) {
    this.notify('pan')
    this.move(this.world(x, y), x, y, this.state.view.z + d, this.state.view.a)
  }
  fit(line, padding = 170) {
    const a = line.edges.map((e) => e.geo)
    if (!a.length) return
    const minX = Math.min(...a.map((g) => g.x0)),
      minY = Math.min(...a.map((g) => g.y0)),
      maxX = Math.max(...a.map((g) => g.x1)),
      maxY = Math.max(...a.map((g) => g.y1))
    const desktop = this.w > 740 && padding > 0
    const width = this.w - (desktop ? 398 : 0) - 76,
      height = this.h - (desktop ? 0 : padding) - 130
    const scale = Math.min(
      width / Math.max(0.001, maxX - minX),
      Math.max(100, height) / Math.max(0.001, maxY - minY),
    )
    this.state.view = {
      lon: (minX + maxX) / 2 - (desktop ? 195 : 0) / scale,
      lat: latitude((minY + maxY) / 2 + (desktop ? 0 : padding / 2 - 14) / scale),
      a: 0,
      z: clamp(Math.log2((scale * 360) / 256), 3.5, 16),
    }
    this.render()
  }
  gestures() {
    const el = this.canvas,
      ps = new Map()
    let old = null,
      start = null,
      long = 0,
      lastTap = 0
    const point = (e) => [e.clientX, e.clientY]
    const reset = () => {
      const [a, b] = ps.values()
      if (!a) return
      const center = mid(a, b)
      old = {
        world: this.world(...center),
        angle: b ? angle(a, b) : 0,
        length: b ? Math.max(1, dist(a, b)) : 1,
        ...this.state.view,
      }
    }
    el.onpointerdown = (e) => {
      if (e.button !== 0) return
      el.setPointerCapture(e.pointerId)
      ps.set(e.pointerId, point(e))
      reset()
      clearTimeout(long)
      start = ps.size === 1 ? point(e) : null
      if (start)
        long = setTimeout(() => {
          if (start) {
            const [lon, y] = this.world(...start)
            this.notify('place', { lon, lat: latitude(y), z: this.state.view.z })
            start = null
          }
        }, 650)
    }
    el.onpointermove = (e) => {
      if (!ps.has(e.pointerId)) return
      const p = point(e)
      ps.set(e.pointerId, p)
      if (start && dist(p, start) < 4) return
      start = null
      lastTap = 0
      clearTimeout(long)
      this.notify('pan')
      const [a, b] = ps.values()
      this.move(
        old.world,
        ...mid(a, b),
        old.z + (b ? Math.log2(dist(a, b) / old.length) : 0),
        old.a + (b ? angle(a, b) - old.angle : 0),
      )
    }
    el.onpointerup = el.onpointercancel = (e) => {
      clearTimeout(long)
      ps.delete(e.pointerId)
      if (!ps.size) this.settle()
      reset()
      if (e.type === 'pointerup' && start) {
        if (Date.now() - lastTap < 280 && this.lastPoint && dist(this.lastPoint, start) < 20)
          this.zoom(1, ...start)
        else this.hit(...start)
        lastTap = Date.now()
        this.lastPoint = start
      }
      start = null
    }
    el.onwheel = (e) => {
      e.preventDefault()
      this.zoom(clamp(-e.deltaY * 0.004, -1, 1), e.clientX, e.clientY)
    }
    el.oncontextmenu = (e) => e.preventDefault()
    el.onkeydown = (e) => {
      if (['+', '=', '-'].includes(e.key)) this.zoom(e.key === '-' ? -1 : 1)
      const dir = { ArrowLeft: [75, 0], ArrowRight: [-75, 0], ArrowUp: [0, 75], ArrowDown: [0, -75] }[
        e.key
      ]
      if (dir) {
        e.preventDefault()
        this.notify('pan')
        this.move(
          this.world(this.w / 2, this.h / 2),
          this.w / 2 + dir[0],
          this.h / 2 + dir[1],
          this.state.view.z,
          this.state.view.a,
        )
      }
    }
  }
  hit(x, y) {
    // Hit boxes use the coordinates of the most recent full paint.
    const scale = this.transform?.scale ?? 1
    const tolerance = 13 / scale
    if (this.transform) {
      const { c, s, x: tx, y: ty } = this.transform
      const dx = x - this.w / 2 - tx,
        dy = y - this.h / 2 - ty
      x = this.w / 2 + (c * dx + s * dy) / scale ** 2
      y = this.h / 2 + (c * dy - s * dx) / scale ** 2
    }
    if (!this.state.edit) {
      for (const [x1, y1, x2, y2, s] of this.labels)
        if (x > x1 && x < x2 && y > y1 && y < y2) return this.notify(s.edges ? 'line' : 'station', s)
      let best = null,
        r = tolerance
      for (const [px, py, s] of this.stops) {
        const d = Math.hypot(x - px, y - py)
        if (d < r) {
          best = s
          r = d
        }
      }
      if (best) return this.notify('station', best)
    }
    const hits = new Map()
    for (const [e, p] of this.traces) {
      if (this.state.edit && (e.line !== this.state.selected || !e.key)) continue
      for (let i = 2; i < p.length; i += 2) {
        const a = p[i - 2],
          b = p[i - 1],
          u = p[i] - a,
          v = p[i + 1] - b
        const t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1), 0, 1)
        const d = Math.hypot(a + t * u - x, b + t * v - y)
        if (d < tolerance && d < (hits.get(e.line.id)?.d ?? Infinity)) hits.set(e.line.id, { e, d })
      }
    }
    const list = [...hits.values()].sort((a, b) => a.d - b.d)
    if (this.state.edit) {
      if (list[0]) this.notify('edge', list[0].e)
      return
    }
    if (!list.length) return this.notify('empty')
    this.notify(
      'lines',
      list.filter((h) => h.d <= list[0].d + 4 / scale).map((h) => h.e.line),
    )
  }
  async loadTile(key) {
    if (this.tileStatus.has(key) || !hasFile(key)) return
    this.tileStatus.add(key)
    try {
      const tile = await unpack(key)
      for (const [id, i, p] of tile) {
        const e = this.current.lines.get(id)?.edges[i]
        if (e) {
          e.overview ??= e.geo
          e.geo = prep(p)
        }
      }
      this.tileDirty = true
      if (!this.settleTimer) this.render()
    } catch {
      this.notify('missing')
      setTimeout(() => this.tileStatus.delete(key), 15000)
    }
  }
  render() {
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        this.draw()
      })
  }
  draw(tracking = false) {
    const { ctx: c, w, h, state: t, base, net } = this,
      { lat, z, a } = t.view
    if (!w || !h) return
    let lon = t.view.lon,
      cy = my(lat)
    if (tracking && z === this.paintOrigin.z && a === this.paintOrigin.a) {
      // Look ahead in the direction of travel, retaining a margin behind.
      const { x, y } = this.transform
      const gain = (this.pad * 0.68) / Math.max(1, Math.abs(x), Math.abs(y))
      const ahead = this.world(w / 2 - x * gain, h / 2 - y * gain)
      lon = ahead[0]
      cy = ahead[1]
    }
    const k = this.scale,
      co = Math.cos(a) * k,
      si = Math.sin(a) * k
    const P = (x, y) => [w / 2 + (x - lon) * co - (y - cy) * si, h / 2 + (x - lon) * si + (y - cy) * co]
    const pad = this.pad
    this.paintOrigin = { lon, cy, z, a, co, si }
    this.position()
    this.tileDirty = false
    const W = w + 2 * pad,
      H = h + 2 * pad
    const rx = (Math.abs(co) * W + Math.abs(si) * H) / 2 / k / k + 35 / k,
      ry = (Math.abs(si) * W + Math.abs(co) * H) / 2 / k / k + 35 / k
    const inside = (g) => g.x1 >= lon - rx && g.x0 <= lon + rx && g.y1 >= cy - ry && g.y0 <= cy + ry
    if (z > 8.2 && net === this.current) {
      for (let x = Math.floor((lon - rx) / 2); x <= Math.floor((lon + rx) / 2); x++)
        for (let y = Math.floor(latitude(cy + ry) / 2); y <= Math.floor(latitude(cy - ry) / 2); y++)
          this.loadTile('tile' + x + '_' + y)
    }
    const color = palette[+t.dark]
    const sx = this.canvas.width / W,
      sy = this.canvas.height / H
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
    if (z > 8) polygon(base.rivers, color.river, true)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color.sea
    for (const [name, x, y] of waterNames)
      if (z > 7) {
        c.font = '600 16px ' + font
        c.fillText(name, ...P(x, my(y)))
      }
    if (t.diff) {
      for (const s of t.diff) s.geo ??= prep(s.path)
      c.setLineDash([4, 5])
      polygon(
        t.diff.map((d) => d.geo),
        color.old,
        true,
      )
      c.setLineDash([])
    }
    const width = clamp((z - 7.1) * 0.68, 1.15, 6.8),
      stops = [],
      labels = [],
      traces = [],
      tags = []
    this.labels = labels
    this.stops = stops
    this.traces = traces
    const groups = new Map(),
      bands = new Map()
    for (const e of this.geoms) {
      // At national scale the overview vertices are about one CSS pixel apart.
      const geo = z <= 7 && e.overview ? e.overview : e.geo
      if (!inside(geo) || !t.kinds.includes(e.line.kind)) continue
      const l = e.line,
        selected = l === t.selected,
        done = t.done.has(e.key),
        editing = selected && t.edit
      const highlight = editing ? t.mark.has(e.key) : selected
      const faded = t.selected ? !selected || (editing && !highlight) : t.riding && !done
      const ink = faded ? color.muted : highlight && editing ? '#1556ef' : l.color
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
      const order = faded ? 0 : highlight ? 3 : l.code ? 2 : 1
      const key = ink + thick + ':' + order
      if (!groups.has(key)) groups.set(key, { ink, thick, order, path: new Path2D() })
      const group = groups.get(key),
        xy = geo.xy,
        offset = (e.offset || 0) * width * clamp((z - 9) / 2, 0, 1)
      const pts = []
      for (let i = 0; i < xy.length; i += 2) {
        if (
          i > 0 &&
          i < xy.length - 2 &&
          Math.abs(xy[i] - xy[i - 2]) + Math.abs(xy[i + 1] - xy[i - 1]) < 0.1 / k &&
          !offset
        )
          continue
        let [x, y] = P(xy[i], xy[i + 1])
        if (offset) {
          const i0 = Math.max(0, i - 2),
            i1 = Math.min(xy.length - 2, i + 2)
          const ux = xy[i1] - xy[i0],
            uy = xy[i1 + 1] - xy[i0 + 1],
            d = Math.hypot(ux, uy) * k || 1
          x -= (offset * (ux * si + uy * co)) / d
          y += (offset * (ux * co - uy * si)) / d
        }
        if (i === 0) group.path.moveTo(x, y)
        else group.path.lineTo(x, y)
        pts.push(x, y)
      }
      if (z > 10.9 && e.key)
        for (const [id, i] of [
          [e.a, 0],
          [e.b, pts.length - 2],
        ]) {
          const s = net.stations.get(id)
          if (!s) continue
          const [x, y] = P(s.lon, s.y),
            dx = pts[i] - x,
            dy = pts[i + 1] - y
          if (Math.hypot(dx, dy) < 27) {
            if (!bands.has(id)) bands.set(id, [])
            bands.get(id).push([dx, dy])
          }
        }
      traces.push([e, pts])
      if (!faded && l.code && z >= 10.9 && pts.length >= 4) {
        const j = Math.floor(pts.length / 4) * 2
        tags.push([l, pts[j], pts[j + 1]])
      }
    }
    const layers = [...groups.values()].sort((a, b) => a.order - b.order)
    for (const g of layers) {
      if (!g.order) continue
      c.strokeStyle = color.halo
      c.lineWidth = g.thick + clamp((z - 7) * 0.35, 0, 2)
      c.stroke(g.path)
    }
    for (const g of layers) {
      c.strokeStyle = g.ink
      c.lineWidth = g.thick
      c.stroke(g.path)
    }
    // Station labels are anchored to the map, independent of viewport edges,
    // floating controls, tile resolution, and the distance travelled during a pan.
    const layoutKey = [z, a, t.english, t.selected?.id, t.focus?.id, ...t.kinds].join('|')
    if (this.stationLayout?.key !== layoutKey) {
      this.stationLayout = {
        key: layoutKey,
        centers: new Set(),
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
    const reserve = (x, y, X, Y, station = false, priority = false) => {
      const keys = []
      for (let u = Math.floor((x - x0) / 6); u <= Math.floor((X - x0) / 6); u++)
        for (let v = Math.floor((y - y0) / 6); v <= Math.floor((Y - y0) / 6); v++) {
          const f = cell(u, v)
          if (occupied.has(f) || (!station && transient.has(f)) || (!priority && centers.has(f)))
            return false
          keys.push(f)
        }
      const target = station ? occupied : transient
      for (const f of keys) target.add(f)
      return true
    }
    const lead = t.selected
    const list = lead
      ? [
          ...lead.stations.map((id) => net.stations.get(id)).sort((a, b) => b.weight - a.weight),
          ...net.ranked.filter((s) => !s.lines.includes(lead)),
        ]
      : net.ranked
    const threshold = z < 6 ? 14 : z < 8 ? 12 : z < 9.8 ? 5 : z < 11 ? 2 : 0
    const visible = (s) =>
      s &&
      Math.abs(s.lon - lon) < rx + 320 / k &&
      Math.abs(s.y - cy) < ry + 320 / k &&
      s.lines.some((l) => t.kinds.includes(l.kind))
    if (z > 11)
      for (const [a, b] of t.walks || []) {
        const s = net.stations.get(a),
          d = net.stations.get(b)
        if (!visible(s) || !visible(d)) continue
        c.beginPath()
        c.moveTo(...P(s.lon, s.y))
        c.lineTo(...P(d.lon, d.y))
        c.strokeStyle = color.ink
        c.lineWidth = 2
        c.setLineDash([2, 4])
        c.stroke()
        c.setLineDash([])
      }
    // Reserve station centers first so that a later marker cannot cover an earlier name.
    const candidates = []
    for (const s of list) {
      if (!visible(s)) continue
      const [x, y] = P(s.lon, s.y)
      if (x < -pad - 216 || x > w + pad + 216 || y < -pad - 96 || y > h + pad + 96) continue
      const active = s === t.focus || s.lines.includes(lead)
      if (!active && (s.weight < threshold || (lead && z < 11.3))) continue
      if (
        z < 8.6 &&
        active &&
        lead &&
        s.weight < 3 &&
        s.id !== lead.stations[0] &&
        s.id !== lead.stations.at(-1)
      )
        continue
      if (z > 8) centers.add(cellAt(x, y))
      candidates.push({ x, y, s, active })
    }
    for (const { x, y, s, active } of candidates) {
      const hot = s.weight > 2 || active,
        major = s.weight > 10,
        visit = t.riding && t.book.visits.includes(s.id)
      const radius = clamp((z - 8) * 0.6, 1.45, 4) + (hot ? 1 : 0)
      const faded = !!lead && !active
      const entry = entries.get(s)
      if (entry === false) continue
      if (!entry && !major && !active && occupied.has(cellAt(x, y))) {
        entries.set(s, false)
        continue
      }
      let dx = 0,
        dy = 0
      if (z > 10.9)
        for (const [u, v] of bands.get(s.id) || [])
          if (Math.hypot(u, v) > Math.hypot(dx, dy)) {
            dx = u
            dy = v
          }
      const mark = t.focus === s
      // Preserve reservations outside the raster but skip their paint work.
      if (x >= -pad - 34 && x <= w + pad + 34 && y >= -pad - 34 && y <= h + pad + 34) {
        if (mark) {
          c.fillStyle = '#3478ff35'
          c.beginPath()
          c.arc(x, y, 18, 0, 7)
          c.fill()
        }
        c.beginPath()
        if (Math.hypot(dx, dy) > 3 && s.lines.length > 1) {
          c.moveTo(x - dx * 0.64, y - dy * 0.64)
          c.lineTo(x + dx, y + dy)
          c.lineWidth = radius * 2 + 2
          c.strokeStyle = faded ? color.muted : color.ink
          c.stroke()
          c.lineWidth = radius * 2
          c.strokeStyle = visit ? '#ffd152' : color.halo
          c.stroke()
        } else {
          c.arc(x, y, radius, 0, 7)
          c.lineWidth = hot ? 1.6 : 1.05
          c.fillStyle = visit ? '#ffd152' : color.halo
          c.strokeStyle = mark ? '#165ae7' : faded ? color.muted : color.ink
          c.fill()
          c.stroke()
        }
        stops.push([x, y, s])
      }
      if (faded && z < 12.5) continue
      if (!active && s.weight < (z < 7 ? 14 : z < 9 ? 12 : z < 10.8 ? 4 : z < 11.65 ? 2 : 0)) continue
      const size = Math.round(clamp(z * 0.7 + 4, 10, 15) + (major ? 3 : hot ? 1 : 0))
      const en = t.english && s.en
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
        const options = active && z < 11.5 ? [...vertical, ...side] : [...side, ...vertical]
        options.push([gap, -gap - th], [-gap - tw, gap])
        placement = { offset: null }
        for (const [u, v] of options) {
          if (reserve(x + u, y + v, x + u + tw, y + v + th, true, (major || mark) && !faded)) {
            placement = { offset: [u, v], tw, th }
            break
          }
        }
        // Keep negative decisions too. A missing neighbor must never make a
        // label jump to another side of a station on a later redraw.
        entries.set(s, placement)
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
      c.fillStyle = faded ? '#778694' : color.ink
      c.strokeText(s.name, tx + tw / 2, ty + size / 2)
      c.fillText(s.name, tx + tw / 2, ty + size / 2)
      if (en) {
        c.font = '500 10px ' + font
        c.strokeText(en, tx + tw / 2, ty + size + 6)
        c.fillText(en, tx + tw / 2, ty + size + 6)
      }
    }
    const tagged = new Set()
    for (const [l, x, y] of tags) {
      if (tagged.has(l.id) || x < -pad || x > w + pad || y < -pad || y > h + pad) continue
      if (!reserve(x - 13, y - 12, x + 13, y + 12)) continue
      tagged.add(l.id)
      labels.push([x - 13, y - 12, x + 13, y + 12, l])
      c.fillStyle = '#fff'
      c.strokeStyle = l.color
      c.lineWidth = 2.8
      c.beginPath()
      if (l.code.length === 1) c.arc(x, y, 9, 0, 7)
      else c.roundRect(x - 11, y - 9, 22, 18, 4)
      c.fill()
      c.stroke()
      c.font = '800 10px ' + font
      c.fillStyle = '#202a3b'
      c.fillText(l.code, x, y + 0.25)
      // Prefer an unobstructed line label beside the badge. Station names win conflicts.
      if (z >= 11.2) {
        c.font = '700 12px ' + font
        const name = (l.operatorName.startsWith('JR') && !l.name.startsWith('JR') ? 'JR' : '') + l.name
        const tw = c.measureText(name).width
        for (const tx of [x + 21 + tw / 2, x - 21 - tw / 2]) {
          if (!reserve(tx - tw / 2, y - 8, tx + tw / 2, y + 8)) continue
          c.lineWidth = 3.5
          c.strokeStyle = color.halo
          c.fillStyle = l.color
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
      c.arc(x, y, clamp(((t.gps.acc / 111320) * k) / Math.cos(lat * R), 16, 180), 0, 7)
      c.fill()
      c.beginPath()
      c.arc(x, y, 7, 0, 7)
      c.fillStyle = '#1675ff'
      c.strokeStyle = '#fff'
      c.lineWidth = 3
      c.fill()
      c.stroke()
    }
    this.notify('draw', { k, lat })
  }
}
