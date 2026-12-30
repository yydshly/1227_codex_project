import {
  child,
  dist,
  facing,
  lessons,
  LIMIT,
  member,
  riverHalf,
  riverX,
  type Animal,
  type Lesson,
  type Point,
  type Savanna,
  type Site,
} from './model'
import { addLog, approach, deep, fx, nearest, onSite, radial, say } from './range'
import { sites } from './sites'

type Memory = NonNullable<Animal['memory']>
const places = sites()
const unset = -1
const bank = -2
const drinking = (d: Site) => d.kind === 'well' || d.kind === 'pond' || d.kind === 'ford'
const byRiver = (p: Point) => Math.abs(p.x - riverX(p.z)) <= riverHalf(p.z) + 2
const flowing = (d: Site) =>
  d.kind === 'ford' || ((d.kind === 'pond' || (d.kind === 'well' && d.active)) && d.stock >= 6)
const point = (p: Point) =>
  !!p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.z) &&
  Math.abs(p.x) <= LIMIT + 0.1 &&
  Math.abs(p.z) <= LIMIT + 0.1
const validId = (id: number) => Number.isInteger(id) && id >= 0 && id < places.length
const indices = (ids: number[]) =>
  Array.isArray(ids) && ids.length <= places.length && ids.every(validId) && new Set(ids).size === ids.length

export function validLearning(a: Animal) {
  const m = a.memory
  if (m === undefined) return true
  return (
    !!m &&
    a.kind === 'gnu' &&
    a.role === 'young' &&
    (m.water === unset || m.water === bank || (validId(m.water) && drinking(places[m.water]))) &&
    indices(m.grass) &&
    m.grass.every((id) => places[id].kind === 'grass') &&
    typeof m.defended === 'boolean' &&
    typeof m.spent === 'boolean' &&
    (!m.spent || m.defended) &&
    indices(m.visits) &&
    (m.last === undefined || point(m.last)) &&
    Number.isFinite(m.path) &&
    m.path >= 0 &&
    m.path <= 1e9 &&
    (m.lead === unset ||
      (validId(m.lead) && (drinking(places[m.lead]) || places[m.lead].kind === 'grass'))) &&
    Number.isFinite(m.quiet) &&
    m.quiet >= 0 &&
    m.quiet <= 60
  )
}

// Only new births receive a field notebook. A calf from a 1.5 save can still
// take the lead under the original terms, with no retrospective requirements.
export function initLearning(a: Animal) {
  if (a.kind === 'gnu' && a.role === 'young')
    a.memory ??= {
      water: unset,
      grass: [],
      defended: false,
      spent: false,
      visits: [],
      path: 0,
      lead: unset,
      quiet: 0,
    }
}

function trained(m: Memory, lesson: Lesson) {
  return lesson === 'water' ? m.water !== unset : lesson === 'grass' ? m.grass.length >= 2 : m.defended
}

export function learned(s: Savanna) {
  if (s.pride) return false
  const k = child(s)
  return !!k && (!k.memory || trained(k.memory, s.lesson))
}

export function lessonProgress(s: Savanna, lesson: Lesson) {
  const kid = child(s)
  if (s.pride || !kid) return ''
  const m = kid.memory
  if (!m) return '沿用原交班条件'
  if (trained(m, lesson)) return lesson === 'courage' && m.spent ? '已挡下扑击' : '已学会'
  return lesson === 'water'
    ? '共同饮水 0/1'
    : lesson === 'grass'
      ? '不同草地 ' + m.grass.length + '/2'
      : '抵御猎手 0/1'
}

// Reserve the last part of growth for the normal age transition, which also
// owns the "coming of age" narration and the single adult milestone.
function grow(k: Animal, amount: number) {
  if (k.age < 0.92) k.age = Math.min(0.92, k.age + amount)
}

function record(s: Savanna, k: Animal, text: string, skill?: Lesson) {
  addLog(s, k.name + text)
  if (s.t >= s.until) say(s, k.name + text)
  else if (s.feed.length <= 24) {
    if (skill) s.feed += ' · ' + k.name + '学会' + lessons[skill]
    else if (s.lesson === 'grass') s.feed += ' · 寻草 1/2'
  }
}

export function learnFrom(s: Savanna, event: 'drink' | 'graze' | 'guard') {
  if (s.pride || s.status !== 'playing') return
  const k = child(s),
    p = s.animals[0]
  if (!k?.memory || k.hp <= 0 || dist(k, p) > (event === 'guard' ? 15 : 9)) return
  const m = k.memory
  const skill: Lesson = event === 'drink' ? 'water' : event === 'graze' ? 'grass' : 'courage'
  const already = trained(m, skill)
  let where = ''
  if (event === 'drink') {
    const d = nearest(p, s.sites, (q) => drinking(q) && (q.kind !== 'well' || q.active) && onSite(p, q, 1.6))
    if (!d && !byRiver(p)) return
    m.water = d?.id ?? bank
    where = d?.name ?? '河岸'
  } else if (event === 'graze') {
    const d = nearest(p, s.sites, (q) => q.kind === 'grass' && onSite(p, q, 1.6))
    if (!d || m.grass.includes(d.id)) return
    m.grass.push(d.id)
    where = d.name
  } else m.defended = true
  if (already) return
  if (!trained(m, skill)) {
    record(s, k, '记住了' + where + '，再去一处草地采食就能学会寻草。')
    return
  }
  if (!s.eco) grow(k, 0.04)
  fx(s, k, 'star', 1.7)
  const effect =
    skill === 'water' ? '缺水时会领路' : skill === 'grass' ? '饿了会带队找草' : '能替族群挡下一扑'
  record(s, k, (where ? '在' + where : '跟着你') + '学会了' + lessons[skill] + '，' + effect + '。', skill)
}

// Use observed displacement, rather than input, so walking against the map
// edge or holding a key against a trunk never generates experience.
export function updateLearning(s: Savanna, dt: number) {
  if (s.pride || s.status !== 'playing') return
  const k = child(s)
  if (!k?.memory) return
  const p = s.animals[0],
    m = k.memory
  m.quiet = Math.max(0, m.quiet - dt)
  const step = m.last ? dist(p, m.last) : 0
  m.last = { x: p.x, z: p.z }
  if (k.hp <= 0 || s.food <= 0 || s.water <= 0 || dist(p, k) > 9) return
  if (step > 0 && p.speed > 0.5) {
    const walked = Math.min(step, dt * 8)
    m.path += walked
    if (!s.eco) grow(k, walked * 0.00165)
    else {
      const cap = [0.49, 0.84, 0.92][s.eco.trips.length]
      if (k.age < cap) k.age = Math.min(cap, k.age + walked * 0.00012)
    }
  }
  if (k.age >= 1 || m.path < 1) return
  const site = nearest(p, s.sites, (d) => onSite(p, d) && onSite(k, d, 3) && !m.visits.includes(d.id))
  if (site) {
    m.visits.push(site.id)
    if (!s.eco) grow(k, 0.038)
    if (m.visits.length === 3 || m.visits.length === 6) {
      fx(s, k, 'heart', 1.35)
      addLog(s, '一起走过 ' + m.visits.length + ' 个地方，' + k.name + '的脚步更稳了。')
    }
  }
}

const useful = (d: Site, water: boolean) => (water ? flowing(d) : d.kind === 'grass' && d.stock >= 22)
function choose(s: Savanna, m: Memory, water: boolean, forPractice = false) {
  const p = s.animals[0]
  let best: Site | undefined,
    score = Infinity
  const side = p.x > riverX(p.z)
  for (const d of s.sites) {
    if (!useful(d, water) || (forPractice && !water && m.grass.includes(d.id))) continue
    if (s.fires.some((f) => f.r > 0.1 && dist(f, d) < f.r + d.r)) continue
    // Prefer a remembered patch on this bank to a closer one in deep water.
    const east = d.x > riverX(d.z)
    const across = d.kind !== 'ford' && side !== east
    const known = water ? m.water === d.id : m.grass.includes(d.id)
    const preference = known ? 9 : m.visits.includes(d.id) ? 4 : 0
    const rank = dist(p, d) - d.r + (across ? 78 : 0) - preference - (d.id === m.lead ? 3 : 0)
    if (rank < score) {
      best = d
      score = rank
    }
  }
  return best
}

export function lessonHint(s: Savanna) {
  if (s.pride) return ''
  const k = child(s)
  if (!k?.memory) return ''
  const m = k.memory
  if (m.lead !== unset) {
    const d = s.sites[m.lead]
    if (d && useful(d, d.kind !== 'grass')) return '跟上' + k.name + ' · 它找到了' + d.name
  }
  if (k.age < 1 || learned(s)) return ''
  if (dist(k, s.animals[0]) > 9) return '呼唤' + k.name + '靠近再一起练习'
  const course = s.lesson
  if (course === 'courage') return '护群 · 冲撞命中猎手或围护挡下一扑'
  const d = choose(s, m, course === 'water', true)
  if (course === 'water' && byRiver(s.animals[0])) return '识水 · 带' + k.name + '在河岸饮水'
  if (course === 'water') return '识水 · 带' + k.name + '到' + (d?.name ?? '河岸') + '饮水'
  if (!d) return '寻草 · 等雨后换一处草地采食'
  return '寻草 ' + m.grass.length + '/2 · 去' + d.name + '一起采食'
}

function holdBack(s: Savanna, k: Animal, goal: Site) {
  const p = s.animals[0],
    delta = dist(p, goal)
  const step = radial(p, facing(p, goal), Math.min(delta, 6))
  if (deep(step) || s.fires.some((f) => f.r > 0.1 && (dist(f, k) < 8 || dist(f, step) < 8))) return true
  return s.animals.some((a) => a.role === 'hunter' && a.cd <= 0 && (dist(a, p) < 12 || dist(a, step) < 12))
}

// Lead by a few metres and wait. The calf never drags the player or replaces
// a manually placed waypoint, and returns immediately on a call or a threat.
export function guide(s: Savanna, k: Animal, dt: number) {
  if (s.pride || k.role !== 'young' || !k.memory || s.status !== 'playing') return false
  const m = k.memory,
    p = s.animals[0]
  const thirsty = s.water < 33 && trained(m, 'water')
  const hungry = s.food < 33 && trained(m, 'grass')
  const water = thirsty && (!hungry || s.water <= s.food)
  if (
    !(thirsty || hungry) ||
    s.formation === 'guard' ||
    k.mood > 0 ||
    (k.action === 'nuzzle' && k.timer > 0) ||
    dist(p, k) > 9 ||
    deep(p) ||
    k.hp <= 0
  ) {
    m.lead = unset
    return false
  }
  const d = choose(s, m, water)
  if (
    !d ||
    (water && byRiver(p)) ||
    s.sites.some((b) => b.kind !== 'ford' && useful(b, water) && onSite(p, b, 1.6)) ||
    holdBack(s, k, d)
  ) {
    m.lead = unset
    return false
  }
  if (d.id !== m.lead && m.quiet === 0) {
    fx(s, k, 'star', 1.5)
    if (s.until <= s.t) say(s, k.name + ' 在前面等你 · ' + d.name, true, 'guide')
    m.quiet = 28
  }
  m.lead = d.id
  const target = radial(p, facing(p, d), Math.min(6.2, dist(p, d) - d.r * 0.8))
  if (dist(k, target) > 0.55) {
    const speed = Math.min(13, Math.max(6.8, p.speed + 2.15))
    k.action = speed > 7 ? 'run' : 'walk'
    approach(k, target, speed, dt, 0.25)
  } else {
    k.action = 'watch'
    k.speed = 0
    k.yaw = facing(k, p)
  }
  return true
}

export function shield(s: Savanna, victim: Animal) {
  if (s.pride || !member(victim) || s.status !== 'playing') return false
  const k = child(s),
    m = k?.memory
  if (!k || !m || !m.defended || m.spent || k.hp <= 0 || dist(victim, k) > 10) return false
  m.spent = true
  m.lead = unset
  k.mood = 2
  k.action = 'guard'
  fx(s, k, 'heart', 1.5)
  fx(s, victim, 'shield', 1.5)
  s.defended++
  say(s, k.name + (k === victim ? '记得如何闪开这一扑' : '替' + victim.name + '挡下了扑击'), true, 'guard')
  return true
}
