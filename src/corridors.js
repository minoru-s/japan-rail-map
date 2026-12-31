// Indexes in detail packs refer to the source lines. Append new shapes,
// never insert them into the source arrays or reuse another service's key.
export function joinPaths(parts) {
  const path = []
  for (const [p, reverse] of parts) {
    for (let j = 0; j < p.length; j += 2) {
      const i = reverse ? p.length - 2 - j : j
      if (path.at(-2) !== p[i] || path.at(-1) !== p[i + 1]) path.push(p[i], p[i + 1])
    }
  }
  return path
}

export function throughServices(lines, stations, edges) {
  // A group is one passenger interval. Interior IDs provide geometry only.
  // Use the same operator's published distances on the same physical section.
  function extend(target, donor, groups, before, duplicate) {
    const original = lines.get(target),
      source = lines.get(donor)
    if (!original || !source || original.operator !== source.operator) return
    const pivot = before ? original.stations[0] : original.stations.at(-1)
    if (pivot !== (before ? groups.at(-1).at(-1) : groups[0][0])) return
    const extra = []
    for (const group of groups) {
      const a = group[0],
        b = group.at(-1)
      const key = target + ':' + [a, b].sort().join('/')
      if (edges.has(key) || !stations.has(a) || !stations.has(b)) return
      const via = [],
        parts = []
      let distance = 0
      for (let i = 1; i < group.length; i++) {
        const from = group[i - 1],
          to = group[i]
        const choices = source.edges.filter(
          (e) => (e.a === from && e.b === to) || (e.b === from && e.a === to),
        )
        const shape = choices[duplicate?.[from] ?? 0]
        if (!shape) return
        const reverse = shape.a !== from
        via.push([donor, shape.index, reverse])
        parts.push([shape.path, reverse])
        const km = edges.get(shape.key)?.km
        distance += km ? Math.round(km * 10) : NaN
      }
      const e = { a, b, key, path: joinPaths(parts), via, index: original.edges.length + extra.length }
      if (distance > 0) e.km = distance / 10
      extra.push(e)
    }
    const ids = extra.map((e) => (before ? e.a : e.b))
    const combine = (a, b) => (before ? [...b, ...a] : [...a, ...b])
    const line = {
      ...original,
      stations: combine(original.stations, ids),
      edges: [...original.edges, ...extra],
      keys: combine(
        original.keys,
        extra.map((e) => e.key),
      ),
      adj: new Map(original.adj),
      pivot,
    }
    for (const e of extra) {
      edges.set(e.key, e)
      for (const id of [e.a, e.b]) line.adj.set(id, [...(line.adj.get(id) || []), e])
    }
    lines.set(target, line)
    return line
  }
  function local(...ids) {
    return ids.slice(1).map((to, i) => [ids[i], to])
  }

  // 京都線 大阪梅田–十三 (no platform at 中津).
  extend('lea2e37fa', 'lfa969916', [['s7048', 's7026', 's6967']], true)
  // 東急 田園調布–日吉 and 二子玉川–溝の口 (OM15–OM16).
  extend('l9bed9bc9', 'l38e6e5e3', local('s4245', 's4261', 's4287', 's4297', 's4322', 's4351'), false)
  extend('l4f6f1470', 'lb3ba4d30', [['s4177', 's4198', 's4230', 's4238']], false)
  // 近鉄奈良線 A03–A06 uses the underground approach to 上本町.
  extend('l2c6e30d7', 'l7833e499', local('s7323', 's7330', 's7342', 's7347'), true, { s7323: 1 })
  // 千葉都市モノレール 2号線 runs through to 千葉みなと.
  extend('l85c77733', 'lb42f6dae', local('s4173', 's4203', 's4201'), false)
  const f = extend(
    'l9cb0b99d',
    'l7c1e95f5',
    local('s3123', 's3163', 's3186', 's3228', 's3261', 's3294'),
    true,
  )
  if (f) {
    f.numbers = { ...f.numbers }
    f.stations.slice(0, 5).forEach((id, i) => (f.numbers[id] = 'F0' + (i + 1)))
  }
}

// Signed offsets in stroke widths. Orient by the requested station order,
// never by latitude, viewport direction or the order of lines in the pack.
export function separateServices(lines) {
  const changed = new Set()
  function track(id, offset, ...stops) {
    const l = lines.get(id)
    if (!l) return
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i]
      for (const e of l.edges) {
        if (e.a === a && e.b === b) e.offset = offset
        else if (e.b === a && e.a === b) e.offset = -offset
        else continue
        changed.add(e)
      }
    }
  }
  function pair(one, two, ...ids) {
    track(one, -0.62, ...ids)
    track(two, 0.62, ...ids)
  }
  // 名城線 and the elevated ゆとりーとライン have separate 矢田 stops.
  track('l9ce3ae91', -0.72, 's5387', 's5392', 's5397')
  track('lca036c68', 0.72, 's5387', 's5389', 's5397')
  // Keep the bypass on the outside so the 中津 transfer marker spans only
  // 神戸線 and 宝塚線. The services run north-west from 大阪梅田.
  track('lf89cef35', -1.04, 's7048', 's7026', 's6967')
  track('lea2e37fa', 1.32, 's7048', 's6967')
  // 北総線 and 成田スカイアクセス線 have different intermediate stops.
  track(
    'l194f63be',
    0.7,
    's3248',
    's3244',
    's3229',
    's3213',
    's3206',
    's3187',
    's3169',
    's3170',
    's3146',
    's3137',
    's3135',
    's3129',
    's3090',
    's3083',
    's3125',
  )
  track('l4c271322', -0.7, 's3248', 's3187', 's3146', 's3090', 's3125')
  // JR and both 京成 services into 成田空港.
  track('l4c271322', -1.18, 's3173', 's3203')
  track('l8727ab1e', 1.18, 's3173', 's3203')
  pair('lb6303e02', 'l33d741b1', 's4072', 's4044', 's4025') // 目黒–白金高輪
  pair(
    'l7c1e95f5',
    'l9cb0b99d',
    's3123',
    's3163',
    's3186',
    's3228',
    's3261',
    's3294',
    's3324',
    's3361',
    's3390',
  )
  pair('l38e6e5e3', 'l9bed9bc9', 's4245', 's4261', 's4287', 's4297', 's4322', 's4351')
  track('lb3ba4d30', 0.7, 's4177', 's4198', 's4230', 's4238')
  track('l4f6f1470', -0.7, 's4177', 's4238')
  pair('l2c6e30d7', 'l7833e499', 's7323', 's7330', 's7342', 's7347')
  pair('lb42f6dae', 'l85c77733', 's4201', 's4203', 's4173')
  pair('l00b061a7', 'l429a1854', 's7996', 's7958') // 関西空港
  pair('l56a286b5', 'l8ff4e50e', 's7128', 's7162') // 鴫野–放出
  pair('l741d53ba', 'l4ebf536b', 's7455', 's7263') // 清音–総社
  pair('l24ec7218', 'l693ba98f', 's1669', 's1649') // 七尾–和倉温泉
  pair('l05847a32', 'l1db6380c', 's7241', 's7216') // 新開地–高速神戸
  pair('lb57ddd6b', 'l9b5590d8', 's6996', 's6981') // 大物–尼崎
  track('l541fd18b', 0.68, 's6786', 's6724', 's6707', 's6645') // 飯田線
  track('lc1ebe155', -0.68, 's6786', 's6614') // 名鉄名古屋本線
  track('jr-jb', -0.55, 's3654', 's3639')
  track('jr-jo-rapid', 0.55, 's3668', 's3639')
  track('jr-jk', -0.55, 's3236', 's3210', 's3155')
  track('jr-ju', 0.55, 's3278', 's3155')
  track('jr-jt', -1.1, 's4432', 's4633')
  track('jr-jk', -1.1, 's4633', 's4596', 's4562', 's4496')
  // Long stretches with one stop pattern nearly covered by the other.
  track('l66a6c3d8', 1.18, 's2231', 's2239') // 赤城–桐生球場前
  track('l5500e57c', -1.18, 's9330', 's9316') // 本牟田部–山本
  track('l9d1c92de', 1.18, 's8959', 's8950') // 田川伊田–上伊田
  track('lf336ba54', -1.18, 's2447', 's2426') // 北藤岡–倉賀野
  track('l69ea1799', 1.18, 's1024', 's1004') // 南新庄–新庄
  track('lc021e065', -1.18, 's9226', 's9033') // 博多南–博多
  track('la4f3b2c9', 1.28, 's3166', 's3189') // 京成成田–東成田
  track('l63207458', 1.18, 's9916', 's9914') // 人吉温泉–相良藩願成寺
  track('l92036697', -1.18, 's2255', 's2261') // 桐生–下新田
  track('l5368a24e', -1.18, 's9278', 's9284') // 唐津–和多田
  track('l5f0f71f1', -1.18, 's367', 's364') // 苫小牧–沼ノ端
  track('l1541e95b', -1.18, 's4923', 's4897') // 大垣–東大垣
  track('leb1386dc', 1.18, 's6935', 's6918') // 加島–尼崎
  // Terminal trimming increases the common share of these approaches.
  track('ld05e854d', -1.18, 's4351', 's10165') // 日吉–新綱島
  track('lcbe2a0e5', -1.18, 's2506', 's2501') // 松本–北松本
  track('ledf95dc1', -1.18, 's9533', 's9543') // 三代橋–有田
  track('l118272dd', -1.18, 's9759', 's9761') // 辛島町–西辛島町
  track('lef99ed34', 1.18, 's1373', 's1355') // 福島–卸町
  // Return to the unshifted path at the end of a parallel section.
  for (const e of changed) {
    const merge = (id) => !e.line.adj.get(id).some((other) => other.key !== e.key && other.offset)
    e.taper = (merge(e.a) ? 1 : 0) | (merge(e.b) ? 2 : 0)
  }
}
