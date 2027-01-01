import { passengerOperator, routeName, lineSubtitle } from './passenger-names.js'
import { esc as h } from './model.js'
import { stationResources } from './official.js'
import { stationStyle } from './branding.js'
import { icon } from './icons.js'

// One 常磐線 shape serves both the rapid and local trains. The number
// identifies the service even at the boundary with the blue intercity line.
// https://www.jreast.co.jp/map/pdf/map_tokyo.pdf (22, 23)
const jobanBadgeColors = { JJ: '#00c18a', JL: '#a8a49e' }

// Preserve every number on shared platforms, including line-specific badge colors.
export function badge(l, id) {
  const { color, code } = stationStyle(l, id)
  const numbers = (l.numbers?.[id] || code || '').split('・')
  return numbers.map((text) => {
    const joban = l.operator === '東日本旅客鉄道' && l.name === '常磐線'
    const section = l.brand?.sections.find((s) => s.code && text.startsWith(s.code))
    const ink = (joban && jobanBadgeColors[text.slice(0, 2)]) || section?.color || color
    const shape = !text ? 'dot' : l.solidBadge ? 'solid' : code?.length === 1 && text.length <= 3 ? 'circle' : ''
    return '<em class="badge ' + shape + '" style="--line:' + h(ink) + '">' + h(text) + '</em>'
  }).join('')
}

const marker = (l, id) => {
  const { color, code } = stationStyle(l, id)
  return l.numbers?.[id] || code
    ? badge(l, id)
    : '<i class="rail-icon" style="--line:' + h(color) + '">' + icon('train') + '</i>'
}
const listing = (name, detail) =>
  '<span><b>' + h(name) + '</b>' + (detail ? '<small>' + h(detail) + '</small>' : '') + '</span>'
const stationRow = (action, id, symbol, label, detail) =>
  '<button class="row" data-act="' + action + '" data-id="' + h(id) + '">' +
  '<span class="route-symbol">' + symbol + '</span>' + listing(label, detail) + icon('chevron') + '</button>'

function guideRoutes(lines, id) {
  return '<span class="guide-routes">' + lines.map((line) => {
    const name = routeName(line, id)
    return '<span class="guide-route">' + badge(line, id) +
      (name === passengerOperator(line, id) ? '' : '<span>' + h(name) + '</span>') + '</span>'
  }).join('') + '</span>'
}

function guideLink(resource, title, routes = '') {
  const { operator, url, label } = resource
  const warning = url.startsWith('http:') ? '（HTTP）' : ''
  return '<a class="guide-link" href="' + h(url) + '" target="_blank" rel="noopener noreferrer"' +
    ' aria-label="' + h(operator + ' ' + label + warning) + '">' + routes +
    '<span class="guide-destination">' + h(title + warning) + icon('external') + '</span></a>'
}

function guideList(station, resources) {
  const companies = new Map()
  for (const resource of resources) {
    if (!/^https?:\/\//.test(resource.url)) continue
    if (!companies.has(resource.operator)) companies.set(resource.operator, [])
    companies.get(resource.operator).push(resource)
  }
  const linesFor = (resource) => station.lines.filter((l) => resource.lineIds.includes(l.id))
  return [...companies].map(([operator, links]) => {
    const first = links[0]
    // Separate platform pages (e.g. 天王寺) each need their own route badges.
    if (links.some((link) => link.lineIds.some((id) => !first.lineIds.includes(id)))) {
      return '<div class="guide-group guide-split"><b>' + h(operator) + '</b>' +
        links.map((link) => guideLink(link, link.direct ? '駅情報' : '路線案内',
          guideRoutes(linesFor(link), station.id))).join('') + '</div>'
    }
    // A joint station may have only one link. Keep each company's numbers
    // underneath its own name without duplicating the shared destination.
    const lines = linesFor(first)
    const brands = new Set(lines.map((line) => passengerOperator(line, station.id)))
    const actions = links.map((link) =>
      guideLink(link, link.direct ? link.label : '路線案内')).join('')
    return '<div class="guide-group' + (links.length === 1 ? ' guide-single' : '') + '">' +
      [...brands].map((brand, i) => {
        const served = lines.filter((l) => passengerOperator(l, station.id) === brand)
        const inline = served.length === 1 && routeName(served[0], station.id) === brand
        const routes = guideRoutes(served, station.id)
        return '<div class="guide-head"><span class="guide-brand"><b>' + h(brand) + '</b>' +
          (inline ? routes : '') + '</span>' +
          (i ? '' : '<div class="guide-actions">' + actions + '</div>') + '</div>' +
          (inline ? '' : routes)
      }).join('') + '</div>'
  }).join('')
}

export function visitLabel(visited) {
  return icon(visited ? 'checkCircle' : 'addCircle') + (visited ? '訪問済み' : '訪問済みにする')
}

export function stationContent(net, s, current, visited, service) {
  const walks = net.walks.filter((pair) => pair.includes(s.id))
    .map((pair) => net.stations.get(pair.find((id) => id !== s.id))).filter(Boolean)
  const resources = current ? stationResources(s) : []
  let back = ''
  if (service) {
    const status = service.display.some.has(s.id) ? '一部停車' : service.display.stops.has(s.id) ? '停車' : '通過'
    back = '<button class="service-return" data-act="serviceReturn">' + icon('back') +
      h(service.name) + ' ・ ' + status + '　停車駅に戻る</button>'
  }
  const lines = '<div class="station-list">' + s.lines.map((line) =>
    stationRow('line', line.id, marker(line, s.id), routeName(line, s.id), lineSubtitle(line, s.id)),
  ).join('') + '</div>'
  const routes = { id: 'routes', name: '路線一覧', count: s.lines.length, html: lines }
  const pages = resources.length ? [{
    id: 'guide', name: '時刻表・駅情報',
    html: '<h3 id="official-links">公式サイト<small>' + icon('globe') + '要通信</small></h3>' +
      '<div class="station-list">' + guideList(s, resources) + '</div>',
  }] : [routes]
  if (walks.length) {
    const links = walks.map((other) => {
      const info = [...new Set(other.lines.map((l) =>
        other.name === s.name ? routeName(l, other.id) : passengerOperator(l, other.id),
      ))]
      return stationRow('station', other.id, '<i class="link-symbol">' + icon('walk') + '</i>',
        other.name, info.join('・'))
    }).join('')
    pages.push({ id: 'walk', name: '徒歩乗換', count: walks.length,
      html: '<div class="station-list">' + links + '</div>' +
        '<p>点線は乗換駅のつながりを示します。徒歩経路や運賃の扱いは各社の案内をご確認ください。</p>' })
  }
  if (resources.length) pages.push(routes)
  pages[0].html = back + pages[0].html
  const tabs = pages.length < 2 ? '' :
    '<div class="station-tabs" role="tablist" aria-label="駅情報">' +
      pages.map(({ id, name, count }, i) =>
        '<button role="tab" id="tab-' + id + '" data-act="' + (id === 'guide' ? 'guide' : 'stationTab') +
        '" data-id="' + id + '" aria-controls="page-' + id + '" aria-selected="' + !i +
        '" tabindex="' + (i ? -1 : 0) + '">' + name +
        (count ? '<span>' + count + '</span>' : '') + '</button>').join('') + '</div>'
  const panes = pages.map(({ id, html }, i) =>
    '<div class="station-page" id="page-' + id + '"' +
    (tabs ? ' role="tabpanel" aria-labelledby="tab-' + id + '"' : '') +
    (i ? ' hidden' : '') + '>' + html + '</div>').join('')
  const footer = current ? '<div class="visit-action"><button data-act="visit" data-id="' + h(s.id) +
    '" aria-pressed="' + visited + '">' + visitLabel(visited) + '</button></div>' : ''
  return tabs + '<div class="station-pages">' + panes + '</div>' + footer
}

export function switchStationTab(sheet, id, focus = false) {
  for (const tab of sheet.querySelectorAll('[role=tab]')) {
    const selected = tab.dataset.id === id
    tab.setAttribute('aria-selected', String(selected))
    tab.tabIndex = selected ? 0 : -1
    sheet.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !selected
    if (focus && selected) tab.focus({ preventScroll: true })
  }
}

export const grabber = '<button class="grabber" data-act="resizeStation" aria-label="駅情報を広げる" aria-expanded="false"></button>'

export function resizeStation(sheet, expand) {
  const handle = sheet.querySelector('.grabber')
  if (!handle) return
  sheet.classList.toggle('expanded', expand)
  handle.setAttribute('aria-expanded', String(expand))
  handle.setAttribute('aria-label', expand ? '駅情報を縮める' : '駅情報を広げる')
}

// Keep gestures on the title and handle. The lists scroll natively and the map is independent.
export function bindStationSheet(sheet, dismiss) {
  const handle = sheet.querySelector('.grabber')
  const bar = sheet.querySelector('.bar')
  const pages = sheet.querySelector('.station-pages')
  const observer = new ResizeObserver(() => {
    const active = pages.querySelector('.station-page:not([hidden])')
    bar.style.touchAction = bar.scrollHeight > bar.clientHeight + 1 ? 'pan-y' : ''
    if (sheet.classList.contains('dragging') || !active) return
    handle.hidden = active.scrollHeight <= active.clientHeight + 1 && !sheet.classList.contains('expanded')
  })
  observer.observe(bar)
  for (const page of pages.children) observer.observe(page)
  for (const el of [handle, bar]) {
    let drag
    el.onpointerdown = (e) => {
      if (!e.isPrimary || e.button || (el === bar && (e.target.closest('button') || bar.scrollHeight > bar.clientHeight + 1))) return
      if (!matchMedia('(max-width: 740px) and (min-height: 521px)').matches) return
      el.setPointerCapture(e.pointerId)
      drag = { y: e.clientY, height: sheet.offsetHeight, expanded: sheet.classList.contains('expanded') }
    }
    el.onpointermove = (e) => {
      if (!drag || !e.isPrimary) return
      const dy = e.clientY - drag.y
      if ((Math.abs(dy) < 6 || (dy < 0 && handle.hidden)) && !drag.moved) return
      drag.moved = true
      sheet.classList.add('dragging')
      sheet.style.setProperty('--drag-height', Math.max(160, drag.height - dy) + 'px')
    }
    function finish(e) {
      if (!drag || !e.isPrimary) return
      const dy = e.clientY - drag.y
      const { expanded, moved } = drag
      drag = null
      sheet.classList.remove('dragging')
      sheet.style.removeProperty('--drag-height')
      if (!moved || e.type !== 'pointerup') return
      // Prevent a pointer-generated click toggling the height again at release.
      el.onclick = (event) => {
        if (event.detail) event.stopPropagation()
        el.onclick = null
      }
      setTimeout(() => { el.onclick = null }, 350)
      if (dy > 72 && !expanded) dismiss()
      else if (Math.abs(dy) > 30 && !handle.hidden) resizeStation(sheet, dy < 0)
    }
    el.onpointerup = el.onpointercancel = el.onlostpointercapture = finish
  }
  return () => {
    observer.disconnect()
    sheet.style.removeProperty('--drag-height')
  }
}
