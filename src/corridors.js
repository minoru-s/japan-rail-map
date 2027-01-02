// Indexes in detail packs refer to the source lines. Append new shapes,
// never insert them into the source arrays or reuse another service's key.
export function joinPaths(parts) {
  const path = []
  for (const [p, reverse] of parts) {
    // A bypass can run to an intermediate station and back along the
    // same spur in the atlas (京王線 at 幡ヶ谷). Cancel only exact reversals
    // across the join, never a turn within a single source shape.
    let seam = true
    for (let j = 0; j < p.length; j += 2) {
      const i = reverse ? p.length - 2 - j : j
      if (path.at(-2) === p[i] && path.at(-1) === p[i + 1]) continue
      if (seam && path.at(-4) === p[i] && path.at(-3) === p[i + 1]) {
        path.length -= 2
        continue
      }
      seam = false
      path.push(p[i], p[i + 1])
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
  // JJ passes 鶯谷, 綾瀬 and each JL-only platform. Distinct geometry
  // and boarding stops are retained in both directions, even for shared pairs.
  if (lines.has('jr-jl')) {
    track('jr-jj', 1.18, 's3505', 's3417')
    track('jr-jj', 1.18, 's3363', 's3260', 's3136')
    track('jr-jj', 0.83, ...lines.get('jr-jj').stations.slice(5))
    track('jr-jl', -0.83, ...lines.get('jr-jl').stations)
    track('l8bd369d0', -1.18, 's3363', 's3260') // 日比谷線・つくばエクスプレス・JJ
    track('lbba340f7', -0.78, 's3260', 's3214') // 北千住–綾瀬 C18–C19
  }
  if (lines.has('jr-mino-akasaka')) {
    track('laf753565', -1.55, 's4923', 's4914') // 大垣–垂井
    track('laf753565', -1.55, 's4923', 's4934') // 新垂井経由
  }
  if (lines.has('keio-new')) {
    const stops = lines.get('keio-new').stations
    track('l5959054b', 0.77, stops[0], stops.at(-1))
    track('keio-new', -0.77, ...stops)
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
  // Neighbouring platforms can collapse onto the same screen pixels
  // even where the two geographic polylines share no exact vertices.
  track('l437a2686', -1.2, 's251', 's242', 's235') // 狸小路は札幌市電のみ
  track('ld323a781', -0.72, 's255', 's269') // 白石–厚別
  track('lc1e1657c', 0.72, 's255', 's266', 's278') // 平和は千歳線のみ
  track('lda513245', 1.15, 's873', 's868') // 薬師堂–羽後本荘
  track('lfa0b4cb6', 1.18, 's1207', 's1204', 's1200') // 太子堂
  track('lfd0ca16e', 1.18, 's1489', 's1479', 's1458') // 北長岡
  track('l34c2fa25', -1.85, 's1836', 's1827', 's1816', 's1808', 's1801', 's1792', 's1784', 's1777') // 中滑川–新魚津
  track('lfd0ca16e', -1.18, 's2096', 's2074', 's2060') // 今井
  // 新幹線の通過駅が連続する東北本線の並行区間
  track('lfa0b4cb6', 1.18, 's2407', 's2309', 's2277')
  track('lfa0b4cb6', -1.18, 's2225', 's2183')
  track('lfa0b4cb6', 1.18, 's1737', 's1720', 's1705')
  track('lfa0b4cb6', 1.18, 's1334', 's1323')
  track('l76fa7cd5', -1.2, 's2191', 's2177', 's10174', 's2160', 's2139', 's2124', 's2093') // IRいしかわ
  track('ld33ede9c', -1.18, 's2412', 's2397', 's2384') // 東小諸
  track('l9516a7cc', -1.18, 's2677', 's2685', 's2688') // 新福井
  track('lffed8dd9', -1.18, 's3917', 's3906', 's3867') // 善光寺–甲府
  // 東京メトロ・都営・横浜市営
  pair('l39ddf77f', 'l0ae5448c', 's3657', 's3651') // 九段下–神保町
  pair('l556092c1', 'l0758bd66', 's4380', 's4353') // センター南–センター北
  track('lf2c39f4f', 0.7, 's3922', 's3883', 's3834', 's3812', 's3788') // 外苑前は銀座線のみ
  track('l0ae5448c', -0.7, 's3922', 's3883', 's3812', 's3782')
  track('l1363aa81', -0.65, 's3529', 's3595') // 春日–飯田橋
  track('lb6303e02', -0.65, 's3595', 's3542') // 飯田橋–後楽園（逆向き）
  track('l33d741b1', -1.18, 's3802', 's3719') // 二重橋前
  track('l689e4c18', -1.18, 's3443', 's3468', 's3490') // 鬼子母神前
  track('l1363aa81', 1.7, 's3743', 's3775') // 代々木–国立競技場
  track('l94fdc186', 1.18, 's3837', 's3847') // 代々木八幡–代々木上原
  // 大宮・池袋・新宿・幕張・横浜
  track('jr-ja', 1.18, 's3155', 's3130', 's3107', 's3072', 's3052', 's3044', 's3006', 's2995', 's2975', 's2951', 's2938', 's2914')
  track('l62b20aef', -1.18, 's2914', 's2881', 's2857', 's2844', 's2835', 's2824', 's2812', 's2802', 's2787', 's2770', 's2756', 's2747', 's2742')
  track('la936b6c6', 1.18, 's2914', 's2887', 's2876')
  track('l94ca2a68', -1.22, 's3390', 's3315')
  track('leb6c8e72', 1.72, 's3648', 's3508')
  track('l3a75c9ae', 1.75, 's3814', 's3913')
  track('jr-jo', -3, 's4297', 's4235', 's4095', 's3872') // 武蔵小杉–新橋
  track('jr-jt', -1.82, 's3766', 's3872') // 有楽町は通過
  track('l6b423752', -2.4, 's3766', 's4095') // 東海道新幹線は東海道線の海側
  track('lf809daa9', -2, 's3064', 's3043') // 馬橋–幸谷は常磐線各駅停車の外側
  track('la99a0b95', 1.9, 's3164', 's3146') // 松戸線は北総・スカイアクセスの外側
  // 京急はJR各線の海側、相鉄は山側。
  track('l3f7defcb', -2.25, 's4506', 's4520', 's4538', 's4560', 's4569', 's4579', 's4598', 's4612', 's4633')
  track('l11c3027d', 1.7, 's4633', 's4653', 's4669', 's4668')
  // 東海・近畿
  track('laf753565', 1.18, 's6746', 's6823', 's6867') // 愛野
  track('laf753565', -1.18, 's6002', 's6085', 's6128') // 東静岡
  track('ldb168cb5', 1.18, 's5953', 's5941', 's5935') // 桜橋
  track('l0e968e16', 1.18, 's6520', 's6528') // 蒲郡競艇場前–蒲郡
  track('laf753565', -1.18, 's5770', 's5712') // 大高–笠寺
  track('lc1ebe155', 1.18, 's5605', 's5551', 's5521', 's5457') // 山王
  track('lc1ebe155', -1.18, 's5109', 's5058', 's5039') // 今伊勢
  track('l68c173d2', -1.18, 's5428', 's5357', 's5316') // 豊郷
  track('l68c173d2', 1.18, 's5201', 's5176') // ひこね芹川–彦根
  track('lea2e37fa', -1.18, 's6383', 's6369', 's6330') // 上牧–大山崎
  track('l6f50ff43', 1.18, 's5124', 's5097', 's5054') // 福知山市民病院口
  track('lf89cef35', 1.18, 's7067', 's7120') // 春日野道–神戸三宮
  track('l2ddb042b', 1.18, 's7496', 's7504', 's7511', 's7512') // 山陽塩屋–山陽垂水
  track('l2ddb042b', 1.7, 's7492', 's7474', 's7444', 's7437', 's7429') // 舞子公園–山陽明石
  track('l88fc79d2', -1.18, 's5915', 's5923') // トロッコ嵯峨–トロッコ嵐山
  track('lb526f646', 1.18, 's5511', 's5518', 's5529') // 烏森
  track('l9cf9c73a', 1.18, 's6137', 's6121', 's6093') // 鳥羽街道
  track('l2c6e30d7', 1.18, 's7122', 's7138', 's7112') // 東生駒
  track('l8ff4e50e', -1.18, 's6911', 's6836') // 新大阪–南吹田
  track('l8ff4e50e', -0.7, 's7523', 's7535') // 新加美–久宝寺
  track('jr-yamatoji', 0.7, 's7524', 's7535')
  track('lec0a921a', 1.18, 's7487', 's7460', 's7447') // 阿倍野
  track('lb07e63cb', -0.82, 's7296', 's7305', 's7312', 's7306') // 千日前線・近鉄・阪神
  track('lb456f660', 0.82, 's7308', 's7317', 's7323')
  track('l9b5590d8', 0.82, 's7294', 's7308')
  // 中国・四国・九州
  track('lba82ebeb', -1.18, 's7173', 's7186') // 東岡山–高島
  track('lba82ebeb', -1.18, 's7850', 's7862') // 東福山–福山
  pair('l6f9130ae', 'l0c165fd8', 's8048', 's8043') // 紙屋町東–紙屋町西
  track('l9989a3fd', 1.18, 's8086', 's8078', 's8067') // 高須
  track('l9989a3fd', 1.18, 's8132', 's8130', 's8124', 's8111') // 井口
  track('l9989a3fd', 1.18, 's8184', 's8170') // 地御前–JA広島病院前
  track('l84c07afd', -1.18, 's8547', 's8549') // 周防花岡–生野屋
  track('l96f43aaf', 1.18, 's9159', 's9165', 's9171') // 朝倉神社前
  track('lb819ee48', -1.15, 's9353', 's9383') // 肥前旭–久留米
  track('le1dd3e95', -1.18, 's8958', 's8947', 's8936') // 西鉄千早
  track('l0e910f5e', 1.18, 's9640', 's9648', 's9656') // 竹松–諏訪
  track('l9ef3657f', -0.76, 's9609', 's9608', 's9601', 's9597') // 新栄町は西鉄のみ
  track('lb819ee48', 0.76, 's9609', 's9600')
  track('lb819ee48', 1.15, 's9430', 's9463', 's9505', 's9546') // 西牟田
  track('lb819ee48', -1.15, 's9785', 's9815', 's9837', 's9848') // 西熊本
  track('leae86b71', -1.18, 's10064', 's10062', 's10061', 's10059') // 鹿児島市電
  // Close parallel services still obscured at city scale.
  track('lab85a1bc', 2.4, 's1373', 's1367', 's1365') // 福島–美術館図書館前
  track('l2fb6773a', -1.18, 's1666', 's1663') // 糸魚川–えちご押上ひすい海岸
  track('le19e5d97', -1.18, 's2579', 's2584', 's2589') // 石原–熊谷
  track('l4fcf1955', 1.18, 's2688', 's2714') // 福井–越前花堂
  track('l7926e8da', 1.18, 's3321', 's3328') // 桜台–練馬
  track('l3976d80a', -1.18, 's3328', 's3305') // 練馬–豊島園
  track('jr-ju', 2.3, 's3505', 's3278') // 上野–尾久
  track('jr-jy', -1.18, 's3700', 's3743') // 新宿–代々木
  track('jr-jc', 1.72, 's3728', 's3700') // 四ツ谷–新宿
  track('leabde099', 2.5, 's3766', 's3505', 's2914') // 東京–大宮
  track('l70fc1384', 1.18, 's4086', 's4116') // 京王永山–京王多摩センター
  track('l558efbcc', 1.18, 's4183', 's4166') // 上大月–大月
  track('l3a75c9ae', -1.18, 's4194', 's4176') // 千葉中央–京成千葉
  track('ld2bb6a67', -1.18, 's4373', 's4382') // 天空橋–羽田空港第3ターミナル
  track('l9721c360', -1.18, 's4828', 's4832') // 新那加–新加納
  track('l9721c360', -1.18, 's4838', 's4830') // 新鵜沼–鵜沼宿
  track('l24308cd8', -1.18, 's4940', 's4936') // 電鉄出雲市–出雲科学館パークタウン前
  track('labff3b38', 1.18, 's5215', 's5208') // 小田原–緑町
  track('l1508cb2e', 1.18, 's5702', 's5685') // 来宮–熱海
  track('lb526f646', 1.18, 's5776', 's5812') // 桑名–益生
  track('lb526f646', 1.18, 's6905', 's6998') // 津–津新町
  track('lc9f66b6c', 1.8, 's7395', 's7430', 's7439') // 大国町–天王寺
  track('l32e791ca', -1.18, 's7450', 's7427', 's7399') // 今池–恵美須町
  track('lba82ebeb', 1.18, 's8002', 's7998') // 新白島–横川
  track('l3d1b66da', -1.18, 's8060', 's8037') // 本通–県庁前
  track('lb819ee48', -1.18, 's8684', 's8679') // 小倉–西小倉
  track('lc9000fb2', 1.18, 's8705', 's8704') // 熊西–西黒崎
  track('l1be0aed8', 1.18, 's8864', 's8860') // 南直方御殿口–直方
  track('lb819ee48', -1.75, 's9033', 's9090') // 博多–竹下
  track('lc575776b', -1.18, 's9730', 's9721') // 坪井川公園–北熊本
  track('l9058f70c', 1.18, 's9808', 's9806') // 平和公園–大橋
  track('lfd4fa157', 1.18, 's10076', 's10075', 's10074') // 宇宿一丁目–南鹿児島駅前
  track('ld8fac3db', 1.18, 's9638', 's9785', 's9869') // 新玉名–新八代
  for (const e of changed) {
    const merge = (id) =>
      (e.line.id === 'laf753565' && id === 's4923') ||
      !e.line.adj.get(id).some((other) => other.key !== e.key && other.offset)
    e.taper = (merge(e.a) ? 1 : 0) | (merge(e.b) ? 2 : 0)
  }
}
