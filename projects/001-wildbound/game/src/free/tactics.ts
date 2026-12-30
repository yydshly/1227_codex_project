import { clamp } from '../core/math'
import { basin } from './ecology'
import { kin, lineageEvent } from './lineage'
import { child, dist, facing, LIMIT, type Point, type Savanna } from './model'
import { addLog, deep, fx, meter, radial, say } from './range'
import { obstacles } from './sceneryObstacles'
import { stopAt } from './territory'

type Tactic = 'seep' | 'break' | 'circle'
export const isTactic = (phase: string): phase is Tactic =>
  phase === 'seep' || phase === 'break' || phase === 'circle'
export interface TacticState {
  kind: Tactic
  origin: Point
  sites: Point[]
  pick: number
  wet: number
  clock: number
  backing: boolean
  harsh: boolean
  called: boolean
}
const limit = { seep: 26, break: 28, circle: 30 }
// Keep both forks and the trail between them clear. A turn in camera space
// should never shuffle the water clues or the two herds in a saved game.
function forks(s: Savanna, triple: boolean) {
  const p = s.animals[0]
  const local = obstacles.filter((o) => dist(p, o) < o.r + 12)
  const cost = (a: Point, b: Point) => {
    let c = 0
    const x = b.x - a.x,
      z = b.z - a.z
    for (const o of local) {
      const t = clamp(((o.x - a.x) * x + (o.z - a.z) * z) / (x * x + z * z), 0, 1)
      c += Math.max(0, o.r + 1.35 - dist(o, { x: a.x + x * t, z: a.z + z * t })) * 13
    }
    if (deep(b)) c += 55
    return c
  }
  let best = Infinity,
    marks: Point[] = []
  for (let i = 0; i < 32; i++) {
    const angle = p.yaw + (i * Math.PI) / 16
    const sites = (triple ? [-0.84, 0, 0.84] : [-0.68, 0.68]).map((a) => radial(p, angle + a, 7))
    if (sites.some((q) => Math.max(Math.abs(q.x), Math.abs(q.z)) > LIMIT - 0.3)) continue
    const price = sites.reduce(
      (v, q, j) => v + cost(p, q) + cost(q, sites[(j + 1) % sites.length]),
      1 - Math.cos(angle - p.yaw)
    )
    if (price < best) {
      marks = sites
      best = price
    }
  }
  if (marks.length) return marks
  const inward = facing(p, { x: 0, z: 0 })
  return (triple ? [-0.61, 0, 0.61] : [-0.62, 0.62]).map((yaw) => radial(p, inward + yaw, 7))
}
const state = (s: Savanna) => s.eco!.saga!.tactic!
export const tacticGoal = (s: Savanna) => state(s).sites[state(s).pick]
export const tacticRadius = (s: Savanna) => (state(s).kind === 'seep' ? 2 : 2.3)
const inside = (s: Savanna) => dist(s.animals[0], tacticGoal(s)) <= tacticRadius(s)
const clue = (a: TacticState) => ['青苔', '白盐', '枯根'][(a.pick - a.wet + 3) % 3]
export const tacticMarker = (s: Savanna) => {
  const a = state(s)
  return a.kind === 'seep' ? clue(a) : a.kind === 'break' ? '火线缺口' : a.pick ? '角马草道' : '瞪羚水道'
}
export const fireWindow = (a: TacticState) => 1.4 + (a.backing ? 0.72 : 0) - (a.harsh ? 0.26 : 0)
export const firePeriod = (a: TacticState) => fireWindow(a) + (a.harsh ? 1.65 : 2.14)
export const flockTime = (a: TacticState) => (a.harsh ? 3.15 : 2.55) * (a.backing ? 0.7 : 1)
export const digTime = (a: TacticState) => (a.backing ? 0.65 : a.harsh ? 2.2 : 1.4)
export function tacticPrompt(s: Savanna) {
  const a = state(s)
  if (a.kind === 'seep') return a.pick === a.wet ? '' : '换一处'
  if (!inside(s) || a.called) return ''
  if (a.kind === 'break') return a.clock <= fireWindow(a) ? '扑灭火星' : ''
  return '呼引野群'
}
export function tacticHint(s: Savanna) {
  const b = s.eco!.saga!,
    a = b.tactic!
  const left = ' · ' + Math.ceil(b.left) + '秒'
  if (a.kind === 'seep') {
    if (a.pick !== a.wet) return clue(a) + '无水 · 按 R 换到青苔' + left
    if (inside(s)) return '刨开湿土 · 停留 ' + Math.max(0.1, digTime(a) - a.clock).toFixed(1) + ' 秒'
    return '青苔下有水 · 入圈停留挖泉' + left
  }
  const n = ' · ' + (b.count + 1) + '/2'
  if (a.kind === 'break')
    return (
      (!inside(s)
        ? '进入缺口等火星'
        : a.called
          ? '火星熄灭'
          : tacticPrompt(s)
            ? '现在按 R 扑灭火星'
            : '等火线缩入青圈') +
      n +
      left
    )
  return (
    (!inside(s)
      ? a.called
        ? '回到青圈，别让野群走散'
        : '进入青圈呼引野群'
      : a.called
        ? '留在圈内等它们跟来'
        : b.count
          ? '按 R 引开另一队'
          : a.pick
            ? '按 R 先引角马 · 草甸恢复'
            : '按 R 先引瞪羚 · 湖岸回水') +
    n +
    left
  )
}
export function startTactic(s: Savanna, kind: Tactic) {
  const e = s.eco!,
    b = e.saga!,
    p = s.animals[0],
    site = e.route[e.step],
    area = basin(s, p)!
  const former = kin(s, p)
  const backing =
    kind === 'seep'
      ? former.lesson === 'water' || s.legacy.includes('water') || e.past?.reunion === 'spring'
      : kind === 'break'
        ? former.lesson === 'guard' ||
          former.memories.some((m) => m.kind === 'fire') ||
          e.past?.clan === 'watch'
        : former.lesson === 'care' || e.past?.reunion === 'kin' || e.past?.clan === 'trail'
  const harsh =
    kind === 'seep'
      ? area.wet < 35 || s.weather === 'drought'
      : kind === 'break'
        ? area.burn > 0 || s.weather === 'fire'
        : area.pressure >= 40 || s.weather === 'rain'
  const wet = (s.generation + site + e.season + Math.round(area.wet)) % 3
  const pick =
    kind === 'seep'
      ? (wet + 1 + ((s.generation + site) % 2)) % 3
      : kind === 'circle'
        ? Number(area.wet > 35 && s.sites[area.pond].stock > 20)
        : (site + e.season + s.generation) % 2
  const tactic: TacticState = {
    kind,
    origin: { x: p.x, z: p.z },
    sites: forks(s, kind === 'seep'),
    pick,
    wet,
    clock: 0,
    backing,
    harsh,
    called: false,
  }
  if (kind === 'break') tactic.clock = firePeriod(tactic)
  b.tactic = tactic
  b.phase = kind
  b.count = 0
  b.left = limit[kind]
  s.destination = undefined
  fx(s, tacticGoal(s), 'star')
  const msg =
    kind === 'seep'
      ? backing
        ? '记得水路，挖泉更快 · 按 R 找到青苔'
        : '青苔下面才有水 · 按 R 换一处，再走过去'
      : kind === 'break'
        ? backing
          ? '熟悉火势，扑火时机更长 · 去缺口等青圈亮起'
          : '去缺口，等火线缩进青圈按 R，两次'
        : (backing ? '家族呼声让野群跟得更紧 · ' : '') + '先引瞪羚补水或先引角马养草 · 入圈按 R'
  say(s, msg)
}
export function tacticCall(s: Savanna) {
  const a = state(s)
  if (a.kind === 'seep') {
    if (a.pick === a.wet) {
      say(s, tacticHint(s))
      return
    }
    a.pick = (a.pick + 1) % 3
    a.clock = 0
    s.destination = undefined
    fx(s, tacticGoal(s), 'star')
    say(s, tacticHint(s))
  } else if (tacticPrompt(s)) {
    a.called = true
    fx(s, tacticGoal(s), a.kind === 'break' ? 'dust' : 'call', 1.45)
  } else say(s, tacticHint(s))
}
function finish(s: Savanna, a: TacticState) {
  const e = s.eco!,
    site = e.route[e.step],
    p = s.animals[0],
    k = child(s)!,
    at = stopAt(s, e.step)?.name ?? s.sites[site].name
  const area = basin(s, a.origin)!
  const note =
    a.kind === 'seep'
      ? '在' + at + '的青苔下刨出清水。'
      : a.kind === 'break'
        ? '在' + at + '扑灭火星，给家人留出一条路。'
        : '在' + at + (a.pick ? '让瞪羚先过，把湖岸留给新水。' : '让角马先过，把草甸留给新芽。')
  lineageEvent(s, p, 'journey', note, k, site)
  lineageEvent(
    s,
    k,
    a.kind === 'seep' ? 'water' : a.kind === 'break' ? 'fire' : 'guard',
    '跟着' + p.name + note,
    p,
    site
  )
  if (a.kind === 'seep') {
    s.water = meter(s.water + 30)
    area.wet = meter(area.wet + 12)
    s.sites[area.pond].stock = meter(s.sites[area.pond].stock + 22)
    fx(s, p, 'splash', 1.7)
  } else if (a.kind === 'break') {
    area.burn = 0
    // Climate updates recalculate each live cell's radius. Remove the
    // extinguished cells so the two cleared gaps do not reignite next frame.
    s.fires = s.fires.filter((f) => dist(f, a.origin) >= 18)
    fx(s, p, 'shield')
  } else {
    area.pressure = meter(area.pressure - 24)
    // pick now identifies the second herd. The order leaves a lasting
    // difference in forage and water available to the next migration.
    if (a.pick) {
      area.wet = meter(area.wet + 14)
      const pond = s.sites[area.pond]
      pond.stock = meter(pond.stock + 28)
      addLog(s, '先引瞪羚过水道，' + pond.name + '补水，野群压力下降。')
    } else {
      for (const d of s.sites) if (d.kind === 'grass' && basin(s, d) === area) d.stock = meter(d.stock + 32)
      addLog(s, '先引角马过草道，' + s.sites[area.pond].name + '附近草甸恢复，野群压力下降。')
    }
    fx(s, p, 'grass')
  }
  return 'win' as const
}
export function tickTactic(s: Savanna, dt: number): 'win' | 'lose' | undefined {
  const b = s.eco?.saga,
    a = b?.tactic
  if (!b || !a || s.status !== 'playing' || dt <= 0) return
  b.left = Math.max(0, b.left - dt)
  if (!b.left) return 'lose'
  const p = s.animals[0]
  if (a.kind === 'seep') {
    // Walking to any of the visible clues is a valid alternative to cycling
    // them with the keyboard. A dry test costs seconds, never locks the route.
    const hit = a.sites.findIndex((q) => dist(q, p) < tacticRadius(s))
    if (hit < 0) {
      a.clock = 0
      return
    }
    if (hit !== a.pick && a.clock === 0 && hit === a.wet) {
      a.pick = hit
      s.destination = undefined
    }
    if (hit !== a.pick) return
    a.clock += dt
    if (hit === a.wet) {
      if (a.clock >= digTime(a)) return finish(s, a)
      if (a.clock - dt < 0.08 && a.clock >= 0.08) fx(s, p, 'dust')
    } else if (a.clock >= 0.8 && a.clock - dt < 0.8) {
      fx(s, p, 'dust')
      say(s, '只有干土 · 按 R 换到青苔')
    }
    if (hit !== a.wet) a.clock = Math.min(a.clock, 0.83)
    return
  }
  if (a.kind === 'break') {
    if (!a.called) {
      a.clock -= dt
      if (a.clock <= 0) a.clock = firePeriod(a)
      if (a.clock <= fireWindow(a) && a.clock + dt > fireWindow(a))
        fx(s, tacticGoal(s), 'star', fireWindow(a))
      return
    }
  } else {
    if (!a.called) {
      if (!b.count && dist(p, a.sites[1 - a.pick]) <= tacticRadius(s)) a.pick = 1 - a.pick
      return
    }
    if (!inside(s)) return
    a.clock += dt
    if (a.clock < flockTime(a)) return
  }
  if (b.count) return finish(s, a)
  b.count = 1
  a.called = false
  a.pick = 1 - a.pick
  a.clock = a.kind === 'break' ? firePeriod(a) : 0
  s.destination = undefined
  say(s, a.kind === 'break' ? '第一处火星熄灭了 · 去另一处缺口' : '一队走开了 · 到另一边再引一队')
  fx(s, tacticGoal(s), 'star')
}
export function validTactic(s: Savanna) {
  const b = s.eco!.saga!,
    a = b.tactic
  if (!isTactic(b.phase)) return a === undefined
  if (!a || a.kind !== b.phase || b.left <= 0 || b.left > limit[a.kind] || b.count > 1) return false
  const n = a.kind === 'seep' ? 3 : 2
  const point = (p: Point) =>
    !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= LIMIT
  if (
    !point(a.origin) ||
    !Array.isArray(a.sites) ||
    a.sites.length !== n ||
    !a.sites.every((q) => point(q) && Math.abs(dist(q, a.origin) - 7) < 0.01)
  )
    return false
  if (
    !Number.isInteger(a.pick) ||
    a.pick < 0 ||
    a.pick >= n ||
    !Number.isInteger(a.wet) ||
    a.wet < 0 ||
    a.wet > 2
  )
    return false
  if (
    ![a.backing, a.called, a.harsh].every((q) => typeof q === 'boolean') ||
    !Number.isFinite(a.clock) ||
    a.clock < 0
  )
    return false
  if (a.kind === 'seep') return !a.called && !b.count && a.clock < 2.21
  if (a.kind === 'break')
    return a.clock > 0 && a.clock <= firePeriod(a) && (!a.called || a.clock <= fireWindow(a))
  return a.called ? a.clock < flockTime(a) : a.clock === 0
}
