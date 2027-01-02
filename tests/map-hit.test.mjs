import test from 'node:test'
import assert from 'node:assert/strict'
import { RailMap } from '../src/map.js'

const a = { id: 'a' }, b = { id: 'b' }
const line = { id: 'L', edges: [] }, other = { id: 'M', edges: [] }
const edge = { line, key: 'a-b' }
const name = [40, 55, 120, 70, a]

test('地図のタップはクリック先が確定してから1回だけパネルを開く', () => {
  const events = []
  const stage = { setPointerCapture() {} }
  const map = {
    stage, canvas: {}, state: { view: { z: 14, a: 0 } },
    world: (x, y) => [x, y], settle() {}, move() {}, notify() {},
    hit: (x, y) => events.push(hit(x, y)),
    zoom: (...args) => events.push(['zoom', ...args]),
  }
  RailMap.prototype.gestures.call(map)
  const stationTap = { pointerId: 1, button: 0, clientX: 90, clientY: 62 }
  const lineTap = { ...stationTap, clientX: 160, clientY: 80 }
  function release(tap) {
    stage.onpointerdown(tap)
    stage.onpointerup({ ...tap, type: 'pointerup' })
  }
  release(stationTap)
  assert.deepEqual(events, []) // no favorite button under the pending click
  stage.onclick()
  stage.onclick()
  assert.deepEqual(events, [['station', a]])
  release(lineTap)
  assert.equal(events.length, 1)
  stage.onclick()
  assert.deepEqual(events[1], ['lines', [line]])
  release(lineTap)
  stage.onclick()
  assert.deepEqual(events[2], ['zoom', 1, 160, 80])

  // Drag, pinch and cancellation must not leave a selectable tap behind.
  stage.onpointerdown(stationTap)
  stage.onpointermove(lineTap)
  stage.onpointerup({ ...lineTap, type: 'pointerup' })
  stage.onclick()
  stage.onpointerdown(stationTap)
  stage.onpointerdown({ ...lineTap, pointerId: 2 })
  stage.onpointerup({ ...lineTap, type: 'pointerup', pointerId: 2 })
  stage.onpointerup({ ...stationTap, type: 'pointerup' })
  stage.onclick()
  release(lineTap) // a pointerup with no click
  stage.onpointerdown(stationTap)
  stage.onpointercancel({ ...stationTap, type: 'pointercancel' })
  stage.onclick()
  assert.equal(events.length, 3)
})

// Use the same packed paths and projected hit boxes as a completed frame.
function hit(x, y, options = {}) {
  const events = []
  const map = {
    w: 200, h: 200, state: {}, labels: [name], stops: [[30, 62, a]],
    geoms: [edge, { line: other, key: 'c-d' }],
    paths: new Float32Array([0, 4, 0, 80, 200, 80]),
    notify: (...args) => events.push(args),
    ...options,
  }
  RailMap.prototype.hit.call(map, x, y)
  assert.equal(events.length, 1)
  return events[0]
}

test('長い駅名の端やそのすぐ下は、路線上でも駅を開く', () => {
  assert.deepEqual(hit(120, 70), ['station', a])
  assert.deepEqual(hit(116, 80), ['station', a])
  assert.deepEqual(hit(126, 78), ['station', a])
  assert.deepEqual(hit(130, 80), ['lines', [line]])
  assert.deepEqual(hit(180, 120), ['empty'])
})

test('駅名のない駅マークも近くでは優先し、離れた線や非表示の駅には干渉しない', () => {
  assert.deepEqual(hit(30, 80, { labels: [] }), ['station', a])
  assert.deepEqual(hit(30, 83, { labels: [] }), ['lines', [line]])
  assert.deepEqual(hit(80, 80, { labels: [] }), ['lines', [line]])
})

test('隣駅の判定範囲が重なっても、近い駅名や直接押した駅マークを選ぶ', () => {
  const next = [40, 83, 120, 98, b]
  for (const labels of [[name, next], [next, name]]) {
    assert.deepEqual(hit(90, 80, { labels }), ['station', b])
    assert.deepEqual(hit(90, 74, { labels }), ['station', a])
    assert.deepEqual(hit(90, 83, { labels }), ['station', b])
  }
  assert.deepEqual(hit(90, 76, { stops: [[90, 76, b]] }), ['station', b])
})

test('路線記号の直接選択と、駅から離れた並走線の候補を維持する', () => {
  const badge = [78, 74, 104, 98, line]
  assert.deepEqual(hit(90, 80, { labels: [badge, name] }), ['line', line])
  const paths = [0, 4, 0, 80, 200, 80, 1, 4, 0, 83, 200, 83]
  assert.deepEqual(hit(90, 80, { paths }), ['station', a])
  assert.deepEqual(hit(160, 80, { paths }), ['lines', [line, other]])
})

test('移動・回転・拡大した描画でも画面上の判定幅を維持する', () => {
  // The old (90, 70) label edge is now at (170, 75), and the line at x=150.
  const transform = { c: 0, s: 2, x: 10, y: -5, scale: 2 }
  assert.deepEqual(hit(160, 75, { transform }), ['station', a])
  assert.deepEqual(hit(158, 75, { transform }), ['lines', [line]])
})

test('乗車区間の編集中は駅名の真上でも区間を選ぶ', () => {
  const state = { edit: true, selected: line }
  assert.deepEqual(hit(80, 69, { state }), ['edge', edge])
})
