import * as T from 'three'
import { clamp } from '../core/math'
import { child, dist, herd, type Animal } from './model'
import { visitor } from './sagaArt'
import { fx } from './range'
import { smooth, river } from './river'
import { end, junction, landing, reeds, type Crossing } from './crossing'
import type { Landscape } from './terrain'
import type { Paths } from './actorsFx'

const milk = new T.Color('#fff9dc'),
  aqua = new T.Color('#b6ebe2')
const mix = (a: number, b: number, f: number) => a + (b - a) * f
const { sin, cos, PI } = Math
export type Guest = Animal & { lift?: number }
export class CrossingShot {
  private firstPos: T.Vector3
  private firstRot: T.Quaternion
  private firstFov: number
  private flock = Array.from({ length: 8 }, (_, i) => visitor(-610 - i, 1, '白鹭', 'egret') as Guest)
  private rivals = Array.from({ length: 4 }, (_, i) =>
    visitor(-632 - i, i === 2 ? 0.36 : 1, '水牛', 'buffalo')
  )
  private croc = visitor(-625, 1, '尼罗鳄', 'croc', 'hunter')
  private previous = -1
  private extras: Animal[] = []
  private origin: Animal[]
  private finish: Animal[]
  private spot = new T.Vector3()
  private turn = new T.Quaternion()
  constructor(
    readonly clip: Crossing,
    cam: T.PerspectiveCamera
  ) {
    this.firstPos = cam.position.clone()
    this.firstRot = cam.quaternion.clone()
    this.firstFov = cam.fov
    this.origin = herd(clip.source)
    this.finish = herd(clip.after)
  }
  private waterline = 0
  private reach = 0
  prepare() {
    const f = this.clip,
      s = f.scene,
      p = f.time,
      dir = f.direction,
      dt = clamp(f.elapsed - this.previous, 0, 0.1)
    this.previous = f.elapsed
    s.t = f.source.t + f.elapsed
    this.extras.length = 0
    s.effects = s.effects.filter((e) => e.start + e.life > s.t)
    const u = smooth((p - reeds) / (junction - reeds)),
      v = smooth((p - junction) / (landing - junction))
    const b = p < reeds,
      h = smooth(p / reeds),
      tail = smooth((p - landing) / (end - landing))
    const surge = f.event === 'surge'
    const curve = (surge ? 1.25 : 1) * (f.answer === 0 ? -4.5 : 1.8) * smooth(v / 0.12)
    const detour = curve * sin(v * PI)
    const z = 11
    this.waterline =
      (f.rain ? 0.47 : f.dry ? -0.14 : 0.13) + (surge ? u * 0.61 : 0) + 0.023 * sin(f.elapsed * 2.2)
    if (f.middle) {
      s.delta!.flood = this.waterline
      s.delta!.clock = f.elapsed
    }
    this.reach = river(z) + dir * (-10.4 + 7.75 * u + 11.2 * v)
    const k = child(s)!
    herd(s).forEach((a, i) => {
      const start = this.origin[i],
        finish = this.finish[i]
      const kid = a === k
      const offset = i === 0 ? 0 : kid ? 1.88 : 3.75 + Math.floor((i - 1) / 2) * 2.21
      const width = i === 0 ? 0 : kid ? 1.96 : (i % 2 ? 1 : -1) * (1.26 + 0.43 * i)
      const before = { x: a.x, z: a.z }
      let yaw = (dir * PI) / 2
      if (b) {
        const far = dist(this.origin[0], start) > 13
        const line = this.origin[0].x + dir * (h * 2.1 - offset)
        a.x = far ? line : mix(start.x, line, h)
        a.z = mix(far ? this.origin[0].z + width : start.z, this.origin[0].z + width, h)
        yaw = mix(start.yaw, start.yaw + Math.atan2(sin(yaw - start.yaw), cos(yaw - start.yaw)), h)
      } else if (f.middle) {
        const gather = f.event === 'clan' ? smooth(v / 0.15) * (1 - smooth((v - 0.6) / 0.4)) : 0
        const stagger = i === 0 ? 0 : 0.35 * sin(i * 3.45 + u * 3 + v * 3)
        a.x = this.reach - dir * (offset * (1 - gather * 0.34) + stagger)
        a.z = z + width * (1 - gather * 0.33) + detour + 0.15 * sin(i * 3 + p * 2.5)
        yaw = Math.atan2(dir * 11.2, curve * PI * cos(v * PI))
        if (f.event === 'calf') {
          // The current carries the calf along the channel. Reunite before crossing the far bank.
          const swim = smooth(v / 0.34),
            onward = smooth((v - 0.31) / 0.69)
          const lostX = river(z + 4.5) - dir * 0.95
          const meetX = f.answer === 0 ? lostX + dir * 1.3 : river(z) + dir * 1.85
          const meetZ = f.answer === 0 ? z + 3.18 : z
          const startX = river(z) - dir * (10.4 + offset)
          const haltX = kid ? lostX : river(z) + dir * (1.85 - offset)
          const haltZ = kid ? z + 4.5 : z + width
          a.x = mix(
            mix(mix(startX, haltX, u), meetX - dir * (kid ? 0.7 : offset), swim),
            river(z) + dir * (8.55 - offset),
            onward
          )
          a.z =
            mix(mix(mix(z + width, haltZ, u), meetZ + (kid ? 1.6 : width), swim), z + width, onward) +
            0.12 * sin(f.elapsed * 2.3 + i)
          const look = smooth((u - 0.7) / 0.3) * (1 - smooth((v - 0.21) / 0.19))
          if (!i) yaw = mix(yaw, -dir * 0.57, look)
          if (kid) yaw = mix(yaw, dir * 2.29, look)
        }
      } else {
        const far = dist(this.finish[0], finish) > 13
        a.x = finish.x - (far ? 0 : dir * 4.9 * (1 - tail))
        a.z = finish.z + (far ? 0 : (1 - tail) * (width + this.finish[0].z - finish.z + 1.3))
        yaw = mix(yaw, finish.yaw, tail)
      }
      const speed = dt > 0 ? Math.min(9, dist(before, a) / dt) : 0
      a.yaw = yaw
      a.speed = speed
      a.phase = (a.phase + dt * (speed * 1.84 + 1.13)) % (PI * 2)
      a.action = speed > 0.45 ? (speed > 6.8 ? 'run' : 'walk') : f.event === 'calf' && kid ? 'watch' : 'idle'
      if (
        f.motion &&
        speed > 0.8 &&
        Math.floor((s.t - dt) * 3 + i * 0.31) !== Math.floor(s.t * 3 + i * 0.31)
      ) {
        if (f.middle && Math.abs(a.x - river(a.z)) < 8.4) fx(s, a, 'splash', 0.74)
        else if (f.dry) fx(s, a, 'dust', 1.15)
      }
    })
    if (!f.middle) return
    const cx = river(z),
      now = f.elapsed
    if (f.event === 'croc') {
      const c = this.croc,
        attack = f.answer === 1
      c.x = cx + dir * (0.87 - 2.05 * v)
      c.z = z + 9 - u * 7.2 - (attack ? 6 : 1.8) * v
      c.yaw = Math.atan2(k.x - c.x, k.z - c.z)
      c.speed = 1.36 + 3 * v
      c.action = v > 0.08 && v < 0.72 ? 'pounce' : 'walk'
      c.phase = now * 3
      this.extras.push(c)
      if (f.motion && c.action === 'pounce' && Math.floor((now - dt) * 6) !== Math.floor(now * 6))
        fx(s, c, 'splash', 0.73)
    }
    if (f.event === 'clan')
      this.rivals.forEach((a, i) => {
        a.x = cx + dir * (5.68 + 1.25 * (i % 2) + v * 3.7)
        a.z = z - 5 + 2.73 * i + v * (i < 2 ? -1 : 1) * (f.answer === 0 ? 4.1 : 1.7)
        a.yaw = (-dir * PI) / 2 + v * (i < 2 ? -1.9 : 1.9)
        a.action = v > 0.02 ? 'walk' : 'warn'
        a.phase = now * 3 + i
        a.speed = v > 0.02 ? 1.9 : 0
        this.extras.push(a)
      })
    this.flock.forEach((a, i) => {
      const fly = Math.max(0, p - reeds - 0.17 * i)
      a.x = cx + dir * (-5 + 1.14 * i + fly * 3.24)
      a.z = z - 4 + 1.15 * i + fly * (i % 2 ? 1.5 : -2.42)
      a.lift = f.motion ? Math.max(0, fly * 1.72 + 0.11 * sin(5 * fly + i)) : 0
      a.yaw = dir * (1.7 + 0.43 * cos(i))
      a.speed = 2.1
      a.action = 'walk'
      a.phase = now * 7 + i
      if (f.motion && fly > 0 && fly < 4.1) this.extras.push(a)
    })
  }
  cast(draw: (a: Animal) => void) {
    for (const a of herd(this.clip.scene)) draw(a)
    for (const a of this.extras) draw(a)
  }
  camera(cam: T.PerspectiveCamera, land: Landscape) {
    const f = this.clip,
      p = f.time,
      a = f.scene.animals[0],
      dir = f.direction
    const width = clamp(1 / cam.aspect, 1, 1.85)
    const u = smooth((p - reeds) / (junction - reeds)),
      v = smooth((p - junction) / (landing - junction))
    const y = land.water(a.x, a.z) ?? land.height(a.x, a.z)
    const first = p < reeds,
      arrival = p >= landing
    const alpha = !f.motion
      ? f.middle
        ? 1
        : 0
      : first
        ? smooth(p / 1.56)
        : arrival
          ? 1 - smooth((p - landing) / (end - landing - 0.15))
          : 1
    const pos = first ? this.firstPos : cam.position.clone()
    this.turn.copy(first ? this.firstRot : cam.quaternion)
    const fov = first ? this.firstFov : cam.fov
    const cx = f.middle ? river(11) : a.x
    const focusX = first
      ? a.x
      : arrival
        ? a.x - dir
        : mix(a.x, cx - dir * (f.event === 'calf' ? 0 : 1.6), u * (1 - v))
    const focusZ = f.middle ? (f.event === 'calf' ? 13 : 11.7 + (a.z - 11) * 0.74) : a.z
    const height = f.middle ? y + 0.21 + u * 0.65 : y + 1.23
    const angle = !f.motion ? 0.12 : first ? -0.81 : f.middle ? -0.96 + u * 1.08 + v * 0.54 : -0.67
    const span =
      (first ? 12.3 : f.middle ? 10.9 + (f.event === 'clan' || f.event === 'calf' ? 3 : 0) : 13.6) * width
    const x = focusX + dir * span * sin(angle),
      z = focusZ + span * cos(angle)
    const rise = first ? 4.21 : f.middle ? 2.26 + u * 2.15 + v * 1.55 : 3.37
    cam.position.set(x, Math.max(y + rise * width, land.height(x, z) + 1.3), z)
    this.spot.set(focusX, height, focusZ)
    cam.lookAt(this.spot)
    cam.position.lerp(pos, 1 - alpha)
    cam.quaternion.slerp(this.turn, 1 - alpha)
    cam.fov = mix(fov, cam.aspect < 1 ? 55 : 46, alpha)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  marks(paths: Paths) {
    const f = this.clip
    if (!f.middle) return
    for (const a of herd(f.scene)) {
      if (Math.abs(a.x - river(a.z)) > 8.36) continue
      const phase = f.motion ? (f.elapsed * 1.32 + a.id * 0.51) % 1 : 0
      paths.ring(a, 0.46 + phase * 1.35, 0.032, milk, 0.44 * (1 - phase), 0.42)
    }
    if (f.event === 'croc') {
      for (let j = 0; j < 7; j++) {
        const u = f.motion ? (j * 0.36 + f.elapsed * 1.2) % 1 : 0
        paths.ring(
          { x: this.croc.x + 0.65 * cos(j * 4), z: this.croc.z + 0.68 * sin(j * 4) },
          0.08 + u * 0.32,
          0.044,
          milk,
          0.9 * (1 - u)
        )
      }
    }
    if (f.event === 'surge') {
      for (let i = 0; i < 36; i++) {
        const z = 4 + ((i * 2.63 + (f.motion ? f.elapsed * 3.7 : 0)) % 12),
          x = river(z) + sin(i * 12) * 5
        paths.strip({ x, z }, { x: x + 0.19, z: z + 1.25 }, -0.064, 0.064, i % 2 ? aqua : milk, 0.54)
      }
    }
  }
}
