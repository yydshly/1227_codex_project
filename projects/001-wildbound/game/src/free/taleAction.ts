import { stopAt } from './territory'
import { clamp } from '../core/math'
import { basin } from './ecology'
import { kin, lineageEvent } from './lineage'
import { child, dist, facing, LIMIT, type Point, type Savanna } from './model'
import { deep, fx, meter, radial, say, walkable } from './range'
import { obstacles } from './sceneryObstacles'

type Field = 'escort' | 'drive' | 'shelter'
export const isField = (phase: string): phase is Field =>
  phase === 'escort' || phase === 'drive' || phase === 'shelter'
export interface FieldState {
  kind: Field
  // For the round-up and rescue this is a living animal's position, not a
  // destination. For the windbreak it is the tucked-in child's resting place.
  at: Point
  bend: Point
  end: Point
  pulse: number
  helper: boolean
}
const hold = 1.85
const limit = { escort: 24, drive: 24, shelter: 19 }
const center = (p: Point) => ({ x: p.x, z: p.z })
const behind = (p: Point, next: Point) => radial(p, facing(next, p), 2.65)

// Survey clear lanes in both directions. Treat a whole swept segment as
// occupied, so a usable endpoint cannot hide a rock on the approach.
function stage(s: Savanna, kind: Field) {
  const p = s.animals[0],
    k = child(s)!
  const local = obstacles.filter((o) => dist(o, p) < o.r + 19)
  const pressure = (a: Point, b: Point) => {
    if (Math.max(Math.abs(b.x), Math.abs(b.z)) > LIMIT - 0.4) return 1e6
    const dx = b.x - a.x,
      dz = b.z - a.z
    let cost = deep(b) ? 60 : 0
    for (const o of local) {
      const t = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / Math.max(0.01, dx * dx + dz * dz), 0, 1)
      const gap = Math.hypot(o.x - a.x - dx * t, o.z - a.z - dz * t) - o.r
      cost += Math.max(0, 1.18 - gap) * 64 + Math.max(0, 1.76 - gap)
    }
    return cost
  }
  const side = (s.generation + s.eco!.season) % 2 ? 1 : -1
  const heading = kind === 'shelter' && s.pride ? s.pride.wind + Math.PI : p.yaw + side * 0.4
  let best = Infinity,
    chosen!: FieldState
  for (let i = 0; i < 32; i++) {
    const angle = heading + (i * Math.PI) / 16
    for (const turn of [side, -side]) {
      let at: Point, bend: Point, end: Point
      let cost = 1 - Math.cos(angle - heading)
      if (kind === 'shelter') {
        at = center(k)
        bend = radial(k, angle, 3.1)
        end = radial(k, angle + 2.24 * turn, 3.1)
        cost += pressure(p, bend) + pressure(bend, end) + pressure(k, bend) + pressure(k, end)
        if (dist(p, bend) < 3) cost += 8
      } else if (kind === 'escort') {
        at = radial(p, angle, 9.9)
        end = radial(p, angle + 1.9 * turn, 3.7)
        bend = radial(end, facing(at, end), 2.55)
        cost += pressure(p, at) + pressure(at, end) + pressure(end, bend)
      } else {
        at = radial(p, angle, 5.4)
        bend = radial(at, angle + 0.79 * turn, 5.7)
        end = radial(bend, angle - 1.08 * turn, 5.2)
        cost +=
          pressure(p, behind(at, bend)) + pressure(behind(at, bend), bend) + pressure(behind(bend, end), end)
        cost += pressure(behind(bend, end), radial(bend, facing(bend, at), 2.65))
      }
      if (cost < best) {
        best = cost
        chosen = { kind, at, bend, end, pulse: 0, helper: false }
      }
    }
  }
  return chosen
}

export function fieldGoal(s: Savanna): Point {
  const b = s.eco!.saga!,
    f = b.field!
  if (f.kind === 'escort') return b.count === 1 ? f.end : f.at
  const next = b.count ? f.end : f.bend
  return f.kind === 'shelter' ? next : behind(f.at, next)
}
export function fieldRadius(s: Savanna) {
  const b = s.eco!.saga!
  return b.phase === 'escort'
    ? b.count === 1
      ? 2.7
      : 2.2
    : b.phase === 'shelter'
      ? 1.85
      : b.field?.helper
        ? 2.05
        : 1.65
}
export function fieldMarker(s: Savanna) {
  const b = s.eco!.saga!
  return b.phase === 'shelter'
    ? '迎风侧'
    : b.phase === 'drive'
      ? '斑马身后'
      : b.count === 1
        ? '接应处'
        : '迷路的幼崽'
}
export function fieldPrompt(s: Savanna) {
  const b = s.eco!.saga!
  return b.phase === 'escort' && b.count === 2 ? '呼唤同伴' : ''
}
export function fieldHint(s: Savanna) {
  const b = s.eco!.saga!,
    f = b.field!,
    p = s.animals[0]
  const left = ' · ' + Math.ceil(b.left) + '秒'
  if (f.kind === 'escort') {
    if (!b.count) return '走近迷路的小家伙' + left
    if (b.count === 2) return '它跟丢了 · 按 R 召回或折返' + left
    return (dist(p, f.end) <= fieldRadius(s) ? '等它跟上来' : '带它回青圈 · 别跑太远') + left
  }
  const inside = dist(p, fieldGoal(s)) <= fieldRadius(s)
  if (f.kind === 'drive') {
    const range = dist(f.at, b.count ? f.end : f.bend) + (b.count ? 0 : dist(f.bend, f.end))
    return (inside ? '跟紧青圈' : '绕到斑马身后') + ' · 离群还有' + Math.ceil(range) + '米' + left
  }
  const hint = inside ? '守住 ' + ((hold - f.pulse) / (f.helper ? 1.36 : 1)).toFixed(1) + '秒' : '去青圈挡风'
  return hint + ' · 第' + (b.count + 1) + '/2阵' + left
}

export function startField(s: Savanna, job: Field) {
  const b = s.eco!.saga!
  b.phase = job
  b.count = 0
  b.left = limit[job]
  b.field = stage(s, job)
  const k = child(s)!,
    trait = kin(s, k).trait
  b.field.helper = { escort: ['gentle', 'patient'], drive: ['keen', 'swift'], shelter: ['bold', 'steady'] }[
    job
  ].includes(trait)
  s.destination = undefined
  fx(s, fieldGoal(s), 'star', 1.5)
  const help = b.field.helper
    ? k.name +
      {
        escort: '轻声回应，掉队的小家伙会跟得更紧',
        drive: '盯住了斑马，能帮你扩大青圈',
        shelter: '蜷起身子，能更快熬过强风',
      }[job]
    : ''
  say(
    s,
    help ||
      {
        escort: '有只幼崽掉队了 · 走近它，再带它回亲族身边',
        drive: '斑马和野群走散了 · 沿着它身后的青圈赶它归群',
        shelter: child(s)!.name + '伏低了身子 · 踏进青圈替它挡住两阵风',
      }[job]
  )
}
export function fieldCall(s: Savanna) {
  const b = s.eco!.saga!
  if (!fieldPrompt(s)) {
    say(s, fieldHint(s))
    return
  }
  b.count = 1
  b.field!.pulse = 6
  fx(s, s.animals[0], 'call', 1.6)
  fx(s, b.field!.at, 'heart')
  say(s, '听见你的声音，它又追了上来')
}

function together(s: Savanna, kind: Field) {
  const k = child(s)!,
    p = s.animals[0],
    e = s.eco!,
    site = e.route[e.step]
  const place = stopAt(s, e.step)!.name
  const texts = {
    shelter: [
      '风沙里，转过身替' + k.name + '挡住了风。',
      '在' + place + '，记住了' + p.name + '俯下身挡风的背影。',
    ],
    drive: ['绕过' + place + '，把一只落单的斑马赶回野群。', '在' + place + '学会了从侧后方引路。'],
    escort: ['在' + place + '接回了一只和亲族失散的幼崽。', '在' + place + '见过迷途的幼崽与亲族重逢。'],
  }[kind]
  lineageEvent(s, p, 'journey', texts[0], k, site)
  lineageEvent(s, k, 'journey', texts[1], p, site)
  if (kind === 'drive') {
    const land = basin(s, stopAt(s, e.step)!)!
    land.pressure = meter(land.pressure - 6)
  } else if (kind === 'escort') k.bond = meter(k.bond + 3)
  else k.hp = meter(k.hp + 7)
  return 'win' as const
}

export function tickField(s: Savanna, dt: number): 'win' | 'lose' | undefined {
  const b = s.eco?.saga,
    f = b?.field
  if (!b || !f || dt <= 0 || s.status !== 'playing') return
  const p = s.animals[0],
    goal = fieldGoal(s),
    inside = dist(p, goal) <= fieldRadius(s)
  b.left = Math.max(0, b.left - dt)
  if (!b.left) return 'lose'
  if (f.kind === 'shelter') {
    f.pulse = Math.max(0, f.pulse + (inside ? dt * (f.helper ? 1.36 : 1) : -1.3 * dt))
    if (f.pulse >= hold) {
      fx(s, p, 'shield')
      if (b.count) return together(s, f.kind)
      s.destination = undefined
      f.pulse = 0
      b.count = 1
      say(s, '风转向了 · 去另一侧继续挡风')
      fx(s, f.end, 'star')
    }
    return
  }
  if (f.kind === 'escort') {
    if (b.count !== 1) {
      if (!inside) return
      if (b.count === 2) f.pulse = 6
      b.count = 1
      s.destination = undefined
      fx(s, f.at, 'heart')
      fx(s, f.end, 'star')
      say(s, '它信任你了 · 领它回青圈')
      return
    }
    const gap = dist(f.at, p)
    if (gap > 6 && f.pulse <= 0) {
      b.count = 2
      fx(s, f.at, 'call')
      say(s, fieldHint(s))
      return
    }
    const speed = f.pulse > 0 ? 7.2 : f.helper ? 5.12 : 3.54
    const dest = inside ? f.end : p
    f.at = walkable(
      f.at,
      radial(
        f.at,
        facing(f.at, dest),
        Math.min(dt * speed, Math.max(0, dist(f.at, dest) - (inside ? 0 : 1.53)))
      )
    )
    f.pulse = Math.max(0, f.pulse - dt)
    if (inside && dist(f.at, f.end) < 3.1) {
      fx(s, f.at, 'heart', 1.6)
      return together(s, f.kind)
    }
    return
  }
  // The zebra only advances while approached from behind. A tap walks
  // with the moving flank for this leg. At the bend the player must choose
  // a new side. Manual movement always cancels the destination.
  if (!inside) return
  const next = b.count ? f.end : f.bend
  const step = Math.min(dt * 2.54, dist(f.at, next))
  f.at = radial(f.at, facing(f.at, next), step)
  if (dist(f.at, next) < 0.08) {
    fx(s, f.at, 'grass', 1.3)
    if (b.count) return together(s, f.kind)
    s.destination = undefined
    b.count = 1
    fx(s, fieldGoal(s), 'star')
    say(s, '斑马转弯了 · 换到另一边的青圈')
  } else if (s.destination && dist(s.destination, goal) < 1.1) {
    s.destination = radial(fieldGoal(s), facing(f.at, next), 0.9)
  }
}

export function validField(s: Savanna) {
  const b = s.eco!.saga!,
    f = b.field
  if (!isField(b.phase)) return f === undefined
  if (!f || f.kind !== b.phase || b.left <= 0 || b.left > limit[f.kind] || typeof f.helper !== 'boolean')
    return false
  const point = (p: Point) =>
    !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= LIMIT
  if (![f.at, f.bend, f.end].every(point) || !Number.isFinite(f.pulse) || f.pulse < 0) return false
  if (f.kind === 'escort') return f.pulse <= 6 && (b.count === 1 || f.pulse === 0)
  if (b.count > 1) return false
  if (f.kind === 'shelter') return f.pulse < hold && dist(f.at, f.bend) < 3.2 && dist(f.at, f.end) < 3.2
  return f.pulse === 0 && dist(f.at, b.count ? f.end : f.bend) < 5.8 && dist(f.bend, f.end) < 5.3
}
