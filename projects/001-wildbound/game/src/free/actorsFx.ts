import { deltaMarks } from './deltaArt'
import { radius as evadeRadius } from './chase'
import * as T from 'three'
import { clamp } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import { sizeOf } from './camera'
import { PrideHints } from './actorsPride'
import { EcoArt } from './ecoArt'
import { groundCover } from './territoryArt'
import { RushArt } from './stampedeArt'
import { Hoofprints } from './sagaArt'
import { tacticMarks } from './tacticsArt'
import { roadMarks } from './roadArt'
import { fieldMarks } from './taleArt'
import { dist, type Animal, type CameraState, type Effect, type Savanna, type Point } from './model'
import type { Landscape } from './terrain'

const gold = new T.Color('#ffd766'),
  ivory = new T.Color('#fff0bb'),
  tide = new T.Color('#78fff3')
const fire = new T.Color('#ff512a'),
  warning = new T.Color('#ff9958'),
  milk = new T.Color('#fffce4')
const arc = Math.PI * 2

// A single dynamic decal mesh for all counters and tracks. Each sample touches
// the actual ground or water level, including on a sloping river bank.
export class Paths {
  private max = 6144
  private positions = new T.BufferAttribute(new Float32Array(this.max * 3), 3).setUsage(T.DynamicDrawUsage)
  private inks = new T.BufferAttribute(new Float32Array(this.max * 4), 4).setUsage(T.DynamicDrawUsage)
  private mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private n = 0
  constructor(
    p: PoolSet,
    private land: Landscape
  ) {
    const geo = new T.BufferGeometry()
    const index = []
    for (let i = 0; i < this.max; i += 4) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
    geo.setIndex(index)
    geo.setAttribute('position', this.positions)
    geo.setAttribute('dye', this.inks)
    const m = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexShader: `attribute vec4 dye; varying vec4 tint;
     void main(){tint=dye;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec4 tint;
     void main(){gl_FragColor=tint;
       #include <colorspace_fragment>
     }`,
    })
    m.forceSinglePass = true
    this.mesh = new T.Mesh(geo, m)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    p.scene.add(this.mesh)
  }
  begin() {
    this.n = 0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
  finish() {
    this.mesh.visible = !!this.n
    if (!this.n) return
    this.mesh.geometry.setDrawRange(0, this.n * 1.5)
    for (const attr of [this.positions, this.inks]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, this.n * attr.itemSize)
      attr.needsUpdate = true
    }
  }
  private point(x: number, z: number, color: T.Color, alpha: number) {
    if (this.n === this.max) return
    const y = this.land.water(x, z) ?? this.land.height(x, z)
    this.positions.setXYZ(this.n, x, y + 0.073, z)
    this.inks.setXYZW(this.n++, color.r, color.g, color.b, alpha)
  }
  ring(at: Point, r: number, width: number, color: T.Color, alpha = 1, gap = 0, heading = 0) {
    if (r <= 0.02 || alpha <= 0) return
    const count = clamp(Math.ceil(r * 10), 32, 88)
    const start = heading + gap
    const step = (arc - 2 * gap) / count
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 2; j++) {
        const q = start + (i + j) * step,
          x = Math.sin(q),
          z = -Math.cos(q)
        this.point(at.x + x * r, at.z + z * r, color, alpha)
        this.point(at.x + x * (r + width), at.z + z * (r + width), color, alpha)
      }
    }
  }
  // Feathered, irregular ground staining. Each spoke follows terrain height.
  patch(at: Point, yaw: number, length: number, width: number, color: T.Color, alpha: number) {
    const ca = Math.cos(yaw),
      sa = Math.sin(yaw)
    const vertex = (i: number, r: number, opacity: number) => {
      const a = (arc * i) / 24
      const d = r * (1 + 0.112 * Math.cos(a * 3 + at.x) + 0.073 * Math.sin(a * 7 + at.z))
      const along = Math.cos(a) * length * d,
        across = Math.sin(a) * width * d
      this.point(at.x + along * ca - across * sa, at.z + along * sa + across * ca, color, opacity)
    }
    for (let i = 0; i < 24; i++) {
      vertex(i, 0, alpha)
      vertex(i + 1, 0, alpha)
      vertex(i, 0.76, alpha * 0.85)
      vertex(i + 1, 0.76, alpha * 0.85)
      vertex(i, 0.76, alpha * 0.85)
      vertex(i + 1, 0.76, alpha * 0.85)
      vertex(i, 1, 0)
      vertex(i + 1, 1, 0)
    }
  }
  strip(a: Point, b: Point, start: number, end: number, color: T.Color, alpha: number) {
    const size = dist(a, b)
    if (size <= 0.01 || alpha <= 0) return
    const vx = (b.x - a.x) / size,
      vz = (b.z - a.z) / size
    const count = Math.ceil(size / 0.61)
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 2; j++) {
        const t = (i + j) / count
        const x = a.x + vx * t * size,
          z = a.z + vz * t * size
        this.point(x - vz * start, z + vx * start, color, alpha)
        this.point(x - vz * end, z + vx * end, color, alpha)
      }
    }
  }
}

export class MotionMarks {
  private paths: Paths
  private pride?: PrideHints
  private ecology?: EcoArt
  private rush?: RushArt
  private prints?: Hoofprints
  private destination?: Point
  private at = 0
  constructor(
    private p: PoolSet,
    private land: Landscape
  ) {
    this.paths = new Paths(p, land)
    brush(
      p,
      'pollen',
      164,
      `
     float r=length(q);
     ink=mix(vec3(1.,.714,.248),vec3(.612,1.,.492),moon);
     opacity=(1.-smoothstep(.052,.26,r))+.304*(1.-smoothstep(.09,.78,r));
   `,
      { additive: true, near: 1.85, far: 36, order: 7 }
    )
    brush(
      p,
      'warnMark',
      14,
      `
     float d=abs(q.x)+abs(q.y)*.721;
     float edge=1.-smoothstep(.531,.586,d);
     ink=mix(vec3(.89,.038,.01),vec3(1.,.803,.341),smoothstep(.411,.497,d));
     float bar=(1.-smoothstep(.076,.107,abs(q.x)))*(1.-smoothstep(.19,.229,abs(q.y-.136)));
     float dotMark=1.-smoothstep(.091,.123,length(q+vec2(0.,.228)));
     ink=mix(ink,vec3(1.,.991,.869),max(bar,dotMark));
     opacity=.977*edge;
   `,
      { order: 10 }
    )
    brush(
      p,
      'callSpark',
      88,
      `
     float r=length(q);
     float ray=min(abs(q.x),abs(q.y));
     ink=vec3(1.,.764,.272)+.24*(1.-r);
     opacity=1.-smoothstep(.54,.84,r+ray*3.96);
     opacity+=.27*(1.-smoothstep(.11,.966,r));
   `,
      { additive: true, order: 9 }
    )
    brush(
      p,
      'bond',
      24,
      `
     vec2 h=vec2(q.x,q.y+.119-pow(abs(q.x),.693)*.71);
     float radius=length(h);
     ink=mix(vec3(1.,.096,.052),vec3(1.,.723,.431),smoothstep(.43,.567,radius));
     opacity=1.-smoothstep(.548,.594,radius);
   `,
      { order: 9 }
    )
    brush(
      p,
      'scuffWild',
      110,
      `
     vec2 uv=q*.316+vec2(salt,.225);
     vec4 grit=texture2D(grain,uv);
     float d=length(q)+grit.g*.39+grit.b*.123;
     ink=mix(vec3(.977,.539,.171),mist,.38)+.084*grit.r;
     opacity=(1.-smoothstep(.417,1.12,d))*(.419+.459*grit.r);
   `,
      { noise: true, order: 5 }
    )
  }
  private predator(a: Animal, cam: T.PerspectiveCamera, clock: number) {
    const { p, paths } = this
    const dx = a.x - cam.position.x,
      dz = a.z - cam.position.z
    const distance = Math.hypot(dx, dz, cam.position.y)
    if (distance > 58) return
    const floor = this.land.water(a.x, a.z) ?? this.land.height(a.x, a.z)
    const y = a.kind === 'croc' ? 0.76 : 1.714
    const icon = clamp(distance * 0.048, 0.879, 2.64)
    const flare = 0.803 + 0.17 * Math.cos(clock * 9.119)
    p.get('warnMark').put(a.x, floor + y + icon * 0.418, a.z, 0, icon, icon, 1)
    if (a.action === 'stalk') return
    const goal = a.aim
    const size = dist(a, goal)
    paths.ring(goal, 1.682, 0.148, fire, flare)
    paths.ring(goal, 1.849, 0.039, ivory, 0.81)
    if (size < 0.128 || size > 29) return
    paths.strip(a, goal, -1.83, 1.83, fire, 0.219 * flare)
    for (const side of [-1, 1]) paths.strip(a, goal, 1.745 * side, 1.83 * side, warning, 0.919)
    const vx = (goal.x - a.x) / size,
      vz = (goal.z - a.z) / size
    const speed = (clock * 3.37) % 1.717
    for (let i = 0.724 + speed; i < size - 0.734; i += 1.717) {
      const tip = { x: a.x + vx * i, z: a.z + vz * i }
      for (const n of [-0.421, 0.421]) {
        const wing = { x: tip.x - vx * 0.374 + vz * n, z: tip.z - vz * 0.374 - vx * n }
        paths.strip(tip, wing, -0.058, 0.058, ivory, 0.947)
      }
    }
  }
  private effect(f: Effect, s: Savanna, motion: boolean) {
    const { x, z, kind } = f
    // Completing the last response can award affection, progress and a
    // reunion in the same tick. Only the reunion needs to draw hearts.
    if (
      kind === 'heart' &&
      s.eco?.saga &&
      s.effects.some((other) => other.kind === 'birth' && other.start === f.start && dist(f, other) < 0.12)
    )
      return
    const age = clamp((s.t - f.start) / f.life, 0, 1)
    const t = motion ? age : 0.342
    const alpha = 1 - age * age
    const { p, paths } = this
    const y = this.land.water(x, z) ?? this.land.height(x, z)
    const call = kind === 'call',
      splash = kind === 'splash',
      guard = kind === 'shield',
      birth = kind === 'birth'
    const hit = kind === 'hit' || kind === 'shock' || kind === 'warn' || kind === 'down'
    const bond = kind === 'heart' || birth
    if (call || splash || (hit && !(kind === 'down' && s.battle)) || guard || birth) {
      const color = hit ? fire : guard || splash ? tide : gold
      const r = 0.517 + t * (call ? 11.57 : guard ? 5.19 : 2.773)
      paths.ring(f, r, 0.052 + (1 - t) * 0.101, color, alpha)
      if (motion) paths.ring(f, r * 0.862, 0.052, hit ? warning : milk, alpha * 0.683)
    }
    const dust = kind === 'dust' || kind === 'grass'
    if (motion && s.pride && (kind === 'down' || kind === 'shock' || (kind === 'dust' && f.life >= 0.7))) {
      // Landing spoors throw up dust in a low, fast wave.
      for (let i = 0; i < (p.compact ? 7 : 14); i++) {
        const angle = i * 2.399
        const spread = (0.193 + Math.sqrt(t) * 2.26) * (0.847 + 0.17 * Math.sin(i * 4.871))
        const d = 0.923 + 1.113 * t
        p.get('scuffWild').put(
          x + Math.cos(angle) * spread,
          y + 0.291 + 0.596 * t,
          z + Math.sin(angle) * spread,
          angle,
          d * 1.72,
          d,
          alpha * 0.807
        )
      }
    }
    if (hit && s.battle && (kind === 'hit' || kind === 'down' || kind === 'shock')) {
      const wet = this.land.water(x, z)
      if (motion)
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4,
            r = 0.22 + Math.sqrt(t) * 1.78
          if (wet !== undefined && s.delta?.inside)
            p.get('dfoam').put(
              x + r * Math.sin(a),
              y + 0.06 + 2.9 * t * (1 - t),
              z + r * Math.cos(a),
              a,
              0.085 * alpha,
              0.27 * alpha,
              0.085 * alpha
            )
          else
            p.get('scuffWild').put(
              x + r * Math.sin(a),
              y + 0.17 + 0.36 * t,
              z + r * Math.cos(a),
              a,
              1.24,
              1,
              alpha * 0.6
            )
        }
      return
    }
    const count = motion ? (bond ? 3 : hit ? 15 : dust ? 6 : 9) : 1
    for (let i = 0; i < count; i++) {
      const a = i * 2.399
      const angle = bond ? i * 2.84 : a
      const r = (bond ? 0.567 : 1.838) * (0.161 + t) * (0.653 + 0.313 * Math.cos(i * 4.26))
      const rise = t * (1 - t) * 4 * (0.787 + 0.459 * Math.cos(i * 1.943))
      const h = bond ? 1.734 + t * 1.253 + i * 0.393 : dust ? 0.269 + 0.612 * t : 0.307 + rise
      const d = bond ? 0.55 : dust ? 1.803 : hit ? 0.543 : 0.359
      p.get(bond ? 'bond' : dust ? 'scuffWild' : 'callSpark').put(
        x + Math.cos(angle) * r,
        y + h,
        z + Math.sin(angle) * r,
        bond ? 0.088 * Math.sin(i) : a,
        d,
        d,
        dust ? alpha * 0.459 : alpha
      )
    }
  }
  frame(
    s: Savanna,
    cam: T.PerspectiveCamera,
    c: CameraState,
    focus: Animal,
    motion: boolean,
    shot?: import('./crossArt').CrossingShot
  ) {
    const { p, paths, land } = this
    paths.begin()
    if (shot) {
      shot.marks(paths)
      for (const f of s.effects) {
        if (f.kind !== 'splash') {
          this.effect(f, s, motion)
          continue
        }
        const water = land.water(f.x, f.z)
        if (water === undefined || !motion) continue
        const t = clamp((s.t - f.start) / f.life, 0, 1)
        paths.ring(f, 0.3 + t * 1.35, 0.026, milk, 0.55 * (1 - t), 0.56)
        for (let i = 0; i < 10; i++) {
          const theta = i * 2.4 + f.start * 13,
            r = 0.28 + t * (0.56 + 0.26 * Math.sin(i * 4))
          const size = 0.055 * (1 - t * t)
          p.get('dfoam').put(
            f.x + r * Math.sin(theta),
            water + 0.045 + 4 * t * (1 - t) * (0.23 + (0.38 * (i % 4)) / 3),
            f.z + r * Math.cos(theta),
            theta,
            size,
            size * 3.8,
            size
          )
        }
      }
      paths.finish()
      return
    }
    const t = motion ? s.t : 0
    if (s.delta?.inside) {
      if (c.mode !== 'observe') {
        deltaMarks(s, paths, t)
        for (const f of s.effects) this.effect(f, s, motion)
      }
      paths.finish()
      return
    }
    groundCover(s, p, land, paths, cam.position, t)
    if (s.road?.event) roadMarks(s, s.road.event, t, paths, p, land, c.mode !== 'observe')
    if (c.mode !== 'observe') {
      const saga = s.eco?.saga
      if (s.eco?.rush) {
        this.rush ??= new RushArt(p, land, paths)
        this.rush.frame(s, t, motion, c.yaw)
      } else if (saga?.tactic) {
        tacticMarks(s, t, paths, p, land)
      } else if (saga?.field) {
        fieldMarks(s, t, paths, p, land)
      } else if (saga?.phase === 'trail' && saga.target) {
        this.prints ??= new Hoofprints(p, land)
        this.prints.frame(s, saga.target, t, paths)
      } else if (saga?.phase === 'echo') {
        const lit = saga.left <= 1.55
        paths.ring(s.animals[0], 1.73, lit ? 0.19 : 0.062, lit ? gold : ivory, lit ? 1 : 0.56)
        if (lit) paths.ring(s.animals[0], 2.01, 0.099, ivory, 0.97, Math.PI * (1 - saga.left / 1.55))
      } else if (s.eco && (s.eco.escort || s.eco.target >= 0)) {
        this.ecology ??= new EcoArt(p, land)
        this.ecology.frame(s, cam, t)
      }
      const race = s.eco?.chase
      if (race && race.phase !== 'circle') {
        paths.ring(race.aim, evadeRadius, 0.17, gold, 0.97)
        paths.ring(race.aim, evadeRadius + 0.17, 0.05, ivory, 0.9)
        const r = evadeRadius * Math.min(1, (race.left + (race.phase === 'mark' ? 0.56 : 0)) / 2)
        if (motion && r > 0.1) paths.ring(race.aim, r, 0.105, tide, 0.95)
      }
      if (s.pride && !race && !s.eco?.rush && !saga?.field && !saga?.tactic) {
        this.pride ??= new PrideHints(p, land, paths)
        this.pride.frame(s, cam, t)
      }
      const who = s.animals.find((a) => a.id === c.focus) ?? focus
      const radius = sizeOf(who)
      if (c.mode === 'wide' || who.role !== 'leader' || s.danger > 0)
        paths.ring(who, radius, 0.064, ivory, 0.832, 0.394, who.yaw)
      if (s.destination) {
        const dest = s.destination
        if (!this.destination || dist(this.destination, dest) > 0.05) {
          this.at = s.t
          this.destination = { ...dest }
        }
        const age = clamp((s.t - this.at) / 1.135, 0, 1)
        paths.ring(dest, 0.345, 0.083, gold, 0.898)
        if (motion) paths.ring(dest, 0.38 + age * 1.217, 0.072, ivory, 1 - age)
        p.get('callSpark').put(
          dest.x,
          (land.water(dest.x, dest.z) ?? land.height(dest.x, dest.z)) + 0.448,
          dest.z,
          0,
          0.636,
          0.821,
          1
        )
      } else this.destination = undefined
    }
    for (const a of s.animals) {
      if (
        c.mode !== 'observe' &&
        a.role === 'hunter' &&
        ['warn', 'pounce', 'stalk'].includes(a.action) &&
        (s.enemy === a.id || dist(a, s.animals[0]) < 14)
      )
        this.predator(a, cam, t)
      if (motion && a.speed > 4.3 && a.kind !== 'egret' && a.kind !== 'croc' && dist(a, cam.position) < 24) {
        const wet = land.water(a.x, a.z)
        for (let i = 0; i < (p.compact ? 2 : 5); i++) {
          const u = (t * 1.73 + i * 0.414 + a.id * 0.267) % 1
          const x = a.x - Math.sin(a.yaw) * (0.484 + u * 2.938) + Math.sin(14 * i) * 0.461
          const z = a.z + Math.cos(a.yaw) * (0.484 + u * 2.938) + Math.cos(14 * i) * 0.461
          const d = wet === undefined ? 0.398 + 0.93 * u : 0.179
          p.get(wet === undefined ? 'scuffWild' : 'callSpark').put(
            x,
            (wet ?? land.height(x, z)) + 0.119 + u * 0.396,
            z,
            i,
            d,
            d,
            0.467 * (1 - u)
          )
        }
      }
    }
    if (c.mode !== 'observe') for (const f of s.effects) this.effect(f, s, motion)
    paths.finish()
  }
  dispose() {
    this.paths.dispose()
  }
}
