import test from 'node:test'
import assert from 'node:assert/strict'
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
  const later = element(), now = element(), message = element()
  const parts = { '#install-later': later, '#install-now': now, '#install-message': message }
  const notice = Object.assign(element(), { hidden: true, querySelector: selector => parts[selector] })
  const ready = installNotice(notice, win)
  let calls = 0
  function offer() {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.userChoice = Promise.resolve({ outcome: 'accepted' })
    event.prompt = () => { calls++; return event.userChoice }
    win.dispatchEvent(event)
    return event
  }
  return { win, saved, notice, ready, offer, now, later, message, calls: () => calls }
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
  app.win.dispatchEvent(new Event('appinstalled'))
  assert.equal(app.notice.hidden, true)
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
  assert.equal(unsupported.notice.hidden, true)
  for (const config of [{ standalone: true }, { standalone: true, ua: safari }, { embedded: true }, { secure: false }]) {
    const app = browser(config)
    app.ready()
    app.offer()
    assert.equal(app.notice.hidden, true)
  }
})

test('iPhoneのSafariでは共有メニューからホーム画面に追加する手順を表示する', () => {
  const app = browser({ ua: safari })
  assert.equal(app.notice.hidden, true)
  app.ready()
  assert.equal(app.notice.hidden, false)
  app.now.click()
  assert.equal(app.notice.hidden, false)
  assert.match(app.message.textContent, /共有.*ホーム画面に追加/s)
  assert.equal(app.calls(), 0)
  app.later.click()
  assert.equal(app.notice.hidden, true)
  const reopened = browser({ ua: safari, saved: app.saved })
  reopened.ready()
  assert.equal(reopened.notice.hidden, true)
})

test('Androidの初回表示はこのアプリのインストール確認を待ち、導入済みなら出さない', async () => {
  for (const installed of [false, true]) {
    const app = browser({ nav: { getInstalledRelatedApps: async () => installed ? [{ platform: 'webapp' }] : [] } })
    app.ready()
    assert.equal(app.notice.hidden, true)
    await Promise.resolve()
    assert.equal(app.notice.hidden, installed)
    if (!installed) {
      app.now.click()
      assert.match(app.message.textContent, /Chrome.*インストール/)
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
})
