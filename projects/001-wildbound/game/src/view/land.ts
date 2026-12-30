import * as T from 'three'
import type { Run } from '../core/run'
import type { Member } from '../core/flock'
import type { Chase } from './chase'
import { random, clamp, ease } from '../core/math'
import { earthMaterial, earthPatch, surfacePoint, trail } from './earth'
import { setupFlora } from './flora'
import { Meadow } from './meadow'
import type { PoolSet } from './pool'
import { riverSheet } from './river'
import { paperTexture } from './brush'
import { Tracks } from './tracks'
import { rainStrength, stormStrength } from './climate'

const span = 32
interface Prop {
  name: string
  x: number
  y: number
  s: number
  size: number
  sy: number
  angle: number
  shadow: number
}
interface Chunk {
  mesh: T.Mesh
  blades?: ReturnType<Meadow['create']>
  props: Prop[]
}
export class Land {
  paper = paperTexture()
  private weather = new T.Vector4()
  private tracks?: Tracks
  groundMat: T.ShaderMaterial
  meadow: Meadow
  pieces = new Map<number, Chunk>()
  rivers: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[] = []
  constructor(
    public r: Run,
    public p: PoolSet
  ) {
    this.meadow = new Meadow(r, p.light, this.weather)
    this.groundMat = earthMaterial(r, p.light, this.paper, this.weather)
    setupFlora(p, r.world, this.paper, this.weather)
    if (!r.planes) this.tracks = new Tracks(r, p, this.weather, (x, s) => this.surface(x, s))
    if (!r.planes)
      for (const river of r.path.rivers) {
        const m = riverSheet(r, p.light, river, this.paper, (x, s) => this.height(x, s), this.weather)
        p.scene.add(m)
        this.rivers.push(m)
      }
  }
  surface(x: number, s: number) {
    const i = Math.floor(s / span)
    const mesh = this.pieces.get(i)?.mesh
    return mesh ? surfacePoint(mesh.geometry, i * span, span, x, s) : this.height(x, s)
  }
  poolDepth(x: number, s: number) {
    if (this.r.planes) return 0
    for (const r of this.r.path.rivers) {
      if (s < r.from - 12 || s > r.to + 12) continue
      const bend = clamp((Math.abs(x) - 11) * 0.065, 0, 1) * Math.sin(x * 0.175 + r.from) * 5.42
      const north = bend + 1.44 * Math.sin(x * 0.339 + r.from) + 1.17 * Math.cos(x * 0.43 + r.from * 0.071)
      const south = -bend + 1.54 * Math.sin(x * 0.225 + r.to) + 1.04 * Math.cos(x * 0.735 + r.to * 0.035)
      const t = clamp(Math.min(s - r.from + 3 + north, r.to + 3 - s + south) * 0.23, 0, 1)
      const shallow = 1 - clamp((Math.abs(x - r.lane) - 2.3) * 0.38, 0, 1)
      return t * (0.94 - shallow * 0.45)
    }
    return 0
  }
  // First 28 metres are navigable. Terrain rises on the horizon and side slopes.
  height(x: number, s: number) {
    const edge = Math.max(0, Math.abs(x) - 14.8)
    const base =
      0.096 * Math.sin(s * 0.21 + x * 0.235) +
      0.074 * Math.sin(x * 0.41 - s * 0.19) +
      0.1 * Math.sin(s * 0.102)
    const hills =
      edge * (0.143 + Math.sin(s * 0.052 + x * 0.12) * 0.064 + Math.sin(x * 0.18 + s * 0.14) * 0.049)
    const bank = this.poolDepth(x, s)
    return (Math.max(-0.095, base) + hills) * (1 - clamp(bank * 1.6, 0, 1)) - bank
  }
  ground(x: number, s: number) {
    const base = this.height(x, s)
    if (this.r.world.id === 'sky') {
      const shoulder = clamp((Math.abs(x) - 15) * 0.023, 0, 1)
      const ridge = 7.4 + 2.8 * Math.sin(0.18 * x + 0.056 * s) + 2.1 * Math.sin(0.047 * x - 0.13 * s)
      return base / (1 + 0.061 * Math.max(0, base)) - 6.6 + shoulder * ridge
    }
    return this.r.planes ? base - 6.6 : base
  }
  private chunk(idx: number) {
    const rng = random(idx * 73933 + this.r.config.seed + 711)
    const world = this.r.world
    const from = idx * span,
      end = from + span
    const terrain = earthPatch(
      this.r,
      from,
      span,
      (x, s) => this.ground(x, s),
      (x, s) => this.poolDepth(x, s)
    )
    const props: Prop[] = []
    const add = (name: string, x: number, s: number, size: number, sy = size, shade = 0, depth = 0.12) => {
      if (this.poolDepth(x, s) > depth) return
      const y = s >= from && s <= end ? surfacePoint(terrain, from, span, x, s) : this.ground(x, s)
      const inset = name === 'grove' ? sy * 0.24 : Math.min(0.095, sy * 0.055)
      props.push({ name, x, s, y: y - inset, size, sy, shadow: shade, angle: rng() * 6.28 })
    }
    for (const side of [-1, 1]) {
      if (world.id === 'sky') {
        for (let k = 0; k < 43; k++) {
          const s = from + rng() * span
          const center = trail(s) * 1.79 + Math.sin(s * 0.175) * 2.26
          const x = center + side * (6.5 + rng() * 27)
          const size = 0.48 + rng() * 0.82
          add('grove', x, s, size, size * (0.58 + 0.46 * rng()))
        }
        continue
      }
      for (let k = 0; k < 13; k++) {
        const s = from + rng() * span,
          x = (k === 0 ? 15.48 + rng() * 1.87 : 18 + rng() * 27) * side
        const name = k === 0 || rng() > 0.31 ? 'tree' : 'rock'
        const size = k === 0 ? 1.31 + rng() * 0.84 : 0.55 + rng() * 1.45
        add(
          name + Math.floor(rng() * 3),
          x,
          s,
          size,
          size * (0.91 + rng() * 0.55),
          name === 'tree' ? 2.5 : 1.4
        )
      }
      for (let k = 0; k < 5; k++) {
        const s = from + rng() * span
        add('rock' + (k % 3), (46 + rng() * 51) * side, s, 5 + rng() * 11, 2 + rng() * 6)
      }
      for (let k = 0; k < 26; k++) {
        const s = from + rng() * span,
          x = (13.47 + rng() * 5) * side
        if (rng() < 0.17) add('rock0', x, s, 0.14 + rng() * 0.39)
        else add('edge', x, s, 0.62 + rng() * 1.4)
      }
      for (let k = 0; k < 8; k++) {
        const s = from + span * rng(),
          x = (4 + rng() * 10) * side
        if (Math.abs(x - trail(s)) < 3.7 || (world.id === 'tundra' && rng() > 0.23)) continue
        const size = 0.32 + 0.64 * rng()
        for (let t = 0; t < 3; t++)
          add('bloom' + (k % 2), x + rng() * 1.21, s + rng() * 1.32, size * (0.71 + 0.62 * rng()))
      }
    }
    if (!this.r.planes) {
      for (const f of this.r.path.rivers) {
        if (f.to + 12 < from || f.from - 12 > end) continue
        for (let i = 0; i < 260; i++) {
          const x = (rng() - 0.5) * 68,
            s = from + rng() * span
          const d = this.poolDepth(x, s)
          if (d < 0.031 || d > 0.29 || Math.abs(x - f.lane) < 4.7 || Math.abs(x) < 9) continue
          if (rng() < 0.43) add('edge', x, s, 0.69 + rng() * 0.92, 0.84 + rng() * 0.72, 0, 0.29)
          else {
            const scale = 0.24 + rng() * 0.51
            add('rock' + (i % 3), x, s, scale, scale * 0.63, 0, 0.29)
          }
        }
      }
    }
    if (world.id === 'ancient' && idx % 3 === 0) add('volcano', idx % 2 ? 43 : -43, from + 16, 1.42, 1.41)
    if (world.id === 'ocean') {
      for (let i = 0; i < 15; i++) {
        const side = i % 2 ? 1 : -1
        add('tree' + (i % 3), side * (11 + rng() * 6), from + span * rng(), 0.83 + rng(), 1.28 + rng() * 1.56)
      }
    }
    if (world.id !== 'sky')
      for (let k = 0; k < 82; k++) {
        const x = (rng() - 0.5) * 34,
          s = from + rng() * span
        const size = 0.035 + rng() ** 2 * 0.16
        add('rock1', x, s, size, size * (0.19 + rng() * 0.41))
      }
    if (world.id !== 'sky' && end >= this.r.path.length && from <= this.r.path.length) {
      for (let k = 0; k < 14; k++) {
        const x = (k % 2 ? 1 : -1) * (5 + (k % 4))
        add('tree1', x, this.r.path.length + 5 + k * 1.5, 1.37 + k * 0.065)
      }
    }
    const mesh = new T.Mesh(terrain, this.groundMat)
    if (world.id === 'sky') mesh.position.y = -12
    this.p.scene.add(mesh)
    const blades = this.meadow.create(
      from,
      span,
      (x, s) => this.ground(x, s),
      (x, s) => this.poolDepth(x, s)
    )
    if (blades) this.p.scene.add(blades)
    return { mesh, props, blades }
  }
  // Intersect the segment from the lens to the lead animal with an upright
  // bounding cylinder. Works for side views, reversed orbits and water shots.
  occludes(camera: T.Camera, x: number, y: number, s: number, radius: number, height: number) {
    const eye = camera.position,
      r = this.r
    const dx = r.x - eye.x,
      dz = -r.s - eye.z
    const px = x - eye.x,
      pz = -s - eye.z
    const d2 = dx * dx + dz * dz
    const safe = radius + 0.36
    const along = (px * dx + pz * dz) / Math.max(0.001, d2)
    const t = clamp(along, 0, 1)
    if ((px - dx * t) ** 2 + (pz - dz * t) ** 2 > safe * safe) return false
    const aim = (r.planes ? r.y : this.height(r.x, r.s)) + 0.94
    const half =
      d2 < 0.001
        ? 1
        : Math.sqrt(Math.max(0, safe * safe - (px - dx * along) ** 2 - (pz - dz * along) ** 2) / d2)
    const enter = eye.y + clamp(along - half, 0, 1) * (aim - eye.y)
    const exit = eye.y + clamp(along + half, 0, 1) * (aim - eye.y)
    return Math.max(enter, exit) > y - 0.36 && Math.min(enter, exit) < y + height + 0.52
  }
  frame(
    lightMode: boolean,
    motion = true,
    camera?: T.Camera,
    elder?: Member & { scale: number },
    chase?: Chase
  ) {
    const { r, p } = this
    // Deposits last beyond the front. Distance keeps photo mode and replay
    // in agreement without letting weather drift on a paused simulation.
    let coat = 0
    for (const [start, end] of r.path.weather) {
      const amount = Math.min((r.s - start + 13) / 39, (end + 83 - r.s) / 83)
      if (amount > 0) coat = Math.max(coat, ease(Math.min(1, amount)))
    }
    this.weather.set(stormStrength(r), rainStrength(r), coat, motion ? (lightMode ? 0.48 : 1) : 0)
    this.tracks?.frame(lightMode, elder, chase)
    this.meadow.frame(lightMode, motion)
    for (let i = 0; i < this.rivers.length; i++) {
      const f = r.path.rivers[i],
        water = this.rivers[i]
      water.visible = f.to > r.s - 70 && f.from < r.s + 136
      water.material.uniforms.surge.value = r.river === f ? r.surge : 0
      water.material.uniforms.safeWidth.value = r.river === f ? r.shallowSpan : 3.6
    }
    const here = Math.floor(r.s / span)
    for (const [idx, c] of this.pieces)
      if (idx < here - 2 || idx > here + 5) {
        c.blades?.geometry.dispose()
        c.blades?.removeFromParent()
        c.mesh.geometry.dispose()
        c.mesh.removeFromParent()
        this.pieces.delete(idx)
      }
    for (let k = here - 2; k <= here + 5; k++) {
      let c = this.pieces.get(k)
      if (!c) {
        c = this.chunk(k)
        this.pieces.set(k, c)
      }
      if (c.blades) {
        const d = k * span + span * 0.5 - r.s
        this.meadow.level(c.blades, d, lightMode)
        if (c.blades.visible && d < 22) this.tracks?.grass.write(c.blades.geometry, r.s)
      }
      for (const a of c.props) {
        const d = a.s - r.s
        if (r.action?.arena && Math.hypot(a.x, d) < (a.name.startsWith('tree') ? 17.3 : 11.7)) continue
        // A stable seed keeps the same subset while nearby props come and go.
        const thin = lightMode && a.angle < Math.PI
        if (a.name === 'grove' && (d > 91 || d < -20 || thin)) continue
        if (
          d < -40 ||
          d > 128 ||
          (lightMode &&
            (a.size < 0.16 ||
              d > 98 ||
              (Math.abs(a.x) > 23 && a.angle < 3.2) ||
              (Math.abs(a.x) > 50 && a.angle < 4.5)))
        )
          continue
        if (
          (a.size < 0.25 && d > 25) ||
          (a.size < 0.5 && d < -8) ||
          ((a.name.startsWith('bloom') || a.name === 'edge') && (d > 47 || d < -12 || thin))
        )
          continue
        if (!camera && d < 0 && a.name.startsWith('tree') && Math.abs(a.x - r.x) < 10) continue
        if (Math.abs(a.x - r.x) > (d + 40) * 1.4 + 16) continue
        const sY = a.y - (r.world.id === 'sky' ? 12 : 0)
        if (camera && Math.abs(d) < 42) {
          if (a.name.startsWith('tree')) {
            const w = r.world.id
            const radius = w === 'savanna' ? 5.47 : w === 'ancient' ? 4.07 : 2.04
            if (this.occludes(camera, a.x, sY, a.s, a.size * radius, a.sy * 7.8)) continue
          } else if (a.name.startsWith('rock') && a.size > 0.44) {
            if (this.occludes(camera, a.x, sY, a.s, 1.54 * a.size, 1.86 * a.sy)) continue
          } else if (a.name === 'edge' && this.occludes(camera, a.x, sY, a.s, 1.07 * a.size, 1.47 * a.sy))
            continue
        }
        const lod =
          (a.name.startsWith('tree') || a.name.startsWith('rock')) &&
          (d > (lightMode ? 8 : 42) || d < -16 || a.size < 0.53 || Math.abs(a.x) > (lightMode ? 19 : 32))
        p.get(lod ? 'lod-' + a.name : a.name).put(a.x, sY, -a.s, a.angle, a.size, a.sy, a.size)
        if (a.shadow && d < 50 && Math.abs(a.x) < 19)
          p.shadow.put(
            a.x + 0.24,
            sY + 0.109,
            -a.s + 0.28,
            0.2,
            a.size * a.shadow,
            1,
            a.size * a.shadow * 0.53
          )
      }
    }
    if (r.config.memory)
      for (const t of r.config.memory) {
        if (t.s < r.s || t.s > r.s + 40) continue
        p.get('trail').put(t.x, this.height(t.x, t.s) + t.y + 0.123, -t.s, 0, 0.18, 0.12, 0.34)
      }
  }
  dispose() {
    this.tracks?.dispose()
    this.meadow.dispose()
    for (const { mesh, blades } of this.pieces.values()) {
      blades?.geometry.dispose()
      blades?.removeFromParent()
      mesh.geometry.dispose()
      mesh.removeFromParent()
    }
    this.pieces.clear()
    for (const m of this.rivers) {
      m.geometry.dispose()
      m.material.uniforms.bed.value.dispose()
      m.material.dispose()
      m.removeFromParent()
    }
    this.rivers = []
    this.paper.dispose()
    this.groundMat.dispose()
  }
}
