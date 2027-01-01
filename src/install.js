const reminderKey = 'tn-install-after'

// August 31 + six calendar months is the last day of February.
function nextReminder() {
  const date = new Date()
  const day = date.getDate()
  date.setMonth(date.getMonth() + 7, 0)
  date.setDate(Math.min(day, date.getDate()))
  return date.getTime()
}

export function installNotice(notice, win = window) {
  const nav = win.navigator
  const appMode = win.matchMedia(
    '(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay), (display-mode: fullscreen)',
  )
  if (!win.isSecureContext || win.top !== win || nav.standalone || appMode.matches)
    return () => {}

  const ua = nav.userAgent
  const safari = (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) &&
    /Version\/.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  const android = /Android.*Chrome\/\d+.*Safari\//.test(ua) &&
    !/; wv\)|Version\/|EdgA|SamsungBrowser|OPR\/|Firefox|FBAN|Instagram/.test(ua)
  const later = notice.querySelector('#install-later')
  const install = notice.querySelector('#install-now')
  const message = notice.querySelector('#install-message')
  let ready = false, finished = false, promptEvent
  let manual = safari && !!nav.serviceWorker

  function deferred() {
    try { return Number(win.localStorage.getItem(reminderKey)) > Date.now() }
    catch { return false }
  }
  function rememberLater() {
    try { win.localStorage.setItem(reminderKey, String(nextReminder())) } catch {}
  }
  function hide() {
    finished = true
    promptEvent = null
    notice.hidden = true
  }
  function show() {
    if (ready && !finished && (manual || promptEvent) && !deferred())
      notice.hidden = false
  }

  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    if (finished || typeof event.prompt !== 'function') return
    promptEvent = event
    show()
  })
  win.addEventListener('appinstalled', hide)
  appMode.addEventListener?.('change', () => { if (appMode.matches) hide() })
  win.addEventListener('storage', (event) => {
    if (event.key === reminderKey && deferred()) hide()
  })

  // Android Chrome can check this manifest before the engagement threshold
  // for beforeinstallprompt. Otherwise wait for the browser's positive signal.
  async function checkAndroid() {
    try {
      const apps = await nav.getInstalledRelatedApps()
      if (apps.some(app => app.platform === 'webapp')) return hide()
      manual = true
      show()
    } catch {} // A browser that blocks the check may still send beforeinstallprompt.
  }
  if (android && nav.serviceWorker && nav.getInstalledRelatedApps && !deferred() &&
      ('onbeforeinstallprompt' in win || typeof nav.install === 'function')) checkAndroid()

  later.addEventListener('click', () => {
    if (!finished) rememberLater()
    hide()
  })
  install.addEventListener('click', async () => {
    if (finished || notice.hidden) return
    const event = promptEvent
    hide()
    // Native installation must start in the click handler. Never reuse an event.
    try {
      if (typeof nav.install === 'function') {
        await nav.install()
        return
      }
      if (event) {
        const result = await event.prompt()
        const choice = result ?? await event.userChoice
        if (choice?.outcome === 'dismissed') rememberLater()
        return
      }
    } catch (error) {
      if (error.name === 'AbortError') return rememberLater()
    }
    // Safari cannot report whether the user finished adding the home-screen icon.
    rememberLater()
    message.textContent = safari
      ? 'Safariの「共有」から「ホーム画面に追加」を選び、「ウェブアプリとして開く」をオンにして「追加」をタップします。'
      : android
        ? 'Chromeのメニュー（︙）から「ホーム画面に追加」または「インストールしてショートカットを作成」を選び、「インストール」をタップします。'
        : 'ブラウザのメニューからアプリのインストールを選んでください。'
    later.textContent = '閉じる'
    install.hidden = true
    notice.hidden = false
    later.focus()
  })

  return () => {
    ready = true
    show()
  }
}
