import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { network, routes } from '../src/model.js'
import { stationStyle } from '../src/branding.js'
import { palettes, sections } from '../src/line-colors.js'
import { paintData } from '../src/painter.js'

const catalog = JSON.parse(readFileSync('packs/catalog.json'))
const atlas = JSON.parse(gunzipSync(readFileSync('packs/' + catalog.atlas.url)))
const net = network(atlas)
const findLine = (op, name) => atlas.lines.find((l) => l.operator === op && l.name === name)
const stationId = (line, name) => line.stations.find((id) => net.stations.get(id).name === name)

test('路線色の参照元、事業者・路線名の一意性、現行データとの対応', () => {
  const seen = new Set()
  for (const { operator, source, lines, note } of palettes) {
    assert.equal(new URL(source).protocol, 'https:')
    assert.ok(note)
    for (const [name, color] of Object.entries(lines)) {
      assert.match(color, /^#[0-9a-f]{6}$/i)
      const line = findLine(operator, name)
      assert.equal(line?.color, color, operator + name)
      assert.ok(!seen.has(line.id))
      seen.add(line.id)
    }
  }
  assert.equal(atlas.lines.filter((l) => l.brand).length, seen.size)
})

test('区間色は重複線形を含む実際の駅間だけに適用し、描画用にも引き継ぐ', () => {
  const data = paintData(net)
  const keys = new Set()
  for (const section of sections) {
    assert.match(section.color, /^#[0-9a-f]{6}$/i)
    const line = findLine(section.operator, section.name)
    assert.ok(line.brand.sections.includes(section))
    const path = routes(line, stationId(line, section.from), stationId(line, section.to), 2)
    assert.equal(path.length, 1)
    for (const k of path[0]) {
      assert.ok(!keys.has(k), k)
      keys.add(k)
      assert.equal(net.edges.get(k).color, section.color)
    }
  }
  let offsets = 0
  for (const l of data.lines) {
    const source = net.lines.get(l.id)
    for (const [i, e] of l.edges.entries()) {
      assert.equal(e.color, keys.has(e.key) ? net.edges.get(e.key).color : undefined)
      assert.equal(e.offset, source.edges[i].offset)
      if (e.offset) offsets++
    }
  }
  assert.ok(offsets > 0)
  const mikawa = findLine('名古屋鉄道', '三河線')
  assert.equal(stationStyle(mikawa, stationId(mikawa, '碧南')).code, 'MU')
  assert.equal(stationStyle(mikawa, stationId(mikawa, '猿投')).code, 'MY')
})

test('近鉄の線色・駅番号・駅情報を路線記号ごとに照合する', () => {
  const k = (name) => findLine('近畿日本鉄道', name)
  for (const name of ['名古屋線', '湯の山線', '鈴鹿線']) assert.equal(k(name).color, '#1b3db0')
  assert.equal(k('大阪線').color, '#2e89d9')
  assert.equal(k('山田線').color, '#00b1bb')
  for (const l of atlas.lines.filter((l) => l.operator === '近畿日本鉄道')) {
    assert.ok(l.solidBadge)
    for (const id of l.stations) {
      assert.match(l.numbers[id], new RegExp('^' + l.code + '[0-9]{2}$'))
      assert.match(net.stations.get(id).kintetsuPage, /^[0-9]{5}$/)
    }
  }
  assert.equal(k('名古屋線').numbers[stationId(k('名古屋線'), '津')], 'E39')
  const junction = stationId(k('名古屋線'), '伊勢中川')
  assert.deepEqual(
    ['大阪線', '名古屋線', '山田線'].map((name) => k(name).numbers[junction]),
    ['D61', 'E61', 'M61'],
  )
})

test('養老線の大垣を境に記号と線色が切り替わり、他社の同名路線には波及しない', () => {
  const yoro = findLine('養老鉄道', '養老線')
  const local = (name) => stationStyle(yoro, stationId(yoro, name))
  assert.equal(local('桑名').color, '#4d93d9')
  assert.equal(local('揖斐').color, '#ff0066')
  assert.equal(local('揖斐').code, 'I')
  assert.equal(yoro.numbers[stationId(yoro, '大垣')], 'Y01・I01')
  const other = {
    id: 'other',
    operator: '試験鉄道',
    name: '養老線',
    color: '#123456',
    stations: [],
    edges: [],
  }
  network({ stations: [], lines: [other] })
  assert.equal(other.color, '#123456')
  assert.equal(other.brand, undefined)
})
