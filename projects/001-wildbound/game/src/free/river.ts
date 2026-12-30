import { clamp } from '../core/math'
import { dist, type Point, type Savanna, type Weather } from './model'
export type Bank = { x: number; z: number; name: string; note: string; high: number }
export const banks: Bank[] = [
  { name: '榕根岛', x: -25, z: 9, high: 2, note: '西侧高地 · 洪峰可避难' },
  { name: '睡莲汀', x: 26, z: 32, high: 0.69, note: '食物丰盛 · 洪峰会淹没' },
  { name: '赤峡台', x: 18, z: -45, high: 2.7, note: '上游陡岸 · 急流旁的高巢' },
  { name: '回风渡', x: -41, z: 45, high: 1.9, note: '沿旧道返回非洲草原' },
  { name: '曲颈湾', x: -8, z: 38, high: 0.39, note: '芦苇丛 · 落水后觅食' },
  { name: '银线瀑', x: -15, z: -61, high: 1.86, note: '上游瀑布 · 碎石上的水线' },
  { name: '白翅滩', x: 11, z: 5, high: 0.13, note: '白鹭育雏地 · 汛期没入水下' },
  { name: '倒木口', x: 2, z: -21, high: -0.19, note: '水道隘口 · 鳄鱼出没' },
  { name: '象耳林', x: 42, z: -3, high: 1.86, note: '东岸林地 · 野群取食' },
  { name: '红杉埂', x: -32, z: -30, high: 1.98, note: '峡口西岸 · 水牛栖息' },
  { name: '芦花海', x: 4, z: 59, high: 0.37, note: '南部湿地 · 莲根和渔场' },
  { name: '鹿鸣浅滩', x: 3, z: 21, high: -0.09, note: '下游缓流 · 横渡近路' },
]
export const gate = 3
export const pantry = [4, 8, 10, 9]
export const names = [
  '立足两岸',
  '洪水里的幼兽',
  '倒木分流',
  '鳄口渡群',
  '两岸的盟约',
  '向下游送种',
  '寻回旧群',
] as const
export type Chase = Point & { to: Point; t: number; from: Point; id: number; hit: boolean }
export type Delta = {
  jaws?: import('./combat').Jaws[]
  firstCross?: number
  crossMask?: number
  lastFord?: number
  generation?: number
  swim?: { passed: number; start: number; until: number; z: number }
  swimmer?: number
  trained?: number
  inside: boolean
  visits: number
  clock: number
  born: number
  den: number
  shared: boolean
  strength: number
  stores: number
  meals: number
  raid?: Point & { target: number; resolve: number; phase: number }
  due: number
  strike?: Chase
  cooldown: number
  dodge: number
  guard: number
  tight: boolean
  flood: number
  crest: number
  cycles: number
  drained: boolean
  reinforced: boolean
  lost: number
  safe: boolean
  refuge: number
  story: number
  step: number
  rounds: number
  companion?: Point
  choice: number
  watched: number
  taught: boolean
  alley: number
  rescued: number
  harvest: number[]
  dwell: number
  prey?: Point & { origin: number; bolt: number }
  notes: string[]
  stop: number
  visitsMask: number
  oldWeather: Weather
  oldLeft: number
  oldFollow: boolean
  oldFormation: Savanna['formation']
  oldFires: Savanna['fires']
}
export const inDelta = (s: Savanna) => !!s.delta?.inside
export const smooth = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}
export const river = (z: number) => Math.sin((z + 5) * 0.08) * 5 + Math.cos(z * 0.14) * 2
// This continuous bed is sampled by the simulation, the topographical
// charts and the tessellated rendering surface, even during a flood.
// A bank made from lodged trunks traps silt around the nest. Both charts
// and physical water depth rebuild the same eight-metre patch.
export function bed(x: number, z: number, reinforced = false): number {
  if (reinforced) {
    const r = Math.hypot(x - banks[1].x, z - banks[1].z)
    if (r < 8) return bed(x, z) + 0.95 * smooth((8 - r) / 2.3)
  }
  const upstream = smooth((-z + 10) / 49)
  const side = Math.abs(x - river(z))
  const shoal = 1 - 0.67 * Math.exp(-((z - 21) ** 2) / 26)
  const ripple =
    0.137 * Math.sin(0.27 * x + 0.21 * z) +
    0.116 * Math.cos(z * 0.18 - 0.24 * x) +
    0.054 * Math.cos(x * 0.49) * Math.sin(z * 0.58)
  let h = 0.22 + ripple + upstream * 0.45 - 1.87 * shoal * (1 - smooth(side / (11 - 4 * upstream)))
  const delta = 1 - upstream
  h -=
    delta *
    (0.91 * (1 - smooth(Math.abs(x + 22 + 8 * Math.sin(z * 0.108)) / 7)) +
      0.67 * (1 - smooth(Math.abs(x - 26 + 7 * Math.cos(z * 0.119)) / 8)))
  h += 0.86 * smooth((Math.abs(x) - 39) / 17) + 0.7 * smooth((Math.abs(z) - 53) / 16)
  for (let i = 0; i < banks.length; i++) {
    const a = banks[i],
      r = i === 7 || i === 11 ? 5 : i < 4 ? 13 : 9
    const dd = (x - a.x) ** 2 + (z - a.z) ** 2
    if (dd < r * r) h += (a.high + 0.28 * ripple - h) * smooth(1.25 - Math.sqrt(dd) / r)
  }
  // Two backwaters skirt the dry ramp at the ford. Use the real bed so
  // the chart, swimming depth and rendered shoreline always agree.
  const dx = x - banks[gate].x,
    dz = z - banks[gate].z
  if (Math.abs(dx) < 22 && Math.abs(dz) < 21) {
    const inlet = Math.hypot((dx - 4.7) / 16.8, (dz + 10.5 + 0.8 * Math.sin(dx * 0.55)) / 5.8)
    const shallows = Math.hypot((dx + 8.9 + 0.63 * Math.sin(0.6 * dz)) / 5.1, (dz - 1.9) / 13)
    const shore = smooth((1 - Math.min(inlet, shallows)) / 0.48)
    h += (-0.77 + ripple * 0.76 - h) * shore
  }
  return (
    h +
    smooth((Math.abs(x) - (64 - upstream * 30)) / 10) * (4.1 + 6 * upstream + ripple * 7) +
    smooth((-z - 69) / 4) * (12 + 7 * ripple)
  )
}
export function bound(p: Point) {
  p.z = clamp(p.z, -67, 65)
  const w = 59 - smooth((-p.z + 10) / 49) * 26
  p.x = clamp(p.x, -w, w)
  return p
}
export const period = 124
export function level(d: Delta, t = d.clock) {
  const u = t % period
  const peak = (d.drained ? 0.92 : 1.22) + Math.min(0.23, 0.055 * Math.floor(t / period))
  return -0.22 + peak * (smooth((u - 35) / 25) - smooth((u - 79) / 31))
}
export function gauge(d: Delta) {
  const u = d.clock % period
  return u < 25
    ? (['枯水', 35 - u] as const)
    : u < 35
      ? (['洪水将至', 35 - u] as const)
      : u < 60
        ? (['涨水', 60 - u] as const)
        : u < 79
          ? (['洪峰', 79 - u] as const)
          : u < 110
            ? (['退水', 110 - u] as const)
            : (['浅水', 159 - u] as const)
}
export const depth = (d: Delta, p: Point) => Math.max(0, d.flood - bed(p.x, p.z, d.reinforced))
export function current(d: Delta, p: Point) {
  return (
    (1.1 + smooth((-p.z + 16) / 52) * 1.84 + Math.max(0, d.flood) * 1.08) *
    Math.min(1, depth(d, p) / 1.23) *
    (d.drained ? 0.78 : 1)
  )
}
export const shore = (p: Point) => (p.z < -13 ? '裂石河谷' : '千羽湿地')
export const first = (p: Point, ids: number[]) =>
  ids.reduce((a, i) => (dist(p, banks[i]) < dist(p, banks[a]) ? i : a), ids[0])
export const nearby = (p: Point) => {
  const i = first(
    p,
    banks.map((_, n) => n)
  )
  return dist(p, banks[i]) < 6 ? i : -1
}
export function patrol(d: Delta, i: number) {
  const z = [-22, 3, 42, -46, 28][i] + Math.sin(d.clock * 0.155 + i) * 5.4
  return {
    x: (i === 4 ? -22 - 8 * Math.sin(z * 0.108) : river(z)) + Math.sin(d.clock * 0.42 + 2 * i) * 1.74,
    z,
  }
}
export function eddy(d: Delta) {
  const a = d.swim!
  const z = a.z + 9 * a.passed + (d.clock - a.start) * 0.27
  return { x: river(z) + Math.sin(d.clock * 0.81 + a.passed * 3.14) * 1.84, z }
}
export function validDelta(s: Savanna) {
  const d = s.delta
  if (d === undefined) return true
  const num = (n: number, lo = 0, hi = 1e9) => Number.isFinite(n) && n >= lo && n <= hi
  const id = (n: number, lo = 0, hi = 1e8) => Number.isInteger(n) && num(n, lo, hi)
  const pos = (p: Point) => p && num(p.x, -90, 90) && num(p.z, -90, 90)
  if (
    !d ||
    ![d.inside, d.shared, d.tight, d.drained, d.reinforced, d.safe, d.taught, d.oldFollow].every(
      (v) => typeof v === 'boolean'
    )
  )
    return false
  if (
    (d.firstCross !== undefined && !id(d.firstCross, 1, s.generation)) ||
    (d.lastFord !== undefined && !id(d.lastFord, 0, 3)) ||
    (d.crossMask !== undefined && !id(d.crossMask, 0, 15)) ||
    ![d.visits, d.cycles, d.lost, d.rounds, d.alley, d.rescued, d.meals, d.visitsMask].every((v) => id(v)) ||
    ![d.clock, d.born, d.cooldown, d.dodge, d.guard, d.due, d.dwell, d.watched, d.crest].every((v) =>
      num(v)
    ) ||
    d.born > d.clock ||
    !num(d.flood, -0.3, 1.5) ||
    Math.abs(d.flood - level(d)) > 0.001 ||
    !num(d.strength, 0, 100) ||
    !id(d.stores, 0, 9) ||
    !id(d.story, 0, names.length - 1) ||
    !id(d.choice, -1, 1) ||
    !id(d.step, 0, 3) ||
    ![d.generation, d.swimmer, d.trained].every((n) => n === undefined || id(n)) ||
    (d.swim !== undefined &&
      (!d.swim ||
        !id(d.swim.passed, 0, 2) ||
        !num(d.swim.z, -57, 30) ||
        !num(d.swim.start, 0, d.clock) ||
        !num(d.swim.until, d.clock, d.clock + 45))) ||
    !id(d.stop, -1, banks.length - 1) ||
    !id(d.den, -1, 2) ||
    !id(d.refuge, 0, banks.length - 1)
  )
    return false
  if (
    !Array.isArray(d.notes) ||
    d.notes.length > 36 ||
    !d.notes.every((a) => typeof a === 'string' && a.length <= 150 && !/[<>&]/.test(a)) ||
    !Array.isArray(d.harvest) ||
    d.harvest.length !== banks.length ||
    !d.harvest.every((a) => num(a))
  )
    return false
  if (
    !['rain', 'sun', 'fire', 'drought'].includes(d.oldWeather) ||
    !['trail', 'guard', 'forage'].includes(d.oldFormation) ||
    !num(d.oldLeft, 0, 100) ||
    !Array.isArray(d.oldFires) ||
    d.oldFires.length > 32 ||
    !d.oldFires.every((f) => f && num(f.x, -190, 190) && num(f.z, -190, 190) && num(f.r, 0, 5))
  )
    return false
  const r = d.raid,
    c = d.strike
  return (
    (r === undefined || !!(pos(r) && id(r.target, 0, 2) && num(r.resolve, 0, 3) && num(r.phase))) &&
    (c === undefined ||
      !!(
        pos(c) &&
        pos(c.from) &&
        pos(c.to) &&
        num(c.t, 0, 5) &&
        id(c.id, 0, 4) &&
        typeof c.hit === 'boolean'
      )) &&
    (d.companion === undefined || !!pos(d.companion)) &&
    (d.prey === undefined || !!(pos(d.prey) && id(d.prey.origin, 0, banks.length - 1) && num(d.prey.bolt))) &&
    (!d.inside || s.animals.some((a) => a.role === 'young'))
  )
}
