import { Action } from './action'
import { Story } from './story'
import { realm, species } from '../data'
import { founding, nextGift, type Family, type BondState } from './family'
import { modeOf, type Role, type World } from '../data/types'
import { traits, perks, type Perk } from '../data/perks'
import { clamp, random, damp, shuffle } from './math'
import { grazing, share, stalking } from './ecology'
import { arrange, createMember, MAX_HERD, steer, type Member } from './flock'
import { route, EDGE, type Crossing, type Route, type Item } from './routes'
import type { Command, Expedition, Notice, RecordRun, State, Stop, Trail } from './model'

export const STEP = 1 / 40
const danger = new Set(['rock', 'hunter', 'fire', 'ambush'])
export const isDanger = (it: Item) => danger.has(it.kind)
export class Run {
  readonly world: World
  readonly path: Route
  readonly mode
  readonly group: Member[] = []
  readonly counts: Record<string, number> = {}
  readonly roles: Partial<Record<Role, number>> = {}
  readonly seen = new Set<string>()
  readonly events: Stop[] = []
  readonly trail: Trail[] = []
  readonly active: Item[] = []
  readonly notices: Notice[] = []
  readonly taken = new Set<Perk>()
  readonly talents
  readonly rng: () => number
  readonly planes: boolean
  readonly energyName: string
  state: State = 'running'
  choices: Perk[] = []
  hot = 0
  restIndex = 0
  elapsed = 0
  storm = false
  river?: Crossing
  shallow = false
  x = 0
  s = 0
  y = 0
  vx = 0
  v = 5.6
  vertical = 0
  gather = 0
  panic = 0
  drift = 0
  boost = 0
  cover = 0
  energy = 100
  water = 86
  shield = 0
  grace = 0
  hurt = 0
  lastChance = false
  sprint = false
  exhausted = false
  thirst = 0
  peak = 0
  loss = 0
  rescues = 0
  pearls = 0
  crossings = 0
  evaded = 0
  joined = 0
  hunger = 0
  cooldown = 0
  callTime = 0
  stray?: Member
  private lostChild?: Member
  remaining = 0
  foal = true
  readonly story?: Story
  readonly action?: Action
  readonly family: Family
  bond = 30
  reunionTime = 0
  careTime = 0
  careCooldown = 0
  care = 0
  safeCrossings = 0
  rescuedYoung = false
  private crossingLoss = 0
  private guardTime = 0
  private guardReward = 0
  get foalName() {
    return this.family.young
  }
  get bondState(): BondState {
    if (!this.foal) return 'absent'
    if (this.stray?.id === 1) return 'lost'
    if (this.state === 'won') return 'home'
    if (this.reunionTime > 0) return 'reunion'
    if (this.careTime > 0) return 'close'
    if (this.panic > 0.26 || this.hurt > 0.5 || (this.storm && this.cover <= 0 && this.gather < 0.4))
      return 'alarm'
    return this.gather > 0.45 || this.callTime > 0 ? 'close' : 'calm'
  }
  get careBlock() {
    if (this.action?.arena) return '先带大家脱险'
    if (!this.foal) return '幼崽已经走失'
    if (this.stray?.id === 1) return '先呼唤或靠近' + this.foalName
    if (this.careCooldown > 0) return '再等 ' + Math.ceil(this.careCooldown) + ' 秒'
    if (this.water <= 14) return '先补充' + this.energyName
    return ''
  }
  comfort() {
    if (this.state !== 'running' || this.careBlock) return false
    this.water -= 4
    this.energy = Math.min(100, this.energy + 12)
    this.panic = 0
    this.careTime = 4
    this.careCooldown = 24
    this.care++
    this.story?.care(this)
    this.bond = Math.min(100, this.bond + 12)
    this.emit(this.foalName + '靠近了你 · 亲密 ' + this.bond, 'care')
    this.note('安抚' + this.foalName, 'care')
    return true
  }
  rescueEvent = false
  signal = ''
  signalTime = 0
  reason = ''
  flight = 0
  formation = 0
  extreme = 0
  heat = 0
  nextItem = 0
  nextId = 0
  nextRecord = 0
  nextShield = 0
  lastWarn = 0
  lastStorm = false
  constructor(readonly config: Expedition) {
    this.world = realm(config.world)
    this.family = (!config.challenge && config.family) || founding(config.world, config.starter)
    if (this.family.gift === 'heart') this.shield = 1
    if (this.family.gift === 'step') this.water += 8
    if (config.history && !config.challenge) this.story = new Story(config.history)
    this.mode = modeOf(config.mode)
    this.path = route(this.world, config.mode, config.seed)
    this.rng = random(config.seed ^ 0x4a32fa)
    this.talents = perks(this.world)
    if (this.world.id === 'ancient' && config.trait && traits.includes(config.trait))
      this.taken.add(config.trait)
    this.planes = ['sky', 'ocean'].includes(this.world.id)
    this.energyName = this.world.resource
    this.recruit(config.starter, 3, 0, true)
    if (
      config.legacy &&
      this.world.animals.some((a) => a.id === config.legacy && !['hunter', 'ambush'].includes(a.role))
    )
      this.recruit(config.legacy, 1, 0, true)
    this.group[1].young = true
    arrange(this.group, this.world.id)
    for (const m of this.group) {
      m.x = m.ox
      m.s = m.os
    }
    this.updateNearby()
    this.note('出发', 'start')
    this.story?.start(this)
    if (config.action) this.action = new Action(this)
  }
  get progress() {
    return this.s / this.path.length
  }
  get stage() {
    return Math.min(4, Math.floor(this.progress * 5))
  }
  get dangerLevel() {
    return this.mode.cost * (1 + this.progress * 0.34)
  }
  get night() {
    return Math.max(0, Math.sin((this.progress - 0.31) * Math.PI * 2.7))
  }
  get surge() {
    const f = this.river
    if (!f || this.world.id !== 'savanna') return 0
    const across = clamp((this.s - f.from) / (f.to - f.from), 0, 1)
    return Math.sin(across * Math.PI) ** 2
  }
  get rain() {
    return this.world.id === 'savanna' && this.progress > 0.93
  }
  get shallowSpan() {
    return 3.6 - 1.26 * this.surge
  }
  get weather() {
    return this.rain
      ? '雨季'
      : this.surge > 0.44
        ? '涨水'
        : this.storm
          ? this.world.storm
          : this.river
            ? this.world.crossing
            : this.night > 0.55
              ? '夜行'
              : this.progress > 0.9
                ? '晨光'
                : '晴朗'
  }
  get sight() {
    return (this.has('sight') ? 28 : 0) + (this.hasRole('lookout') ? 15 : 0) + 42 - this.night * 10
  }
  get supplySight() {
    return (this.has('sight') ? 25 : 0) + (this.hasRole('scout') ? 28 : 0) + 39 - this.night * 10
  }
  get ring() {
    return this.has('magnet') ? 1.6 : 1
  }
  get callDelay() {
    return (this.has('grace') ? 8 : 16) - (this.family.gift === 'ear' ? 2 : 0)
  }
  get capacity() {
    return MAX_HERD - Number(!!this.stray) - Number(!!this.lostChild)
  }
  get full() {
    return this.group.length >= this.capacity
  }
  get hunt() {
    return this.active.find((it) => it.pasture && !it.used && it.s >= this.s && it.s <= this.s + 38)
  }
  get strayName() {
    return this.stray?.id === 1 ? this.foalName : '同伴'
  }
  get huntHint() {
    return this.cooldown > 0 ? '野群引开追猎者 · 注意侧翼' : '呼唤可救下野群，也会引来追击'
  }
  get campBonus() {
    return Math.min(12, Math.floor(this.group.length * 0.12) + Number(this.foal) * 2)
  }
  has(p: Perk) {
    return this.taken.has(p)
  }
  hasRole(r: Role) {
    return !!this.roles[r]
  }
  note(text: string, type: string) {
    this.events.push({ x: this.x, s: this.s, reason: text, type })
  }
  emit(text: string, cue: Notice['cue'], x = this.x, s = this.s) {
    this.notices.push({ text, cue, x, s, time: this.elapsed })
    if (this.notices.length > 30) this.notices.shift()
    if (['warn', 'safe', 'hurt', 'evolve', 'care'].includes(cue)) {
      this.signal = text
      this.signalTime = 2.5
    }
  }
  private roster() {
    for (const key in this.counts) this.counts[key] = 0
    for (const k of Object.keys(this.roles)) this.roles[k as Role] = 0
    for (const m of this.group) {
      const r = species[m.type].role
      this.roles[r] = (this.roles[r] || 0) + 1
      this.counts[m.type] = (this.counts[m.type] || 0) + 1
    }
    arrange(this.group, this.world.id)
    this.peak = Math.max(this.peak, this.group.length)
  }
  recruit(type: string, n: number, x: number, initial = false) {
    const previous = this.group.length
    const count = Math.min(this.capacity - previous, n)
    if (count <= 0) {
      if (!initial) this.restore('energy', 10)
      return
    }
    this.seen.add(type)
    for (let i = 0; i < count; i++) {
      const m = createMember(
        this.nextId++,
        type,
        x + ((i % 3) - 1) * 1.5,
        this.s - Math.floor(i / 3) * 1.65,
        this.y
      )
      this.group.push(m)
    }
    this.roster()
    if (initial) return
    // Members join the rear ranks instead of spawning inside the leader.
    for (let i = previous; i < this.group.length; i++) {
      const m = this.group[i]
      m.s = this.s + m.os - 2.4
      m.x = clamp(this.x + m.ox + clamp((x - this.x) * 0.45, -5, 5), -15.5, 15.5)
      m.y += m.oy
    }
    this.joined += count
    this.emit(species[type].name + ' +' + count, 'join', x)
    if (this.counts[type] === count) this.note(species[type].name + '加入', 'join')
  }
  private restore(key: 'water' | 'energy', n: number) {
    const actual = Math.min(100 - this[key], n * (this.has('spring') ? 1.65 : 1))
    this[key] += actual
    const name = key === 'water' ? this.energyName : '体力'
    this.emit(name + (actual < 1 ? '充足' : ' +' + Math.round(actual)), 'pick')
  }
  private updateNearby() {
    const { items } = this.path
    while (this.nextItem < items.length && items[this.nextItem].originS < this.s + 140) {
      this.active.push(items[this.nextItem++])
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const it = this.active[i]
      if (it.s < this.s - 70) this.active.splice(i, 1)
      else if (it.type && it.s < this.s + 28) this.seen.add(it.type)
    }
  }
  private lose(n: number) {
    let lost = 0
    while (lost < n && this.group.length > 0) {
      const gone = this.group.pop()!
      if (gone.id === 1) this.foal = false
      lost++
    }
    this.loss += lost
    this.roster()
    return lost
  }
  hit(reason: string, strong = false) {
    if (this.state !== 'running' || this.grace > 0 || this.hurt > 0) return
    const guarding = this.gather > 0.52
    if (this.shield > 0) {
      this.shield--
      this.grace = 2.1
      this.emit('护盾抵挡了' + reason, 'safe')
      return
    }
    if (
      guarding &&
      this.energy >= 12 &&
      (!strong || this.hasRole('guard') || this.has('bond') || this.has('crest'))
    ) {
      this.energy -= this.has('bond') ? 5 : 12
      this.grace = 1.8
      this.emit('紧密队形挡住了' + reason, 'safe')
      this.evaded++
      return
    }
    if (this.story?.protect(this)) return
    const severity =
      (strong ? 1.65 : 1) *
      this.dangerLevel *
      (guarding ? 0.48 : 1) *
      (this.hasRole('guard') ? 0.76 : 1) *
      (this.mode.id === 'wild' ? 1.38 : 1)
    const victims = Math.ceil(Math.max(0.5, this.group.length * 0.072) * severity)
    this.panic = this.hasRole('lookout') ? 0.45 : 1
    if (this.foal) this.bond = Math.max(0, this.bond - 3)
    this.energy = Math.max(0, this.energy - (guarding ? 6 : 14))
    this.hurt = 1.7
    this.grace = 1.7
    const loss = this.lose(victims)
    this.emit(reason + '  −' + loss, 'hurt')
    this.note(reason + '  −' + loss, 'danger')
    if (this.group.length === 0) this.finish(false, reason)
    else if (this.group.length > 5 && !this.stray && this.rng() < 0.38) this.separate(false)
  }
  separate(young: boolean) {
    if (this.stray || this.group.length < 2) return
    const slot = young ? this.group.findIndex((m) => m.id === 1) : this.group.length - 1
    if (slot <= 0) return
    this.stray = this.group.splice(slot, 1)[0]
    this.stray.x = clamp(this.x + (this.x > 0 ? -5 : 5), -EDGE, EDGE)
    this.stray.s = this.s - 1
    this.remaining = this.has('grace') ? 24 : 12
    this.cooldown = 0
    this.roster()
    this.emit(this.strayName + '掉队了，靠近或呼唤', 'warn')
  }
  leaveChild() {
    this.lostChild = undefined
  }
  retrieve() {
    if (!this.lostChild || this.stray) return
    const m = this.lostChild
    m.x = this.x
    m.s = this.s - 1
    m.y = this.y
    this.stray = m
    this.foal = true
    this.lostChild = undefined
    this.loss = Math.max(0, this.loss - 1)
    this.recover(true)
  }
  private recover(called = false) {
    if (!this.stray) return
    const m = this.stray
    const name = this.strayName
    this.rescues++
    if (m.id === 1) {
      this.reunionTime = 4
      this.bond = Math.min(100, this.bond + 25)
      this.rescuedYoung = true
      this.story?.rescued(this, called)
    }
    this.stray = undefined
    this.group.splice(m.id === 1 ? 1 : this.group.length, 0, m)
    this.roster()
    this.emit(name + '回到了队伍', 'safe')
    this.note('接回' + name, 'rescue')
  }
  call() {
    if (this.cooldown > 0 || this.state !== 'running' || this.action?.arena) return
    this.cooldown = this.callDelay
    this.callTime = 3.5
    this.panic = 0
    this.emit('呼唤同伴', 'call')
    this.recover(true)
    const it =
      this.hunt ??
      this.active.find(
        (i) => !i.used && i.kind === 'ally' && i.s > this.s - 6 && i.s < this.s + (i.pasture ? 38 : 33)
      )
    if (it) this.touch(it)
    else this.energy = Math.min(100, this.energy + 16)
  }
  private touch(it: Item) {
    if (it.used) return
    it.used = true
    const { kind, x, count, type } = it
    switch (kind) {
      case 'supply':
        this.restore('water', this.world.id === 'tundra' ? 44 : 36)
        break
      case 'food': {
        const available = share(it, this.group.length)
        this.restore('energy', 43 * available)
        this.water = Math.min(100, this.water + 7 * available)
        break
      }
      case 'rare':
        this.shield = Math.min(3, this.shield + 1)
        this.pearls++
        this.emit('琥珀  +1 · 护盾 +1', 'rare')
        break
      case 'flow':
        this.boost = 3.1
        this.restore('energy', 24)
        break
      case 'cover':
        this.cover = 6
        this.water = Math.min(100, this.water + 17)
        this.emit(this.world.shelter + ' · 庇护 6 秒', 'safe')
        break
      case 'ally':
        if (it.pasture && !this.full) {
          this.pearls += 2
          this.story?.helpedWild(this, species[type].name)
          this.note('救下' + species[type].name + '群', 'wildlife')
          this.emit('救援成功 · 琥珀 +2，小心追击', 'warn')
        }
        this.recruit(
          type,
          count + (this.has('kin') ? 3 : 0) + (this.hasRole('kin') && this.callTime > 0 ? 2 : 0),
          x
        )
        break
      case 'rock':
        if (this.sprint && this.hasRole('power')) {
          this.emit('冲破障碍', 'safe')
          this.boost = 1.2
        } else this.hit('碰撞')
        break
      case 'fire':
        this.hit(this.world.danger, true)
        break
      case 'ambush':
      case 'hunter':
        if (this.sprint && this.energy > 0) {
          this.evaded++
          this.emit('甩开' + species[type].name, 'safe')
        } else this.hit(species[type].name + (kind === 'hunter' ? '追击' : '伏击'), kind === 'ambush')
    }
  }
  private interact(dt: number) {
    for (const i of this.active) if (i.pasture) grazing(i, i.s - this.s, dt)
    for (const it of this.active) {
      if (it.used || it.s < this.s - 7 || it.s > this.s + this.sight) continue
      const ds = it.s - this.s
      const depthGap = it.y === 0 && !isDanger(it) ? 0 : Math.abs(this.vertical - it.y)
      if (it.kind === 'hunter' || it.kind === 'ambush') {
        const chase = it.kind === 'hunter'
        const prey = stalking(it)
        if (!it.active && ds < (chase ? (prey ? 36 : 25) : 14) && ds > 0) {
          it.active = dt
          if (!prey)
            this.emit(species[it.type].name + '出没，' + (chase ? '聚拢或冲刺' : '绕过或冲刺'), 'warn')
        }
        if (it.active) {
          it.active += dt
          const speed =
            (chase ? 3.9 : 1.8) *
            (this.has('crest') ? 0.5 : 1) *
            this.dangerLevel *
            (this.night > 0.5 ? 1.18 : 1)
          it.x += clamp((prey?.x ?? this.x) - it.x, -speed * dt, speed * dt)
          if (chase) it.s -= dt * 1.1
        }
      }
      const isBad = isDanger(it)
      if (isBad && this.action?.rush) continue
      if (
        isBad &&
        (this.action?.jump ?? 0) > 0.83 &&
        Math.abs(ds) < 2.8 &&
        Math.abs(it.x - this.x) < it.r &&
        (!this.planes || depthGap < 0.79)
      ) {
        it.used = true
        this.evaded++
        this.emit('飞跃避险', 'safe')
        continue
      }
      let r = it.r * (isBad ? (this.gather > 0.5 ? 0.82 : 1) : this.ring)
      if (!isBad && this.callTime > 0 && it.kind === 'ally') r += 10
      if (this.planes && depthGap > (isDanger(it) ? 0.79 : 0.86)) continue
      if (
        Math.abs(it.x - this.x) < r &&
        Math.abs(it.s - this.s) < r * 0.65 &&
        (it.x - this.x) ** 2 + ((it.s - this.s) * 1.4) ** 2 < r * r
      ) {
        this.touch(it)
        if (this.state !== 'running') return
      }
    }
  }
  get fork() {
    return this.path.forks.find((f) => !f.chosen && f.s <= this.s + 48)
  }
  private forkChoice() {
    const f = this.fork
    if (!f || this.s < f.s) return
    if (this.x * f.safe >= 0) {
      f.chosen = 'safe'
      this.story?.fork(this, true)
      this.water = Math.min(100, this.water + 28)
      this.energy = 100
      this.emit('补给路线 · ' + this.energyName + '与体力恢复', 'safe')
      this.note('补给路线', 'power')
    } else {
      f.chosen = 'risk'
      this.story?.fork(this, false)
      this.recruit(f.type, 6 + Number(this.has('kin')) * 3, this.x)
      this.pearls += 2
      this.emit('招募路线 · 琥珀 +2，警惕追击', 'warn')
      this.note('招募路线', 'join')
      const hunter = this.world.animals.find((a) => a.role === 'hunter')!
      this.active.unshift({
        i: -1,
        s: this.s + 23,
        x: -this.x * 0.4,
        originS: this.s + 23,
        originX: -this.x * 0.4,
        kind: 'hunter',
        y: 0,
        r: 2.3,
        type: hunter.id,
        count: 0,
        wind: 0,
        active: 0,
        w: 2.3,
        used: false,
      })
    }
  }
  private hazards(dt: number) {
    const r = this.path.rivers.find((r) => r.from <= this.s && r.to > this.s)
    if (r !== this.river) {
      if (r) {
        this.note(this.world.crossing, 'ford')
        this.crossingLoss = this.loss
      } else {
        this.crossings++
        if (this.foal && this.stray?.id !== 1 && this.crossingLoss === this.loss) {
          this.bond = Math.min(100, this.bond + 8)
          this.safeCrossings++
        }
        this.note('通过' + this.world.crossing, 'safe')
        this.emit('顺利通过 · ' + this.world.crossing, 'safe')
        this.water = Math.min(100, this.water + 8)
      }
      this.river = r
    }
    this.shallow =
      !!r && Math.abs(r.lane - this.x) < this.shallowSpan && Math.abs(r.deep - this.vertical) < 0.65
    this.storm = this.path.weather.some(([a, b]) => this.s >= a && this.s < b)
    if (this.storm && !this.lastStorm)
      this.emit(this.world.storm + '来袭 · 寻找' + this.world.shelter, 'warn')
    this.lastStorm = this.storm
    if (this.storm && this.cover === 0 && !(this.world.id === 'ocean' && this.vertical > 0.63)) {
      this.extreme += dt * (this.world.id === 'tundra' ? 1 - this.gather * 0.72 : 1)
      if (this.extreme > (this.has('basalt') ? 12 : 6)) {
        this.extreme = 0
        this.hit(this.world.storm)
      }
    } else this.extreme = 0
    if (r && this.world.id === 'tundra' && !this.shallow && this.gather > 0.6 && this.group.length > 8) {
      this.heat += dt
      if (this.heat > 2.2) {
        this.energy = 0
        this.hit('冰层断裂', true)
        this.heat = 0
      }
    } else this.heat = 0
    if (this.world.id === 'ancient' && r && !this.shallow && !this.has('basalt')) {
      this.hot += dt
      if (this.hot > 2.34) {
        this.hit('热泉灼伤', true)
        this.hot = 0
      }
    } else this.hot = 0
    const wind = r && !this.shallow ? r.wind * (this.planes ? 2.8 : 1.35 + 2.6 * this.surge) : 0
    const gust =
      this.world.id === 'sky' && this.storm && !this.cover ? Math.sin(this.elapsed * 1.37) * 3.5 : 0
    this.drift = damp(
      this.drift,
      (wind + gust) * (this.story?.navigating ? 0.2 : this.has('ford') ? 0.32 : 1),
      2,
      dt
    )
  }
  private move(cmd: Command, dt: number) {
    this.gather = damp(this.gather, cmd.gather ? 1 : 0, 7, dt)
    if (this.energy <= 1) this.exhausted = true
    if (this.energy >= 16) this.exhausted = false
    const sprint = cmd.sprint && !this.exhausted
    if (sprint && !this.sprint && this.energy > 9) this.emit('冲刺', 'dash')
    this.sprint = sprint
    const cold = this.world.id === 'tundra'
    const twist = (this.hasRole('swift') ? 1.17 : 1) * (this.hasRole('guard') ? 0.94 : 1)
    const control = (this.panic > 0 ? 0.77 : 1) * twist * (1 - this.gather * 0.12)
    const axis =
      cmd.axis !== 0 ? cmd.axis : cmd.target !== undefined ? clamp((cmd.target - this.x) * 0.38, -1, 1) : 0
    this.vx = damp(this.vx, axis * 9.8 * control, cold && this.river ? 2.6 : 8, dt)
    this.x = clamp(this.x + (this.vx + this.drift) * dt, -EDGE, EDGE)
    this.vertical = this.planes ? clamp(this.vertical + cmd.vertical * dt * 1.6, -1, 1) : 0
    this.flight = damp(this.flight, Math.abs(this.vertical) > 0.995 ? 0 : cmd.vertical, 6, dt)
    this.y = 3.4 * this.vertical
    const penalty =
      this.river && !this.shallow && !this.has('ford') ? (this.hasRole('guide') ? 0.84 : 0.63) : 1
    const speed =
      5.6 * (this.has('speed') ? 1.14 : 1) * (1 - this.gather * 0.22) * (sprint ? 1.72 : cmd.brake ? 0.25 : 1)
    this.v = damp(
      this.v,
      speed *
        (this.action?.speed ?? 1) *
        penalty *
        (this.boost > 0 ? 1.38 : 1) *
        (this.hurt > 0.95 ? 0.58 : 1),
      6,
      dt
    )
    this.s = Math.min(this.path.length, this.s + this.v * dt)
    const groupedBonus = (this.has('bond') ? 6 : 2.5) * this.gather
    const energyCost = (this.has('swift') ? 0.65 : 1) * (this.hasRole('swift') ? 0.72 : 1)
    this.energy = clamp(
      this.energy + dt * (sprint ? -21 * energyCost : 4.5 + groupedBonus + (cmd.brake ? 4 : 0)),
      0,
      100
    )
    const loss =
      this.mode.cost * (1 + Math.min(140, this.group.length) / 240) * (this.hasRole('power') ? 1.12 : 1)
    const shield = this.storm && this.cover === 0 ? (this.has('ford') ? 1.28 : 1.83) : 1
    const flying = this.world.id === 'sky'
    if (flying) {
      const turbulence = (this.river && !this.shallow) || (this.storm && !this.cover)
      const steady =
        !turbulence &&
        Math.abs(this.vx) < 3.6 &&
        Math.abs(this.flight) < 0.43 &&
        !this.panic &&
        this.group.length >= 3
      this.formation = clamp(this.formation + (steady ? 0.45 : -0.85) * dt, 0, 1)
      if (this.formation > 0.8) this.energy = Math.min(100, this.energy + 4.4 * dt)
    }
    const hydration =
      (this.has('reserve') ? 0.72 : 1) *
      (cold
        ? 1.13 - this.gather * 0.44
        : this.world.id === 'ocean'
          ? 1.03 - this.vertical * 0.38
          : flying
            ? 1.19 - this.formation * (this.shallow || this.cover ? 0.51 : 0.225)
            : 1)
    if (this.planes && this.shallow) this.energy = Math.min(100, this.energy + 10 * dt)
    if (flying && this.river && !this.shallow) this.water = Math.max(0, this.water - 1.35 * dt)
    this.water = Math.max(0, this.water - dt * loss * hydration * shield * (sprint ? 2.1 : 1.46))
    if (this.water === 0) {
      this.thirst += dt
      if (this.thirst >= 13 && !(this.has('second') && !this.lastChance)) {
        this.lose(this.group.length)
        this.finish(false, this.energyName + '持续耗尽')
        return
      }
      if (this.has('second') && !this.lastChance) {
        this.lastChance = true
        this.water = 75
        this.emit('最后的希望 · ' + this.energyName + '恢复', 'safe')
      } else {
        this.hunger += dt
        if (this.hunger > 3.7) {
          this.hunger = 0
          const n = this.lose(Math.ceil(this.group.length * 0.16))
          this.emit(this.energyName + '耗尽  −' + n, 'hurt')
          if (!this.group.length) this.finish(false, this.energyName + '耗尽')
        }
      }
    } else {
      this.hunger = 0
      this.thirst = 0
    }
    if (this.rain && this.state === 'running') this.water = Math.min(100, this.water + dt * 3.6)
    if (this.water < 26 && this.lastWarn < this.elapsed) {
      this.emit(this.energyName + '不足 · 寻找' + this.world.supply, 'warn')
      this.lastWarn = this.elapsed + 9
    }
  }
  step(dt: number, cmd: Command) {
    if (this.state !== 'running') return
    this.elapsed += dt
    if (this.action?.step(this, cmd, dt) || this.state !== 'running') return
    if (
      this.foal &&
      this.stray?.id !== 1 &&
      this.gather > 0.55 &&
      (this.storm || this.river || this.panic > 0.2)
    ) {
      this.guardTime += dt
      if (this.guardTime > 1.5 && !this.guardReward) {
        this.bond = Math.min(100, this.bond + 5)
        this.guardReward = 16
        this.guardTime = 0
      }
    } else this.guardTime = 0
    for (const k of [
      'guardReward',
      'careTime',
      'careCooldown',
      'reunionTime',
      'signalTime',
      'grace',
      'hurt',
      'boost',
      'panic',
      'cover',
      'callTime',
      'cooldown',
    ] as const)
      this[k] = Math.max(0, this[k] - dt)
    if (this.has('shelter') && this.elapsed >= this.nextShield) {
      this.shield = Math.min(3, this.shield + 1)
      this.nextShield = this.elapsed + 24
    }
    this.hazards(dt)
    if (this.state !== 'running') return
    this.move(cmd, dt)
    if (this.state !== 'running') return
    this.updateNearby()
    this.forkChoice()
    this.interact(dt)
    if (this.state !== 'running') return
    if (!this.rescueEvent && this.progress > 0.156 && this.foal && !this.stray) {
      this.rescueEvent = true
      this.separate(true)
    }
    if (this.stray) {
      this.remaining -= dt
      const m = this.stray
      m.s = damp(m.s, this.s - 3, 2.3, dt)
      m.y = damp(m.y, this.y, 3, dt)
      m.phase += 8 * dt
      if (Math.abs(this.x - m.x) < 2.5) this.recover()
      else if (this.remaining <= 0) {
        this.loss++
        if (m.id === 1) {
          this.foal = false
          if (this.story?.stage === 0) this.lostChild = m
          this.story?.lost(this)
        }
        this.note(this.strayName + '走失', 'danger')
        this.emit(this.strayName + '走失了', 'hurt')
        this.stray = undefined
      }
    }
    steer(this.group, this, dt, this.world.id)
    if (this.s >= this.nextRecord) {
      this.trail.push({ x: this.x, y: this.y, s: this.s })
      this.nextRecord = this.s + 9
    }
    if (this.s >= this.path.length) this.finish(true, '')
    else if (
      this.s >= this.path.rest[this.restIndex] &&
      !this.action?.locked &&
      !this.story?.farewellTime &&
      !this.story?.echoTime &&
      !this.story?.line
    ) {
      this.state = 'choosing'
      const available = (Object.keys(this.talents) as Perk[]).filter(
        (k) => !this.taken.has(k) && !traits.some((t) => t === k)
      )
      this.choices = shuffle(this.rng, available).slice(0, 3)
      if (this.world.id === 'ancient' && this.restIndex === 0) {
        const evolving = traits.filter((k) => !this.taken.has(k))
        this.choices = [...evolving, ...this.choices].slice(0, 3)
      }
      this.emit('栖息', 'rest')
    } else this.story?.update(this, dt)
  }
  choose(p: Perk) {
    if (this.state !== 'choosing' || !this.choices.includes(p)) return
    this.taken.add(p)
    if (this.has('clutch') && !this.full) {
      const start = this.group.length
      this.recruit(this.config.starter, 4, this.x)
      for (let i = start; i < this.group.length; i++) this.group[i].young = true
      arrange(this.group, this.world.id)
    }
    this.note(this.talents[p][0], 'power')
    this.restIndex++
    this.choices = []
    this.water = Math.min(100, this.water + 18)
    this.energy = 100
    this.grace = 2
    this.state = 'running'
    this.emit(this.talents[p][0], 'evolve')
  }
  private finish(win: boolean, reason: string) {
    if (this.state === 'won' || this.state === 'lost') return
    this.state = win ? 'won' : 'lost'
    this.reason = reason
    if (this.stray) {
      if (this.stray.id === 1) this.foal = false
      this.loss++
      this.stray = undefined
    }
    this.story?.finish(this)
    this.note(win ? this.world.home : reason, 'end')
    this.emit(win ? '抵达家园' : '旅途结束', 'end')
  }
  result(now = Date.now()): RecordRun {
    if (this.state !== 'won' && this.state !== 'lost') throw Error('旅程尚未结束')
    const win = this.state === 'won',
      { world, seed, mode, lineage, starter } = this.config
    const score = Math.round(
      (this.s +
        this.group.length * 38 +
        this.pearls * 115 +
        (this.action ? this.action.medals * 75 + this.action.best * 28 : 0) +
        this.rescues * 125 +
        (win ? 500 : 0) +
        (this.foal && win ? 300 : 0)) *
        this.mode.cost
    )
    const reward =
      Math.floor(this.s / 250) + this.pearls * 2 + (this.action?.medals ?? 0) + (win ? 12 : 0) + this.rescues
    const passed = win && this.foal
    const id = now + '-' + seed
    return {
      id,
      ...(this.action
        ? { action: { wins: this.action.wins, medals: this.action.medals, best: this.action.best } }
        : {}),
      ...(this.story ? { story: this.story.result(this, passed) } : {}),
      ...(!this.config.challenge
        ? {
            kin: {
              ...this.family,
              id,
              world,
              starter,
              win,
              passed,
              foal: this.foal,
              bond: this.bond,
              care: this.care,
              rescued: this.rescuedYoung,
              safeCrossings: this.safeCrossings,
              nextGift: passed
                ? nextGift(this.bond, this.care, this.rescuedYoung, this.safeCrossings)
                : ('none' as const),
            },
          }
        : {}),
      created: now,
      world,
      seed,
      mode,
      lineage,
      starter,
      win,
      score,
      duration: this.elapsed,
      ...(this.config.challenge ? { challenge: this.config.challenge } : {}),
      length: this.path.length,
      distance: this.s,
      survived: this.group.length,
      peak: this.peak,
      loss: this.loss,
      rescues: this.rescues,
      count: { ...this.counts },
      seen: [...this.seen],
      perks: [...this.taken],
      trail: this.trail,
      events: this.events,
      foal: this.foal,
      reason: this.reason,
      pearls: this.pearls,
      reward,
      crossings: this.crossings,
      born: win ? this.campBonus : 0,
    }
  }
}
