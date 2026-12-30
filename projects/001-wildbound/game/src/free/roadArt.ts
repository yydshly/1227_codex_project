import { Color } from 'three'
import { clamp, ease } from '../core/math'
import type { PoolSet } from '../view/pool'
import { Shape, type V } from '../view/shape'
import { child, dist, facing, type Animal, type Point, type Savanna } from './model'
import { approach, radial, walkable } from './range'
import type { Paths } from './actorsFx'
import { visitor } from './sagaArt'
import type { Landscape } from './terrain'
import { roadBeat, roadTiming, roadDuration, type RoadEvent } from './road'

const { sin, cos, PI } = Math
const smooth = (u: number) => ease(clamp(u, 0, 1))
export function roadsideVisibility(e: RoadEvent) {
  const exit = e.result === 'pass' ? smooth(e.time / 0.68) : e.result ? smooth((e.time - 1.68) / 0.93) : 0
  return smooth(e.age / 0.32) * (1 - exit)
}
// Anticipate the input window: the mother raises her trunk, the hyenas
// flatten and the wind turns before the player is prompted to act.
function opening(e: RoadEvent) {
  if (e.choice === undefined || !roadTiming(e)) return 0
  if (e.result) return e.result === 'win' ? 1 : 0
  const beat = roadBeat(e)
  return smooth((beat - 0.3) / 0.16) * (1 - smooth((beat - 0.91) / 0.09))
}
function local(e: RoadEvent, across: number, along: number, origin: Point = e) {
  const a = e.yaw
  return { x: origin.x + cos(a) * across + sin(a) * along, z: origin.z + sin(a) * across - cos(a) * along }
}

// These animals inhabit one encounter only. Their gait and posture use the
// normal wildlife rigs; none is added to the simulation's herd or prey list.
export class RoadCast {
  private cast: Animal[] = []
  private last?: RoadEvent
  private clock = 0
  frame(s: Savanna, e: RoadEvent, draw: (a: Animal, call: boolean, opacity: number) => void) {
    const dt = s.t - this.clock
    const cut = e !== this.last || dt < 0 || dt > 0.68
    if (cut) this.cast.length = 0
    this.last = e
    this.clock = s.t
    const alpha = roadsideVisibility(e)
    if (alpha < 0.01) return
    const t = e.age,
      win = e.result === 'win',
      done = e.result !== undefined
    const away = done ? smooth(e.time / 2) : 0
    const open = opening(e)
    const leader = s.animals[0],
      k = child(s)
    const at = (x: number, z: number, origin: Point = e) => local(e, x, z, origin)
    let n = 0
    const pose = (
      kind: Animal['kind'],
      pos: Point,
      look: Point,
      action: Animal['action'],
      speed = 4,
      call = false,
      age = 1,
      role: Animal['role'] = 'wild',
      opacity = 1
    ) => {
      const index = n++
      const bird = kind === 'egret'
      const dest = bird ? pos : walkable(e, pos)
      const spawned = !this.cast[index]
      const a = (this.cast[index] ??= visitor(-141 - index, age, '', kind, role))
      if (!bird) {
        // Keep bodies out of the player and the following cub on a narrow path.
        for (const body of [leader, k]) {
          if (!body) continue
          const gap = (kind === 'elephant' ? 1.31 * age + 0.96 : 1.04) + body.age * 0.4
          if (dist(dest, body) < gap) {
            const shift = radial(body, dist(body, dest) < 0.01 ? e.yaw + 1.57 : facing(body, dest), gap)
            dest.x = shift.x
            dest.z = shift.z
          }
        }
      }
      if (spawned || (kind === 'zebra' && dist(a, dest) > 12)) {
        a.x = dest.x
        a.z = dest.z
        a.yaw = facing(a, look)
        a.phase = index * 1.9
      } else if (dt > 0) {
        if (dist(a, dest) > 0.04) approach(a, dest, speed, dt)
        else a.speed = 0
        if (a.speed < 0.17) {
          const delta = facing(a, look) - a.yaw
          a.yaw += Math.atan2(sin(delta), cos(delta)) * Math.min(1, dt * 6)
        }
        a.phase += (2 + Math.min(12, a.speed) * (age < 0.8 ? 4.23 : 2.68)) * dt
      }
      a.aim = look
      a.action = a.speed > 4.4 ? 'run' : a.speed > 0.26 && action !== 'stalk' ? 'walk' : action
      if (alpha * opacity > 0.01) draw(a, call, alpha * opacity)
    }
    switch (e.kind) {
      case 'egret':
      case 'nest': {
        const pool = e.kind === 'egret'
        const point = pool && e.choice === 0 ? e.goal : e
        const count = pool ? 2 : 1
        for (let i = 0; i < count; i++) {
          const a = t * (pool ? 1.52 : 1.95) + i * PI
          const x = cos(a) * 1.81 + away * 5 * (i ? -1 : 1),
            z = sin(a) * 1.06 + away * 6
          pose('egret', at(x, z, point), at(x - sin(a), z + cos(a), point), 'walk', 6.2)
        }
        if (!pool) {
          const x = -6.2 + smooth(t / 3.6) * 4.5
          const leave = win ? away * 7 : 0
          pose('gnu', at(x - leave, 1.12 + leave), e, 'watch', 5.3)
        }
        break
      }
      case 'calf': {
        const rescued = win ? smooth(e.time / 1.45) : 0
        // The mother steps back to give the calf room to climb out. Their
        // trunks can meet without the pair occupying the same ground.
        const mother = at(4.22 - (e.choice === 1 ? 1.04 * (1 - rescued) : 0) + 0.89 * rescued, 2.24)
        const calf = at(-1.14 + rescued * 2.68, 0.3 + rescued * 1.16)
        pose(
          'elephant',
          mother,
          calf,
          e.choice === 1 && open < 0.5 ? 'dig' : 'watch',
          2.2,
          win ? e.time < 0.55 : e.choice === 1 ? open > 0.5 : sin(t * 2) > 0.84
        )
        pose(
          'elephant',
          calf,
          mother,
          win ? 'idle' : 'dig',
          2.84,
          win ? e.time > 0.8 : sin(t * 2 - 1) > 0.8,
          0.18
        )
        break
      }
      case 'ambush': {
        for (const side of [-1, 1]) {
          const advance = smooth(t / 2.31)
          const flee = win ? away : 0
          const p = at(
            side * (4.77 - advance * 2.91 + flee * 7),
            3.8 - advance * 4.2 + side * 1.13 + flee * 5
          )
          pose(
            'hyena',
            p,
            leader,
            e.choice === 0 ? (open > 0.5 ? 'stalk' : 'watch') : t < 1.96 ? 'stalk' : 'warn',
            flee ? 7 : 2.29,
            false,
            1,
            'hunter'
          )
        }
        break
      }
      case 'herd': {
        // The stripe of empty ground crosses the path in phase with the
        // opening. Both ends of a passing group recede before wrapping.
        for (let i = 0; i < 6; i++) {
          const foal = i === 5
          const cross = e.choice === 0 && !done
          const x = cross
            ? ((roadBeat(e) * 18 + 27 - i * 1.43) % 18) - 9
            : e.choice === 1
              ? (done ? 2.7 + e.time : e.time) * 4.83 + 8.45 - i * 3.11
              : t * 3.65 + 3.4 - i * 3.32
          const opacity = 1 - smooth((Math.abs(x) - 6.9) / 2.03)
          const z = (i % 2 ? 1.34 : -1.12) + 0.27 * sin(i * 6.23 + t)
          pose(
            'zebra',
            at(x, z),
            at(x + 2, z),
            'run',
            cross ? 7.24 : 5.3,
            false,
            foal ? 0.45 : 1,
            foal ? 'young' : 'wild',
            opacity
          )
        }
        break
      }
      case 'feast': {
        const spared = win && e.choice === 1
        const escape = spared ? away : 0
        const gazelle = at(-2.07 - escape * 5.2, 1.21 + escape * 7)
        const scavenger = at(1.8 + away * 6, 1.58 + away * 4, e.choice === 0 ? e.goal : e)
        pose(
          'hyena',
          scavenger,
          e.choice === 1 && open > 0.5 ? leader : gazelle,
          e.choice === undefined ? 'graze' : 'warn',
          6.7,
          false,
          1,
          'hunter'
        )
        pose('gazelle', gazelle, scavenger, spared ? 'flee' : 'rest', 7.34)
        break
      }
      case 'elder': {
        const who = k ?? leader,
          near = dist(who, e) < 6
        const spot =
          near && win ? radial(who, facing(who, e), 2.02) : at(-1.13, 0.82, e.choice === 0 ? e.goal : e)
        pose(
          s.pride ? 'lion' : 'gnu',
          spot,
          who,
          near && win ? 'nuzzle' : 'watch',
          3.47,
          win ? e.time < 0.44 : e.choice === 1 ? roadBeat(e) < 0.4 : sin(2.65 * t) > 0.72,
          1,
          'elder'
        )
      }
    }
  }
}

// Static props are built once, as one instanced batch for each habitat.
function reed(low: boolean) {
  const g = new Shape(low)
  for (let i = 0; i < 8; i++) {
    const a = 2.4 * i,
      dx = cos(a) * 0.22,
      dz = sin(a) * 0.22,
      h = 1.32 + 0.36 * sin(3.7 * i)
    const foot: V = [dx, -0.12, dz]
    g.rod(foot, [dx * 2.9, h * 0.64, dz * 2.9], 0.093, 0.002, i % 2 ? '#6da057' : '#a0b859', 4, 0.34)
    if (i % 2 === 0) continue
    const top: V = [dx * 1.77, h, dz * 1.77]
    g.rod(foot, top, 0.044, 0.028, '#90a754', 4)
    g.rod(top, [dx * 1.95, h + 0.32, dz * 1.95], 0.074, 0.047, '#e4984b', 5)
    g.orb([dx * 1.95, h + 0.32, dz * 1.95], [0.061, 0.093, 0.061], '#ffdc98', 5, 3)
  }
  return g
}
function nest(low: boolean) {
  const g = new Shape(low)
  g.orb([0, 0.1, 0], [0.84, 0.21, 0.79], '#57321f', 9, 4)
  const step = PI / 6
  for (let j = 0; j < 4; j++) {
    const stem = (a: number): V => {
      const r = 0.68 + 0.065 * j + 0.087 * sin(a * 9 + j)
      return [r * cos(a), 0.12 + j * 0.113 + 0.06 * sin(a * 3 + j), r * sin(a)]
    }
    for (let i = 0; i < 12; i++) {
      const a = i * step + j * 2.4
      g.rod(
        stem(a),
        stem(a + step * 1.35),
        0.096,
        0.053,
        ['#b07a41', '#784b2b', '#e1ad5c'][(i + j) % 3],
        5,
        0.78
      )
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * PI * 2) / 3,
      x = 0.29 * cos(a),
      z = 0.29 * sin(a)
    g.orb([x, 0.51, z], [0.232, 0.327, 0.22], i === 1 ? '#a7dace' : '#dbf1db', 9, 6, 0.18 * cos(a))
    for (let n = 0; n < 6; n++) {
      const b = n * 2.4
      g.orb(
        [x + 0.155 * cos(b), 0.723 + 0.03 * sin(n * 1.8), z + 0.15 * sin(b)],
        [0.034, 0.039, 0.038],
        '#94744c',
        4,
        3
      )
    }
  }
  return g
}
function meal(low: boolean) {
  const g = new Shape(low)
  g.orb([0, 0.16, 0], [0.57, 0.27, 0.36], '#a65230', 7, 4)
  g.orb([0.07, 0.29, -0.1], [0.415, 0.207, 0.303], '#c7713e', 7, 4)
  g.rod([0.23, 0.22, 0], [0.75, 0.47, 0.11], 0.19, 0.123, '#e5a153', 6)
  g.rod([0.67, 0.45, 0.1], [1.03, 0.61, 0.16], 0.084, 0.07, '#ffdb96', 6)
  for (const z of [-0.07, 0.07]) g.orb([1.03, 0.61, 0.16 + z], [0.106, 0.107, 0.107], '#ffe9b1', 6, 4)
  return g
}

const mint = new Color('#49ffe0'),
  glow = new Color('#fff2ae'),
  pool = new Color('#418d91'),
  mud = new Color('#63351d'),
  ash = new Color('#27191f')
export function roadMarks(
  s: Savanna,
  e: RoadEvent,
  t: number,
  paths: Paths,
  p: PoolSet,
  land: Landscape,
  guide: boolean
) {
  const opacity = roadsideVisibility(e)
  if (opacity < 0.01) return
  const wet = e.kind === 'egret',
    bird = e.kind === 'nest',
    win = e.result === 'win'
  const floor = (a: Point) => land.water(a.x, a.z) ?? land.height(a.x, a.z)
  const spark = (q: Point, dy: number, size: number, angle: number, alpha: number, key = 'callSpark') => {
    p.get(key).put(q.x, floor(q) + dy, q.z, angle, size, size, alpha * opacity)
  }
  if (wet || bird || e.kind === 'calf' || e.kind === 'feast') {
    const reach = wet || e.kind === 'calf' ? 2.55 : 1.55
    paths.patch(e, e.yaw, reach, reach * 0.86, wet ? pool : mud, 0.79 * opacity)
    const cluster = e.kind === 'calf' ? 3 : 7
    const rush = p.get('road-reed') ?? p.add('road-reed', reed(p.compact), 10)
    for (let i = 0; i < cluster; i++) {
      const a = (PI * (i + 0.5)) / cluster
      const q = local(e, reach * cos(a) * 1.14, reach * sin(a) * 0.94)
      const h = opacity * (wet ? 1 : 0.54) * (0.79 + 0.28 * cos(i * 2.34))
      rush.put(q.x, floor(q), q.z, a, h, h, h, 0.058 * sin(t * 1.28 + i))
    }
    if (wet || e.kind === 'calf') {
      for (let j = 0; j < 2; j++) {
        const u = (t * 0.63 + 0.5 * j) % 1
        const center = local(e, wet ? 0.41 : -1.14, 0.29)
        paths.ring(center, 0.27 + 1.67 * u, 0.055, wet ? mint : glow, 0.63 * (1 - u) * opacity)
      }
    }
    if (bird || (e.kind === 'feast' && s.pride)) {
      const id = bird ? 'road-nest' : 'road-meal'
      const model = p.get(id) ?? p.add(id, bird ? nest(p.compact) : meal(p.compact), 1)
      const size =
        opacity * (bird ? 1 : 1.25) * (win && e.choice === 0 && !bird ? 1 - smooth(e.time / 0.65) : 1)
      if (size > 0.01) model.put(e.x, floor(e) + 0.04, e.z, -e.yaw, size)
    }
  } else if (e.kind === 'fire') {
    const strength = opacity * (win && e.choice === 1 ? 1 - smooth(e.time / 0.64) : 1)
    const gap = e.choice === 0 ? 0.36 + 2.12 * opening(e) : e.choice === 1 ? 1.04 : 1.78
    for (const side of [-1, 1]) {
      paths.patch(local(e, side * (gap + 2.24), 0), e.yaw, 2.32, 1.29, ash, 0.79 * opacity)
      for (let i = 0; i < 8; i++) {
        const pos = local(e, side * (gap + i * 0.61), 0.6 * sin(2 * i + side))
        if (land.water(pos.x, pos.z) !== undefined) continue
        const h = (0.67 + 0.4 * sin(i * 5.63 + side) ** 2) * strength
        if (h > 0.01) p.get('flame').put(pos.x, floor(pos), pos.z, i, h, h, h)
        if (strength > 0.38 && i % 4 === 0) p.get('ashColumn').put(pos.x, floor(pos), pos.z, 0, 1.37)
      }
    }
  }
  if (!guide) return
  const point = e.choice === undefined ? e : e.goal
  if (!e.result && e.choice !== undefined) {
    const r = e.radius,
      pulse = 0.5 + 0.5 * sin(t * 4)
    const close = dist(s.animals[0], point) <= r
    const open = opening(e)
    paths.ring(point, r, 0.113 + 0.074 * pulse + 0.1 * open, mint, opacity)
    paths.ring(point, r + 0.24, 0.055, glow, opacity * (close ? 0.9 : 0.38 + 0.33 * pulse))
    if (roadTiming(e)) {
      const u = roadBeat(e)
      paths.ring(
        point,
        r + 0.15 + Math.max(0, 0.46 - u) * 3,
        0.105,
        u < 0.46 ? glow : mint,
        opacity * (u > 0.91 ? 0.15 : 0.9)
      )
    } else if (e.held)
      paths.ring(point, r - 0.25, 0.13, glow, opacity, PI * (1 - Math.min(1, e.held / roadDuration(e))))
    for (let j = 0; j < 6; j++) {
      const a = t * 0.79 + (PI * j) / 3
      const q = radial(point, a, r * 0.97)
      spark(q, 0.34 + 0.63 * (0.5 + 0.5 * cos(t * 2.76 + j)), 0.49 + 0.43 * open, a, 0.88)
    }
  } else if (!e.result || win) {
    const bond = win && ['elder', 'calf', 'nest'].includes(e.kind)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.399 + t * 0.71
      const q = radial(point, a, (win ? 1 + e.time : 1.48) + 0.22 * sin(i * 1.71))
      const rise = win ? e.time * 1.21 : 0
      spark(q, 0.7 + 0.6 * sin(i * 2.8 + t * 1.83) + rise, win ? 0.6 : 0.39, a, 0.84)
    }
    if (bond) spark(e, 1.84 + e.time * 0.5, 0.43, 0, 0.96, 'bond')
  }
}
