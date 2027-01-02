const id = 'G-9HXFCX9P8F'
const site = 'https://minoru-s.github.io/japan-rail-map/'

// Called once after the map is ready. Do not replay offline visits on reconnect.
export function analytics(win = window) {
  const { document: doc, location, navigator } = win
  const url = location.origin + location.pathname
  if (win.top !== win || !navigator.onLine || (url !== site && url !== site + 'index.html')) return
  if (win['ga-disable-' + id] || navigator.globalPrivacyControl) return
  // Keep refusals from the previous version. Never write a consent choice.
  try {
    if (win.localStorage.getItem('tn-analytics') === 'no') return
  } catch { return }

  win.dataLayer = win.dataLayer || []
  function tag() { win.dataLayer.push(arguments) }
  // No analytics storage for the EEA, UK or Switzerland.
  tag('consent', 'default', {
    analytics_storage: 'denied',
    region: [
      'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
      'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
      'IS', 'LI', 'NO', 'GB', 'CH',
    ],
  })
  tag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  })
  tag('js', new Date())
  // Use GA4's initial page view. Map interactions never emit custom events.
  tag('config', id, {
    page_location: site,
    page_referrer: '',
    cookie_path: '/japan-rail-map/',
    cookie_prefix: 'railmap',
    cookie_domain: 'none',
    cookie_expires: 0,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  })
  const script = doc.createElement('script')
  script.async = true
  script.referrerPolicy = 'no-referrer'
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
  doc.head.append(script)
}
