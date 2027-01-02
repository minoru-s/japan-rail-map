import { addService } from './split.js'
import { joinPaths } from './corridors.js'

// The KO station numbers and fares are shared, but only 京王新線 has
// platforms at 初台 and 幡ヶ谷. See the two approaches at both endpoints:
// https://www.keio.co.jp/train/station/ko01_shinjuku/
// https://www.keio.co.jp/train/station/ko04_sasazuka/
export function splitKeio(lines, stations, edges, current) {
  const source = lines.get('l5959054b')
  if (!source || lines.has('keio-new')) return
  // The 2020–21 atlases use 笹塚 and a different ID for 笹塚.
  const stops = source.stations.slice(0, 4)
  const names = stops.map((id) => stations.get(id)?.name.normalize('NFKC'))
  if (names.join('/') !== '新宿/初台/幡ヶ谷/笹塚') return
  const [first, bypass, middle, last, ...rest] = source.edges
  const local = [first, middle, last]
  if (
    !local.every((e, i) => e?.a === stops[i] && e.b === stops[i + 1]) ||
    bypass?.a !== stops[0] || bypass.b !== stops[2]
  ) return

  // The source's bypass incorrectly rejoins at 幡ヶ谷. Continue the
  // passenger interval to 笹塚. Keep the original tile slot as an
  // invisible source for the high-resolution geometry.
  const direct = {
    a: first.a,
    b: last.b,
    key: source.id + ':' + [first.a, last.b].sort().join('/'),
    index: source.edges.length,
    via: [bypass, last].map((e) => [source.id, e.index, false]),
    path: joinPaths([[bypass.path, false], [last.path, false]]),
  }
  if (current && local.every((e) => e.km > 0))
    direct.km = local.reduce((sum, e) => sum + Math.round(10 * e.km), 0) / 10
  const original = { path: bypass.path, index: bypass.index, replaced: true }
  edges.delete(bypass.key)
  addService(lines, edges, source, {
    id: source.id,
    stations: [first.a, ...source.stations.slice(3)],
    edges: [direct, original, ...rest],
  })
  addService(lines, edges, source, {
    id: 'keio-new', name: '京王新線', formal: source.name, stations: stops, edges: local,
  })
}

// A legacy journey on the main line also contained the last section of
// 京王新線. A whole-line registration, by contrast, did cover both lines.
export function resolveKeioRide(ride, net) {
  const local = net.lines.get('keio-new')
  if (!local || ride.line !== local.splitFrom || !ride.keys.length) return ride
  const [first, middle, last] = local.keys
  const bypass = 'l5959054b:s3700/s3791'
  let keys = ride.keys
  if (keys.includes(bypass)) {
    const direct = net.lines.get(local.splitFrom).keys[0]
    if (keys.includes(first) && keys.includes(middle) && keys.includes(last))
      keys = keys.map((k) => k === bypass ? direct : k)
    else if (keys.includes(last))
      keys = keys.filter((k) => k !== last).map((k) => k === bypass ? direct : k)
    else if (keys.length === 1)
      keys = ride.from === local.stations[2] ? [middle, first] : [first, middle]
    else if (keys.length === 2 && keys.includes(middle))
      keys = [first]
  }
  if (keys.every((k) => local.keys.includes(k)))
    return { ...ride, keys, line: local.id, name: local.name }
  return keys === ride.keys ? ride : { ...ride, keys }
}
