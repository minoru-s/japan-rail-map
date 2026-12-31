import { palettes, sections } from './line-colors.js'
import { kintetsu } from './kintetsu.js'

const styles = new Map()
for (const { operator, source, note, lines } of palettes)
  for (const [name, color] of Object.entries(lines))
    styles.set(operator + '/' + name, { color, source, note, sections: [] })
for (const section of sections) styles.get(section.operator + '/' + section.name).sections.push(section)

const symbols = {
  信貴線: 'J',
  御所線: 'P',
  生駒鋼索線: 'Y',
  田原本線: 'I',
  西信貴鋼索線: 'Z',
  道明寺線: 'N',
  長野線: 'O',
}

// Source: https://www.yororailway.co.jp/news/3537/ (station numbering annex).
const yoroNumbers = {
  大垣: 'Y01・I01',
  西大垣: 'Y02',
  美濃青柳: 'Y03',
  友江: 'Y04',
  大外羽: 'Y05',
  烏江: 'Y06',
  美濃高田: 'Y07',
  養老: 'Y08',
  美濃津屋: 'Y09',
  駒野: 'Y10',
  美濃山崎: 'Y11',
  石津: 'Y12',
  美濃松山: 'Y13',
  多度: 'Y14',
  下野代: 'Y15',
  下深谷: 'Y16',
  播磨: 'Y17',
  桑名: 'Y18',
  室: 'I02',
  北大垣: 'I03',
  東赤坂: 'I04',
  広神戸: 'I05',
  北神戸: 'I06',
  池野: 'I07',
  北池野: 'I08',
  美濃本郷: 'I09',
  揖斐: 'I10',
}

// Stations shared with the Sky Access service keep their HS numbers.
const naritaNumbers = {
  京成高砂: 'KS10',
  新柴又: 'HS01',
  矢切: 'HS02',
  北国分: 'HS03',
  秋山: 'HS04',
  東松戸: 'HS05',
  松飛台: 'HS06',
  大町: 'HS07',
  新鎌ヶ谷: 'HS08',
  西白井: 'HS09',
  白井: 'HS10',
  小室: 'HS11',
  千葉ニュータウン中央: 'HS12',
  印旛日本医大: 'HS14',
  印西牧の原: 'HS13',
  成田湯川: 'KS43',
  空港第2ビル: 'KS41',
  成田空港: 'KS42',
}

export function applyBranding(line, stations, routes) {
  const name = line.operator === '大阪市高速電気軌道' ? line.name.normalize('NFKC') : line.name
  const style =
    styles.get(line.operator + '/' + name) || styles.get(line.operator + '/' + passengerName(line))
  if (line.operator === '大阪市高速電気軌道' && name === '8号線(今里筋線)') line.code ??= 'I'
  if (
    (line.operator === '北総鉄道' && name === '北総線') ||
    (line.operator === '京成電鉄' && name === '成田空港線')
  ) {
    line.code = name === '北総線' ? 'HS' : 'KS'
    line.numbers ??= {}
    for (const id of line.stations) {
      const number = naritaNumbers[stations.get(id).name]
      if (number) line.numbers[id] = number
    }
  }
  if (!style) return
  line.color = style.color
  line.brand = { source: style.source, note: style.note, sections: [] }
  if (line.operator === '近畿日本鉄道') {
    line.code ??= symbols[name]
    line.solidBadge = true
    line.numbers ??= {}
    for (const id of line.stations) {
      const station = stations.get(id)
      const info = kintetsu[line.code]?.[station.name]
      if (!info) continue
      line.numbers[id] = info[0]
      station.kintetsuPage = info[1]
    }
  }
  if (line.operator === '養老鉄道' && name === '養老線') {
    line.code = 'Y'
    line.solidBadge = true
    line.numbers ??= {}
    for (const id of line.stations) {
      const number = yoroNumbers[stations.get(id).name]
      if (number) line.numbers[id] = number
    }
  }
  for (const section of style.sections) {
    // Historical packs can have different stops and connections. Only override
    // when both names and the path are unambiguous. Keep parallel shapes together.
    const byName = (name) => line.stations.filter((id) => stations.get(id).name === name)
    const from = byName(section.from),
      to = byName(section.to)
    if (from.length !== 1 || to.length !== 1) continue
    const paths = routes(line, from[0], to[0], 2)
    if (paths.length !== 1) continue
    const keys = new Set(paths[0])
    for (const e of line.edges)
      if (keys.has(e.key)) {
        e.color = section.color
        if (section.code) e.code = section.code
      }
    line.brand.sections.push(section)
  }
}

// Use the local sign inside a section. At the boundary show the main symbol.
export function stationStyle(line, id) {
  if (!id || !line.brand?.sections.length) return line
  const edges = line.adj.get(id) || []
  const first = edges[0]
  if (!first?.color || edges.some((e) => e.color !== first.color || e.code !== first.code)) return line
  return { color: first.color, code: first.code || line.code }
}

// The source combines line numbers and passenger names in several formats.
// Keep numbered passenger services such as 千葉都市モノレール 1号線 intact.
const subways = new Set(['名古屋市', '大阪市高速電気軌道', '福岡市', '東京都', '東京地下鉄'])
function passengerName({ operator, name }) {
  if (subways.has(operator) && /^\d+号線./.test(name))
    return name
      .normalize('NFKC')
      .replace(/^\d+号線/, '')
      .replace(/^\((.+)\)$/, '$1')
  if (operator === '横浜市') {
    if (name === '1号線' || name === '3号線') return 'ブルーライン'
    if (name === '4号線') return 'グリーンライン'
  }
  if (operator === '京成電鉄' && name === '成田空港線') return '成田スカイアクセス線'
  if (operator === '名古屋ガイドウェイバス' && name === 'ガイドウェイバス志段味線')
    return 'ゆとりーとライン'
  if (operator === '広島高速交通' && name === '広島新交通1号線') return 'アストラムライン'
  return name
}

// Join only known through services. Keep the original edge keys and tile
// indices so old ride records and downloaded detail packs continue to work.
export function passengerLines(sources) {
  const lines = new Map()
  for (const source of sources) {
    const name = passengerName(source)
    lines.set(source.id, name === source.name ? source : { ...source, name, formal: source.name })
  }
  function join(operator, first, second, loop) {
    const part = (name) => sources.find((l) => l.operator === operator && l.name === name)
    const a = part(first),
      b = part(second)
    if (!a || !b) return
    const tail = loop ? [...b.stations].reverse() : b.stations
    if (a.stations.at(-1) !== tail[0] || (loop && a.stations[0] !== tail.at(-1))) return
    const adj = new Map(a.adj)
    for (const [id, edges] of b.adj) adj.set(id, [...(adj.get(id) || []), ...edges])
    lines.set(a.id, {
      ...lines.get(a.id),
      formal: first + '・' + second,
      stations: [...new Set([...a.stations, ...tail])],
      adj,
      edges: [...a.edges, ...b.edges],
      keys: [...a.keys, ...b.keys],
      continuation: { id: b.id, offset: a.edges.length },
    })
    lines.delete(b.id)
  }
  // https://map.kotsu.city.nagoya.jp/rp/subway/
  join('名古屋市', '2号線名城線', '4号線名城線', true)
  // Before 2025 the atlas still split the Blue Line at 関内.
  join('横浜市', '1号線', '3号線', false)
  return lines
}
