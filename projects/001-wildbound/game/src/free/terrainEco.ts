import { DataTexture, LinearFilter } from 'three'
import { clamp } from '../core/math'
import type { Savanna } from './model'
import { mapSites, ramp } from './terrainField'

// Four bytes per square metre, shared by ground, foliage and grass.
// R = available moisture, G = disturbance, B = ash, A = cleared grass.
// The fixed layers are built once. Walking into a new valley never allocates
// a new patch, and a long-running fire cannot accumulate decal geometry.
const extent = 100
const side = 2 * extent + 1
const count = side * side
const meadows = mapSites.filter((site) => site.kind === 'grass')
const groves = mapSites.filter((site) => site.kind === 'grove')
const ponds = mapSites.filter((site) => site.kind === 'pond')
const pixel = (x: number, z: number) => (Math.round(z) + extent) * side + Math.round(x) + extent

export const ecologyShader = `
  uniform sampler2D ecology;
  vec4 valley(vec2 at){
    return texture2D(ecology,at/${side}.+.5);
  }`

class Layout {
  readonly near = new Uint8Array(count)
  readonly far = new Uint8Array(count)
  readonly blend = new Uint8Array(count)
  readonly pasture = new Uint8Array(count)
  readonly margin = new Uint8Array(count)
  readonly grove = new Uint8Array(count)
  readonly edge = new Uint8Array(count)
  constructor() {
    for (let z = -extent, i = 0; z <= extent; z++)
      for (let x = -extent; x <= extent; x++, i++) {
        let best = Infinity,
          other = Infinity
        for (const b of ponds) {
          const d = (b.x - x) ** 2 + (b.z - z) ** 2
          if (d < best) {
            other = best
            this.far[i] = this.near[i]
            best = d
            this.near[i] = b.id
          } else if (d < other) {
            other = d
            this.far[i] = b.id
          }
        }
        // Soften only the watershed divide. The body of each district
        // retains the exact climate of its nearest pond.
        this.blend[i] = Math.round(127 * ramp(Math.sqrt(other) - Math.sqrt(best), 10, 0))
        for (const b of meadows) {
          if (Math.abs(b.x - x) > b.r + 2 || Math.abs(b.z - z) > b.r + 2) continue
          const r = Math.hypot(x - b.x, z - b.z) / b.r
          if (r > 1.31) continue
          this.pasture[i] = b.id
          this.margin[i] = Math.round(255 * ramp(r, 1.28, 0.66))
        }
        for (const b of groves) {
          if (Math.abs(b.x - x) > b.r + 2 || Math.abs(b.z - z) > b.r + 2) continue
          const d = Math.hypot(x - b.x, z - b.z) - b.r
          if (d > 1.92) continue
          this.grove[i] = b.id
          const offset = 0.219 * Math.sin(x * 1.54 + z * 0.93) + 0.146 * Math.sin(z * 1.42)
          this.edge[i] = Math.round(255 * ramp(Math.abs(d + offset - 0.05), 1.84, 0.53))
        }
      }
  }
}

let layout: Layout | undefined

export class GroundLife {
  private readonly cells = (layout ??= new Layout())
  private readonly pixels = new Uint8Array(count * 4)
  readonly texture = new DataTexture(this.pixels, side, side)
  private readonly char = new Float32Array(count)
  private readonly moisture = new Float32Array(mapSites.length)
  private readonly pressure = new Float32Array(mapSites.length)
  private readonly burned = new Float32Array(mapSites.length)
  private readonly cropped = new Float32Array(mapSites.length)
  private readonly firebreak = new Uint8Array(mapSites.length)
  private world?: Savanna
  private last = -1
  private until = 0
  constructor() {
    this.texture.minFilter = this.texture.magFilter = LinearFilter
    this.moisture.fill(0.68)
  }
  // Fire moves continuously. Stamp its true path into a bounded grid so the
  // blackened strip remains behind the flame front instead of travelling with it.
  private record(s: Savanna, elapsed: number) {
    if (this.until > 0) {
      const age = elapsed * (s.weather === 'rain' ? 1.5 : 1)
      this.until = Math.max(0, this.until - age)
      if (!this.until) this.char.fill(0)
      else
        for (let i = 0; i < count; i++) if (this.char[i] > 0) this.char[i] = Math.max(0, this.char[i] - age)
    }
    for (const f of s.fires) {
      if (f.r < 0.11) continue
      const radius = f.r + 0.68
      const x0 = Math.max(-extent, Math.ceil(f.x - radius)),
        z0 = Math.max(-extent, Math.ceil(f.z - radius))
      const x1 = Math.min(extent, Math.floor(f.x + radius)),
        z1 = Math.min(extent, Math.floor(f.z + radius))
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const i = pixel(x, z)
          const grove = this.cells.grove[i]
          if (this.firebreak[grove]) {
            const b = mapSites[grove]
            if ((x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + 0.45) ** 2) continue
          }
          const mark = 45 * ramp((x - f.x) ** 2 + (z - f.z) ** 2, radius ** 2, (f.r * 0.66) ** 2)
          this.char[i] = Math.max(this.char[i], mark)
        }
      this.until = 45
    }
  }
  frame(s: Savanna) {
    const reset = this.world !== s || s.t < this.last
    let dirty = reset
    if (reset) {
      if (this.until > 0) this.char.fill(0)
      this.world = s
      this.until = 0
      this.moisture.fill(0.68)
      this.pressure.fill(0)
      this.burned.fill(0)
    }
    const dt = reset ? 0 : s.t - this.last
    // A large bite or a new firebreak should appear immediately. Growth
    // and weather advance slowly, so cap the texture refresh at 5 Hz.
    for (const b of groves) {
      const active = Number(!!s.eco?.refuge.includes(b.id))
      if (active !== this.firebreak[b.id]) {
        this.firebreak[b.id] = active
        dirty = true
      }
    }
    for (const b of meadows) {
      const crop = Math.round(255 * (1 - clamp(s.sites[b.id].stock / 100, 0, 1)))
      const delta = Math.abs(crop - this.cropped[b.id])
      if (delta && (reset || delta > 10 || dt >= 0.199)) {
        this.cropped[b.id] = crop
        dirty = true
      }
    }
    if (!dirty && dt < 0.199) return
    this.last = s.t
    const zones = s.eco?.basins
    if (zones)
      for (const b of zones) {
        const wet = Math.round(2.55 * b.wet) / 255
        const pressure = Math.round(2.55 * b.pressure) / 255
        const burn = clamp(b.burn / 45, 0, 1)
        if (
          Math.abs(this.moisture[b.pond] - wet) +
            Math.abs(this.pressure[b.pond] - pressure) +
            Math.abs(this.burned[b.pond] - burn) >
          0.001
        )
          dirty = true
        this.moisture[b.pond] = wet
        this.pressure[b.pond] = pressure
        this.burned[b.pond] = burn
      }
    if (!dirty && !this.until && !s.fires.length) return
    this.record(s, dt)
    const { near, far, blend, pasture, margin, grove, edge } = this.cells
    const data = this.pixels
    for (let i = 0, j = 0; i < count; i++, j += 4) {
      const a = near[i],
        b = far[i],
        weight = blend[i]
      const loss = (this.cropped[pasture[i]] * margin[i]) / 255
      data[j] = Math.round(this.moisture[a] * (255 - weight) + this.moisture[b] * weight)
      data[j + 1] = Math.round(this.pressure[a] * (255 - weight) + this.pressure[b] * weight)
      // The basin timer persists in a save. Scorched, depleted meadows
      // stay ash-grey on reload even when the transient flame trail is gone.
      data[j + 2] = Math.round(Math.max(this.char[i] * (255 / 45), this.burned[a] * loss))
      data[j + 3] = this.firebreak[grove[i]] ? edge[i] : Math.round(loss)
    }
    this.texture.needsUpdate = true
  }
  // Fetches are at one-metre intervals. GLSL does the same lookup with
  // linear filtering on the continuous land surface.
  get samples() {
    return this.pixels
  }
  moistureAt(id: number) {
    return this.moisture[id]
  }
}
export const sampleCell = (x: number, z: number) => pixel(x, z) * 4
