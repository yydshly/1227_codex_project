import { child, dist, facing, member, type Savanna, type Point } from './model'
import { addLog, deep, fx, meter, radial, say, walkable, wet } from './range'
import { basin } from './ecology'
import { kin, lineageEvent, type MemoryKind } from './lineage'

const encounters = ['egret', 'calf', 'ambush', 'fire', 'herd', 'feast', 'nest', 'elder'] as const
type Kind = (typeof encounters)[number]
type Choice = 0 | 1
type Result = 'win' | 'miss' | 'pass'
export interface RoadEvent extends Point {
  kind: Kind
  yaw: number
  age: number
  choice?: Choice
  time: number
  goal: Point
  result?: Result
  radius: number
  onward?: Point
  note?: string
  peer?: string
  effort?: number
  held?: number
}
interface Track {
  gen: number
  kind: Kind
  side: Choice
  result: 'win' | 'miss'
  pond: number
  leader: string
  kid: string
  witness?: number
  peer?: string
}
export interface Road {
  pace: boolean
  fast: boolean
  event?: RoadEvent
  gen: number
  steps: number
  count: number
  quiet?: boolean
  seen?: Kind[]
  history: Track[]
}
export interface Card {
  title: string
  line: string
  fraction: number
  options?: [string, string]
  cue?: string
  ready?: boolean
  success?: boolean
}

// Encounters run on the same fixed clock as the surrounding wildlife.
// Approaching an animal is optional; passing it never spends a resource.
type Style = 'follow' | 'brace' | 'timing' | 'wide' | 'wait' | 'cross'
type Pick = [string, Style, string, number, MemoryKind, string]
type Scene = [string, string, Pick, Pick]
const book: Record<Kind, Scene> = {
  egret: [
    '白鹭低飞',
    '白鹭一再落地。泥里还藏着最后一汪水。',
    ['追到泉边 · 补水', 'follow', '跟到白鹭落脚的地方', 0, 'water', '循白鹭找到了残泉'],
    ['让幼鸟先喝 · 养泉', 'wide', '沿外侧走，避开鸟群', 0, 'water', '没有惊散守着水眼的鸟群'],
  ],
  calf: [
    '泥潭里的长鼻子',
    '小象还在下陷。母象听不见它的叫声。',
    ['顶它上岸 · 体力−16', 'brace', '贴住小象，等它站稳', 16, 'guard', '把幼象从泥里顶了出来'],
    ['呼唤母象 · 再等一声', 'timing', '母象抬头时回应它', 0, 'care', '用叫声把母象引回泥潭'],
  ],
  ambush: [
    '草叶下的耳朵',
    '鬣狗正兜向队尾，孩子还没发现。',
    ['迎上去 · 体力−12', 'timing', '等它们伏低再吼', 12, 'guard', '在鬣狗扑出前护住了队尾'],
    ['借草丛绕开 · 耗水', 'wide', '带孩子贴着草边绕过去', 0, 'care', '教孩子沿草丛躲开伏击'],
  ],
  fire: [
    '火舌之间',
    '两道火舌迎风合拢。远处的兽群还没撤走。',
    ['抢过缺口 · 有烫伤风险', 'cross', '缺口打开时带队冲过', 0, 'guard', '趁风向变了，冲过缺口'],
    ['压住余火 · 体力−18', 'brace', '在火线边踩住余烬', 18, 'fire', '替后来的野群踩出一条生路'],
  ],
  herd: [
    '最后一匹小斑马',
    '斑马从两侧涌来。小家伙落在队尾。',
    ['抢先穿过 · 体力−10', 'cross', '抓住两群之间的空隙', 10, 'gather', '从两群斑马间穿了过去'],
    ['等小斑马 · 让草场歇息', 'wait', '留在原地，等小斑马跟上', 0, 'care', '等最后一匹小斑马追上了母亲'],
  ],
  feast: [
    '鬣狗离开的几秒',
    '一只受伤的瞪羚还在喘息。鬣狗转身了。',
    ['争食 · 兽群迁离', 'follow', '赶到鬣狗留下的食物旁', 0, 'gather', '抢在鬣狗前填饱了肚子'],
    ['替它解围 · 体力−12', 'timing', '趁鬣狗回头把它引开', 12, 'guard', '让受伤的瞪羚有机会逃走'],
  ],
  nest: [
    '一窝还温热的蛋',
    '草茎在摇。亲鸟被赶走，蹄声越来越近。',
    ['守住鸟巢 · 体力−10', 'brace', '留在鸟巢前，挡住野群', 10, 'guard', '守在一窝鸟蛋前，直到亲鸟回来'],
    ['带孩子绕开 · 耗水', 'wide', '绕过低草，不留下脚印', 0, 'care', '教孩子绕开还没孵化的鸟巢'],
  ],
  elder: [
    '风里熟悉的声音',
    '一声短，两声长。路旁传来熟悉的呼唤。',
    ['请它领路 · 找吃的', 'follow', '跟紧领路的长辈', 0, 'gather', '跟着长辈找到了食物'],
    ['传给孩子 · 学习回应', 'timing', '听完长音再让孩子回应', 0, 'care', '把认亲的声音教给了孩子'],
  ],
}
const offerTime = 3.15
const windowTime = 8.5
const action = (v: RoadEvent) => book[v.kind][v.choice === 1 ? 3 : 2]
const option = (s: Savanna, kind: Kind, i: Choice) => {
  if (kind === 'feast' && !s.pride && i === 0) return '抢占嫩草 · 兽群迁离'
  return book[kind][i === 0 ? 2 : 3][0]
}
function active(s: Savanna) {
  const b = s.eco?.saga
  const l = s.pride
  return !!(
    s.eco?.rush ||
    s.eco?.enemy ||
    s.eco?.chase ||
    s.enemy ||
    (b && (b.phase !== 'idle' || b.mentor || b.left > 0)) ||
    (l && (l.raid || l.meat || l.sneak || (l.team && l.team.phase !== 'idle'))) ||
    s.animals[0].action === 'pounce' ||
    s.animals[0].action === 'charge'
  )
}
function unsafe(s: Savanna) {
  const p = s.animals[0]
  return (
    s.water < 12 ||
    s.food < 12 ||
    p.hp < 28 ||
    s.fires.some((f) => f.r > 0.1 && dist(p, f) < f.r + 8) ||
    s.animals.some(
      (a) =>
        a.role === 'hunter' &&
        (a.action === 'warn' || a.action === 'pounce' || a.action === 'stalk') &&
        dist(p, a) < 16
    )
  )
}
function roadState(s: Savanna) {
  const r = s.road
  if (!r || r.gen !== s.generation)
    s.road = {
      gen: s.generation,
      pace: r?.pace ?? true,
      quiet: r?.quiet,
      steps: 0,
      count: 0,
      fast: false,
      history: r?.history ?? [],
      seen: r?.seen ?? [],
    }
  return s.road!
}
export function togglePace(s: Savanna) {
  if (s.generation < 2 || !s.eco) return
  const r = roadState(s)
  r.pace = !r.pace
  r.fast = false
  say(s, r.pace ? '快行已开 · 安全长路会自动加快' : '快行已关 · 按原速旅行')
}
// Clock scaling affects the entire ecosystem, not just the player. A distant
// destination and a clear path are required; fighting and chores stay at 1x.
export function travelRate(s: Savanna, manual: boolean, watching: boolean) {
  const r = s.road,
    p = s.animals[0]
  if (!r || r.gen !== s.generation) return 1
  const was = r.fast
  r.fast = false
  if (watching || s.status !== 'playing' || active(s) || unsafe(s)) return 1
  const v = r.event
  if (v && !v.result) return v.choice === undefined && !manual ? 0.49 : 1
  if (v?.result && v.result !== 'pass') return 1
  if (s.generation < 2 || manual || !s.destination || !r.pace || deep(p) || s.stamina < 18) return 1
  if (child(s) && dist(p, child(s)!) > 13) return 1
  const far = dist(p, s.destination)
  if (far < (was ? 8 : 16)) return 1
  r.fast = true
  return far > 28 ? 2.6 : 1.9
}

const travelTypes: Record<Kind, MemoryKind> = {
  egret: 'water',
  calf: 'care',
  ambush: 'guard',
  fire: 'fire',
  herd: 'gather',
  feast: 'hunt',
  nest: 'care',
  elder: 'kin',
}
function familyVoice(s: Savanna) {
  return s.lineage?.members.find(
    (a) => a.left && a.aid && a.aid.until >= s.generation && a.kind === s.animals[0].kind
  )?.name
}
function pick(s: Savanna, d: Point, r: Road) {
  const b = basin(s, d)!,
    p = s.animals[0],
    k = kin(s, p)
  const recent = r.seen ?? []
  const memory = r.history.find((t) => t.gen === s.generation - 1 && t.result === 'win')
  const score: Record<Kind, number> = {
    egret: (s.water < 48 ? 46 : 0) + (b.wet < 40 ? 22 : 0) + (wet(d) ? 25 : 0),
    calf: (s.weather === 'rain' || b.wet > 76 ? 29 : 8) + (s.eco!.friends ? 10 : 0),
    ambush: (b.pressure > 40 ? 29 : 4) + (s.sun > 0.7 ? 15 : 0),
    fire: s.weather === 'fire' || b.burn > 0 ? 64 : s.weather === 'drought' ? 24 : -1000,
    herd: b.pressure * 0.72 + (s.eco!.front === b.pond ? 10 : 0),
    feast: (s.food < 48 ? 47 : 0) + (k.lesson === 'hunt' ? 12 : 2),
    nest: (s.weather === 'rain' ? 20 : 2) + (s.sun < 0.3 ? 16 : 0),
    elder: familyVoice(s) ? (s.eco!.saga?.records[0]?.helper ? 30 : 9) : -1000,
  }
  // The road should set up a different problem from the next objective.
  const saga = s.eco!.saga
  const job = saga?.arc && saga.choice !== -1 ? saga.arc.arms[saga.choice][s.eco!.step] : undefined
  if (job === 'break') score.fire -= 180
  if (job === 'herd' || job === 'circle' || job === 'drive') score.herd -= 180
  if (job === 'echo') score.elder -= 180
  if (job === 'seep') score.egret -= 180
  if (job === 'guard') score.ambush -= 180
  if (job === 'escort') score.calf -= 180
  // A debt to the wild can lead the next family to a different species.
  if (memory) {
    const echo: Record<Kind, Kind> = {
      egret: 'nest',
      nest: 'egret',
      ambush: 'elder',
      calf: 'herd',
      fire: 'calf',
      herd: 'feast',
      feast: 'ambush',
      elder: 'calf',
    }
    score[echo[memory.kind]] += memory.side ? 28 : 15
  }
  for (const [i, key] of encounters.entries()) {
    const j = recent.indexOf(key)
    if (j >= 0) score[key] -= j < 3 ? 130 : 40 - j * 3
    if (k.memories.some((m) => m.kind === travelTypes[key])) score[key] += 7
    const x =
      Math.round(d.x / 8) + Math.round(d.z / 9) * 17 + s.generation * 37 + p.id * 11 + r.count * 5 + i * 7919
    score[key] += (Math.imul(x ^ (x >>> 3), 2654435761) >>> 0) % 19
  }
  return [...encounters].sort((a, b) => score[b] - score[a])[0]
}

const sceneName = (v: { kind: Kind; peer?: string }) =>
  v.kind === 'elder' && v.peer ? v.peer + '的呼声' : book[v.kind][0]
function inherited(t: Track) {
  if (t.kind === 'egret' || t.kind === 'nest') return '识水'
  if (t.kind === 'calf' || t.kind === 'ambush' || t.kind === 'fire' || (t.kind === 'feast' && t.side === 1))
    return '护群'
  if ((t.kind === 'elder' && t.side === 1) || (t.kind === 'herd' && t.side === 1)) return '应答'
  return '觅食'
}
export function inheritRoad(s: Savanna) {
  if (!s.road || s.road.gen === s.generation) return
  const r = roadState(s)
  const t = r.history.find(
    (a) =>
      a.gen === s.generation - 1 &&
      a.result === 'win' &&
      (a.witness !== undefined ? a.witness === s.animals[0].id : a.kid === s.animals[0].name)
  )
  if (!t) return
  const b = basin(s, s.sites[t.pond])!
  const gift = inherited(t)
  let message = ''
  if (gift === '识水') {
    b.wet = meter(b.wet + 18)
    s.sites[b.pond].stock = meter(s.sites[b.pond].stock + 24)
    s.water = meter(s.water + 15)
    message = '跟着白鹭认出了水眼，水分 +15'
  } else if (gift === '护群') {
    s.eco!.dodge = 'ready'
    message = '记得怎样保护孩子，幼崽可闪避一次'
  } else if (gift === '应答') {
    const k = child(s)
    if (k) k.bond = meter(k.bond + 18)
    message = '用旧呼声安抚了幼崽，亲密 +18'
  } else {
    if (s.pride) s.eco!.stock = Math.min(4, s.eco!.stock + 1)
    else s.hay = Math.min(24, s.hay + 1)
    message = '认出了旧食路，带回一份储备'
  }
  const story = '第 ' + s.generation + ' 代 · ' + t.kid + '还记得「' + sceneName(t) + '」。' + message + '。'
  addLog(s, story)
  s.eco!.chronicle.unshift(story)
  s.eco!.chronicle.length = Math.min(36, s.eco!.chronicle.length)
  lineageEvent(s, s.animals[0], 'journey', message + '。', undefined, t.pond)
}
export function roadJournal(s: Savanna) {
  const recent = s.road?.history.slice(0, 4) ?? []
  return recent.map(
    (t) =>
      '第' +
      t.gen +
      '代 · ' +
      sceneName(t) +
      '　' +
      (t.result === 'miss'
        ? t.leader + '没能赶上。'
        : t.leader +
          book[t.kind][t.side === 0 ? 2 : 3][5] +
          '。' +
          (t.kid ? t.kid + '学到' + inherited(t) + '。' : ''))
  )
}
function benefit(s: Savanna, v: RoadEvent) {
  const p = s.animals[0],
    k = child(s),
    e = s.eco!,
    b = basin(s, v)!,
    d = s.sites[b.pond]
  const first = v.choice === 0
  const young = k && dist(k, p) < 15 ? k : undefined
  function rest(n: number) {
    b.pressure = meter(b.pressure - n)
    for (const q of s.sites) if (q.kind === 'grass' && basin(s, q) === b) q.stock = meter(q.stock + n)
  }
  function supply(n: number) {
    const plus = Math.min(100 - s.food, n)
    s.food = meter(s.food + n)
    if (plus < n * 0.55) {
      if (s.pride && e.stock < 4) {
        e.stock++
        return '巢中存粮 +1'
      }
      if (!s.pride && s.hay < 24) {
        s.hay++
        return '干草 +1'
      }
    }
    return '饱食 +' + Math.round(plus)
  }
  if (young) {
    young.bond = meter(young.bond + 6)
    young.mood = Math.max(young.mood, 12)
    lineageEvent(s, young, action(v)[4], '跟着' + p.name + action(v)[5] + '。', p, b.pond)
  }
  lineageEvent(s, p, 'journey', action(v)[5] + '。', young, b.pond)
  switch (v.kind) {
    case 'egret':
      if (first) {
        s.water = meter(s.water + 34)
        s.drinks++
        b.wet = meter(b.wet - 9)
        b.pressure = meter(b.pressure + 6)
        return '水分 +34，泉眼变浅了'
      }
      d.stock = meter(d.stock + 25)
      b.wet = meter(b.wet + 15)
      return d.name + '蓄水，幼鸟活了下来'
    case 'calf':
      if (first) {
        e.shield = true
        e.friends = Math.max(1, e.friends)
        return '象群会替家人挡下一击'
      }
      rest(14)
      b.wet = meter(b.wet + 9)
      s.water = meter(s.water + 18)
      return '母象挖开了泉眼，水分 +18'
    case 'ambush':
      if (first) {
        e.dodge = 'ready'
        return '幼崽可躲过一次扑击'
      }
      if (young) young.hp = meter(young.hp + 20)
      rest(12)
      return '甩掉鬣狗，幼崽生命 +20'
    case 'fire':
      if (first) {
        s.stamina = meter(s.stamina + 24)
        return '全家安全穿过，体力 +24'
      }
      b.burn = 0
      s.fires = s.fires.filter((f) => dist(f, v) > 18)
      rest(20)
      return '余烬熄灭，嫩草开始发芽'
    case 'herd':
      if (first) {
        b.pressure = meter(b.pressure + 9)
        return '赶在兽群前面，' + supply(22)
      }
      rest(27)
      return '小斑马归队，水草压力 −27'
    case 'feast':
      if (first) {
        b.pressure = meter(b.pressure + 23)
        return supply(36) + '，水草压力 +23'
      }
      rest(21)
      e.dodge = 'ready'
      return '瞪羚脱险，孩子学会闪避'
    case 'nest':
      if (first) {
        rest(16)
        b.wet = meter(b.wet + 14)
        s.water = meter(s.water + 16)
        return '亲鸟领你找到水，水分 +16'
      }
      if (young) young.bond = meter(young.bond + 12)
      return '鸟蛋完好，幼崽亲密额外 +12'
    case 'elder':
      if (first) return '长辈认出了旧食路，' + supply(27)
      if (young) young.bond = meter(young.bond + 15)
      s.animals.filter(member).forEach((a) => (a.hp = meter(a.hp + 15)))
      return '学会亲人的呼声，全家生命 +15'
  }
}

function finish(s: Savanna, v: RoadEvent, result: Result, interrupted = false) {
  const r = s.road!,
    p = s.animals[0],
    k = child(s)
  if (v.result) return
  v.result = result
  v.time = 0
  if (v.choice !== undefined) {
    if (result !== 'pass') {
      const young = k && dist(k, p) < 15 ? k : undefined
      const t: Track = {
        kind: v.kind,
        gen: s.generation,
        side: v.choice,
        result,
        pond: basin(s, v)!.pond,
        leader: p.name,
        kid: young?.name ?? '',
        witness: young?.id,
        peer: v.peer,
      }
      r.history.unshift(t)
      if (r.history.length > 24) r.history.length = 24
      if (result === 'win') {
        v.note = benefit(s, v)
        fx(s, p, 'star', 1.3)
        if (young) fx(s, young, 'heart', 1.6)
      } else if (v.kind === 'fire' && v.choice === 0) {
        p.hp = Math.max(1, p.hp - 7)
        v.note = '错过风口，生命 −7'
      } else v.note = '没能赶上，继续原来的旅程'
      addLog(s, sceneName(v) + ' · ' + v.note)
    }
    if (!interrupted && v.onward) s.destination = { ...v.onward }
    else if (!interrupted && s.destination && dist(s.destination, v.goal) < 1) s.destination = undefined
  }
  delete v.onward
  if (result === 'pass') v.note = '把路留给它们，继续出发'
}
function aligned(s: Savanna, v: RoadEvent) {
  return dist(s.animals[0], v.goal) <= v.radius
}
function beat(v: RoadEvent) {
  const stride = action(v)[1] === 'cross' ? 2.65 : 2.25
  return ((v.time + 0.15) % stride) / stride
}
function timing(v: RoadEvent) {
  const style = action(v)[1]
  return style === 'cross' || style === 'timing'
}
function ready(s: Savanna, v: RoadEvent) {
  return aligned(s, v) && beat(v) > 0.46 && beat(v) < 0.91
}
export function roadOrder(s: Savanna, key: string) {
  if (!s.eco || s.status !== 'playing') return false
  if (key === 'pace') {
    togglePace(s)
    return true
  }
  const v = s.road?.event
  if (key === 'road:quiet') {
    const r = roadState(s)
    r.quiet = !r.quiet
    if (r.quiet && v) finish(s, v, 'pass')
    return true
  }
  if (!v || v.result) return false
  if (key === 'road:pass') {
    finish(s, v, 'pass')
    return true
  }
  const p = s.animals[0]
  if (v.choice !== undefined) {
    if (key !== 'road:act' && key !== 'use') return false
    if (!timing(v)) return true
    if (ready(s, v)) finish(s, v, 'win')
    else if (!aligned(s, v)) s.destination = { ...v.goal }
    else {
      v.effort = (v.effort ?? 0) + 1
      if (v.effort >= 3) finish(s, v, 'miss')
    }
    return true
  }
  if (key !== 'road:0' && key !== 'road:1') return false
  const side = key === 'road:0' ? 0 : 1
  const [, , , cost] = book[v.kind][side === 0 ? 2 : 3]
  if (s.stamina < cost || (side === 1 && ['nest', 'ambush'].includes(v.kind) && s.water <= 6)) {
    say(s, '体力或水分不足，先歇一歇')
    return true
  }
  v.choice = side
  v.time = 0
  v.onward = s.destination ? { ...s.destination } : undefined
  v.radius = action(v)[1] === 'brace' ? 2.45 : 3.3
  s.stamina = meter(s.stamina - cost)
  const style = action(v)[1]
  let offset = 0
  if (style === 'wide') {
    offset = 6.7
    if (v.kind !== 'egret') s.water = meter(s.water - 6)
  }
  const at = style === 'wait' ? p : timing(v) ? radial(v, v.yaw, -3) : radial(v, v.yaw + Math.PI / 2, offset)
  v.goal = walkable(p, at)
  s.destination = style === 'wait' ? undefined : { ...v.goal }
  rattle(s, v)
  return true
}
function rattle(s: Savanna, v: RoadEvent) {
  fx(s, v.goal, action(v)[1] === 'wide' ? 'grass' : timing(v) ? 'call' : 'star', 1.1)
}

export function roadCard(s: Savanna): Card | undefined {
  const v = s.road?.event
  if (!v) return
  const title = sceneName(v)
  if (v.result)
    return {
      title,
      line: v.note ?? '',
      fraction: 1 - v.time / 2.65,
      success: v.result === 'pass' ? undefined : v.result === 'win',
    }
  if (v.choice === undefined) {
    const msg = book[v.kind][1]
    const blocked = s.feed === '体力或水分不足，先歇一歇' && s.until > s.t
    return {
      title,
      line: blocked ? s.feed : v.kind === 'feast' && !s.pride ? '鬣狗正盯着受伤的瞪羚。草甸空出来了。' : msg,
      fraction: 1 - v.age / offerTime,
      options: [option(s, v.kind, 0), option(s, v.kind, 1)],
    }
  }
  const [, style, hint] = action(v)
  const near = aligned(s, v),
    now = ready(s, v)
  const act = timing(v)
  const how =
    style === 'cross'
      ? '穿过缺口'
      : v.kind === 'ambush'
        ? '现在吼退'
        : v.kind === 'feast'
          ? '引开鬣狗'
          : '现在回应'
  const here = style === 'wait' || style === 'brace'
  const line = near
    ? hint + (here ? ' · ' + Math.ceil(Math.max(0, duration(v) - (v.held ?? 0))) + '秒' : '')
    : hint + ' · ' + Math.ceil(dist(s.animals[0], v.goal)) + '米'
  return {
    title,
    line,
    fraction: 1 - v.time / windowTime,
    cue: act
      ? near
        ? now
          ? how
          : '等候时机' + (v.effort ? ' · 余' + (3 - v.effort) + '次' : '')
        : '靠近青圈'
      : undefined,
    ready: act && now,
  }
}
function duration(v: RoadEvent) {
  switch (action(v)[1]) {
    case 'wait':
      return 2.7
    case 'brace':
      return 1.9
    case 'follow':
      return 0.64
    default:
      return 0.3
  }
}
function visit(s: Savanna, v: RoadEvent, dt: number, manual: boolean) {
  const p = s.animals[0]
  v.age += dt
  if (v.result) {
    v.time += dt
    if (v.time >= (v.result === 'pass' ? 0.68 : 2.65)) delete s.road!.event
    return
  }
  if (
    active(s) ||
    s.status !== 'playing' ||
    !child(s) ||
    (v.choice !== undefined && s.destination && dist(s.destination, v.goal) > 1.25)
  ) {
    finish(s, v, 'pass', true)
    delete s.road!.event
    return
  }
  if (v.choice === undefined) {
    if (v.age > offerTime || dist(p, v) > 22) finish(s, v, 'pass')
    return
  }
  v.time += dt
  const style = action(v)[1]
  if (manual && v.onward) delete v.onward
  if (v.time >= windowTime || dist(p, v) > 27) {
    finish(s, v, 'miss')
    return
  }
  // The animal flies or trots a little further. Pointing the joystick always
  // takes control back; a player can also simply move away.
  if (style === 'follow' && v.time < 2.25) {
    const a = radial(v, v.yaw + 0.38 * Math.sin(v.time * 2), v.time * 2.52)
    v.goal = walkable(p, a)
    if (!manual && (s.destination || dist(p, v.goal) < 4)) s.destination = { ...v.goal }
  }
  if (timing(v)) return
  const arrived = aligned(s, v) && (style !== 'follow' || v.time > 1.45)
  v.held = arrived ? (v.held ?? 0) + dt : 0
  if (v.held >= duration(v)) finish(s, v, 'win')
}
export function roadTick(s: Savanna, dt: number, walked: number, manual = false) {
  if (!s.eco || (s.generation === 1 && s.eco.step < 1 && !s.road?.event)) return
  const r = roadState(s)
  if (r.event) {
    visit(s, r.event, dt, manual)
    return
  }
  const p = s.animals[0],
    k = child(s),
    e = s.eco
  if (
    r.quiet ||
    s.status !== 'playing' ||
    !k ||
    r.count >= (s.generation === 1 ? 1 : 3) ||
    e.outing >= 0 ||
    (e.story === 'seeds' && e.step % 2 === 1) ||
    walked < 0.02 ||
    walked > 1 ||
    (!manual && !s.destination) ||
    active(s) ||
    unsafe(s) ||
    deep(p) ||
    e.escort ||
    e.saga?.choice === -1 ||
    (s.pride && !s.pride.follow) ||
    k.hp < 16 ||
    dist(k, p) > 15
  )
    return
  r.steps = Math.min(180, r.steps + walked)
  const leg = s.destination ? dist(p, s.destination) : 0
  if (
    r.steps <
      (r.count === 0
        ? 10
        : r.count === 1
          ? 55 + ((s.generation * 7 + p.id) % 26)
          : 72 + ((s.generation + p.id) % 34)) ||
    (!manual && leg < 17)
  )
    return
  const yaw = s.destination ? facing(p, s.destination) : p.yaw
  let at = walkable(p, radial(p, yaw, 11))
  if (s.animals.some((a) => a.kind !== 'egret' && dist(a, at) < 2.5)) {
    for (const angle of [0.35, -0.35, 0.6, -0.6]) {
      const q = walkable(p, radial(p, yaw + angle, 11))
      if (!deep(q) && !s.animals.some((a) => a.kind !== 'egret' && dist(a, q) < 2.5)) {
        at = q
        break
      }
    }
  }
  if (dist(p, at) < 8 || deep(at) || s.fires.some((f) => f.r > 0.3 && dist(at, f) < f.r + 5)) return
  const kind = s.generation === 1 ? (s.water < 55 ? 'egret' : 'nest') : pick(s, at, r)
  r.event = {
    ...at,
    kind,
    age: 0,
    time: 0,
    goal: { ...at },
    yaw,
    radius: 3,
    peer: kind === 'elder' ? familyVoice(s) : undefined,
  }
  r.steps = 0
  r.fast = false
  r.count++
  r.seen = [kind, ...(r.seen ?? [])].slice(0, 6)
}
export function validRoad(s: Savanna) {
  const r = s.road
  if (r === undefined) return true
  const n = (x: number, hi: number, lo = 0) => Number.isFinite(x) && x >= lo && x <= hi
  const int = (x: number, hi: number, lo = 0) => Number.isInteger(x) && n(x, hi, lo)
  const name = (x: string | undefined, max = 22) =>
    typeof x === 'string' && x.length <= max && !/[<>&"'\x00-\x1f]/.test(x)
  const point = (d: Point) => !!d && n(d.x, 96, -96) && n(d.z, 96, -96)
  if (
    !s.eco ||
    !r ||
    !int(r.gen, s.generation, 1) ||
    !int(r.count, 3) ||
    !n(r.steps, 180) ||
    typeof r.fast !== 'boolean' ||
    typeof r.pace !== 'boolean' ||
    (r.quiet !== undefined && typeof r.quiet !== 'boolean')
  )
    return false
  if (
    r.seen !== undefined &&
    (!Array.isArray(r.seen) || r.seen.length > 6 || !r.seen.every((q) => encounters.includes(q)))
  )
    return false
  if (
    !Array.isArray(r.history) ||
    r.history.length > 24 ||
    !r.history.every(
      (a) =>
        a &&
        int(a.gen, s.generation, 1) &&
        int(a.side, 1) &&
        ['win', 'miss'].includes(a.result) &&
        encounters.includes(a.kind) &&
        int(a.pond, 33) &&
        s.sites[a.pond].kind === 'pond' &&
        name(a.leader) &&
        name(a.kid) &&
        (a.witness === undefined || int(a.witness, s.seq, 1)) &&
        (a.peer === undefined || name(a.peer))
    )
  )
    return false
  const v = r.event
  return (
    v === undefined ||
    (!!v &&
      point(v) &&
      point(v.goal) &&
      encounters.includes(v.kind) &&
      n(v.yaw, 1e8, -1e8) &&
      n(v.age, 20) &&
      n(v.time, 9) &&
      n(v.radius, 4, 1) &&
      (v.choice === undefined || int(v.choice, 1)) &&
      (v.result === undefined ||
        v.result === 'pass' ||
        (v.choice !== undefined && ['miss', 'win'].includes(v.result))) &&
      (v.onward === undefined || point(v.onward)) &&
      (v.peer === undefined || name(v.peer)) &&
      (v.note === undefined || name(v.note, 110)) &&
      (v.effort === undefined || int(v.effort, 3)) &&
      (v.held === undefined || n(v.held, 4)))
  )
}
export { beat as roadBeat, timing as roadTiming, duration as roadDuration }
