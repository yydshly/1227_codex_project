import { nameOf } from './combat'
import { clamp } from '../core/math'
import { species } from '../data'
import type { FreeView } from './view'
import { heightOf } from './camera'
import {
  child,
  dist,
  facing,
  herd,
  member,
  type Animal,
  type Savanna,
  type CameraState,
  type Point,
  type Site,
} from './model'
import { pointColors } from './panelKit'
import { returnHome, homeName, stockHint, preyLabel, huntReady } from './prideUi'
import { MAX } from './life'
import { route, escort, routeColor, escortColor, showHunt } from './ecoUi'
type Box = [number, number, number, number]
export class Landmarks {
  private g: CanvasRenderingContext2D
  private width = 0
  private height = 0
  private top = 0
  private bottom = 0
  private reserved: Box[] = []
  private labels: Box[] = []
  private hotspots: { box: Box; point: Point }[] = []
  hit(x: number, y: number): Point | undefined {
    for (const {
      box: [l, t, r, b],
      point,
    } of this.hotspots) {
      if (x >= l && x <= r && y >= t && y <= b) return { x: point.x, z: point.z }
    }
  }
  private size = 0
  private hint = ''
  constructor(
    private canvas: HTMLCanvasElement,
    private game: HTMLElement
  ) {
    this.g = canvas.getContext('2d')!
  }
  private layout(s: Savanna) {
    const { canvas, g } = this,
      w = innerWidth,
      h = innerHeight
    if (w !== this.width || h !== this.height) {
      this.width = w
      this.height = h
      const dpr = Math.min(1.75, devicePixelRatio || 1)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      this.size = w < 690 ? 11.5 : clamp(0.011 * w, 12, 17)
      this.top = h < 500 ? 28 : 55
      this.bottom = h - (h < 480 ? 42 : w < 680 ? 136 : 85)
      this.hint = ''
      this.reserved = []
    }
    // Only measure once for a given layout. Projected markers never capture touches.
    const layoutKey = [
      s.hint,
      s.alert,
      s.prompt,
      this.game.querySelector('[data-label="feed"]')?.textContent,
      s.formation,
      s.pride?.prey,
      s.pride?.meat,
      s.eco?.target,
      this.game.querySelector('.f-route')?.hasAttribute('hidden'),
      this.game.querySelector('.f-tracking')?.hasAttribute('hidden'),
      this.game.querySelector('[data-label="hint"]')?.textContent,
      this.game.classList.contains('f-can-use'),
      s.animals[0].action === 'pounce',
    ].join('|')
    if (this.hint !== layoutKey || !this.reserved.length) {
      this.hint = layoutKey
      this.reserved = Array.from(
        this.game.querySelectorAll(
          '.f-health,.f-itinerary,.f-navigation,.f-sky,.f-play-tools,.f-controls,.f-alert,.f-center,.f-tracking'
        ),
        (e) => {
          const r = e.getBoundingClientRect()
          return [r.left - 5, r.top - 4, r.right + 5, r.bottom + 4] as Box
        }
      )
    }
    g.clearRect(0, 0, w, h)
    this.labels = this.reserved.slice()
    this.hotspots.length = 0
    g.font = '600 ' + this.size + 'px "Microsoft YaHei",sans-serif'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
  }
  private tag(
    px: number,
    py: number,
    label: string,
    color: string,
    urgent = false,
    edge = false,
    point?: Point
  ) {
    const { g, width: w, size } = this
    const half = g.measureText(label).width * 0.5 + size * 0.9,
      h = size * 1.94
    const x = clamp(px, half + 8, w - half - 8)
    for (const i of urgent ? [0, -1, 1, -2, 2] : [0, -1]) {
      const y = py + i * (h + 3),
        left = x - half,
        right = x + half
      if (
        y < this.top ||
        y + h > this.bottom ||
        this.labels.some(([a, b, c, d]) => right > a && left < c && y + h > b && y < d)
      )
        continue
      this.labels.push([left - 3, y - 3, right + 3, y + h + 4])
      if (point) this.hotspots.push({ box: [left - 2, y - 2, right + 2, y + h + 4], point })
      const r = h * 0.46
      g.beginPath()
      g.moveTo(x, y)
      g.arcTo(right, y, right, y + h, r)
      g.arcTo(right, y + h, left, y + h, r)
      g.arcTo(left, y + h, left, y, r)
      g.arcTo(left, y, right, y, r)
      g.closePath()
      g.fillStyle = urgent ? '#291912e0' : '#241d19bd'
      g.fill()
      g.lineWidth = 0.85
      g.strokeStyle = color + (urgent ? 'd9' : '56')
      g.stroke()
      g.fillStyle = color
      g.fillText(label, x, y + h * 0.525)
      if (!edge && i === 0) {
        g.beginPath()
        g.moveTo(x - 3, y + h + 2)
        g.lineTo(x + 3, y + h + 2)
        g.lineTo(x, y + h + 5)
        g.fill()
      }
      return true
    }
    return false
  }
  draw(s: Savanna, v: FreeView, c: CameraState, recruit?: Animal) {
    this.layout(s)
    const p = s.animals[0],
      k = child(s),
      { width: w, height: h } = this
    if (s.pride && (p.action === 'pounce' || k?.action === 'pounce')) return
    const guide = (
      aim: Point,
      title: string,
      color: string,
      above: number,
      click = true,
      radius = 0,
      showRange = true
    ) => {
      const a = v.project(aim.x, aim.z, above),
        d = dist(p, aim),
        remain = Math.ceil(d - radius)
      const target = !showRange
        ? title
        : radius > 0 && remain < 5
          ? remain > 0
            ? title + ' · 再走 ' + remain + ' m'
            : title + ' · 已到达'
          : title + ' · ' + Math.round(d) + ' m'
      if (!a.clip && a.x > 20 && a.x < w - 20 && a.y > 0 && a.y < this.bottom + 30) {
        if (this.tag(a.x, a.y - 38, target, color, true, false, click ? aim : undefined)) return
      }
      const yaw = facing(p, aim) - c.yaw
      const right = Math.sin(yaw),
        back = Math.cos(yaw) < 0
      const arrow = back
        ? Math.abs(right) < 0.38
          ? '↓'
          : right > 0
            ? '↘'
            : '↙'
        : Math.abs(right) < 0.38
          ? '↑'
          : right > 0
            ? '→'
            : '←'
      // A waypoint directly behind the camera would otherwise sit on the
      // player's shoulders. Keep it off to one side without changing its arrow.
      const side = back && Math.abs(right) < 0.66 ? (right > 0.2 ? 0.72 : -0.72) : right
      const x = w * 0.5 + side * (w * 0.47),
        y = clamp(h * (back ? 0.57 : 0.33), this.top + 30, this.bottom - 34)
      this.tag(x, y, arrow + ' ' + target, color, true, true, click ? aim : undefined)
    }
    const animal = (a: Animal, title: string, color: string, urgent = false) => {
      const at = v.project(a.x, a.z, heightOf(a) * 1.33 + 0.38)
      if (!at.clip && at.x > 0 && at.x < w)
        this.tag(at.x, at.y - 29, title, color, urgent, false, a.role === 'hunter' ? undefined : a)
    }
    const red = s.animals.find(
      (a) => a.id === (s.eco?.enemy || s.pride?.raid || s.enemy) && a.role === 'hunter'
    )
    if (red && dist(red, p) < 36) guide(red, nameOf(red), '#ffae8b', heightOf(red) * 1.48, false)
    const prey = s.animals.find((a) => a.id === s.pride?.prey && a.role === 'wild')
    const home = returnHome(s) ? s.sites[s.home] : undefined
    const hunt = showHunt(s)
    if (prey && hunt && (!home || s.pride?.scent))
      guide(
        prey,
        preyLabel(s, prey),
        huntReady(s) ? '#b4ffbc' : '#ffe09b',
        heightOf(prey) * 1.6,
        true,
        0,
        false
      )
    const trip = route(s),
      guest = escort(s)
    const hint =
      trip && s.hint?.includes(trip.site.name) ? undefined : s.sites.find((b) => s.hint?.includes(b.name))
    const objective = trip?.focused
      ? undefined
      : (s.waypoint ?? home ?? (hint === trip?.site ? undefined : hint))
    const label = (b: Site) => {
      const left = Math.ceil(dist(p, b) - b.r - 1.6)
      const hint = left > 0 && left < 5 ? '再走 ' + left + ' m' : stockHint(s, b)
      return homeName(s, b) + (hint ? ' · ' + hint : '')
    }
    const place = objective && s.sites.find((b) => dist(b, objective) < 0.1)
    if (objective && dist(p, objective) > 3)
      guide(
        objective,
        place ? homeName(s, place) : objective.name,
        '#ffe08e',
        1.2,
        true,
        place ? place.r + 1.6 : 0
      )
    if (!trip?.focused && home && home !== place) guide(home, '狮穴', '#ffd690', 1.3)
    const routeVisible =
      !objective &&
      trip &&
      !trip.arrived &&
      (trip.focused || ((!s.pride || s.pride.follow) && !(hunt && s.pride?.ready)))
    if (routeVisible && trip.point !== guest) {
      guide(trip.point, trip.name, routeColor, 1.2, true, trip.radius, false)
    }
    if (guest && s.eco!.step < 3) {
      const label = guest.name + (s.eco?.enemy ? ' · 遇险' : s.eco?.trust === 0 ? ' · 受惊' : '')
      if (dist(p, guest) > 12 && (!objective || s.eco?.enemy || s.eco?.trust === 0))
        guide(guest, label, escortColor, heightOf(guest))
      else animal(guest, label, escortColor, true)
    }
    if (k) {
      const d = dist(k, p)
      if (d > 13) {
        if (!home && (!s.pride || s.pride.follow)) guide(k, k.name, '#ffd1bf', heightOf(k))
      } else animal(k, s.pride ? k.name : k.name + ' · ' + Math.floor(k.bond), '#ffdbcd', true)
    }
    if (recruit && recruit !== guest) {
      const salt = recruit.kind === 'elephant' || recruit.kind === 'buffalo'
      const blocked =
        herd(s).length >= MAX
          ? '队伍已满'
          : s.water <= 12 || s.food <= 12
            ? '缺食水'
            : salt && !s.salt
              ? '缺盐'
              : ''
      const fee = salt ? '4 食 1 盐' : '4 食'
      animal(
        recruit,
        species[recruit.kind].name + ' · ' + (blocked || '招募 ' + fee),
        blocked ? '#ffb998' : '#ffd888',
        true
      )
    }
    const nearest = s.sites
      .filter(
        (b) =>
          b !== place && b !== home && !(routeVisible && trip.site === b) && dist(b, p) < (w < 650 ? 20 : 29)
      )
      .sort((a, b) => dist(p, a) - dist(p, b))
    for (const b of nearest.slice(0, w < 650 ? 1 : 3)) {
      const pt = v.project(b.x, b.z, b.kind === 'grove' ? 3.4 : 1.1)
      if (pt.clip || pt.x < 10 || pt.x > w - 10 || dist(p, b) < 4) continue
      const tag = label(b)
      this.tag(
        pt.x,
        pt.y - 28,
        tag === b.name ? tag + ' · ' + Math.round(dist(p, b)) + ' m' : tag,
        pointColors[b.kind],
        false,
        false,
        b
      )
    }
    const shown = new Set([recruit?.kind, prey?.kind])
    let labels = 0
    for (const a of s.animals) {
      if (a === red || a === p || a === k || a === recruit || a === guest || a.hp <= 0 || a.kind === 'egret')
        continue
      const d = dist(p, a)
      if (d > 22) continue
      if (a.role === 'hunter' && d < 15) {
        animal(a, nameOf(a), '#ffb995')
        continue
      }
      if (a.role === 'herd' && a.rescued === true) {
        animal(a, '护卫 · ' + a.name, '#a8f2cb')
        continue
      }
      if (member(a) && a.hp < 47) {
        animal(a, a.name + ' · ' + Math.ceil(a.hp), '#ffb59a')
        continue
      }
      if (!member(a) && !shown.has(a.kind) && labels < (w < 690 ? 1 : 2)) {
        shown.add(a.kind)
        labels++
        animal(a, species[a.kind].name, '#fff1cf')
      }
    }
  }
}
