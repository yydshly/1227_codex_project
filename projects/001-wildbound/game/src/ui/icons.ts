const lines: Record<string, string> = {
  leap: '<path d="M3 18C7 5 14 2 21 10M15.5 10H21V4.5M9 19v-5h6v5M5 19h14"/>',
  charge: '<path d="m7 5 7 7-7 7m8-14 7 7-7 7M2 12h6"/>',
  volume: '<path d="M3 9v6h4l5 4V5L7 9zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9zM17 9l5 6m0-6-5 6"/>',
  gear: '<path d="m10 2-.6 2.5-2.1.9-2.2-1.1-2.5 3.9 1.9 1.7v3.9L2.6 15.6l2.5 4 2.5-1 2 .9.5 2.5h4l.6-2.5 2.1-.9 2.4 1 2.3-4-1.9-1.7v-3.8l1.9-1.9-2.4-3.9-2.5 1.1-2-.9L14 2z"/><circle cx="12" cy="12" r="3.3"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/>',
  shrink: '<path d="M4 9h5V4m11 5h-5V4m5 11h-5v5M4 15h5v5"/>',
  pause: '<path d="M8.5 5.5v13m7-13v13" stroke-width="3.4"/>',
  play: '<path d="M6 3.5v17l14-8.5z" stroke="none" fill="currentColor"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5 9-11"/>',
  back: '<path d="M21 12H4m7-7-7 7 7 7"/>',
  atlas:
    '<path d="M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14M5 9l4 .6M5 13l4 .6"/>',
  journal: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  camp: '<path d="m10 3 11 17H3L14 3M8 20l4-7 4 7"/>',
  mountain: '<path d="m1 20 9-16 6 10 3-4 4 10H1ZM7 10l3 1 2-2"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  moon: '<path d="M20 14A9 9 0 1 1 10 3a8 8 0 0 0 10 11Z"/>',
  wind: '<path d="M2 8h12a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2-4M5 16h9a2.8 2.8 0 1 1-2.7 3"/>',
  leaf: '<path d="M5 18C0 4 14 6 21 3c-1 7 0 20-14 16M3 22l12-12"/>',
  drop: '<path d="M12 2C9 8 5 11 5 15a7 7 0 1 0 14 0c0-4-4-7-7-13Z"/><path d="M8.5 15a4 4 0 0 0 2.5 3"/>',
  bolt: '<path d="M14 2 4 14h7l-1 8 10-13h-7Z"/>',
  shield: '<path d="M4 5c4 0 6-2 8-3 2 1 4 3 8 3v7c-1 6-5 8-8 10-3-2-7-4-8-10z"/>',
  signal:
    '<circle cx="12" cy="12" r="2.2"/><path d="M7.6 7.3a6.4 6.4 0 0 0 0 9.4m8.8 0a6.4 6.4 0 0 0 0-9.4M5 4a10 10 0 0 0 0 16m14 0a10 10 0 0 0 0-16"/>',
  herd: '<g fill="currentColor" stroke="none"><ellipse cx="4.1" cy="10" rx="2.3" ry="3.2" transform="rotate(-25 4 10)"/><ellipse cx="9" cy="5.8" rx="2.35" ry="3.3"/><ellipse cx="15" cy="5.8" rx="2.35" ry="3.3"/><ellipse cx="20" cy="10" rx="2.3" ry="3.2" transform="rotate(25 20 10)"/><path d="M12 10c4.3 0 9.8 8.1 6.5 10.6-2 1.7-4.1-.4-6.5-.4s-4.5 2.1-6.6.4C2 18.1 7.6 10 12 10"/></g>',
  eye: '<path d="M2 12Q12-3 22 12 12 27 2 12"/><circle cx="12" cy="12" r="3.4"/>',
  feather: '<path d="M3 22 16 8M6 18v-6L15 3a4 4 0 0 1 6 6l-3 3h-4l1 2-4 4Z"/>',
  heart: '<path d="M12 21 3 12C-2 4 8 1 12 7c4-6 14-3 9 5Z"/>',
  amber: '<path d="m8 2 9 2 5 8-8 10-9-4-3-8ZM5 18l3-8 9-6m-9 6 6 12"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"/>',
  copy: '<rect x="8" y="8" width="13" height="14" rx="2.5"/><path d="M15 5V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.5 2.5Q12 12 12 14m0 3h.01"/>',
  photo: '<path d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="4"/>',
  download: '<path d="M4 17v4h16v-4M12 3v13m-5-5 5 5 5-5"/>',
  repeat: '<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
  home: '<path d="m2 12 10-9 10 9m-17-3v12h5v-7h4v7h5V9"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  minus: '<path d="M4 12h16"/>',
  up: '<path d="M5 15l7-7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
}
export const icon = (id: string) =>
  '<svg class="ico" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  (lines[id] ?? lines.herd) +
  '</svg>'
export const action = (name: string, label: string, body: string, cl = 'circle') =>
  '<button class="' +
  cl +
  '" data-action="' +
  name +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '">' +
  body +
  '</button>'
export const round = (name: string, label: string, i = name, cl = 'circle') =>
  action(name, label, icon(i), cl)
