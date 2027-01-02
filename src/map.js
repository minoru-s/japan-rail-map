import { clamp } from './model.js'
import { tileUrls } from './assets.js'
import { displayPath } from './geometry.js'
import { MapPainter, paintData, my, latitude, prep } from './painter.js'

function transform(view, origin) {
  const scale = 2 ** (view.z - origin.z)
  const c = Math.cos(view.a - origin.a) * scale,
    s = Math.sin(view.a - origin.a) * scale
  const dx = origin.lon - view.lon,
    dy = origin.cy - my(view.lat)
  const u = dx * origin.co - dy * origin.si,
    r = dx * origin.si + dy * origin.co
  const x = c * u - s * r,
    y = s * u + c * r
  return { c, s, x, y, scale, css: 'matrix(' + [c, s, -s, c, x, y].join(',') + ')' }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const angle = (a, b) => Math.atan2(a[1] - b[1], a[0] - b[0])
const mid = (a, b = a) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
export class RailMap {
  constructor(canvas, state, base, net, notify) {
    this.canvas = canvas
    this.state = state
    this.notify = notify
    this.base = base
    this.current = net
    this.revision = 0
    this.labels = []
    this.stops = []
    this.paths = []
    this.backdrop = document.createElement('canvas')
    this.backdrop.style.cssText = 'position:fixed;pointer-events:none;will-change:transform'
    this.backdrop.hidden = true
    this.backdrop.setAttribute('aria-hidden', 'true')
    // Keep input fixed to the viewport even when a pinch shrinks the visible
    // canvas away from the next touch. Controls are siblings of this surface.
    this.stage = document.createElement('div')
    this.stage.className = 'map-stage'
    canvas.before(this.stage)
    this.stage.append(this.backdrop, canvas)
    if (
      typeof Worker !== 'undefined' &&
      typeof OffscreenCanvas !== 'undefined' &&
      OffscreenCanvas.prototype.transferToImageBitmap
    ) {
      try {
        const worker = new Worker(new URL('./map-worker.js', import.meta.url), { type: 'module' })
        this.worker = worker
        worker.onmessage = ({ data }) => {
          if (this.worker !== worker) return data.bitmap?.close()
          if (data.type === 'frame') {
            clearTimeout(this.workerTimeout)
            try {
              this.finish(data)
            } catch (error) {
              data.bitmap?.close()
              console.warn('Map worker frame failed', error)
              this.fallback()
            }
          } else this.tileEvent(data.type)
        }
        worker.onerror = worker.onmessageerror = () => {
          if (worker === this.worker) this.fallback()
        }
        worker.postMessage({ type: 'init', base, urls: tileUrls() })
      } catch {
        this.worker?.terminate()
        this.worker = null
      }
    }
    if (!this.worker) this.fallback()
    this.setData(net)
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    this.gestures()
  }
  fallback() {
    clearTimeout(this.workerTimeout)
    this.under = null
    this.backdrop.hidden = true
    if (this.fullWidth) {
      this.canvas.width = this.fullWidth
      this.canvas.height = this.fullHeight
      this.paintOrigin = null
    }
    this.worker?.terminate()
    this.worker = null
    this.busy = null
    this.transform = null
    this.painter = new MapPainter(this.base, tileUrls(), (type) => this.tileEvent(type))
    if (this.net) {
      this.painter.setData(paintData(this.current), true)
      if (this.net !== this.current) this.painter.setData(paintData(this.net), false)
      this.render()
    }
  }
  tileEvent(type) {
    if (type === 'missing') return this.notify('missing')
    this.tileDirty = true
    if (!this.settleTimer && !this.busy) this.render()
  }
  setData(net) {
    if (net === this.net) return
    const live = net === this.current
    const data = live && this.net ? null : paintData(net)
    this.net = net
    this.geoms = [...net.lines.values()].flatMap((l) => l.edges)
    this.paths = []
    this.labels = []
    this.stops = []
    this.under = null
    this.backdrop.hidden = true
    if (this.worker) this.worker.postMessage({ type: 'network', net: data, live })
    else this.painter.setData(data, live)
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
    this.fullWidth = c.width = Math.round(W * density)
    this.fullHeight = c.height = Math.round(H * density)
    this.paintOrigin = null
    this.transform = null
    this.under = null
    this.backdrop.hidden = true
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
    if (!this.paintOrigin) return
    this.position()
    clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => this.settle(), 140)
    this.scheduleMotion()
  }
  scheduleMotion() {
    if (this.motionFrame) return
    this.motionFrame = requestAnimationFrame(() => {
      this.motionFrame = 0
      this.notify('draw', { k: this.scale, lat: this.state.view.lat })
      if (!this.busy && !this.frame && this.transform && this.needsPaint()) this.draw(true)
    })
  }
  position() {
    const v = this.state.view
    this.transform = transform(v, this.paintOrigin)
    this.canvas.style.transform = this.transform.css
    // A small, wider map behind the main one covers the edges if the fingers
    // move faster than the next worker frame. Never wait for it on input.
    if (this.under) {
      const visible = this.outside(this.transform, this.pad - 1)
      if (visible) this.backdrop.style.transform = transform(v, this.under.origin).css
      if (this.backdrop.hidden === visible) this.backdrop.hidden = !visible
    }
  }
  outside({ c, s, x, y, scale }, guard) {
    const hw = this.w / 2,
      hh = this.h / 2
    const rx = Math.abs(x * c + y * s) + hw * Math.abs(c) + hh * Math.abs(s)
    const ry = Math.abs(y * c - x * s) + hh * Math.abs(c) + hw * Math.abs(s)
    return rx > (hw + guard) * scale ** 2 || ry > (hh + guard) * scale ** 2
  }
  needsPaint() {
    // Start filling a new buffer while the old one still has room to travel.
    return (
      this.transform.scale > 2.05 || this.outside(this.transform, this.pad * (this.worker ? 0.55 : 0.92))
    )
  }
  settle() {
    clearTimeout(this.settleTimer)
    this.settleTimer = 0
    const v = this.state.view,
      o = this.paintOrigin
    if (
      this.tileDirty ||
      this.preview ||
      this.busy?.tracking ||
      !o ||
      v.z !== o.z ||
      v.a !== o.a ||
      this.needsPaint()
    )
      this.render()
    else this.prepareBackdrop()
  }
  zoom(d, x = this.w / 2, y = this.h / 2) {
    this.notify('pan')
    this.move(this.world(x, y), x, y, this.state.view.z + d, this.state.view.a)
  }
  fit(line, padding = 170) {
    const a = line.edges.filter((e) => !e.omit).map((e) => prep(displayPath(e)))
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
    const el = this.stage,
      ps = new Map()
    let old = null,
      start = null,
      pendingTap = null,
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
      pendingTap = null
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
      // A touch browser can target the subsequent click at whatever is now
      // under the finger. Keep the map in place until that click reaches it.
      pendingTap = e.type === 'pointerup' ? start : null
      start = null
    }
    el.onclick = () => {
      if (!pendingTap) return
      const tap = pendingTap
      pendingTap = null
      const now = Date.now()
      if (now - lastTap < 280 && this.lastPoint && dist(this.lastPoint, tap) < 20)
        this.zoom(1, ...tap)
      else this.hit(...tap)
      lastTap = now
      this.lastPoint = tap
    }
    el.onwheel = (e) => {
      e.preventDefault()
      this.zoom(clamp(-e.deltaY * 0.004, -1, 1), e.clientX, e.clientY)
    }
    el.oncontextmenu = (e) => e.preventDefault()
    this.canvas.onkeydown = (e) => {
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
      // Compare only painted targets, in screen pixels even mid-pinch.
      // The nearest station wins overlapping margins, regardless of draw order.
      let station, lineLabel, nearest = Infinity
      for (const [x1, y1, x2, y2, target] of this.labels) {
        const dx = Math.max(x1 - x, 0, x - x2)
        const dy = Math.max(y1 - y, 0, y - y2)
        if (target.edges) {
          if (!dx && !dy) lineLabel ??= target
          continue
        }
        const d = Math.hypot(dx, dy) * scale
        if (d === 0) return this.notify('station', target)
        if (d <= 10 && d < nearest) {
          station = target
          nearest = d
        }
      }
      for (const [px, py, s] of this.stops) {
        const d = Math.hypot(x - px, y - py) * scale
        // Compare with the edge of a typical 4px station dot, not its center.
        if (d <= 20 && d - 4 < nearest) {
          station = s
          nearest = d - 4
        }
      }
      // Keep a direct tap on a route name or badge more specific than a near miss.
      if (lineLabel && nearest > 0) return this.notify('line', lineLabel)
      if (station) return this.notify('station', station)
    }
    const hits = new Map()
    const p = this.paths
    for (let offset = 0; offset < p.length; ) {
      const e = this.geoms[p[offset++]],
        size = p[offset++]
      const start = offset
      offset += size
      if (this.state.edit && (e.line !== this.state.selected || !e.key)) continue
      for (let i = start + 2; i < offset; i += 2) {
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
  render() {
    this.revision++
    this.pending = true
    this.queueFrame()
  }
  queueFrame() {
    if (!this.frame && !this.busy)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        if (!this.busy && this.pending) this.draw()
      })
  }
  draw(tracking = false) {
    const { w, h, state: t } = this
    if (!w || !h) return
    this.pending = false
    this.tileDirty = false
    const { lat, z, a } = t.view
    let lon = t.view.lon,
      cy = my(lat)
    if (tracking && z === this.paintOrigin.z && a === this.paintOrigin.a) {
      const { x, y } = this.transform
      const gain = (this.pad * (this.worker ? 0.44 : 0.68)) / Math.max(1, Math.abs(x), Math.abs(y))
      const ahead = this.world(w / 2 - x * gain, h / 2 - y * gain)
      lon = ahead[0]
      cy = ahead[1]
    }
    // When zooming out, leave extra room for the next pinch samples.
    const lookAhead = tracking && this.worker && this.settleTimer && z < this.paintOrigin.z - 0.12
    const paintZoom = lookAhead ? Math.max(3.5, z - 0.36) : z
    const k = this.scale * 2 ** (paintZoom - z)
    const origin = { lon, cy, z: paintZoom, a, co: Math.cos(a) * k, si: Math.sin(a) * k }
    this.notify('draw', { k: this.scale, lat })
    if (this.worker && this.diff !== t.diff) {
      this.diff = t.diff
      this.worker.postMessage({ type: 'diff', diff: t.diff })
    }
    this.request(origin, this.pad, false, tracking && !!this.worker && !!this.settleTimer)
  }
  // Reuse the wide image after a camera-only change. Edits and ride
  // highlighting intentionally refresh it, since their edge sets can change.
  backdropLayers() {
    const t = this.state
    return [t.dark, t.major, ...t.kinds, t.selected?.id, t.service?.index, t.riding || t.edit ? this.revision : ''].join(
      '|',
    )
  }
  prepareBackdrop() {
    if (!this.worker || this.busy || this.pending || this.settleTimer || !this.paintOrigin) return
    if (
      this.under &&
      this.under.layers === this.backdropLayers() &&
      Math.abs(this.under.origin.z - this.state.view.z) < 0.65 &&
      !this.outside(transform(this.state.view, this.under.origin), this.under.pad * 0.38)
    )
      return
    // Allow for a reused backdrop from a closer zoom and a pinch centered
    // away from the screen center. Keep the same 2048 px bitmap budget.
    this.request(this.paintOrigin, Math.round(Math.max(this.w, this.h) * 10), true)
  }
  request(origin, pad, coarse, tracking = false) {
    const { w, h, canvas, state: t, revision, fullWidth, fullHeight } = this
    const ratio = coarse
      ? 2048 / (Math.max(w, h) + pad * 2)
      : tracking
        ? Math.min(1.15, fullWidth / (w + 2 * pad))
        : 0
    const width = ratio ? Math.round((w + 2 * pad) * ratio) : fullWidth
    const height = ratio ? Math.round((h + 2 * pad) * ratio) : fullHeight
    const state = {
      dark: t.dark,
      major: t.major,
      kinds: t.service ? [...new Set([...t.kinds, ...t.service.lines.map((l) => l.kind)])] : t.kinds,
      service: t.service?.display,
      english: t.english,
      selected: t.selected?.id,
      focus: t.focus?.id,
      riding: t.riding,
      edit: t.edit,
      mark: t.mark,
      done: t.riding ? t.done : new Set(),
      visits: new Set(t.riding ? t.book.visits : []),
      gps: t.gps,
    }
    const request = {
      type: 'paint',
      revision,
      origin,
      w,
      h,
      width,
      height,
      pad,
      coarse,
      tracking,
      state,
    }
    this.busy = request
    if (this.worker) {
      this.workerTimeout = setTimeout(() => this.fallback(), 8000)
      this.worker.postMessage(request)
    } else {
      this.painter.diff = t.diff
      this.finish(this.painter.paint(canvas.getContext('2d', { alpha: false }), request))
    }
  }
  finish({ bitmap, labels, stops, paths }) {
    const job = this.busy
    this.busy = null
    if (job.revision !== this.revision) {
      bitmap?.close()
      this.queueFrame()
      return
    }
    const { origin, pad, coarse } = job
    if (
      job.tracking &&
      this.outside(transform(this.state.view, origin), pad - 1) &&
      !this.outside(this.transform, pad - 1)
    ) {
      // A fast reversal can overtake an in-flight image. Keep the one
      // covering the screen and request just the latest camera.
      bitmap.close()
      if (this.needsPaint()) this.scheduleMotion()
      return
    }
    if (coarse) {
      const el = this.backdrop
      el.style.left = el.style.top = -pad + 'px'
      el.style.width = el.style.height = 'calc(100% + ' + 2 * pad + 'px)'
      this.under = { origin, pad, layers: this.backdropLayers() }
    } else {
      this.preview = job.tracking
      this.paintOrigin = origin
      this.labels = labels.map(([x, y, X, Y, id, line]) => [
        x,
        y,
        X,
        Y,
        (line ? this.net.lines : this.net.stations).get(id),
      ])
      this.stops = stops.map(([x, y, id]) => [x, y, this.net.stations.get(id)])
      this.paths = paths
    }
    if (bitmap) {
      const surface = coarse ? this.backdrop : this.canvas
      if (surface.width !== bitmap.width) surface.width = bitmap.width
      if (surface.height !== bitmap.height) surface.height = bitmap.height
      surface.getContext('2d', { alpha: false }).drawImage(bitmap, 0, 0)
      bitmap.close()
    }
    // Reproject against the latest input, never the camera sent to the worker.
    this.position()
    if (!this.ready) {
      this.ready = true
      this.notify('ready')
    }
    if (this.pending) this.queueFrame()
    else if (this.tileDirty && !this.settleTimer) this.render()
    else if (this.needsPaint()) this.scheduleMotion()
    else this.prepareBackdrop()
  }
}
