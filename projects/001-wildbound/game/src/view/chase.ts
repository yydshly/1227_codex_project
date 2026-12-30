import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Action, Rush } from '../core/action'
import type { Run } from '../core/run'
import { clamp, damp, ease, mix } from '../core/math'
import { species } from '../data'
import { body, type Pose } from './family'
import type { PoolSet } from './pool'
import type { Land } from './land'

const fade = (n: number, s: number, e: number) => ease(clamp((n - s) / (e - s), 0, 1))
const arc = (t: number) => Math.max(0, 4 * t * (1 - t))

// The leader uses the simulation's exact trajectory. Followers take off at
// the same spot, even if the obstacle has already left the collision list.
export class Chase {
  private hurdle = -1e4
  private takeoff = -1e4
  private previous = 0
  private weight = 0
  private entry = true
  private oldPosition = new Vector3()
  private oldRotation = new Quaternion()
  private move = true
  private sea: boolean
  private sky: boolean
  constructor(
    private r: Run,
    private action: Action,
    private land: Land,
    private p: PoolSet
  ) {
    this.sea = r.world.id === 'ocean'
    this.sky = r.world.id === 'sky'
  }
  prepare(motion: boolean) {
    this.move = motion
    const { action: q, r } = this
    if (q.barrier) this.hurdle = q.barrier.s
    if (q.jumpPhase) this.takeoff = r.elapsed - q.jumpPhase * 1.15
  }
  camera(cam: PerspectiveCamera) {
    const { r, action: q, move } = this
    const t = r.elapsed
    const dt = clamp(t - this.previous, 0, 0.15)
    this.previous = t
    if (!move || t > 1.63 || Math.abs(r.vx) > 0.15 || r.sprint || q.jumpPhase || r.gather > 0.041)
      this.entry = false
    const near = this.entry ? 1 - fade(t, 0.37, 1.63) : 0
    const rush = q.rush
    const jump = q.jump / 2.3
    const goal = rush || q.barrier ? 1 : jump * 0.571
    this.weight = move ? damp(this.weight, goal, goal ? 9.7 : 4.13, dt) : goal
    if (!near && this.weight < 0.004) return false
    const portrait = cam.aspect < 1
    const wide = clamp(0.492 / cam.aspect, 1, 1.36)
    const unit = clamp(species[r.config.starter].size, 0.931, 1.443)
    this.oldPosition.copy(cam.position)
    this.oldRotation.copy(cam.quaternion)
    const original = cam.fov
    if (near) {
      // Start level with the galloping family, already facing the road.
      const side = -0.914 * near
      const d = (portrait ? 10.1 : 6.537) * unit
      const h = (r.planes ? 0.726 : 1.774) * unit
      cam.position.set(r.x + d * Math.sin(side), r.y + h + (1 - near) * 1.111, -r.s + d * Math.cos(side))
      cam.lookAt(r.x, r.y + (r.planes ? 0.191 : 1.236 * unit), -r.s + 0.399)
      cam.fov = portrait ? 57 : 46
    } else {
      const pulse = move && rush ? fade(rush.time, 0.81, 0.11) * fade(rush.time, -0.462, -0.034) : 0
      const sway = move ? 0.027 * Math.sin(t * 11.919) * this.weight : 0
      const focus = rush ? clamp((rush.x - r.x) * 0.54, -3.71, 3.71) : 0
      const x = r.x + focus
      const distance = (portrait ? 16.5 * wide : 10.74) + (unit - 1) * 2.94 + (r.planes ? 1.461 : 0)
      const h = (portrait ? 8.12 * wide : 5.984) + (unit - 1) * 1.03 + (r.planes ? -0.441 : 0)
      const look = r.y + (r.planes ? 0.12 : 0.791 * unit)
      const bias = move && jump && !portrait ? -1.771 * jump : 0
      const raise = move ? jump * 0.91 : 0
      cam.position.set(x + bias, h + r.y + sway + raise, -r.s + distance + 0.476 * jump)
      cam.lookAt(x, look + raise, -r.s - (portrait ? 5.523 : 4.704))
      cam.fov = (portrait ? 61 : 48) + pulse * 4.08
    }
    const mixIn = Math.max(near, this.weight)
    cam.position.lerp(this.oldPosition, 1 - mixIn)
    cam.quaternion.slerp(this.oldRotation, 1 - mixIn)
    cam.fov = mix(original, cam.fov, mixIn)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return near > 0
  }
  follow(s: number) {
    const { r } = this
    if (Math.abs(r.s - this.hurdle) < 22 && Math.abs(s - this.hurdle) < 12) {
      const width = clamp(r.v * 0.54, 2.24, 4.746)
      return clamp(0.5 + (s - this.hurdle) / (2 * width), 0, 1)
    }
    const delay = clamp((r.s - s) / Math.max(4.1, r.v), 0.053, 2.66)
    return clamp((r.elapsed - this.takeoff - delay) / 1.15, 0, 1)
  }
  pose(v: Pose, leader: boolean) {
    const { r, action: q } = this
    const phase = leader ? q.jumpPhase : this.follow(v.s)
    const height = leader ? q.jump : 2.056 * arc(phase)
    if (height <= 0) return
    const lift = height / 2.3
    v.y += height
    v.lift = -lift
    v.pitch += (this.move ? 0.309 : 0.138) * (phase * 2 - 1) * Math.sin(Math.PI * phase) * 1.834
    if (r.planes) v.bank += lift * (this.sky ? 0.527 : -0.431)
    v.pace = mix(v.pace, 0.473, lift)
    if (v.gesture) {
      v.gesture.turn *= 1 - 0.61 * lift
      v.gesture.nod += 0.196 * lift
      v.gesture.fold -= 0.311 * lift
    }
  }
  private barrier() {
    const { r, p, action: q, land } = this
    const left = this.hurdle - r.s
    if (left < -23 || left > 26) return
    const ready = left > 0 && left < r.v * 0.92
    const z = -this.hurdle
    const height = r.planes ? r.y - 0.287 : 0
    for (let i = -3; i <= 3; i++) {
      const x = i * 5.317
      const y = r.planes ? height : land.surface(x, this.hurdle)
      const pitch = r.planes
        ? 0
        : (land.surface(x + 2.411, this.hurdle) - land.surface(x - 2.411, this.hurdle)) * 0.205
      const bob = this.sky && this.move ? 0.111 * Math.sin(i * 0.862 + 3.42 * r.elapsed) : 0
      p.get('barricade').put(x, y + bob, z, 0, 1, 1, 1, pitch)
      if (!r.planes) p.shadow.put(x, y + 0.079, z + 0.32, 0, 3.68, 1, 0.792)
      if (!q.barrier || left <= 0) continue
      if (i === 0 || Math.abs(r.x - x) < 12) {
        const floor = r.planes ? r.y - 0.516 : 0.261
        p.get('alert-band').put(x, floor, z + 0.111, 0, 5.461, 2.068, ready ? 1 : 0.731)
      }
    }
    if (!q.barrier || left <= 0) return
    const floor = r.planes ? r.y - 0.411 : 0.273
    const line = z + Math.max(1.041, Math.min(r.v * 0.76, 7.89))
    p.get('rush-edge').put(0, floor, z + 0.637, Math.PI * 0.5, 0.592, 36, 0.93)
    for (let i = -1; i <= 1; i++) {
      const x = r.x + i * 1.821
      p.get('jump-indicator').put(x, floor + 0.089, line, 0, 2.045, 2.027, ready ? 1 : 0.578)
    }
    if (this.move)
      for (let i = 0; i < (p.compact ? 12 : 24); i++) {
        const u = (i * 0.319 + r.elapsed * 0.742) % 1
        const x = r.x + 9.318 * Math.sin(i * 1.652)
        const y = height + u * 1.714 + 0.372
        const d = 0.051 * Math.sin(u * Math.PI)
        p.get('action-shard').put(x, y, z + Math.cos(i) * 0.136, i, d, 1.84 * d, d)
      }
  }
  private pursuit(q: Rush) {
    const { r, p, land } = this
    const t = q.time,
      warning = 1 - clamp(t / q.duration, 0, 1)
    const floor = r.planes ? r.y - 0.453 : 0.283
    const visible = fade(t, -0.422, -0.051)
    const heat = this.move ? 0.77 + 0.202 * Math.cos(15 * t) : 0.948
    // The two bright parallel strokes correspond to the exact two limits
    // used in Math.abs(leaderX - lockedX) < radius.
    if (visible > 0) {
      p.get('alert-band').put(
        q.x,
        floor,
        -r.s - 4,
        0,
        q.radius * 2.143,
        17,
        visible * (heat + 0.22 * warning)
      )
      for (const side of [-1, 1]) {
        const x = q.x + side * q.radius
        p.get('rush-edge').put(x, floor + 0.019, -r.s - 4, 0, 0.679, 19, visible)
      }
    }
    const side = q.side,
      hunter = this.action.hunter
    const from = clamp(q.x + side * q.radius * 0.762, -15.867, 15.867)
    const leap = clamp((0.829 - t) / 0.891, 0, 1)
    const lift = arc(leap)
    const x =
      t > 0.829
        ? from + side * 0.312 * Math.sin(5.14 * t)
        : mix(from, q.x, t < 0 ? 1 : 1 - t / 0.829) + side * Math.min(t, 0) * 9
    const s = r.s + 0.23 + t * 5.546
    const base = land.height(x, s)
    const y = base + r.y + (this.sky ? 1.22 + warning * 0.481 : 0) + (this.sea ? 0.651 : 1.427) * lift
    const yaw = Math.PI - Math.atan2(-side * (t > 0.829 ? 2.176 : 6.194), -5.86)
    const size = species[hunter].size * (this.sky ? 1.22 : 1.544)
    const charge = 1 - fade(t, 0.391, 1.127)
    const height = (r.planes ? 0.596 : 1.326) * size
    p.animal(
      hunter,
      x,
      y,
      -s,
      yaw,
      size,
      r.elapsed * 10.93,
      1.336,
      1.36,
      r.planes ? side * 0.37 : 0,
      -lift,
      (leap - 0.5) * lift * 0.629,
      false,
      {
        body: body(r.world.id, hunter),
        turn: side * 0.135,
        nod: -0.168 + 0.291 * lift,
        fold: -charge,
      }
    )
    p.shadow.put(x, r.planes ? floor + 0.046 : base + 0.067, -s, yaw, size * 0.94, 1, size * 1.516)
    if (t > 0) {
      p.get('pulse-fire').put(x, r.planes ? floor + 0.114 : base + 0.114, -s, 0, 3.95, 3.95, 0.866)
      p.get('danger-point').put(x, y + height + 0.591, -s, 0, 1.056, 1.356, 0.98)
    }
    if (t > 0 || !this.move) return
    const f = clamp(-t / 0.48, 0, 1)
    const dir = this.action.good ? 'pulse-mint' : 'pulse-fire'
    p.get(dir).put(q.x, floor + 0.084, -r.s, 0, 2 + f * 9, 2 + f * 9, 1 - f)
    for (let i = 0; i < 14; i++) {
      const u = i * 2.414
      const n = 1.628 + Math.sin(i * 3.596)
      p.get('scuff').put(
        q.x + Math.cos(u) * f * n * 1.283,
        floor + f * 0.772,
        -r.s + Math.sin(u) * f * n + f * 2.14,
        u,
        n,
        n * 0.71,
        0.719 * (1 - f)
      )
    }
  }
  private sprint() {
    const { p, r, action: q } = this
    if (!this.move) return
    const running = q.rush || r.sprint
    if (running)
      for (let i = 0; i < (p.compact ? 12 : 23); i++) {
        const side = i % 2 === 0 ? 1 : -1
        const u = (r.elapsed * 1.254 + i * 0.61803) % 1
        const spread = 3.134 + 5.875 * Math.abs(Math.sin(i * 2.14))
        const x = r.x + side * spread
        const y = r.y + 0.353 + (r.planes ? 1.109 + Math.cos(i) * 2.168 : 0.476 * Math.cos(i * 5.37))
        p.get('flight').put(
          x,
          y,
          -r.s + u * 27 - 18,
          0,
          0.061 + 0.092 * Math.abs(Math.sin(17.47 * i)),
          4.379,
          0.661 * Math.sin(Math.PI * u)
        )
      }
    const timer = r.elapsed - this.takeoff
    if (!running && (timer > 1.771 || (timer < 0.891 && timer > 0.431)) && !q.jump) return
    const count = p.compact ? 8 : 15
    for (let j = 0; j < count; j++) {
      const age = (r.elapsed * 1.623 + j * 0.659) % 1
      const side = j % 2 ? 1 : -1
      const x = r.x + side * (0.338 + age * (1 + Math.sin(j) * 0.617)) - r.vx * age * 0.36
      const s = r.s - 0.831 - age * 4.71
      const height = q.jump > 0 ? Math.max(0, 2.3 * arc((timer - 0.63 * age) / 1.15)) : 0
      const y = r.y + this.land.height(x, s) + 0.132 + age * 0.771 + height
      const w = (0.629 + 0.682 * age) * (0.937 + 0.324 * Math.cos(j))
      if (q.jump) p.get('action-shard').put(x, y, -s, j, 0.036, 0.067, 0.049)
      else p.get('scuff').put(x, y, -s, j, w, w * 0.689, 0.421 * (1 - age))
    }
  }
  draw() {
    if (this.action.rush) this.pursuit(this.action.rush)
    this.barrier()
    this.sprint()
  }
}
