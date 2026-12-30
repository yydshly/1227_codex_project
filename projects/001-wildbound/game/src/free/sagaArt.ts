import { stopAt } from './territory'
import { Color, type PerspectiveCamera } from 'three'
import { clamp, ease } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import type { Paths } from './actorsFx'
import type { Landscape } from './terrain'
import { dist, facing, type Animal, type Point, type Savanna } from './model'
import { approach, deep, walkable } from './range'
import { obstacles } from './sceneryObstacles'

const amber = new Color('#ffb128'),
  ivory = new Color('#fffbc1')
const { PI, sin, cos } = Math

export function visitor(
  id: number,
  age: number,
  name: string,
  kind: Animal['kind'] = 'elephant',
  role: Animal['role'] = 'wild'
): Animal {
  return {
    id,
    age,
    name,
    kind,
    role,
    x: 0,
    z: 0,
    yaw: 0,
    hp: 100,
    bond: 0,
    action: 'idle',
    speed: 0,
    phase: 0,
    target: 0,
    timer: 0,
    mood: 0,
    aim: { x: 0, z: 0 },
    origin: { x: 0, z: 0 },
    cd: 0,
    trust: 0,
    group: 0,
  }
}

// Select places in world space once on approach, then again when the family
// stops to listen. Orbiting the camera does not move the elephants.
function stage(s: Savanna, cam: PerspectiveCamera, previous?: Point) {
  const p = s.animals[0],
    yaw = -cam.rotation.y
  const portrait = cam.aspect < 1
  const place = (right: number, ahead: number) => ({
    x: p.x + cos(yaw) * right + sin(yaw) * ahead,
    z: p.z + sin(yaw) * right - cos(yaw) * ahead,
  })
  const nearby = obstacles.filter((o) => dist(o, p) < o.r + 11)
  function cost(pos: Point, r: number) {
    let n = deep(pos) ? 100 : 0
    for (const o of nearby) n += Math.max(0, o.r + r - dist(pos, o)) * 18
    for (const a of s.animals) if (a.kind !== 'egret') n += Math.max(0, r + 0.89 - dist(a, pos)) * 4
    return n
  }
  let best = Infinity,
    marks!: { mother: Point; calf: Point; greet: Point }
  for (const side of [-1, 1]) {
    for (const offset of [0, 1.68, -1.39, 3.2]) {
      const x = side * (portrait ? 2.18 : 4.41),
        z = (portrait ? 6.4 : 5.79) + offset
      const mother = place(x, z)
      const calf = place(x - side * (portrait ? 2.65 : 2.82), z + 0.54)
      const greet = place(side * (portrait ? 1.23 : 1.86), 2.06)
      const n =
        cost(mother, 1.61) +
        cost(calf, 1.03) +
        cost(greet, 0.94) +
        Math.abs(offset) * 0.48 +
        (previous ? dist(previous, mother) * 0.74 : 0)
      if (n < best) {
        best = n
        marks = { mother: walkable(p, mother), calf: walkable(p, calf), greet: walkable(p, greet) }
      }
    }
  }
  return marks
}

// Two independent render actors, never prey, escort targets or save entries.
export class FamilyVisit {
  private mother = visitor(-41, 1, '豆芽')
  private calf = visitor(-42, 0.12, '小象')
  private last = -1
  private marks?: ReturnType<typeof stage>
  private site?: Point
  private beat = ''
  constructor(
    private p: PoolSet,
    private land: Landscape
  ) {}
  frame(s: Savanna, cam: PerspectiveCamera, motion: boolean, draw: (a: Animal, call: boolean) => void) {
    const e = s.eco!,
      b = e.saga!,
      player = s.animals[0]
    const end = e.step === 3,
      age = s.t - e.started
    const site = stopAt(s, end ? 2 : e.step)
    if (!site || dist(player, site) > site.r + 6.5 || (end && age >= 20) || e.rush) return
    const beat = end ? 'reunion' : b.phase
    const dt = s.t - this.last,
      cut = this.site !== site || dt < 0 || dt > 0.72
    if (!this.marks || cut || this.beat !== beat) {
      this.marks = stage(s, cam, cut ? undefined : this.mother)
      this.beat = beat
      this.site = site
    }
    this.last = s.t
    const { mother, calf, marks } = this
    const u = end ? ease(clamp((age - 0.46) / 2.76, 0, 1)) : 0
    const spot = {
      x: marks.calf.x + (marks.greet.x - marks.calf.x) * u,
      z: marks.calf.z + (marks.greet.z - marks.calf.z) * u,
    }
    function move(a: Animal, to: Point, look: Point, speed: number) {
      if (cut) {
        a.x = to.x
        a.z = to.z
        a.yaw = facing(a, look)
        a.speed = 0
      } else if (dt > 0) {
        if (dist(a, to) > 0.001) {
          approach(a, to, speed, dt)
          a.phase = (a.phase + dt * a.speed * (a.age < 1 ? 4.6 : 2.76)) % (2 * PI)
        } else {
          a.speed = 0
          const turn = facing(a, look) - a.yaw
          a.yaw += Math.atan2(sin(turn), cos(turn)) * Math.min(1, dt * 4.8)
        }
      }
      a.action = a.speed > 0.15 ? 'walk' : 'idle'
    }
    move(calf, spot, player, 3.03)
    move(mother, marks.mother, end && age > 1 ? calf : player, 2.67)
    const call = b.phase === 'echo' && b.left <= 1.55
    draw(mother, call || (end && age < 0.94))
    draw(calf, end && age > 3.11 && age < 3.97)
    const t = motion ? s.t : 0
    const ground = this.land.height(mother.x, mother.z)
    for (let i = 0; i < (call ? 9 : 4); i++) {
      const a = t * 1.25 + i * 2.399,
        r = 1.26 + 0.35 * sin(i * 2.36)
      const d = 0.277 + 0.12 * cos(a * 1.97)
      this.p
        .get('callSpark')
        .put(
          mother.x + r * cos(a),
          ground + 2.61 + 0.47 * sin(a * 1.67),
          mother.z + r * sin(a),
          a,
          d,
          d,
          0.84
        )
    }
    if (end && age > 2.67 && age < 6.85) {
      const t = (age - 2.67) / 4.18
      this.p
        .get('bond')
        .put(calf.x, this.land.height(calf.x, calf.z) + 1.84 + 0.67 * t, calf.z, 0, 0.96, 1.01, sin(t * PI))
    }
  }
}

export class Hoofprints {
  private mark
  private ground
  constructor(
    private p: PoolSet,
    private land: Landscape
  ) {
    const print = `
      vec2 foot=vec2(abs(q.x)-.316+.117*q.y,q.y-.125);
      float toe=length(foot*vec2(3.89+1.68*foot.y,1.77));
      float heel=length((vec2(abs(q.x),q.y)-vec2(.48,-.617))*vec2(6.4,7.3));
      float d=min(heel,toe);
      float gold=1.-smoothstep(.87,1.06,d);
      ink=mix(vec3(.182,.049,.006),vec3(1.,.75,.208),gold);
      opacity=1.-smoothstep(1.18,1.44,d);
    `
    this.mark = brush(p, 'trail-guide', 1, print, { order: 9 })
    this.ground = brush(p, 'trail-prints', 4, print, { layer: 'horizontal', order: 7 })
  }
  frame(s: Savanna, target: Point, t: number, paths: Paths) {
    const floor = (p: Point) => this.land.water(p.x, p.z) ?? this.land.height(p.x, p.z)
    paths.ring(target, 2.2, 0.171, amber)
    paths.ring(target, 2.39, 0.057, ivory, 0.97)
    const u = (t % 1.27) / 1.27
    paths.ring(target, 1.63 + u * 0.51, 0.076, ivory, 1 - u)
    const yaw = facing(stopAt(s, s.eco!.step)!, target)
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 0.34 : -0.34,
        step = (i - 1.5) * 0.86
      const p = {
        x: target.x + side * cos(yaw) + step * sin(yaw),
        z: target.z + side * sin(yaw) - step * cos(yaw),
      }
      this.ground.put(p.x, floor(p) + 0.123, p.z, PI - yaw, 0.79, 1.03, 0.98)
    }
    const y = floor(target)
    this.mark.put(target.x, y + 1.68 + 0.139 * sin(t * 3.65), target.z, 0.15, 1.24, 1.37, 1)
    for (let i = 0; i < 7; i++) {
      const a = t * 0.78 + i * 2.399
      this.p
        .get('callSpark')
        .put(
          target.x + 1.6 * cos(a),
          y + 0.65 + 0.54 * sin(t * 1.35 + i),
          target.z + 1.6 * sin(a),
          a,
          0.4,
          0.53,
          0.92
        )
    }
  }
}
