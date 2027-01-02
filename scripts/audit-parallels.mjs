// node scripts/audit-parallels.mjs 12.5 13.5
// Sample the hit geometry used by the actual renderer, including tapers and
// tile replacements. Report suspects in both directions for manual review.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network, kinds, clamp } from '../src/model.js'
import { MapPainter, my, paintData } from '../src/painter.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const bytes = (key) => readFileSync('packs/' + catalog[key].url)
const net = network(JSON.parse(gunzipSync(bytes('atlas'))))
const urls = {}
const painter = new MapPainter({ land: [], water: [], rivers: [], airports: [] }, urls, (event) => {
  if (event === 'missing') throw Error('Missing detail tile')
})
painter.setData(paintData(net), true)
const bySeq = new Map(painter.net.geoms.map((e) => [e.seq, e]))
const zooms = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [12.5, 13.5]
if (zooms.some((z) => !Number.isFinite(z) || z < 9 || z > 15)) throw Error('Specify zooms 9–15')

globalThis.Path2D = class { moveTo() {} lineTo() {} }
const cell = (x, y) => Math.floor(x / 16) * 1000000 + Math.floor(y / 16)
const label = (e) => [e.line.name, net.stations.get(e.a).name, net.stations.get(e.b).name].join(' ')

function audit(z, detail) {
  const k = 256 * 2 ** z / 360, w = k * 40, h = k * 48
  const ctx = new Proxy({ canvas: { width: w, height: h }, measureText: (s) => ({ width: 14 * s.length }) },
    { get: (o, key) => o[key] ?? (() => {}) })
  const { paths } = painter.paint(ctx, {
    w, h, pad: 0, tracking: true, origin: { lon: 136, cy: my(36), z, a: 0, co: k, si: 0 },
    state: { kinds, done: new Set(), dark: false },
  })
  const limit = 0.45 * clamp((z - 7.1) * 0.68, 1.15, 6.8)
  const index = new Map(), segments = [], sections = []
  for (let at = 0; at < paths.length;) {
    const e = bySeq.get(paths[at++]), count = paths[at++]
    const end = at + count
    if (e.key) {
      const section = { e, length: 0, overlap: new Map() }
      sections.push(section)
      for (let j = at; j < end - 2; j += 2) {
        const x = paths[j], y = paths[j + 1], u = paths[j + 2], v = paths[j + 3]
        const d = Math.hypot(x - u, y - v)
        if (!d) continue
        section.length += d
        const part = { x, y, dx: u - x, dy: v - y, d, section }
        segments.push(part)
        const from = cell(Math.min(x, u) - limit, Math.min(y, v) - limit)
        const to = cell(Math.max(x, u) + limit, Math.max(y, v) + limit)
        for (let i = Math.floor(from / 1000000); i <= Math.floor(to / 1000000); i++) {
          for (let j = from % 1000000; j <= to % 1000000; j++) {
            const id = i * 1000000 + j
            if (!index.has(id)) index.set(id, [])
            index.get(id).push(part)
          }
        }
      }
    }
    at = end
  }
  for (const { x, y, dx, dy, d, section } of segments) {
    const samples = Math.ceil(d / 1.4)
    for (let i = 0; i < samples; i++) {
      const px = x + dx * (i + 0.5) / samples, py = y + dy * (i + 0.5) / samples
      const found = new Set()
      for (const r of index.get(cell(px, py))) {
        const line = r.section.e.line
        if (line === section.e.line || found.has(line)) continue
        const t = clamp(((px - r.x) * r.dx + (py - r.y) * r.dy) / (r.d * r.d), 0, 1)
        if (Math.hypot(px - r.x - t * r.dx, py - r.y - t * r.dy) < limit) {
          found.add(line)
          section.overlap.set(line, (section.overlap.get(line) || 0) + d / samples)
        }
      }
    }
  }
  const candidates = []
  for (const { e, length, overlap } of sections)
    for (const [line, pixels] of overlap)
      if (pixels >= 10 && pixels >= 0.88 * length)
        candidates.push([label(e), line.name, Math.round(100 * pixels / length) + '%'])
  console.log({ z, detail, services: net.lines.size, shapes: sections.length, candidates: candidates.length })
  for (const row of candidates) console.log(row.join(' / '))
}
for (const z of zooms) audit(z, false)
for (const key of Object.keys(catalog).filter((k) => k.startsWith('tile'))) {
  urls[key] = URL.createObjectURL(new Blob([bytes(key)]))
  try { await painter.loadTile(key) }
  finally { URL.revokeObjectURL(urls[key]) }
}
for (const z of zooms) audit(z, true)
