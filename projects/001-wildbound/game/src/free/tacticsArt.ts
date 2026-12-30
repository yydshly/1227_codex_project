import { Color } from 'three'
import type { Paths } from './actorsFx'
import type { PoolSet } from '../view/pool'
import { Shape, type V } from '../view/shape'
import type { Landscape } from './terrain'
import { dist, facing, type Animal, type Point, type Savanna } from './model'
import { radial } from './range'
import { visitor } from './sagaArt'
import { tacticRadius, tacticGoal, fireWindow, firePeriod, flockTime, digTime } from './tactics'

const mint = new Color('#5affde'),
  ochre = new Color('#ebac59'),
  green = new Color('#6de267'),
  ivory = new Color('#fff5d6'),
  red = new Color('#fc5329')
const pi = Math.PI

// The three clues retain different silhouettes and heights even at dusk or
// with colour vision deficiencies. All clumps use one instanced mesh per kind.
function clueShape(k: number, low: boolean) {
  const g = new Shape(low)
  if (k === 0) {
    g.orb([0, 0.16, 0], [0.46, 0.34, 0.36], '#485041', 6, 4)
    for (let i = 0; i < 6; i++) {
      const x = Math.cos(2.4 * i),
        z = Math.sin(2.4 * i)
      g.orb(
        [0.24 * x, 0.34 + 0.12 * (i % 2), 0.26 * z],
        [0.22, 0.17, 0.16],
        i % 2 ? '#9ebf4c' : '#69a342',
        5,
        3
      )
      g.rod(
        [0.14 * x, 0.32, 0.14 * z],
        [0.52 * x, 0.68 + 0.12 * Math.cos(i), 0.55 * z],
        0.087,
        0,
        '#a1c966',
        4,
        0.34
      )
    }
  } else if (k === 1) {
    for (let i = 0; i < 6; i++) {
      const x = 0.26 * Math.sin(i * 2.4),
        z = 0.26 * Math.cos(i * 2.4)
      const tip: V = [1.47 * x, 0.22 + 0.066 * i, z * 1.47]
      g.rod([x, -0.12, z], tip, 0.136, 0.102, i % 2 ? '#f9debd' : '#dfcac4', 5)
      g.rod(tip, [x * 1.6, tip[1] + 0.16, z * 1.6], 0.102, 0, '#fff6d7', 5)
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const x = 0.4 * Math.cos(i * 2.4),
        z = 0.4 * Math.sin(i * 2.4)
      const knee: V = [x, 0.33 + 0.12 * Math.cos(i * 1.5), z]
      g.rod([0, 0.07, 0], knee, 0.11, 0.068, '#894628', 5)
      g.rod(knee, [x * 0.91, 0.76 + 0.23 * Math.sin(i), z * 0.75], 0.068, 0.037, '#b97938', 5)
      g.rod(knee, [x * 1.42, 0.53, z * 1.67], 0.055, 0.014, '#c5924e', 4)
    }
  }
  return g
}

export function tacticMarks(s: Savanna, t: number, paths: Paths, p: PoolSet, land: Landscape) {
  const a = s.eco!.saga!.tactic!,
    goal = tacticGoal(s),
    r = tacticRadius(s)
  const y = (u: Point) => land.water(u.x, u.z) ?? land.height(u.x, u.z)
  const at = (u: Point, level: number, key: string, size: number, alpha: number, i: number) =>
    p.get(key).put(u.x, y(u) + level, u.z, t + i, size, size, alpha)
  if (a.kind === 'seep') {
    for (const [i, q] of a.sites.entries()) {
      const k = (i - a.wet + 3) % 3
      const color = [green, ivory, ochre][k]
      const key = 'seep-trace-' + k
      const mesh = p.get(key) ?? p.add(key, clueShape(k, p.compact), 6)
      for (let v = 0; v < 5; v++) {
        const spot = radial(q, 2.399 * v, 0.31 + 0.226 * v)
        const scale = 1.25 + 0.24 * Math.cos(v * 3)
        mesh.put(spot.x, y(spot), spot.z, v, scale, scale, scale)
        p.shadow.put(spot.x, y(spot) + 0.065, spot.z, v, 0.74, 1, 0.56)
      }
      paths.ring(q, r, 0.112, color)
      paths.patch(q, 0, 1.6, 1.4, color, 0.39)
      for (let j = 0; j < 7; j++) {
        const u = radial(q, 2.399 * j, 0.32 + 0.074 * j)
        if (k === 0) {
          const leaf = radial(u, j, 0.52)
          paths.strip(u, leaf, -0.18, 0.18, green, 0.87)
          at(leaf, 0.65 + 0.35 * Math.sin(j * 1.4 + t * 3), 'pollen', 1, 0.97, j)
        } else if (k === 2) {
          paths.strip(q, u, -0.041, 0.041, ochre, 0.83)
        }
      }
      if (i === a.pick) paths.ring(q, r + 0.24, 0.131, mint)
    }
    if (a.clock > 0 && a.pick === a.wet)
      paths.ring(goal, 1.8, 0.09, mint, 1, Math.max(0, pi * (1 - a.clock / digTime(a))))
  } else if (a.kind === 'break') {
    const turn = facing(a.origin, goal)
    const lit = a.clock <= fireWindow(a)
    const edge = (a.clock - fireWindow(a)) / (firePeriod(a) - fireWindow(a))
    const spread = lit ? r : r + 3.83 * edge
    paths.ring(goal, r, 0.19, lit ? mint : ivory)
    paths.ring(goal, spread + 0.29, 0.145, lit ? mint : red)
    for (let j = 0; j < 15; j++) {
      const q = radial(goal, turn + 0.202 * (j - 7), spread)
      if (lit) {
        at(q, 0.62 + Math.abs(Math.sin(t * 1.98 + j)) * 0.5, 'callSpark', 0.8, 0.91, j)
      } else {
        p.get('flame').put(q.x, y(q) + 0.13, q.z, j, 0.68, 0.55 + 0.18 * Math.cos(t * 6 + j), 0.73)
        if (j % 3 === 0) at(q, 0.88, 'scuffWild', 2, 0.48, j)
      }
    }
  } else {
    const b = s.eco!.saga!
    const second = a.sites[1 - a.pick]
    if (!b.count) paths.ring(second, r, 0.096, ochre, 0.92)
    paths.ring(goal, r, 0.17, mint)
    if (a.called) {
      paths.ring(goal, r - 0.22, 0.13, ivory, 1, Math.max(0, pi * (1 - a.clock / flockTime(a))))
      paths.ring(goal, r + ((t * 4) % 4), 0.088, mint, 0.68)
    }
    for (const point of a.sites) {
      paths.strip(a.origin, point, -0.97, 0.97, ochre, 0.18)
      const yaw = facing(a.origin, point)
      for (let j = 0.8 + ((t * 2) % 1.85); j < dist(a.origin, point) - 0.5; j += 1.85) {
        const end = radial(a.origin, yaw, j)
        for (const side of [-1, 1])
          paths.strip(
            end,
            radial(end, yaw + side * 2.38, 0.61),
            -0.064,
            0.064,
            point === goal ? mint : ochre,
            0.93
          )
      }
    }
  }
  if (dist(s.animals[0], goal) > r)
    for (let j = 0; j < 5; j++) {
      const q = radial(goal, t * 0.74 + 2.399 * j, r * 0.93)
      at(q, 0.92 + 0.56 * Math.sin(t * 2.42 + j), 'callSpark', 0.55, 0.89, j)
    }
}

// Two small bands share the terrain but never appear in prey lists or mutate
// wildlife population. Their positions are reconstructed from the saved call.
export class CrossingHerd {
  private animals = Array.from({ length: 6 }, (_, i) =>
    visitor(-71 - i, i % 3 === 2 ? 0.57 : 1, '迁徙的野群', i < 3 ? 'gazelle' : 'gnu')
  )
  frame(s: Savanna, draw: (a: Animal) => void) {
    const b = s.eco!.saga!,
      a = b.tactic!
    for (const [i, v] of this.animals.entries()) {
      const side = i < 3 ? 0 : 1
      const n = i % 3
      const moving = side === a.pick && a.called
      const done = side !== a.pick && b.count
      const progress = done ? 1 : moving ? a.clock / flockTime(a) : 0
      const yaw = facing(a.origin, a.sites[side])
      const pos = radial(a.origin, yaw, 1.48 + progress * 9.85 + 0.7 * (i % 2))
      const point = radial(pos, yaw + pi * 0.5, (side ? 1 : -1) * (0.69 + 1.34 * n))
      v.x = point.x
      v.z = point.z
      v.yaw = yaw + (moving ? 0 : 0.3 * Math.sin(i * 1.98))
      v.speed = moving && dist(s.animals[0], tacticGoal(s)) <= tacticRadius(s) ? 9.85 / flockTime(a) : 0
      v.action = v.speed > 0 ? 'run' : done ? 'graze' : 'watch'
      v.phase = progress * 33 + i * 0.67
      draw(v)
    }
  }
}
