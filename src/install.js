const reminderKey = 'tn-install-after'

// August 31 + six calendar months is the last day of February.
function nextReminder() {
  const date = new Date()
  const day = date.getDate()
  date.setMonth(date.getMonth() + 7, 0)
  date.setDate(Math.min(day, date.getDate()))
  return date.getTime()
}

export function installNotice(notice, showSteps, win = window) {
  const nav = win.navigator
  const appMode = win.matchMedia(
    '(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay), (display-mode: fullscreen)',
  )
  if (!win.isSecureContext || win.top !== win || nav.standalone || appMode.matches)
    return { ready() {}, bindMenu(item) { item.hidden = true }, request() {} }

  const ua = nav.userAgent
  const safari = (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) &&
    /Version\/.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  const android = /Android.*Chrome\/\d+.*Safari\//.test(ua) &&
    !/; wv\)|Version\/|EdgA|SamsungBrowser|OPR\/|Firefox|FBAN|Instagram/.test(ua)
  const desktop = !/Android|Mobile/.test(ua) && Number(ua.match(/Chrome\/(\d+)/)?.[1]) >= 140
  const checkable = (android || desktop) && nav.serviceWorker && nav.getInstalledRelatedApps &&
    ('onbeforeinstallprompt' in win || typeof nav.install === 'function')
  const later = notice.querySelector('#install-later')
  const install = notice.querySelector('#install-now')
  let ready = false, dismissed = false, installed = false, busy = false
  let promptEvent, menuItem, checking = false
  let available = safari && !!nav.serviceWorker

  function deferred() {
    try { return Number(win.localStorage.getItem(reminderKey)) > Date.now() }
    catch { return false }
  }
  function rememberLater() {
    try { win.localStorage.setItem(reminderKey, String(nextReminder())) } catch {}
    dismiss()
  }
  function dismiss() {
    // Defer only the automatic offer. The menu can still use the saved prompt.
    dismissed = true
    notice.hidden = true
  }
  function render() {
    const canInstall = ready && available && !installed && !appMode.matches
    if (menuItem) {
      menuItem.hidden = !canInstall
      menuItem.disabled = busy
    }
    const offer = promptEvent || safari || android
    notice.hidden = !canInstall || !offer || dismissed || deferred()
  }
  function markInstalled() {
    installed = true
    promptEvent = null
    render()
  }

  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    if (installed || typeof event.prompt !== 'function') return
    promptEvent = event
    available = true
    render()
  })
  win.addEventListener('appinstalled', markInstalled)
  appMode.addEventListener?.('change', render)
  win.addEventListener('storage', (event) => {
    if (event.key === reminderKey && deferred()) dismiss()
  })

  // Check even when automatic offers are paused. Recheck on menu open and
  // return from another tab, without delaying a user-initiated installation.
  async function checkInstalled() {
    if (!checkable || installed || checking) return
    checking = true
    try {
      const apps = await nav.getInstalledRelatedApps()
      if (apps.some(app => app.platform === 'webapp')) return markInstalled()
      available = true
      render()
    } catch {} // A browser that blocks the check may still send beforeinstallprompt.
    finally { checking = false }
  }
  checkInstalled()
  win.addEventListener('focus', checkInstalled)

  async function request() {
    if (!ready || !available || installed || appMode.matches || busy) return
    const event = promptEvent
    promptEvent = null
    busy = true
    dismiss()
    render()
    try {
      // Run synchronously from the tap. A native prompt can be used only once.
      if (typeof nav.install === 'function') {
        await nav.install()
        return markInstalled()
      }
      if (event) {
        const result = await event.prompt()
        const choice = result ?? await event.userChoice
        if (choice?.outcome === 'accepted') markInstalled()
        else if (choice?.outcome === 'dismissed') rememberLater()
        return
      }
    } catch (error) {
      if (error.name === 'AbortError') return rememberLater()
    } finally {
      busy = false
      render()
    }
    if (installed) return
    // Opening instructions does not confirm installation.
    rememberLater()
    showSteps(safari ? [
      'Safariの「共有」をタップします。',
      '「ホーム画面に追加」を選びます。',
      '「ウェブアプリとして開く」をオンにして「追加」をタップします。',
    ] : android ? [
      'Chromeのメニュー（︙）を開きます。',
      '「ホーム画面に追加」または「インストールしてショートカットを作成」を選びます。',
      '「インストール」をタップします。',
    ] : [
      'ブラウザのメニューまたはアドレスバーのインストールアイコンを開きます。',
      '「シンプル路線図」を選び、インストールを確認します。',
    ])
  }

  later.addEventListener('click', rememberLater)
  install.addEventListener('click', () => { if (!notice.hidden) request() })
  return {
    ready() { ready = true; render() },
    bindMenu(item) { menuItem = item; render(); checkInstalled() },
    request,
  }
}
