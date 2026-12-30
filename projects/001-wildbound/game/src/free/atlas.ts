import { dist, type Savanna, type Point } from './model'
import { banks, gate, gauge, shore, river } from './river'
import { ford } from './delta'
import { safe } from './panelKit'
import { random } from '../core/math'

export const region = (s: Savanna) => (s.delta?.inside ? shore(s.animals[0]) : '非洲草原')
export function layers(s: Savanna, world: boolean) {
  return `<div class="at-layers"><nav><button data-free="map" aria-pressed="${!world}">区域地图</button><button data-free="world" aria-pressed="${world}">世界地图</button></nav><strong>⌖　${region(s)}</strong><span>${world ? '家族迁居路线' : '点图标记 · 点前往出发'}</span></div>`
}
// Both areas have their own metre grid. The overview is a schematic with
// projected homes, destinations and a route joining the two actual fords.
export function overview(s: Savanna) {
  const d = s.delta,
    wet = !!d?.inside,
    p = s.animals[0],
    count = (d?.visits || 0) * 2 - Number(wet)
  const plain = (a: Point) => ({ x: 166 + a.x * 1.52, y: 178 + a.z * 1.6 })
  const delta = (a: Point) => ({ x: 494 + a.x * 1.91, y: 172 + a.z * 1.97 })
  const a = plain(s.sites[ford]),
    b = delta(banks[gate])
  const place = wet ? delta(p) : plain(p)
  const home = s.sites[s.home],
    den = banks[d?.den ?? -1]
  const rng = random(8354)
  const pin = (at: { x: number; y: number }, color: string, glyph: string) =>
    `<g transform="translate(${at.x} ${at.y})"><circle r="12" fill="#271a14" stroke="${color}" stroke-width="2"/><text y="5" font-size="15" fill="${color}" text-anchor="middle">${glyph}</text></g>`
  const path = Array.from({ length: 69 }, (_, i) => {
    const z = i * 2 - 68,
      t = delta({ x: river(z), z })
    return `${t.x},${t.y}`
  }).join(' ')
  const trees = Array.from({ length: 90 }, (_, i) => {
    const x = i < 55 ? 31 + rng() * 255 : 400 + rng() * 217,
      y = 67 + rng() * 230
    if (Math.abs(x - 494) < 25 || Math.abs(y - 225) < 16) return ''
    return `<g transform="translate(${x} ${y}) scale(${0.4 + rng() * 0.76})"><path d="M0 2V-7L-6 -12M0 -6L5 -10" stroke="#583d23" stroke-width="1.7" fill="none"/><path d="M-11 -9Q-9 -17 2 -15Q9 -15 11 -10Q2 -7 -11 -9" fill="#35452a"/></g>`
  }).join('')
  const next = wet ? '非洲草原' : '千羽湿地'
  const bank = wet ? banks[gate] : s.sites[ford]
  const heading = region(s)
  const current = (w: boolean) => (w === wet ? '当前位置' : '')
  const info = (w: boolean, placeName: string, status: string, house?: string) =>
    `<button data-free="${w === wet ? 'map' : 'river'}" class="at-area ${w === wet ? 'at-current' : ''}"><span>${current(w) || '迁往'}</span><b>${placeName}　›</b><small>${status}</small><small>家园 · ${house || '尚未安家'}</small></button>`
  return `<div class="at-grid"><div><svg class="at-art" viewBox="0 0 660 348" role="img" aria-label="草原南岸浅滩通往湿地回风渡，当前位于${heading}">
 <defs>
 <linearGradient id="at-land" x2="1" y2=".55"><stop stop-color="#bd8443"/><stop offset=".39" stop-color="#d8b469"/><stop offset=".6" stop-color="#9aab71"/><stop offset="1" stop-color="#638e71"/></linearGradient>
 <pattern id="at-net" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M42 0H0V42" fill="none" stroke="#fff1ae" opacity=".28"/></pattern>
 <g id="at-mountain"><path d="M-18 0L-2 -23L17 0" fill="#764e35"/><path d="M-18 0L-2 -23L-4 -9L5 0" fill="#efbb78"/></g></defs>
 <path fill="url(#at-land)" d="M0 0H660V348H0Z"/>
 <path d="M320 -5Q250 74 317 110T356 232Q304 292 351 360" fill="none" stroke="#7b502c" opacity=".4" stroke-width="34"/>
 <path d="M0 40Q64 21 90 113T213 164T279 339M648 66Q543 53 554 133T571 338" stroke="#e6c278" fill="none" opacity=".38" stroke-width="29"/>
 <rect width="660" height="348" fill="url(#at-net)"/>
 ${trees}
 ${Array.from({ length: 14 }, (_, i) => `<use href="#at-mountain" x="${312 + 24 * Math.sin(i * 4) + Math.sin(i * 0.45) * -17}" y="${i * 27}"/>`).join('')}
 <g fill="none" stroke-linecap="round" stroke-linejoin="round">
 <path d="M220 -20Q270 70 222 153T${a.x} ${a.y}T210 365" stroke="#487570" stroke-width="13"/>
 <path d="M489 110Q438 106 448 201T420 353M492 156Q566 219 545 359M503 211Q454 276 484 349" stroke="#32716f" stroke-width="11"/>
 <polyline points="${path}" stroke="#275764" stroke-width="27"/><polyline points="${path}" stroke="#62a59b" stroke-width="17"/>
 ${s.sites
   .filter((t) => t.kind === 'pond')
   .map(
     (t) =>
       `<ellipse cx="${plain(t).x}" cy="${plain(t).y}" rx="13" ry="8" fill="#457e7c" stroke="#b4c895" stroke-width="3"/>`
   )
   .join('')}
 <path d="M${a.x} ${a.y}Q330 155 ${b.x} ${b.y}" stroke="#4d3119" stroke-width="7"/><path d="M${a.x} ${a.y}Q330 155 ${b.x} ${b.y}" stroke="#ffdb82" stroke-width="4" stroke-dasharray="6 9"/></g>
 <g class="at-names"><text x="132" y="48">非洲草原</text><text x="508" y="44">裂石河谷</text><text x="545" y="311">千羽湿地</text>
 <g font-size="16"><text x="${a.x - 42}" y="${a.y + 38}">南岸浅滩</text><text x="${b.x - 22}" y="${b.y + 37}">回风渡</text></g></g>
 ${pin(a, '#82e3da', '≈')}${pin(b, '#82e3da', '≈')}
 ${(s.battle?.tracks || [])
   .filter((t) => t.loss || t.remaining > 0)
   .slice(0, 8)
   .map((t) => pin(t.wet ? delta(t) : plain(t), t.loss ? '#f9977c' : '#ffd072', t.loss ? '✧' : '×'))
   .join('')}
 ${home ? pin(plain(home), '#ffe9a0', '⌂') : ''}${den ? pin(delta(den), '#ffe9a0', '⌂') : ''}
 <g transform="translate(${place.x} ${place.y})"><circle r="20" fill="#ffefb44f" stroke="white" stroke-width="2"/><path d="M0 -14L-10 10L0 6L10 10Z" transform="rotate(${(p.yaw * 180) / Math.PI})" fill="white" stroke="#211810" stroke-width="2.5"/></g>
 </svg><div class="at-key">▲ 你的位置　 ⌂ 家园　 ≈ 渡口　 ┈ 迁居路线 ${s.battle?.tracks.length ? '　× 猎场　✧ 故人' : ''}<small>区域示意 · 非等比例</small></div></div>
 <aside><small>第 ${s.generation} 代　/　渡河 ${count} 次</small><h3>${safe(p.name)}一家的足迹</h3>
 ${info(false, '非洲草原', `已探索 ${s.sites.filter((t) => t.seen).length} / ${s.sites.length} 处`, home?.name)}
 ${info(true, '河谷与湿地', d ? `${gauge(d)[0]} · 已探索 ${banks.filter((_, i) => d.visitsMask & (1 << i)).length} / 12 处` : '尚未抵达 · 洪水与伏击', den?.name)}
 <button class="at-cross" data-free="river">迁往${next}　›<small>${bank.name} · ${Math.ceil(dist(p, bank))} 米</small></button></aside></div>
 <div class="at-notes">${(d?.notes || [])
   .filter((n) => /渡|河|浅滩|湿地|鳄鱼|水流|水花/.test(n))
   .slice(0, 4)
   .map((t) => `<p>${safe(t)}</p>`)
   .join('')}</div>`
}

export function fordIcon(g: CanvasRenderingContext2D, x: number, y: number, full: boolean) {
  g.save()
  g.translate(x, y)
  g.fillStyle = '#113b3d'
  g.strokeStyle = '#abf3db'
  g.lineWidth = 1.65
  g.beginPath()
  g.arc(0, 0, full ? 11.5 : 8, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  g.font = 'bold ' + (full ? 18 : 14) + 'px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ceffeb'
  g.fillText('≈', 0, 0)
  g.restore()
}
