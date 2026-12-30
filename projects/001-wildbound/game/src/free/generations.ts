import { inheritRoad } from './road'
import { arrive } from './settlement'
import { handoffFamily, lineageEvent } from './lineage'
import {
  beginSaga,
  cancelChallenge,
  sagaJourney,
  sagaPoint,
  sagaProgress,
  sagaTarget,
  sagaUse,
  tickSaga,
} from './saga'
import { away, workHint } from './prideWork'
import { learned, lessonHint } from './learning'
import { dodge } from './chase'
import {
  child,
  dist,
  facing,
  riverX,
  riverHalf,
  type Point,
  type Savanna,
  type Ecology,
  type Site,
  type Animal,
} from './model'
import { addLog, approach, fx, meter, nearest, onSite, radial, say, spawn, wet } from './range'
import { clamp } from '../core/math'
import { seedEcology } from './ecology'

const stories = {
  spring: {
    title: '旱季学堂',
    stages: ['带幼崽登上岩台', '一起找出井水', '在树荫下开辟避火地', '带孩子度过火季'],
    reward: '守护过的泉眼和林地会留给后代。林地能挡火、疗伤。',
  },
  elephant: {
    title: '小象归途',
    stages: ['接近落单的小象', '护送小象去饮水', '护送它回到象群'],
    reward: '结识象群。日后遭遇抢食或猎手突袭时，每代能获救一次。',
  },
  passage: {
    title: '渡河安家',
    stages: ['带幼崽到浅滩集结', '沿浅滩抵达对岸', '在新的巢址安家'],
    reward: '记住浅滩的水路。家族此后游水消耗降低，也更能抵御急流。',
  },
  seeds: {
    title: '焦土新芽',
    stages: ['到水源浸湿种子', '把种子带到退化草场', '带来第二趟水', '给幼苗浇水'],
    reward: '养护过的草场此后再生更快，吸引野群回到这里。',
  },
}
type Story = keyof typeof stories
const chapters: Story[] = ['spring', 'elephant', 'passage', 'seeds']
// The rotating value is used only to recognize the shape of old 1.7 saves.
export const previousChapter = (n: number) => chapters[(n - 1) % chapters.length]
export const chapter = (n: number) => chapters[n - 1] as Story | undefined
export interface Journey {
  title: string
  step: string
  hint: string
  detail: string
  stages: string[]
  done: number
  next: string
  reward: string
  age: number
  ready: boolean
}
export function journeyInfo(s: Savanna): Journey | undefined {
  const e = s.eco,
    k = child(s)
  if (!e) return
  const story = e.saga ? sagaJourney(s) : stories[e.story as Story]
  const practice = e.saga
    ? []
    : [
        e.trips.length ? '记住水路 · ' + s.sites[e.trips[0]].name : '成长 35% · 记住水路',
        '成长 72% · 林地防卫',
      ]
  const stages = [
    ...story.stages.slice(0, e.step),
    ...practice.slice(0, e.trips.length),
    ...(e.outing >= 0 ? practice.slice(e.trips.length, e.trips.length + 1) : []),
    ...story.stages.slice(e.step),
    ...practice.slice(e.trips.length + Number(e.outing >= 0)),
  ]
  const done = e.step + e.trips.length
  return {
    title: e.outing >= 0 ? '野外实践' : story.title,
    step: stages[done] ?? '准备接班',
    hint: advice(s),
    detail: e.saga ? sagaJourney(s).detail : description(s),
    stages,
    done,
    next: nextStory(s),
    reward: story.reward,
    age: Math.floor((k?.age ?? 0) * 100),
    ready: fieldReady(s),
  }
}
export function fieldReady(s: Savanna) {
  const e = s.eco
  return (
    !e ||
    ((e.saga ? e.saga.choice !== -1 : e.trips.length === 2) &&
      e.step === e.route.length &&
      (child(s)?.age ?? 0) >= 1)
  )
}

const current = (s: Savanna) => s.eco
const point = (s: Savanna) => s.animals[0]
const find = (s: Savanna, id: number) => (id ? s.animals.find((a) => a.id === id) : undefined)
const active = (s: Savanna) => !!child(s) && s.home >= 0 && (!s.pride || s.pride.shared > 0)
const nearKid = (s: Savanna) => {
  const k = child(s)
  return !!k && k.hp > 0 && dist(k, point(s)) < 12 && (!s.pride || s.pride.follow)
}
const pushOnce = (ids: number[], id: number) => {
  if (!ids.includes(id)) ids.push(id)
}
const safeWater = (s: Savanna, p: Point) =>
  wet(p) || s.sites.some((d) => (d.kind === 'pond' || d.kind === 'well') && d.stock > 5 && onSite(p, d))
export const refuge = (s: Savanna, p: Point) =>
  s.eco?.refuge.some((id) => onSite(p, s.sites[id], 0.45)) ?? false

function routes(s: Savanna, story: Story) {
  const east = (s.sites[s.home] ?? point(s)).x > 38
  const round = Math.floor((s.generation - 1) / 4)
  switch (story) {
    case 'spring':
      return east ? [25, 20, 28, 28] : round % 2 ? [19, 6, 8, 8] : [5, 6, 33, 33]
    case 'elephant':
      return east ? [25, 22, 20] : round % 2 ? [14, 6, 8] : [4, 6, 8]
    case 'passage':
      return east ? [21, 21, 12] : [22, 22, 23]
    case 'seeds': {
      const options = s.sites.filter((d) => d.kind === 'grass' && d.x > 38 === east)
      const score = (d: Site) =>
        d.stock + (s.eco?.nursery.includes(d.id) ? 150 : 0) + dist(point(s), d) * 0.22
      options.sort((a, b) => score(a) - score(b))
      const grass = options[0].id,
        source = east ? 22 : 6
      return [source, grass, source, grass]
    }
  }
}
function releaseEscort(s: Savanna) {
  const e = s.eco
  if (!e) return
  for (const id of [e.escort, e.mother, e.enemy]) {
    const i = s.animals.findIndex((a) => a.id === id)
    if (i > 0) s.animals.splice(i, 1)
  }
  e.escort = e.mother = e.enemy = 0
}
// The family keeps its work on the land, but a new calf must grow up
// and complete both lessons itself. An interrupted escort can resume.
export function resetChildProgress(s: Savanna) {
  const e = current(s)
  if (!e) return
  if (e.saga) {
    cancelChallenge(s)
    delete e.saga.mentor
    delete e.saga.sparred
  }
  if (e.outing >= 0 && e.enemy) dismissThief(s)
  e.outing = -1
  e.trips = []
  delete e.dodge
  delete e.chase
  e.work = 0
  e.walked = 0
  e.stops = []
  e.last = undefined
  e.born = s.t
  e.target = -1
}
export function startGeneration(s: Savanna) {
  const old = s.eco
  releaseEscort(s)
  const story = chapter(s.generation)
  const e: Ecology = (s.eco = {
    basins: old?.basins ?? [],
    season: old?.season ?? 1,
    front: old?.front ?? 0,
    chronicle: old?.chronicle ?? [],
    born: s.t,
    story: story ?? 'pool',
    past: old?.past ?? {
      calmed: old?.chronicle.some((t) => t.includes('受惊的豆芽')) ?? false,
      ford: old?.chronicle.some((t) => t.includes('上游浅滩')) ? 21 : 22,
    },
    trips: [],
    outing: -1,
    step: 0,
    target: -1,
    route: story ? routes(s, story) : [],
    escort: 0,
    mother: 0,
    enemy: 0,
    threat: 0,
    trust: 100,
    timer: 0,
    sheltered: false,
    firePassed: false,
    walked: 0,
    stops: [],
    springs: old?.springs ?? [],
    nursery: old?.nursery ?? [],
    refuge: old?.refuge ?? [],
    friends: old?.friends ?? 0,
    crossings: old?.crossings ?? 0,
    rescued: old?.rescued ?? 0,
    started: s.t,
    weather: s.weather,
    work: 0,
    stock: old?.stock ?? 0,
    shield: !!old?.friends,
    warned: false,
  })
  if (!old) seedEcology(s)
  handoffFamily(s)
  inheritRoad(s)
  if (!story) {
    if (e.past?.vow === 'kin') {
      if (s.pride) e.stock = Math.min(4, e.stock + 1)
      else s.hay = Math.min(24, s.hay + 1)
      s.water = meter(s.water + 10)
      addLog(s, '第十代留下的归途 · 家中有存粮，水分 +10。')
    }
    beginSaga(s, old?.saga)
    return
  }
  if (story === 'elephant') {
    const source = s.sites[e.route[0]],
      home = s.sites[e.route[2]]
    const baby = spawn(s, 'elephant', 'wild', source.x, source.z, '豆芽')
    baby.age = 0.29
    baby.action = 'watch'
    baby.hp = 100
    const mother = spawn(s, 'elephant', 'wild', home.x + 1.5, home.z + 1, '长穗')
    mother.action = 'watch'
    e.escort = baby.id
    e.mother = mother.id
    addLog(s, '象群走远了，豆芽还在' + source.name + '等妈妈。')
  }
  addLog(s, '第 ' + s.generation + ' 代 · ' + stories[story].title + '。' + stories[story].stages[0] + '。')
}
export function nextStory(s: Savanna) {
  const next = chapter(s.generation + 1)
  return next ? stories[next].title : s.generation === 9 ? '第十代的约定' : '随家族经历和草原变化而定'
}
export function upgradeRotation(s: Savanna) {
  const old = s.eco!
  if (old.saga || s.generation < 5) return
  // Keep growth, bonds, inventory, statistics, discoveries and living terrain.
  // Retire only the previous chapter's temporary cast and obsolete objective.
  const temporary = new Set([old.escort, old.enemy, old.mother].filter(Boolean))
  if (temporary.has(s.enemy)) s.enemy = 0
  for (const a of s.animals) if (temporary.has(a.target)) a.target = 0
  s.destination = undefined
  const previous = {
    born: old.born,
    work: old.work,
    walked: old.walked,
    stops: old.stops,
    shield: old.shield,
    dodge: old.dodge,
  }
  startGeneration(s)
  Object.assign(s.eco!, previous)
  s.hint = sagaProgress(s)
  s.prompt = s.alert = ''
  say(s, '家族与草原已保留 · 在手记中选择新路', true)
}
function description(s: Savanna) {
  const e = s.eco!,
    k = child(s)?.name ?? '幼崽'
  switch (e.story as Story) {
    case 'spring':
      return (
        '带' +
        k +
        '从岩台找一眼泉水，再到林地踩出防火带。任意岩台、井和树荫都可以。水边和防火带能避火。熬过第一次山火，成长到成年。'
      )
    case 'elephant':
      return '小象跑不快。它惊慌时，靠近按 E 安抚。鬣狗接近时按 R 保护它。护送到水边后再去找象妈妈。'
    case 'passage':
      return (
        '带' +
        k +
        '在浅滩按 E 集结，沿浅滩走到另一岸。雨天深水会冲散队伍。到新巢址按 E 迁居，旧家园会留给野群。'
      )
    case 'seeds':
      return '带着幼崽从水边运送湿润的草籽。沿途会流失水分，冲刺流失更快。来回两次，荒地就能重新长草。'
  }
}
export function safeFromFire(s: Savanna, a: Animal) {
  return refuge(s, a) || safeWater(s, a) || (s.level === 3 && s.protected)
}
function togetherAtShelter(s: Savanna) {
  const k = child(s)
  return !!k && dist(point(s), k) < 12 && safeFromFire(s, point(s)) && safeFromFire(s, k)
}
function escapeHint(s: Savanna) {
  const e = s.eco!,
    p = point(s)
  const safe = nearest(
    p,
    s.sites,
    (d) => usable(d) || e.refuge.includes(d.id) || (s.level === 3 && d.id === s.home)
  )
  return safe ? '山火 · 带孩子去' + safe.name + '避火' : '带孩子去水边或避火林'
}
export function advice(s: Savanna): string {
  const e = current(s),
    k = child(s)
  if (!e || !k) return ''
  const l = s.pride
  if (!active(s)) return l ? '先带第一餐回巢' : '先用 2 份干草筑巢'
  if (l && !l.follow && !l.trial) return '低吼让' + k.name + '跟随'
  if (e.saga && e.step < 3) return sagaProgress(s)
  if (e.saga && k.age < 1) {
    if (e.saga.mentor) return '陪在' + k.name + '身边 · 还需 ' + Math.ceil(e.saga.mentor) + ' 秒'
    if (!l && !learned(s)) return lessonHint(s)
    if (!l && k.bond < 60) return '照料幼崽 · 亲密 ' + Math.floor(k.bond) + '/60'
    if (canMentor(s, k))
      return Math.min(s.food, s.water) < 20
        ? '食水各达 20 后可传授经验'
        : '回家传授经验 · 食水各 −6，或继续探索'
  }
  if (e.outing >= 0) return outingHint(s)
  const n = e.step,
    site = s.sites[e.route[n]],
    v = site?.name
  if (!site) {
    if (k.age >= 1)
      return l
        ? l.trial
          ? '带幼狮回家交班'
          : l.shared < 3
            ? '带肉回狮穴分食'
            : !l.taught
              ? '带它看一次捕猎'
              : '选择猎物 · 让幼狮试猎'
        : '回家交班'
    if (l && (!l.taught || l.shared < 3)) return '带它看一次捕猎，回家分享'
    return e.stops.length < 7 ? '同行探索新地点 · 已去 ' + e.stops.length + ' 处' : '同行觅食 · 保持食水充足'
  }
  switch (e.story as Story) {
    case 'spring':
      if (n === 3)
        return s.weather === 'fire'
          ? togetherAtShelter(s)
            ? '这里安全 · 火季还剩 ' + Math.ceil(s.weatherLeft) + ' 秒'
            : escapeHint(s)
          : e.firePassed
            ? '和孩子会合'
            : '山火前多备食水 · 可探索新地点'
      return ['带它去' + v + '登高', '到' + v + '找水', '在' + v + '踩出防火带'][n]
    case 'elephant':
      if (e.trust <= 0) return '靠近豆芽安抚它'
      if (e.enemy) return '靠近豆芽，按 R 赶走鬣狗'
      return ['去' + v + '找小象', '带豆芽到' + v + '饮水', '到' + v + '找象妈妈'][n]
    case 'passage':
      return ['在' + v + '集结', '沿浅滩到' + (e.route[2] === 23 ? '东' : '西') + '岸', '在' + v + '安家'][n]
    case 'seeds':
      return n % 2
        ? '带水去' + v + ' · 余 ' + Math.ceil(e.timer) + ' 秒'
        : '去' + v + '取水 · 第 ' + (n / 2 + 1) + ' 趟'
  }
}
function remember(s: Savanna, event: string) {
  const pages = s.eco!.chronicle
  pages.unshift('第 ' + s.generation + ' 代 · ' + event)
  if (pages.length > 36) pages.pop()
}
function chapterMemory(s: Savanna, k: Animal) {
  const e = s.eco!,
    who = point(s).name + '和' + k.name
  const [a, b, c] = e.route.map((id) => s.sites[id].name)
  switch (e.story as Story) {
    case 'spring':
      return who + '从' + a + '望见了象群的足迹。它们守住了' + b + '，在' + c + '踩出了防火带。'
    case 'elephant':
      return (
        who +
        (e.threat === 2
          ? '守在受惊的豆芽身旁，直到它肯再走一步。'
          : e.threat
            ? '赶走了鬣狗，护着豆芽往前走。'
            : '带着豆芽离开了' + a + '。') +
        '在' +
        c +
        '，象妈妈接走了它。'
      )
    case 'passage':
      return who + '从' + a + '渡过河流，在' + c + '住了下来。后代记住了这条水路。'
    case 'seeds':
      return who + '两次把水带到' + b + '。荒地里，第一簇新草冒出了头。'
  }
}
function advance(s: Savanna, message: string) {
  const e = s.eco!,
    k = child(s)!
  e.step++
  e.target = e.route[e.step] ?? -1
  e.started = s.t
  fx(s, k, 'star', 1.35)
  if (e.step === e.route.length) {
    remember(s, chapterMemory(s, k))
    addLog(s, stories[e.story as Story].reward)
    if (e.story === 'elephant' && e.past) e.past.calmed = e.threat === 2
    if (e.story === 'passage' && e.past) e.past.ford = e.route[0]
    if (e.story === 'elephant') e.friends++
    if (e.story === 'passage') e.crossings++
  }
  say(s, message, true)
}
function openSpring(s: Savanna, d: Site) {
  d.seen = d.active = s.dug = true
  d.stock = 100
  s.water = 100
  s.drinks++
  fx(s, d, 'splash')
  point(s).action = 'drink'
  point(s).timer = 1.4
  const k = child(s)
  if (k?.memory) k.memory.water = d.id
}
export function guidePoint(s: Savanna): Point | undefined {
  const e = current(s)
  if (!e || e.target < 0) return
  if (e.saga) return sagaPoint(s)
  const d = s.sites[e.target]
  if (e.outing >= 0) return d
  if (e.story === 'elephant' && (e.trust <= 0 || e.enemy || e.step === 0)) return find(s, e.escort) ?? d
  if (e.story === 'passage' && e.step === 1)
    return { x: d.x + (e.route[2] === 23 ? 1 : -1) * (riverHalf(d.z) + 4), z: d.z }
  return d
}
function closeTogether(s: Savanna, d: Site) {
  const k = child(s)
  return !!k && onSite(k, d, 5) && nearKid(s)
}
function station(s: Savanna, e: Ecology) {
  const p = point(s),
    d = s.sites[e.route[e.step]]
  if (!d) return
  const here = nearest(p, s.sites, (b) => onSite(p, b, 1.55) && b.kind === d.kind)
  if (e.story === 'spring' && e.step < 3) return here
  if (e.story === 'passage' && e.step === 0) return here
  if (e.story === 'seeds' && e.step % 2 === 0) {
    return nearest(
      p,
      s.sites,
      (q) =>
        onSite(p, q, 1.5) && (q.kind === 'ford' || q.kind === 'well' || (q.kind === 'pond' && q.stock >= 10))
    )
  }
  if (onSite(p, d, 1.6)) return d
}
// This is an optional shortcut after a family's work and the child's own
// training are complete. Only a completed lesson consumes supplies.
function canMentor(s: Savanna, k: Animal) {
  const e = s.eco,
    l = s.pride
  return (
    !!e?.saga &&
    e.step === 3 &&
    e.saga.mentor !== 0 &&
    k.age < 1 &&
    !e.chase &&
    s.home >= 0 &&
    (l ? l.shared === 3 && l.taught && !l.trial && !l.meat : learned(s) && k.bond >= 60)
  )
}
function safeToTeach(s: Savanna, k: Animal) {
  const p = point(s),
    d = s.sites[s.home]
  return (
    canMentor(s, k) &&
    Math.min(s.food, s.water) >= 20 &&
    onSite(p, d, 1.5) &&
    dist(k, p) < 9 &&
    !s.pride?.raid &&
    !s.fires.some((f) => f.r > 0 && dist(f, p) < f.r + 5) &&
    !s.animals.some(
      (a) => a.role === 'hunter' && dist(a, p) < 13 && (a.action === 'warn' || a.action === 'pounce')
    )
  )
}
function mentor(s: Savanna, k: Animal, dt: number) {
  const b = s.eco!.saga!,
    p = point(s)
  if (!b.mentor) return
  if (!safeToTeach(s, k)) {
    delete b.mentor
    if (k.age < 1) say(s, '传授中断 · 没有消耗额外食水')
    return
  }
  const old = b.mentor
  b.mentor = Math.max(0, old - dt)
  if (Math.ceil(old) !== Math.ceil(b.mentor)) {
    p.yaw = facing(p, k)
    p.timer = 0.72
    p.action = 'nuzzle'
    k.yaw = facing(k, p)
    k.timer = 0.72
    k.action = 'nuzzle'
    fx(s, k, 'heart', 1.1)
  }
  if (!b.mentor) {
    s.food -= 6
    s.water -= 6
    k.bond = meter(k.bond + 6)
    fx(s, p, 'call', 1.4)
    const family = s.eco!.saga!.records[0]
    addLog(s, k.name + ' 学会了' + p.name + '在' + s.sites[family.place].name + '的经验 · 食水各 −6。')
  }
}
export function expeditionUse(s: Savanna, commit = false): string {
  const e = current(s),
    p = point(s),
    k = child(s)
  if (!e || !k || !active(s) || away(s)) return ''
  if (e.saga) {
    if (e.saga.mentor) return '传授中 · ' + Math.ceil(e.saga.mentor) + ' 秒'
    if (safeToTeach(s, k)) {
      if (commit) {
        s.destination = undefined
        e.saga.mentor = 6
        fx(s, k, 'heart', 1.1)
        say(s, '陪' + k.name + '练习六秒 · 完成时食水各 −6')
      }
      return '传授经验'
    }
    return sagaUse(s, commit)
  }
  if (e.outing >= 0) return outingUse(s, commit)
  if (e.step >= e.route.length) return ''
  const n = e.step,
    ele = find(s, e.escort)
  if (ele && n > 0 && e.trust <= 0 && dist(ele, p) < 9) {
    if (commit) {
      e.trust = 75
      e.threat = 2
      fx(s, ele, 'heart')
      say(s, '豆芽不再发抖，重新跟上了', true, 'rescue')
    }
    return '安抚受惊的小象'
  }
  const d = station(s, e)
  if (!d) return ''
  const act = (text: string, cb: () => void) => {
    if (commit) {
      s.destination = undefined
      if (!closeTogether(s, d)) {
        say(s, s.pride && !s.pride.follow ? '先低吼让幼狮跟随' : '等' + k.name + '靠近')
        return text
      }
      cb()
    }
    return text
  }
  if (e.story === 'spring') {
    if (n === 0)
      return act('和' + k.name + '登高', () => {
        d.seen = d.active = true
        for (const q of s.sites) if (dist(d, q) < 75) q.seen = true
        e.route[0] = d.id
        if (d.id === 19) e.route[1] = 6
        fx(s, d, 'call')
        advance(s, '站在' + d.name + '，发现了通往泉眼的象足印')
      })
    if (n === 1)
      return act(d.active ? '守护泉眼 · 饮水' : '循象迹挖泉 · 饮水', () => {
        openSpring(s, d)
        pushOnce(e.springs, d.id)
        e.route[1] = d.id
        e.route[2] = e.route[3] = d.id === 20 ? (e.route[0] === 25 ? 28 : 2) : 33
        advance(s, k.name + ' 记住了' + d.name + ' · 旱季仍可饮水')
      })
    if (n === 2)
      return act('踩出防火带', () => {
        e.route[2] = e.route[3] = d.id
        pushOnce(e.refuge, d.id)
        p.action = 'dig'
        p.timer = 1.7
        fx(s, d, 'dust', 1.7)
        advance(s, d.name + ' 能保护后代躲过山火了')
      })
    return ''
  }
  if (e.story === 'elephant' && ele) {
    if (n === 0)
      return act('接近小象豆芽', () => {
        e.trust = 100
        fx(s, ele, 'heart')
        advance(s, '豆芽愿意跟你走 · 带它去喝水，别跑太远')
      })
    if (e.trust <= 0 || e.enemy || !onSite(ele, d, 4)) {
      if (commit)
        say(s, e.enemy ? '靠近小象按 R 驱赶鬣狗' : e.trust <= 0 ? '回到豆芽身边，按 E 安抚' : '等豆芽跟上')
      return e.enemy ? '先驱赶鬣狗' : e.trust <= 0 ? '安抚小象' : '等小象跟上'
    }
    if (n === 1)
      return act('陪豆芽饮水', () => {
        if (k.memory && !s.pride) k.memory.water = d.id
        if (d.kind === 'well') openSpring(s, d)
        else {
          s.water = 100
          fx(s, d, 'splash')
        }
        e.trust = 100
        advance(s, '豆芽喝足了水 · 树丛里传来象妈妈的回应')
      })
    if (n === 2)
      return act('送它回到象群', () => {
        const mom = find(s, e.mother)!
        fx(s, mom, 'heart', 3)
        ele.action = mom.action = 'nuzzle'
        ele.timer = 3
        mom.timer = 3
        advance(s, '豆芽找到了妈妈 · 象群会记得你')
      })
  }
  if (e.story === 'passage') {
    if (n === 0)
      return act('集结 · 准备过河', () => {
        e.route[0] = e.route[1] = d.id
        if (k.memory && !s.pride) k.memory.water = d.id
        s.stamina = 100
        s.water = 100
        fx(s, p, 'call')
        advance(s, '沿这道浅滩过河 · 带着' + k.name + '一起上岸')
      })
    if (n === 2)
      return act('迁居 · ' + d.name, () => {
        const old = s.sites[s.home]
        if (old) old.active = false
        s.home = d.id
        d.active = d.seen = true
        if (s.pride) s.pride.atDen = true
        fx(s, d, 'birth', 2)
        advance(s, '在' + d.name + '安家了 · 家族学会顺流泅渡')
      })
  }
  if (e.story === 'seeds') {
    if (n % 2 === 0)
      return act('装水浸种 · 第 ' + (n / 2 + 1) + ' 趟', () => {
        if (d.kind === 'well') openSpring(s, d)
        else {
          s.water = 100
          d.stock = meter(d.stock - 9)
        }
        if (k.memory && !s.pride) k.memory.water = d.id
        e.timer = 36
        advance(s, '水正从草籽间漏下 · 走近路送到' + s.sites[e.route[n + 1]].name)
      })
    return act(n === 1 ? '埋下种子' : '灌溉新芽', () => {
      d.stock = n === 1 ? Math.max(28, d.stock) : 100
      fx(s, d, 'grass', 2)
      if (n === 3) pushOnce(e.nursery, d.id)
      advance(s, n === 1 ? '种子埋好了，还要再浇一次水' : d.name + ' 长出新草，后代采食时再生加快')
    })
  }
  return ''
}

function dismissThief(s: Savanna) {
  const e = s.eco!,
    i = s.animals.findIndex((a) => a.id === e.enemy)
  if (i > 0) s.animals.splice(i, 1)
  e.enemy = 0
}
export function defendCalf(s: Savanna, key: string) {
  const e = current(s)
  if (!e || !e.enemy || (!['call', 'charge'].includes(key) && !(s.pride && key === 'care'))) return false
  if (e.outing >= 0) {
    const h = find(s, e.enemy)!,
      k = child(s)
    if (!k) return false
    if (dist(point(s), h) > 14 || dist(point(s), k) > 11) {
      say(s, '留在幼崽身边 · 等鬣狗靠近到 14 米')
      return true
    }
    fx(s, h, 'shock')
    fx(s, k, 'shield', 2)
    dismissThief(s)
    s.defended++
    if (k.memory) k.memory.defended = true
    finishTrip(s, k.name + ' 学会跟你一起守住退路')
    s.voice = { line: 'guard', at: s.t }
    return true
  }
  const a = find(s, e.escort),
    h = find(s, e.enemy)
  if (!a || !h) return false
  if (Math.min(dist(point(s), h), dist(point(s), a)) > 15) {
    say(s, '快回豆芽身边，再呼唤')
    return true
  }
  fx(s, h, 'shock')
  fx(s, point(s), 'call')
  dismissThief(s)
  s.defended++
  e.trust = 100
  say(s, '鬣狗退开了，豆芽又贴了上来', true)
  return true
}
function escort(s: Savanna, e: Ecology, dt: number) {
  const p = point(s),
    a = find(s, e.escort),
    mother = find(s, e.mother)
  if (!a || !mother) return
  if (e.step === 3) {
    if (dist(mother, a) > 4) {
      mother.action = 'walk'
      approach(mother, a, 4.4, dt, 3.85)
    } else {
      mother.speed = 0
      mother.action = a.action = s.t - e.started < 6 ? 'nuzzle' : 'graze'
      a.speed = 0
      mother.yaw = facing(mother, a)
      a.yaw = facing(a, mother)
    }
    return
  }
  a.hp = mother.hp = 100
  mother.yaw = facing(mother, a)
  if (e.step === 0) {
    a.yaw = facing(a, p)
    return
  }
  const gap = dist(p, a)
  const follow = gap > 2.9 && e.trust > 0
  if (follow) {
    a.action = 'walk'
    approach(a, p, gap > 12 ? 6.6 : 4.85, dt, 2.6)
  } else {
    a.speed = 0
    a.yaw = facing(a, p)
    a.action = e.trust > 0 ? 'watch' : 'rest'
  }
  const danger = find(s, e.enemy)
  if (danger) {
    danger.target = a.id
    if (danger.action === 'warn') {
      if (danger.timer <= 0) {
        fx(s, a, 'warn', 1.25)
        e.trust = 0
        dismissThief(s)
        say(s, '豆芽吓坏了 · 回到它身边按 E 安抚', true)
      }
    } else if (dist(a, danger) < 7) {
      danger.action = 'warn'
      danger.timer = 3.6
      danger.yaw = facing(danger, a)
      danger.aim = { x: a.x, z: a.z }
      danger.speed = 0
      fx(s, danger, 'warn', 3.6)
    } else {
      danger.action = 'stalk'
      approach(danger, a, 8.85, dt)
    }
    return
  }
  if (e.step === 1 && e.threat === 0 && s.t - e.started > 2) {
    const v = radial(a, facing(a, p) + 1.34, 17)
    const h = spawn(s, 'hyena', 'hunter', clamp(v.x, -94, 94), clamp(v.z, -94, 94), '豁耳')
    h.action = 'stalk'
    h.target = a.id
    e.enemy = h.id
    e.threat++
    fx(s, h, 'warn')
    say(s, '鬣狗盯上了豆芽 · 靠近按 R 驱赶')
  }
}
export function elephantGuard(s: Savanna, a: Animal) {
  const e = current(s)
  if (!e?.shield || !e.friends) return false
  e.shield = false
  e.rescued++
  s.defended++
  remember(
    s,
    '豆芽的家人记得当年的相助。' +
      nearest(a, s.sites, () => true)!.name +
      '附近传来一声长鸣，' +
      a.name +
      '逃过了一劫。'
  )
  fx(s, a, 'shield', 1.8)
  fx(s, a, 'heart')
  const friend = nearest(a, s.animals, (b) => b.kind === 'elephant' && b.age >= 0.9 && b.hp > 0, 24)
  if (friend) fx(s, friend, 'call', 2.2)
  say(s, '象群的长鸣惊退了猎手 · 免去一击', true, 'echo')
  return true
}
export function growth(s: Savanna, dt: number) {
  const e = current(s)
  if (!e) return
  const k = child(s),
    p = point(s)
  if (e.story === 'elephant') escort(s, e, dt)
  if (!k && (e.outing >= 0 || e.trips.length || e.work)) resetChildProgress(s)
  if (e.saga) {
    tickSaga(s, dt)
    if (e.saga.moving !== undefined) arrive(s)
    if (k && e.saga.mentor) mentor(s, k, dt)
  } else if (k && active(s)) practiceTrip(s, e, k, dt)
  if (
    e.stock > 0 &&
    s.pride &&
    !(s.pride.team?.role === 'nurse' && s.pride.shared < 3) &&
    k &&
    dist(k, s.sites[s.home]) < 10 &&
    k.hp < 74
  ) {
    e.stock--
    k.hp = meter(k.hp + 25)
    k.mood = 55
    fx(s, k, 'heart')
    say(s, '巢里的余粮救了急 · 还剩 ' + e.stock + ' 份', true)
  }
  if (s.weather === 'drought' && s.weatherLeft < 18 && !e.warned) {
    e.warned = true
    say(s, togetherAtShelter(s) ? '风里有焦味 · 这里能避火' : '风里有焦味 · 山火将至，留意水源和避火林', true)
  }
  if (s.weather === 'sun') e.warned = false
  if (s.weather === 'fire' && e.weather !== 'fire') e.sheltered = false
  if (e.weather === 'fire' && s.weather !== 'fire') {
    e.firePassed = true
    if (e.sheltered && togetherAtShelter(s)) {
      s.water = meter(s.water + 16)
      say(s, '火线消退了 · 一家平安，喝到第一场雨水', true)
    }
  }
  e.weather = s.weather
  if (!k || !active(s)) e.target = -1
  else if (e.saga) e.target = sagaTarget(s)
  else e.target = e.outing >= 0 ? e.outing : (e.route[e.step] ?? -1)
  if (!k || k.hp <= 0) return
  const close = nearKid(s)
  if (e.story === 'passage' && e.step === 1 && close) {
    const d = s.sites[e.route[1]],
      direction = e.route[2] === 23 ? 1 : -1
    if (
      Math.abs(p.z - d.z) < 10 &&
      (p.x - riverX(p.z)) * direction > riverHalf(p.z) + 0.8 &&
      (k.x - riverX(k.z)) * direction > riverHalf(k.z) - 1.4
    ) {
      advance(s, '一家人上岸了 · 在对岸找一处新家')
    }
  }
  if (e.story === 'seeds' && e.step % 2 === 1) {
    e.timer = Math.max(0, e.timer - dt * (p.speed > 7 ? 1.9 : 1))
    if (e.timer === 0) {
      e.step--
      e.target = e.route[e.step]
      say(s, '草籽干了，回水边再浸一次')
    }
  }
  if (s.weather === 'fire' && togetherAtShelter(s)) {
    if (!e.sheltered) {
      e.sheltered = true
      fx(s, k, 'shield', 2)
      say(s, '这里能避火 · 一家人赶到了安全地带', true)
    }
  }
  if (e.story === 'spring' && e.step === 3 && e.firePassed && close && e.outing < 0)
    advance(s, k.name + ' 记住了逃离火线的路')
  const step = e.last ? dist(p, e.last) : 0
  e.last = { x: p.x, z: p.z }
  if (s.food <= 0 || s.water <= 0 || k.age >= 1) return
  const together = dist(k, p) < 13
  if (!together) return
  if (close && step > 0 && p.speed > 0.1) {
    e.walked += Math.min(step, dt * 8)
    for (const d of s.sites) if (onSite(p, d) && onSite(k, d, 4)) pushOnce(e.stops, d.id)
  }
  const previous = k.age
  // Time accounts for only part of development. New places, practice and the local story
  // are independent sources of progress. Walking against an obstacle doesn't count.
  e.work += dt * (close && step > 0.01 ? 1.32 : 1)
  const l = s.pride
  const practice = l
    ? Math.min(l.shared, 3) * 0.02 + (l.taught ? 0.04 : 0)
    : Math.min(
        0.1,
        (k.memory?.water !== -1 ? 0.04 : 0) +
          (k.memory?.defended ? 0.04 : 0) +
          (k.memory?.grass.length ?? 0) * 0.02
      )
  const fieldLesson = e.saga && l?.team?.proof ? (l.team.combined ? 0.3 : 0.18) : 0
  // Late-game lessons come from actually solving a different field problem.
  // Unchosen, repeated, or delegated challenges cannot be farmed for age.
  let practiced = 0
  const b = e.saga
  if (b?.arc?.terrain && b.choice !== -1) {
    const previous = b.records.find((r) => r.gen < s.generation)
    for (let i = 0; i < e.step; i++) {
      if (i === 1 && b.arc.helper) continue
      const job = b.arc.arms[b.choice][i]
      practiced += previous?.steps?.includes(job)
        ? 0.035
        : ['circle', 'break', 'seep'].includes(job)
          ? 0.128
          : 0.096
    }
  }
  if (b && s.road?.history) {
    // Only a child present during a completed encounter receives this lesson.
    practiced +=
      Math.min(
        2,
        s.road.history.filter(
          (t) =>
            t.result === 'win' &&
            t.gen === s.generation &&
            (t.witness !== undefined ? t.witness === k.id : t.kid === k.name)
        ).length
      ) * 0.058
  }
  const boost = e.saga?.mentor === 0 ? 0.7 : Math.max(fieldLesson + practiced, e.saga?.sparred ? 0.32 : 0)
  const progress =
    boost +
    Math.min(0.81, e.work * 0.0039) +
    (e.saga ? e.step * 0.052 : e.trips.length * 0.036) +
    Math.min(0.1, e.walked / 2800) +
    Math.min(0.105, e.stops.length * 0.015) +
    (0.18 * e.step) / Math.max(1, e.route.length) +
    practice
  const ceiling = Math.min(1, 0.08 + boost + (s.t - e.born) / (s.generation === 1 ? 161 : e.saga ? 116 : 138))
  k.age = Math.max(
    previous,
    Math.min(
      ceiling,
      !e.saga && !s.pride ? previous + dt * 0.021 : 1,
      progress,
      e.saga ? [0.49, 0.68, 0.88, 1][e.step] : e.step === e.route.length ? 1 : 0.93,
      e.saga ? 1 : [0.49, 0.84, 1][e.trips.length]
    )
  )
  if (previous < 0.93 && k.age >= 0.93) s.voice = { line: 'home', at: s.t }
  if (previous < 1 && k.age >= 1) {
    fx(s, k, 'birth', 2)
    if (!l?.team?.proof && !away(s))
      say(s, k.name + ' 长大了 · ' + (l ? '带它完成独立试猎' : '回家准备交班'), true)
  }
}
export function journeyHints(s: Savanna) {
  const e = current(s)
  if (!e || !child(s) || !active(s)) return
  const l = s.pride
  if (away(s)) {
    s.hint = workHint(s)
    return
  }
  const prompt = expeditionUse(s)
  if (prompt) s.prompt = prompt
  if (
    e.saga?.arc?.terrain &&
    e.step === 3 &&
    !e.saga.resettled &&
    !e.saga.mentor &&
    !e.chase &&
    s.food >= 18 &&
    s.water >= 18
  ) {
    if (e.saga.moving !== undefined) {
      s.hint = '迁往' + s.sites[e.saga.moving].name + ' · 手记可返回旧巢'
      return
    }
    if (fieldReady(s) && (!l || l.trial) && !onSite(point(s), s.sites[s.home], 2)) {
      s.hint = '回' + s.sites[s.home].name + '交班 · L 可另选新家'
      return
    }
  }
  if (e.saga?.mentor) {
    s.hint = advice(s)
    return
  }
  if (e.saga && e.saga.phase !== 'idle') {
    s.hint = sagaProgress(s)
    if (e.saga.phase === 'guard' || e.saga.phase === 'echo') s.alert = s.hint
    return
  }
  if (e.enemy || (e.escort && e.trust === 0)) {
    s.alert = advice(s)
    return
  }
  if (s.weather === 'fire') {
    if (togetherAtShelter(s)) {
      if (s.alert.startsWith('火线')) s.alert = ''
    } else if (s.weatherLeft > 10 && (!s.alert || s.alert.startsWith('火线'))) {
      s.alert = escapeHint(s)
    }
  }
  if (e.outing >= 0) {
    s.hint = advice(s)
    return
  }
  if (!l && s.food < 30 && s.hay > 0) s.hint = '吃一份干草 · 族群页或 B'
  if (s.water < 30) {
    const d = nearest(
      point(s),
      s.sites,
      (q) => q.kind === 'ford' || (((q.kind === 'well' && q.active) || q.kind === 'pond') && q.stock > 6)
    )
    if (d) s.hint = '去' + d.name + '饮水'
  } else if (!fieldReady(s) && (!l || (!l.meat && !l.ready)) && s.food >= 30) {
    if ((l && !l.follow) || (!l && (e.target >= 0 || e.saga)) || (l && l.taught && l.shared === 3)) {
      s.hint = advice(s)
    }
  }
}

function usable(d: Site) {
  return d.kind === 'ford' || (((d.kind === 'well' && d.active) || d.kind === 'pond') && d.stock >= 10)
}
function outingHint(s: Savanna) {
  const e = s.eco!,
    d = s.sites[e.outing],
    h = find(s, e.enemy)
  if (h) return dist(point(s), h) <= 14 ? '鬣狗扑来 · 靠近孩子按 R 驱赶' : '保护幼崽 · 14 米内按 R'
  return !e.trips.length ? '跟着' + child(s)!.name + '去' + d.name + '饮水' : '去' + d.name + '教它辨认危险'
}
function finishTrip(s: Savanna, msg: string) {
  const e = s.eco!,
    k = child(s)!
  e.trips.push(e.outing)
  e.outing = -1
  e.target = e.route[e.step] ?? -1
  k.bond = meter(k.bond + 8)
  k.hp = meter(k.hp + 12)
  fx(s, k, 'heart', 1.6)
  say(s, msg + ' · 亲密 +8', true)
}
function outingUse(s: Savanna, go: boolean) {
  const e = s.eco!,
    d = s.sites[e.outing],
    p = point(s),
    k = child(s)!
  if (!onSite(p, d, 1.6)) return ''
  if (e.enemy) return '守在幼崽身边'
  if (!nearKid(s)) {
    if (go) say(s, s.pride && !s.pride.follow ? '先低吼让幼狮跟随' : '等' + k.name + '靠近')
    return '等孩子跟上'
  }
  if (!e.trips.length) {
    if (go) {
      s.destination = undefined
      s.water = 100
      s.drinks++
      p.action = k.action = 'drink'
      p.timer = k.timer = 1.42
      if (d.kind !== 'ford') d.stock = meter(d.stock - 6)
      if (k.memory) k.memory.water = d.id
      fx(s, k, 'splash')
      finishTrip(s, '是' + k.name + '先找到了水')
      s.voice = { line: 'guide', at: s.t }
    }
    return '跟孩子一起饮水'
  }
  if (go) {
    s.destination = undefined
    const side = p.x > 40 ? -1 : 1
    const v = radial(p, side * 1.3, 19)
    const h = spawn(s, 'hyena', 'hunter', clamp(v.x, -95, 95), clamp(v.z, -95, 95), '裂齿')
    h.action = 'stalk'
    h.target = k.id
    e.enemy = h.id
    h.aim = { x: k.x, z: k.z }
    fx(s, h, 'warn')
    say(s, '鬣狗循着气味来了 · 等它进入 14 米再按 R')
  }
  return '辨认鬣狗足迹'
}
function sharedWater(s: Savanna, e: Ecology, k: Animal) {
  // A child must have actually been at the water with this leader.
  if (s.pride || e.trips.length || k.bond < 60) return false
  const well = s.sites[e.story === 'passage' || e.story === 'seeds' ? (k.memory?.water ?? -1) : e.route[1]]
  if (!well || well.id !== k.memory?.water || !usable(well)) return false
  e.trips.push(well.id)
  k.bond = meter(k.bond + 8)
  const line =
    e.story === 'elephant'
      ? '陪豆芽喝水时，记住了'
      : e.story === 'seeds'
        ? '浇灌新芽时，记住了'
        : e.story === 'passage'
          ? '全家渡河时，记住了'
          : '循着象印掘出水，记住了'
  lineageEvent(s, k, 'water', line + well.name + '的位置。', point(s), well.id)
  fx(s, k, 'star', 1.4)
  const msg = k.name + '认得' + well.name + ' · 不用折返，识水实践完成'
  if (s.t >= s.until) say(s, msg, true)
  else addLog(s, msg)
  return true
}
function practiceTrip(s: Savanna, e: Ecology, k: Animal, dt: number) {
  const p = point(s)
  if (e.outing < 0) {
    if (
      away(s) ||
      e.chase ||
      e.trips.length >= 2 ||
      e.enemy ||
      k.age < (e.trips.length === 0 ? 0.35 : 0.72) ||
      !nearKid(s)
    )
      return
    if (e.step > 0 && e.step < e.route.length && e.story !== 'spring') return
    if (e.story === 'spring' && e.step < 3) return
    if (e.story === 'elephant' && e.step === 0) return
    if (e.story === 'passage' && e.step === 0) return
    if (e.story === 'seeds' && e.step === 0) return
    if (s.pride?.meat || (s.weather === 'fire' && !e.sheltered)) return
    if (sharedWater(s, e, k)) return
    const wants = (d: Site) => (e.trips.length ? d.kind === 'grove' : usable(d))
    const same = (d: Site) => d.kind === 'ford' || p.x > riverX(p.z) === d.x > riverX(d.z)
    const place =
      (!s.pride && e.trips.length ? nearest(p, s.sites, (d) => wants(d) && onSite(p, d, 1.6)) : undefined) ??
      nearest(p, s.sites, (d) => same(d) && wants(d) && dist(p, d) > 19, 88) ??
      nearest(p, s.sites, (d) => same(d) && wants(d))
    if (!place) return
    e.outing = place.id
    fx(s, k, 'star', 1.65)
    if (s.t >= s.until) say(s, outingHint(s), true)
    else addLog(s, outingHint(s))
  }
  if (!e.trips.length && !usable(s.sites[e.outing])) e.outing = nearest(p, s.sites, usable)!.id
  const h = find(s, e.enemy)
  if (!h) return
  if (h.action === 'warn') {
    if (h.timer <= 0) {
      const saved = dodge(s, k) || elephantGuard(s, k)
      dismissThief(s)
      if (!saved) {
        k.hp = meter(k.hp - 14)
        s.food = meter(s.food - 8)
        fx(s, k, 'hit')
        say(s, '幼崽受惊了 · 重新辨认足迹，等鬣狗靠近按 R')
      }
    }
  } else if (dist(h, k) < 7) {
    h.action = 'warn'
    h.timer = 3
    h.aim = { x: k.x, z: k.z }
    h.yaw = facing(h, k)
    h.speed = 0
    fx(s, h, 'warn', 3)
  } else approach(h, k, 7.25, dt)
}
export function leadOuting(s: Savanna, k: Animal, dt: number) {
  const e = current(s)
  if (
    !e ||
    k.role !== 'young' ||
    e.outing < 0 ||
    e.trips.length ||
    !nearKid(s) ||
    k.timer > 0 ||
    s.fires.length ||
    s.formation === 'guard'
  )
    return false
  const p = point(s),
    d = s.sites[e.outing]
  const dest = radial(p, facing(p, d), Math.min(dist(p, d), 4.35))
  if (dist(k, dest) < 0.65) {
    k.speed = 0
    k.action = 'watch'
    k.yaw = facing(k, p)
  } else {
    k.action = 'walk'
    approach(k, dest, Math.max(6, p.speed + 2), dt, 0.5)
  }
  return true
}
