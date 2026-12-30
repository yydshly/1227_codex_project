import * as T from 'three'
import type { Run } from '../core/run'
import type { Member } from '../core/flock'
import type { Item } from '../core/routes'
import type { Profile } from '../platform/save'
import { clamp, damp, mix, ease } from '../core/math'
import { stalking } from '../core/ecology'
import { species } from '../data'
import { styles } from '../data/rewards'
import { homePose, travellingPose, memberScale } from './family'
import { reunionApproach } from '../core/flock'
import { PoolSet, lights } from './pool'
import { currents, shoal, windProps } from './currents'
import { Land } from './land'
import { Sky } from './sky'
import { Weather } from './weather'
import { SunShadows } from './shadows'
import { Encounters } from './encounters'
import { HuntingGround, fieldY } from './arena'
import { chaseProps } from './actionProps'
import { Chase } from './chase'

export class Panorama {
  cam = new T.PerspectiveCamera(46, 1, 0.2, 360)
  scene = new T.Scene()
  lights = lights()
  sun = new SunShadows(this.lights)
  pools = new PoolSet(this.scene, this.lights)
  land: Land
  sky: Sky
  weather: Weather
  encounters?: Encounters
  private field?: HuntingGround
  private chase?: Chase
  private span = 0
  private camX = 0
  private focus = 0
  private fov = 46
  private side = 0
  private lastTime = 0
  outro = 0
  lens = 0
  orbit = 0
  altitude = 0
  inPhoto = false
  private pt = new T.Vector3()
  width = 0
  height = 0
  constructor(
    public render: T.WebGLRenderer,
    public r: Run,
    public profile: Profile
  ) {
    this.land = new Land(r, this.pools)
    this.weather = new Weather(this.pools, r, this.land)
    this.sky = new Sky(this.scene, r, this.lights)
    if (r.story) this.encounters = new Encounters(r, r.story, this.land, this.pools)
    if (r.action) {
      this.field = new HuntingGround(r, r.action, this.land, this.pools)
      this.chase = new Chase(r, r.action, this.land, this.pools)
      chaseProps(this.pools, r.world.id)
    }
    const ring = new T.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2)
    for (const [id, color] of Object.entries({
      halo: '#ffeb98',
      ring: '#fff5da',
      warn: '#f96038',
      safe: '#95fff1',
      foodGlow: '#ceff7d',
    })) {
      this.pools.add(
        id,
        ring.clone(),
        70,
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: id === 'halo' ? 0.99 : 0.71,
          side: T.DoubleSide,
          depthWrite: false,
        })
      )
    }
    const skin = styles.find((x) => x.id === profile.skin) ?? styles[0]
    const material = this.pools.get('halo').mesh.material as T.MeshBasicMaterial
    material.color.set(skin.color)
    this.pools.add(
      'print',
      ring.clone(),
      40,
      new T.MeshBasicMaterial({ color: skin.color, transparent: true, opacity: 0.68, depthWrite: false })
    )
    ring.dispose()
    this.pools.add('firefly', new T.OctahedronGeometry(1), 18, new T.MeshBasicMaterial({ color: '#ffef99' }))
  }
  project(x: number, y: number, s: number) {
    const p = this.pt.set(x, y, -s).project(this.cam)
    return { x: (p.x + 1) * 0.5 * this.width, y: (1 - p.y) * 0.5 * this.height, clip: p.z > 1 || p.z < 0 }
  }
  arenaTop?: number
  arenaBottom?: number
  arenaPoint(x: number, z: number) {
    return this.project(x, fieldY(this.r), this.r.s + z)
  }
  resize(width: number, height: number, ratio: number) {
    this.width = width
    this.height = height
    this.cam.aspect = width / height
    this.render.setPixelRatio(ratio)
    this.render.setSize(width, height, false)
    this.cam.updateProjectionMatrix()
  }
  framing: 'follow' | 'wide' | 'close' = 'follow'
  opening = false
  private cut = false
  // Hold the family against the herd on the reverse angle. Fit by both
  // dimensions so antlers and the wing tips stay in shot on narrow screens.
  private greetingCamera() {
    const { r, cam } = this
    const mobile = cam.aspect < 1,
      sky = r.world.id === 'sky',
      ocean = r.world.id === 'ocean'
    const lead = r.group[0],
      id = lead.type
    const unit = memberScale(lead, r.world.id, true)
    const t = this.profile.motion ? ease(clamp((this.outro - 1.16) / 3.49, 0, 1)) : 1
    const stag = id === 'deer'
    const width =
      (sky
        ? 7.031
        : ocean
          ? id === 'sail'
            ? 7.67
            : id === 'sardine'
              ? 5.83
              : 7.092
          : r.world.id === 'ancient'
            ? 6.618
            : 5.917) * unit
    const height = (sky ? 3.65 : ocean ? 2.05 : stag ? 4.116 : id === 'hare' ? 2.829 : 3.143) * unit
    const calf = r.group[1]?.id === 1 ? r.group[1] : undefined
    const offset = calf ? (Math.sign(r.x - calf.x) || -Math.sign(calf.ox)) * unit * 0.184 : 0
    const x = calf ? clamp(r.x, -10.73, 10.73) + offset : r.x,
      s = r.s + 1.45
    const y =
      r.y +
      this.land.height(x, s) +
      (r.planes ? 0.053 : (stag ? 1.216 : id === 'hare' ? 0.821 : id === 'anky' ? 0.599 : 0.986) * unit)
    cam.fov = mobile ? 54 : 40
    const fit = (Math.max(height, width / cam.aspect) * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
    const radius = fit * mix(1.423, 0.947, t)
    const a = mix(0.364, 0.063, t)
    cam.position.set(x + Math.sin(a) * radius, y + radius * mix(0.161, 0.036, t), -s - Math.cos(a) * radius)
    cam.lookAt(x, y, -s)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  private camera() {
    const { r, cam } = this,
      now = r.elapsed + this.outro,
      dt = clamp(now - this.lastTime, 0, 0.13)
    this.lastTime = now
    const winning = r.state === 'won'
    if (winning && !this.inPhoto && (this.outro >= 1.16 || !this.profile.motion)) {
      this.opening = false
      this.greetingCamera()
      return
    }
    const mobile = cam.aspect < 1,
      fly = r.planes
    const size = Math.sqrt(Math.max(0, r.group.length - 4))
    this.span = dt === 0 && this.span === 0 ? size : damp(this.span, size, 0.98, dt)
    const pulling = r.river || r.sprint || r.state === 'won'
    this.focus = damp(this.focus, pulling ? 1 : 0, 1.8, dt)
    const motion = this.profile.motion
    const full = this.framing === 'wide'
    const near = this.framing === 'close'
    if (
      r.action ||
      Math.abs(r.vx) > 0.16 ||
      Math.abs(r.flight) > 0.06 ||
      r.sprint ||
      r.gather > 0.01 ||
      r.callTime > 0 ||
      now > 1.98 ||
      this.inPhoto ||
      !motion ||
      full ||
      near
    )
      this.cut = true
    this.opening = !this.cut && now < 1.98
    const turn = motion ? Math.sin(r.s * 0.021 + 0.54) * 0.123 + Math.sin(r.s * 0.007 + 0.79) * 0.079 : 0
    const follow = mobile ? 0.89 : full ? 0.58 : 0.78
    this.camX = damp(this.camX, r.x * follow * (1 - this.span * (full ? 0.033 : 0.011)), 4.85, dt)
    const intimacy =
      motion && !full && !this.inPhoto ? reunionApproach(Math.max(r.careTime, r.reunionTime)) : 0
    const toward = Math.sign(r.group[1]?.ox ?? 0) || -1
    const side =
      winning && motion
        ? turn + 0.331 * this.outro
        : (near && !mobile ? 0.325 + turn * 0.56 : turn) + intimacy * toward * (mobile ? 0.13 : 0.36)
    this.side = this.inPhoto ? this.orbit : damp(this.side, side, 3.1, dt)
    const pilot = species[r.config.starter]
    const unit = clamp(pilot.size, 0.94, 1.48)
    if (this.opening) {
      const t = now / 1.98,
        a = -2.57 + 0.47 * t
      const stag = pilot.id === 'deer'
      const dist = (mobile ? 9.62 : 5.95) * unit + (fly ? 1 : stag ? 1.12 : 0) + t * 1.33
      const center = fly ? r.y + 0.08 : unit * (stag ? 1.65 : 1.34)
      cam.position.set(
        r.x + Math.sin(a) * dist,
        center + (fly ? 0.71 : 0.28) + t * 0.37,
        -r.s + Math.cos(a) * dist
      )
      cam.fov = mobile ? 53 : 44
      cam.lookAt(r.x, center + (fly ? 0.03 : 0.065), -r.s + (mobile ? 0.29 : 0.61))
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      return
    }
    const s = this.span
    const extra = this.focus
    const fov = (mobile ? 61 : full ? 56 : near ? 48 : 51) + extra * 2.9 + this.lens
    this.fov = clamp(fov, 26, 84)
    cam.fov = this.fov
    const weight = (full ? 2.21 : near ? 0.9 : 1.37) * (1 - 0.45 * intimacy)
    const z =
      (mobile ? 12.6 : near ? 7.5 : full ? 13 : 9.7) * unit +
      (fly ? 1.4 : 0) +
      s * weight * (mobile ? 1.55 : 1) +
      extra * 1.65 -
      intimacy * (mobile ? 1.46 : near ? 0.31 : 1.94)
    const h =
      (mobile ? 5.55 : near ? 2.94 : full ? 6.75 : 3.58) * unit +
      s * (full ? 1.64 : near ? 0.64 : fly ? 0.72 : 1.01) * (mobile ? 1.29 : 1) +
      extra * (near ? 0.65 : 1.25) -
      intimacy * (mobile ? 0.569 : 0.291) +
      this.altitude +
      (motion ? this.outro * 2 : 0)
    const lift = fly ? r.y * 0.86 - 0.14 : 0
    const pitch = this.inPhoto
      ? Math.atan2(h - (fly ? 0 : 1), z)
      : Math.atan2(h - (fly ? 0.35 : 0.89 * unit), z) - (mobile ? 0.136 : fly ? 0.123 : full ? 0.082 : 0.111)
    const sway =
      motion && !this.inPhoto ? (0.012 * Math.sin(now * 9.5) + 0.018 * Math.sin(now * 3.9)) * (1 + extra) : 0
    const range = z * cam.aspect * 0.24
    const track = this.inPhoto ? r.x : clamp(this.camX, r.x - range, r.x + range)
    cam.position.set(track + Math.sin(this.side) * z, h + lift + sway, -r.s + z * Math.cos(this.side))
    let correctedPitch = pitch
    if (this.inPhoto && !fly) {
      const floor = this.land.height(cam.position.x, -cam.position.z) + 0.53
      cam.position.y = Math.max(floor, 0.41, cam.position.y)
      correctedPitch = Math.atan2(cam.position.y - 0.96 * unit, z)
    }
    cam.rotation.set(-correctedPitch, this.side, motion && !this.inPhoto ? -0.0021 * r.vx : 0, 'YXZ')
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  private member(m: Member, leader = false, stray = false) {
    const { pools: p, r, land } = this,
      a = species[m.type]
    const scale = memberScale(m, r.world.id, leader, r)
    const winning = r.state === 'won'
    const pose = winning
      ? homePose(r, m, this.outro, this.profile.motion)
      : travellingPose(r, m, this.profile.motion, stray)
    if (!winning && !stray) this.chase?.pose(pose, leader)
    const { x, s } = pose,
      z = -s
    const ground = land.height(x, s)
    const air = ['egret', 'owl', 'ptarmigan', 'ptera'].includes(m.type)
    const base = r.world.id === 'tundra' ? Math.max(-0.1, ground) : ground
    const level =
      winning && r.planes && (leader || m.id === 1)
        ? mix(base, this.land.height(r.x, r.s), ease(clamp(this.outro / 2.8, 0, 1)))
        : base
    const y = level + pose.y + (air ? 2.9 + Math.sin(m.phase * 0.43) * 0.43 : 0)
    if (winning && !r.planes && leader && pose.gesture && r.group[1]?.id === 1) {
      // Earth's slope is different under each animal. Compensate at the
      // shoulder instead of lifting the feet off the ground.
      const weight = ease(clamp((this.outro - 1.59) / 1.51, 0, 1))
      const child = homePose(r, r.group[1], this.outro, this.profile.motion)
      const slope = this.land.height(child.x, child.s) - ground
      pose.gesture.nod += clamp(slope / (scale * 1.043), -0.19, 0.19) * weight
    }
    const yaw = Math.PI - pose.yaw
    if (!winning && r.world.id === 'ocean' && r.sprint && m.id % 3 === 0)
      p.get('bubble').put(x + 0.21, y + 0.12, z + 1.9 + Math.cos(m.phase), m.id, 0.21, 0.22, 0.86)
    p.animal(
      m.young ? a.id + '-calf' : a.id,
      x,
      y,
      z,
      yaw,
      scale,
      pose.phase,
      !winning && this.outro > 0 ? 0.09 : pose.pace,
      leader ? 1.3 : m.young ? 1.45 : 0.88 + m.variant * 0.24,
      pose.bank,
      pose.lift,
      pose.pitch,
      !this.inPhoto &&
        !leader &&
        !stray &&
        r.group.length >= (p.compact ? 8 : 39) &&
        m.id !== 1 &&
        Math.hypot(this.cam.position.x - x, this.cam.position.z + s, this.cam.position.y - y) >
          (p.compact ? 7.4 + Math.min(1.5, a.size) : 20.8 * a.size),
      pose.gesture
    )
    if (!r.planes && ground > -0.2)
      p.shadow.put(x + 0.13, ground + 0.047, z + 0.06, yaw, 0.72 * scale, 1, 1.35 * scale)
    if (m.young && m.id === 1 && !stray && this.profile.motion) {
      const clock = winning ? this.outro - 2.86 : 3.42 - Math.max(r.careTime, r.reunionTime)
      if (clock > 0 && clock < 2.68) {
        const cx = winning ? clamp(r.x, -10.73, 10.73) : mix(x, r.x, 0.32)
        const cs = winning ? r.s + 1.809 : s + scale * 1.365
        const cy = y + (r.planes ? 0.18 : scale * 1.315)
        for (let k = 0; k < 10; k++) {
          const f = (clock - 0.123 * k) / 1.349
          if (f < 0 || f > 1) continue
          const radius = Math.sin(f * Math.PI) * 0.039 * (k % 3 === 1 ? 1.32 : 0.77)
          const spread = (0.117 + f * 0.747) * Math.sin(k * 2.439)
          p.get('firefly').put(
            cx + spread,
            cy + f * 1.283,
            -cs + 0.28 * Math.cos(k * 4.71),
            k + clock,
            radius,
            radius * 1.91,
            radius
          )
        }
      }
    }
    if ((leader || stray) && !this.inPhoto && !this.opening && !winning) {
      const floor = r.planes ? y - 0.32 : Math.max(-0.05, ground + 0.083)
      const pulse = stray ? 1 + Math.sin(r.elapsed * 6) * 0.13 : 1
      if (stray || (!r.planes && r.gather > 0.1))
        p.get(stray ? 'warn' : 'halo').put(x, floor, z, yaw, scale * 1.04 * pulse, 1, scale * 1.4 * pulse)
      if (leader) {
        if (this.profile.skin !== 'dawn') {
          const step = (r.elapsed * 5) % 1
          for (let i = 0; i < 9; i++) {
            const t = i + step
            const ax = x + Math.sin(t * 1.83) * 0.64
            p.get('print').put(ax, floor + 0.093, z + t, -0.2, 0.079 + t * 0.015, 1, 0.138 + t * 0.023)
          }
        }
        if (r.sprint) p.get('arrow').put(x, floor + 0.025, z - scale * 1.95, 0, 0.67)
        if (r.shield) p.get('safe').put(x, floor + 0.02, z, yaw, scale * 1.2, 1, scale * 1.54)
        if (r.callTime > 0) p.get('ring').put(x, floor + 0.16, z, 0, 2 + (3.5 - r.callTime) * 4)
      }
    }
  }
  itemY(it: Item) {
    const g = this.land.height(it.x, it.s)
    return (this.r.world.id === 'tundra' ? Math.max(-0.1, g) : g) + it.y * 3.4
  }
  private prop(it: Item) {
    const { x, s, r: rad, kind, type } = it,
      { pools: p, r } = this
    const z = -s,
      t = r.elapsed
    const y = this.itemY(it)
    if (
      this.inPhoto &&
      ((kind === 'cover' && this.land.occludes(this.cam, x + 2.9, y, s, 6.8, 8)) ||
        (kind === 'rock' && this.land.occludes(this.cam, x, y, s, rad, rad * 1.3)))
    )
      return
    if (r.world.id === 'sky' && windProps(p, it, r, y)) return
    if (r.world.id === 'ocean' && shoal(p, it, r, y)) return
    if (kind === 'ally' || kind === 'hunter' || kind === 'ambush') {
      const ally = kind === 'ally'
      const count = ally ? Math.min(4, it.count) : 1
      const prey = stalking(it)
      const grazing = it.pasture && Math.abs(it.vx ?? 0) > 0.23
      const direction = ally
        ? grazing
          ? Math.sign(it.vx!) * 1.52
          : 0.45 + Math.sin(it.i) * 0.75
        : Math.atan2((prey?.x ?? r.x) - x, s - (prey?.s ?? r.s))
      const scale = species[type].size * (ally ? 1 : 1.18)
      for (let j = 0; j < count; j++) {
        const dx = j ? (j % 2 === 0 ? 1 : -1) * (1.15 + j * 0.22) : 0,
          dz = j === 3 ? -2.4 : j ? -1 : 0
        const ground = ally ? this.land.height(x + dx, s - dz) + it.y * 3.4 : y
        const floor =
          type === 'croc'
            ? -0.158
            : ['egret', 'owl', 'ptarmigan', 'ptera'].includes(type)
              ? ground + 1.2
              : ground
        p.animal(
          type,
          x + dx,
          floor,
          z + dz,
          direction + j * 0.18,
          scale,
          t * (it.active ? 11 : grazing ? 7 : 2.6) + j,
          ally ? (grazing ? 0.81 : 0.068) : it.active ? 1.2 : 0.12,
          1.18,
          0,
          0,
          0,
          !this.inPhoto && s - r.s > (p.compact ? 18 : 42)
        )
        if (!r.planes) p.shadow.put(x + dx, floor + 0.062, z + dz, direction, 0.85 * scale, 1, scale * 1.16)
      }
      p.get(ally ? 'ring' : 'warn').put(
        x,
        r.planes ? y - 0.54 : Math.max(-0.018, y + 0.122),
        z,
        0,
        rad,
        1,
        rad * 0.7
      )
      return
    }
    switch (kind) {
      case 'rock':
        p.get('rock' + (it.i % 3)).put(x, y, z, it.i, rad * 0.69, rad * 0.61, rad * 0.71)
        if (!r.planes) p.shadow.put(x + 0.26, y + 0.06, z + 0.17, 0, rad, 1, rad * 0.77)
        break
      case 'supply':
        p.get('supply').put(x, y + 0.125, z, it.i, rad * 0.91, 1.6, rad * 0.73)
        for (let j = 0; j < 8; j++) {
          const v = j * 2.39
          p.get('foam').put(
            x + Math.sin(v) * 1.82,
            y + 0.22,
            z + Math.cos(v) * 1.57,
            0,
            0.28 + 0.2 * Math.sin(t + j)
          )
          if (!r.planes) p.get('edge').put(x + Math.sin(v) * 2.85, y, z + Math.cos(v) * 2.69, v, 0.85)
        }
        p.get('safe').put(x, y + 0.2, z, it.i, rad * 0.99, 1, rad * 0.81)
        break
      case 'food':
        for (let j = 0; j < (p.compact && s - r.s > 11 ? 7 : 14) * (it.stock ?? 1); j++)
          p.get('food').put(
            x + Math.sin(j * 2.39) * Math.sqrt(j) * 0.58,
            y,
            z + Math.cos(j * 2.39) * Math.sqrt(j) * 0.52,
            j,
            1.25 + (j % 3) * 0.32
          )
        p.get('foodGlow').put(x, y + 0.15, z, 0, rad * 0.95, 1, rad * 0.81)
        break
      case 'fire':
        if (r.world.id === 'tundra') p.get('fire').put(x, y + 0.15, z, 0.15, 1.3)
        else
          for (let j = 0; j < (p.compact && s - r.s > 11 ? 4 : 10); j++) {
            const u = Math.sin(j * 3.7 + t * 4)
            p.get('fire').put(
              x + Math.sin(j * 2.39) * 1.57,
              y,
              z + Math.cos(j * 2.39),
              j,
              0.93,
              1.4 + u * 0.68,
              1
            )
          }
        p.get('warn').put(x, y + 0.09, z, 0, rad, 1, rad * 0.75)
        break
      case 'cover':
        p.get('tree0').put(x + 2.9, y, z, it.i, 1.6, 1.53, 1.38)
        p.shadow.put(x, y + 0.1, z, 0, rad, 1, rad * 0.84)
        p.get('safe').put(x, y + 0.13, z, 0, rad, 1, rad * 0.88)
        break
      case 'rare':
        p.get('rare').put(
          x,
          Math.max(y + 0.12, r.planes ? -5 : 0.1) + 1.27 + Math.sin(t * 2) * 0.19,
          z,
          t,
          1.25
        )
        p.get('halo').put(x, Math.max(y + 0.153, r.planes ? -5 : 0.1), z, 0, rad * 0.7)
        break
      case 'flow':
        for (let j = 0; j < 3; j++) p.get('arrow').put(x, y + 0.35, z + (j - 1) * 1.15, 0, 1.9)
    }
  }
  storyCenter = 0.47
  frame(lightMode = false, storySeconds = 0) {
    const { pools: p, r, encounters } = this
    const arena = r.action?.arena
    this.chase?.prepare(this.profile.motion)
    encounters?.prepare(
      this.cam,
      storySeconds,
      this.storyCenter,
      this.profile.motion,
      this.inPhoto,
      this.outro
    )
    const close = encounters?.close
    if (arena && this.field) {
      this.opening = false
      this.field.camera(this.cam, arena, this.arenaTop, this.arenaBottom)
    } else if (close) this.opening = false
    else {
      this.camera()
      if (this.chase && !this.inPhoto && r.state !== 'won' && r.state !== 'lost')
        this.opening = this.chase.camera(this.cam)
    }
    p.limitView(this.cam, lightMode && !this.inPhoto)
    this.sky.frame(this.cam, this.opening, this.profile.motion)
    this.lights.homeLight.value = close
      ? 0.84
      : r.state === 'won'
        ? ease(clamp((this.outro - 0.838) / 1.16, 0, 1))
        : 0
    if (close) this.lights.clock.value += encounters.time
    if (arena) {
      this.lights.homeLight.value = 0.531
      this.lights.horizon.value.set(42, 112)
    }
    if (r.state === 'won' && this.profile.motion) this.lights.clock.value += this.outro
    p.clear()
    this.land.frame(
      lightMode,
      this.profile.motion,
      this.cam,
      arena ? undefined : encounters?.tracks,
      this.chase
    )
    if (close || arena) {
      for (const river of this.land.rivers) river.material.uniforms.safeWidth.value = -128
      p.all.get('trail')?.clear()
    }
    if (r.planes && !arena) {
      currents(p, r, this.profile.motion, close || (r.state === 'won' && !this.inPhoto && this.outro >= 1.16))
      if (r.state === 'won' || close) p.get('exit').clear()
    }
    if (this.profile.motion && !close && !arena) this.weather.frame(lightMode)
    if (arena) this.field?.draw(arena, this.profile.motion)
    else encounters?.draw(this.chase)
    if (!close && !arena) {
      if (r.state !== 'won' && r.state !== 'lost') this.chase?.draw()
      for (const it of r.active)
        if (
          r.state !== 'won' &&
          !(
            r.action?.rush &&
            (it.kind === 'hunter' || it.kind === 'ambush' || it.kind === 'fire' || it.kind === 'rock')
          ) &&
          !it.used &&
          it.s > r.s - 12 &&
          it.s < r.s + (lightMode ? 61 : 86) &&
          !(it.kind === 'cover' && it.s < r.s - 1.5)
        )
          this.prop(it)
      if (r.fork) {
        const f = r.fork
        const y = this.land.height(0, f.s) + 0.24 + r.y
        for (const side of [1, -1]) {
          const x = side * 7
          const safe = f.safe === side
          p.get(safe ? 'safe' : 'halo').put(x, y, -f.s, 0, 5.6, 1, 2.9)
          if (safe) {
            for (let j = -1; j <= 1; j++) p.get('food').put(x + j * 1.36, y, -f.s, j, 2)
          } else
            for (let j = -1; j <= 1; j++)
              p.animal(f.type, x + j * 1.9, y, -f.s, 0.53, 1.12, r.elapsed * 2 + j, 0.13)
          for (let j = 1; j <= 3; j++) p.get('arrow').put(x, y, -f.s + j * 1.33, 0, 1.5)
        }
      }
      r.group.forEach((m, i) => this.member(m, i === 0))
      if (r.stray) this.member(r.stray, false, true)
    }
    p.frame()
    if (this.inPhoto || close)
      for (const k of [
        'ring',
        'halo',
        'warn',
        'safe',
        'foodGlow',
        'print',
        'arrow',
        'portal',
        'exit',
        'draft',
        'plank',
        'alert-band',
        'rush-edge',
        'jump-indicator',
        'danger-point',
        'pulse-fire',
        'pulse-gold',
        'pulse-mint',
        'flight',
        'arena-edge',
        'arena-path',
      ]) {
        const batch = p.all.get(k)
        if (batch) batch.mesh.visible = false
      }
    this.sun.frame(p, this.render, r, lightMode)
    this.render.render(this.scene, this.cam)
  }
  dispose() {
    this.encounters?.dispose()
    this.sun.dispose()
    this.land.dispose()
    this.sky.dispose()
    this.pools.dispose()
    this.scene.clear()
  }
}
