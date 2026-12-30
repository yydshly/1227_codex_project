import { clamp, damp, ease, mix } from './math'
import { species } from '../data'
import type { BondState } from './family'
import type { Item } from './routes'
import type { Realm } from '../data/types'
export interface Member {
  id: number
  type: string
  x: number
  s: number
  y: number
  yaw: number
  phase: number
  pace: number
  young: boolean
  variant: number
  ox: number
  os: number
  oy: number
}
export const MAX_HERD = 180
export function createMember(
  id: number,
  type: string,
  x: number,
  s: number,
  y: number,
  young = false
): Member {
  return {
    id,
    type,
    x,
    s,
    y,
    yaw: 0,
    phase: id * 2.175,
    pace: 1,
    young,
    variant: ((id * 253) % 97) / 97,
    ox: 0,
    os: 0,
    oy: 0,
  }
}
// Staggered formation slots prevent pile-ups. We change slots on roster edits only.
export function arrange(group: Member[], world: Realm) {
  if (!group.length) return
  group[0].ox = group[0].oy = group[0].os = 0
  if (world === 'sky') {
    // Smaller chevrons fly at staggered heights behind the lead V.
    for (let i = 1; i < group.length; i++) {
      const m = group[i],
        band = Math.floor(i / 9),
        within = i % 9,
        arm = Math.ceil(within / 2),
        wing = within % 2 ? 1 : -1
      const tier = band ? Math.ceil(band / 3) : 0,
        lane = band % 3 === 1 ? -1 : band % 3 === 2 ? 1 : 0
      m.ox = wing * arm * 1.32 + lane * 9.42
      m.os = -tier * 5.48 - arm * 1.06 - (band && !lane ? 2.27 : 0) + Math.sin(m.id * 3.81) * 0.2
      m.oy = Math.sin(tier * 1.8) * 0.62 + Math.abs(lane) * 0.78
    }
    nursery(group, world)
    return
  }
  // Preserve roster order and identities for checkpoints while reserving the
  // two outer lanes for tall adults. Keep the young near the leader.
  const heavy = (m: Member) => !m.young && world !== 'ocean' && species[m.type].size >= 1.35
  const flank = group.slice(1).filter(heavy)
  const center = group.slice(1).filter((m) => !heavy(m))
  const width = Math.max(4, Math.ceil(Math.sqrt(group.length * 2.15)))
  let tall = 0,
    small = 0
  let span = 0,
    prevHeight = 1
  for (let row = 1, at = 1; at < group.length; row++) {
    const max = Math.min(width, Math.floor(row * 1.7 + 1.6), group.length - at)
    const line: Member[] = []
    if ((row > 1 || center.length < max) && tall < flank.length) line.push(flank[tall++])
    const inner = max - Number(row > 1 && tall < flank.length)
    while (small < center.length && line.length < inner) line.push(center[small++])
    while (tall < flank.length && line.length < max) line.push(flank[tall++])
    let size = 0,
      height = 0.88,
      across = 0
    const gaps: number[] = []
    while (size < max) {
      const m = line[size],
        h = species[m.type].size
      const gap = (1.66 + clamp(h - 1, -0.32, 0.61) * 1.46 + m.variant * 0.24) * (m.young ? 0.83 : 1)
      if (across + gap > 29.5) {
        for (const unused of line.slice(size))
          if (heavy(unused)) tall--
          else small--
        break
      }
      gaps.push(gap)
      across += gap
      height = Math.max(height, h)
      size++
    }
    span += world === 'ocean' ? 1.85 : 1.19 + 0.61 * (prevHeight + height)
    prevHeight = height
    let cursor = -across / 2 + 0.42 * Math.sin(row * 2.13)
    for (let n = 0; n < size; n++) {
      const m = line[n]
      const slot = cursor + gaps[n] * 0.5
      m.ox = clamp(slot + (heavy(m) ? Math.sign(slot) * 1.07 : 0), -15.53, 15.53)
      cursor += gaps[n]
      m.os = -span + Math.sin(m.id * 2.71) * 0.52 - Math.abs(m.ox) * (0.095 + 0.05 * Math.cos(row * 1.64))
      m.oy = world === 'ocean' ? Math.sin(1.2 * m.id) * 1.48 : 0
    }
    at += size
  }
  nursery(group, world)
}
export interface Motion {
  x: number
  s: number
  y: number
  vx: number
  v: number
  elapsed: number
  gather: number
  panic: number
  drift: number
  active: Item[]
  bond?: number
  bondState?: BondState
  reunionTime?: number
  careTime?: number
}

export function reunionApproach(seconds: number) {
  return ease(clamp((3.81 - seconds) / 0.85, 0, 1)) * ease(clamp(seconds / 1.16, 0, 1))
}

// The named young always occupies roster index one after a rescue. Its side
// of approach is retained until the next roster edit, avoiding a dash across
// the leader when the call comes from the opposite edge of the trail.
function nursery(group: Member[], world: Realm) {
  const m = group[1]
  if (!m?.young || m.id !== 1) return
  const dx = m.x - group[0].x
  const heading = group[0].yaw
  const lateral = dx * Math.cos(heading) - (m.s - group[0].s) * Math.sin(heading)
  const side = group[0].s > 0 && Math.abs(lateral) > 0.32 ? Math.sign(lateral) : world === 'sky' ? 1 : -1
  const size = species[group[0].type].size
  const sky = world === 'sky',
    sea = world === 'ocean'
  m.ox = side * (sky ? 2.87 : sea ? 1.39 : 1.38) * Math.max(0.83, size)
  m.os = -(sky ? 1.52 : sea ? 1.28 : 1.48) * size
  m.oy = sky ? -0.84 : sea ? -0.46 : 0
}
export function steer(group: Member[], p: Motion, dt: number, world: Realm) {
  const young = group[1]?.young && group[1].id === 1 ? group[1] : undefined
  const side = young ? Math.sign(young.ox) || -1 : 0
  const sky = world === 'sky',
    sea = world === 'ocean'
  const leadSize = young ? Math.max(0.83, species[group[0].type].size) : 1
  const together = young ? reunionApproach(Math.max(p.reunionTime ?? 0, p.careTime ?? 0)) : 0
  const protect = young ? Math.max(p.panic, p.gather, p.bondState === 'alarm' ? 1 : 0) : 0
  const affection = clamp((p.bond ?? 50) * 0.01, 0, 1)
  const proximity = Math.max(protect, together, p.bondState === 'close' ? 0.71 : 0)
  const response = 5.74 + 2.16 * proximity
  const narrow = 1 - p.gather * (world === 'ocean' ? 0.3 : 0.23)
  const reach = Math.min(13, Math.max(0, Math.sqrt(group.length) * 1.12 - 1)) * narrow
  const mid = clamp(p.x, -15 + reach, 15 - reach)
  const blocks = p.active.filter(
    (it) =>
      !it.used &&
      (it.kind === 'rock' || it.kind === 'fire' || it.kind === 'cover') &&
      it.s < p.s + 4 &&
      it.s > p.s - 32
  )
  for (let i = 0; i < group.length; i++) {
    const m = group[i]
    if (i === 0) {
      m.x = p.x
      m.s = p.s
      m.y = p.y
      m.yaw = damp(m.yaw, Math.atan2(p.vx, p.v), 6, dt)
      m.pace = damp(m.pace, p.v / 5.6, 7, dt)
      m.phase += dt * (3 + p.v * 1.05)
      continue
    }
    const drift = Math.min(0.8, 0.18 + -m.os * 0.03)
    const wave = Math.sin(m.phase * 0.17 + i * 1.71)
    const spook = p.panic * (1 - p.gather * 0.85)
    const size = species[m.type].size
    let targetX =
      mix(p.x, mid, Math.min(1, -m.os * 0.073)) +
      m.ox * narrow +
      wave * (0.31 + 2.5 * spook) -
      p.vx * drift * (0.23 + 0.045 * Math.sin(i * 7))
    const front = young && m !== young ? ease(clamp((m.os + 5.45) / 2.16, 0, 1)) : 0
    let nearLeader = 0
    if (m === young) {
      const clearance = sky ? 2.82 : sea ? 1.26 : 1.39
      const offset = leadSize * (clearance - 0.15 * affection - (sky ? 0.27 : 0.19) * proximity)
      const radius = side * offset
      const lag = leadSize * (sky ? 1.39 : sea ? 1.15 : 1.53)
      // Move alongside the shoulder only after closing the lateral gap.
      // When crossing the trail stay behind the hind legs and tail first.
      const heading = group[0].yaw
      const forward = Math.sin(heading),
        across = Math.cos(heading)
      const sameSide = ((m.x - p.x) * across - (m.s - p.s) * forward) * side
      const safe = ease(clamp((sameSide + 0.21) / Math.max(0.53, offset * 0.72), 0, 1))
      const trail = mix(lag * (1 - 0.18 * affection), 0.38 * leadSize, proximity)
      const along = mix(
        -2.48 * leadSize,
        mix(-trail, leadSize * (sky ? 0.76 : sea ? 0.46 : 0.79), together),
        safe
      )
      // Rotate the slot with the leader. A world-space offset would send a
      // juvenile through the leader's legs when turning at full speed.
      const lateral = radius + 0.165 * wave * (1 - proximity)
      nearLeader = along * across - lateral * forward
      targetX = p.x + lateral * across + along * forward + (p.vx + p.drift) * (1 / response - dt)
    } else if (young) {
      const guard = front * protect
      // The front pair closes around the family while the adults further
      // back retain their relative order and their own avoidance behaviour.
      const edge = Math.sign(m.ox) || -side
      const span = (leadSize + size * 0.77) * (sky ? 1.98 : 1.38)
      const outer = p.x + edge * Math.max(span, Math.abs(m.ox) * 0.88)
      if (Math.abs(m.ox) > 0.81) targetX = mix(targetX, outer, guard)
      else targetX = mix(targetX, p.x + wave * 0.24, guard)
    }
    for (const it of blocks) {
      const ds = it.s - m.s,
        x = it.x + (it.kind === 'cover' ? 2.9 : 0)
      const radius = it.kind === 'cover' ? 0.91 : it.r + 0.4,
        dx = targetX - x
      if (ds > -3 && ds < 5 && Math.abs(dx) < radius && Math.abs(m.y - it.y * 3.4) < 3) {
        targetX +=
          (dx >= 0 ? 1 : -1) * (radius - Math.abs(dx)) * (1 - clamp((Math.abs(ds - 1) - 1.8) / 2.2, 0, 1))
      }
    }
    targetX = clamp(targetX, -15.6, 15.6)
    const space = world === 'sky' ? 0.16 : 0.38
    const walk = Math.sin(p.elapsed * 1.12 + m.id * 2.3) * space
    let targetS = p.s + m.os * mix(0.65, 1, narrow) - Math.abs(wave) * spook * 2 + walk
    if (m === young) targetS = p.s + nearLeader + walk * 0.23 * (1 - together)
    else if (young) {
      // Leave one clear lane for the calf to return through.
      const behind = sky ? 1.5 : sea ? 0.64 : 0.93
      const flanking = Math.abs(m.ox) > 0.81 && Math.abs(targetX - p.x) > leadSize * 1.66
      targetS -= behind * leadSize
      if (flanking) targetS += front * protect * 1.46
      else if ((targetX - p.x) * side > 0) targetS -= front * 0.48
    }
    const k = m === young ? response : (2.8 + p.gather * 3) * (1 + (m.variant - 0.5) * 0.4)
    const limit = m === young ? 13.2 : 10
    const dx = clamp((targetX - m.x) * k, -limit, limit)
    const ds = clamp(p.v + (targetS - m.s) * k, -3, m === young ? 19.2 : 16)
    m.s += ds * dt
    m.x += dx * dt
    const lift =
      m === young
        ? sky
          ? -0.94 - 0.14 * protect + 0.68 * together
          : sea
            ? -0.42 + 0.32 * together
            : 0
        : m.oy * narrow
    m.y = damp(m.y, p.y + lift, m === young ? 7 : 4, dt)
    m.yaw = damp(m.yaw, Math.atan2(dx, Math.max(ds, 1)), 5, dt)
    m.pace = damp(m.pace, Math.hypot(dx, ds) / 5.6, 4, dt)
    m.phase += (dt * (3 + 5.9 * m.pace)) / (1 + (size - 1) * 0.45) / (m.young ? 0.83 : 1)
  }
}
