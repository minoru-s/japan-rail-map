import { createServer } from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const dir = path.resolve('dist')
if (!fs.existsSync(dir + '/index.html')) throw Error('Run npm run build first')
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  webmanifest: 'application/manifest+json',
  json: 'application/json',
  txt: 'text/plain;charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
}
createServer((req, res) => {
  let f
  try {
    f = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname))
  } catch {
    res.writeHead(400).end()
    return
  }
  if (f === dir) f += '/index.html'
  if (!f.startsWith(dir + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': types[f.split('.').pop()] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  })
  fs.createReadStream(f).pipe(res)
}).listen(+process.env.PORT || 4173, '127.0.0.1', () =>
  console.log('http://127.0.0.1:' + (process.env.PORT || 4173)),
)
