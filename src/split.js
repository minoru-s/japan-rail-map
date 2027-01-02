// Rebuild only the boarding graph. Original shape indexes (including
// hidden tile sources) still belong to the parent in the offline packs.
export function addService(lines, edges, base, changes) {
  const { id, stations, edges: shapes } = changes
  const adj = new Map(stations.map((sid) => [sid, []]))
  const keys = []
  for (const e of shapes) {
    if (!e.key) continue
    if (!edges.has(e.key)) edges.set(e.key, e)
    if (edges.get(e.key) !== e) continue // duplicate rendering of the same pair
    keys.push(e.key)
    adj.get(e.a).push(e)
    adj.get(e.b).push(e)
  }
  const subset = (values) =>
    values && Object.fromEntries(Object.entries(values).filter(([sid]) => adj.has(sid)))
  lines.set(id, {
    ...base, ...changes, splitFrom: base.id, adj, keys,
    numbers: subset(changes.numbers ?? base.numbers),
    links: subset(changes.links ?? base.links),
  })
}
