import { random } from '../core/math'
import { LIMIT, riverHalf, riverX } from './model'
import { sites } from './sites'

// The renderer and the simulation share the exact same trunks and boulders.
// Keep this file independent of THREE, so the map also works in a headless replay.
export type Obstacle = {
  x: number
  z: number
  r: number
  shape: 'tree' | 'rock'
  size: number
  variant: number
  angle: number
}

function layout() {
  const places = sites()
  const random01 = random(946828)
  const objects: Obstacle[] = []
  function place(shape: Obstacle['shape'], x: number, z: number, size: number, variant?: number) {
    const r = shape === 'tree' ? 0.32 * size : 1.17 * size
    if (Math.max(Math.abs(x), Math.abs(z)) > LIMIT - r - 1) return
    if (Math.abs(x - riverX(z)) < riverHalf(z) + r + 2) return
    if (objects.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (r + o.r + 1.2) ** 2)) return
    objects.push({
      x,
      z,
      r,
      shape,
      size,
      variant: variant ?? Math.floor(3 * random01()),
      angle: random01() * 6.283,
    })
  }
  // A framing acacia at the far edge of the first pasture. Leave the sight
  // line between the new herd, the drinking beach and the lookout unobstructed.
  place('tree', 6.45, 9.95, 1.93, 0)
  place('tree', -19.1, 6, 1.28)
  place('tree', -24.6, 2.4, 1.97)
  place('tree', 13.6, 22.6, 1.24)
  place('tree', -5.7, -13, 1.25)
  place('rock', -16.8, 15.39, 0.81)
  place('rock', 10.6, 8.2, 1.15)
  for (const site of places) {
    const grove = site.kind === 'grove'
    const den = site.kind === 'den'
    const rock = site.kind === 'rock'
    if (!grove && !den && !rock) continue
    const a = random01() * 6.283
    const count = grove ? 5 : den ? 2 : 4
    for (let j = 0; j < count; j++) {
      const angle = a + (den ? j * 2.32 : (j * 6.283) / count)
      const size = rock ? 1.1 + random01() * 1.7 : grove ? 1.3 + random01() * 0.85 : 1.83
      const d = rock ? site.r + size * 0.92 : site.r * (den ? 0.95 : j % 2 ? 0.7 : 0.97)
      place(rock ? 'rock' : 'tree', site.x + Math.cos(angle) * d, site.z + Math.sin(angle) * d, size)
    }
  }
  // Loose thickets with broad gaps between them, and clear approaches on
  // every side of small interactive sites.
  for (let i = 0; i < 114; i++) {
    const x0 = (random01() - 0.5) * LIMIT * 2,
      z0 = (random01() - 0.5) * LIMIT * 2
    const n = i % 4 === 0 ? 4 : 2
    for (let j = 0; j < n; j++) {
      const x = x0 + (random01() - 0.5) * 11,
        z = z0 + (random01() - 0.5) * 11
      if (x > -23 && x < 15 && z > -15 && z < 39) continue
      if (places.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 4.6) ** 2)) continue
      const woody = i % 5 < 3
      place(woody ? 'tree' : 'rock', x, z, woody ? 0.76 + 1.26 * random01() : 0.64 + 1.57 * random01())
    }
  }
  return objects
}
export const obstacles = layout()
