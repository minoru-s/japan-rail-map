import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analytics } from '../src/analytics.js'

const site = 'https://minoru-s.github.io/japan-rail-map/'
const id = 'G-9HXFCX9P8F'
const html = readFileSync('dist/index.html', 'utf8')

test('公開版の検索・共有情報と利用案内は地図の起動前から HTML に含まれる', () => {
  assert.match(html, /<title>[^<]*シンプル路線図[^<]*全国[^<]*<\/title>/)
  assert.match(html, /name="description"\s+content="[^"]*路線図[^"]*"/)
  assert.match(html, /name="google-site-verification"\s+content="[^"]+"/)
  assert.deepEqual([...html.matchAll(/rel="canonical"\s+href="([^"]+)"/g)].map(m => m[1]), [site])
  assert.equal(html.match(/property="og:url"\s+content="([^"]+)"/)?.[1], site)
  assert.equal(html.match(/property="og:image"\s+content="([^"]+)"/)?.[1], site + 'icon-512.png')
  const app = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
  assert.equal(app['@type'], 'WebApplication')
  assert.equal(app.url, site)
  assert.equal((html.match(/<h1\b/g) || []).length, 1)
  assert.match(html, /<h1\b[^>]*>[^<]*シンプル路線図/)
  assert.match(html.split('</head>')[1], /オフライン地図[\s\S]*保存/)
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc="(?:https?:)?\/\//i)
})

function browser(url = site, onLine = true) {
  const win = new EventTarget()
  const scripts = [], saved = new Map()
  win.top = win
  win.navigator = { onLine }
  win.location = new URL(url + '?q=private-query#136.8977,35.166,11.63')
  win.localStorage = {
    getItem: k => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, String(v)),
  }
  win.document = {
    referrer: 'https://example.org/private-path?q=secret',
    createElement: tag => ({ tag }),
    head: { append: el => scripts.push(el) },
  }
  return { win, scripts, choose: analytics(win) }
}

test('同意するまで解析を読み込まず、共有座標・検索語・参照元のパスを計測から除外する', () => {
  const { win, scripts, choose } = browser()
  assert.equal(scripts.length, 0)
  choose(false)
  assert.equal(scripts.length, 0)
  choose(true)
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id)
  const configs = win.dataLayer.filter(entry => entry[0] === 'config')
  assert.equal(configs.length, 1)
  assert.equal(configs[0][1], id)
  assert.equal(configs[0][2].page_location, site)
  assert.equal(configs[0][2].page_referrer, 'https://example.org')
  assert.doesNotMatch(JSON.stringify(win.dataLayer), /private-query|136\.8977|private-path|secret/)
  choose(false)
  assert.equal(win['ga-disable-' + id], true)
})

test('オフライン・開発環境・同じホストの別サイトでは解析を読み込まない', () => {
  for (const { scripts, choose } of [
    browser(site, false), browser('http://localhost:4173/'), browser('https://minoru-s.github.io/other/'),
  ]) {
    choose(true)
    assert.equal(scripts.length, 0)
  }
})
