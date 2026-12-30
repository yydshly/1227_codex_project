import { BufferGeometry, Float32BufferAttribute, Int8BufferAttribute, Color } from 'three'
import { mix, clamp } from '../core/math'
export type V = [number, number, number]
export type Dye = string | Color
export type Patch = (row: number, angle: number) => [Dye, number] | undefined
const lerpPoint = (a: V, b: V, f: number): V => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]
export const tone = (c: Dye, n: number) => new Color(c).multiplyScalar(n)
export const blend = (a: Dye, b: Dye, n: number) => new Color(a).lerp(new Color(b), n)
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: V): V => {
  const s = 1 / (Math.hypot(...a) || 1)
  return [a[0] * s, a[1] * s, a[2] * s]
}
const ref = new Color()
// Local coordinates: +Z nose, +Y up. Rig stores the hinge type and its pivot.
export class Shape {
  constructor(readonly compact = false) {}
  pos: number[] = []
  col: number[] = []
  norm: number[] = []
  joint: number[] = []
  bone = 0
  pin: V = [0, 0, 0]
  rig(bone = 0, pin: V = [0, 0, 0]) {
    this.bone = bone
    this.pin = pin
  }
  face(a: V, b: V, c: V, dye: Dye, shade = 1) {
    const n = unit(cross(sub(b, a), sub(c, a)))
    this.pos.push(...a, ...b, ...c)
    ref.set(dye)
    for (let i = 0; i < 3; i++) {
      this.col.push(ref.r * shade, ref.g * shade, ref.b * shade)
      this.norm.push(...n)
      this.joint.push(this.bone, ...this.pin)
    }
  }
  quad(a: V, b: V, c: V, d: V, dye: Dye, shade = 1) {
    this.face(a, b, d, dye, shade)
    this.face(d, b, c, dye, shade * 0.982)
  }
  // Replace a single quad with a colored inset. This keeps coat patterns
  // flush with the hide and avoids depth flicker or separate decal meshes.
  private spot(q: V[], base: Dye, ink: Dye, scale: number, seed: number) {
    const sample = (x: number, y: number): V =>
      lerpPoint(lerpPoint(q[0], q[1], x), lerpPoint(q[3], q[2], x), y)
    const f = 0.495 * scale
    const v = Array.from({ length: 8 }, (_, i) => {
      const a = ((i - 3) * Math.PI) / 4,
        r = f * (i % 2 === 0 ? 1.145 : 1) * (0.937 + Math.sin(i * 2.37 + seed) * 0.063)
      return sample(0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a))
    })
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4,
        from = v[2 * i],
        mid = v[2 * i + 1],
        to = v[2 * next]
      this.face(q[i], q[next], mid, base)
      this.face(q[i], mid, from, base)
      this.face(q[next], to, mid, base)
    }
    for (let i = 1; i < 7; i++) this.face(v[0], v[i], v[i + 1], ink)
  }
  rings(
    rings: V[][],
    dye: Dye | ((ring: number, col: number) => Dye),
    cap = true,
    soft = 0,
    patches?: Patch
  ) {
    const n = rings[0].length
    // Keep a fraction of the geometric normal so individual facets catch light.
    // Seam vertices share tangents without averaging across a joint, stripe or cap.
    const normals =
      soft && !this.compact
        ? rings.map((r, j) =>
            r.map((_v, i) =>
              unit(
                cross(
                  sub(r[(i + 1) % n], r[(i + n - 1) % n]),
                  sub(rings[Math.min(rings.length - 1, j + 1)][i], rings[Math.max(0, j - 1)][i])
                )
              )
            )
          )
        : null
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < n; i++) {
        const a = rings[j - 1],
          b = rings[j],
          k = (i + 1) % n
        const d = typeof dye === 'function' ? dye(j - 1, i) : dye
        const mark = patches?.(j - 1, ((i + 0.5) * 2 * Math.PI) / n)
        if (mark && !this.compact) {
          this.spot([a[i], a[k], b[k], b[i]], d, mark[0], mark[1], 17 * j + 5 * i)
          continue
        }
        this.quad(a[i], a[k], b[k], b[i], d, 1 - 0.048 * ((i * 5 + j * 13) % 3))
        if (normals) {
          const from = normals[j - 1],
            to = normals[j]
          const patch = [from[i], from[k], to[i], to[i], from[k], to[k]]
          let index = this.norm.length - 18
          for (const target of patch) {
            for (let axis = 0; axis < 3; axis++, index++)
              this.norm[index] = mix(this.norm[index], target[axis], soft)
          }
        }
      }
    if (cap)
      for (let i = 1; i < n - 1; i++) {
        const a = rings[0],
          b = rings[rings.length - 1]
        this.face(a[0], a[i + 1], a[i], typeof dye === 'function' ? dye(0, i) : dye)
        this.face(b[0], b[i], b[i + 1], typeof dye === 'function' ? dye(rings.length - 2, i) : dye)
      }
  }
  // Tapered cross-sections (z, centre y, half width, half height, centre x).
  body(
    sections: [number, number, number, number, number?][],
    dye: Dye | ((j: number, i: number) => Dye),
    n = 8
  ) {
    if (this.compact) {
      const before = n
      n = Math.min(5, n)
      const shade = dye
      if (typeof shade === 'function') dye = (j, i) => shade(j, Math.floor(((i + 0.5) * before) / n))
    }
    this.rings(
      sections.map(([z, y, w, h, x = 0]) =>
        Array.from({ length: n }, (_, i) => {
          const a = ((i + 0.5) * 2 * Math.PI) / n
          return [x + w * Math.cos(a), y + h * Math.sin(a), z] as V
        })
      ),
      dye
    )
  }
  orb(c: V, r: V, dye: Dye, n = 7, steps = 4, tilt = 0) {
    if (this.compact) {
      if (Math.max(...r) < 0.087) return
      n = Math.min(5, n)
      steps = Math.min(3, steps)
    }
    const co = Math.cos(tilt),
      si = Math.sin(tilt)
    const rings: V[][] = []
    for (let j = 0; j < steps; j++) {
      const a = Math.PI * ((j + 0.19) / (steps - 0.62) - 0.5)
      const ring: V[] = []
      for (let i = 0; i < n; i++) {
        const b = ((i + 0.5) * Math.PI * 2) / n
        const x = r[0] * Math.cos(a) * Math.cos(b),
          y = r[1] * Math.cos(a) * Math.sin(b),
          z = r[2] * Math.sin(a)
        ring.push([c[0] + x, c[1] + y * co + z * si, c[2] + z * co - y * si])
      }
      rings.push(ring)
    }
    this.rings(rings, dye)
  }
  rod(a: V, b: V, ra: number, rb: number, dye: Dye, n = 6, flat = 1) {
    if (this.compact) {
      if (Math.max(ra, rb) < 0.037) return
      n = Math.max(3, Math.min(ra > 0.23 ? 5 : 3, n))
    }
    const v = unit(sub(b, a)),
      u = unit(cross(v, Math.abs(v[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1])),
      w = cross(v, u)
    const ring = (p: V, r: number) =>
      Array.from({ length: n }, (_, i) => {
        const t = ((i + 0.5) * Math.PI * 2) / n,
          f = r * Math.cos(t),
          g = r * flat * Math.sin(t)
        return [p[0] + u[0] * f + w[0] * g, p[1] + u[1] * f + w[1] * g, p[2] + u[2] * f + w[2] * g] as V
      })
    this.rings([ring(a, ra), ring(b, rb)], dye)
  }
  chain(points: [...V, number][], dye: Dye, n = 6) {
    for (let i = 1; i < points.length; i++) {
      const [x, y, z, r] = points[i - 1],
        [u, v, w, s] = points[i]
      this.rod([x, y, z], [u, v, w], r, s, dye, n)
    }
  }
  leaf(a: V, b: V, w: number, c: Dye) {
    const o = unit([b[2] - a[2], 0, a[0] - b[0]])
    const m: V = [mix(a[0], b[0], 0.42), mix(a[1], b[1], 0.6), mix(a[2], b[2], 0.42)]
    this.face(a, [m[0] + o[0] * w, m[1], m[2] + o[2] * w], b, c)
    this.face(a, b, [m[0] - o[0] * w, m[1], m[2] - o[2] * w], c, 0.86)
  }
  private expressions?: [number, number, 'eye' | 'ear' | 'jaw', number][]
  // Store only the affected ranges while sculpting. At upload, two signed
  // bytes per vertex describe blink distance and ear (+) or jaw (-) weight.
  feature(start: number, kind: 'eye' | 'ear' | 'jaw', base: number) {
    if (start === this.pos.length) return
    this.expressions ??= []
    this.expressions.push([start, this.pos.length, kind, base])
  }
  geo(rig = true) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.norm, 3))
    if (rig) {
      g.setAttribute('joint', new Float32BufferAttribute(this.joint, 4))
      const weights = new Int8Array((this.pos.length / 3) * 2)
      for (const [start, end, kind, base] of this.expressions ?? []) {
        for (let i = start; i < end; i += 3) {
          const offset = (i / 3) * 2
          if (kind === 'eye') weights[offset] = Math.round(127 * clamp((this.pos[i + 1] - base) * 8, -1, 1))
          else {
            const ear = kind === 'ear'
            const weight = clamp((this.pos[i + (ear ? 1 : 2)] - base) * (ear ? 4.7 : 4.166), 0, 1)
            weights[offset + 1] = Math.round(weight * (ear ? 127 : -127))
          }
        }
      }
      g.setAttribute('feature', new Int8BufferAttribute(weights, 2, true))
    }
    g.computeBoundingSphere()
    return g
  }
}
