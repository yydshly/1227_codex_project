import * as T from 'three'
import type { Action, Arena } from '../core/action'
import { clamp, damp, ease } from '../core/math'
import type { Run } from '../core/run'
import { species } from '../data'
import { body, memberScale } from './family'
import type { PoolSet } from './pool'
import type { Land } from './land'
import { arenaProps } from './actionProps'

const fieldRadius = 9
const radii = { grab: 1.8, block: 1.75, dash: 2.55, centre: 1.72 }
export function fieldY(r: Run) {
  return r.planes ? r.y - 0.13 : 0.31
}

// A level patch keeps the controls, the hunter's track and the circle in
// the same plane. The outer bank dips below the original terrain.
function clearing(p: PoolSet, land: Land, r: Run) {
  const [base, sun] = {
    savanna: ['#ac5d28', '#e4a956'],
    tundra: ['#608db8', '#ceeff2'],
    ocean: ['#053855', '#138998'],
    sky: ['#584e86', '#cc91a1'],
    ancient: ['#665329', '#a88940'],
  }[r.world.id]
  const material = new T.ShaderMaterial({
    uniforms: {
      paper: { value: land.paper },
      base: { value: new T.Color(base) },
      light: { value: new T.Color(sun) },
      moon: p.light.moon,
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 q;
      void main(){
        vec3 v=position;
        q=v.xz/10.7;
        v.y-=smoothstep(.86,1.,length(q))*.673;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      uniform sampler2D paper;
      uniform vec3 base,light;
      uniform float moon;
      varying vec2 q;
      void main(){
        vec4 paint=texture2D(paper,q*.48);
        vec4 flecks=texture2D(paper,q*2.);
        float d=length(q);
        float grain=.45*paint.r+.23*paint.g+.26*paint.b+.06*flecks.b;
        float rut=abs(d-.71+.029*paint.a);
        float wash=smoothstep(.204,.773,grain)*.72+(1.-d)*.26-smoothstep(.67,.93,d)*.23;
        wash+=.133*(1.-smoothstep(.021,.074,rut));
        vec3 color=mix(base,light,clamp(wash,.0,1.));
        color*=mix(vec3(1.),vec3(.49,.64,.9),moon*.68);
        float alpha=1.-smoothstep(.862,.997,d+.041*(paint.b-.5));
        gl_FragColor=vec4(color,alpha*${r.planes ? '.49' : '1.'});
        #include <colorspace_fragment>
      }`,
  })
  material.forceSinglePass = true
  const floor = p.add('clearing', new T.RingGeometry(0.001, 10.7, 96, 10).rotateX(-Math.PI / 2), 1, material)
  floor.mesh.renderOrder = -4
}

export class HuntingGround {
  private latest?: Arena
  private last = 0
  private heading = 0
  private phase = 0
  private childTurn = 0
  private taken = new Set<number>()
  private bursts: { x: number; z: number; start: number; hit: boolean }[] = []
  private flash = 0
  private recoil = 0
  private threatened = false
  private y = 0
  private clock = 0
  constructor(
    private r: Run,
    private action: Action,
    private land: Land,
    private p: PoolSet
  ) {}
  camera(cam: T.PerspectiveCamera, a: Arena, top?: number, bottom?: number) {
    const portrait = cam.aspect < 1
    top = top ?? (portrait ? 0.18 : 0.14)
    bottom = bottom ?? (portrait ? 0.25 : 0.2)
    const available = Math.max(0.36, 1 - top - bottom)
    const angle = portrait ? 1.096 : 0.764
    const distance = portrait ? 38 : 33
    const rise = Math.sin(angle),
      back = Math.cos(angle)
    const radius = fieldRadius + 0.89
    const nearScale = distance / (distance - radius * back)
    const width = (radius * 1.109) / cam.aspect
    const height = (radius * rise * nearScale + 0.117) / available
    cam.fov = (Math.atan(Math.max(width, height) / distance) * 360) / Math.PI
    this.y = fieldY(this.r)
    this.clock = a.duration - a.time
    cam.position.set(0, this.y + distance * rise, -this.r.s + distance * back)
    cam.lookAt(0, this.y, -this.r.s)
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[9] = top - bottom - 0.044
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
    if (this.latest !== a) {
      this.latest = a
      this.heading = this.phase = this.childTurn = this.flash = this.recoil = 0
      this.threatened = false
      this.last = this.clock
      this.bursts.length = 0
      this.taken.clear()
    }
  }
  private ring(ink: 'gold' | 'mint' | 'fire', x: number, z: number, r: number, amount = 1) {
    const d = (2 * r) / 0.914
    this.p.get('pulse-' + ink).put(x, this.y + 0.062, -this.r.s - z, 0, d, d, amount)
  }
  private actor(
    id: string,
    x: number,
    z: number,
    yaw: number,
    scale: number,
    phase: number,
    pace: number,
    nod: number,
    bank = 0,
    lift = 0,
    turn = 0,
    young = false,
    background = false
  ) {
    const { r, p } = this
    const high = r.planes ? 0.634 : 0
    const t = this.y + lift + high
    const face = Math.PI - yaw
    p.animal(
      id + (young ? '-calf' : ''),
      x,
      t,
      -r.s - z,
      face,
      scale,
      phase,
      pace,
      background ? 0.78 : young ? 1.47 : 1.323,
      bank,
      0,
      0,
      background && p.compact,
      background
        ? undefined
        : {
            body: body(r.world.id, id),
            nod,
            turn,
            fold: r.world.id === 'sky' ? 0.53 : 0.084,
            stage: young ? r.story?.stage : undefined,
          }
    )
    p.shadow.put(x + 0.094, this.y + 0.049, -r.s - z + 0.04, face, 0.81 * scale, 1, 1.323 * scale)
  }
  private waiting() {
    const { r, p } = this
    // A small part of the herd keeps watch on the far bank. Leave both
    // sides of the court free so a spawn at the rim is never obscured.
    const count = Math.min(6, Math.max(0, r.group.length - 2))
    for (let i = 0; i < count; i++) {
      const m = r.group[i + 2]
      const angle = (i - (count - 1) * 0.5) * (r.planes ? 0.32 : 0.26)
      const radius = 12.62 + 0.585 * Math.cos(i * 2.94)
      const x = Math.sin(angle) * radius,
        z = Math.cos(angle) * radius
      const y = r.planes ? 0.379 * Math.sin(i) : this.land.height(x, r.s + z) - this.y
      this.actor(
        m.type,
        x,
        z,
        Math.PI + angle,
        0.88 * memberScale(m, r.world.id),
        m.phase + this.clock * 1.41,
        0.079,
        0,
        0,
        y,
        0,
        false,
        true
      )
    }
    if (r.planes) return
    for (let i = 0; i < 48; i++) {
      if (i % 5 === 2) continue
      const a = i * 2.39
      const d = 10.79 + 0.473 * Math.cos(i * 4.31)
      const x = d * Math.sin(a),
        s = r.s + d * Math.cos(a)
      const h = 0.735 + 0.287 * Math.cos(i * 1.27)
      const y = this.land.height(x, s)
      const rock = i % 4 === 1
      p.get(rock ? 'rock1' : 'edge').put(x, y, -s, a, h, rock ? h * 0.382 : h, h * 0.73)
      if (!rock && i % 3 === 0) p.get('bloom1').put(x + 0.212, y, -s - 0.137, 1.37 * a, 1.011 * h)
    }
  }
  private supplies(a: Arena, motion: boolean) {
    const { p, r } = this
    for (let i = 0; i < a.pickups.length; i++) {
      const { x, z, taken } = a.pickups[i]
      if (taken) {
        if (!this.taken.has(i)) {
          this.taken.add(i)
          if (this.clock - this.last > 0) this.bursts.push({ x, z, start: this.clock, hit: false })
        }
        continue
      }
      const t = i * 1.791 + (motion ? this.clock : 0)
      const y = this.y + 0.651 + 0.124 * Math.sin(t * 2.492)
      this.ring('gold', x, z, radii.grab, 0.82)
      p.shadow.put(x, this.y + 0.04, -r.s - z, 0, 0.79, 1, 0.79)
      p.get('fruit').put(x, y, -r.s - z, 0.79 * t, 1.276)
      p.get('gold-bloom').put(x, y + 0.224, -r.s - z + 0.15, 0, 3.74, 3.74, 0.394)
      for (let j = 0; j < 3; j++) {
        const q = t * 1.53 + j * 2.094
        const rad = 0.073 + 0.052 * Math.cos(t * 4.27 + j)
        p.get('action-shard').put(
          x + Math.cos(q) * 0.827,
          y + 0.58 + 0.284 * Math.cos(q),
          -r.s - z + Math.sin(q) * 0.827,
          q,
          rad,
          rad * 2,
          rad
        )
      }
    }
  }
  private protect(a: Arena, motion: boolean, dt: number) {
    const { r, p, clock: t } = this
    const f = a.foe
    if (this.threatened && !f) this.recoil = 0.55
    this.threatened = !!f && !f.stun
    this.recoil = Math.max(0, this.recoil - dt)
    const shelter = r.group[1] ?? r.group[0]
    const young = shelter.id === 1 && shelter.young
    const size = clamp(memberScale(shelter, r.world.id, false, r) * 1.28, 0.696, 1.073)
    const panic = f ? 1 - clamp(Math.hypot(f.x, f.z) / 9, 0, 1) : 0
    const gaze = f ? Math.atan2(f.x, f.z) : Math.atan2(a.x, a.z)
    this.childTurn +=
      Math.atan2(Math.sin(gaze - this.childTurn), Math.cos(gaze - this.childTurn)) * Math.min(1, dt * 5.8)
    this.ring('gold', 0, 0, radii.centre)
    const kick = motion ? Math.sin((Math.PI * this.recoil) / 0.55) : 0
    if (this.recoil > 0) this.ring('fire', 0, 0, 1.24 + kick, this.recoil / 0.55)
    this.actor(
      shelter.type,
      0,
      0,
      this.childTurn,
      size,
      t * 2.47,
      0.062 + panic * 0.184,
      0.163 * panic + 0.201 * kick,
      0,
      0.267 * kick,
      Math.sin(t * 6.2) * 0.11 * panic,
      young
    )
    if (!f) return
    const d = Math.hypot(f.x, f.z)
    const yaw = Math.atan2(-f.x, -f.z)
    const returning = f.stun > 0
    if (returning && f.stun > this.flash) {
      this.bursts.push({ x: f.x, z: f.z, start: t, hit: true })
    }
    this.flash = f.stun
    if (!returning && d > 1) {
      const length = d - 0.942
      p.get('arena-path').put(
        -Math.sin(yaw) * (d - 0.5 * length),
        this.y + 0.061,
        -r.s + Math.cos(yaw) * (d - 0.5 * length),
        Math.PI - yaw,
        1.44,
        length,
        1
      )
    }
    this.ring('fire', f.x, f.z, 1.315, returning ? 0.323 : 0.94)
    const arc = returning ? Math.sin(Math.PI * clamp(f.stun / 0.56, 0, 1)) : 0
    const strike = motion ? arc : 0
    this.actor(
      this.action.hunter,
      f.x,
      f.z,
      yaw + 0.78 * strike,
      clamp(species[this.action.hunter].size * 1.086, 1.15, 1.476),
      t * 8.116,
      returning ? 0.238 : 0.926,
      -0.119 + 0.422 * strike,
      0.683 * strike,
      1.22 * strike
    )
  }
  private impact(motion: boolean) {
    const { r, p } = this
    for (const b of this.bursts) {
      const t = (this.clock - b.start) / 0.684
      if (t < 0 || t > 1) continue
      this.ring(b.hit ? 'mint' : 'gold', b.x, b.z, motion ? 0.57 + 2.397 * ease(t) : 1.47, 1 - t)
      if (motion)
        for (let i = 0; i < 14; i++) {
          const angle = i * 2.39
          const distance = t * (b.hit ? 2.6 : 1.67) * (0.72 + 0.284 * Math.cos(i * 8.15))
          const size = (1 - t) * 0.121
          const h = 0.421 + (4 * t - 4 * t * t) * (1.369 + 0.38 * Math.sin(i * 3.87))
          p.get('action-shard').put(
            b.x + distance * Math.cos(angle),
            this.y + h,
            -r.s - b.z + distance * Math.sin(angle),
            angle + t * 3,
            size,
            size * 1.93,
            size,
            0.421 * angle
          )
        }
    }
  }
  draw(a: Arena, motion: boolean) {
    const { r, p } = this
    if (!p.all.has('clearing')) {
      clearing(p, this.land, r)
      arenaProps(p, r.world.id)
    }
    p.get('clearing').put(0, this.y, -r.s)
    p.get('arena-edge').put(0, this.y + 0.037, -r.s, 0, 20, 20, 1)
    this.waiting()
    const dt = clamp(this.clock - this.last, 0, 0.31)
    if (a.kind === 'gather') this.supplies(a, motion)
    else this.protect(a, motion, dt)
    this.impact(motion)
    this.last = this.clock
    const speed = Math.hypot(a.dx, a.dz)
    const press = a.dash > 0
    const previous = this.heading
    if (speed > 0.16) {
      const target = Math.atan2(a.dx, a.dz)
      const diff = Math.atan2(Math.sin(target - previous), Math.cos(target - previous))
      this.heading = press ? previous + diff : damp(previous, previous + diff, 16, dt)
    }
    this.phase += dt * (1.32 + Math.min(12.6, speed * 1.56))
    const ready = this.action.cooldown <= 0
    const canBlock = a.kind !== 'defend' || Math.hypot(a.x, a.z) > radii.centre
    this.ring('mint', a.x, a.z, press ? radii.dash : radii.block, ready || press ? 1 : 0.634)
    const dx = Math.sin(this.heading),
      dz = Math.cos(this.heading)
    const reach = press ? 2.28 : 1.804
    p.get('jump-indicator').put(
      a.x + dx * reach,
      this.y + 0.112,
      -r.s - a.z - dz * reach,
      -this.heading,
      1.6,
      1.479,
      canBlock ? 1 : 0.531
    )
    const lead = r.group[0]
    const size = clamp(memberScale(lead, r.world.id, true), 1.061, r.planes ? 1.106 : 1.417)
    const lean = motion ? clamp((previous - this.heading) * 0.447, -0.32, 0.32) : 0
    this.actor(
      lead.type,
      a.x,
      a.z,
      this.heading,
      size,
      this.phase,
      clamp(0.096 + speed * 0.127, 0.094, 1.529),
      press ? -0.319 : -0.061,
      r.planes ? lean : lean * 0.24,
      0,
      lean
    )
    if (press && motion) {
      for (const k of [-1, 1]) {
        const x = a.x - dx * 1.72 + k * dz * 0.67
        const z = a.z - dz * 1.72 - k * dx * 0.67
        p.get('arena-speed').put(x, this.y + 0.51, -r.s - z, -this.heading, 0.51, 4.016, 0.932)
      }
      p.get('scuff').put(a.x - dx, this.y + 0.34, -r.s - a.z + dz, 0, 2.51, 2.51, 0.719)
    }
  }
}
