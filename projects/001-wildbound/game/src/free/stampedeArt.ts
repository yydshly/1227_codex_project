import { Color } from 'three'
import { clamp } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import { dist, type Animal, type Point, type Savanna } from './model'
import type { Landscape } from './terrain'
import type { Paths } from './actorsFx'
import { gap, inArena, recovery, rushGoal, safeRadius, windowTime, type Rush } from './stampede'
import { obstacles } from './sceneryObstacles'

const copper = new Color('#ff7144'),
  sand = new Color('#ffcca1'),
  mint = new Color('#62ffe4')
const cream = new Color('#fffdcb'),
  violet = new Color('#ae96ff')
const tau = Math.PI * 2
const road = 10.7,
  shoulder = 3.06
const opening = (r: Rush, side: number) => gap(r) + shoulder * side

// Borrow the ordinary hoofed animal rig. These transient individuals are
// immutable to hunters, take no food and cannot displace members of the family.
export class Runners {
  private herd: Animal[] = []
  private local: { right: number; front: number; radius: number }[] = []
  private trial?: Rush
  frame(q: Rush, low: boolean, draw: (a: Animal) => void) {
    if (this.trial !== q) {
      this.trial = q
      const u = Math.cos(q.yaw),
        v = Math.sin(q.yaw)
      this.local = obstacles.flatMap((o) => {
        const x = o.x - q.origin.x,
          z = o.z - q.origin.z
        const right = x * u + z * v,
          front = x * v - z * u
        return Math.abs(right) > 16 || front > 60 || front < -22 ? [] : [{ right, front, radius: o.r + 0.86 }]
      })
    }
    let i = 0
    for (const sign of [-1, 1]) {
      const edge = opening(q, sign) + sign * 0.51
      for (let x = edge; Math.abs(x) < road + 0.32; x += sign * 2.17) {
        for (let row = 0; row < (low ? 2 : 3); row++, i++) {
          const seed = i * 2.399
          const forward = (q.left - recovery) * 12.4 + row * 3.73 + 0.49 * Math.sin(seed * 2.3)
          const drift = 0.28 * Math.cos(seed + forward * 0.21)
          // Bend each lane gradually into and out of the space around a
          // boulder. Use the slope of the bend to turn the animal as it runs.
          let right = x + drift,
            slope = -0.059 * Math.sin(seed + forward * 0.21)
          for (const o of this.local) {
            const spread = o.radius * 2.7,
              u = (forward - o.front) / spread
            if (Math.abs(u) >= 1 || Math.abs(o.right - x) >= o.radius + 0.26) continue
            const radius = o.radius + 0.26
            const near = o.right + (o.right > x ? -radius : radius)
            // Take the longer way round if the near side would lead the
            // runner into the marked refuge.
            const bend = (sign * (near - edge) < 0 ? o.right + sign * radius : near) - x
            const curve = 1 - u * u
            slope -= (4 * u * curve * bend) / spread
            right += bend * curve * curve
          }
          const pos = inArena(q, edge + sign * Math.max(-0.28, sign * (right - edge)), forward)
          const a = (this.herd[i] ??= {
            id: -i - 1,
            kind: i % 4 === 2 ? 'buffalo' : 'gnu',
            role: 'wild',
            name: '',
            x: 0,
            z: 0,
            hp: 100,
            age: 1,
            bond: 0,
            group: 0,
            speed: 12.4,
            phase: 0,
            yaw: 0,
            action: 'run',
            target: 0,
            origin: { x: 0, z: 0 },
            aim: { x: 0, z: 0 },
            timer: 0,
            mood: 0,
            cd: 0,
            trust: 0,
          })
          a.x = pos.x
          a.z = pos.z
          a.yaw = q.yaw + Math.PI + Math.atan(slope)
          a.phase = ((100 - forward) * 1.82 + seed) % tau
          draw(a)
        }
      }
    }
  }
}

export class RushArt {
  private beacon
  private lightning
  private shower
  private glow
  constructor(
    private p: PoolSet,
    private land: Landscape,
    private paths: Paths
  ) {
    this.beacon = brush(
      p,
      'rush-guide',
      2,
      `
      float wing=abs(q.y+.45-.84*abs(q.x));
      float mark=(1.-smoothstep(.10,.19,wing))*(1.-smoothstep(.48,.6,abs(q.x)));
      float rim=(1.-smoothstep(.15,.34,wing))*(1.-smoothstep(.5,.75,abs(q.x)));
      ink=mix(vec3(.005,.20,.145),vec3(.67,1.,.85),mark);
      opacity=max(mark,rim);
    `,
      { order: 10 }
    )
    this.lightning = brush(
      p,
      'rush-bolt',
      6,
      `
      float y=q.y*.5+.5;
      float cell=y*16.;
      float offset=mix(fract(sin(47.*floor(cell)+salt)*631.13),fract(sin(47.*(floor(cell)+1.)+salt)*631.13),fract(cell));
      float axis=(offset-.5)*.38*smoothstep(0.,.07,y)+.18*sin(16.*y)-.25*y;
      float d=abs(q.x-axis);
      float fork=abs(q.x-axis-(.42-y)*1.86);
      float branch=(1.-smoothstep(.004,.02,fork))*smoothstep(.12,.28,y)*(1.-smoothstep(.41,.42,y));
      ink=mix(vec3(.17,.22,1.),vec3(.96,.98,1.),1.-smoothstep(.01,.123,d));
      opacity=(1.-smoothstep(.012,.038,d))+.66*branch+.72*exp(-9.*d)+.78*exp(-4.*length(vec2(q.x,(y-.01)*5.)));
    `,
      { layer: 'upright', additive: true, order: 9 }
    )
    this.shower = brush(
      p,
      'rush-cloud',
      84,
      `
      float r=length(q);
      float streak=1.-smoothstep(.004,.083,abs(q.x+.17*q.y));
      ink=vec3(.72,.79,1.);
      opacity=streak*(1.-r*r);
    `,
      { order: 5 }
    )
    this.glow = brush(
      p,
      'rush-glow',
      8,
      `
      float rim=1.-smoothstep(.74,1.,abs(q.x));
      float down=1.-smoothstep(-.9,1.,q.y);
      float soft=pow(down,1.69)*rim*smoothstep(-1.,-.85,q.y);
      ink=mix(vec3(.05,.68,.55),vec3(.92,1.,.96),pow(down,2.));
      opacity=soft*.69;
    `,
      { layer: 'upright', order: 8, additive: true }
    )
  }
  private floor(p: Point) {
    return this.land.water(p.x, p.z) ?? this.land.height(p.x, p.z)
  }
  private thunder(q: Rush, goal: Point, t: number, motion: boolean) {
    const { paths } = this
    const sec = q.left - recovery
    // The forks grow from the same threatened patches marked before impact.
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5 + q.wave * 0.96
      const pos = inArena(q, 5.41 * Math.cos(a), 5.41 * Math.sin(a))
      if (dist(pos, goal) < 4.6) continue
      const shock = clamp((-sec - i * 0.024) / 0.57, 0, 1)
      if (sec > 0) {
        paths.ring(pos, 1.95, 0.175, violet, 0.98)
        paths.ring(pos, (1.95 * sec) / windowTime, 0.075, sand, 0.8)
        this.p.get('warnMark').put(pos.x, this.floor(pos) + 1.09, pos.z, 0, 0.93, 0.93, 0.92)
      } else if (shock > 0 && shock < 1) {
        const age = 1 - shock
        paths.ring(pos, 0.64 + shock * 2.64, 0.29 * age, cream, age)
        this.lightning.put(pos.x, this.floor(pos) + 9, pos.z, a, 4.2, 18, (motion ? 1 : 0.43) * age)
      }
    }
    if (motion)
      for (let i = 0; i < (this.p.compact ? 32 : 84); i++) {
        const p = inArena(q, 9 * Math.sin(i * 12.81), 9 * Math.cos(i * 2.21))
        const h = 1 - ((t * 1.47 + i * 0.62) % 1)
        this.shower.put(p.x + 1.5 * h, this.floor(p) + h * 9, p.z, 0, 0.69, 1.17, 0.68)
      }
  }
  private lane(q: Rush, t: number, motion: boolean) {
    const { paths } = this
    const sec = q.left - recovery
    const opacity = sec >= 0 ? 0.86 + 0.13 * Math.sin(t * 6) : q.left / recovery
    for (const side of [-1, 1]) {
      const edge = opening(q, side)
      const start = inArena(q, edge, 13),
        end = inArena(q, edge, -5)
      paths.strip(start, end, -side * 0.133, edge - side * road, copper, 0.126 * opacity)
      paths.strip(start, end, 0, -side * 0.145, copper, 0.94 * opacity)
      paths.strip(start, end, -side * 0.145, -side * 0.219, sand, 0.95 * opacity)
      for (let z = 11.5 - ((t * 5) % 3.3); z > -5; z -= 3.3) {
        const x = edge + side * 1.06
        const tip = inArena(q, x, z)
        for (const dir of [-1, 1])
          paths.strip(tip, inArena(q, x + dir * 0.46, z + 0.51), -0.061, 0.061, sand, opacity)
      }
    }
    if (motion)
      for (let i = 0; i < (this.p.compact ? 11 : 22); i++) {
        const x = 10 * Math.cos(i * 2.39)
        if (Math.abs(x - gap(q)) < 3.2) continue
        const age = (t * 1.48 + i * 0.613) % 1
        const pos = inArena(q, x, sec * 12.4 + age * 7.9 + 0.48)
        const size = 1.06 + age * 3.38
        this.p
          .get('scuffWild')
          .put(pos.x, this.floor(pos) + age * 0.97, pos.z, i, size * 1.5, size, 0.74 * (1 - age))
      }
  }
  frame(s: Savanna, t: number, motion: boolean, yaw: number) {
    const { paths } = this,
      q = s.eco!.rush!,
      goal = rushGoal(s)!,
      p = s.animals[0]
    if (q.storm) this.thunder(q, goal, t, motion)
    else this.lane(q, t, motion)
    const d = dist(p, goal),
      safe = d <= safeRadius
    paths.ring(goal, safeRadius, 0.197, mint)
    paths.ring(goal, safeRadius + 0.21, 0.068, cream, 0.9)
    const fraction = clamp((q.left - recovery) / windowTime, 0, 1)
    if (fraction > 0) paths.ring(goal, safeRadius - 0.233, 0.161, cream, 0.94, Math.PI * (1 - fraction))
    const height = this.floor(goal)
    if (!safe) this.beacon.put(goal.x, height + 1.95 + 0.131 * Math.sin(t * 5), goal.z, 0, 1.57, 1.46, 0.98)
    this.glow.put(goal.x, height + 0.83, goal.z, 0, 3.96, 1.76, safe ? 0.28 : 0.62)
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7 + t * 0.58
      const edge = { x: goal.x + Math.sin(a) * safeRadius, z: goal.z + Math.cos(a) * safeRadius }
      this.glow.put(edge.x, this.floor(edge) + 0.59, edge.z, 0, 0.32, 1.31, 0.95)
    }
    if (d > 3.15) {
      // A short pointer by the lead animal also works if the goal lies outside
      // the portrait camera's frustum or the player changes the camera angle.
      const vx = (goal.x - p.x) / d,
        vz = (goal.z - p.z) / d
      const tip = { x: p.x + vx * 1.95, z: p.z + vz * 1.95 }
      this.beacon.put(tip.x, this.floor(tip) + 1.47, tip.z, Math.atan2(vx, vz) + yaw, 1.08, 1.03, 0.96)
      for (const dir of [-1, 1]) {
        const wing = { x: tip.x - 0.57 * vx + 0.46 * dir * vz, z: tip.z - 0.57 * vz - 0.46 * dir * vx }
        paths.strip(tip, wing, -0.108, 0.108, mint, 1)
      }
    }
  }
}
