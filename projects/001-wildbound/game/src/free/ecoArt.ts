import type { PerspectiveCamera } from 'three'
import { clamp } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import { sizeOf } from './camera'
import { guidePoint } from './generations'
import { obstacles } from './sceneryObstacles'
import { dist, facing, type Animal, type Savanna, type Point } from './model'
import type { Landscape } from './terrain'

const { sin, cos, PI } = Math

// Lilac glints travel with the calf, and a gust of pale seeds marks the
// current destination. Both are depth tested; neither follows the HUD.
export class EcoArt {
  private glint
  private seed
  private track
  private from?: Point
  private to?: Point
  private steps: { x: number; z: number; yaw: number }[] = []
  constructor(
    private p: PoolSet,
    private land: Landscape
  ) {
    this.glint = brush(
      p,
      'escort-glint',
      9,
      `
      float r=length(q);
      float core=1.-smoothstep(.092,.239,r);
      float streak=1.-smoothstep(.12,.63,abs(q.x)*2.3+abs(q.y)+8.6*abs(q.x*q.y));
      float dust=1.-smoothstep(.0,.95,r);
      ink=mix(vec3(.548,.167,.941),vec3(1.,.948,1.),min(1.,core+streak*.23));
      opacity=.74*dust*dust+core+.79*streak;
    `,
      { order: 10, near: 0.4, far: 53 }
    )
    this.seed = brush(
      p,
      'valley-seed',
      24,
      `
      float side=q.y+.23*q.x*q.x-.04;
      float edge=abs(side)*2.6+q.x*q.x;
      float leaf=1.-smoothstep(.4,.7,edge);
      float edgeInk=1.-smoothstep(.72,.99,edge);
      float vein=(1.-smoothstep(.0,.106,abs(side)))*leaf;
      float light=1.-smoothstep(.01,1.,length(q));
      ink=mix(vec3(.031,.236,.161),vec3(.214,.953,.638),leaf);
      ink=mix(ink,vec3(.913,1.,.741),vein);
      opacity=.45*light*light+edgeInk+.14*vein;
    `,
      { order: 8, near: 0.9, far: 68 }
    )
    this.track = brush(
      p,
      'spring-track',
      48,
      `
      vec2 toe=vec2(abs(q.x),q.y);
      float foot=length(vec2(q.x,q.y+.112)*vec2(1.31,1.47));
      float nails=min(length((toe-vec2(.176,.604))*vec2(5.78,7.38)),
                      length((toe-vec2(.502,.451))*vec2(6.51,8.61)));
      float stamp=min(foot,nails);
      float rim=smoothstep(.69,.89,stamp);
      ink=mix(vec3(.155,.047,.023),vec3(.783,.861,.444),rim);
      opacity=1.-smoothstep(.91,1.08,stamp);
    `,
      { layer: 'horizontal', order: 6, far: 33 }
    )
  }

  private fireflies(a: Animal, d: number, t: number, startled: boolean) {
    const scale = sizeOf(a),
      size = scale * clamp(0.48 + 0.018 * d, 0.51, 1.076)
    const lift = a.action === 'rest' ? 1.07 : 1.58
    const y = this.land.height(a.x, a.z) + scale * lift
    const x = a.x + sin(a.yaw) * 0.52 * scale,
      z = a.z - cos(a.yaw) * 0.52 * scale
    for (let i = 0; i < (this.p.compact ? 5 : 7); i++) {
      const u = (t * (startled ? 0.82 : 0.42) + i * 0.618) % 1
      const angle = i * 2.399 + t * (startled ? 1.53 : 0.612)
      const r = scale * (0.792 + 0.132 * sin(3.31 * i + t))
      const w = size * (0.72 + 0.29 * sin(1.62 * i))
      this.glint.put(
        x + r * cos(angle),
        y + (0.946 * u - 0.226) * scale,
        z + r * sin(angle),
        angle * 0.61,
        w,
        w * 1.24,
        Math.sqrt(sin(u * PI)) * 0.904
      )
    }
  }

  // The first spring is introduced as a discovery of elephant prints.
  // Fix them in the landscape between the chosen lookout and well, so
  // turning back reveals the very same trail. Never lead into deep water.
  private trail(from: Point, to: Point) {
    this.from = from
    this.to = to
    this.steps.length = 0
    if (from.x < 38 !== to.x < 38) return
    const distance = dist(from, to)
    const yaw = facing(from, to)
    const dx = sin(yaw),
      dz = -cos(yaw)
    const count = Math.min(48, Math.floor(distance / 1.42))
    const stride = distance / count
    const side = new Float32Array(count + 1)
    // Bend the centre line past boulders before alternating left and
    // right feet. Only recompute when the lookout or spring changes.
    for (const o of obstacles) {
      const along = ((o.x - from.x) * dx + (o.z - from.z) * dz) / stride
      const across = (o.z - from.z) * dx - (o.x - from.x) * dz
      if (along < 0 || along > count || Math.abs(across) > 8) continue
      const gap = side[Math.round(along)] - across
      const push = o.r + 1.385 - Math.abs(gap)
      if (push <= 0) continue
      for (let k = 1; k < count; k++) {
        const u = (Math.abs(k - along) * stride) / (o.r + 4.32)
        if (u < 1) side[k] += (gap > 0 ? push : -push) * (0.5 + 0.5 * cos(PI * u))
      }
    }
    for (let i = 1; i < count; i++) {
      const along = i * stride
      const offset = (i % 2 ? 0.289 : -0.289) + side[i]
      const x = from.x + dx * along - dz * offset
      const z = from.z + dz * along + dx * offset
      const bend = Math.atan2(side[i + 1] - side[i - 1], 2 * stride)
      this.steps.push({ x, z, yaw: yaw + bend })
    }
  }
  private footprints(from: Point, to: Point, eye: Point) {
    if (this.from !== from || this.to !== to) this.trail(from, to)
    for (const { x, z, yaw } of this.steps) {
      if ((eye.x - x) ** 2 + (eye.z - z) ** 2 > 33 * 33 || this.land.water(x, z) !== undefined) continue
      this.track.put(x, this.land.height(x, z) + 0.083, z, PI - yaw, 0.798, 0.883, 0.791)
    }
  }

  private updraft(b: Point, radius: number, d: number, t: number) {
    const height = 2.72 + Math.min(1.82, d * 0.044)
    const size = clamp(0.264 + 0.016 * d, 0.327, 0.998)
    const y = this.land.water(b.x, b.z) ?? this.land.height(b.x, b.z)
    const reach = Math.min(radius * 0.346, 1.91)
    for (let i = 0; i < (this.p.compact ? 13 : 21); i++) {
      const phase = i * 2.399
      const u = (t * (0.227 + 0.045 * cos(phase)) + 0.3141 * i) % 1
      const angle = t * 0.93 + phase + 0.73 * u
      const rad = reach * (0.84 + 0.16 * sin(phase)) * (1.06 - 0.67 * u)
      const x = b.x + rad * cos(angle) + 0.944 * u * u,
        z = b.z + rad * sin(angle)
      const h = Math.max(y, this.land.height(x, z)) + 0.287 + height * u
      const w = size * (0.823 + 0.322 * sin(phase + u))
      const k = 0.261 + 0.462 * cos(angle * 1.641 + phase)
      this.seed.put(x, h, z, k, w, w * (0.764 + 0.342 * sin(angle * 2.4)), Math.sqrt(sin(PI * u)) * 0.963)
    }
  }

  frame(s: Savanna, cam: PerspectiveCamera, t: number) {
    const eco = s.eco!
    const b = s.sites[eco.target]
    const target = guidePoint(s) ?? b
    if (eco.escort && eco.step < eco.route.length) {
      const a = s.animals.find((a) => a.id === eco.escort)
      if (a) {
        const d = dist(a, cam.position)
        const urgent = !!eco.enemy || eco.trust <= 0
        if (d < 55) this.fireflies(a, d, t, urgent)
        // The first stop is the calf itself. If she panics, the player
        // needs to return to her before the next stop becomes relevant.
        if (target === a || (target && dist(a, target) < 3.7)) return
      }
    }
    if (!b || !target || (s.pride && s.home === b.id && (s.pride.meat > 0 || s.pride.trial))) return
    if (s.pride && (s.pride.ready || s.pride.scent > 0 || s.animals[0].action === 'pounce')) return
    if (eco.story === 'spring' && eco.step === 1 && b.kind === 'well') {
      const source = s.sites[eco.route[0]]
      if (source) this.footprints(source, b, cam.position)
    }
    const d = dist(target, cam.position)
    if (d < 70) this.updraft(target, target === b ? b.r : 3.3, d, t)
  }
}
