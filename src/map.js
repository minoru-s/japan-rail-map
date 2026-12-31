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
function prep(arr) {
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
  return { xy, x0, y0, x1, y1 }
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
    for (const k of ['land', 'water', 'rivers']) this.base[k] = base[k].map(prep)
    this.current = net
    this.setData(net)
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    this.gestures()
  }
  setData(net) {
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
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    this.dpr = Math.min(devicePixelRatio, 2.25)
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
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
  move(anchor, x, y, z, a) {
    const v = this.state.view
    v.z = clamp(z, 3.5, 17.5)
    v.a = this.state.north ? 0 : a
    const [nx, ny] = this.world(x, y)
    v.lon = clamp(v.lon + anchor[0] - nx, 122, 148)
    v.lat = clamp(latitude(my(v.lat) + anchor[1] - ny), 23, 47)
    this.render()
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
      ps.set(e.pointerId, point(e))
      if (start && dist(point(e), start) < 6) return
      start = null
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
    if (!this.state.edit) {
      for (const [x1, y1, x2, y2, s] of this.labels)
        if (x > x1 && x < x2 && y > y1 && y < y2) return this.notify(s.edges ? 'line' : 'station', s)
      let best = null,
        r = 13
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
        if (d < 13 && d < (hits.get(e.line.id)?.d ?? Infinity)) hits.set(e.line.id, { e, d })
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
      list.filter((h) => h.d <= list[0].d + 4).map((h) => h.e.line),
    )
  }
  async loadTile(key) {
    if (this.tileStatus.has(key) || !hasFile(key)) return
    this.tileStatus.add(key)
    try {
      const tile = await unpack(key)
      for (const [id, i, p] of tile) {
        const e = this.current.lines.get(id)?.edges[i]
        if (e) e.geo = prep(p)
      }
      this.render()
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
  draw() {
    const { ctx: c, w, h, dpr, state: t, base, net } = this,
      { lon, lat, z, a } = t.view
    if (!w || !h) return
    const cy = my(lat),
      k = this.scale,
      co = Math.cos(a) * k,
      si = Math.sin(a) * k
    const P = (x, y) => [w / 2 + (x - lon) * co - (y - cy) * si, h / 2 + (x - lon) * si + (y - cy) * co]
    const rx = (Math.abs(co) * w + Math.abs(si) * h) / 2 / k / k + 35 / k,
      ry = (Math.abs(si) * w + Math.abs(co) * h) / 2 / k / k + 35 / k
    const inside = (g) => g.x1 >= lon - rx && g.x0 <= lon + rx && g.y1 >= cy - ry && g.y0 <= cy + ry
    if (z > 8.2 && net === this.current) {
      for (let x = Math.floor((lon - rx) / 2); x <= Math.floor((lon + rx) / 2); x++)
        for (let y = Math.floor(latitude(cy + ry) / 2); y <= Math.floor(latitude(cy - ry) / 2); y++)
          this.loadTile('tile' + x + '_' + y)
    }
    const color = palette[+t.dark]
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.fillStyle = color.water
    c.fillRect(0, 0, w, h)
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
          if (i && i < xy.length - 2 && (Math.abs(xy[i] - x) + Math.abs(xy[i + 1] - y)) * k < 1.3)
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
      tags = [],
      occupied = new Set()
    this.labels = labels
    this.stops = stops
    this.traces = traces
    const groups = new Map(),
      bands = new Map()
    for (const e of this.geoms) {
      if (!inside(e.geo) || !t.kinds.includes(e.line.kind)) continue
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
        xy = e.geo.xy,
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
      if (z > 8 && e.key)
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
    // Occupancy grid avoids text and badge overlap while panning.
    const centers = new Set()
    const reserve = (x, y, X, Y, force = false, priority = false) => {
      const keys = []
      if (!force && (x < 3 || y < 4 || X > w - 3 || Y > h - 2)) return false
      for (let u = Math.floor(x / 6); u <= Math.floor(X / 6); u++)
        for (let v = Math.floor(y / 6); v <= Math.floor(Y / 6); v++) {
          const f = u * 10000 + v
          if (!force && (occupied.has(f) || (!priority && centers.has(f)))) return false
          keys.push(f)
        }
      for (const f of keys) occupied.add(f)
      return true
    }
    reserve(0, 0, Math.min(405, w), 76, true)
    reserve(w - 63, 0, w, w < 740 ? 224 : 325, true)
    reserve(w / 2 - 147, h - 83, w / 2 + 147, h, true)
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
      Math.abs(s.lon - lon) < rx &&
      Math.abs(s.y - cy) < ry &&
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
      if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue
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
      if (z > 8) centers.add(Math.floor(x / 6) * 10000 + Math.floor(y / 6))
      candidates.push({ x, y, s, active })
    }
    for (const { x, y, s, active } of candidates) {
      const hot = s.weight > 2 || active,
        major = s.weight > 10,
        visit = t.riding && t.book.visits.includes(s.id)
      const radius = clamp((z - 8) * 0.6, 1.45, 4) + (hot ? 1 : 0)
      const faded = !!lead && !active
      // At city scale, lower ranked stops should not obscure major station names.
      if (
        !major &&
        !active &&
        occupied.has(Math.floor(x / 6) * 10000 + Math.floor(y / 6)) &&
        labels.some(([a, b, c, d]) => x >= a - 2 && x <= c + 2 && y >= b - 2 && y <= d + 2)
      )
        continue
      let dx = 0,
        dy = 0
      if (z > 10.9)
        for (const [u, v] of bands.get(s.id) || [])
          if (Math.hypot(u, v) > Math.hypot(dx, dy)) {
            dx = u
            dy = v
          }
      const mark = t.focus === s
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
      if (z < 9 && !active && stops.length > 250) continue
      if (faded && z < 12.5) continue
      if (!active && s.weight < (z < 7 ? 14 : z < 9 ? 12 : z < 10.8 ? 4 : z < 11.65 ? 2 : 0)) continue
      const size = Math.round(clamp(z * 0.7 + 4, 10, 15) + (major ? 3 : hot ? 1 : 0))
      const en = t.english && s.en
      const ft = (hot ? '700 ' : '500 ') + size + 'px ' + font
      c.font = ft
      const tw = Math.max(c.measureText(s.name).width, en ? en.length * 5.7 : 0) + 4,
        th = size + (en ? 13 : 0)
      const pad = radius + 4
      let pos
      for (const [u, v] of [
        ...(active && z < 11.5
          ? [
              [-tw / 2, -pad - th],
              [-tw / 2, pad],
            ]
          : []),
        [pad, -th / 2],
        [-tw - pad, -th / 2],
        [-tw / 2, -pad - th],
        [-tw / 2, pad],
        [pad, -pad - th],
        [-pad - tw, pad],
      ]) {
        if (reserve(x + u, y + v, x + u + tw, y + v + th, false, (major || mark) && !faded)) {
          pos = [x + u, y + v]
          break
        }
      }
      if (!pos) continue
      const [tx, ty] = pos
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
      if (tagged.has(l.id) || x < 20 || x > w - 20 || y < 20 || y > h - 20) continue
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
        if (!reserve(x - 34, y - 9, x + 34, y + 9)) continue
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
