import { Color } from 'three'
import { type V, Shape } from '../view/shape'
import type { PoolSet } from '../view/pool'
import { dist, type Savanna, type Point } from './model'
import { habitat, stopAt } from './territory'
import type { Paths } from './actorsFx'
import type { Landscape } from './terrain'

type Cover = NonNullable<ReturnType<typeof habitat>>
const { sin, cos } = Math
const soil = {
  ash: new Color('#271d1c'),
  reed: new Color('#348580'),
  grove: new Color('#57712c'),
  trail: new Color('#aa612d'),
  salt: new Color('#ffe8ca'),
}

// One instance palette per terrain. Clumps have an open middle where players
// stand, with the taller silhouettes parked on either flank of the path.
function model(kind: Cover, low: boolean) {
  const g = new Shape(low)
  if (kind === 'reed') {
    for (let i = 0; i < 7; i++) {
      const a = 2.4 * i,
        x = 0.23 * cos(a),
        z = 0.23 * sin(a),
        h = 1.12 + 0.46 * cos(a * 2)
      g.rod([x, -0.15, z], [x * 2, h, z * 2], 0.044, 0.012, i % 2 ? '#81a65b' : '#658752', 4)
      g.rod(
        [x * 2, h - 0.24, z * 2],
        [x * 2.18, h + 0.11, z * 2.18],
        0.059,
        0.038,
        i % 2 ? '#ffca76' : '#e5a459',
        5
      )
      g.rod([x, 0, z], [x * 3, 0.69, z * 3], 0.095, 0.003, '#77904b', 4, 0.31)
    }
  } else if (kind === 'salt') {
    g.orb([0, 0.02, 0], [0.76, 0.16, 0.54], '#c99988', 6, 3)
    for (let i = 0; i < 8; i++) {
      const x = cos(i * 2.4) * 0.31,
        z = sin(i * 2.4) * 0.31
      const tip: V = [x * 1.7, 0.35 + 0.13 * sin(i * 3.5), z * 1.7]
      g.rod([x, 0.02, z], tip, 0.16, 0.114, i % 2 ? '#ecc5cb' : '#ffedd2', 5)
      g.rod(tip, [tip[0] + x * 0.12, tip[1] + 0.123, tip[2] + z * 0.12], 0.114, 0, '#fff7ed', 5)
    }
  } else if (kind === 'ash' || kind === 'grove') {
    const burned = kind === 'ash'
    const bark = burned ? '#352326' : '#72412d'
    g.rod([0, -0.25, 0], [0.13, 1.24, 0], 0.24, 0.136, bark, 6)
    for (let i = 0; i < 4; i++) {
      const a = 2.4 * i,
        x = cos(a),
        z = sin(a),
        h = 1.22 + 0.24 * i
      const limb: V = [x * 0.58, h, z * 0.48]
      g.rod([0.09, 0.6 + 0.15 * i, 0], limb, 0.12, 0.067, bark, 5)
      g.rod(limb, [x * 0.7, h + 0.27, z * 0.65], 0.068, 0.029, burned ? '#754c42' : bark, 5)
      if (!burned) {
        g.orb(limb, [0.77, 0.44, 0.67], i % 2 ? '#718531' : '#809047', 7, 4)
        g.orb([x * 0.66, h + 0.29, z * 0.55], [0.52, 0.24, 0.47], '#adbb50', 7, 3)
        g.orb([x, h - 0.11, z], [0.12, 0.135, 0.12], '#e48542', 5, 3)
      } else {
        g.rod([x * 0.12, 0.1, z * 0.12], [x * 0.84, 0.03, z * 0.84], 0.137, 0.025, bark, 5)
        g.rod([x * 0.4, 0, z * 0.4], [x * 0.56, 0.45, z * 0.51], 0.065, 0.01, '#adc548', 4, 0.37)
      }
    }
  } else {
    for (const side of [-1, 1]) {
      g.orb([side * 0.105, 0.047, 0], [0.09, 0.052, 0.22], '#543827', 6, 3)
      g.orb([side * 0.12, 0.039, 0.29], [0.05, 0.038, 0.075], '#805737', 5, 3)
    }
  }
  return g
}

export function groundCover(s: Savanna, p: PoolSet, land: Landscape, paths: Paths, eye: Point, time: number) {
  const e = s.eco
  if (!e?.saga || e.saga.choice === -1) return
  for (let j = 0; j < e.route.length; j++) {
    const kind = habitat(s, j)
    const place = kind && stopAt(s, j)
    if (!kind || !place || dist(place, eye) > 64) continue
    const key = 'territory-' + kind
    const mesh = p.get(key) ?? p.add(key, model(kind, p.compact), 92)
    const angle = place.x * 2.14 + place.z * 0.72
    const dx = cos(angle),
      dz = sin(angle)
    const here = (u: number, v: number) => ({ x: place.x + u * dx - v * dz, z: place.z + u * dz + v * dx })
    const hooves = kind === 'trail',
      reed = kind === 'reed',
      woody = kind === 'grove' || kind === 'ash'
    const count = hooves ? 22 : woody ? 6 : reed ? 16 : 12
    if (dist(place, eye) < 28) {
      if (hooves) paths.strip(here(-7, 0), here(7, 0), -1.14, 1.14, soil.trail, 0.46)
      else
        for (const d of [-1, 1]) {
          const v = (place.r + 1.48) * d
          paths.patch(here(0, v), angle, 4.1, 1.57, soil[kind], reed ? 0.73 : 0.58)
        }
    }
    for (let i = 0; i < count; i++) {
      const k = i * 2.399 + angle
      const u = (i / count - 0.5) * (hooves ? 13.5 : 7.3)
      const side = i % 2 ? 1 : -1
      const { x, z } = here(
        u,
        hooves ? 0.29 * side + 0.47 * sin(u * 0.66) : side * (place.r + 1.55 + 0.58 * sin(k))
      )
      const y = land.water(x, z) ?? land.height(x, z)
      const size = (woody ? 1.19 : 1.04) + 0.29 * cos(1.67 * k)
      const sway = reed ? 0.07 * sin(time * 1.52 + k) : 0
      mesh.put(x, y, z, hooves ? -angle - Math.PI * 0.5 + 0.2 * cos(u) : k, size, size, size, sway)
      if (!hooves) p.shadow.put(x, y + 0.055, z, k, size * (woody ? 1.42 : 0.78), 1, size * 0.81)
    }
  }
}
