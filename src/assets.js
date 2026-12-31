let catalog = {}
export const loadManifest = async () => (catalog = await (await fetch('./catalog.json')).json())
export const catalogFiles = (group) => Object.values(catalog).filter((f) => f.group === group)
export const hasFile = (key) => !!catalog[key]
const cacheName = (group) => 'tetsuro-data-' + group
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
export async function status(group) {
  if (!window.caches || !navigator.serviceWorker) return false
  const c = await caches.open(cacheName(group))
  const urls = new Set((await c.keys()).map((r) => r.url))
  const files = catalogFiles(group)
  return files.length > 0 && files.every((f) => urls.has(new URL(f.url, document.baseURI).href))
}
export async function saveMap(group, progress) {
  if (!('serviceWorker' in navigator) || !window.caches) throw Error('HTTPSで開いてください')
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, no) => setTimeout(() => no(Error('起動準備中です。再読み込みしてください')), 8000)),
  ])
  const files = catalogFiles(group),
    c = await caches.open(cacheName(group))
  let done = 0
  const keep = new Set()
  for (const f of files) {
    keep.add(new URL(f.url, document.baseURI).href)
    if (!(await c.match(f.url))) {
      const res = await fetch(f.url)
      if (!res.ok || (await res.clone().arrayBuffer()).byteLength !== f.bytes)
        throw Error('通信を確認して再試行してください')
      await c.put(f.url, res)
    }
    progress(++done, files.length)
  }
  for (const k of await c.keys()) if (!keep.has(k.url)) await c.delete(k)
}
export async function removeMap(group) {
  return caches.delete(cacheName(group))
}
