let catalog = {}
export const loadManifest = async () => (catalog = await (await fetch('./catalog.json')).json())
export const hasFile = (key) => !!catalog[key]
// Detail tiles span 2° in longitude and latitude. Include the shared tiles
// along prefectural borders. All regions use the same overview and station index.
export const regions = {
  北海道: '70_20 70_21 70_22 71_21 71_22 72_21 72_22',
  東北: '69_18 69_19 69_20 70_18 70_19 70_20',
  関東: '69_17 69_18 70_17 70_18',
  甲信越: '68_17 68_18 69_17 69_18 69_19',
  北陸: '67_17 68_17 68_18',
  東海: '67_16 68_16 68_17 68_18 69_17',
  近畿: '67_16 67_17 68_17',
  中国: '65_16 65_17 66_16 66_17 67_17',
  四国: '66_16 66_17 67_16 67_17',
  九州: '64_16 65_15 65_16',
  沖縄: '63_13',
}
export function catalogFiles(group, data = catalog) {
  if (!Object.hasOwn(regions, group)) return Object.values(data).filter((f) => f.group === group)
  return ['base', 'atlas', ...regions[group].split(' ').map((tile) => 'tile' + tile)]
    .map((key) => data[key]).filter(Boolean)
}
const cacheName = (group) => group === 'history' ? 'tetsuro-data-history' : 'tetsuro-data-map'
export async function unpack(key) {
  const entry = catalog[key]
  if (!entry) throw Error('データがありません')
  return unpackUrl(entry.url)
}
export function tileUrls() {
  return Object.fromEntries(
    Object.entries(catalog)
      .filter(([key]) => key.startsWith('tile'))
      .map(([key, entry]) => [key, new URL(entry.url, document.baseURI).href]),
  )
}
export async function unpackUrl(url) {
  const r = await fetch(url)
  if (!r.ok) throw Error('取得できません')
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
}
// The manifest tracks explicit selections, not just tiles that happen to be
// present through overlapping regions. A pre-region cache was nationwide.
const manifest = './offline-regions.json'
// CacheStorage is origin-wide, even for separate Pages project paths.
const ownPack = (request) => request.url.startsWith(new URL('data/', document.baseURI).href)
async function savedGroups(c) {
  const record = await c.match(manifest)
  if (record) return new Set(await record.json())
  return new Set((await c.keys()).some(ownPack) ? ['map'] : [])
}
const urlOf = (f) => new URL(f.url, document.baseURI).href

// Called inside the same lock as the worker's update commit. A tab left
// open across a data update must never prune a newer tab's saved files.
async function ensureCurrentCatalog() {
  const scope = new URL('./', document.baseURI).href
  const state = await caches.open('tetsuro-releases-' + scope)
  const record = await state.match(new URL('release.json', scope).href)
  if (!record) return
  const installed = (await record.json()).catalog
  if (Object.keys(catalog).length !== Object.keys(installed).length ||
      Object.keys(catalog).some((key) => installed[key]?.url !== catalog[key].url))
    throw Error('ほかの画面で地図が更新されました。再読み込みしてください。')
}

export async function offlineStatus() {
  if (!window.caches || !navigator.serviceWorker) return {}
  const out = {}
  for (const name of ['map', 'history']) {
    const c = await caches.open(cacheName(name))
    const urls = new Set((await c.keys()).filter(ownPack).map((r) => r.url))
    const saved = name === 'map' ? await savedGroups(c) : new Set(urls.size ? ['history'] : [])
    for (const group of name === 'map' ? [name, ...Object.keys(regions)] : [name]) {
      const missing = catalogFiles(group).filter((f) => !urls.has(urlOf(f)))
      out[group] = {
        selected: saved.has(group),
        bytes: missing.reduce((sum, f) => sum + f.bytes, 0),
      }
    }
  }
  return out
}
async function commitGroups(c, groups) {
  if (!groups.has('history')) await c.put(manifest, new Response(JSON.stringify([...groups])))
}
async function prune(c, groups) {
  const keep = new Set([...groups].flatMap((g) => catalogFiles(g).map(urlOf)))
  for (const k of await c.keys()) if (ownPack(k) && !keep.has(k.url)) await c.delete(k)
}
export async function saveMap(group, progress) {
  if (!('serviceWorker' in navigator) || !window.caches) throw Error('HTTPSで開いてください')
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, no) => setTimeout(() => no(Error('起動準備中です。再読み込みしてください')), 8000)),
  ])
  await ensureCurrentCatalog()
  const files = catalogFiles(group), c = await caches.open(cacheName(group))
  if (!files.length) throw Error('地図がありません')
  const groups = group === 'history' ? new Set() : await savedGroups(c)
  const added = []
  try {
    let done = 0
    for (const f of files) {
      if (!(await c.match(f.url))) {
        const res = await fetch(f.url)
        if (!res.ok || (await res.clone().arrayBuffer()).byteLength !== f.bytes)
          throw Error('通信を確認して再試行してください')
        await c.put(f.url, res)
        added.push(f.url)
      }
      progress(++done, files.length)
    }
    groups.add(group)
    await commitGroups(c, groups)
  } catch (error) {
    for (const url of added) await c.delete(url)
    throw error
  }
  await prune(c, groups)
}
export async function removeMap(group) {
  await ensureCurrentCatalog()
  const c = await caches.open(cacheName(group))
  const groups = group === 'history' ? new Set() : await savedGroups(c)
  groups.delete(group)
  if (groups.size) await commitGroups(c, groups)
  else if (group !== 'history') await c.delete(manifest)
  await prune(c, groups)
}
