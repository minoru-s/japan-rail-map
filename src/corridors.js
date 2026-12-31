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

// Keep the edge keys used by saved rides and the original array offsets
// used by offline detail tiles, even where passenger and legal lines differ.
export function connectGuides(lines, edges) {
  function combine(id, parts) {
    const main = lines.get(id)
    const sources = parts.map(([key]) => lines.get(key))
    if (!main || sources.some((l) => !l || l.operator !== main.operator)) return
    const line = {
      ...main,
      adj: new Map(),
      edges: [...main.edges],
      stations: [],
      keys: [],
      continuations: [],
      numbers: {},
      links: {},
      formal: [...new Set(sources.map((l) => l.atlasName))].join('・'),
    }
    for (const [i, l] of sources.entries()) {
      const rev = parts[i][1]
      line.stations.push(...(rev ? [...l.stations].reverse() : l.stations))
      line.keys.push(...(rev ? [...l.keys].reverse() : l.keys))
      Object.assign(line.numbers, l.numbers)
      Object.assign(line.links, l.links)
      for (const [sid, list] of l.adj) line.adj.set(sid, [...(line.adj.get(sid) || []), ...list])
      if (l !== main) {
        line.continuations.push({ id: l.id, offset: line.edges.length })
        line.edges.push(...l.edges)
        lines.delete(l.id)
      }
    }
    line.stations = [...new Set(line.stations)]
    lines.set(id, line)
    return line
  }
  // 三陸鉄道 盛〜釜石〜宮古〜久慈 and 万葉線 高岡駅〜六渡寺〜越ノ潟
  combine('l258fa3f0', [['lfb38716f'], ['l258fa3f0'], ['l66379019']])
  combine('l732999af', [['l732999af'], ['l80327a1c', true]])

  // Make an interval from real but previously unassigned approach tracks.
  // A prefix (when present) is the section up to the junction from the
  // detailed atlas; the neighbouring line continues past the junction.
  function bridge(line, a, b, via, prefix) {
    const paths = via.map(([id, i, rev]) => {
      const offset = line.continuations?.find((x) => x.id === id)?.offset || 0
      return [line.edges[offset + i], rev]
    })
    if (!paths.every(([e]) => e && !e.key)) throw Error('Station approach changed: ' + line.id)
    for (const [e] of paths) e.replaced = true
    const path = [...(prefix || []), ...joinPaths(paths.map(([e, rev]) => [e.path, rev]))]
    const key = line.id + ':' + [a, b].sort().join('/')
    const e = { a, b, key, via, prefix, path, index: line.edges.length }
    line.keys.unshift(key)
    line.edges.push(e)
    edges.set(key, e)
    for (const id of [a, b]) line.adj.set(id, [...(line.adj.get(id) || []), e])
  }
  const sangi = combine('ld45edee8', [['l7909fd98'], ['ld45edee8']])
  if (sangi) {
    bridge(sangi, 's5982', 's5906', [
      ['l7909fd98', 2, false],
      ['l7909fd98', 1, true],
      ['l7909fd98', 0, true],
      ['ld45edee8', 13, true],
      ['ld45edee8', 14, true],
    ])
    sangi.pivot = 's5906'
  }

  const inuyama = lines.get('lb5aaf0c8')
  if (inuyama && inuyama.stations[0] === 's5344') {
    const l = {
      ...inuyama,
      stations: ['s5393', ...inuyama.stations],
      adj: new Map(inuyama.adj),
      keys: [...inuyama.keys],
      edges: [...inuyama.edges],
    }
    // 東枇杷島–枇杷島分岐点: first part of 名古屋本線 detail tile edge 37.
    bridge(
      l,
      's5393',
      's5344',
      [
        [l.id, 19, true],
        [l.id, 17, true],
        [l.id, 20, true],
      ],
      [
        136.87032, 35.18994, 136.87076, 35.19091, 136.87098, 35.19163, 136.871, 35.19195, 136.87089,
        35.19253, 136.87064, 35.19294, 136.86959, 35.19372,
      ],
    )
    // The other arm leads back toward 西枇杷島, not a passenger stop on this service.
    l.edges[18].replaced = true
    lines.set(l.id, l)
  }
}

export function throughServices(lines, stations, edges, current = false) {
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
      const e = {
        a,
        b,
        key,
        path: joinPaths(parts),
        via,
        index: original.edges.length + extra.length,
      }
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
  extend(
    'l9bed9bc9',
    'l38e6e5e3',
    local('s4245', 's4261', 's4287', 's4297', 's4322', 's4351'),
    false,
  )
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
  if (!current) return
  function supplement(target, donor, ids, before) {
    const line = extend(target, donor, local(...ids), before)
    if (!line) return
    line.sharedApproach = before ? ids.slice(0, -1) : ids.slice(1)
    for (const id of ids) {
      const source = lines.get(donor)
      if (source.numbers[id]) line.numbers[id] ??= source.numbers[id]
      if (source.links[id]) line.links[id] ??= source.links[id]
    }
    return line
  }
  const takarazuka = supplement('jr-takarazuka', 'jr-kobe', ['s7068', 's7009', 's6918'], true)
  if (takarazuka) Object.assign(takarazuka.numbers, { s7068: 'JR-G47', s7009: 'JR-G48' })
  // Meitetsu's station lists include the shared approaches to the terminals.
  supplement('lb5aaf0c8', 'lc1ebe155', ['s5457', 's5407', 's5393'], true)
  supplement('l9721c360', 'lb5aaf0c8', ['s4888', 's4859', 's4838'], true)
  supplement('le28c1a8e', 'lbd774ec3', ['s5698', 's5733'], false)

  // Both approaches to 岸里玉出 belong to the 高野線 group. Preserve the
  // 汐見橋 branch and the original ride keys on the 南海線 through tracks.
  const koya = lines.get('l5af6b9d7'),
    nankai = lines.get('l16227e20')
  if (koya?.stations[5] === 's7517' && nankai?.stations[5] === 's7517') {
    const approach = nankai.stations.slice(0, 6)
    lines.set(koya.id, { ...koya, stations: koya.stations.slice(5) })
    const joined = supplement(koya.id, nankai.id, approach, true)
    if (!joined) return lines.set(koya.id, koya)
    joined.branchAt = joined.stations.length
    joined.stations.push(...koya.stations.slice(0, 5))
    for (const id of ['s7402', 's7452']) {
      nankai.stations = nankai.stations.filter((s) => s !== id)
      delete nankai.numbers[id]
      delete nankai.links[id]
    }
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
  if (lines.has('jr-takarazuka')) pair('jr-kobe', 'jr-takarazuka', 's7068', 's7009', 's6918')
  if (lines.get('l5af6b9d7')?.branchAt)
    pair('l16227e20', 'l5af6b9d7', 's7356', 's7402', 's7423', 's7452', 's7483', 's7517')
  if (lines.get('lb5aaf0c8')?.pivot) {
    pair('lc1ebe155', 'lb5aaf0c8', 's5457', 's5407', 's5393')
    pair('lb5aaf0c8', 'l9721c360', 's4888', 's4859', 's4838')
    pair('le28c1a8e', 'lbd774ec3', 's5698', 's5733')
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
