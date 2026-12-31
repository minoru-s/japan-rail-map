import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { regions, catalogFiles } from '../src/assets.js'
import { km } from './km.mjs'
const out = 'dist/',
  src = 'public/data/'
const read = (name) => JSON.parse(fs.readFileSync(src + name + '.json', 'utf8'))
const exists = (name) => fs.existsSync(src + name + '.json')
const hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 12)
const stringify = JSON.stringify
fs.rmSync(out, { force: true, recursive: true })
fs.mkdirSync(out + 'data', { recursive: true })
for (const p of [
  'src',
  'index.html',
  'icon-192.png',
  'icon-192-dark.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'favicon.png',
  'favicon-dark.png',
  'manifest.webmanifest',
])
  fs.cpSync(p, out + p, { recursive: true })
let files
if (!process.argv.includes('--refresh')) {
  files = JSON.parse(fs.readFileSync('packs/catalog.json', 'utf8'))
  for (const f of Object.values(files)) {
    if (!/^data\/[a-z0-9_]+\.[a-f0-9]{12}\.bin$/.test(f.url)) throw Error('Invalid pack name: ' + f.url)
    const bytes = fs.readFileSync('packs/' + f.url)
    if (bytes.length !== f.bytes || hash(bytes) !== f.url.split('.')[1])
      throw Error('Invalid pack: ' + f.url)
    fs.writeFileSync(out + f.url, bytes)
  }
  fs.copyFileSync('packs/catalog.json', out + 'catalog.json')
} else {
  for (const name of [
    'network',
    'prefs',
    'base',
    'readings',
    ...[2020, 2021, 2022, 2023, 2024].flatMap((y) => ['rail-' + y, 'diff-' + y]),
  ]) {
    if (!exists(name)) throw Error('Missing ' + src + name + '.json. See docs/DATA.md')
  }
  const data = read('network'),
    prefs = exists('prefs') ? read('prefs') : {},
    base = read('base')
  const readings = exists('readings') ? read('readings') : {}
  const texts = {
    銀座線: ['G', '#ef8714'],
    丸ノ内線: ['M', '#e93636'],
    日比谷線: ['H', '#8a9aa5'],
    東西線: ['T', '#00a6d0'],
    千代田線: ['C', '#04a681'],
    有楽町線: ['Y', '#c7a440'],
    半蔵門線: ['Z', '#8575c9'],
    南北線: ['N', '#08a597'],
    副都心線: ['F', '#995e3b'],
    浅草線: ['A', '#e9596d'],
    三田線: ['I', '#138ec7'],
    新宿線: ['S', '#78b835'],
    大江戸線: ['E', '#b6286e'],
  }
  function enhance(d) {
    for (const s of d.stations) {
      s.pref = prefs[s.id] || ''
      s.en ||= readings[s.id]?.en
      s.kana = readings[s.id]?.kana
    }
    for (const l of d.lines) {
      if (['東京地下鉄', '東京都'].includes(l.operator)) {
        l.formal ??= l.name
        l.name = l.name.replace(/^\d+号線/, '')
        const sty = texts[l.name.replace('分岐線', '')]
        if (sty) [l.code, l.color] = sty
      }
    }
  }
  enhance(data)
  km(data)
  files = {}
  function pack(key, d, group) {
    const bin = gzipSync(stringify(d), { level: 8 })
    const url = 'data/' + key + '.' + hash(bin) + '.bin'
    fs.writeFileSync(out + url, bin)
    files[key] = { url, bytes: bin.length, group }
  }
  // Keep a lightweight overview and station search in memory. Request detailed geometry
  // only for the visible grid. Tile names cover 2 degrees longitude by 2 degrees latitude.
  const chunks = {},
    grid = (x, y) => Math.floor(x / 2) + '_' + Math.floor(y / 2)
  for (const l of data.lines)
    for (const [i, e] of l.edges.entries()) {
      const tiles = new Set(),
        reduced = [],
        p = e.path
      for (let j = 0; j < p.length; j += 2) {
        tiles.add(grid(p[j], p[j + 1]))
        if (
          !j ||
          j + 2 === p.length ||
          Math.hypot(p[j] - reduced.at(-2), p[j + 1] - reduced.at(-1)) > 0.012
        )
          reduced.push(+p[j].toFixed(4), +p[j + 1].toFixed(4))
      }
      for (const key of tiles) (chunks[key] ??= []).push([l.id, i, p])
      e.path = reduced
    }
  pack('atlas', data, 'map')
  for (const [key, d] of Object.entries(chunks)) pack('tile' + key, d, 'map')
  pack('base', base, 'map')
  for (let y = 2020; y < 2025; y++)
    if (exists('rail-' + y)) {
      const h = read('rail-' + y)
      pack('y' + y, { ...h, diff: exists('diff-' + y) ? read('diff-' + y).paths : [] }, 'history')
    }
  fs.writeFileSync(out + 'catalog.json', stringify(files))

  fs.mkdirSync('packs', { recursive: true })
  fs.cpSync(out + 'data', 'packs/data', { recursive: true })
  fs.copyFileSync(out + 'catalog.json', 'packs/catalog.json')
  for (const name of fs.readdirSync('packs/data')) {
    if (/^[a-z0-9_]+\.[a-f0-9]{12}\.bin$/.test(name) && !fs.existsSync(out + 'data/' + name))
      fs.unlinkSync('packs/data/' + name)
  }
  console.log('refreshed', data.lines.length, 'lines', data.stations.length, 'stations')
}
fs.writeFileSync(
  out + 'sources.txt',
  fs
    .readdirSync('docs')
    .filter((f) => f.endsWith('.md') && f !== 'SPEC.md')
    .map((f) => fs.readFileSync('docs/' + f, 'utf8'))
    .join('\n\n'),
)
const shell = fs
  .readdirSync(out, { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => !f.startsWith('data/') && fs.statSync(out + f).isFile())
// The same beta version can have several data-only or display-only releases.
const release = {
  schema: 1,
  version: JSON.parse(fs.readFileSync('package.json', 'utf8')).version,
  // Include loader-only fixes, including multiple builds on the same day.
  workerHash: hash(fs.readFileSync('scripts/sw.js')),
  files: Object.fromEntries(shell.sort().map((path) => {
    const body = fs.readFileSync(out + path)
    const file = { hash: createHash('sha256').update(body).digest('hex'), bytes: body.length }
    // Preview hosting can insert its own tags outside the app's markup.
    if (path === 'index.html') {
      const html = body.toString()
      const content = html.slice(html.indexOf('<canvas'), html.lastIndexOf('src="./src/app.js"></script>'))
      file.uiHash = createHash('sha256').update(content).digest('hex')
    }
    return [path, file]
  })),
  catalog: files,
  groups: {},
}
const keys = new Map(Object.entries(files).map(([key, entry]) => [entry, key]))
for (const group of ['map', 'history', ...Object.keys(regions)])
  release.groups[group] = catalogFiles(group, files).map((f) => keys.get(f))
const version = hash(stringify(release))
fs.writeFileSync(out + 'release.json', stringify({ ...release, id: version }))
fs.copyFileSync('scripts/sw.js', out + 'sw.js')
for (const g of ['map', 'history'])
  console.log(
    g,
    Object.values(files)
      .filter((f) => f.group === g)
      .reduce((s, f) => s + f.bytes, 0),
    'bytes',
  )
console.log('build', version)
