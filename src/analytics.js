const id = 'G-9HXFCX9P8F'
const site = 'https://minoru-s.github.io/japan-rail-map/'
const key = 'tn-analytics'

// Keep the third-party tag out of the offline bundle and the map's startup path.
export function analytics(win = window) {
  const { document: doc, location, navigator } = win
  const url = location.origin + location.pathname
  if (win.top !== win || (url !== site && url !== site + 'index.html')) return () => {}

  const notice = doc.querySelector?.('#privacy-notice')
  const checkbox = doc.querySelector?.('#analytics-enabled')
  let loaded = false, choice = null
  try { choice = win.localStorage.getItem(key) } catch {}

  function tag() { win.dataLayer.push(arguments) }
  function render() {
    const allowed = choice === 'yes'
    if (notice) notice.hidden = choice !== null || !navigator.onLine
    if (checkbox) {
      checkbox.checked = allowed
      checkbox.parentElement.hidden = false
    }
    win['ga-disable-' + id] = !allowed
    if (!allowed || loaded || !navigator.onLine) return
    loaded = true
    win.dataLayer = win.dataLayer || []
    tag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'granted',
    })
    tag('js', new Date())
    // Shared links contain coordinates. Never use the raw URL or referrer.
    tag('config', id, {
      page_location: site,
      page_referrer: /^https?:\/\//i.test(doc.referrer) ? new URL(doc.referrer).origin : '',
      cookie_path: '/japan-rail-map/',
      cookie_prefix: 'railmap',
      cookie_domain: 'none',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    })
    const script = doc.createElement('script')
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
    doc.head.append(script)
  }
  function choose(yes) {
    choice = yes ? 'yes' : 'no'
    try { win.localStorage.setItem(key, choice) } catch {}
    render()
  }
  win.addEventListener('storage', e => {
    if (e.key === key || e.key === null) {
      choice = e.newValue
      render()
    }
  })
  win.addEventListener('online', render)
  win.addEventListener('offline', render)
  doc.querySelector?.('#analytics-yes')?.addEventListener('click', () => choose(true))
  doc.querySelector?.('#analytics-no')?.addEventListener('click', () => choose(false))
  checkbox?.addEventListener('change', () => choose(checkbox.checked))
  render()
  return choose
}
