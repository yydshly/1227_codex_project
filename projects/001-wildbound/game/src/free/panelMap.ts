import { fordIcon } from './atlas'
import { ford } from './delta'
import { LIMIT, member, riverHalf, riverX, type Point, type Savanna, type Site } from './model'
import { pointSigns, pointColors } from './panelKit'
import { foodKind, homeName, returnHome, huntReady } from './prideUi'
import { random, clamp } from '../core/math'
import { dynamicSites, migration, route, routeColor, escortColor, waterStatus } from './ecoUi'

type Pen = CanvasRenderingContext2D
const TAU = Math.PI * 2
function dot(g: Pen, x: number, y: number, r: number, c: string, line?: string) {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fillStyle = c
  g.fill()
  if (line) {
    g.strokeStyle = line
    g.lineWidth = 1.1
    g.stroke()
  }
}
function arrow(g: Pen, x: number, y: number, yaw: number, k: number, fill: string) {
  g.save()
  g.translate(x, y)
  g.rotate(yaw)
  g.scale(k, k)
  g.beginPath()
  g.moveTo(0, -10)
  g.lineTo(6, 7)
  g.lineTo(0, 4)
  g.lineTo(-6, 7)
  g.closePath()
  g.lineJoin = 'round'
  g.strokeStyle = '#422719'
  g.lineWidth = 3
  g.stroke()
  g.fillStyle = fill
  g.fill()
  g.restore()
}
function words(g: Pen, label: string, x: number, y: number, fill: string, size: number) {
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.font = '700 ' + size + 'px "Microsoft YaHei",sans-serif'
  g.strokeStyle = '#2f211ce8'
  g.lineWidth = 3
  g.lineJoin = 'round'
  g.strokeText(label, x, y)
  g.fillStyle = fill
  g.fillText(label, x, y)
}
function ring(g: Pen, x: number, y: number, r: number, color: string, thickness: number, fraction = 1) {
  g.beginPath()
  g.arc(x, y, r, -Math.PI / 2, TAU * fraction - Math.PI / 2)
  g.strokeStyle = color
  g.lineWidth = thickness
  g.stroke()
}
function trail(g: Pen, a: { x: number; y: number }, b: { x: number; y: number }, n: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = Math.hypot(dx, dy)
  if (length < 100) return
  g.save()
  g.translate(a.x, a.y)
  g.rotate(Math.atan2(dy, dx))
  const width = Math.min(3, 1.5 + n * 0.32)
  g.beginPath()
  g.moveTo(43, 0)
  g.quadraticCurveTo(length * 0.5, -34, length - 43, 0)
  g.lineWidth = width + 2
  g.strokeStyle = '#351a0eb8'
  g.stroke()
  g.lineWidth = width
  g.strokeStyle = '#d5edf4'
  g.stroke()
  arrow(g, length / 2, -17, Math.PI / 2, 0.82, '#d5edf4')
  g.restore()
}
function base(s: Savanna) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 768
  const g = tile.getContext('2d')!,
    rng = random(1907)
  g.scale(4, 4)
  g.translate(LIMIT, LIMIT)
  const ground = g.createLinearGradient(-LIMIT, -LIMIT, LIMIT, LIMIT)
  ground.addColorStop(0, '#b1925b')
  ground.addColorStop(0.46, '#927044')
  ground.addColorStop(0.9, '#bf8444')
  g.fillStyle = ground
  g.fillRect(-LIMIT, -LIMIT, 2 * LIMIT, 2 * LIMIT)
  // The relief stays fixed to terrain, independent of simulation and camera RNG.
  function patch(x: number, z: number, r: number, col: string) {
    const grad = g.createRadialGradient(x, z, r * 0.12, x, z, r)
    grad.addColorStop(0, col)
    grad.addColorStop(1, col.slice(0, 7) + '00')
    g.fillStyle = grad
    g.fillRect(x - r, z - r, r * 2, r * 2)
  }
  for (let i = 0; i < 115; i++)
    patch((rng() - 0.5) * 192, (rng() - 0.5) * 192, 5 + rng() * 25, rng() > 0.55 ? '#783f1d70' : '#ffdf864f')
  for (const t of s.sites) {
    if (['grove', 'grass', 'pond', 'den'].includes(t.kind))
      patch(t.x, t.z, t.r * 1.9, t.kind === 'grove' ? '#3c653bda' : '#7b9036c2')
    if (t.kind === 'rock') patch(t.x - 2, t.z + 2, t.r * 2.5, '#5f331cb5')
  }
  for (let i = 0; i < 24; i++) {
    g.beginPath()
    for (let z = -100; z < 103; z += 3)
      g.lineTo(i * 9 - 113 + Math.sin(z * 0.114 + i * 0.61) * 3 + Math.sin(z * 0.27 - i * 0.92) * 1.7, z)
    g.lineWidth = 0.18
    g.strokeStyle = '#fbd89640'
    g.stroke()
  }
  for (let i = 0; i < 7200; i++) {
    const x = (rng() - 0.5) * 192,
      z = (rng() - 0.5) * 192
    g.fillStyle = rng() < 0.5 ? '#522e1f21' : '#ffefae33'
    g.fillRect(x, z, rng() * 1.6 + 0.15, 0.22 + rng() * 0.34)
  }
  function river(w: number, c: string) {
    g.beginPath()
    for (let z = -100; z <= 100; z++) g.lineTo(riverX(z) - riverHalf(z) - w, z)
    for (let z = 100; z >= -100; z--) g.lineTo(riverX(z) + riverHalf(z) + w, z)
    g.closePath()
    g.fillStyle = c
    g.fill()
  }
  river(2, '#55723e99')
  river(0.65, '#ead58f')
  river(0, '#619a9b')
  river(-1.8, '#458291')
  for (const t of s.sites) {
    if (t.kind === 'pond' || t.kind === 'salt' || t.kind === 'grass') {
      g.save()
      g.translate(t.x, t.z)
      g.beginPath()
      for (let i = 0; i < 50; i++) {
        const a = (i * TAU) / 50,
          r = t.r * (0.96 + 0.05 * Math.sin(a * 4 + t.x) + 0.08 * Math.sin(a * 3 + t.z))
        g.lineTo(Math.sin(a) * r, Math.cos(a) * r)
      }
      g.closePath()
      g.fillStyle = t.kind === 'pond' ? '#55929a' : t.kind === 'salt' ? '#ddc6a5' : '#93a4419e'
      g.fill()
      g.strokeStyle = '#e6d993a0'
      g.lineWidth = 0.6
      g.stroke()
      g.restore()
    } else if (t.kind === 'grove') {
      for (let i = 0; i < 45; i++) {
        const d = Math.sqrt(rng()) * t.r,
          a = TAU * rng()
        dot(
          g,
          t.x + d * Math.cos(a),
          t.z + d * Math.sin(a),
          0.7 + rng(),
          rng() < 0.5 ? '#385f40a8' : '#617a38cf'
        )
      }
    } else if (t.kind === 'rock') {
      g.fillStyle = '#f3c693'
      g.beginPath()
      g.moveTo(t.x - 6, t.z + 2)
      g.lineTo(t.x, t.z - 6)
      g.lineTo(t.x + 5, t.z + 3)
      g.fill()
      g.fillStyle = '#533421aa'
      g.beginPath()
      g.moveTo(t.x, t.z - 6)
      g.lineTo(t.x + 1, t.z + 1)
      g.lineTo(t.x + 5, t.z + 3)
      g.fill()
    }
  }
  for (let i = 1; i < 8; i++) {
    g.beginPath()
    g.moveTo(-96 + 24 * i, -96)
    g.lineTo(-96 + 24 * i, 96)
    g.moveTo(-96, -96 + 24 * i)
    g.lineTo(96, -96 + 24 * i)
    g.strokeStyle = '#fff6d62e'
    g.lineWidth = 0.2
    g.stroke()
  }
  return tile
}
export class FieldMap {
  private tile?: HTMLCanvasElement
  private glyphs = new Map<string, Path2D>()
  private last = -Infinity
  private previousYaw = -1
  private site(g: Pen, x: number, z: number, b: Site, r: number, home: boolean) {
    const ink = home ? '#241512' : pointColors[b.kind]
    g.save()
    g.globalAlpha = home || b.seen ? 1 : 0.71
    dot(g, x, z, r, home ? '#ffd480' : '#291e1ade', home ? '#fff2bb' : ink)
    g.translate(x, z)
    g.scale(r / 16, r / 16)
    g.translate(-12, -12)
    if (!this.glyphs.has(b.kind)) this.glyphs.set(b.kind, new Path2D(pointSigns[b.kind]))
    g.strokeStyle = ink
    g.lineWidth = 2.7
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.stroke(this.glyphs.get(b.kind)!)
    g.restore()
  }
  draw(canvas: HTMLCanvasElement, s: Savanna, yaw: number, full = false) {
    if (!full && s.t >= this.last && s.t - this.last < 0.07 && Math.abs(yaw - this.previousYaw) < 0.015)
      return
    if (!full) {
      this.last = s.t
      this.previousYaw = yaw
    }
    this.tile ??= base(s)
    const size = full ? 612 : 176,
      half = size / 2,
      radius = full ? LIMIT : 42
    const scale = half / radius,
      c = Math.cos(yaw),
      sn = Math.sin(yaw)
    const source = full ? { x: 0, z: 0 } : s.animals[0]
    const pos = (p: Point) => {
      const x = (p.x - source.x) * scale,
        z = (p.z - source.z) * scale
      return { x: x * c + z * sn, y: z * c - x * sn }
    }
    const g = canvas.getContext('2d')!
    g.save()
    g.scale(canvas.width / size, canvas.height / size)
    g.translate(half, half)
    g.clearRect(-half, -half, size, size)
    if (!full) {
      g.beginPath()
      g.arc(0, 0, half - 4, 0, TAU)
      g.clip()
    }
    g.fillStyle = '#3f2d21'
    g.fillRect(-half, -half, size, size)
    g.save()
    g.rotate(-yaw)
    g.scale(scale, scale)
    g.translate(-source.x, -source.z)
    g.drawImage(this.tile, -LIMIT, -LIMIT, 2 * LIMIT, 2 * LIMIT)
    g.restore()
    for (const f of s.fires) {
      const p = pos(f)
      dot(g, p.x, p.y, f.r * scale, '#b73321b5', '#febe78')
    }
    const trip = route(s)
    if (full && s.eco) {
      for (const path of migration(s).paths.slice(0, 3)) trail(g, pos(path.from), pos(path.to), path.count)
    }
    for (const water of s.eco?.basins ?? []) {
      const site = s.sites[water.pond],
        p = pos(site)
      if (!full && Math.hypot(p.x, p.y) > half + 20) continue
      const r = site.r * scale + 3,
        status = waterStatus(water)
      ring(g, p.x, p.y, r, '#231b1cac', full ? 5 : 3)
      ring(g, p.x, p.y, r, status.color + '77', full ? 2.7 : 1.5)
      ring(g, p.x, p.y, r, status.color, full ? 3 : 1.8, water.wet / 100)
      if (full) words(g, status.label, p.x, p.y - 22, status.color, 13)
    }
    if (trip) {
      const p = pos(trip.point)
      if (full || Math.hypot(p.x, p.y) < half - 4) {
        ring(g, p.x, p.y, full ? 15 : 10, '#123f2e', full ? 5 : 3.5)
        ring(g, p.x, p.y, full ? 15 : 10, routeColor, full ? 3 : 2)
      }
    }
    for (const b of s.sites) {
      const p = pos(b),
        d = Math.hypot(p.x, p.y)
      if (!full && d > half - 10) continue
      if (b.id === ford) fordIcon(g, p.x, p.y, full)
      else this.site(g, p.x, p.y, b, full ? 10.8 : 7.5, b.id === s.home)
      if (full) {
        const w = b.id === ford ? 53 : b.name.length * 7 + 5
        const tx = clamp(p.x, -half + w, half - w),
          ty = p.y + 18
        const marked = s.eco?.refuge.includes(b.id)
        words(
          g,
          b.id === ford ? '南岸浅滩 › 湿地' : homeName(s, b),
          tx,
          ty,
          b === trip?.site ? routeColor : marked ? '#bbf398' : b.seen ? '#ffefc0' : '#f1e3c4ca',
          12.5
        )
        if (marked) words(g, '避火', tx, p.y - 19, '#bbf398', 12)
      }
    }
    for (const a of s.animals) {
      if (a.role === 'leader' || a.hp <= 0) continue
      const p = pos(a),
        d = Math.hypot(p.x, p.y)
      if (!full && d > half - 9) continue
      const near = Math.hypot(a.x - s.animals[0].x, a.z - s.animals[0].z)
      if (a.id === s.eco?.escort) {
        dot(g, p.x, p.y, full ? 8 : 5.5, '#533356', escortColor)
        dot(g, p.x, p.y, full ? 4 : 3, escortColor)
      } else if (a.role === 'hunter' && (near < 36 || s.pride?.raid === a.id || s.eco?.enemy === a.id)) {
        arrow(g, p.x, p.y, a.yaw - yaw, 0.64, '#ff6749')
      } else if (s.pride && a.role === 'wild' && foodKind(a.kind) && (near < 38 || a.id === s.pride.prey)) {
        if (a.id === s.pride.prey) {
          dot(g, p.x, p.y, 7, '#422617bb', '#ffe183')
          dot(g, p.x, p.y, 3.5, huntReady(s) ? '#b4ffbc' : '#ffcf7a')
        } else dot(g, p.x, p.y, full ? 3 : 2.6, '#fff9dd', '#4f3326')
      } else if (member(a)) {
        dot(g, p.x, p.y, a.role === 'young' ? 4 : 2.9, a.role === 'young' ? '#ffb5b1' : '#f6f7d9', '#43311f')
      }
    }
    const stops = full ? dynamicSites(s) : []
    if (full && stops.length) {
      const track = stops.map(pos)
      const keep = [...track, pos(s.animals[0])].map(({ x, y }) => ({ x, y, w: 14, h: 13 }))
      for (const d of s.sites) {
        const { x, y } = pos(d)
        keep.push({ x, y, w: 12, h: 12 }, { x, y: y + 18, w: d.name.length * 7, h: 8 })
        if (d.kind === 'pond' || s.eco?.refuge.includes(d.id)) keep.push({ x, y: y - 21, w: 15, h: 9 })
      }
      g.beginPath()
      for (const n of track) g.lineTo(n.x, n.y)
      g.setLineDash([5, 5])
      g.lineWidth = 2.5
      g.strokeStyle = routeColor
      g.stroke()
      g.setLineDash([])
      stops.forEach((site, i) => {
        const { x, y } = track[i]
        const at = trip?.site.name === site.name
        dot(g, x, y, at ? 12 : 10, '#23463e', routeColor)
        words(g, String(i + 1), x, y, routeColor, 13)
        // Names sit next to their numbered markers. Try four sides first, then
        // the corners where labels would otherwise cover a permanent landmark.
        const w = site.name.length * 7 + 1
        const options = [
          [0, -23],
          [0, 23],
          [w + 15, 0],
          [-w - 15, 0],
          [-w, -20],
          [w, -20],
          [-w, 20],
          [w, 20],
        ]
        const label = options
          .map(([dx, dy], i) => {
            const tx = clamp(x + dx, -half + w, half - w),
              ty = clamp(y + dy, -half + 12, half - 12)
            const cost = keep.reduce(
              (n, b) =>
                n + Math.max(0, b.w + w - Math.abs(b.x - tx)) * Math.max(0, b.h + 9 - Math.abs(b.y - ty)),
              i
            )
            return { x: tx, y: ty, w, h: 9, cost }
          })
          .sort((a, b) => a.cost - b.cost)[0]
        keep.push(label)
        words(g, site.name, label.x, label.y, routeColor, 13)
      })
    }
    for (const t of s.battle?.tracks || []) {
      if (t.wet || (!t.remaining && !t.loss)) continue
      const q = pos(t)
      if (!full && Math.hypot(q.x, q.y) > half - 12) continue
      ring(g, q.x, q.y, full ? 14 : 8, '#edaf7280', 2)
      words(g, t.loss ? '✧' : '×', q.x, q.y + 1, t.loss ? '#ffb2a2' : '#ffdf96', full ? 18 : 14)
    }
    const manual = trip?.focused ? undefined : (s.waypoint ?? (returnHome(s) ? s.sites[s.home] : undefined))
    const destination = manual ?? (trip && !trip.arrived ? trip.point : undefined)
    if (destination) {
      const p = pos(destination),
        max = half - (full ? 8 : 13),
        d = Math.hypot(p.x, p.y)
      const k = full ? 1 : Math.min(1, max / Math.max(0.01, d))
      const x = clamp(p.x * k, -max, max),
        y = clamp(p.y * k, -max, max),
        from = pos(s.animals[0])
      g.beginPath()
      g.moveTo(from.x, from.y)
      g.lineTo(x, y)
      g.setLineDash([3, 4])
      g.lineWidth = 1.8
      g.strokeStyle = manual ? '#ffefd4' : routeColor
      g.stroke()
      g.setLineDash([])
      g.save()
      g.translate(x, y)
      g.rotate(Math.PI * 0.25)
      g.fillStyle = manual ? '#ffd467' : routeColor
      g.strokeStyle = '#703419'
      g.lineWidth = 2
      g.fillRect(-5, -5, 10, 10)
      g.strokeRect(-5, -5, 10, 10)
      g.restore()
    }
    const player = s.animals[0],
      p = pos(player)
    if (!full) {
      const edge = g.createRadialGradient(0, 0, half * 0.63, 0, 0, half)
      edge.addColorStop(0, '#190d0600')
      edge.addColorStop(1, '#170904b3')
      g.fillStyle = edge
      g.fillRect(-half, -half, size, size)
      for (let n = 0; n < 32; n++) {
        const angle = (n * TAU) / 32 - yaw,
          x = Math.sin(angle),
          y = -Math.cos(angle)
        g.beginPath()
        g.moveTo(82 * x, 82 * y)
        g.lineTo((n % 8 ? 79 : 75) * x, (n % 8 ? 79 : 75) * y)
        g.strokeStyle = '#fff1c9ae'
        g.lineWidth = n % 8 ? 1 : 2
        g.stroke()
      }
      words(g, 'N', -sn * 70, -c * 70, '#fff3bf', 14)
    }
    arrow(g, p.x, p.y, player.yaw - yaw, full ? 1.55 : 1.12, '#fffbe4')
    g.restore()
  }
}
