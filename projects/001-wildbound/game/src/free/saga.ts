import { child, dist, facing, herd, type Point, type Savanna } from './model'
import { basin } from './ecology'
import { addLog, approach, fx, meter, onSite, radial, say, spawn, walkable, deep } from './range'
import { stopAt, groundGift } from './territory'
import {
  isTactic,
  startTactic,
  tickTactic,
  tacticCall,
  tacticGoal,
  tacticHint,
  tacticPrompt,
} from './tactics'
import { fieldCall, fieldGoal, fieldPrompt, fieldHint, startField, tickField, isField } from './taleAction'
import { settle, inheritArc, offer, enlist } from './branches'
import {
  taleFor,
  book,
  cost,
  currentPlan,
  jobs,
  pathMemory,
  weave,
  type Saga,
  type Share,
  type Job,
} from './sagaBook'
import { startRush, tickRush, rushGoal, rushHint } from './stampede'
import { dodge } from './chase'

const goal = (s: Savanna) => stopAt(s, s.eco!.step)!
const close = (s: Savanna) => !!child(s) && dist(s.animals[0], child(s)!) < 12 && (!s.pride || s.pride.follow)
const visible = (s: Savanna) => !!child(s) && s.home >= 0 && (!s.pride || s.pride.shared > 0)
const enemy = (s: Savanna) => s.animals.find((a) => a.id === s.eco?.enemy)
const waiting = (s: Savanna) => (s.pride && !s.pride.follow ? '先低吼让幼狮跟随' : '等孩子靠近')
function quietTime(s: Savanna) {
  const k = child(s)
  if (!k || !s.eco?.saga?.arc) return 7
  const known = s.road?.history.some(
    (h) =>
      h.gen === s.generation &&
      h.result === 'win' &&
      (h.witness !== undefined ? h.witness === k.id : h.kid === k.name)
  )
  return known ? 3.5 : 7
}
const signal = (s: Savanna) => s.eco!.saga!.left <= 1.55
const action = (s: Savanna) => currentPlan(s.eco!.saga!).jobs[s.eco!.step]
const count = (v: number) => Math.ceil(v * 10) / 10 + ' 秒'
const label = (b: Saga, j: Job) => (!b.arc && b.id === 'elder' && j === 'quiet' ? '陪长辈歇脚' : jobs[j])
function blockedReason(s: Savanna, a: ReturnType<typeof currentPlan>) {
  const min = a.amount + (a.price === 'stamina' ? 0 : 5)
  return s[a.price] < min
    ? { water: '水分', food: '饱食', stamina: '体力' }[a.price] + '至少 ' + min + ' 才可出发'
    : ''
}
const title = (b: Saga) => taleFor(b).title
export function sagaPrompt(s: Savanna) {
  const b = s.eco?.saga
  if (!b) return ''
  if (isTactic(b.phase)) return tacticPrompt(s)
  if (isField(b.phase)) return fieldPrompt(s)
  if (b.phase === 'echo' && signal(s)) return !b.arc && b.id === 'call' ? '回应象群' : '回应呼唤'
  if (b.phase === 'guard' && enemy(s)?.action === 'warn') return '驱赶鬣狗'
  return ''
}
export function sagaProgress(s: Savanna) {
  const e = s.eco!,
    b = e.saga!,
    d = goal(s)
  if (b.choice === -1) return '按 L 选一条路 · 或按 1 / 2'
  if (!d) return '家族已记住这次选择'
  if (!visible(s)) return s.pride ? '先把第一餐带回狮穴' : '先用两份干草安家'
  if (isTactic(b.phase)) return tacticHint(s)
  if (isField(b.phase)) return fieldHint(s)
  if (b.phase === 'rush') return rushHint(s)
  if (b.phase === 'trail') return '贴近金色足迹 · ' + b.count + '/3 · ' + Math.ceil(b.left) + ' 秒'
  if (b.phase === 'quiet')
    return (!b.arc && b.id === 'elder' ? '陪长辈歇脚 · ' : '停下脚步，别惊动野群 · ') + count(b.left)
  if (b.phase === 'echo') return (signal(s) ? '现在按 R 回应' : '听到呼唤再按 R') + ' · ' + b.count + '/3'
  if (b.phase === 'guard')
    return (sagaPrompt(s) ? '现在按 R 驱赶' : '等鬣狗压低身子') + ' · ' + b.count + '/2'
  if (!close(s)) return waiting(s)
  if (b.left > 0) return '赶往' + d.name + ' · 余 ' + Math.ceil(b.left) + ' 秒'
  return d.name + ' · ' + label(b, action(s)) + (b.arc && e.step === 1 && offer(s) ? ' · L 可分工' : '')
}
export function sagaInfo(s: Savanna) {
  const e = s.eco,
    b = e?.saga
  if (!e || !b) return
  const def = taleFor(b)
  const option = (side: Share) => {
    const a = def.plans[side]
    return {
      label: a.label,
      cost: cost(a),
      blocked: blockedReason(s, a),
      effect: a.effect,
      site: b.routes[side][0],
    }
  }
  return {
    title: def.title,
    cause: b.cause + def.question,
    options: [option(0), option(1)] as const,
    progress: sagaProgress(s),
    history: b.records.map(
      (t) =>
        '第 ' +
        t.gen +
        ' 代 · ' +
        t.leader +
        '与' +
        t.kid +
        ' · ' +
        (t.title ? t.title + ' · ' : '') +
        (t.label ?? book[t.tale].plans[t.side].label) +
        '。' +
        (t.ending ?? book[t.tale].plans[t.side].ending) +
        (t.den !== undefined ? ' 迁到' + s.sites[t.den].name + '。' : '') +
        (t.helper ? ' 第二站由' + t.helper + '接手。' : '')
    ),
    result: e.step === 3 ? currentPlan(b).ending : '',
  }
}
export function sagaJourney(s: Savanna) {
  const e = s.eco!,
    b = e.saga!,
    a = currentPlan(b),
    story = taleFor(b)
  const stages =
    b.choice < 0
      ? ['打开手记，决定家族的去向']
      : a.jobs.map((job, i) => stopAt(s, i)!.name + ' · ' + label(b, job) + groundGift(s, i))
  return {
    title: title(b),
    stages,
    reward: b.choice < 0 ? '两条路线各有代价，决定以后将影响下一代。' : a.effect,
    detail: b.cause + story.question,
  }
}
export function sagaPoint(s: Savanna): Point | undefined {
  const e = s.eco!,
    b = e.saga!
  if (isTactic(b.phase)) return tacticGoal(s)
  if (isField(b.phase)) return fieldGoal(s)
  if (b.phase === 'rush') return rushGoal(s)
  if (b.phase === 'trail') return b.target
  return goal(s)
}
export function sagaTarget(s: Savanna) {
  const e = s.eco!
  return e.saga!.choice !== -1 && visible(s) ? (e.route[e.step] ?? -1) : -1
}
function reset(s: Savanna) {
  const e = s.eco!,
    b = e.saga!
  if (e.enemy) {
    const i = s.animals.findIndex((a) => a.id === e.enemy)
    if (i > 0) s.animals.splice(i, 1)
    e.enemy = 0
  }
  delete b.target
  delete b.field
  delete b.tactic
  delete e.rush
  b.phase = 'idle'
  b.count = 0
  b.left = 0
}
export function cancelChallenge(s: Savanna) {
  const e = s.eco
  if (!e?.saga) return
  if (e.saga.left > 0 && e.saga.phase === 'idle' && e.step > 0) e.step--
  reset(s)
}
export function beginSaga(s: Savanna, previous?: Saga) {
  const e = s.eco!
  inheritArc(s, previous?.records ?? [])
  const b = weave(s, previous?.records ?? [])
  e.saga = b
  e.story = b.id
  e.target = -1
  e.route = []
  addLog(s, '第 ' + s.generation + ' 代 · ' + title(b) + '。' + b.cause.slice(0, 96))
}
export function choosePath(s: Savanna, side: Share) {
  const e = s.eco,
    b = e?.saga
  if (!e || !b || b.choice !== -1 || s.status !== 'playing') return
  const choice = taleFor(b).plans[side]
  const why = blockedReason(s, choice)
  if (why) {
    say(s, why)
    return
  }
  s[choice.price] -= choice.amount
  b.choice = side
  e.route = b.routes[side].slice()
  e.target = sagaTarget(s)
  e.started = s.t
  say(s, choice.label + ' · ' + cost(choice) + ' · ' + stopAt(s, 0)!.name, true)
}
function failure(s: Savanna, message: string) {
  const e = s.eco!
  cancelChallenge(s)
  e.target = sagaTarget(s)
  s.destination = undefined
  say(s, message + ' · 回' + goal(s).name + '重试')
}
const relief = (s: Savanna, food: number) => {
  if (s.pride) s.eco!.stock = Math.min(4, s.eco!.stock + food)
  else s.hay = Math.min(24, s.hay + food)
  s.food = meter(s.food + food * 8)
}
function reward(s: Savanna) {
  const e = s.eco!,
    b = e.saga!,
    k = child(s)!,
    lands = e.basins
  const place = s.sites[e.route[0]],
    area = basin(s, place)!
  const meadows = s.sites.filter((d) => d.kind === 'grass' && basin(s, d) === area)
  const heal = () => {
    for (const a of herd(s)) a.hp = meter(a.hp + 32)
  }
  if (b.id === 'testament' && e.past) e.past.vow = b.choice === 0 ? 'land' : 'kin'
  if (b.arc) settle(s, b)
  else if (b.choice === 0) {
    if (b.id === 'testament' || b.id === 'storm' || b.id === 'pool') {
      for (const r of b.id === 'testament' ? lands : [area]) {
        r.wet = meter(r.wet + 35)
        r.burn = 0
        r.pressure = meter(r.pressure - 40)
        s.sites[r.pond].stock = meter(s.sites[r.pond].stock + 50)
      }
    } else if (b.id === 'elder') {
      heal()
      s.water = meter(s.water + 25)
    } else if (b.id === 'call' || b.id === 'vigil') {
      e.shield = true
      e.friends++
    } else {
      area.pressure = meter(area.pressure - 55)
      area.wet = meter(area.wet + 18)
      if (b.id === 'cinders') area.burn = 0
      for (const d of meadows) d.stock = meter(d.stock + 40)
    }
  } else {
    if (b.id === 'testament') {
      e.shield = true
      e.friends++
      relief(s, 3)
      s.water = 100
    }
    if (b.id === 'salt' || b.id === 'storm') heal()
    if (b.id === 'elder' || b.id === 'call') e.dodge = 'ready'
    if (b.id === 'cinders' || b.id === 'vigil' || b.id === 'storm' || b.id === 'silence') relief(s, 2)
    if (b.id === 'silence') s.food = 100
    if (b.id === 'vigil' || b.id === 'silence' || b.id === 'pool') area.pressure = meter(area.pressure + 28)
    if (b.id === 'pool' || b.id === 'herd') s.water = 100
  }
  k.bond = meter(k.bond + 12)
  const memory = pathMemory(s)
  e.chronicle.unshift(memory)
  e.chronicle.length = Math.min(36, e.chronicle.length)
  addLog(s, memory.slice(0, 126))
  fx(s, k, 'birth', 2.4)
  say(s, currentPlan(b).ending, true)
}
function advance(s: Savanna) {
  const e = s.eco!,
    b = e.saga!
  const job = action(s)
  const gained = groundGift(s, e.step, true)
  reset(s)
  e.started = s.t
  e.step++
  e.target = sagaTarget(s)
  s.destination = undefined
  fx(s, child(s)!, 'heart', 1.8)
  child(s)!.bond = meter(child(s)!.bond + 5)
  if (job === 'relay') {
    b.left = Math.ceil(dist(s.animals[0], goal(s)) / 4) + 10
    say(s, '衔稳补给 · ' + Math.ceil(b.left) + ' 秒内赶到' + goal(s).name)
  } else if (e.step === 3) {
    if (gained) addLog(s, stopAt(s, 2)!.name + gained)
    reward(s)
  } else say(s, label(b, job) + '成功' + gained + ' · 下一站 ' + goal(s).name, true)
}
export const assistance = offer
export function assist(s: Savanna) {
  if (!enlist(s)) return false
  advance(s)
  say(s, s.eco!.saga!.arc!.helper + '接手了第二站 · 你带孩子去' + goal(s).name, true)
  return true
}
function footprint(s: Savanna) {
  const b = s.eco!.saga!,
    d = goal(s)
  // Only place tracks on traversable terrain. Orient the first print from
  // the point of entry. Later turns use different sides of the same site.
  for (let i = 0; i < 8; i++) {
    const p = walkable(d, radial(d, 1.87 * b.count + 0.41 * d.id + 0.78 * i, Math.min(9, d.r + 2)))
    if (!deep(p) && dist(p, s.animals[0]) > 3.4) {
      b.target = p
      return
    }
  }
  b.target = walkable(s.animals[0], d)
}
function attack(s: Savanna) {
  const e = s.eco!,
    b = e.saga!,
    p = s.animals[0]
  const v = walkable(p, radial(p, p.yaw + (b.count === 0 ? 1 : -1) * 0.88, 15))
  const a = spawn(s, 'hyena', 'hunter', v.x, v.z, b.count ? '断尾' : '裂齿')
  e.enemy = a.id
  a.action = 'stalk'
  a.target = child(s)!.id
  fx(s, a, 'warn')
}
export function sagaUse(s: Savanna, commit: boolean): string {
  const e = s.eco!,
    b = e.saga!,
    d = goal(s),
    p = s.animals[0],
    k = child(s)
  if (!k || !d || !visible(s) || b.choice < 0) return ''
  if (b.phase !== 'idle') {
    if (commit) say(s, sagaProgress(s))
    return sagaPrompt(s) || '进行中'
  }
  if (!onSite(p, d, 1.55)) return ''
  // A carried meal must always be deliverable, even during a den chapter.
  if (s.pride?.meat && s.home === d.id && d === s.sites[s.home]) return ''
  if (!close(s) || !onSite(k, d, 6)) {
    if (['ford', 'pond', 'well'].includes(d.kind) || (!close(s) && s.pride && !s.pride.follow)) return ''
    if (commit) say(s, waiting(s))
    return '等孩子靠近'
  }
  const job = action(s)
  if (commit) {
    s.destination = undefined
    b.attempts++
    if (d === s.sites[d.id]) d.seen = true
    if (job === 'deliver' || job === 'relay') {
      advance(s)
      return jobs[job]
    }
    if (isTactic(job)) startTactic(s, job)
    else if (isField(job)) startField(s, job)
    else if (job === 'herd' || job === 'storm') {
      b.phase = 'rush'
      startRush(s, job === 'storm')
      say(s, '跑到青圈里 · 三波躲开两波')
    } else if (job === 'trail') {
      b.phase = job
      b.left = 21
      footprint(s)
      say(s, '找出三段足迹 · 靠近发光的印记')
    } else if (job === 'guard') {
      b.phase = job
      b.left = 9
      attack(s)
      say(s, '保护孩子 · 等鬣狗伏低再按 R，两次')
    } else if (job === 'echo') {
      b.phase = job
      b.left = 3
      say(s, '留意脚下的光圈 · 亮起时按 R 回应三次')
    } else {
      b.phase = job
      b.left = quietTime(s)
      say(
        s,
        b.left < 7
          ? '孩子认得野群的动静 · 静候时间减半'
          : !b.arc && b.id === 'elder'
            ? '和孩子陪着长辈 · 停留七秒'
            : '和孩子屏住呼吸 · 原地不动七秒'
      )
    }
  }
  return label(b, job)
}
export function sagaInput(s: Savanna, key: string) {
  const e = s.eco,
    b = e?.saga
  if (!e || !b) return false
  if (key === 'path:0' || key === 'path:1') {
    choosePath(s, key === 'path:0' ? 0 : 1)
    return true
  }
  if (b.phase === 'idle') return false
  if (key === 'call') {
    if (isTactic(b.phase)) {
      tacticCall(s)
      return true
    }
    if (isField(b.phase)) {
      fieldCall(s)
      return true
    }
    const k = child(s)
    if (!k) return true
    const p = s.animals[0]
    if (b.phase === 'guard') {
      const h = enemy(s)
      if (h?.action !== 'warn' || dist(h, p) > 15) {
        say(s, '留在孩子身边 · 等鬣狗伏低')
        return true
      }
      fx(s, h, 'shock')
      fx(s, p, 'call')
      s.defended++
      if (k.memory) k.memory.defended = true
      s.animals.splice(s.animals.indexOf(h), 1)
      e.enemy = 0
      if (++b.count === 2) advance(s)
      else {
        attack(s)
        b.left = 9
        say(s, '另一侧还有一只 · 看准再按 R')
      }
    } else if (b.phase === 'echo') {
      if (!signal(s)) {
        b.left = Math.min(b.left + 0.75, 3.5)
        say(s, '太早了 · 等回应提示亮起')
        return true
      }
      fx(s, p, 'call', 1.35)
      fx(s, k, 'heart')
      if (++b.count === 3) {
        advance(s)
        s.voice = { line: 'echo', at: s.t }
      } else {
        b.left = b.count === 1 ? 3.9 : 2.8
        say(s, '听见了 · 再等下一声')
      }
    }
    return true
  }
  return ['charge', 'care', 'formation', 'play', 'snack'].includes(key)
}
export function tickSaga(s: Savanna, dt: number) {
  const e = s.eco!,
    b = e.saga!,
    k = child(s),
    p = s.animals[0]
  if (!k || k.hp <= 0) {
    cancelChallenge(s)
    return
  }
  if (b.phase === 'idle') {
    if (b.left > 0) {
      b.left = Math.max(0, b.left - dt)
      if (!b.left) {
        e.step--
        failure(s, '补给散落了')
      }
    }
    return
  }
  if (isTactic(b.phase)) {
    const result = tickTactic(s, dt)
    if (result === 'win') advance(s)
    else if (result === 'lose')
      failure(s, b.phase === 'break' ? '火势又起' : b.phase === 'circle' ? '野群散了' : '地表干透了')
    return
  }
  if (isField(b.phase)) {
    const result = tickField(s, dt)
    if (result === 'win') advance(s)
    else if (result === 'lose')
      failure(
        s,
        b.phase === 'escort' ? '呼唤声远了' : b.phase === 'drive' ? '斑马没能跟上' : '风沙遮住了视线'
      )
    return
  }
  if (b.phase === 'rush') {
    const done = tickRush(s, dt)
    if (done === 'win') advance(s)
    if (done === 'lose') failure(s, '没能站稳脚步')
    return
  }
  if (b.phase !== 'trail' && !onSite(p, goal(s), 4)) {
    failure(s, '离得太远了')
    return
  }
  if (b.phase === 'quiet' && p.speed > 0.2) {
    b.left = quietTime(s)
    return
  }
  const old = b.left
  b.left = Math.max(0, b.left - dt)
  if (b.phase === 'trail') {
    if (b.target && dist(p, b.target) <= 2.2) {
      fx(s, b.target, 'star')
      s.destination = undefined
      if (++b.count === 3) {
        advance(s)
        return
      }
      footprint(s)
    }
    if (!b.left) failure(s, '风抹去了足迹')
  } else if (b.phase === 'quiet') {
    if (Math.ceil(old) !== Math.ceil(b.left)) fx(s, k, !b.arc && b.id === 'elder' ? 'heart' : 'grass', 1.1)
    if (!b.left) advance(s)
  } else if (b.phase === 'echo') {
    if (old > 1.55 && signal(s)) {
      fx(s, k, 'call', 1.55)
      fx(s, p, 'star', 1.5)
    }
    if (!b.left) {
      b.left = 3.15
      say(s, '错过了 · 听下一声')
    }
  } else if (b.phase === 'guard') {
    const h = enemy(s)
    if (!h) {
      failure(s, '鬣狗绕远了')
      return
    }
    if (h.action !== 'warn') {
      approach(h, k, 6.4, dt)
      if (dist(h, k) < 7.2 || b.left < 5) {
        h.speed = 0
        h.aim = { x: k.x, z: k.z }
        h.yaw = facing(h, k)
        h.timer = 2.6
        h.action = 'warn'
        b.left = 2.6
        fx(s, h, 'warn', 2.6)
      }
    } else if (!b.left) {
      const spared = dodge(s, k)
      if (!spared) k.hp = Math.max(1, k.hp - 9)
      failure(s, spared ? '幼崽闪开了' : '幼崽受惊了')
    }
  }
}
// Decisions keep affecting the land past the handover. Only the five most
// recent settlements affect upkeep; repeated choices have bounded returns.
export function legacyRate(s: Savanna) {
  const records = s.eco?.saga?.records
  if (!records) return 1
  let rate = 1
  for (let i = 0; i < Math.min(records.length, 5); i++) {
    const r = records[i]
    if (r.outcome) {
      if (r.outcome === 'spring') rate -= 0.06
      continue
    }
    if (r.side === 1 && ['salt', 'herd', 'pool', 'testament'].includes(r.tale)) rate -= 0.08
  }
  return rate
}
