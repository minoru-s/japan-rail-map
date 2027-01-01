import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { installNotice } from '../src/install.js'

const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1'
const chrome = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36'
const key = 'tn-install-after'
const element = () => Object.assign(new EventTarget(), {
  hidden: false, textContent: '', focus() {}, click() { this.dispatchEvent(new Event('click')) },
})

function browser({ saved = new Map(), standalone = false, embedded = false, secure = true, ua = chrome, nav } = {}) {
  const win = new EventTarget()
  win.top = embedded ? {} : win
  win.isSecureContext = secure
  win.onbeforeinstallprompt = null
  win.navigator = { userAgent: ua, serviceWorker: {}, standalone: standalone && ua === safari, ...nav }
  win.matchMedia = () => Object.assign(new EventTarget(), { matches: standalone })
  win.localStorage = {
    getItem: k => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, String(v)),
    removeItem: k => saved.delete(k),
  }
  const later = element(), now = element(), steps = [], menu = element()
  const parts = { '#install-later': later, '#install-now': now }
  const notice = Object.assign(element(), { hidden: true, querySelector: selector => parts[selector] })
  const { ready, bindMenu, request } = installNotice(notice, items => steps.push(items.join(' ')), win)
  const openMenu = () => bindMenu(menu)
  menu.addEventListener('click', request)
  let calls = 0
  function offer(outcome = 'accepted') {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.userChoice = Promise.resolve({ outcome })
    event.prompt = () => { calls++; return event.userChoice }
    win.dispatchEvent(event)
    return event
  }
  return { win, saved, notice, ready, offer, now, later, steps, menu, openMenu, calls: () => calls }
}

test('地図の準備前に届いたインストール候補は準備後に表示する', () => {
  const app = browser()
  assert.equal(app.offer().defaultPrevented, true)
  assert.equal(app.notice.hidden, true)
  app.ready()
  assert.equal(app.notice.hidden, false)
  assert.equal(app.calls(), 0)
})

test('準備後に届いた候補はタップしたときに一度だけ使う', async () => {
  const app = browser()
  app.ready()
  assert.equal(app.notice.hidden, true)
  assert.equal(app.offer().defaultPrevented, true)
  assert.equal(app.notice.hidden, false)
  assert.equal(app.calls(), 0)
  app.now.click()
  app.now.click()
  assert.equal(app.calls(), 1)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(app.notice.hidden, true)
})

test('ブラウザのメニューからインストールした場合も案内を消す', () => {
  const app = browser()
  app.ready()
  app.offer()
  assert.equal(app.notice.hidden, false)
  app.openMenu()
  assert.equal(app.menu.hidden, false)
  app.win.dispatchEvent(new Event('appinstalled'))
  assert.equal(app.notice.hidden, true)
  assert.equal(app.menu.hidden, true)
  app.now.click()
  assert.equal(app.calls(), 0)
})

test('あとでを選ぶと6か月後の同日まで案内を抑え、再度候補が届いても表示しない', t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2027, 0, 10, 8, 30).getTime() })
  const app = browser()
  app.ready()
  app.offer()
  app.later.click()
  assert.equal(Number(app.saved.get(key)), new Date(2027, 6, 10, 8, 30).getTime())
  app.offer()
  assert.equal(app.notice.hidden, true)
})

test('6か月後に同日がなければ月末に丸め、再起動した場合も期限から表示する', t => {
  const start = new Date(2027, 7, 31, 14, 30).getTime()
  const until = new Date(2028, 1, 29, 14, 30).getTime()
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const app = browser()
  app.ready()
  app.offer()
  app.later.click()
  assert.equal(app.notice.hidden, true)
  assert.equal(Number(app.saved.get(key)), until)
  assert.equal(app.calls(), 0)
  for (const time of [until - 1, until]) {
    t.mock.timers.setTime(time)
    const next = browser({ saved: app.saved })
    next.ready()
    assert.equal(next.offer().defaultPrevented, true)
    assert.equal(next.notice.hidden, time < until)
  }
})

test('未対応のブラウザ、アプリ起動時、埋め込み画面、非セキュアな画面では案内しない', () => {
  const unsupported = browser({ ua: 'Mozilla/5.0 Firefox/135.0' })
  unsupported.ready()
  unsupported.openMenu()
  assert.equal(unsupported.menu.hidden, true)
  assert.equal(unsupported.notice.hidden, true)
  for (const config of [{ standalone: true }, { standalone: true, ua: safari }, { embedded: true }, { secure: false }]) {
    const app = browser(config)
    app.ready()
    app.offer()
    app.openMenu()
    assert.equal(app.menu.hidden, true)
    assert.equal(app.notice.hidden, true)
  }
})

test('iPhoneのSafariでは共有メニューからホーム画面に追加する手順を表示する', () => {
  const app = browser({ ua: safari })
  assert.equal(app.notice.hidden, true)
  app.ready()
  assert.equal(app.notice.hidden, false)
  app.now.click()
  assert.equal(app.notice.hidden, true)
  assert.match(app.steps[0], /共有.*ホーム画面に追加/s)
  assert.equal(app.calls(), 0)
  const reopened = browser({ ua: safari, saved: app.saved })
  reopened.ready()
  reopened.openMenu()
  assert.equal(reopened.menu.hidden, false)
  reopened.menu.click()
  assert.match(reopened.steps[0], /共有.*ホーム画面に追加/s)
  assert.equal(reopened.notice.hidden, true)
})

test('Androidの初回表示はこのアプリのインストール確認を待ち、導入済みなら出さない', async () => {
  for (const installed of [false, true]) {
    const app = browser({ nav: { getInstalledRelatedApps: async () => installed ? [{ platform: 'webapp' }] : [] } })
    app.ready()
    assert.equal(app.notice.hidden, true)
    await Promise.resolve()
    assert.equal(app.notice.hidden, installed)
    app.openMenu()
    assert.equal(app.menu.hidden, installed)
    if (!installed) {
      app.now.click()
      assert.match(app.steps[0], /Chrome.*インストール/)
    }
  }
})

test('インストールAPIはユーザーのクリックから呼び、キャンセル後は催促を繰り返さない', async () => {
  let requested = 0
  const app = browser({ nav: {
    getInstalledRelatedApps: async () => [],
    install: async () => { requested++; throw new DOMException('Canceled', 'AbortError') },
  } })
  app.ready()
  await Promise.resolve()
  assert.equal(requested, 0)
  app.now.click()
  assert.equal(requested, 1)
  await Promise.resolve()
  assert.equal(app.notice.hidden, true)
  assert.ok(Number(app.saved.get(key)) > Date.now())
})

test('端末のインストール確認に失敗してもブラウザ側から届いた候補は使える', async () => {
  const app = browser({ nav: { getInstalledRelatedApps() { throw Error('denied') } } })
  app.ready()
  await Promise.resolve()
  assert.equal(app.notice.hidden, true)
  app.offer()
  assert.equal(app.notice.hidden, false)
})

test('サイトデータの保存が禁止されても画面内ではあとでが効く', () => {
  const app = browser()
  Object.defineProperty(app.win, 'localStorage', { get() { throw Error('disabled') } })
  app.ready()
  app.offer()
  assert.equal(app.notice.hidden, false)
  app.later.click()
  app.offer()
  assert.equal(app.notice.hidden, true)
  app.openMenu()
  assert.equal(app.menu.hidden, false)
  app.menu.click()
  assert.equal(app.calls(), 1)
})

test('あとでを押した直後もメニューから保留中のインストールを一度だけ実行できる', async () => {
  const app = browser()
  app.ready()
  app.offer()
  app.later.click()
  app.openMenu()
  assert.equal(app.notice.hidden, true)
  assert.equal(app.menu.hidden, false)
  app.menu.click()
  app.menu.click()
  assert.equal(app.calls(), 1)
  await Promise.resolve()
  assert.equal(app.menu.hidden, true)
  app.openMenu()
  assert.equal(app.menu.hidden, true)
})

test('再起動後の自動案内の停止中にもインストール状況を確認して表示を切り替える', async () => {
  const saved = new Map([[key, String(Date.now() + 100000)]])
  let installed = false
  const nav = { getInstalledRelatedApps: async () => installed ? [{ platform: 'webapp' }] : [] }
  const app = browser({ saved, nav })
  app.ready()
  app.openMenu()
  await Promise.resolve()
  assert.equal(app.menu.hidden, false)
  assert.equal(app.notice.hidden, true)
  app.offer()
  assert.equal(app.notice.hidden, true)
  installed = true
  app.win.dispatchEvent(new Event('focus'))
  await Promise.resolve()
  assert.equal(app.menu.hidden, true)
  app.menu.click()
  assert.equal(app.calls(), 0)
  const reopened = browser({ saved, nav })
  reopened.ready()
  reopened.openMenu()
  await Promise.resolve()
  assert.equal(reopened.menu.hidden, true)
})

test('標準の確認画面をキャンセルしても、新しい候補でメニューから再試行できる', async () => {
  const app = browser()
  app.ready()
  app.openMenu()
  app.offer('dismissed')
  app.now.click()
  await Promise.resolve()
  assert.equal(app.menu.hidden, false)
  app.offer()
  assert.equal(app.notice.hidden, true)
  app.menu.click()
  await Promise.resolve()
  assert.equal(app.calls(), 2)
  assert.equal(app.menu.hidden, true)
})

test('PCでもメニューはインストール状態を反映し、GitHub Pagesの既存のアプリIDを使う', async () => {
  const manifest = JSON.parse(readFileSync('manifest.webmanifest'))
  const address = 'https://minoru-s.github.io/japan-rail-map/manifest.webmanifest'
  const origin = new URL(manifest.start_url, address).origin
  const [self] = manifest.related_applications
  assert.equal(self.id, new URL(manifest.id, origin).href)
  assert.equal(new URL(self.url, address).href, address)
  for (const installed of [false, true]) {
    const app = browser({
      ua: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/144.0.0.0 Safari/537.36',
      nav: { getInstalledRelatedApps: async () => installed ? [self] : [] },
    })
    app.ready()
    app.openMenu()
    await Promise.resolve()
    assert.equal(app.menu.hidden, installed)
    assert.equal(app.notice.hidden, true)
  }
})
