import { child, dist, herd, type Savanna } from './model'
import { enterDelta, leaveDelta, ford } from './delta'
import { banks, gate, smooth } from './river'
import { say, meter } from './range'
import { lineageEvent } from './lineage'

// Only the two banks are save points. The shot uses a copy of the family, so
// suspending the game never saves camera coordinates as an animal's position.
export const lines = [
  '河流的方向，也改变了这个家族的命运。',
  '草原的尽头，最后一片浅水，正等着它们。',
  '夜色里，小家伙走进河湾。',
  '隔着河，它们又闻到了故乡的青草味。',
  '当年跟在身后的孩子，如今带着全家，走回了草原。',
  '它们还记得，水最浅的地方。',
]
export const durations = [4.48, 6.6, 4.13, 6.05, 6.23, 3.55]
export const events = ['croc', 'calf', 'surge', 'clan'] as const
export type Incident = (typeof events)[number]
export const junction = 4.42,
  landing = 7.52,
  end = 10.36,
  reeds = 1.78
export const fordPoint = (s: Savanna) => (s.delta?.inside ? banks[gate] : s.sites[ford])
export const nearFord = (s: Savanna) => dist(s.animals[0], fordPoint(s)) <= (s.delta?.inside ? 6 : 10)
export const routeName = (s: Savanna) => (s.delta?.inside ? '回风渡' : '南岸浅滩')
export const homeRoute = (s: Savanna) => (s.delta?.inside ? '非洲草原' : '千羽湿地')
export type Answer = {
  name: string
  cost: string
  line: string
  food?: number
  stamina?: number
  water?: number
  bond?: number
  warning?: boolean
}
export function encounter(s: Savanna, key: Incident) {
  const kid = child(s)!.name
  const options = (title: string, detail: string, a: Answer, b: Answer) => ({
    title,
    detail,
    options: [a, b],
  })
  switch (key) {
    case 'croc':
      return options(
        '水纹逆流而上',
        '鳄鱼正逼近队尾。' + kid + '还没过深水。',
        {
          name: '收队绕过芦苇',
          cost: '饱食 −6 · 亲密 +8',
          food: -6,
          bond: 8,
          line: '贴着芦苇走，鳄鱼错过了最后一双脚。',
        },
        {
          name: '带头冲过浅滩',
          cost: '体力 −16 · 亲密 +3',
          stamina: -16,
          bond: 3,
          line: '领队激起一片水花，孩子紧跟着冲了过去。',
        }
      )
    case 'calf':
      return options(
        kid + '落在了后面',
        '水流把幼崽冲向下游，它还在努力抬头。',
        {
          name: '折返接它',
          cost: '体力 −14 · 亲密 +12',
          stamina: -14,
          bond: 12,
          line: '领队游回去，用身体替' + kid + '挡住了水流。',
        },
        {
          name: '停下呼唤它',
          cost: '水分 −5 · 亲密 +6',
          water: -5,
          bond: 6,
          line: kid + '循着叫声，自己游回了家人身边。',
        }
      )
    case 'surge':
      return options(
        '上游突然涨水',
        '白沫漫过石脊。上岸等，还是顺着水势走？',
        {
          name: '绕上高岸',
          cost: '饱食 −8 · 体力 +12',
          food: -8,
          stamina: 12,
          line: '它们登上高岸，等第一波洪水过去。',
        },
        {
          name: '顺流斜渡',
          cost: '体力 −12 · 水分 +16',
          stamina: -12,
          water: 16,
          line: '一家人顺着水势，斜穿过了最急的河段。',
        }
      )
    case 'clan':
      return options(
        '陌生族群守着出口',
        '对岸的水牛压低了头。小兽还在它们身后。',
        {
          name: '让出一餐',
          cost: '饱食 −10 · 换来示警',
          food: -10,
          warning: true,
          line: '邻群让出了渡口，往后会替家族留意水下的危险。',
        },
        {
          name: '围住幼崽通过',
          cost: '体力 −15 · 亲密 +7',
          stamina: -15,
          bond: 7,
          line: '家人肩并肩，护着幼崽从牛群旁边走过。',
        }
      )
  }
}
export class Crossing {
  readonly home: boolean
  readonly count: number
  readonly night: boolean
  readonly dry: boolean
  readonly rain: boolean
  readonly line: number
  readonly event: Incident
  readonly incident: ReturnType<typeof encounter>
  readonly after: Savanna
  readonly before: Savanna
  readonly river: Savanna
  readonly out: Savanna
  time = 0
  elapsed = 0
  answer = -1
  paused = false
  skip = false
  last = -1
  constructor(
    readonly source: Savanna,
    readonly motion = true
  ) {
    const d = source.delta
    this.home = !!d?.inside
    this.count = Math.max(0, (d?.visits ?? 0) * 2 - Number(this.home))
    this.night = source.sun > 0.66
    this.dry = source.weather === 'drought' || source.weather === 'fire'
    this.rain = source.weather === 'rain' || (!!d?.inside && d.flood > 0.6)
    // Each block of four crossings has four distinct encounters. High water
    // can move a surge forward, without displacing an unseen encounter.
    const mask = this.count % 4 === 0 ? 0 : (d?.crossMask ?? 0)
    const index = (this.count + Math.floor(this.count / 4)) % 4
    const ordered = [0, 1, 2, 3].map((i) => (i + index) % 4)
    if (this.rain) ordered.unshift(2)
    this.event = events[ordered.find((i) => !(mask & (1 << i)) && i !== d?.lastFord) ?? index]
    this.incident = encounter(source, this.event)
    this.line = this.home
      ? source.generation > (d?.firstCross ?? source.generation)
        ? 4
        : this.night
          ? 2
          : 3
      : this.night
        ? 2
        : this.dry
          ? 1
          : this.count && !this.rain
            ? 5
            : 0
    this.after = structuredClone(source)
    const crossed = this.home ? leaveDelta(this.after) : enterDelta(this.after)
    if (!crossed) throw Error('渡口当前不可通行')
    const ledger = this.after.delta!
    ledger.lastFord = events.indexOf(this.event)
    ledger.crossMask = mask | (1 << events.indexOf(this.event))
    ledger.firstCross ??= source.generation
    this.before = structuredClone(source)
    this.out = structuredClone(this.after)
    this.river = structuredClone(this.home ? source : this.after)
    for (const scene of [this.before, this.out, this.river]) {
      scene.effects = []
      scene.voice = undefined
      scene.danger = scene.enemy = 0
      scene.destination = undefined
      scene.fires = []
      for (const a of herd(scene)) {
        a.speed = 0
        a.timer = 0
        a.action = 'idle'
      }
    }
    this.river.weather = this.rain || this.event === 'surge' ? 'rain' : this.dry ? 'drought' : 'sun'
  }
  get deciding() {
    return this.answer < 0 && this.time >= junction
  }
  get completed() {
    return this.time >= end
  }
  get middle() {
    return this.time >= reeds && this.time < landing
  }
  get scene() {
    return this.time < reeds ? this.before : this.middle ? this.river : this.out
  }
  get canSkip() {
    return !!this.count && !this.deciding && !this.skip
  }
  get result() {
    return this.incident.options[this.answer]
  }
  get veil() {
    const curtain = (at: number, width: number) => 1 - smooth((Math.abs(this.time - at) - 0.115) / width)
    return Math.max(curtain(reeds, 0.42), curtain(landing, 0.59))
  }
  get caption() {
    return this.elapsed < durations[this.line] + 0.24 && !this.skip ? lines[this.line] : ''
  }
  get direction() {
    return this.home ? -1 : 1
  }
  get title() {
    return this.home ? '非洲草原' : '千羽湿地'
  }
  get route() {
    return this.home ? '回风渡　→　南岸浅滩' : '南岸浅滩　→　回风渡'
  }
  step(dt: number) {
    if (this.paused) return
    this.elapsed += dt
    if (this.deciding) return
    const delta = Math.min(0.14, dt) * (this.skip ? 4.5 : 1)
    // Even accelerated shots must fully conceal the bank change.
    const cut =
      this.time < reeds ? reeds : this.time < junction ? junction : this.time < landing ? landing : end
    this.time = Math.min(cut, this.time + delta)
  }
  skipShot() {
    if (!this.canSkip) return
    this.skip = true
  }
  choose(side: number) {
    if (this.paused || !this.deciding || !Number.isInteger(side) || side < 0 || side > 1) return false
    this.answer = side
    const s = this.after,
      k = child(s)!,
      outcome = this.result,
      d = s.delta!
    for (const key of ['food', 'water', 'stamina'] as const) s[key] = meter(s[key] + (outcome[key] ?? 0))
    k.bond = meter(k.bond + (outcome.bond ?? 0))
    if (outcome.warning) d.alley++
    if (this.event === 'croc') {
      s.defended++
      if (k.memory) k.memory.defended = true
    }
    if (this.event === 'calf' && side === 0) k.hp = meter(k.hp + 8)
    lineageEvent(s, k, this.event === 'croc' ? 'guard' : 'journey', outcome.line, s.animals[0], ford)
    d.notes.unshift('第 ' + s.generation + ' 代 · ' + s.animals[0].name + ' · ' + outcome.line)
    d.notes.length = Math.min(36, d.notes.length)
    say(s, outcome.line, true)
    return true
  }
}
