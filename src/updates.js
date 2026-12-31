// The worker updates the app before navigation. Checks while the page is
// open only announce changes. Saved maps and guides remain opt-in.
import { esc } from './model.js'

function request(message, progress) {
  return new Promise((resolve, reject) => {
    const worker = navigator.serviceWorker?.controller
    if (!worker) return reject(Error('unavailable'))
    const channel = new MessageChannel()
    let timer
    function stop() {
      clearTimeout(timer)
      channel.port1.close()
    }
    function resetTimer() {
      clearTimeout(timer)
      timer = setTimeout(() => { stop(); reject(Error('timeout')) }, 65000)
    }
    resetTimer()
    channel.port1.onmessage = ({ data }) => {
      if (data.status === 'progress') {
        resetTimer()
        progress?.(data)
        return
      }
      stop()
      if (data.status === 'error') reject(Error(data.reason))
      else resolve(data)
    }
    worker.postMessage(message, [channel.port2])
  })
}

const size = (n) => n < 100000 ? Math.ceil(n / 1000) + ' KB' : (n / 1e6).toFixed(1) + ' MB'
function changes(next) {
  const list = []
  if (next.names) list.push('路線名・駅の案内')
  if (next.map) list.push('地図データ')
  if (next.app) list.push('アプリ')
  return list.join('、') || 'アプリと出典'
}

export function updateManager({ open, toast, saving }) {
  const notice = document.querySelector('#update-notice')
  const menu = document.querySelector('header [data-act="menu"]')
  let current, next, message = '', checking = false, applying = false, lastCheck = 0, later
  let progress, started = false, stale = false
  try { later = sessionStorage.getItem('tn-later') } catch {}
  function draw() {
    const available = !!next && !applying
    notice.hidden = !available || next.id === later
    menu.classList.toggle('has-update', available)
    if (available) menu.setAttribute('aria-description', '更新があります')
    else menu.removeAttribute('aria-description')
    const box = document.querySelector('#release')
    if (!box) return
    const info = current ? 'v' + esc(current.version) + '　' + esc(current.id.slice(0, 7)) : ''
    const action = (key, text, cls = 'action') =>
      '<button data-act="' + key + '" class="' + cls + '">' + text + '</button>'
    let html = '<small>インストール済み　' + info + '</small>'
    if (!current) html = ''
    if (applying) {
      html += '<b>更新しています…</b><progress></progress>'
    } else if (checking) html += '<b>更新を確認中…</b>'
    else if (available) {
      html += '<b>' + changes(next) + 'を更新できます</b><p>' +
        (next.app ? 'アプリ本体は次回のオンライン起動時に自動更新されます。' : '') +
        (next.map || next.names ? '地図や案内の更新は任意です。' : '') +
        '今すぐ更新すると、完了後に再読み込みします。</p>' +
        '<div class="actions">' + action('later', 'あとで') +
        action('applyUpdate', '今すぐ更新　' + size(next.bytes), 'primary') + '</div>'
    } else if (stale) {
      html += '<button class="primary" data-release-reload>再読み込み</button>'
    } else if (current || message) {
      html += '<div class="release-check"><b>アプリと地図</b>' +
        action('checkUpdate', '更新を確認') + '</div>' +
        '<p>アプリ本体はオンラインで起動したときに自動更新されます。保存した地図や駅の案内は、ここで更新のタイミングを選べます。</p>'
    }
    if (message) html += '<p>' + esc(message) + '</p>'
    box.innerHTML = html
    box.querySelector('[data-release-reload]')?.addEventListener('click', () => location.reload())
    progress = box.querySelector('progress')
  }
  async function check(manual = false) {
    if (checking || applying || !navigator.serviceWorker?.controller) return
    if (!manual && Date.now() - lastCheck < 30 * 60 * 1000) return
    checking = true
    message = ''
    lastCheck = Date.now()
    draw()
    try {
      const active = await request({ type: 'version' })
      if (current && current.id !== active.id) {
        next = null
        stale = true
        message = 'ほかの画面で更新されました。再読み込みすると反映されます。'
        return
      }
      stale = false
      current = active
      if (navigator.onLine === false) {
        message = 'オフラインです。接続後に更新を確認します。'
        lastCheck = 0
        return
      }
      const found = await request({ type: 'check', startup: !manual })
      next = found.status === 'available' ? found : null
      if (!next) message = '最新の状態です。'
    } catch {
      message = '更新を確認できません。通信環境を確認してください。'
      lastCheck = 0
    } finally {
      checking = false
      draw()
    }
  }
  async function apply() {
    if (!next || applying || checking) return
    if (saving()) return toast('地図の保存が完了してから更新してください')
    applying = true
    message = ''
    draw()
    try {
      const result = await request({ type: 'apply', id: next.id, bytes: next.bytes }, (item) => {
        if (progress) {
          progress.max = item.total
          progress.value = item.done
        }
      })
      if (result.status !== 'updated' && result.status !== 'current') throw Error('failed')
      location.reload()
    } catch (error) {
      applying = false
      if (error.message === 'changed') {
        next = null
        message = '配信内容が変わりました。もう一度更新を確認してください。'
      } else if (error.message === 'quota') message = '空き容量が不足しています。保存済みの地図は残っています。'
      else message = '更新できませんでした。通信環境を確認して再試行してください。'
      draw()
      if (!document.querySelector('#release')) toast(message)
    }
  }
  function defer() {
    if (!next) return
    later = next.id
    try { sessionStorage.setItem('tn-later', later) } catch {}
    draw()
  }
  function start() {
    if (started || !navigator.serviceWorker || !window.caches) return
    started = true
    navigator.serviceWorker.addEventListener('controllerchange', () => check())
    addEventListener('online', () => check(true))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
    navigator.serviceWorker.ready.then(() => check())
    setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) check()
    }, 60 * 60 * 1000)
  }
  return {
    start, draw, defer, apply, open, check: () => check(true),
    get applying() { return applying },
    get available() { return !!next },
  }
}
