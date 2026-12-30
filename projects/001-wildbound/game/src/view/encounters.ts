import type { PerspectiveCamera } from 'three'
import { createMember } from '../core/flock'
import { clamp, ease, mix } from '../core/math'
import type { Run } from '../core/run'
import type { Chapter, Story } from '../core/story'
import { species } from '../data'
import { body, memberScale } from './family'
import type { Land } from './land'
import type { Chase } from './chase'
import type { PoolSet } from './pool'
import { MemoryTrail } from './memory'

const fade = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a), 0, 1))
const beat = (t: number, a: number, b: number, c: number, d: number) => fade(t, a, b) * (1 - fade(t, c, d))
type Shot = Chapter | 'parting' | 'echo'
type Actor = {
  type: string
  x: number
  s: number
  y?: number
  yaw: number
  scale: number
  phase: number
  pace: number
  turn: number
  nod: number
  fold: number
  bank?: number
  pitch?: number
  young?: boolean
  old?: boolean
  background?: boolean
}

/** A separate clock drives the close-ups. The camera never repositions real
 * members, changes hazards, consumes the route RNG, or advances a decision. */
export class Encounters {
  private trail: MemoryTrail
  private shot?: Shot
  private actors: Actor[] = []
  private clock = 0
  private farewell?: { x: number; s: number; side: number }
  private move = true
  private stopped = false
  private flank = 0
  private lastFlank = 0
  private age = 1
  private fly: boolean
  private sea: boolean
  private scale: number
  private veteran
  private hunter: string
  constructor(
    private r: Run,
    private story: Story,
    private land: Land,
    private p: PoolSet
  ) {
    this.trail = new MemoryTrail(r, land, p)
    this.fly = r.world.id === 'sky'
    this.sea = r.world.id === 'ocean'
    const type = story.mentor.type
    this.scale = species[type].size * (this.fly ? 1.22 : this.sea ? 1.38 : 1.203)
    this.veteran = { ...createMember(-1, type, r.x, r.s, r.y), scale: this.scale }
    this.hunter = this.fly ? 'eagle' : r.world.animals.find((a) => a.role === 'hunter')!.id
  }
  get close() {
    return !!this.shot
  }
  get tracks() {
    return !this.close && this.actors[0]?.old ? this.veteran : undefined
  }
  get time() {
    return this.close && this.move && this.story.pending ? this.clock : 0
  }
  prepare(
    cam: PerspectiveCamera,
    seconds: number,
    center: number,
    motion: boolean,
    photo: boolean,
    outro: number
  ) {
    this.actors.length = 0
    this.trail.clear()
    this.move = motion
    const { r, story } = this
    this.age = clamp(story.mentor.years, 1, 3)
    this.shot = photo ? undefined : story.pending?.kind
    // A deliberate change of direction returns control of the view
    // immediately, including when an invulnerable farewell is playing.
    if (!story.farewellTime && !story.echoTime) this.stopped = false
    if (!this.shot && !photo && r.state === 'running') {
      if (story.farewellTime > 2) this.shot = 'parting'
      else if (story.echoTime > 2.5 && story.trace) this.shot = 'echo'
      if (
        this.shot &&
        (Math.abs(r.vx) > 3.42 || Math.abs(r.flight) > 0.51) &&
        story.farewellTime < 5.59 &&
        story.echoTime < 4.66
      )
        this.stopped = true
      if (this.stopped) this.shot = undefined
    }
    if (!this.shot) {
      if (
        !story.gone &&
        r.state !== 'lost' &&
        !(
          this.age === 3 &&
          r.progress > 0.917 &&
          story.entries.some((e) => e.kind === 'home') &&
          story.line !== 'rest'
        )
      )
        this.escort(outro)
      return
    }
    this.clock =
      this.shot === 'parting' ? 6 - story.farewellTime : this.shot === 'echo' ? 5 - story.echoTime : seconds
    if (this.shot === 'parting') this.parting(cam)
    else if ((this.shot === 'memory' || this.shot === 'echo') && story.trace) this.revisit(cam, center)
    else this.meeting(cam, center)
  }

  // A point just outside the nursery, on the other shoulder from the
  // youngster. The old animal leans across the flank when the herd bunches.
  private escort(outro: number) {
    const { r, story, fly, sea, veteran: m, scale } = this
    const lead = r.group[0]
    const t = r.elapsed + outro
    const v = lead.yaw * 0.78
    const skyLift = fly ? 1.07 : sea ? 0.48 : 0
    const tired = this.age / 3
    const protect = Math.max(r.gather, r.panic, r.bondState === 'lost' ? 1 : 0)
    const close = story.mentor.trust * 0.01
    const side = r.group[1]?.id === 1 ? -Math.sign(r.group[1].ox) || 1 : fly ? -1 : 1
    const slow = beat((t + 0.72) % 12.8, 7.04, 8.1, 8.91, 11.42) * tired
    const angle = beat(t % 7.8, 2.21, 2.91, 3.96, 5.26)
    const reply = beat(3.5 - r.callTime, 0.38, 0.72, 1.14, 1.76)
    const reach =
      (fly ? 1.51 : sea ? 0.904 : 0.914) * (scale + species[lead.type].size) + 0.496 - 0.27 * protect
    const outside = side * (reach + 0.481 * (1 - close) + 0.23 * Math.sin(t * 0.93))
    const retirement = story.line === 'rest' ? fade(r.progress, 0.911, 0.933) : 0
    const along =
      0.813 +
      0.344 * protect -
      0.911 * slow +
      0.174 * Math.sin(t * 1.46) -
      retirement * 17 -
      0.731 * (this.age - 1)
    m.x = r.x + Math.cos(v) * outside + Math.sin(v) * along
    m.s = r.s - Math.sin(v) * outside + Math.cos(v) * along
    if (r.action) {
      const dt = clamp(r.elapsed - this.lastFlank, 0, 0.231)
      this.lastFlank = r.elapsed
      this.flank = mix(this.flank, r.action.rush ? 1 : 0, 1 - Math.exp(-dt * 5.3))
      m.x += this.flank * side * (r.planes ? 3.253 : 4.213)
      m.s -= this.flank * 0.538
    }
    m.y = r.y + skyLift + (this.move ? skyLift * 0.316 * Math.sin(t * 1.96) : 0)
    m.yaw = v - side * 0.109 * protect
    for (const it of r.active) {
      if (it.used || (it.kind !== 'rock' && it.kind !== 'cover' && it.kind !== 'fire')) continue
      const ds = it.s - m.s
      if (ds > 5 || ds < -4 || Math.abs(m.y - it.y * 3.4) > 2.81) continue
      const x = it.x + (it.kind === 'cover' ? 2.9 : 0)
      const radius = (it.kind === 'cover' ? 0.79 : it.r) + 0.69 * scale
      const dx = (m.x - x) * side
      if (Math.abs(dx) < radius) m.x += side * (radius - dx) * beat(ds, -4, -1.6, 1.9, 5)
    }
    m.x = clamp(m.x, -16.34, 16.34)
    m.phase = (r.s * 1.139 + t * 1.63) / (scale * 0.729 + 0.273) - 0.16 * slow
    m.pace = clamp((r.v / 5.6) * (0.893 - 0.093 * tired), 0.09, 1.31)
    if (r.state === 'won') {
      m.x = mix(m.x, clamp(r.x, -10.73, 10.73) + side * 4.52, fade(outro, 0, 1.13))
      m.s = mix(m.s, r.s - 4.94, fade(outro, 0, 1.13))
      m.yaw = -side * 0.63
      m.pace = 0.074
    }
    this.actors.push({
      ...m,
      old: true,
      turn: side * (sea ? 0.34 : 0.67) * (0.113 + 0.65 * angle + 0.44 * protect + 0.18 * close),
      nod: -0.097 * tired - 0.12 * slow + 0.19 * reply - 0.067 * protect,
      fold: reply > 0.01 ? -reply : slow * 0.423,
      bank: r.planes ? -side * (0.08 + 0.144 * protect) - v * 0.21 : 0,
      pitch: r.planes ? -r.flight * 0.157 + 0.054 * slow : 0,
    })
  }

  // Camera film offset moves the optical centre without tilting the horizon.
  // The portrait mini client has taller controls and a higher centre.
  private look(
    cam: PerspectiveCamera,
    center: number,
    x: number,
    y: number,
    s: number,
    width: number,
    height: number,
    azimuth: number,
    rise: number,
    fov = 37
  ) {
    cam.fov = fov
    const d = (0.5 * Math.max(height, width / cam.aspect)) / Math.tan((fov * Math.PI) / 360)
    cam.position.set(x + Math.sin(azimuth) * d, y + rise * d, -s - Math.cos(azimuth) * d)
    cam.lookAt(x, y, -s)
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[9] = 2 * center - 1
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
  }
  private child() {
    const { r } = this
    return r.group[1]?.id === 1 ? r.group[1] : r.stray?.id === 1 ? r.stray : undefined
  }
  private meeting(cam: PerspectiveCamera, center: number) {
    const { r, story, shot, scale, fly, sea } = this
    const danger = shot === 'danger',
      lesson = shot === 'learn',
      rest = shot === 'home'
    const t = this.move ? this.clock : 2.46
    const small = cam.aspect < 0.84,
      plane = r.planes
    const animal = story.mentor.type
    const x = clamp(r.x, -8.69, 8.69),
      s = r.s
    const lead = r.group[0],
      child = this.child()
    const a = memberScale(lead, r.world.id, true),
      b = child ? memberScale(child, r.world.id, false, r) : 0
    const breath = Math.sin(t * 1.687)
    const dolly = fade(t, 0, 3.079)
    const call = beat(t % 6.26, 0.064, 0.694, 0.977, 1.557)
    const reply = beat(t % 6.26, 1.15, 1.674, 1.88, 2.46)
    const lower = beat(t % 6.26, 1.179, 2.168, 3.632, 5.718)
    const tired = 0.083 * this.age
    const bow = animal === 'musk' ? 0.354 : animal === 'trike' ? 0.262 : animal === 'elephant' ? 0.079 : 0.11
    const reach = animal === 'elephant' ? 1.791 : animal === 'musk' ? 1.41 : sea ? 1.45 : 1.713
    const gap = scale * reach + (child ? b : a) * 1.32 + (fly ? 0.428 : 0.039)
    const space = gap + (danger ? 0.721 : 0)
    const ex = x + space * 0.461
    const cx = story.gone ? x + 0.815 : ex - space
    const lx = child ? cx - (small ? 0.677 : 0.961) * a - 0.416 : cx
    const pitch = plane ? 0.083 * breath : 0
    if (!story.gone) {
      this.actors.push({
        type: animal,
        old: true,
        x: ex + 0.197 * (1 - dolly),
        s: s - (lesson ? 0.873 : rest ? 1.32 : 0),
        y: r.y + (plane ? 0.36 + 0.104 * breath : 0),
        yaw: danger ? -0.631 : lesson ? -0.743 : -1.097,
        scale,
        phase: 1.32 + t * (fly ? 2.61 : 1.156),
        pace: fly ? 0.377 : 0.061,
        turn: danger ? -0.521 + 0.189 * breath : 0.296 + 0.087 * lower + 0.047 * breath,
        nod: danger
          ? 0.097 + 0.068 * call
          : 0.141 * call - bow * (0.24 + 0.86 * lower) - 0.224 * tired + 0.032 * breath,
        fold: call > 0.03 ? -call : fly ? 0.51 : 0.587 * lower,
        bank: plane ? -0.247 - 0.094 * breath : 0,
        pitch,
      })
    }
    if (child)
      this.actors.push({
        type: child.type,
        young: true,
        x: cx - (1 - dolly) * 0.241 + (lesson ? dolly * 0.621 : 0),
        s: s + 0.817 + (plane ? 0.594 : 0) + (rest ? 1.167 : 0),
        y: r.y + (plane ? -0.29 + 0.129 * Math.sin(t * 1.678 - 0.715) : 0.102 * reply),
        yaw: rest ? -0.084 : lesson ? 1.617 : 1.117,
        scale: b,
        phase: t * (fly ? 3.264 : 1.297) + dolly * 2.16,
        pace: 0.09 + 0.27 * Math.sin(dolly * Math.PI),
        turn: rest ? -0.739 * lower : -0.294 - 0.129 * reply,
        nod: 0.114 + 0.258 * reply + 0.091 * lower + 0.047 * Math.sin(2.276 * t),
        fold: reply > 0.01 ? -reply : fly ? 0.47 : 0.25 * lower,
        bank: plane ? 0.299 + 0.18 * reply : 0,
        pitch: -pitch,
      })
    this.actors.push({
      type: lead.type,
      x: lx,
      s: s - (child ? (small ? 1.751 : 1.367) * a : 0),
      y: r.y + (plane ? 0.543 + 0.128 * Math.cos(t * 1.441) : 0),
      yaw: child ? (small ? 0.447 : 0.581) : 1.043,
      scale: a,
      phase: 2.33 + t * (fly ? 2.719 : 0.901),
      pace: 0.083,
      turn: -0.431 - 0.192 * lower,
      nod: (danger ? 0.253 : -0.039) - 0.116 * lower + 0.026 * Math.sin(t * 2.271),
      fold: fly ? 0.47 : 0.31 * lower,
      bank: plane ? 0.236 : 0,
      pitch,
    })
    if (danger) {
      this.actors.push({
        type: this.hunter,
        x: x - 0.063 - 0.382 * dolly,
        s: s - 4.971 + 0.794 * dolly,
        y: r.y + (plane ? (fly ? 1.38 - 1.04 * dolly : -0.41) : 0),
        yaw: -0.097,
        scale: species[this.hunter].size * (fly ? 0.864 : 1.173),
        phase: t * (plane ? 3.267 : 2.393),
        pace: plane ? 0.61 : 0.306,
        turn: 0.173,
        nod: -0.188,
        fold: 0,
        pitch: fly ? 0.33 - 0.241 * dolly : 0,
        bank: fly ? 0.48 : 0,
        background: true,
      })
      if (!fly) this.hunters(ex + 1.839, s - 2.58, 1, t, 0)
    }
    const height = plane
      ? 0
      : Math.max(a * (lead.type === 'deer' ? 1.291 : 1.01), scale * (animal === 'musk' ? 1.084 : 0.969))
    const width = story.gone
      ? 3.65 * a + 2.46
      : space + scale * (animal === 'trike' ? 1.826 : 1.186) + a * (child ? 1.807 : 1.428)
    const frame = plane ? (fly ? 6.211 : 4.673) : 3.602 * height
    const distance = mix(1.087, 0.958, dolly) * (lesson ? 0.937 : story.gone ? 0.851 : rest ? 0.974 : 1)
    this.look(
      cam,
      center,
      x - (small && lesson ? 0.556 : lesson ? 0.117 : 0.323),
      r.y + this.land.height(x, s) + height * (danger ? 0.978 : story.gone ? 0.749 : 0.89),
      s + 0.16,
      (width + (fly ? 1.413 : sea ? 2.056 : 0)) * distance * (small ? 1.063 : 1),
      frame * distance,
      (small ? 0.092 : 0.137) - 0.192 * dolly + 0.037 * Math.sin(t * 0.47) + (lesson && !small ? -0.162 : 0),
      plane ? 0.163 : danger ? 0.143 : 0.07 + (lesson ? 0.157 : 0)
    )
  }
  private hunters(x: number, s: number, side: number, t: number, charge: number) {
    const { r } = this
    for (let i = 0; i < (this.fly ? 1 : 2); i++) {
      const step = charge * (5.09 + 1.31 * i)
      this.actors.push({
        type: this.hunter,
        x: x + side * (step + 1.861 * i),
        s: s - 1.427 * i - 0.613 * step,
        y: r.y + (this.fly ? 1.217 + charge * 1.932 : r.planes ? 0.66 - i * 1.577 : 0),
        yaw: -side * (0.46 + i * 0.217),
        pitch: this.fly ? charge * 0.372 : 0,
        bank: this.fly ? -0.481 : 0,
        scale: species[this.hunter].size * 1.038,
        phase: i * 1.47 + t * (2 + charge * 7.36),
        pace: 0.132 + charge * 0.88,
        turn: side * 0.383,
        nod: -0.093,
        fold: 0,
        background: true,
      })
    }
  }
  private parting(cam: PerspectiveCamera) {
    const { r, story, scale } = this
    const t = this.clock
    const out = fade(t, 0.54, 4)
    const turn = fade(t, 0.23, 1.736)
    if (!this.farewell) this.farewell = { x: clamp(r.x, -8, 8), s: r.s - r.v * t, side: r.x > 0 ? -1 : 1 }
    const { x, s, side } = this.farewell
    const shout = beat(t, 1.23, 1.69, 2.064, 2.96)
    const guard = beat(t, 1.64, 2.32, 2.51, 3.81)
    const ex = x + side * (0.73 + guard * 0.621)
    this.actors.push({
      type: story.mentor.type,
      old: true,
      x: ex,
      s: s - 0.63 * turn,
      scale,
      y: r.y + (r.planes ? 0.41 : 0),
      yaw: side * mix(-0.77, 2.035, turn),
      phase: 1.9 + t * (r.planes ? 3.57 : 1.61) + turn * 5.31,
      pace: 0.1 + 0.45 * Math.sin(turn * Math.PI),
      turn: side * (0.27 - 0.369 * turn),
      nod: 0.31 * shout - 0.186 * guard,
      fold: -shout,
      bank: r.planes ? side * 0.364 * turn : 0,
    })
    this.hunters(ex + side * (scale * 1.838 + 0.78), s - 2.54, side, t, 1 - fade(t, 0.093, 2.412))
    const child = this.child()
    for (const m of child ? [r.group[0], child] : [r.group[0]]) {
      const young = m === child
      this.actors.push({
        type: m.type,
        young,
        x: x - side * (young ? 1.696 : 3.492),
        s: s + (young ? 2.136 : 0.71) + t * 3.354,
        y: r.y + (r.planes ? (young ? -0.584 : 0.157) : 0),
        yaw: -side * (young ? 0.109 : 0.392),
        scale: memberScale(m, r.world.id, !young, r),
        phase: m.phase,
        pace: 0.941,
        turn: -side * (young ? 0.973 : 0.67) * (1 - out),
        nod: 0.157,
        fold: 0,
      })
    }
    const pull = this.move ? out : 0.429
    this.look(
      cam,
      0.483,
      x + side * mix(-0.491, 1.63, pull),
      r.y + (r.planes ? 0 : scale * 0.924),
      s,
      9.653 + 6.46 * pull,
      (r.planes ? 5.354 : 5.791) + 5.73 * pull,
      side * (0.081 + 0.032 * pull),
      0.138 + 0.091 * pull,
      35
    )
  }
  private revisit(cam: PerspectiveCamera, center: number) {
    const { r, story, scale } = this,
      trace = story.trace!
    const side = trace.side,
      t = this.move ? this.clock : 1.91
    const spot = this.shot === 'echo'
    const dip = beat(t % 6.741, 0.09, 1.14, 2.711, 4.18)
    const x = side * 3.42,
      s = r.s
    const child = this.child()
    const a = memberScale(r.group[0], r.world.id, true)
    for (const m of child ? [r.group[0], child] : [r.group[0]]) {
      const young = m === child
      this.actors.push({
        type: m.type,
        young,
        x: x - side * (young ? 1.332 : 2.571 * a),
        s: s + (young ? 0.537 : -1.395),
        y: r.y + (r.planes ? (young ? -0.567 : 0.26) : 0),
        yaw: side * (young ? 1.669 : 1.272),
        scale: memberScale(m, r.world.id, !young, r),
        phase: t * (r.planes ? 2.361 : 0.74),
        pace: 0.078,
        turn: -side * (0.392 + 0.34 * dip),
        nod: 0.106 - (r.planes ? 0.239 : young ? 0.391 : 0.572) * dip,
        fold: 0.28 * dip,
        bank: r.planes ? 0.29 * side : 0,
      })
    }
    const glow = (spot ? 1 - fade(t, 0.433, 2.51) : 0.55 + 0.32 * dip) * (this.sea ? 0.963 : 0.669)
    const xx = x + side * 1.72,
      ss = s - 2.834
    if (trace.kind === 'farewell' || story.gone || story.mentor.name !== trace.name)
      this.trail.recall(
        trace,
        xx,
        this.land.height(xx, ss) + r.y + (r.planes ? 0.8 : 0.011),
        ss,
        scale,
        -side * 2.064,
        t,
        glow
      )
    else
      this.actors.push({
        type: trace.type,
        old: true,
        x: xx,
        s: ss,
        y: r.y + (r.planes ? 0.714 : 0),
        yaw: -side * 0.894,
        scale,
        phase: t * 1.531,
        pace: 0.061,
        turn: side * 0.29,
        nod: -0.171 * dip,
        fold: 0.397,
      })
    const height = r.planes ? 0.142 : 0.891 * scale
    this.look(
      cam,
      spot ? 0.476 : center,
      x - 0.421 * side,
      r.y + height,
      s,
      7.729 + 1.034 * a,
      r.planes ? 5.973 : 6.216,
      side * (0.26 - 0.17 * dip),
      r.planes ? 0.213 : 0.518 - 0.126 * dip
    )
  }
  draw(chase?: Chase) {
    const { p, r, story } = this
    const trailTime = this.move ? r.elapsed + this.time : 0
    if ((this.shot === 'memory' || this.shot === 'echo') && story.trace)
      this.trail.path(story.trace, trailTime, true)
    else if (!this.shot && story.trace) this.trail.path(story.trace, trailTime)
    for (const a of this.actors) {
      const ground = this.land.height(a.x, a.s)
      const leap = !this.close && chase && r.state !== 'won' ? chase.follow(a.s) : 0
      const jump = 4 * leap * (1 - leap)
      const y = ground + (a.y ?? 0) + jump * 1.53
      const angle = Math.PI - a.yaw
      p.animal(
        a.type + (a.young ? '-calf' : a.old ? '-elder' : ''),
        a.x,
        y,
        -a.s,
        angle,
        a.scale,
        a.phase,
        a.pace,
        a.background ? 0.964 : a.young ? 1.437 : a.old ? 1.228 : 1.29,
        a.bank ?? 0,
        -jump,
        (a.pitch ?? 0) + jump * (leap - 0.5) * 0.571,
        false,
        {
          body: body(r.world.id, a.type),
          years: a.old ? this.age : undefined,
          stage: a.young ? story.stage : undefined,
          nod: a.nod,
          turn: a.turn,
          fold: a.fold,
        }
      )
      if (!r.planes && ground > -0.2)
        p.shadow.put(a.x + 0.079, ground + 0.049, -a.s + 0.029, angle, 0.839 * a.scale, 1, 1.37 * a.scale)
    }
  }
  dispose() {
    this.trail.dispose()
  }
}
