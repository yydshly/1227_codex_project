import { battleTick, swing, hurtFactor } from './combat'
import { deltaTick, deltaHints } from './delta'
import { provisionTick } from './provisions'
import { roadTick } from './road'
import { nestTick } from './nest'
import { tickFamily } from './lineage'
import { ecology } from './ecology'
import { legacyRate } from './saga'
import { startGeneration, growth, journeyHints, refuge } from './generations'
import { species } from '../data'
import { clamp } from '../core/math'
import {
  DAY,
  dist,
  child,
  herd,
  member,
  climates,
  riverX,
  facing,
  type Weather,
  type Savanna,
  type Point,
} from './model'
import { spawn, meter, deep, wet, moveApart, walk, place, fx, addLog, say, onSite, nearest } from './range'
import { birth, lunge, fallen, recruit, use } from './life'
import { populate, replenish, wildlife } from './behaviour'
import { sites } from './sites'
import { lessonHint, updateLearning } from './learning'
import { startPride, spring, prideHints, prideState } from './pride'

export const STEP = 1 / 30
export function create(seed: number, mode: 'gnu' | 'lion' = 'gnu'): Savanna {
  const s: Savanna = {
    version: 1,
    seed,
    seq: 0,
    t: 0,
    day: 1,
    sun: 0.023,
    weather: 'sun',
    weatherLeft: 68,
    animals: [],
    sites: sites(),
    effects: [],
    fires: [],
    water: 59,
    food: 66,
    stamina: 100,
    formation: 'trail',
    charge: 0,
    call: 0,
    care: 0,
    home: -1,
    level: 0,
    hay: 0,
    salt: 0,
    generation: 1,
    births: 0,
    crown: 0,
    peak: 2,
    lesson: 'water',
    legacy: [],
    defended: 0,
    recruited: 0,
    drinks: 0,
    meals: 0,
    dug: false,
    status: 'playing',
    reason: '',
    won: false,
    log: [],
    feed: '',
    until: 0,
    hint: '',
    prompt: '',
    alert: '',
    enemy: 0,
    protected: false,
    hidden: false,
    family: [],
    danger: 0,
    nextBirth: 0,
    seen: [],
    voice: { line: 'savanna', at: 0 },
  }
  const p = spawn(s, 'gnu', 'leader', 0, 26, '赤土')
  p.yaw = -0.38
  const k = birth(s)
  k.x = 1.69
  k.z = 25.08
  s.effects = []
  populate(s)
  if (mode === 'lion') {
    startPride(s)
    startGeneration(s)
    return s
  }
  startGeneration(s)
  addLog(s, '赤土和栗子来到了琥珀潭。')
  wildlife(s, 0.0001)
  updateHints(s)
  return s
}
export function weatherDuration(s: Savanna, weather: Weather) {
  const cycle = s.eco ? Math.min(3, Math.floor((s.generation - 1) / 4)) : 0
  return { sun: 64 - cycle * 5, drought: 52 + cycle * 7, fire: 34, rain: 46 - cycle * 3 }[weather]
}
function climate(s: Savanna, dt: number) {
  const last = s.day
  s.day = 1 + Math.floor(s.t / DAY)
  s.sun = (0.023 + s.t / DAY) % 1
  if (last !== s.day)
    addLog(
      s,
      '第 ' + s.day + ' 天。' + s.animals[0].name + ' 和 ' + (herd(s).length - 1) + ' 位同伴仍在一起。'
    )
  if (Math.floor(s.t / 14) !== Math.floor((s.t - dt) / 14)) replenish(s)
  if ((s.weatherLeft -= dt) <= 0) {
    const next: Record<Weather, Weather> = { sun: 'drought', drought: 'fire', fire: 'rain', rain: 'sun' }
    s.weather = next[s.weather]
    s.weatherLeft = weatherDuration(s, s.weather)
    const detail = {
      drought: '水塘开始退水，留意井和河道',
      rain: '雨带转移 · 看地图找水草丰沛的河谷',
      sun: s.pride ? '去水边追踪野群' : '适合出门寻找同伴',
      fire: '避开火线，浅滩和水塘可避火',
    }
    say(s, climates[s.weather] + ' · ' + detail[s.weather], true)
    if (s.weather === 'fire') {
      const p = s.animals[0]
      for (let i = -7; i <= 7; i++) {
        if (i === -2 || i === 3) continue
        s.fires.push({ x: p.x + i * 6, z: p.z + (p.z > 0 ? -1 : 1) * (32 + Math.sin(i * 1.1) * 4), r: 2.7 })
      }
      s.crown = p.z > 0 ? 1 : -1
    } else s.fires = []
  }
  const dry = s.weather === 'drought' || s.weather === 'fire',
    rain = s.weather === 'rain'
  for (const d of s.sites) {
    if (s.eco && (d.kind === 'grass' || d.kind === 'pond')) continue
    const growth =
      d.kind === 'pond'
        ? dry
          ? -1.8
          : rain
            ? 4
            : 0.16
        : d.kind === 'well'
          ? d.active
            ? 0.8
            : 0
          : d.kind === 'salt'
            ? 0.55
            : d.kind === 'grass'
              ? rain
                ? 3.1
                : dry
                  ? -0.16
                  : 0.75
              : 0
    d.stock = meter(d.stock + dt * growth)
  }
  for (const f of s.fires) {
    f.z += dt * 2.23 * s.crown
    f.r =
      wet(f) ||
      s.sites.some((d) => (d.kind === 'pond' || d.kind === 'well') && d.stock > 5 && onSite(f, d, -0.5)) ||
      refuge(s, f)
        ? 0.01
        : 2.71 + Math.sin(f.x + s.t * 2.8) * 0.36
    for (const d of s.sites) if (d.kind === 'grass' && onSite(f, d)) d.stock = 0
  }
}
export type Motion = Point & { sprint: boolean }
const still = { x: 0, z: 0, sprint: false }
const progress = new WeakMap<Point, { best: number; wait: number }>()
// A rain current can outrun a swimming family heading upstream. On long
// auto-walks use a shallow crossing. Keep the final pin for the map and saves.
const crossings = new WeakMap<Point, Point[]>()
function heading(s: Savanna, goal: Point) {
  const p = s.animals[0]
  let course = crossings.get(goal)
  if (!course && s.weather === 'rain' && s.eco?.saga?.arc?.terrain && s.eco.saga.phase === 'idle') {
    const start = p.x - riverX(p.z),
      end = goal.x - riverX(goal.z)
    if (start * end < 0 && Math.abs(end) > 7 && dist(p, goal) > 18) {
      const [a, b] = [s.sites[21], s.sites[22]]
      const cost = (f: Point) => dist(f, p) + dist(f, goal)
      const ford = cost(a) < cost(b) ? a : b
      const offset = 10 * Math.sign(start)
      const exit = { x: ford.x - offset, z: ford.z }
      course = Math.abs(p.z - ford.z) < 6 || wet(p) ? [exit] : [{ x: ford.x + offset, z: ford.z }, exit]
      crossings.set(goal, course)
      say(s, '雨季水急 · 绕行' + ford.name)
    }
  }
  while (course?.length && dist(p, course[0]) < 1.4) course.shift()
  return course?.[0] ?? goal
}
function travel(s: Savanna, c: Motion, dt: number) {
  const p = s.animals[0]
  if (s.pride && p.action === 'pounce') {
    spring(s, dt)
    return
  }
  if (p.action === 'charge' && p.timer > 0) {
    lunge(s, p, dt)
    return
  }
  const axis = Math.hypot(c.x, c.z)
  if (axis > 0.08) s.destination = undefined
  if (s.destination && dist(p, s.destination) < 0.54) s.destination = undefined
  const l = s.pride
  if (l && c.sprint && axis > 0.08) l.sneak = false
  if (s.destination) {
    const a = l?.prey && l.sneak ? s.animals.find((a) => a.id === l.prey) : undefined
    if (a && l?.ready && dist(a, s.destination) < 3.8) s.destination = undefined
  }
  let next = s.destination && heading(s, s.destination)
  if (next) {
    const d = dist(p, next)
    const prev = progress.get(next)
    if (!prev || d < prev.best - 0.12) progress.set(next, { best: d, wait: 0 })
    else if ((prev.wait += dt) > 1.05) {
      s.destination = undefined
      next = undefined
      say(s, '前面有障碍 · 点空地绕开')
    }
  }
  const to = next
  if (to || axis > 0.08) {
    if (p.timer > 0) p.timer = 0
    const yaw = to ? facing(p, to) : Math.atan2(c.x, -c.z)
    const fast = c.sprint && s.stamina > 2 && !l?.sneak
    const speed =
      hurtFactor(p) *
      (l?.sneak ? 3.55 : fast ? 10.8 : 5.88) *
      (s.formation === 'guard' ? 0.74 : 1) *
      (deep(p) ? 0.46 : 1) *
      (s.animals.some((a) => a.kind === 'gazelle' && member(a)) ? 1.14 : 1) *
      (to ? 1 : Math.min(axis, 1))
    p.action = l?.sneak ? 'stalk' : fast ? 'run' : 'walk'
    walk(p, yaw, speed, dt, true)
    if (wet(p) && Math.floor(s.t * 3) !== Math.floor((s.t - dt) * 3)) fx(s, p, 'splash', 0.68)
    s.stamina = meter(s.stamina + dt * (fast ? -17 : 6.5))
  } else {
    if (p.timer <= 0) p.action = l?.sneak ? 'stalk' : s.formation === 'guard' ? 'guard' : 'idle'
    p.speed = 0
    s.stamina = meter(s.stamina + dt * 12)
  }
}
function upkeep(s: Savanna, dt: number) {
  const group = herd(s),
    p = group[0],
    k = child(s)
  const base = s.sites[s.home]
  s.protected = !!base && onSite(p, base, 1.8 * s.level)
  s.hidden = p.speed < 0.6 && onSite(p, place(s, p, 'grove'))
  const rest = s.protected || s.hidden
  const activity = 1 + 0.028 * (group.length - 2) + p.speed * 0.032
  const upkeep =
    activity *
    legacyRate(s) *
    dt *
    (s.eco ? 1 + Math.min(4, s.generation - 1) * 0.055 : 1) *
    (s.protected ? 0.58 : s.hidden ? 0.71 : 1)
  s.peak = Math.max(s.peak, group.length)
  s.water = meter(
    s.water -
      upkeep *
        (s.weather === 'drought' && !rest ? 0.91 : s.weather === 'rain' ? 0.12 : 0.52) *
        (s.legacy.includes('water') ? 0.69 : 1)
  )
  s.food = meter(s.food - upkeep * 0.415)
  const empty = s.food <= 0 || s.water <= 0
  if (!empty && rest)
    for (const a of group)
      if (a.hp > 0 && dist(a, p) < 12 && !(s.pride && a.role === 'young'))
        a.hp = meter(a.hp + dt * (s.protected ? 1.2 + s.level : 0.96))
  if (empty) p.hp = meter(p.hp - dt * 2.25)
  if (deep(p)) {
    p.z = clamp(p.z + (s.weather === 'rain' ? 4.6 : 1.7) * dt * (s.eco?.crossings ? 0.65 : 1), -96, 96)
    s.stamina = meter(s.stamina - dt * (s.eco?.crossings ? 7 : 11))
    if (s.stamina <= 0) p.hp = meter(p.hp - 6 * dt)
  }
  if (!s.pride && k && !empty && dist(k, p) < 13) {
    const previousAge = k.age
    if (!s.eco) k.age = clamp(k.age + 0.01 * dt * (s.protected ? 1.24 : 1), 0, 1)
    // Give the voice time to finish even if the player hands over the instant the calf matures.
    if (previousAge < 0.93 && k.age >= 0.93) s.voice = { line: 'home', at: s.t }
    if (previousAge < 1 && k.age >= 1) {
      fx(s, k, 'star', 2)
      say(s, k.name + ' 长大了 · 亲密达到 60 可回家交班', true)
    }
    if (p.speed > 1.5 && dist(p, k) < 6) k.bond = meter(k.bond + 0.068 * dt)
  }
  if (s.fires.length) {
    for (const a of s.animals) {
      if (
        a.kind === 'egret' ||
        wet(a) ||
        refuge(s, a) ||
        a.id === s.eco?.escort ||
        a.id === s.eco?.mother ||
        (s.protected && member(a) && s.level === 3)
      )
        continue
      if (!s.fires.some((f) => f.r > 0.1 && dist(a, f) < f.r)) continue
      if (s.sites.some((d) => (d.kind === 'pond' || d.kind === 'well') && d.stock > 5 && onSite(a, d)))
        continue
      a.hp = meter(a.hp - dt * (a.role === 'hunter' ? 0 : 12))
    }
  }
  if (s.waypoint && dist(p, s.waypoint) < 3) {
    say(s, '已到达' + s.waypoint.name)
    s.waypoint = undefined
  }
}
export function updateHints(s: Savanna) {
  if (s.delta?.inside) return deltaHints(s)
  if (s.pride) {
    prideHints(s)
    journeyHints(s)
    return
  }
  const p = s.animals[0],
    k = child(s),
    enemy = s.animals.find((a) => a.id === s.enemy),
    near = recruit(s)
  const warning = nearest(p, s.animals, (a) => a.role === 'hunter' && a.action === 'warn', 14)
  const home = s.sites[s.home]
  const water = s.water,
    food = s.food
  const fire = s.fires.some((f) => f.r > 1 && dist(f, p) < 13)
  const prey = enemy && s.animals.find((a) => a.id === enemy.target && a.role === 'wild')
  const rescue = enemy && prey && dist(p, enemy) < 17 && enemy.cd <= 0
  s.alert = rescue
    ? '冲撞救下' + prey.name + ' · 它会加入'
    : warning
      ? species[warning.kind].name + '将扑击 · 冲撞或横移'
      : fire
        ? '火线靠近 · 去水边或穿过缺口'
        : s.food === 0 && s.water > 0
          ? '饥饿 · 找嫩草或吃储备'
          : s.water < 15
            ? '缺水 · 到河岸或蓝色水源饮水'
            : s.food < 15
              ? '饥饿 · 找嫩草或吃储备'
              : deep(p)
                ? '深水有鳄鱼 · 靠近浅滩'
                : enemy && dist(p, enemy) < 13 && enemy.action !== 'flee'
                  ? species[enemy.kind].name + '靠近 · 冲撞或围护'
                  : Math.max(Math.abs(p.x), Math.abs(p.z)) > 95
                    ? '已到草原边缘 · 换个方向'
                    : ''
  s.prompt = use(s)
  const now = s.sites.find((d) => onSite(p, d, 1.6))
  s.hint =
    lessonHint(s) ||
    (s.t < 5 && p.speed === 0 && !s.meals && !s.drinks
      ? '点地面移动 · 试试靠近嫩草或水边'
      : water < 33
        ? '靠近水边饮水'
        : food < 33
          ? '去草甸采食'
          : near && s.recruited === 0
            ? '附近有' + species[near.kind].name + ' · 呼唤它加入'
            : !s.meals
              ? place(s, p, 'grass').name + '有嫩草 · 采食可储备干草'
              : !s.drinks
                ? '靠近' + place(s, p, 'pond').name + '饮水'
                : !home && s.hay < 2
                  ? '再采 ' + (2 - s.hay) + ' 份干草就能筑巢'
                  : !home
                    ? '可到' + place(s, p, 'den').name + '筑巢 · 也可另选'
                    : !k
                      ? '回家园再育幼崽'
                      : k.bond < 60
                        ? '安抚' + k.name + ' · 亲密 ' + Math.floor(k.bond) + ' / 60'
                        : herd(s).length < 3
                          ? '呼唤野群 · 需要一位伙伴'
                          : k.age >= 1
                            ? Math.min(water, food) < 35
                              ? '食水达到 35 再交班'
                              : '回' + home.name + '让' + k.name + '接班'
                            : now?.kind === 'den' && s.level < 3
                              ? '加固家园需要 2 干草和 1 盐'
                              : s.weather === 'drought'
                                ? '跟着象群找井 · 河流常年有水'
                                : !s.dug
                                  ? '找到' + place(s, p, 'well').name + ' · 大象会帮忙挖水'
                                  : s.level < 3
                                    ? '用 2 草 1 盐加固家园'
                                    : k.name + ' 正在学习 · 打开族群选择本领')
  journeyHints(s)
}
export function tick(s: Savanna, c: Motion = still, dt = STEP) {
  if (s.status !== 'playing') return
  s.t += dt
  for (const key of ['care', 'charge', 'call', 'nextBirth'] as const) s[key] = Math.max(0, s[key] - dt)
  battleTick(s, dt)
  if (s.delta?.inside) return deltaTick(s, c, dt)
  for (const a of s.animals) {
    a.timer = Math.max(0, a.timer - dt)
    a.cd = Math.max(0, a.cd - dt)
    a.mood = Math.max(0, a.mood - dt)
    if (a.role === 'young') a.trust = Math.max(0, a.trust - dt)
    a.phase = (a.phase + dt * (2 + Math.min(a.speed, 12) * 2.1)) % (Math.PI * 2)
  }
  s.effects = s.effects.filter((e) => s.t < e.start + e.life)
  climate(s, dt)
  ecology(s, dt)
  const leader = s.animals[0],
    x = leader.x,
    z = leader.z
  if (!swing(s, dt)) travel(s, c, dt)
  const walked = Math.hypot(leader.x - x, leader.z - z)
  upkeep(s, dt)
  if (!s.pride) updateLearning(s, dt)
  growth(s, dt)
  wildlife(s, dt)
  moveApart(s.animals)
  if (s.pride) prideState(s, dt)
  else fallen(s)
  tickFamily(s, dt)
  if (s.status === 'playing') {
    nestTick(s, dt)
    provisionTick(s, dt)
    roadTick(s, dt, walked, Math.hypot(c.x, c.z) > 0.08)
  }
  updateHints(s)
}
