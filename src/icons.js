const paths = {
  search: 'M20 20l-5-5 M17 10a7 7 0 1 1-14 0a7 7 0 0 1 14 0',
  menu: 'M4.5 12h.15M12 12h.15M19.5 12h.15',
  walk: 'M14.6 3.6a1.55 1.55 0 1 1-3.1 0a1.55 1.55 0 1 1 3.1 0 M5 12l2-4 5-1 3 4 4 1M12 7l-2 7 4 2 1.8 5M10 14l-2 4-3 3',
  clock: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 6.5V12l4 2.5',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2a16 16 0 0 0 0 20a16 16 0 0 0 0-20',
  addCircle: 'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 0 1 19 0M12 7.5v9M7.5 12h9',
  checkCircle: 'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 0 1 19 0M7.5 12l3 3 6-6',
  external: 'M5 19 19 5M6 5h13v13',
  layers: 'M12 3l10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  star: 'M12 2.5l3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  close: 'M5 5l14 14M5 19L19 5',
  gps: 'M21 3 3 10.5l8.3 2.2 2.2 8.3z',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  train:
    'M5 14V6q0-3 3-3h8q3 0 3 3v8q0 3-3 3H8q-3 0-3-3M5 11h14M12 4v7M8 14h.2M16 14h.2M8 17l-3 4M16 17l3 4M7 20h10',
  time: 'M3 11a9 9 0 1 1 2.3 7M3 5v6h6M12 7v5l3 2',
  chevron: 'M9 5l7 7-7 7',
  back: 'M20 12H4l7-7M4 12l7 7',
  download: 'M12 3v12l5-5M12 15l-5-5M4 16v4h16v-4',
  share: 'M12 15V2l-4 4M12 2l4 4M7 9H4v12h16V9h-3',
  info: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 11v6M12 7h.1',
  stats: 'M4 20V10h3v10H4M11 20V4h3v16h-3M18 20v-7h3v7h-3',
  pin: 'M12 22Q4 14 4 10a8 8 0 1 1 16 0q0 4-8 12M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  fit: 'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',
  check: 'M4 12l5 5L20 6',
  edit: 'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
  north: 'M12 2l7 18-7-4-7 4z',
  sun: 'M18 12a6 6 0 1 1-12 0a6 6 0 1 1 12 0M12 1v2M12 21v2M1 12h2M21 12h2',
}
export function icon(name) {
  return (
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[name] +
    '"/></svg>'
  )
}
