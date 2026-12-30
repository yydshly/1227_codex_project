import * as T from 'three'
import { clamp, ease, mix } from '../core/math'
import { LIMIT, riverHalf, riverX } from './model'
import { sites } from './sites'
import { obstacles } from './sceneryObstacles'

export const mapSites = sites()
export const basins = mapSites.filter((s) => s.kind === 'pond' || s.kind === 'well')
const fords = mapSites.filter((s) => s.kind === 'ford')
const signs = mapSites.filter((s) => s.kind === 'rock' || s.kind === 'salt' || s.kind === 'den')
export const ramp = (x: number, from: number, to: number) => ease(clamp((x - from) / (to - from), 0, 1))
const { sin, cos, abs } = Math

// A network of worn animal paths. Width varies along each path. Use the same
// continuous field to thin the stems as to paint the exposed clay.
export function path(x: number, z: number) {
  const spine = x - 2.83 * sin((z - 25) * 0.107) - 1.42 * sin(z * 0.242)
  const east = z - 22 - 3.8 * sin(0.085 * x + 0.6) - 1.85 * cos(x * 0.17)
  const north = z + 38 + 2.73 * sin(0.122 * x - 0.2) + 1.75 * cos(x * 0.267)
  const west = x + 42 - 5.6 * sin(0.098 * z) - 1.2 * cos(z * 0.221)
  const ford = x - 66 + 6.43 * sin(0.055 * z) + 1.7 * cos(z * 0.158)
  const beach = (x - z + 22.3 + 1.9 * cos(z * 0.23)) * 0.705
  const d = Math.min(
    abs(spine),
    abs(east) * 1.3,
    abs(west) * 1.48,
    abs(north) * 1.34,
    abs(ford) * 1.46,
    abs(beach) + 0.26 * Math.max(0, abs(z - 16) - 7)
  )
  return ramp(d + 0.25 * sin(x * 1.7 + z * 1.27), 2.43 + 0.42 * sin(x * 0.26 + z * 0.28), 0.2)
}

// Uniform samples where animals can walk, progressively coarser beyond the
// playable border. One 16-bit mesh works on WebGL 1 without uint indices.
const step = 0.875,
  limit = 116
const outer = [103, 105, 108, 111, 114, 118, 124, 132, 149, 180]
const mid = limit + outer.length,
  columns = mid * 2 + 1
const coords = Array.from({ length: columns }, (_, i) => {
  const n = i - mid
  return abs(n) <= limit ? n * step : Math.sign(n) * outer[abs(n) - limit - 1]
})
function sample(n: number) {
  if (abs(n) <= limit * step) return mid + n / step
  let i = mid + limit
  while (i < columns - 2 && coords[i + 1] < abs(n)) i++
  const q = i + clamp((abs(n) - coords[i]) / (coords[i + 1] - coords[i]), 0, 1)
  return n < 0 ? columns - 1 - q : q
}

export class Field {
  readonly ground = new T.BufferGeometry()
  readonly water = [-1, ...basins.map((s) => s.id)].map((id) => ({ id, surface: new T.BufferGeometry() }))
  private y = new Float32Array(columns * columns)
  constructor() {
    const position = new Float32Array(columns * columns * 3)
    const cover = new Float32Array(columns * columns * 4)
    const mask = new Float32Array(columns * columns * 2)
    const indices: number[] = []
    const volume = this.water.map(() => [] as number[])
    const wet = new Uint8Array(columns * columns)
    for (let j = 0, i = 0; j < columns; j++) {
      const z = coords[j],
        rx = riverX(z),
        width = riverHalf(z)
      const shallow = fords.some((f) => abs(z - f.z) < 10)
        ? Math.max(...fords.map((f) => ramp(abs(z - f.z), 9.2, 5.1)))
        : 0
      for (let k = 0; k < columns; k++, i++) {
        const x = coords[k],
          edge = Math.max(abs(x), abs(z))
        const lane = path(x, z)
        const undulation =
          0.49 * sin(0.101 * x + 0.072 * z) +
          0.32 * cos(0.129 * z - 0.056 * x) +
          0.23 * sin(0.175 * x - 0.119 * z) +
          0.18 * cos(0.213 * x + 0.134 * z)
        const gravel = 0.039 * sin(1.64 * x + 0.62 * z) + 0.047 * cos(0.47 * x - 0.94 * z)
        const hills = ramp(edge, 29, 95) * (0.69 + 0.76 * cos(0.081 * x - 0.11 * z) + 0.47 * sin(0.082 * z))
        let y = Math.max(0.42, 1.44 + undulation + hills + gravel - 0.112 * lane)
        let salt = 0,
          stone = 0
        for (const site of signs) {
          const u = x - site.x,
            v = z - site.z
          if (abs(u) > 14 || abs(v) > 14) continue
          const f = Math.sqrt(u * u + v * v) / site.r
          if (site.kind === 'rock') {
            stone = ramp(f, 1.51, 0.89)
            y += 2.78 * ramp(f, 2.04, 0.38) + 0.12 * stone
          } else if (site.kind === 'salt') {
            salt = ramp(f + gravel * 2, 1.26, 0.73)
            y = mix(y, 0.52 + 0.29 * gravel, ramp(f, 2.25, 0.63))
          } else {
            const den = ramp(f, 1.47, 0.67)
            stone = -den
            y = mix(y, 1.63 + 0.23 * gravel, den)
          }
        }
        let bank = abs(x - rx) - width
        let lakeRadius = 0
        let opacity = 1 - 0.77 * shallow
        let body = 0
        for (let b = 0; b < basins.length; b++) {
          const site = basins[b],
            u = x - site.x,
            v = z - site.z
          if (abs(u) > 21 || abs(v) > 21) continue
          const shore = site.r * (site.kind === 'well' ? 0.63 : 0.8)
          const d =
            Math.sqrt(u * u + v * v) -
            shore +
            0.42 * sin(0.71 * u + 0.38 * v) +
            0.38 * sin(0.19 * u - 0.82 * v)
          if (d < bank) {
            body = b + 1
            bank = d
            opacity = 1
            lakeRadius = site.kind === 'pond' ? shore : 0
          }
        }
        const margin = ramp(bank, 6.2, 0)
        // Let the whole lakebed descend, even in a large basin. A flat
        // bottom would leave a wide sheet of water until the very last sip.
        const depth = lakeRadius
          ? 0.66 * (1 - clamp(1 + bank / lakeRadius, 0, 1) ** 2)
          : 0.659 * ramp(bank, 0, -3.93)
        y = mix(y, 0.038 * Math.max(0, bank) + 0.45 * gravel - opacity * depth, margin)
        if (bank < 2.3) wet[i] = body + 1
        // An uneven belt of red stone and trees marks the edge. Distant
        // escarpments leave room above them for the sky's tabletop ranges.
        const rim = ramp(edge, LIMIT - 1.5, LIMIT + 11)
        const ridge = 2.05 + 2.02 * sin(0.088 * x + 0.181 * z) + 1.8 * sin(0.193 * x - 0.096 * z)
        y += rim * (1 - margin) * (1.15 + Math.max(0, ridge) + 0.71 * sin(1.62 * x + z))
        this.y[i] = position[3 * i + 1] = y
        position[3 * i] = x
        position[3 * i + 2] = z
        cover.set([lane, margin, salt, stone], i * 4)
        mask.set([1, rim], 2 * i)
        if (!j || !k) continue
        const a = i - columns - 1,
          b = i - columns,
          c = i - 1
        indices.push(a, c, b, c, i, b)
        const id = wet[i] || wet[a] || wet[c] || wet[b]
        if (id) volume[id - 1].push(a, c, b, c, i, b)
      }
    }
    // Soft contact shade remains even outside the moving shadow map.
    for (const o of obstacles) {
      const reach = o.r * 1.65 + 0.68
      const low = Math.floor(sample(o.z - reach)),
        high = Math.ceil(sample(o.z + reach))
      const left = Math.floor(sample(o.x - reach)),
        right = Math.ceil(sample(o.x + reach))
      for (let j = low; j <= high; j++)
        for (let k = left; k <= right; k++) {
          const d = Math.hypot(coords[k] - o.x, coords[j] - o.z)
          mask[2 * (j * columns + k)] *= 0.51 + 0.49 * ramp(d, o.r * 0.42, reach)
        }
    }
    this.ground.setAttribute('position', new T.BufferAttribute(position, 3))
    this.ground.setAttribute('cover', new T.BufferAttribute(cover, 4))
    this.ground.setAttribute('mask', new T.BufferAttribute(mask, 2))
    this.ground.setIndex(indices)
    this.ground.computeVertexNormals()
    this.ground.computeBoundingSphere()
    // Copy the small wet subsets to give each pool its own tight culling
    // bounds. The distance to the bed then interpolates exactly at a shore.
    for (let k = 0; k < volume.length; k++) {
      const data = new Float32Array(volume[k].length * 3)
      for (let i = 0; i < volume[k].length; i++) {
        const j = 3 * volume[k][i]
        data[3 * i] = position[j]
        data[3 * i + 1] = position[j + 1]
        data[3 * i + 2] = position[j + 2]
      }
      const geo = this.water[k].surface
      geo.setAttribute('position', new T.BufferAttribute(data, 3))
      geo.computeBoundingSphere()
      geo.boundingSphere!.radius += 1
    }
  }
  // Same diagonal as the render mesh; hooves, reeds and drinking mouths
  // should never float at a concave shore or on a sloped rocky ledge.
  height(x: number, z: number) {
    const u = sample(x),
      v = sample(z)
    const i = Math.min(columns - 2, Math.floor(u)),
      j = Math.min(columns - 2, Math.floor(v))
    const a = j * columns + i,
      b = a + 1,
      c = a + columns,
      d = c + 1
    const dx = u - i,
      dz = v - j,
      y = this.y
    return dx + dz <= 1
      ? y[a] + dx * (y[b] - y[a]) + dz * (y[c] - y[a])
      : y[d] + (1 - dx) * (y[c] - y[d]) + (1 - dz) * (y[b] - y[d])
  }
}
