import * as T from 'three'
import { clamp, random } from '../core/math'
import { Shape, tone, type V } from '../view/shape'
import type { PoolSet } from '../view/pool'
import { riverHalf, riverX, type Savanna } from './model'
import { mapSites, type Field } from './terrainField'

const { cos, sin, PI } = Math
const tau = PI * 2

function papyrus() {
  const b = new Shape(),
    rng = random(546)
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      u = cos(a),
      v = sin(a),
      h = 0.55 + rng() * 0.68,
      d = 0.28 + rng() * 0.16
    const top: V = [u * d, h, v * d]
    const green = i % 2 ? '#6f9128' : '#929932'
    b.leaf([u * 0.1, -0.11, v * 0.1], [0.57 * u, 0.57 * h, 0.62 * v], 0.093, green)
    b.leaf(
      [u * 0.09, -0.11, v * 0.09],
      [0.37 * u - 0.19 * v, 0.81 * h, 0.37 * v + 0.19 * u],
      0.074,
      '#53723b'
    )
    if (i > 3) continue
    b.rod([u * 0.1, -0.21, v * 0.1], top, 0.023, 0.016, green, 3)
    for (let k = 0; k < 6; k++) {
      const t = a + k * 1.047
      b.face(
        top,
        [top[0] + 0.09 * cos(t + 0.56), h + 0.127, top[2] + 0.09 * sin(t + 0.56)],
        [top[0] + 0.19 * cos(t), h + 0.01, top[2] + 0.19 * sin(t)],
        k % 2 ? '#f0c65b' : '#f3e277'
      )
    }
  }
  return b
}

function crystals() {
  const b = new Shape()
  for (let j = 0; j < 6; j++) {
    const h = j === 0 ? 1.12 : 0.289 + 0.111 * (j % 4),
      a = j * 2.399,
      d = j ? 0.316 : 0
    const ring = (y: number, r: number): V[] =>
      Array.from({ length: 5 }, (_, i) => [
        (d + y * d * 0.73) * cos(a) + r * cos(a + i * 1.2566),
        h * y,
        (d + y * d * 0.73) * sin(a) - r * sin(a + i * 1.2566),
      ])
    b.rings([ring(-0.18, 0.29), ring(0.18, 0.24), ring(0.76, 0.182), ring(1, 0.021)], (k, i) =>
      tone(['#b2878b', '#d7baca', '#fff4cf'][k], 0.83 + 0.13 * ((i + j) % 4))
    )
  }
  return b
}

// Short arcs can follow the actual floor; the den remains walkable.
function thatch() {
  const b = new Shape(),
    rand = random(441)
  b.orb([0, 0.08, 0], [0.79, 0.21, 0.34], '#95552c', 8, 4)
  for (let i = 0; i < 14; i++) {
    const h = 0.16 + 0.129 * rand(),
      z = (rand() - 0.5) * 0.66,
      x = (rand() - 0.5) * 0.42
    const col = i % 3 === 0 ? '#91552d' : i % 2 ? '#efb64c' : '#f8ce70'
    b.rod([x - 0.71, h - 0.099, z - 0.04], [x + 0.67, h + 0.071, z + 0.13], 0.039, 0.014, col, 3)
    if (i % 3 === 0) b.leaf([x - 0.1, h, z], [x + 0.6, h + 0.21, z - 0.17], 0.076, '#b29835')
  }
  return b
}

function pillar() {
  const b = new Shape()
  const colors = ['#763d30', '#9f5731', '#c0814d', '#fac486']
  for (let i = 0; i < 4; i++) {
    const size = 0.88 - 0.15 * i
    b.orb(
      [0.08 * sin(i * 2), i * 0.371 - 0.031 * i * i, 0],
      [size, 0.26 - 0.02 * i, size * 0.71],
      colors[i],
      7,
      4,
      0.071
    )
  }
  return b
}

type Reed = { x: number; z: number; y: number; size: number; angle: number; id: number }
export class Landmarks {
  private reeds: Reed[] = []
  private gravel: Reed[] = []
  constructor(
    private p: PoolSet,
    private field: Field,
    growth: T.Material
  ) {
    p.add('papyrus', papyrus(), 620, growth)
    p.add('rockSalt', crystals(), 124)
    p.add('nestArc', thatch(), 188)
    p.add('rockCairn', pillar(), 64)
    const rng = random(8271)
    const plant = (x: number, z: number, id: number) => {
      const y = field.height(x, z)
      if (y < -0.24 || y > 0.42) return
      const stone = rng() < 0.26
      const size = stone ? 0.113 + 0.239 * rng() : 0.497 + 0.927 * rng()
      const list = stone ? this.gravel : this.reeds
      list.push({ x, z, y, angle: tau * rng(), size, id })
    }
    for (const b of mapSites) {
      if (b.kind !== 'pond' && b.kind !== 'well') continue
      const beach = b.kind === 'well' ? 0.647 : 0.801
      for (let j = 0; j < b.r * 1.85; j++) {
        const a = tau * rng()
        // Open south-eastern drinking beach, in view at the start.
        if (b.id === 0 && a < 1.94) continue
        for (let k = 0; k < 11; k++) {
          const d = b.r * beach + (rng() - 0.5) * 1.93,
            t = a + 0.22 * rng()
          plant(b.x + d * cos(t), b.z + d * sin(t), b.id)
        }
      }
    }
    for (let j = 0; j < 117; j++) {
      const z0 = 200 * rng() - 100
      if (mapSites.some((f) => f.kind === 'ford' && Math.abs(f.z - z0) < 6.7)) continue
      for (let i = 0; i < 9; i++) {
        const z = z0 + 4.2 * rng()
        plant(riverX(z) + (j % 2 ? 1 : -1) * (riverHalf(z) + 1.44 * rng() - 0.61), z, -1)
      }
    }
  }
  frame(s: Savanna, cam: T.Camera, low: boolean) {
    const eye = cam.position,
      range = low ? 39 : 60
    const put = (
      key: string,
      x: number,
      z: number,
      angle: number,
      size: number,
      vertical = size,
      depth = size
    ) => {
      this.p.get(key).put(x, this.field.height(x, z), z, angle, size, vertical, depth)
    }
    for (const a of this.gravel) {
      if ((a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 < range * range)
        this.p.get('lod-rock0').put(a.x, a.y, a.z, a.angle, a.size, a.size * 0.62, a.size)
    }
    for (const a of this.reeds) {
      if ((a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 > range * range) continue
      const d = a.id < 0 ? 1 : clamp(s.sites[a.id].stock / 80, 0.0, 1)
      if (d > 0.02 && a.angle * 0.052 < d)
        this.p.get('papyrus').put(a.x, a.y, a.z, a.angle, a.size, a.size * (0.16 + 0.84 * d), a.size)
    }
    for (const site of s.sites) {
      const { x, z, r, kind, id } = site
      if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > (range + r) ** 2) continue
      const stock = clamp(site.stock * 0.01, 0, 1)
      switch (kind) {
        case 'grass':
          for (let i = 0; i < r * 5.5; i++) {
            const a = i * 2.399 + id,
              d = r * Math.sqrt((i + 0.71) / (r * 5.5)) * 0.9
            if ((i % 5 === 0 && stock < 0.3) || (i % 4) * 0.063 >= stock) continue
            const size = 0.565 + 0.31 * cos(i * 18.32)
            put(
              i % 5 === 0 ? 'gold' : 'sprig',
              x + d * cos(a),
              z + d * sin(a),
              a,
              size,
              (0.067 + 1.103 * stock) * size * (i % 5 === 0 ? 1.89 : 1.42)
            )
          }
          // Successive generations can recognise the restored pasture
          // even after its seed delivery is no longer the active objective.
          if (s.eco?.nursery.includes(id) && stock > 0.29) {
            for (let i = 0; i < 18; i++) {
              const a = i * 2.399 + id
              const d = r * (0.79 + 0.12 * cos(i * 4.3))
              const size = (0.664 + 0.195 * sin(i * 1.89)) * stock
              put('bloom', x + d * cos(a), z + d * sin(a), a, size, size * 1.729)
            }
          }
          break
        case 'salt':
          for (let i = 0; i < 18; i++) {
            const a = i * 2.39 + id,
              d = r * (0.63 + 0.21 * sin(3.76 * i))
            const k = 0.44 + 0.38 * (1 + sin(2 * i))
            put(
              'rockSalt',
              x + cos(a) * d,
              z + sin(a) * d,
              a,
              k * (0.41 + 0.59 * stock),
              k * (0.12 + 0.88 * stock)
            )
          }
          break
        case 'rock':
          for (let i = 0; i < 3; i++) {
            const a = 3.97 + i * 0.667
            put('rockCairn', x + r * 0.632 * cos(a), z + r * 0.632 * sin(a), a, i === 1 ? 1.49 : 0.94)
          }
          break
        case 'ford':
          // Thin, flat stepping stones indicate both paths through the river.
          for (let row = -1; row <= 1; row += 2)
            for (let i = -5; i < 6; i++) {
              const v = z + row * 4.225 + 0.28 * sin(i * 5.3)
              put(
                'lod-rock0',
                riverX(v) + i * 1.5,
                v,
                i,
                0.52 + 0.19 * cos(i * 4),
                0.22 + 0.05 * cos(i * 3),
                0.393
              )
            }
          break
        case 'well':
          for (let i = 0; i < 26; i++) {
            const a = (i * tau) / 26,
              d = r * (0.692 + 0.049 * cos(5 * a))
            if (i % 9 < 2) continue
            put(
              'lod-rock1',
              x + d * cos(a),
              z + d * sin(a),
              a,
              0.445 + 0.169 * cos(i * 2),
              0.26 + 0.104 * sin(i),
              0.53
            )
          }
          if (!site.active)
            for (let i = 0; i < 5; i++) {
              const a = 2.399 * i,
                d = i ? 1.1 : 0
              put('lod-rock0', x + d * cos(a), z + d * sin(a), a, 0.79, 0.296, 0.58)
            }
          break
        case 'den': {
          const level = id === s.home ? s.level : 0
          for (let i = 0; i < 25; i++) {
            const a = (i * tau) / 25,
              d = r * (0.67 + 0.027 * sin(a * 8))
            if (i % 8 > 5) continue
            if (!level && i % 3) continue
            put(
              'nestArc',
              x + d * cos(a),
              z + d * sin(a),
              -a - PI / 2,
              level ? 0.962 : 0.687,
              level ? 0.847 + 0.29 * level : 0.63
            )
            if (level > 1 && i % 2 === 0) put('bloom', x + d * 1.19 * cos(a), z + d * 1.19 * sin(a), a, 1.25)
          }
          if (level >= 2)
            for (let j = 0; j < level; j++)
              for (let i = 0; i < 8; i++) {
                const a = (i * tau) / 8,
                  u = (j * tau) / level + 0.39
                put(
                  'nestArc',
                  x + cos(u) * 1.84 + cos(a),
                  z + sin(u) * 1.84 + sin(a),
                  -a - PI / 2,
                  0.647,
                  0.86
                )
              }
          if (level === 3)
            for (let j = 0; j < 5; j++) {
              const a = (j * tau) / 5
              put('rockCairn', x + r * 0.86 * cos(a), z + r * 0.86 * sin(a), a, 0.763)
            }
          break
        }
      }
    }
  }
}
