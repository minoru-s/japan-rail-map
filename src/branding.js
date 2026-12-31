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

export function applyBranding(line, stations, routes) {
  const name =
    line.operator === '東京地下鉄' || line.operator === '東京都'
      ? line.name.replace(/^\d+号線/, '')
      : line.name
  const style = styles.get(line.operator + '/' + name)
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
