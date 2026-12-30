import { book, injury } from './combat'
import { impact } from './ecology'
import { kin, lineageEvent } from './lineage'
import { dist, facing, member, riverHalf, riverX, type Animal, type Savanna } from './model'
import { approach, danger, deep, fx, meter, nearest, onSite, radial, say, walk } from './range'

type Duty = NonNullable<Animal['duty']>
type Option = { id: Duty | 'follow'; label: string; detail: string; active: boolean; blocked?: string }
const worker = (a: Animal) => a.role === 'herd' || a.role === 'elder' || a.role === 'young'
const young = (a: Animal) => a.role === 'young'
const inRange = (a: Animal) => (young(a) ? 9 : 27)
const lowHealth = (a: Animal) => a.hp < (young(a) ? 65 : 40)
const cost = 12
const portion = 13

function training(a: Animal, job: Duty) {
  if (!young(a)) return a.age < 1 ? '成年后可分工' : ''
  if (!a.memory) return '这只幼崽只随队'
  if (a.age < 0.5) return '成长到 50% 后可分工'
  if (job === 'graze' && a.memory.grass.length < 2) return '先一起在两处草场采食'
  if (job === 'watch' && !a.memory.defended) return '先一起抵御一次猎手'
  return ''
}

export function validWork(s: Savanna): boolean {
  const occupied = new Set<Duty>()
  for (const a of s.animals) {
    if (a.bundle !== undefined && (a.bundle !== true || a.duty !== 'graze')) return false
    const duty = a.duty
    if (duty === undefined) continue
    if (s.pride || !worker(a) || (duty !== 'graze' && duty !== 'watch')) return false
    if (training(a, duty) || occupied.has(duty)) return false
    occupied.add(duty)
  }
  return true
}

function blocked(s: Savanna, a: Animal, job: Duty) {
  const need = training(a, job)
  if (need) return need
  if (lowHealth(a)) return '先到家园或树荫下疗伤'
  const other = s.animals.find((b) => b !== a && b.duty === job)
  if (other) return '先让' + other.name + '随行'
}

export function herdOptions(s: Savanna, a: Animal): Option[] {
  if (s.pride || !worker(a) || a.hp <= 0) return []
  const option = (id: Duty, label: string, detail: string): Option => ({
    id,
    label,
    detail,
    active: a.duty === id,
    blocked: a.duty === id ? undefined : blocked(s, a, id),
  })
  return [
    {
      id: 'follow',
      label: '随行',
      detail: a.bundle ? '立即撤回会丢下草束' : '跟随队伍的阵形',
      active: !a.duty,
    },
    option('graze', '采草', inRange(a) + ' 米内找草，带回饱食 +' + portion + '，小心落单'),
    option('watch', '警戒', young(a) ? '提早示警，不会迎击猎手' : '提早示警，替附近家人承受伤害'),
  ]
}

export function herdOrder(s: Savanna, key: string): void {
  if (s.pride || s.status !== 'playing') return
  const match = /^family:([1-9]\d*):(graze|watch|follow)$/.exec(key)
  if (!match) return
  const a = s.animals.find((b) => b.id === Number(match[1]))
  if (!a) return
  const choice = herdOptions(s, a).find((o) => o.id === match[2])
  if (!choice || choice.active) return
  if (choice.blocked) return say(s, choice.blocked)
  const dropped = a.bundle
  delete a.bundle
  if (choice.id === 'follow') delete a.duty
  else a.duty = choice.id
  a.action = 'walk'
  a.timer = 0
  a.aim = { x: a.x, z: a.z }
  a.mood = a.duty ? 0 : 3
  if (a.memory) a.memory.lead = -1
  fx(s, a, a.duty === 'watch' ? 'shield' : 'call', 1.4)
  say(s, a.name + ' · ' + choice.label + ' · ' + (dropped ? '已丢下草束' : herdPost(s, a)))
}

// At most one member gathers at once. A change of orders does not bypass
// the rest after a delivery. The old group formation works without a roster.
function gatheringRest(s: Savanna) {
  return s.animals.reduce((wait, b) => (worker(b) ? Math.max(wait, b.cd) : wait), 0)
}
export function formationForager(s: Savanna, group: Animal[]) {
  if (
    s.pride ||
    s.formation !== 'forage' ||
    s.food >= 99 ||
    group.some((a) => a.duty === 'graze') ||
    gatheringRest(s) > 0
  )
    return
  return group.find(
    (a) => !a.duty && worker(a) && !young(a) && a.mood <= 0 && !lowHealth(a) && dist(a, group[0]) < 20
  )
}

function pasture(s: Savanna, a: Animal) {
  const p = s.animals[0]
  const east = p.x > riverX(p.z)
  return nearest(
    p,
    s.sites,
    (d) =>
      d.kind === 'grass' &&
      d.stock >= cost + 22 &&
      d.x > riverX(d.z) === east &&
      !s.fires.some((f) => f.r > 0 && onSite(f, d, f.r + 1)),
    inRange(a)
  )
}
function paused(s: Savanna, a: Animal) {
  if (lowHealth(a)) return '受伤休养中'
  if (a.mood > 0) return '正在归队'
  const e = s.eco
  if (
    young(a) &&
    e &&
    (e.outing >= 0 || e.chase || e.enemy || e.saga?.mentor || (e.saga && e.saga.phase !== 'idle'))
  )
    return '和领队练习中'
  if (a.cd > 0) return '休息 ' + Math.ceil(a.cd) + ' 秒'
  if (a.duty === 'graze') {
    if (s.formation === 'guard') return '围护中，暂停采草'
    if (s.food >= 88) return '饱食充足'
    if (gatheringRest(s) > 0) return '等同伴休息好'
    if (deep(s.animals[0]) || dist(a, s.animals[0]) > inRange(a) + 2) return '先跟上队伍'
    if (young(a) && s.animals.some((h) => h.role === 'hunter' && h.cd <= 0 && dist(h, a) < 14))
      return '躲避猎手'
  }
  return ''
}

export function herdPost(s: Savanna, a: Animal): string {
  if (s.pride) return ''
  if (a.role === 'leader') return '领队'
  if (!worker(a)) return ''
  if (a.bundle) return '正带草束回来'
  if (!a.duty) {
    if (!young(a)) return s.formation === 'forage' ? '随队觅食' : '随行'
    if (a.memory && a.memory.lead >= 0) return '带路去' + s.sites[a.memory.lead].name
    const skills = []
    if (a.memory && a.memory.water !== -1) skills.push('识水')
    if (a.memory && a.memory.grass.length >= 2) skills.push('寻草')
    if (a.memory?.defended) skills.push('护群')
    return '成长 ' + Math.floor(a.age * 100) + '% · ' + (skills.join('、') || '跟队学习')
  }
  const waiting = paused(s, a)
  if (waiting) return waiting
  if (a.duty === 'watch') return a.action === 'guard' ? '守在家人身边' : '留意猎手'
  const d = pasture(s, a)
  return d ? (onSite(a, d) ? '正在采草' : '前往' + d.name) : '附近没有足够嫩草'
}

function gather(s: Savanna, a: Animal, dt: number) {
  const p = s.animals[0]
  const trait = kin(s, a).trait
  if (a.bundle) {
    if (dist(a, p) > 3.2) {
      a.action = 'run'
      approach(a, p, Math.max(7.5, p.speed + 2) + (trait === 'swift' ? 1.5 : 0), dt, 2)
    } else {
      delete a.bundle
      const food = s.food
      s.food = meter(s.food + portion)
      a.cd = trait === 'patient' ? 21 : 26
      if (trait === 'gentle') p.hp = meter(p.hp + 5)
      if (trait === 'steady') s.stamina = meter(s.stamina + 6)
      lineageEvent(s, a, 'gather', '衔着草束追上了' + p.name + '。', p)
      lineageEvent(s, p, 'gather', '分到了' + a.name + '带回的第一束嫩草。', a)
      a.action = 'graze'
      a.timer = 1.4
      a.speed = 0
      fx(s, p, 'grass')
      fx(s, a, 'heart')
      say(s, a.name + ' 带回嫩草 · 饱食 +' + Math.round(s.food - food), true)
    }
    return true
  }
  if (paused(s, a)) return false
  const d = pasture(s, a)
  if (!d) return false
  if (!onSite(a, d)) {
    a.action = 'walk'
    approach(a, d, trait === 'swift' ? 5.8 : 4.7, dt)
  } else if (a.action !== 'graze' || a.aim.x !== d.x || a.aim.z !== d.z) {
    a.speed = 0
    a.action = 'graze'
    a.aim = { x: d.x, z: d.z }
    a.timer = trait === 'keen' ? 1.15 : 1.6
  } else if (!a.timer) {
    d.stock -= cost
    impact(s, d, 'graze')
    a.bundle = true
    a.cd = 26
    a.aim = { x: p.x, z: p.z }
    fx(s, a, 'grass')
  }
  return true
}

export function onWatch(s: Savanna, a: Animal) {
  return a.duty === 'watch' && !paused(s, a) && dist(a, s.animals[0]) < 13
}

function watch(s: Savanna, a: Animal, dt: number) {
  if (paused(s, a) || young(a)) return false
  const p = s.animals[0]
  const threat = nearest(
    p,
    s.animals,
    (h) => danger(h) && h.id !== s.eco?.enemy && s.animals.some((b) => b.id === h.target && member(b)),
    17
  )
  const ally = threat && s.animals.find((b) => b.id === threat.target)
  // Meet the attacker between its prey and the launch point.
  const aim =
    threat && ally && ally !== a ? radial(ally, facing(ally, threat), 2.3) : radial(p, p.yaw + 1.05, 3.6)
  if (dist(a, aim) > 0.65) {
    a.action = 'run'
    approach(a, aim, Math.max(8, p.speed + 2) + (kin(s, a).trait === 'bold' ? 1.5 : 0), dt, 0.4)
  } else {
    a.action = threat ? 'guard' : 'watch'
    walk(a, threat ? facing(a, threat) : facing(p, a), 0, dt)
  }
  return true
}

export function takeHit(s: Savanna, victim: Animal, enemy?: Animal) {
  const guard = nearest(victim, s.animals, (a) => !young(a) && !a.wound && onWatch(s, a), 3.7)
  if (!guard) return false
  const damage = guard.kind === 'buffalo' || guard.kind === 'elephant' ? 10 : 16
  guard.hp = meter(guard.hp - damage)
  injury(s, guard, damage, enemy)
  book(s).rescues++
  guard.action = 'guard'
  guard.cd = 22
  guard.mood = 1.5
  s.defended++
  fx(s, guard, 'hit')
  fx(s, victim, 'shield', 1.6)
  const deed = guard === victim ? '挡住扑击' : '替' + victim.name + '挡住扑击'
  lineageEvent(s, guard, 'guard', deed + '，自己负了伤。', victim === guard ? undefined : victim)
  if (victim !== guard) lineageEvent(s, victim, 'guard', '被' + guard.name + '挡在了身后。', guard)
  say(s, guard.name + deed + ' · 生命 −' + damage, true)
  return true
}

// A trained calf can share a little food or water when the family stops
// at the source. This neither creates hay nor teaches a new lesson.
function copyMeal(s: Savanna, a: Animal, dt: number) {
  const m = a.memory,
    p = s.animals[0]
  if (
    !m ||
    a.age < 0.5 ||
    p.speed > 0.2 ||
    s.formation === 'guard' ||
    dist(a, p) > 9 ||
    paused(s, a) ||
    deep(p)
  )
    return false
  const drink = s.water < 30 && m.water !== -1
  const feed =
    s.food < 30 &&
    m.grass.length >= 2 &&
    s.formation !== 'forage' &&
    !s.animals.some((b) => b.duty === 'graze') &&
    !gatheringRest(s)
  if (!drink && !feed) return false
  const d = nearest(
    p,
    s.sites,
    (b) =>
      onSite(p, b, 1.6) &&
      ((feed && b.kind === 'grass' && b.stock >= 30) ||
        (drink &&
          ((b.kind === 'ford' && Math.abs(p.x - riverX(p.z)) <= riverHalf(p.z) + 2) ||
            ((b.kind === 'pond' || (b.kind === 'well' && b.active)) && b.stock >= 9))))
  )
  if (!d) return false
  if (!onSite(a, d)) {
    a.action = 'walk'
    approach(a, d, 4.6, dt)
    return true
  }
  const water = d.kind !== 'grass'
  lineageEvent(
    s,
    a,
    water ? 'water' : 'gather',
    '自己在' + d.name + '找到了' + (water ? '水源' : '食物') + '。',
    p,
    d.id
  )
  if (d.kind !== 'ford') d.stock -= water ? 3 : 8
  if (water) s.water = meter(s.water + 10)
  else s.food = meter(s.food + 6)
  a.action = water ? 'drink' : 'graze'
  a.speed = 0
  a.cd = 26
  a.timer = 1.6
  impact(s, d, a.action)
  fx(s, a, water ? 'splash' : 'grass')
  say(s, a.name + ' 跟着你' + (water ? '喝水 · 水分 +10' : '采食 · 饱食 +6'), true)
  return true
}

export function work(s: Savanna, a: Animal, dt: number): boolean {
  if (s.pride || a.hp <= 0) return false
  if (a.duty === 'graze') return gather(s, a, dt)
  if (a.duty === 'watch') return watch(s, a, dt)
  return young(a) && copyMeal(s, a, dt)
}
