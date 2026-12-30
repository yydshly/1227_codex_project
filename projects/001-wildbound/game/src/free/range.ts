import { clamp } from '../core/math'
import { obstacles } from './sceneryObstacles'
import {
  dist,
  facing,
  LIMIT,
  riverX,
  riverHalf,
  type Point,
  type Animal,
  type Savanna,
  type SiteKind,
  type Site,
  type Kind,
  type Role,
  type EventKind,
} from './model'
import type { Line } from '../data/narration'
import { species } from '../data'
export const meter = (n: number) => clamp(n, 0, 100)
export const plus = (p: Point, dx: number, dz: number) => ({ x: p.x + dx, z: p.z + dz })
export const radial = (p: Point, yaw: number, r: number) => plus(p, Math.sin(yaw) * r, -Math.cos(yaw) * r)
export function roll(s: Savanna) {
  let v = (s.seed = (1664525 * s.seed + 1013904223) >>> 0)
  return v / 4294967296
}
export function nearest<T extends Point>(p: Point, list: T[], ok: (a: T) => boolean, range = Infinity) {
  let best: T | undefined
  for (const a of list) {
    const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2
    if (d <= range * range && ok(a)) {
      best = a
      range = Math.sqrt(d)
    }
  }
  return best
}
export const place = (s: Savanna, p: Point, kind: SiteKind) => nearest(p, s.sites, (a) => a.kind === kind)!
export const onSite = (p: Point, d: Site, extra = 0) => dist(p, d) <= d.r + extra
export const wet = (a: Point) => Math.abs(a.x - riverX(a.z)) < riverHalf(a.z)
export const deep = (a: Point) => wet(a) && Math.min(Math.abs(a.z + 39), Math.abs(a.z - 24)) > 7
export const danger = (a: Animal) =>
  a.role === 'hunter' && (a.action === 'warn' || a.action === 'stalk' || a.action === 'pounce')
export function fx(s: Savanna, p: Point, kind: EventKind, life = 1.15) {
  s.effects.push({ x: p.x, z: p.z, kind, life, start: s.t })
}
export function addLog(s: Savanna, text: string) {
  s.log.unshift({ day: s.day, text })
  if (s.log.length > 72) s.log.length = 72
}
export function say(s: Savanna, text: string, keep = false, line?: Line) {
  s.feed = text
  s.until = s.t + 3.4
  if (keep) addLog(s, text)
  if (line) s.voice = { line, at: s.t }
}
export function spawn(
  s: Savanna,
  kind: Kind,
  role: Role,
  x: number,
  z: number,
  name = species[kind].name,
  group = 0
) {
  const a: Animal = {
    id: ++s.seq,
    kind,
    role,
    x,
    z,
    name,
    group,
    origin: { x, z },
    aim: { x, z },
    timer: 0,
    action: 'idle',
    hp: 100,
    bond: role === 'young' ? 32 : 0,
    age: role === 'young' ? 0 : 1,
    speed: 0,
    yaw: roll(s) * Math.PI * 2,
    phase: roll(s) * 6,
    target: 0,
    mood: 0,
    cd: 0,
    trust: 0,
  }
  s.animals.push(a)
  return a
}
// Local broad phase avoids scanning the entire woodland on every stride.
const cells = new Map<number, typeof obstacles>()
const cell = (x: number, z: number) => Math.floor(x / 8) + 256 * Math.floor(z / 8)
for (const o of obstacles)
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const k = cell(o.x + 8 * i, o.z + 8 * j)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k)!.push(o)
    }
export function walkable(from: Point, point: Point) {
  let to = { x: clamp(point.x, -LIMIT, LIMIT), z: clamp(point.z, -LIMIT, LIMIT) }
  for (const o of cells.get(cell(to.x, to.z)) ?? []) {
    if (dist(to, o) < o.r + 0.66) to = radial(o, facing(o, from), o.r + 0.76)
  }
  return { x: clamp(to.x, -LIMIT, LIMIT), z: clamp(to.z, -LIMIT, LIMIT) }
}
export function confine(a: Animal) {
  const pad = a.kind === 'elephant' ? 0.75 : 0.43
  for (const o of cells.get(cell(a.x, a.z)) ?? []) {
    const min = o.r + pad,
      x = a.x - o.x,
      z = a.z - o.z
    if (x * x + z * z < min * min) {
      const n = Math.hypot(x, z) || 1
      a.x = o.x + ((x || 0.001) / n) * min
      a.z = o.z + (z / n) * min
    }
  }
  a.x = clamp(a.x, -LIMIT, LIMIT)
  a.z = clamp(a.z, -LIMIT, LIMIT)
}
export function walk(a: Animal, yaw: number, speed: number, dt: number, steer = true) {
  const move = speed * dt
  let x = Math.sin(yaw),
    z = -Math.cos(yaw)
  if (steer && move > 0 && a.kind !== 'egret') {
    for (const o of cells.get(cell(a.x, a.z)) ?? []) {
      const ax = o.x - a.x,
        az = o.z - a.z,
        along = ax * x + az * z,
        across = ax * z - az * x
      const radius = o.r + (a.kind === 'elephant' ? 1 : 0.66)
      if (along <= 0 || along > radius + 1.25 || Math.abs(across) > radius) continue
      yaw += Math.sign(across || 1) * Math.min(1.25, ((radius - Math.abs(across) + 0.14) / along) * 1.44)
      x = Math.sin(yaw)
      z = -Math.cos(yaw)
    }
  }
  const delta = yaw - a.yaw
  a.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * (speed > 9 ? 22 : 13))
  a.x += move * x
  a.z += move * z
  a.speed = speed
  if (a.kind !== 'egret') confine(a)
  else {
    a.x = clamp(a.x, -LIMIT, LIMIT)
    a.z = clamp(a.z, -LIMIT, LIMIT)
  }
}
export function approach(a: Animal, to: Point, speed: number, dt: number, stop = 0, steer = true) {
  walk(a, facing(a, to), Math.min(speed, Math.max(0, dist(a, to) - stop) / dt), dt, steer)
}
export function moveApart(animals: Animal[]) {
  for (let i = 0; i < animals.length; i++) {
    const a = animals[i]
    if (a.kind === 'egret' || a.action === 'pounce') continue
    for (let j = 0; j < i; j++) {
      const b = animals[j]
      if (
        Math.abs(a.x - b.x) > 2.7 ||
        Math.abs(a.z - b.z) > 2.7 ||
        b.kind === 'egret' ||
        b.action === 'pounce'
      )
        continue
      const r = (a.kind === 'elephant' || b.kind === 'elephant' ? 2.1 : 1.48) - 0.29 * (2 - a.age - b.age)
      const d = dist(a, b)
      if (d >= r) continue
      const weight = j === 0 ? 1 : 0.5,
        dx = (d ? (a.x - b.x) / d : 1) * (r - d),
        dz = (d ? (a.z - b.z) / d : 0) * (r - d)
      a.x += dx * weight
      a.z += dz * weight
      if (j !== 0) {
        b.x -= dx * (1 - weight)
        b.z -= dz * (1 - weight)
        confine(b)
      }
      confine(a)
    }
  }
}
