import { away } from './prideWork'
import { child, dist, facing, member, type Point, type Animal, type Savanna } from './model'
import { approach, deep, fx, meter, radial, say } from './range'

// A cub tries to tag the parent's shadow. The circles are world positions,
// fixed from the instant the cub lowers its head until the charge lands.
export const radius = 2.8
const windows = [1.55, 1.25, 1]
// A hunter striking another herd is only an interruption when its actual
// path runs through the training pair. Family members still take priority.
function threatened(s: Savanna, h: Animal, p: Animal, k: Animal) {
  if (
    h.role !== 'hunter' ||
    !h.hp ||
    (h.action !== 'warn' && h.action !== 'pounce') ||
    Math.min(dist(h, p), dist(h, k)) >= 12
  )
    return false
  const target = s.animals.find((a) => a.id === h.target)
  if (!target || member(target)) return true
  const dx = h.aim.x - h.x,
    dz = h.aim.z - h.z
  const near = (a: Point) => {
    const t = Math.min(1, Math.max(0, ((a.x - h.x) * dx + (a.z - h.z) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(h.x + t * dx - a.x, h.z + t * dz - a.z) < 3.5
  }
  return near(p) || near(k)
}
export function canChase(s: Savanna) {
  const e = s.eco,
    k = child(s),
    p = s.animals[0]
  if (
    !e ||
    away(s) ||
    !k ||
    e.dodge ||
    (e.saga ? e.step !== 3 || (!e.chase && k.age >= 1) || !!e.saga.mentor : e.trips.length !== 1) ||
    e.outing >= 0 ||
    e.enemy ||
    s.status !== 'playing'
  )
    return false
  if (s.pride && (!s.pride.follow || s.pride.meat || s.pride.raid || p.action === 'pounce')) return false
  if (s.weather === 'fire' || (s.weather === 'drought' && s.weatherLeft < 9) || deep(p)) return false
  return (
    !s.animals.some((a) => threatened(s, a, p, k)) &&
    Math.min(k.hp, p.hp, s.food, s.water) > 20 &&
    dist(k, p) < (e.chase ? 15 : 9)
  )
}
export function stopChase(s: Savanna) {
  const e = s.eco,
    k = child(s)
  if (!e?.chase) return
  delete e.chase
  if (k) {
    k.timer = 0
    k.action = 'idle'
    k.speed = 0
  }
}
export function invite(s: Savanna) {
  if (s.eco?.chase) {
    stopChase(s)
    say(s, '收起玩心 · 继续上路')
    return
  }
  if (!canChase(s)) {
    say(s, s.eco?.saga ? '完成家族故事后，带未成年的幼崽到安全处练习' : '先照顾好幼崽 · 领路取水后可练习闪避')
    return
  }
  const p = s.animals[0]
  s.destination = undefined
  s.eco!.chase = { round: 0, score: 0, phase: 'circle', left: 3, aim: { x: p.x, z: p.z }, yaw: p.yaw }
  say(s, '它想扑你的影子 · 三回躲开两回，教它闪避')
  fx(s, child(s)!, 'heart')
}
export function chaseHint(s: Savanna) {
  const race = s.eco?.chase
  if (!race) return ''
  return race.phase === 'circle'
    ? '等金圈出现 · 已躲开 ' + race.score + ' 次'
    : '移出金圈 · ' + (race.left + (race.phase === 'mark' ? 0.56 : 0)).toFixed(1) + ' 秒'
}
export function chase(s: Savanna, k: Animal, dt: number) {
  const e = s.eco,
    q = e?.chase,
    p = s.animals[0]
  if (!q || !e || k.role !== 'young') return false
  if (!canChase(s)) {
    stopChase(s)
    if (s.t >= s.until) say(s, '陪练暂停 · 先回到孩子身边，留意四周')
    return false
  }
  q.left = Math.max(0, q.left - dt)
  k.timer = 0
  if (q.phase === 'circle') {
    const side = q.round % 2 ? -1 : 1
    const goal = radial(p, q.yaw + side * (0.5 + q.left * 0.46), 5.6)
    k.action = 'run'
    approach(k, goal, 6.8, dt, 0.25)
    if (q.left <= 0) {
      q.aim = { x: p.x, z: p.z }
      q.phase = 'mark'
      q.left = windows[q.round]
      fx(s, k, 'star', 0.7)
    }
  } else if (q.phase === 'mark') {
    k.action = 'warn'
    k.speed = 0
    k.yaw = facing(k, q.aim)
    if (q.left <= 0) {
      q.phase = 'rush'
      q.left = 0.56
      fx(s, k, 'dust', 0.52)
    }
  } else {
    k.action = 'charge'
    approach(k, q.aim, 12, dt, 0.12)
    if (q.left <= 0) {
      const clear = dist(p, q.aim) > radius
      if (clear) q.score++
      fx(s, q.aim, 'dust', 0.75)
      fx(s, k, clear ? 'star' : 'heart', 1.2)
      if (++q.round >= 3) {
        stopChase(s)
        if (q.score >= 2) {
          e.dodge = 'ready'
          if (e.saga) e.saga.sparred = true
          k.bond = meter(k.bond + 12)
          say(s, k.name + ' 学会了闪避 · 亲密 +12，能躲开一次袭击', true)
        } else say(s, k.name + ' 追上了你 · 等金圈出现后再闪开，可重试')
        return true
      }
      q.yaw = p.yaw
      q.phase = 'circle'
      q.left = q.round === 1 ? 2.6 : 1.9
      say(s, clear ? '躲开了 · ' + k.name + ' 再来一次' : k.name + ' 碰到了你的尾巴')
    }
  }
  return true
}
export function dodge(s: Savanna, a: Animal) {
  if (a.role !== 'young' || s.eco?.dodge !== 'ready') return false
  s.eco.dodge = 'spent'
  fx(s, a, 'shield', 1.6)
  s.defended++
  say(s, a.name + ' 记得那场追逐，侧身躲过了一扑', true, 'guard')
  return true
}
