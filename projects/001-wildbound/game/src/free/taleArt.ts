import { Color } from 'three'
import { clamp } from '../core/math'
import type { PoolSet } from '../view/pool'
import type { Paths } from './actorsFx'
import { dist, facing, type Animal, type Point, type Savanna } from './model'
import { approach, radial, walkable } from './range'
import { visitor } from './sagaArt'
import { fieldGoal, fieldRadius, type FieldState } from './taleAction'
import type { Landscape } from './terrain'

const gold = new Color('#ffd978'),
  aqua = new Color('#5affde'),
  white = new Color('#ffffd9')
const tau = 2 * Math.PI

// The playable cub and the lost relative share a species, never an id or a
// team slot. Keep the reunion on screen after the journal has advanced.
export class FieldCast {
  private scene?: FieldState
  private actors: Animal[] = []
  private last = 0
  private leave = 0
  private step = 0

  frame(s: Savanna, draw: (a: Animal, call: boolean) => void) {
    const e = s.eco,
      b = e?.saga,
      active = b?.field
    const p = s.animals[0]
    if (active && active !== this.scene) {
      this.scene = active
      this.step = e!.step
      this.leave = 0
      this.last = s.t
      this.actors = []
      if (active.kind === 'shelter') return
      const { at, end, bend } = active
      const rescue = active.kind === 'escort'
      const young = rescue
        ? visitor(-51, 0.25, '走失的幼崽', p.kind, 'young')
        : visitor(-52, 1, '斑马', 'zebra')
      Object.assign(young, at, { yaw: facing(at, rescue ? p : b.count ? end : bend) })
      this.actors.push(young)
      for (let i = 0; i < (rescue ? 1 : 2); i++) {
        const receiver = rescue
          ? visitor(-53, 1, '亲族', p.kind, 'herd')
          : visitor(-54 - i, 1, '野群', 'zebra')
        const pos = rescue ? bend : walkable(end, radial(end, facing(bend, end) + (i ? 0.62 : -0.67), 3.2))
        Object.assign(receiver, pos, { yaw: facing(pos, at) })
        this.actors.push(receiver)
      }
    }
    const f = this.scene
    if (!f || !this.actors.length) return
    const dt = clamp(s.t - this.last, 0, 0.18)
    this.last = s.t
    if (!active) {
      if (!this.leave) this.leave = s.t
      if (!b || e!.step !== this.step + 1 || s.t - this.leave > 8 || dist(p, f.end) > 26) {
        this.scene = undefined
        this.actors = []
        return
      }
    }
    const [young, mother] = this.actors
    const rescue = f.kind === 'escort'
    const elapsed = this.leave ? s.t - this.leave : 0
    for (const [i, a] of this.actors.entries()) {
      let look: Point
      a.speed = 0
      if (elapsed > 2.8 && dt > 0) {
        const exit = radial(f.end, facing(f.end, mother) + 0.22 * (i - 1), 30)
        approach(a, exit, i === 0 && rescue ? 4.55 : 5.44, dt, i === 0 ? 1.7 : 0)
        look = exit
      } else if (!i) {
        if (active) {
          a.speed = dt ? Math.min(8, dist(a, f.at) / dt) : 0
          a.x = f.at.x
          a.z = f.at.z
          look = rescue ? p : b!.count ? f.end : f.bend
        } else {
          if (dt) approach(a, mother, 3.4, dt, rescue ? 1.52 : 2.44)
          look = mother
        }
      } else look = young
      const turn = facing(a, look) - a.yaw
      a.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7.2)
      a.phase = (a.phase + dt * a.speed * (a.age < 1 ? 4.3 : 2.8)) % tau
      a.action =
        a.speed > 3.9 ? 'run' : a.speed > 0.1 ? 'walk' : !active ? 'graze' : i === 2 ? 'graze' : 'watch'
      draw(a, !!(rescue && (!i ? b?.count === 2 : !active && elapsed < 0.7)))
    }
  }
}

// Ground marks share the same world coordinates as the touch guide and
// keyboard hit test. A trail of moving chevrons tells the direction of travel.
export function fieldMarks(s: Savanna, t: number, paths: Paths, p: PoolSet, land: Landscape) {
  const b = s.eco!.saga!,
    f = b.field!,
    goal = fieldGoal(s)
  const floor = (at: Point) => land.water(at.x, at.z) ?? land.height(at.x, at.z)
  const radius = fieldRadius(s),
    inPlace = dist(s.animals[0], goal) <= radius
  paths.ring(goal, radius, 0.17, aqua)
  paths.ring(goal, radius + 0.196, 0.06, white, 0.94)
  if (!inPlace) {
    const u = (t / 1.23) % 1
    paths.ring(goal, radius * (0.53 + 0.42 * u), 0.08, white, 1 - u)
    for (let i = 0; i < 7; i++) {
      const dot = radial(goal, t * 0.73 + i * 2.399, radius * 0.83)
      p.get('callSpark').put(
        dot.x,
        floor(dot) + 0.96 + 0.58 * Math.sin(t * 2.6 + i),
        dot.z,
        t + i,
        0.42,
        0.67,
        0.89
      )
    }
  }
  const arrows = (from: Point, to: Point, color: Color) => {
    const yaw = facing(from, to)
    for (let i = 0.24 + ((t * 2.23) % 1.86); i < dist(from, to) - 0.62; i += 1.86) {
      const tip = radial(from, yaw, i)
      for (const side of [-1, 1])
        paths.strip(tip, radial(tip, yaw + 2.39 * side, 0.63), -0.08, 0.08, color, 0.88)
    }
  }
  if (f.kind === 'shelter') {
    const yaw = facing(f.at, goal)
    const head = radial(goal, yaw, 6.46)
    paths.strip(head, goal, -1.68, 1.68, gold, 0.17)
    arrows(head, goal, gold)
    if (inPlace) paths.ring(f.at, 1.3, 0.135, aqua, 1, 1.45, yaw + Math.PI)
    for (let i = 0; i < (p.compact ? 10 : 24); i++) {
      const u = (t * 0.83 + i * 0.317) % 1
      const axis = radial(head, yaw, -u * (inPlace ? 6.33 : 10.28))
      const dot = radial(axis, yaw + Math.PI * 0.5, Math.cos(i * 2.38 + t * 1.2) * 2.2)
      const d = 1.52 + 0.73 * Math.sin(9.23 * i)
      p.get('scuffWild').put(
        dot.x,
        floor(dot) + 0.36 + 0.69 * Math.abs(Math.sin(i * 2.09 + u)),
        dot.z,
        i + u,
        d * 1.34,
        d * 0.83,
        Math.sin(u * Math.PI) * 0.61
      )
    }
    return
  }
  if (f.kind === 'escort') {
    p.get('bond').put(f.at.x, floor(f.at) + 1.69 + 0.16 * Math.sin(4.1 * t), f.at.z, 0, 0.84, 0.84, 1)
    if (!b.count) paths.ring(f.end, 2.65, 0.074, gold, 0.86)
    else {
      const parent = s.animals[0]
      const danger = b.count === 2
      paths.strip(f.at, parent, -0.038, 0.038, danger ? gold : aqua, 0.79)
      if (!danger && dist(parent, f.end) > 3) arrows(parent, f.end, aqua)
    }
  } else {
    paths.ring(f.at, 1.22, 0.096, gold, 0.93)
    paths.ring(f.end, 2.34, 0.091, gold, 0.96)
    paths.strip(goal, f.at, -0.055, 0.055, aqua, 0.79)
    if (!b.count) arrows(f.at, f.bend, gold)
    arrows(b.count ? f.at : f.bend, f.end, gold)
  }
}
