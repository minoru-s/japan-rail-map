import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const read = (path) => readFileSync('dist/' + path)
test('home, splash screen, menu and tab icons are in the offline release', () => {
  const release = JSON.parse(read('release.json'))
  const manifest = JSON.parse(read('manifest.webmanifest'))
  const html = read('index.html').toString()
  const app = read('src/app.js').toString()
  assert.equal(manifest.short_name, 'シンプル路線図')
  assert.deepEqual(manifest.icons.map((i) => [i.src, i.sizes]), [
    ['icon-192.png', '192x192'], ['icon-512.png', '512x512'],
  ])
  assert.match(html, /rel="apple-touch-icon"[^>]+href="\.\/apple-touch-icon\.png"/)
  assert.match(html, /rel="icon"[^>]+href="\.\/favicon\.png"/)
  for (const [name, size] of Object.entries({
    'icon-192.png': 192, 'icon-512.png': 512, 'icon-192-dark.png': 192,
    'apple-touch-icon.png': 180, 'favicon.png': 32, 'favicon-dark.png': 32,
  })) {
    const bytes = read(name)
    assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(bytes.readUInt32BE(16), size)
    assert.equal(bytes.readUInt32BE(20), size)
    assert.equal(bytes[25], 2, 'RGB without a baked-in transparent mask')
    assert.equal(release.files[name].hash, createHash('sha256').update(bytes).digest('hex'))
    if (name.includes('dark')) assert.ok(app.includes(name))
  }
})
