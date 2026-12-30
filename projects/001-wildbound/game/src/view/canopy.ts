import { Shape, blend, tone, type V } from './shape'
import { random } from '../core/math'
import type { World } from '../data/types'

type Rng = () => number
const bark = '#472436'
const heart = '#6d3a2e'

// Each spreading crown has a ragged lip and a dark underside. Openings
// between neighbouring umbels let the sunset show through the branches.
function parasol(b: Shape, x: number, y: number, z: number, r: number, rng: Rng) {
  const n = b.compact ? 5 : 13
  const offset = 6.28 * rng(),
    tint = 0.67 + 0.53 * rng(),
    lean = 0.06 * (rng() - 0.5)
  const perimeter = Array.from({ length: n }, (_v, i) => {
    const a = offset + (6.28318 * i) / n
    const l = r * (0.77 + 0.42 * rng())
    return {
      u: Math.cos(a) * l,
      v: -Math.sin(a) * l * 0.79,
      raise: r * (rng() - 0.5) * 0.078,
      lum: 0.85 + 0.33 * rng(),
    }
  })
  const section = (h: number, f: number): V[] =>
    perimeter.map(({ u, v, raise }) => [x + u * f, y + (h * r + raise + (u + v) * lean), z + v * f])
  const rings = b.compact
    ? [section(-0.1, 0.38), section(0.024, 1), section(0.25, 0.41)]
    : [
        section(-0.158, 0.36),
        section(-0.023, 1),
        section(0.085, 0.84),
        section(0.22, 0.55),
        section(0.31, 0.17),
      ]
  const col = b.compact ? ['#432629', '#cc8c23'] : ['#35202a', '#7f4b1d', '#bd8220', '#ffce43']
  b.rings(rings, (j, i) => tone(col[j], perimeter[i].lum * tint), true, 0.38)
  if (b.compact) return
  for (let i = 0; i < n; i++) {
    const { u, v, raise, lum } = perimeter[i]
    // Scatter branching leafy tips around the crown outline.
    for (let k = 0; k < 3; k++) {
      const f = 0.82 + 0.24 * rng()
      const px = x + u * f + 0.19 * v * (rng() - 0.5),
        pz = z + v * f + 0.18 * u * (rng() - 0.5)
      const py = y + raise + (u + v) * lean + r * ((1 - f) * 0.36 + 0.13 * rng() - 0.012)
      const a = r * (0.065 + 0.095 * rng())
      const col = tone(k === 0 ? '#7b4825' : k === 1 ? '#ffb62c' : '#d49425', lum * tint)
      const left: V = [px - a, py, pz],
        right: V = [px + a, py + 0.06, pz - a],
        ridge: V = [px, py + r * 0.082, pz + a * 0.3]
      b.face(left, ridge, right, col)
      b.face(left, [px, py - 0.08, pz + a], ridge, tone(col, 0.78))
      if (k === 0) b.face(left, right, [px + 0.13, py - 0.17, pz + a], tone(col, 0.45))
    }
  }
}

export function umbrella(seed: number, compact: boolean) {
  const b = new Shape(compact),
    rng = random(seed)
  const angle = rng() * 2.3
  const lean = (rng() - 0.5) * 1.56
  const h = 3.15 + rng() * 0.99
  const width = seed % 3 === 0 ? 1.18 : seed % 3 === 1 ? 0.94 : 1.06
  const trunk: V = [lean * 0.65, h * 0.54, 0]
  b.chain(
    [
      [0, -0.47, 0.02, 0.34],
      [0.09, 0.64, 0.03, 0.26],
      [lean * 0.4, h * 0.37, -0.09, 0.214],
      [...trunk, 0.17],
      [lean, h * 0.88, 0.07, 0.071],
    ],
    bark,
    7
  )
  if (!compact)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.39
      b.rod([0, 0.58, 0], [Math.sin(a) * 0.84, -0.17, Math.cos(a) * 0.84], 0.146, 0.046, heart, 5)
    }
  const count = compact ? 4 : 6
  for (let i = 0; i < count; i++) {
    const a = angle + i * 2.397
    const ray = width * (1.82 + 0.87 * rng())
    const dx = Math.sin(a) * ray,
      dz = Math.cos(a) * ray
    const cy = h - 0.365 + rng() * 0.42
    const elbow: V = [trunk[0] + 0.53 * dx, cy - 0.54, 0.52 * dz]
    const x = lean + dx,
      z = dz
    b.chain(
      [
        [...trunk, 0.126],
        [...elbow, 0.086],
        [x, cy - 0.09, z, 0.032],
      ],
      heart,
      5
    )
    if (!compact) {
      b.chain(
        [
          [...elbow, 0.068],
          [x * 0.92 + 0.32 * dz, cy - 0.34, z * 0.79 - 0.31 * dx, 0.048],
          [x * 0.84 + 0.46 * dz, cy, z * 0.79 - 0.53 * dx, 0.015],
        ],
        bark,
        4
      )
      b.rod(
        [elbow[0] * 0.59 + x * 0.41, cy - 0.35, elbow[2] * 0.59 + z * 0.41],
        [x + 0.36 * dx, cy + 0.04, z - 0.19 * dx],
        0.05,
        0.021,
        bark,
        4
      )
    }
    parasol(b, x, cy, z, width * (1.38 + 0.6 * rng()), random(seed * 137 + i * 17))
  }
  parasol(b, lean, h + 0.34, 0.07, width * 2.09, random(seed * 57))
  return b
}

// Layered branches carry a lip of snow around each dark needle tier.
export function spruce(seed: number, compact: boolean) {
  const b = new Shape(compact),
    rng = random(seed + 303)
  const radius = 0.97 + rng() * 0.72,
    height = 4.54 + rng() * 2.1
  b.rod([0, -0.59, 0], [0, height - 0.5, 0], 0.22, 0.053, '#493a49')
  const rows = compact ? 4 : 6
  for (let i = 0; i < rows; i++) {
    const v = i / rows,
      y = 0.5 + v * (height - 0.72)
    const r = radius * (1.05 - v * 0.89)
    const n = compact ? 8 : 16
    const points = Array.from({ length: n }, (_v, j) => {
      const a = (j * 6.28318) / n + 2.39 * i
      const l = (j % 2 === 0 ? 1.03 : 0.66) * r * (0.85 + rng() * 0.25)
      return { x: l * Math.cos(a), z: -l * Math.sin(a), bough: (j % 2 === 0 ? -0.13 : 0.08) + rng() * 0.12 }
    })
    const ring = (h: number, f: number): V[] =>
      points.map(({ x, z, bough }) => [x * f, y + h + bough * f, z * f])
    const ice = tone('#d8eeff', 0.77 + 0.071 * i)
    const pine = tone('#164065', 0.62 + rng() * 0.75)
    const top = i === rows - 1 ? height - y : (height / rows) * 1.7
    b.rings([ring(0, 1), ring(0.19, 0.91), ring(top, 0.028)], (k) => (k ? ice : pine))
    if (compact) continue
    for (let j = 0; j < n; j += 2) {
      const { x, z, bough } = points[j]
      const start: V = [0.19 * x, y + 0.62, 0.19 * z]
      const end: V = [x * 1.14, y + bough - 0.063, z * 1.14]
      const l: V = [x * 0.65 + z * 0.21, y + bough + 0.12, z * 0.65 - x * 0.21]
      const u: V = [x * 0.65 - z * 0.22, y + bough + 0.15, z * 0.65 + x * 0.22]
      b.face(start, l, end, ice)
      b.face(start, end, u, ice)
      b.face(l, [end[0], end[1] - 0.18, end[2]], u, pine)
      b.face(u, end, [end[0] + 0.23 * z, end[1] - 0.14, end[2] - 0.23 * x], pine)
    }
  }
  return b
}

function frond(
  b: Shape,
  origin: V,
  angle: number,
  span: number,
  lift: number,
  droop: number,
  width: number,
  color: string,
  rng: Rng
) {
  const x = Math.sin(angle),
    z = Math.cos(angle)
  const point = (f: number, w: number, dy: number): V => [
    origin[0] + x * f * span + z * w,
    origin[1] + f * lift + Math.sin(f * Math.PI) * droop + dy,
    origin[2] + z * f * span - x * w,
  ]
  const n = b.compact ? 3 : 6
  for (let j = 0; j < n; j++) {
    const a = j / n,
      c = (j + 1) / n
    const p = point(a, 0, 0),
      q = point(c, 0, 0)
    const qa = width * Math.sin((a + 0.052) * Math.PI),
      qc = width * Math.sin((c + 0.02) * Math.PI)
    const luma = 0.52 + 0.51 * Math.sin((a + 0.13) * Math.PI) + 0.19 * rng()
    for (const k of [-1, 1]) {
      const scale = k === -1 ? luma : luma * 0.69
      const col = tone(color, scale)
      const t = point(a, k * qa, -0.32 * qa),
        u = point(c, k * qc, -0.27 * qc)
      if (k < 0) b.quad(p, t, u, q, col)
      else b.quad(p, q, u, t, col)
      if (!b.compact && j > 0) {
        const f = (a + c) * 0.5
        const v = width * Math.sin(f * Math.PI)
        const tip = point(c + 0.06, k * v * (1.35 + 0.42 * rng()), -0.75 * v)
        b.face(point(a, k * 0.65 * qa, -0.16 * qa), tip, point(f, k * 0.8 * v, -0.23 * v), tone(col, 1.19))
      }
    }
  }
}

export function cycad(seed: number, compact: boolean) {
  const b = new Shape(compact),
    rng = random(seed + 811)
  const h = 3.34 + rng() * 2.84,
    bend = (rng() - 0.5) * 1.38
  b.chain(
    [
      [0, -0.75, 0, 0.51],
      [0.13, h * 0.32, 0, 0.391],
      [bend, h * 0.84, 0.06, 0.32],
      [bend, h, 0.08, 0.37],
    ],
    heart,
    7
  )
  if (!compact)
    for (let i = 0; i < 13; i++) {
      const t = i / 13,
        x = t < 0.32 ? t * 0.4 : 0.13 + (bend - 0.13) * Math.min(1, (t - 0.32) / 0.52)
      b.rod([x, h * t + 0.12, 0], [x, h * t + 0.28, 0], 0.37, 0.45, tone('#966442', 0.69 + 0.34 * rng()), 7)
    }
  for (let i = 0; i < (compact ? 8 : 14); i++) {
    const a = i * 2.397
    const lower = i % 3 === 0
    frond(
      b,
      [bend, h, 0.08],
      a,
      1.72 + 1.76 * rng(),
      (lower ? -1.42 : 0.24) + rng() * 0.86,
      0.73 + rng() * 0.69,
      0.32 + rng() * 0.24,
      lower ? '#208454' : i % 2 ? '#5aaf48' : '#92be38',
      rng
    )
  }
  return b
}

export function border(w: World, seed: number) {
  const rng = random(seed),
    b = new Shape()
  if (w.id === 'ancient') {
    for (let i = 0; i < 7; i++)
      frond(
        b,
        [0, 0, 0],
        i * 2.39,
        0.52 + rng() * 0.8,
        0.27 + 0.73 * rng(),
        0.41,
        0.16,
        i % 2 ? '#79af2c' : '#42a442',
        rng
      )
  } else {
    const base = w.id === 'savanna' ? '#54432a' : w.palette.plant
    const top = w.id === 'savanna' ? '#e2b047' : w.id === 'tundra' ? '#e7f6ff' : '#53f4c1'
    for (let i = 0; i < 11; i++) {
      const angle = i * 2.39,
        x = Math.sin(angle),
        z = Math.cos(angle)
      const h = 0.15 + 0.55 * rng()
      const shade = blend(base, top, 0.82 * rng())
      const u = 0.04 + rng() * 0.066
      b.leaf([x * 0.09, 0, z * 0.09], [x * 0.66, h, z * 0.66], u, shade)
      if (i % 3 === 0)
        b.leaf([x * 0.19, 0.11, z * 0.19], [x * 0.73, h * 0.82, z * 0.56], u * 0.73, tone(shade, 0.74))
    }
  }
  return b
}

export function blossom(w: World, n: number) {
  const b = new Shape(),
    rng = random(n * 921 + 74)
  const warm = w.id === 'savanna'
  const stalk = warm ? '#975b26' : '#2b7742'
  const hue = warm
    ? n
      ? '#ffeb79'
      : '#ff8763'
    : w.id === 'ocean'
      ? '#ffa6cb'
      : w.id === 'tundra'
        ? '#fea388'
        : n
          ? '#f593ff'
          : '#ff6a27'
  for (let i = 0; i < 4; i++) {
    const angle = i * 2.39
    const h = 0.28 + rng() * 0.51
    const x = Math.sin(angle) * 0.44,
      z = Math.cos(angle) * 0.44
    b.quad(
      [x - 0.018, 0, z],
      [x + 0.018, 0, z],
      [x * 1.33 + 0.015, h, z * 1.33],
      [x * 1.33 - 0.015, h, z * 1.33],
      stalk
    )
    b.leaf([x * 1.08, h * 0.26, z * 1.08], [x * 1.61, h * 0.57, z * 1.52], 0.06, tone(stalk, 1.22))
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25664
      const cx = x * 1.33,
        cz = z * 1.33,
        rad = 0.089 + 0.04 * rng()
      b.face(
        [cx, h, cz],
        [cx + rad * Math.sin(a), h + 0.063, cz + rad * Math.cos(a)],
        [cx + rad * Math.sin(a + 1.03), h + 0.041, cz + rad * Math.cos(a + 1.03)],
        tone(hue, 1.22 + rng())
      )
    }
  }
  return b
}

// Small autumn groves break up the valley floor at a scale visible to cranes.
export function grove() {
  const b = new Shape(true),
    rng = random(628)
  const autumn = ['#678980', '#d7804e', '#f5a533', '#ec7142', '#8a7d66', '#eba435', '#948358']
  for (let i = 0; i < 7; i++) {
    const x = Math.sin(i * 2.4) * i * 0.39,
      z = Math.cos(i * 2.4) * i * 0.39
    const h = 0.91 + rng() * 0.97,
      r = 0.31 + 0.27 * rng()
    const crown = (y: number, k: number) =>
      Array.from({ length: 4 }, (_, j): V => [
        x + Math.cos(j * 1.571) * r * k,
        h * y,
        z - Math.sin(j * 1.571) * r * k,
      ])
    b.rings(
      [crown(-0.31, 0.84), crown(0.28, 1), crown(1, 0.013)],
      (j) => tone(autumn[i], j ? 1.4 : 0.91),
      false
    )
    if (i % 2 === 0) b.rings([crown(0.53, 0.85), crown(1.24, 0.014)], tone(autumn[i], 1.2), false)
  }
  return b
}

export function forage(w: World) {
  const b = new Shape(),
    rng = random(7462),
    snow = w.id === 'tundra'
  for (let i = 0; i < 10; i++) {
    const a = i * 2.399
    const d = 0.33 + rng() * 0.42,
      h = 0.24 + rng() * 0.53,
      x = Math.sin(a),
      z = Math.cos(a)
    const color = blend(snow ? '#673e3b' : '#276321', snow ? '#9e6a5a' : '#beda29', rng())
    const p: V = [x * 0.084, -0.085, z * 0.084]
    const q: V = [x * d, h * 0.83, z * d]
    const r: V = [x * d * 0.42, h * 0.74, z * d * 0.42]
    const l: V = [x * d * 0.48 - 0.12 * z, h * 0.66, z * d * 0.48 + 0.12 * x],
      u: V = [x * d * 0.48 + 0.12 * z, h * 0.66, z * d * 0.48 - 0.12 * x]
    b.face(p, r, l, color)
    b.face(p, u, r, color)
    b.face(l, r, q, tone(color, 1.75))
    b.face(r, u, q, tone(color, 1.36))
    if (i % 3 === 0) {
      b.rod(r, [r[0], h + 0.095, r[2]], 0.011, 0.016, color, 3)
      b.orb([r[0], h + 0.1, r[2]], [0.085, 0.096, 0.085], snow ? '#ff493e' : '#ffbf26', 5, 3)
    }
  }
  return b
}
