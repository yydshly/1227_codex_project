import { Shape, tone, blend, type V, type Dye, type Patch } from './shape'

export const flank = '#301f29',
  horn = '#f6d49c',
  bone = '#ffedce'
export const tau = Math.PI * 2
export type Section = [number, number, number, number, number?]
export type Pigment = Dye | ((row: number, angle: number, i: number) => Dye)

// Curved, unbroken outlines. The second coordinate is depth on upright sections,
// or altitude on horizontal sections. The last optional coordinate offsets the spine.
export function loft(
  b: Shape,
  profile: Section[],
  pigment: Pigment,
  count = 10,
  vertical = false,
  softness = 0.61,
  patches?: Patch
) {
  const n = b.compact ? Math.min(count, 5) : count
  const bands = profile.map(([u, v, w, h, x = 0]) =>
    Array.from({ length: n }, (_, i): V => {
      const angle = (i * tau) / n
      const a = x + w * Math.cos(angle)
      return vertical ? [a, u, v - h * Math.sin(angle)] : [a, v + h * Math.sin(angle), u]
    })
  )
  b.rings(
    bands,
    typeof pigment === 'function' ? (row, i) => pigment(row, ((i + 0.5) * tau) / n, i) : pigment,
    true,
    softness,
    patches
  )
}

type Path = [number, number, number, number][]
const norm = (x: V): V => {
  const s = Math.hypot(...x) || 1
  return [x[0] / s, x[1] / s, x[2] / s]
}
const perp = (x: V, y: V): V =>
  norm([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]])

// Parallel-transport frames prevent pinching as a horn or trunk curves.
export function sweep(b: Shape, line: Path, color: Dye | Dye[], sides = 6, flatten = 1) {
  const n = b.compact ? 3 : sides
  const points = line.map(([x, y, z]): V => [x, y, z])
  let ref: V = [0, 0, 1]
  const rings = line.map(([x, y, z, r], i) => {
    const a = points[Math.max(i - 1, 0)],
      d = points[Math.min(i + 1, points.length - 1)]
    const zhat = norm([d[0] - a[0], d[1] - a[1], d[2] - a[2]])
    if (i === 0 && Math.abs(zhat[2]) > 0.87) ref = [0, 1, 0]
    const u = perp(ref, zhat)
    const v = (ref = perp(zhat, u))
    return Array.from({ length: n }, (_, k): V => {
      const c = Math.cos((k * tau) / n) * r,
        s = Math.sin((k * tau) / n) * r * flatten
      return [x + u[0] * c + v[0] * s, y + u[1] * c + v[1] * s, z + u[2] * c + v[2] * s]
    })
  })
  b.rings(rings, Array.isArray(color) ? (j) => color[Math.min(j, color.length - 1)] : color, true, 0.52)
}

// Folded tapered strokes with a raised central ridge and asymmetric edges.
export function tuft(b: Shape, a: V, tip: V, across: V, dye: Dye, lift: V = [0, 0.024, 0]) {
  const mid: V = [a[0] * 0.64 + tip[0] * 0.36, a[1] * 0.64 + tip[1] * 0.36, a[2] * 0.64 + tip[2] * 0.36]
  const l: V = [mid[0] - across[0], mid[1] - across[1], mid[2] - across[2]]
  const r: V = [mid[0] + across[0], mid[1] + across[1], mid[2] + across[2]]
  const m: V = [mid[0] + lift[0], mid[1] + lift[1], mid[2] + lift[2]]
  const n = perp([tip[0] - m[0], tip[1] - m[1], tip[2] - m[2]], across)
  const up = n[0] * lift[0] + n[1] * lift[1] + n[2] * lift[2] > 0
  const u = up ? r : l,
    v = up ? l : r
  b.face(a, m, u, dye)
  b.face(a, v, m, dye, 0.83)
  b.face(m, tip, u, dye, 1.14)
  b.face(m, v, tip, dye, 0.88)
}

export function iris(b: Shape, [x, y, z]: V, r = 0.044, outline: Dye = flank) {
  if (b.compact) return
  const k = Math.sign(x),
    eyeStart = b.pos.length
  b.orb([x, y, z], [r * 0.85, r * 1.04, r * 1.38], outline, 6, 3, 0.14)
  b.orb([x + k * r * 0.48, y, z + r * 0.05], [r * 0.57, r * 0.81, r * 0.85], '#190f19', 6, 3)
  b.orb([x + k * r * 0.82, y - 0.32 * r, z + 0.08 * r], [0.184 * r, 0.31 * r, 0.58 * r], '#c27837', 5, 3)
  b.orb([x + k * 0.98 * r, y + r * 0.26, z + r * 0.22], [r * 0.16, r * 0.212, r * 0.204], '#ffffda', 4, 2)
  b.feature(eyeStart, 'eye', y)
}

// Ear cup with a dark concha and a narrow lit rim visible from behind.
export function ear(b: Shape, base: V, tip: V, width: number, shade: Dye, liner: Dye) {
  const earStart = b.pos.length
  const [x, y, z] = base,
    [X, Y, Z] = tip
  const side = Math.sign(x),
    mid: V = [x * 0.47 + X * 0.53, y * 0.47 + Y * 0.53, z * 0.47 + Z * 0.53]
  const u = norm([(y - Y) * side, (X - x) * side, 0])
  const l: V = [mid[0] - u[0] * width, mid[1] - u[1] * width, mid[2] - 0.008]
  const h: V = [mid[0] + u[0] * width, mid[1] + u[1] * width, mid[2] + 0.012]
  const bottom: V = [mid[0], mid[1], mid[2] - 0.053]
  const inner: V = [mid[0], mid[1], mid[2] + 0.033]
  const edge = side < 0 ? [base, l, tip, h] : [base, h, tip, l]
  for (let i = 0; i < 4; i++) {
    const a = edge[i],
      d = edge[(i + 1) % 4]
    b.face(a, d, bottom, i === 2 ? tone(shade, 1.22) : shade)
    if (!b.compact) {
      b.face(a, inner, d, liner)
      b.rod(a, d, 0.013, 0.008, blend(shade, bone, 0.14), 3)
    }
  }
  b.feature(earStart, 'ear', base[1])
}
