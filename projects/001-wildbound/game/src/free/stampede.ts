import { clamp } from '../core/math'
import { LIMIT, dist, facing, type Point, type Savanna } from './model'
import { deep, fx, meter, say } from './range'
import { obstacles } from './sceneryObstacles'

// The running herd lives only in the renderer. Save the arena and the current
// wave, not 18 extra animals. A resumed charge crosses the same patch of ground.
export interface Rush {
  origin: Point
  yaw: number
  side: number
  storm: boolean
  wave: number
  passed: number
  left: number
  hit?: boolean
}

export const safeRadius = 2.3
export const windowTime = 3.65
export const recovery = 1.1
const duration = windowTime + recovery

export function inArena(q: Rush, right: number, forward: number): Point {
  const u = Math.cos(q.yaw),
    v = Math.sin(q.yaw)
  return {
    x: q.origin.x + right * u + forward * v,
    z: q.origin.z + right * v - forward * u,
  }
}
export function gap(q: Rush, i = q.wave) {
  const side = q.storm ? [-4.6, 1, 4.7] : [-4.8, 4.8, 0]
  return side[i] * q.side
}
function target(q: Rush, i = q.wave) {
  return inArena(q, gap(q, i), q.storm ? [1, 5.2, -1.6][i] : [0.4, 0.4, 3.5][i])
}
export function rushGoal(s: Savanna) {
  const q = s.eco?.rush
  return q ? target(q) : undefined
}

// Never place a safe lane through the trunk of an acacia, over a river
// drop-off or beyond the playable map. Prefer an axis across the approach.
function orient(q: Rush) {
  let best = Infinity,
    angle = q.yaw
  const local = obstacles.filter((o) => dist(o, q.origin) < o.r + 8)
  for (let n = 0; n < 32; n++) {
    const rotation = (Math.ceil(n / 2) * (n % 2 ? -1 : 1) * Math.PI) / 16
    const layout = { ...q, yaw: q.yaw + rotation }
    let penalty = Math.abs(rotation) * 0.24,
      p = q.origin
    for (let i = 0; i < 3; i++) {
      const a = target(layout, i)
      if (Math.max(Math.abs(a.x), Math.abs(a.z)) > LIMIT - 0.1) penalty += 1e6
      if (deep(a)) penalty += 100
      const dx = a.x - p.x,
        dz = a.z - p.z
      for (const o of local) {
        const t = clamp(((o.x - p.x) * dx + (o.z - p.z) * dz) / (dx * dx + dz * dz), 0, 1)
        const d = Math.hypot(p.x + dx * t - o.x, p.z + dz * t - o.z) - o.r
        penalty += Math.max(0, 1.18 - d) * 24 + Math.max(0, 2.1 - (dist(o, a) - o.r))
      }
      p = a
    }
    if (penalty < best) {
      best = penalty
      angle = layout.yaw
    }
    if (penalty === 0) break
  }
  q.yaw = angle
}

export function startRush(s: Savanna, storm: boolean) {
  const e = s.eco
  if (!e || e.rush || s.status !== 'playing') return
  const p = s.animals[0]
  const q: Rush = {
    origin: { x: p.x, z: p.z },
    yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)),
    side: (s.generation + e.season + Math.floor(s.t / 17)) % 2 ? 1 : -1,
    storm,
    wave: 0,
    passed: 0,
    left: duration,
  }
  orient(q)
  e.rush = q
  s.destination = undefined
  fx(s, target(q), 'star', 1.6)
  say(s, (storm ? '雷暴逼近' : '兽群奔涌') + ' · 跑进青圈待到倒计时结束，躲过两波')
}

export function tickRush(s: Savanna, dt: number): 'win' | 'lose' | undefined {
  const e = s.eco,
    q = e?.rush
  if (!e || !q || s.status !== 'playing' || dt <= 0) return
  const p = s.animals[0]
  q.left -= dt
  if (q.left <= recovery && q.hit === undefined) {
    const goal = target(q)
    q.hit = dist(p, goal) > safeRadius
    if (q.hit) {
      // The hazard can wear down but never finish off a struggling parent.
      p.hp = Math.min(p.hp, Math.max(1, p.hp - 6))
      s.stamina = meter(s.stamina - 12)
      fx(s, p, 'hit')
    } else {
      q.passed++
      fx(s, p, 'shield', 1.1)
    }
  }
  if (q.left > 1e-8) return
  if (q.wave === 2) {
    delete e.rush
    const won = q.passed >= 2
    say(s, won ? '躲过了 ' + q.passed + ' 波 · 一家人平安' : '只躲过 ' + q.passed + ' 波 · 回到起点按 E 再试')
    return won ? 'win' : 'lose'
  }
  q.wave++
  q.left = duration
  delete q.hit
  fx(s, target(q), 'star', 1.4)
}

const compass = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
export function rushHint(s: Savanna) {
  const q = s.eco?.rush
  if (!q) return ''
  const goal = target(q),
    p = s.animals[0]
  const d = dist(p, goal)
  const direction = compass[(Math.round((facing(p, goal) * 4) / Math.PI) + 8) % 8]
  const status =
    q.hit === undefined
      ? (d <= safeRadius ? '守住青圈' : '青圈在' + direction + Math.ceil(d) + '米') +
        ' · ' +
        (q.left - recovery).toFixed(1) +
        '秒'
      : q.hit
        ? '来不及躲开'
        : '安全'
  return (q.storm ? '雷暴' : '兽群') + (q.wave + 1) + '/3 · ' + status
}

export function validRush(value: unknown): value is Rush {
  if (!value || typeof value !== 'object') return false
  const q = value as Rush
  return (
    !!q.origin &&
    Number.isFinite(q.origin.x) &&
    Number.isFinite(q.origin.z) &&
    Math.max(Math.abs(q.origin.x), Math.abs(q.origin.z)) <= LIMIT &&
    Number.isFinite(q.yaw) &&
    Math.abs(q.yaw) <= 2 * Math.PI &&
    (q.side === 1 || q.side === -1) &&
    typeof q.storm === 'boolean' &&
    Number.isInteger(q.wave) &&
    q.wave >= 0 &&
    q.wave < 3 &&
    Number.isFinite(q.left) &&
    q.left > 0 &&
    q.left <= duration &&
    (q.left <= recovery ? typeof q.hit === 'boolean' : q.hit === undefined) &&
    Number.isInteger(q.passed) &&
    q.passed >= Number(q.hit === false) &&
    q.passed <= q.wave + Number(q.hit === false)
  )
}
