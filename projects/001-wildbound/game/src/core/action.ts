import type { Run } from './run'
import type { Command } from './model'
import { damp, random } from './math'
import { species } from '../data'

type Point = { x: number; z: number }
export type Arena = Point & {
  kind: 'gather' | 'defend'
  time: number
  duration: number
  score: number
  goal: number
  dx: number
  dz: number
  dash: number
  wave: number
  foe?: Point & { stun: number }
  pickups: (Point & { taken: boolean })[]
}
export type Rush = {
  x: number
  time: number
  duration: number
  wave: number
  total: number
  radius: number
  side: number
}
type Beat = 'gather' | 'defend' | 'rush' | 'barrier'
const obstacle = { savanna: '倒木', tundra: '冰脊', ocean: '礁刺', sky: '乱流', ancient: '熔岩沟' }
// Distances are authored separately from the encounter RNG. Replaying an old
// run without the action flag therefore never changes a route or an offer.
export class Action {
  readonly hunter: string
  readonly name: string
  readonly plan: { at: number; kind: Beat }[] = []
  private readonly roll: () => number
  private index = 0
  private pressed = false
  private buffer = 0
  private delay = 0
  private intermission = 0
  private protectName = '幼崽'
  private targets = 0
  private moved = 0
  private dashX = 0
  private dashZ = 0
  private struck = false
  private stagger = 0
  private side = 1
  private arc = 0
  private wonRush = 0
  jump = 0
  jumpPhase = 0
  cooldown = 0
  feedback = ''
  flash = 0
  good = false
  combo = 0
  best = 0
  wins = 0
  medals = 0
  rush?: Rush
  barrier?: { s: number; name: string }
  arena?: Arena
  constructor(r: Run) {
    this.roll = random(r.config.seed ^ 0x5ca122)
    this.hunter = r.world.animals.find((a) => a.role === 'hunter')!.id
    this.name = obstacle[r.world.id]
    const beat = (kind: Beat, at: number) => this.plan.push({ kind, at })
    // First hunt in the first few seconds, then cut away from the trail.
    beat('rush', 18)
    if (r.mode.id === 'quick') {
      beat('gather', 124)
      beat('barrier', 199)
      beat('defend', 347)
      beat('barrier', 421)
      beat('rush', 479)
      beat('barrier', 597)
      beat('defend', 782)
      beat('barrier', 904)
      beat('barrier', 961)
    } else {
      beat('gather', 130)
      const wild = r.mode.id === 'wild'
      const beats: [Beat, number][] = wild
        ? [
            ['barrier', 0.095],
            ['rush', 0.119],
            ['barrier', 0.146],
            ['defend', 0.21],
            ['barrier', 0.241],
            ['gather', 0.315],
            ['rush', 0.35],
            ['defend', 0.404],
            ['barrier', 0.453],
            ['rush', 0.5],
            ['barrier', 0.537],
            ['defend', 0.588],
            ['barrier', 0.625],
            ['gather', 0.723],
            ['rush', 0.818],
            ['barrier', 0.87],
            ['defend', 0.943],
            ['barrier', 0.974],
          ]
        : [
            ['barrier', 0.11],
            ['barrier', 0.185],
            ['defend', 0.226],
            ['barrier', 0.25],
            ['rush', 0.328],
            ['barrier', 0.368],
            ['gather', 0.424],
            ['barrier', 0.459],
            ['defend', 0.54],
            ['barrier', 0.62],
            ['gather', 0.737],
            ['rush', 0.808],
            ['barrier', 0.884],
            ['defend', 0.946],
            ['barrier', 0.977],
          ]
      for (const [kind, f] of beats) beat(kind, r.path.length * f)
    }
  }
  get title() {
    if (this.arena) return this.arena.kind === 'gather' ? '抢收补给' : '守住' + this.protectName
    if (this.rush) return species[this.hunter].name + '突袭'
    return this.barrier ? this.name + '挡路' : ''
  }
  get tip() {
    if (this.arena)
      return this.arena.kind === 'gather' ? '自由移动，抢到 5 份补给' : '迎面拦截，别让猎手碰到中心'
    if (this.rush) return '左右闪避，离开红色区域'
    return this.barrier ? '靠近时跃过' + this.name : ''
  }
  get speed() {
    return this.rush ? 1.54 : this.stagger > 0 ? 0.42 : 1
  }
  get locked() {
    return !!this.rush || !!this.arena || !!this.barrier
  }
  private feedbackFor(text: string, success: boolean) {
    this.feedback = text
    this.good = success
    this.flash = 1.35
  }
  private success(text: string) {
    this.combo++
    this.best = Math.max(this.best, this.combo)
    this.feedbackFor(text, true)
  }
  private prize(r: Run, title: string, text: string, amount: number) {
    if (amount) this.wins++
    this.medals += amount
    if (amount) {
      r.emit(title + ' · 琥珀 +' + amount, 'rare')
    }
    this.feedbackFor(title + (amount ? ' · 琥珀 +' + amount : ''), amount > 0)
    this.flash = 2.1
    r.note(title, amount ? 'wildlife' : 'danger')
    r.story?.actionEntry(r, title, text)
  }
  private setback(r: Run, reason: string) {
    this.combo = 0
    this.stagger = 0.7
    if (r.group.length > 3 && !(this.index === 1 && this.rush?.wave === 1)) r.hit(reason, true)
    else {
      r.water = Math.max(0, r.water - 11)
      r.energy = Math.max(0, r.energy - 15)
      r.hurt = 1.4
      r.emit(reason + ' · ' + r.energyName + ' −11', 'hurt')
    }
    this.feedbackFor(reason, false)
  }
  private pounce(r: Run, wave: number, total: number) {
    const duration = (this.index === 1 ? 2.48 : 2.18) - 0.21 * (wave - 1) - (r.mode.id === 'wild' ? 0.16 : 0)
    this.side = wave === 1 ? (this.roll() > 0.5 ? 1 : -1) : -this.side
    this.rush = {
      x: r.x,
      time: duration,
      duration,
      wave,
      total,
      radius: r.mode.id === 'wild' ? 5 : 4.35,
      side: this.side,
    }
    r.seen.add(this.hunter)
    r.emit(species[this.hunter].name + '扑击', 'warn')
  }
  private pursuit(r: Run, q: Rush, dt: number) {
    const before = q.time
    q.time -= dt
    if (before > 0 && q.time <= 0) {
      if (Math.abs(r.x - q.x) < q.radius) this.setback(r, '被猎手扑中')
      else {
        this.wonRush++
        r.evaded++
        this.success('闪避成功')
        r.emit('闪避成功', 'safe')
        r.energy = Math.min(100, r.energy + 9)
      }
    }
    if (q.time > -0.48 || r.state !== 'running') return
    if (q.wave < q.total) {
      this.pounce(r, q.wave + 1, q.total)
      return
    }
    this.rush = undefined
    const clean = this.wonRush === q.total
    const n = clean ? 3 : this.wonRush >= 2 ? 1 : 0
    if (clean) {
      r.shield = Math.min(3, r.shield + 1)
      r.boost = 1.15
    }
    this.prize(
      r,
      clean ? '完美脱险' : n ? '甩开追兵' : '惊险突围',
      r.family.leader +
        '避开了' +
        this.wonRush +
        '次扑击。' +
        (clean ? '没有一只猎手碰到队尾。' : '受惊的队伍重新靠拢。'),
      n
    )
    this.delay = 1.3
  }
  private enter(r: Run, kind: Arena['kind']) {
    const harvest = kind === 'gather'
    const goal = harvest ? 5 : 3
    const duration = harvest ? (r.mode.id === 'wild' ? 12 : 15) : 14
    const a: Arena = {
      kind,
      time: duration,
      duration,
      goal,
      score: 0,
      x: 0,
      z: harvest ? 0 : -3,
      dx: 0,
      dz: 0,
      dash: 0,
      pickups: [],
      wave: 0,
    }
    this.protectName = r.foal ? r.foalName : '同伴'
    this.arena = a
    this.cooldown = 0
    this.buffer = 0
    this.stagger = 0
    this.flash = 0
    this.arc = this.jumpPhase = this.jump = 0
    this.intermission = 0.85
    this.targets = this.roll() * Math.PI * 2
    if (harvest)
      for (let i = 0; i < goal; i++) {
        const angle = this.targets + (Math.PI * 2 * (i + this.roll() * 0.28)) / goal
        const radius = 5 + this.roll() * 2.8
        a.pickups.push({ x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, taken: false })
      }
    r.emit(harvest ? '寻找补给' : '猎手逼近', 'warn')
  }
  private wave(r: Run, a: Arena) {
    this.targets += Math.PI * (0.67 + this.roll() * 0.66)
    a.wave++
    this.moved = 0
    a.foe = { x: Math.sin(this.targets) * 9, z: Math.cos(this.targets) * 9, stun: 0 }
    r.seen.add(this.hunter)
    r.emit('拦住' + species[this.hunter].name, 'warn')
  }
  private end(r: Run, a: Arena) {
    const harvest = a.kind === 'gather',
      passed = a.score >= a.goal
    const who = r.foal ? r.foalName : '同伴'
    this.arena = undefined
    this.delay = 1.1
    this.cooldown = 0
    this.buffer = 0
    r.grace = Math.max(r.grace, 2.2)
    if (!passed) this.combo = 0
    if (harvest) {
      if (passed) {
        r.shield = Math.min(3, r.shield + 1)
        r.boost = 2
      }
      this.prize(
        r,
        passed ? '满载而归' : '错过收获',
        r.family.leader +
          '找到了' +
          a.score +
          '份补给。' +
          (passed ? '有了余粮，队伍能多撑一程。' : '它们在天色变暗前匆匆上路。'),
        passed ? 3 : 0
      )
    } else {
      if (a.score >= 2) {
        if (r.foal) r.bond = Math.min(100, r.bond + (passed ? 12 : 6))
        r.cover = Math.max(r.cover, 6)
        this.prize(
          r,
          passed ? '寸步不让' : '守住了队伍',
          r.family.leader + '挡下了' + a.score + '次袭击。' + who + '从它身后探出头来。',
          passed ? 4 : 2
        )
      } else {
        this.prize(r, '防线失守', '猎手冲进了队伍。' + who + '受了惊，落在后面。', 0)
        if (r.group.length > 1) r.separate(r.foal)
      }
    }
  }
  private field(r: Run, a: Arena, c: Command, dt: number) {
    a.time = Math.max(0, a.time - dt)
    const target = a.foe ?? this.closest(a)
    if (this.buffer > 0 && this.cooldown <= 0) {
      let x = c.axis,
        z = c.vertical
      if (Math.hypot(x, z) < 0.15 && target) {
        x = target.x - a.x
        z = target.z - a.z
      }
      const length = Math.hypot(x, z)
      if (length > 0.05) {
        this.dashX = x / length
        this.dashZ = z / length
        a.dash = 0.24
        this.cooldown = 1.22
        this.buffer = 0
        r.emit('冲撞', 'dash')
      }
    }
    const k = 7.6 / Math.max(1, Math.hypot(c.axis, c.vertical))
    a.dx = a.dash > 0 ? this.dashX * 22 : damp(a.dx, c.axis * k, 15, dt)
    a.dz = a.dash > 0 ? this.dashZ * 22 : damp(a.dz, c.vertical * k, 15, dt)
    this.moved += Math.hypot(a.dx, a.dz) * dt
    a.x += a.dx * dt
    a.z += a.dz * dt
    const radius = Math.hypot(a.x, a.z)
    if (radius > 9) {
      a.x *= 9 / radius
      a.z *= 9 / radius
    }
    if (a.kind === 'gather') {
      // Keep food drifting in the current rather than treating it as five static menu targets.
      const turn = (r.planes ? 0.27 : 0.135) * dt
      for (const p of a.pickups) {
        const prev = p.x
        p.x = prev * Math.cos(turn) - p.z * Math.sin(turn)
        p.z = prev * Math.sin(turn) + p.z * Math.cos(turn)
      }
      for (const p of a.pickups)
        if (!p.taken && Math.hypot(a.x - p.x, a.z - p.z) < 1.8) {
          p.taken = true
          a.score++
          r.water = Math.min(100, r.water + 6)
          r.energy = Math.min(100, r.energy + 5)
          r.emit('找到补给', 'pick')
          this.success(r.energyName + ' +6')
        }
    } else {
      const h = a.foe
      if (!h) {
        this.intermission -= dt
        if (this.intermission <= 0) this.wave(r, a)
      } else if (h.stun > 0) {
        const norm = Math.max(0.01, Math.hypot(h.x, h.z))
        h.x += (dt * 8 * h.x) / norm
        h.z += (dt * 8 * h.z) / norm
        h.stun -= dt
        if (h.stun <= 0) {
          a.foe = undefined
          this.intermission = 0.48
        }
      } else {
        const norm = Math.hypot(h.x, h.z)
        const speed = 3.05 + 0.36 * a.wave + (r.mode.id === 'wild' ? 0.6 : 0)
        h.x -= (h.x / norm) * dt * speed
        h.z -= (h.z / norm) * dt * speed
        const gap = Math.hypot(h.x - a.x, h.z - a.z)
        // Camping on the calf cannot block every direction.
        if (
          (this.moved > 0.55 || a.dash > 0) &&
          gap < (a.dash > 0 ? 2.55 : 1.75) &&
          Math.hypot(a.x, a.z) > 1.72
        ) {
          h.stun = 0.56
          a.score++
          r.evaded++
          this.success(a.dash > 0 ? '冲撞击退' : '拦截成功')
          r.emit('拦截成功', 'safe')
        } else if (norm < 1.28) {
          this.combo = 0
          a.foe = undefined
          this.intermission = 0.85
          r.water = Math.max(0, r.water - 7)
          if (r.foal) r.bond = Math.max(0, r.bond - 3)
          r.emit('防线被突破', 'hurt')
          this.feedbackFor('漏防 · ' + r.energyName + ' −7', false)
        }
      }
    }
    a.dash = Math.max(0, a.dash - dt)
    if (a.time <= 0 || (a.score === a.goal && a.kind === 'gather') || (a.wave === a.goal && !a.foe))
      this.end(r, a)
  }
  private closest(a: Arena) {
    const d = (p: Point) => Math.hypot(p.x - a.x, p.z - a.z)
    return a.pickups.filter((p) => !p.taken).sort((p, q) => d(p) - d(q))[0]
  }

  private startBeat(r: Run) {
    const beat = this.plan[this.index]
    if (!beat || this.delay > 0 || this.locked || r.stray || r.story?.farewellTime || r.story?.echoTime)
      return
    const distance = beat.at - r.s
    if (beat.kind === 'barrier') {
      if (distance > 25 || (r.river && distance > 12)) return
      this.index++
      if (distance < 12 || r.river || r.path.rest.some((at) => Math.abs(beat.at - at) < 10)) return
      this.barrier = { s: beat.at, name: this.name }
      this.struck = false
      r.emit(this.name + '挡路', 'warn')
    } else if (distance <= 0) {
      if (r.river || (this.index && r.story?.line)) return
      this.index++
      if (distance < -65) return
      if (beat.kind === 'rush') {
        this.wonRush = 0
        this.pounce(r, 1, 3)
      } else this.enter(r, beat.kind)
    }
  }
  // True while the field owns movement. The road and its timers are frozen.
  step(r: Run, c: Command, dt: number) {
    for (const key of ['cooldown', 'flash', 'delay', 'buffer', 'stagger'] as const)
      this[key] = Math.max(0, this[key] - dt)
    this.startBeat(r)
    if (c.jump && !this.pressed) this.buffer = 0.14
    this.pressed = !!c.jump
    if (this.arena) {
      this.field(r, this.arena, c, dt)
      return true
    }
    if (this.buffer > 0 && this.cooldown === 0) {
      this.arc = 1.15
      this.buffer = 0
      this.cooldown = 1.25
      r.emit('跃起', 'dash')
    }
    this.arc = Math.max(0, this.arc - dt)
    this.jumpPhase = this.arc ? 1 - this.arc / 1.15 : 0
    this.jump = 9.2 * this.jumpPhase * (1 - this.jumpPhase)
    if (this.rush) this.pursuit(r, this.rush, dt)
    if (this.barrier) {
      const left = this.barrier.s - r.s
      if (left <= 0 && !this.struck) {
        this.struck = true
        if (this.jump > 0.69) {
          this.success('跃过' + this.name)
          r.evaded++
          r.energy = Math.min(100, r.energy + 14)
          r.boost = 1.3
          this.prize(
            r,
            '跃过' + this.name,
            r.family.leader + '选准了起跳的时机，带领同伴越过' + this.name + '。',
            1
          )
        } else this.setback(r, '撞上' + this.name)
      }
      if (left < -4) this.barrier = undefined
    }
    return false
  }
}
