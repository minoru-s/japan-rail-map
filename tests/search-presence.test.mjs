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

test('解析の案内・選択欄を出さず、説明文とアプリのインストール案内は残す', () => {
  assert.match(html, /Google アナリティクス/)
  assert.match(html, /id="install-notice"/)
  assert.match(html, /id="update-notice"/)
  for (const path of ['index.html', 'src/app.js', 'src/style.css', 'src/analytics.js']) {
    assert.doesNotMatch(readFileSync('dist/' + path, 'utf8'),
      /privacy-notice|privacy-setting|analytics-(?:yes|no|enabled)|利用状況の分析を許可する|同意して利用開始/)
  }
})

function browser(url = site, previous = null) {
  const win = new EventTarget()
  const scripts = []
  win.top = win
  win.navigator = { onLine: true }
  win.location = new URL(url + '?q=private-query#136.8977,35.166,11.63')
  win.localStorage = {
    getItem: key => {
      assert.equal(key, 'tn-analytics')
      return previous
    },
  }
  win.document = {
    referrer: 'https://example.org/private-path?q=secret',
    createElement: tag => ({ tag }),
    head: { append: el => scripts.push(el) },
  }
  return { win, scripts }
}

test('初回から標準ページビューを使い、検索語・座標・参照元・広告用の設定を含めない', () => {
  for (const { win, scripts } of [browser(), browser(site + 'index.html', 'yes')]) {
    analytics(win)
    win.dispatchEvent(new Event('online'))
    assert.equal(scripts.length, 1)
    assert.equal(scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id)
    assert.equal(scripts[0].referrerPolicy, 'no-referrer')
    const configs = win.dataLayer.filter(entry => entry[0] === 'config')
    assert.equal(configs.length, 1)
    assert.equal(configs[0][1], id)
    const config = configs[0][2]
    assert.equal(config.page_location, site)
    assert.equal(config.page_referrer, '')
    assert.equal(config.cookie_expires, 0)
    assert.equal(config.allow_google_signals, false)
    assert.equal(config.allow_ad_personalization_signals, false)
    assert.equal(win.dataLayer.some(entry => entry[0] === 'event'), false)
    assert.doesNotMatch(JSON.stringify(win.dataLayer), /granted|private-query|136\.8977|example\.org|secret/)
  }
})

test('過去の拒否、ブラウザの制限、オフライン、開発環境、他サイトではタグを読み込まない', () => {
  const offline = browser(), blocked = browser(), restricted = browser(), embedded = browser(), disabled = browser()
  offline.win.navigator.onLine = false
  blocked.win.navigator.globalPrivacyControl = true
  restricted.win.localStorage.getItem = () => { throw new Error('Storage unavailable') }
  embedded.win.top = {}
  disabled.win['ga-disable-' + id] = true
  for (const { win, scripts } of [
    offline, blocked, restricted, embedded, disabled, browser(site, 'no'),
    browser('http://localhost:4173/'), browser('https://minoru-s.github.io/other/'),
  ]) {
    analytics(win)
    win.navigator.onLine = true
    win.dispatchEvent(new Event('online'))
    assert.equal(scripts.length, 0)
    assert.equal(win.dataLayer, undefined)
  }
})
