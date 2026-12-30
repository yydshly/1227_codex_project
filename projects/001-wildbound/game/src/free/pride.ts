import { impactEnemy } from './combat'
import { restTogether } from './comfort'
import { littleGuide } from './nest'
import { seasonalName } from './lineage'
import {
  child,
  dist,
  facing,
  member,
  riverX,
  riverHalf,
  type Animal,
  type Savanna,
  type Point,
  type Quarry,
} from './model'
import { addLog, spawn, nearest, radial, meter, fx, say, walk, approach, onSite, place, deep } from './range'
import {
  assist,
  afterWork,
  away,
  canPick,
  clearJump,
  feed,
  endFlank,
  initialTeam,
  teamwork,
  workHint,
} from './prideWork'
import { species } from '../data'
import { fieldReady, startGeneration, advice, elephantGuard } from './generations'
import { impact } from './ecology'
import { kin, lineageEvent, retireKin } from './lineage'

export function startPride(s: Savanna) {
  const p = s.animals[0],
    k = child(s)!
  const home = s.sites[3]
  home.active = true
  home.seen = true
  s.home = home.id
  s.level = 1
  s.water = 79
  s.food = 71
  s.voice = undefined
  s.nextBirth = 0
  const where = (a: Animal, x: number, z: number) => {
    Object.assign(a, { x, z, aim: { x, z }, origin: { x, z }, yaw: 1.15 })
  }
  where(p, -26.5, 20)
  p.kind = 'lion'
  p.name = '暮金'
  where(k, -27.1, 18.08)
  delete k.memory
  k.kind = 'lion'
  k.name = '麦粒'
  k.age = 0.08
  k.bond = 18
  k.mood = 46
  s.animals = s.animals.filter((a) => a.role !== 'hunter' || a.kind !== 'lion')
  const z = spawn(s, 'zebra', 'wild', -15, 13, '雪耳', 1)
  z.action = 'drink'
  z.yaw = 0.25
  z.timer = 21
  p.yaw = facing(p, z)
  const hyena = s.animals.find((a) => a.kind === 'hyena')!
  where(hyena, -34, 36)
  hyena.cd = 40
  s.pride = {
    trial: '',
    choice: '',
    skills: [],
    sneak: false,
    wind: -1.24,
    cover: false,
    scent: 0,
    prey: z.id,
    alert: 0,
    range: dist(z, p),
    reach: 8,
    ready: false,
    meat: 0,
    hunts: 0,
    shared: 0,
    total: 0,
    follow: false,
    taught: false,
    atDen: true,
    raid: 0,
    respite: 0,
    chase: 0,
    alarm: 0,
    memory: [],
  }
  s.seen = ['lion', 'zebra']
  addLog(s, '暮金离开双树巢穴，为麦粒寻找第一餐。')
  s.hint = '潜行靠近水边的斑马'
  prideHints(s)
}

// Lion and cub share the watershed with the herds. Hunters must close in on a
// specific animal. The first meal is delivered at the den.
export const talents = { zebra: '伏草', gnu: '长啸', gazelle: '飞跃' }
const edible = (a: Animal) => a.role === 'wild' && ['gnu', 'zebra', 'gazelle'].includes(a.kind) && a.hp > 0
const stalkingRange = (s: Savanna) =>
  s.sites.some(
    (d) => (d.kind === 'grass' || d.kind === 'grove') && onSite(s.animals[0], d, 0.7) && d.stock > 10
  )
const inWater = (s: Savanna, p: Point) =>
  Math.abs(p.x - riverX(p.z)) < riverHalf(p.z) + 1.5 ||
  s.sites.some(
    (d) => (d.kind === 'pond' || (d.kind === 'well' && d.active)) && d.stock > 5 && onSite(p, d, 1.45)
  )
const towards = (a: Animal, b: Point) => Math.cos(facing(a, b) - a.yaw)
function track(s: Savanna, manual = false) {
  const l = s.pride!,
    p = s.animals[0]
  const current = s.animals.find((a) => a.id === l.prey && edible(a))
  if (l.meat || l.trial || l.team?.phase === 'return') {
    l.ready = false
    l.prey = 0
    l.range = l.alert = 0
    return
  }
  const seek = l.choice ? 300 : l.scent > 0 || manual ? 76 : 31
  let aim = current,
    score = Infinity
  for (const a of s.animals) {
    if (!edible(a) || (l.choice && a.kind !== l.choice)) continue
    const d = dist(p, a)
    if (d > seek && a !== current) continue
    const rank =
      d +
      (1 - towards(p, a)) * (manual ? 9 : 2.8) +
      (a.action === 'flee' ? 11 : 0) -
      (a === current && !manual ? (l.scent > 0 ? 10 : 4) : 0)
    if (rank < score) {
      score = rank
      aim = a
    }
  }
  if (l.team?.target) {
    aim = s.animals.find((a) => a.id === l.team!.target && edible(a))
    score = 0
  }
  if (!aim || score === Infinity || (!l.choice && dist(aim, p) > 85)) {
    l.prey = 0
    l.range = 0
    l.ready = false
    l.alert = 0
    return
  }
  l.prey = aim.id
  l.range = dist(aim, p)
  l.alert = aim.trust
  l.reach = (l.sneak ? 8.6 : 5.7) + (l.cover ? 0.8 : 0) + (l.skills.includes('gazelle') ? 1.5 : 0)
  l.ready =
    l.range <= l.reach &&
    l.alert < 100 &&
    aim.action !== 'flee' &&
    clearJump(p, aim) &&
    s.stamina >= 18 &&
    s.charge <= 0
}
function alarmHerd(s: Savanna, at: Point, range: number) {
  const p = s.animals[0]
  for (const a of s.animals)
    if (edible(a) && dist(a, at) < range) {
      a.action = 'flee'
      a.aim = radial(a, facing(p, a) + 0.45 * Math.sin(a.id), 15)
      a.trust = 100
      a.timer = 2.35
    }
}
function attempt(s: Savanna) {
  const l = s.pride!,
    p = s.animals[0]
  if (s.charge > 0 || p.action === 'pounce') return
  if (away(s) && l.team!.phase !== 'flush') {
    say(s, workHint(s))
    return
  }
  const rival = nearest(p, s.animals, (a) => a.kind === 'hyena' && l.raid === a.id && a.cd <= 0, 9)
  const prey = s.animals.find((a) => a.id === l.prey && edible(a))
  const target = (l.meat || !l.ready) && rival ? rival : prey
  if (!target) {
    say(s, l.meat ? '先分食或送回' + s.sites[s.home].name : '先嗅探附近的野群')
    return
  }
  if (s.stamina < 18) {
    say(s, '停下来恢复 18 点体力')
    return
  }
  if (dist(target, p) > l.reach + 3 && target !== rival) {
    say(s, '距离太远 · 潜行靠近再扑')
    return
  }
  if (!clearJump(p, target)) {
    say(s, '前方有树石 · 换一侧接近')
    return
  }
  p.action = 'pounce'
  p.timer = 0.42
  p.yaw = facing(p, target)
  const ready = l.ready || target === rival
  const reach = Math.min(dist(target, p), target === rival ? 9 : l.reach)
  p.aim = radial(p, p.yaw, reach)
  p.target = ready ? target.id : 0
  l.sneak = false
  l.ready = false
  l.chase = 0.42
  const trait = kin(s, p).trait
  s.charge = trait === 'swift' || (trait === 'bold' && s.care > 0) ? 1.9 : 2.4
  s.stamina -= 18
  s.destination = undefined
  fx(s, p, 'dust', 0.48)
}
export function spring(s: Savanna, dt: number) {
  const l = s.pride!,
    p = s.animals[0]
  approach(p, p.aim, dist(p, p.aim) / Math.max(dt, p.timer + dt), dt, 0, false)
  if (p.timer > 0.008) return
  const a = s.animals.find((v) => v.id === p.target)
  p.speed = 0
  p.target = 0
  p.action = 'idle'
  p.timer = 0
  l.chase = 0
  fx(s, p, 'dust', 0.8)
  if (!a || dist(p, a) > 2.25 || a.hp <= 0) {
    alarmHerd(s, p, 12)
    endFlank(s, false)
    say(s, '扑空了 · 绕到下风处再接近')
    return
  }
  if (a.kind === 'hyena') {
    if (impactEnemy(s, a, 59)) {
      s.defended++
      return
    }
    repel(s, a)
    a.timer = 2.44
    a.action = 'stun'
    return
  }
  if (!edible(a) || l.meat) return
  const close = child(s)!
  const flanked = l.team?.phase === 'flush'
  endFlank(s, true)
  const learned = l.follow && (flanked || dist(close, p) < 18) && l.shared > 0
  if (learned && !l.taught) {
    l.taught = true
    if (l.shared === 3 && !s.eco) close.age = 1
    close.bond = meter(close.bond + 22)
    fx(s, close, 'star', 2.2)
    addLog(s, close.name + ' 伏低身子，学会等待扑击的时机。')
  }
  impact(s, a, 'hunt')
  l.meat = a.kind === 'gazelle' ? 1 : 2
  const name = species[a.kind].name
  l.hunts++
  const leader = kin(s, p)
  s.food = meter(s.food + 22 + (leader.lesson === 'hunt' ? 4 : 0))
  if (leader.trait === 'steady') s.stamina = meter(s.stamina + 5)
  lineageEvent(
    s,
    p,
    'hunt',
    flanked ? '与' + close.name + '分头围住了' + name + '。' : '伏在草中等到了' + name + '。',
    learned ? close : undefined
  )
  if (learned)
    lineageEvent(
      s,
      close,
      'hunt',
      flanked ? '把' + name + '赶到了' + p.name + '面前。' : '看' + p.name + '扑向' + name + '，学会了等待。',
      p
    )
  p.action = 'graze'
  p.timer = 0.85
  s.animals.splice(s.animals.indexOf(a), 1)
  l.prey = 0
  l.scent = 0
  alarmHerd(s, p, 12)
  fx(s, p, 'star', 1.5)
  say(
    s,
    (learned ? close.name + ' 看会了 · ' : '') +
      name +
      '到手 · ' +
      l.meat +
      ' 份' +
      (l.follow && l.shared ? '，安全时按 T 分食' : '，带回狮穴'),
    true
  )
  raid(s)
}
function raid(s: Savanna) {
  const p = s.animals[0],
    l = s.pride!
  // A nearby opportunist can steal one portion. The player can evade it,
  // fight, or simply return to the shelter before it closes the gap.
  const rival = nearest(
    p,
    s.animals,
    (b) => b.kind === 'hyena' && b.id !== s.eco?.enemy && b.hp > 0 && b.action !== 'flee'
  )
  if (rival && dist(rival, p) < 56) {
    rival.cd = 0
    rival.timer = 0
    rival.action = 'stalk'
    rival.target = p.id
    l.raid = rival.id
    l.respite = l.hunts === 1 ? 1.45 : 0.45
  }
}
function repel(s: Savanna, h: Animal) {
  const l = s.pride!
  h.cd = 12
  h.timer = 3
  h.action = 'flee'
  h.aim = radial(h, facing(s.animals[0], h), 17)
  h.target = 0
  l.raid = 0
  s.defended++
  const p = s.animals[0],
    k = child(s)!
  if (kin(s, p).lesson === 'guard') s.stamina = meter(s.stamina + 8)
  lineageEvent(s, p, 'guard', '赶走抢食的鬣狗，保住了猎物。', k)
  if (dist(p, k) < 15) lineageEvent(s, k, 'guard', '听见' + p.name + '把抢食的鬣狗赶了出去。', p)
  fx(s, h, 'shock')
  say(s, '鬣狗退了 · 赶快带回食物', true)
}
export function trialReady(s: Savanna) {
  const l = s.pride,
    k = child(s)
  if (
    !l ||
    !fieldReady(s) ||
    !k ||
    l.shared < 3 ||
    l.trial ||
    !l.taught ||
    l.meat ||
    !l.ready ||
    s.care > 0 ||
    k.action === 'pounce'
  )
    return false
  const a = s.animals.find((a) => a.id === l.prey && edible(a))
  return !!a && dist(k, a) <= 14 && clearJump(k, a)
}
function finalLesson(s: Savanna) {
  const l = s.pride!,
    p = s.animals[0],
    k = child(s)!
  const a = s.animals.find((a) => a.id === l.prey && edible(a))
  if (!a || !l.ready) {
    say(s, '试猎 · 潜行靠近，出现可猛扑时再发令')
    return
  }
  if (dist(k, a) > 14) {
    say(s, '等' + k.name + '跟上再发令')
    return
  }
  if (!clearJump(k, a)) {
    say(s, '幼狮面前有障碍 · 侧移几步再发令')
    return
  }
  s.destination = undefined
  l.alarm = 1.25
  s.care = 2.5
  p.action = 'guard'
  p.timer = 0.6
  p.yaw = facing(p, a)
  k.timer = 0.56
  k.action = 'pounce'
  k.target = a.id
  k.yaw = facing(k, a)
  k.aim = { x: a.x, z: a.z }
  fx(s, p, 'call', 0.84)
}
function cubLeap(s: Savanna, k: Animal, dt: number) {
  const l = s.pride!
  approach(k, k.aim, dist(k, k.aim) / Math.max(dt, k.timer + dt), dt, 0, false)
  if (k.timer > 0.008) return
  const a = s.animals.find((a) => a.id === k.target && edible(a))
  k.action = 'watch'
  k.target = 0
  k.timer = 0
  k.speed = 0
  fx(s, k, 'dust', 0.86)
  if (!a || dist(a, k) > 2.4) {
    alarmHerd(s, k, 11)
    say(s, '这次没扑中 · 再试一次')
    return
  }
  impact(s, a, 'hunt')
  l.trial = a.kind as Quarry
  lineageEvent(
    s,
    k,
    'hunt',
    '在' + s.animals[0].name + '面前独自扑中了' + species[a.kind].name + '。',
    s.animals[0]
  )
  l.choice = ''
  a.hp = 0
  l.prey = 0
  l.hunts++
  l.meat = 1
  l.scent = 0
  l.sneak = false
  s.food = meter(s.food + 20)
  k.bond = 100
  fx(s, k, 'star', 1.7)
  alarmHerd(s, k, 9)
  say(s, k.name + ' 第一次猎到了' + species[a.kind].name + ' · 回巢传承「' + talents[l.trial] + '」', true)
  raid(s)
}
function roar(s: Savanna) {
  const p = s.animals[0],
    l = s.pride!,
    k = child(s)!
  if (away(s)) {
    say(s, workHint(s))
    return
  }
  if (s.care > 0) {
    say(s, '等 ' + Math.ceil(s.care) + ' 秒再低吼')
    return
  }
  if (!l.raid && l.shared === 3 && l.taught && !l.trial && !l.meat) {
    if (!l.follow) {
      l.follow = true
      k.timer = 0
      k.action = 'walk'
      fx(s, p, 'call')
      say(s, k.name + ' 正在赶来 · 等它靠近再发令')
      return
    }
    if (fieldReady(s)) {
      finalLesson(s)
      return
    }
    if (s.eco?.saga && k.age >= 0.9) {
      say(s, '还差 ' + Math.ceil(100 - k.age * 100) + '% 成年 · ' + advice(s))
      return
    }
  }
  l.alarm = 1.2
  s.care = 3.8
  p.timer = 0.8
  p.action = 'guard'
  fx(s, p, 'call', 1.25)
  const reach = l.skills.includes('gnu') ? 17 : 12
  const h = nearest(p, s.animals, (a) => a.kind === 'hyena' && a.cd <= 0 && a.id === l.raid, reach)
  if (h) {
    repel(s, h)
    return
  }
  if (l.raid) {
    say(s, '等鬣狗接近到 ' + reach + ' 米再低吼')
    s.care = 0
    return
  }
  if (l.shared === 3 && l.taught && !l.trial && l.meat) {
    say(s, '先回狮穴分享，再带幼狮试猎')
    return
  }
  if (l.trial) {
    say(s, '带' + k.name + '回狮穴接班')
    return
  }
  if (!l.shared) {
    say(s, k.name + ' 守在巢边 · 先带回第一餐')
    return
  }
  l.follow = !l.follow
  if (l.follow && !l.taught && k.bond < 75) s.voice = { line: 'rescue', at: s.t }
  k.action = 'walk'
  k.timer = 0
  say(s, l.follow ? k.name + (l.taught ? ' 跟上了' : ' 跟上了 · 让它看一次捕猎') : k.name + ' 正在回巢', true)
}
export function newLeader(s: Savanna, wetland = false) {
  const l = s.pride!,
    p = s.animals[0],
    k = child(s)!,
    d = s.sites[s.home]
  if (!l.trial && !wetland) return
  const old = s.animals.find((a) => a.role === 'elder')
  if (old) {
    if (old.hp > 0) retireKin(s, old, s.generation + 1)
    s.animals.splice(s.animals.indexOf(old), 1)
  }
  const gift = l.trial ? talents[l.trial] : '芦苇伏猎'
  if (l.trial && !l.skills.includes(l.trial)) l.skills.push(l.trial)
  s.family.unshift('第 ' + s.generation + ' 代 · ' + p.name + ' → ' + k.name + ' · ' + gift)
  if (s.family.length > 36) s.family.pop()
  s.animals[s.animals.indexOf(k)] = p
  s.animals[0] = k
  p.role = 'elder'
  p.origin = { x: d.x, z: d.z }
  p.action = 'rest'
  p.timer = 0
  k.role = 'leader'
  k.hp = 100
  k.age = 1
  k.action = 'idle'
  k.target = 0
  k.timer = 0
  k.yaw = p.yaw
  const names = [
    '小满',
    '赤耳',
    '月光',
    '棉花',
    '米粒',
    '禾风',
    '小狄',
    '乌云',
    '琥珀',
    '朝露',
    '桑叶',
    '栗壳',
    '阿禾',
    '星辰',
    '向阳',
    '清泉',
    '小川',
    '麦芽',
    '南风',
    '小芒',
    '青树',
    '金砂',
    '飞虹',
    '溪石',
  ]
  const name = names[s.generation - 1] ?? seasonalName(s)
  const baby = spawn(s, 'lion', 'young', d.x + 0.8, d.z - 1.4, name === k.name ? '初雪' : name)
  baby.mood = 46
  baby.age = 0.08
  baby.bond = 18
  baby.yaw = p.yaw
  s.generation++
  s.births++
  s.destination = undefined
  if (s.eco && l.meat) s.eco.stock = Math.min(4, s.eco.stock + l.meat)
  if (l.team) {
    if (l.team.catches || l.team.assists)
      addLog(s, k.name + ' 独猎 ' + l.team.catches + ' 次，家人协助 ' + l.team.assists + ' 次。')
    l.team = { ...initialTeam(l.team.role), auto: !!l.team.auto }
  }
  delete l.serving
  l.trial = ''
  l.choice = ''
  l.meat = 0
  l.shared = 0
  l.follow = false
  l.taught = false
  l.raid = 0
  l.sneak = false
  l.memory.unshift(k.name + ' 学会了「' + gift + '」，接替了' + p.name + '。')
  l.memory.length = Math.min(20, l.memory.length)
  s.reason =
    k.name +
    ' 也有了自己的幼崽。' +
    p.name +
    ' 留在巢口，替它守着' +
    baby.name +
    '。家族传下了「' +
    gift +
    '」。'
  startGeneration(s)
  s.status = 'victory'
  s.won = true
  fx(s, baby, 'birth', 2)
  say(s, k.name + ' 接班 · ' + baby.name + ' 出生了', true, 'inherit')
}
function denUse(s: Savanna, go = false) {
  const l = s.pride!,
    p = s.animals[0],
    k = child(s)!,
    d = s.sites[s.home]
  if (l.atDen) {
    if (away(s)) return ''
    if (l.trial) {
      if (!fieldReady(s)) return advice(s)
      if (p.cd > 0) return '分享中…'
      if (dist(k, d) > 13) return '等' + k.name + '回到巢边'
      if (go) newLeader(s)
      return '让' + k.name + '接班'
    }
    if (l.meat > 0) {
      if (l.shared === 3 && l.team && s.eco && s.eco.stock < 4 && p.cd <= 0) {
        if (go) {
          const n = Math.min(l.meat, 4 - s.eco.stock)
          s.eco.stock += n
          s.food = meter(s.food + 9 * (l.meat - n))
          l.meat = 0
          l.raid = 0
          delete l.serving
          fx(s, k, 'heart')
          say(s, '给家中留下了 ' + n + ' 份猎物 · 存粮 ' + s.eco.stock + '/4', true)
        }
        return '存放余粮'
      }
      if (p.cd > 0) return '分享中…'
      if (dist(k, p) > 12) return '等幼狮回家'
      if (go) {
        p.cd = 1.05
        const stocked = s.eco?.stock ?? 0
        l.meat--
        feed(s, k, p, 1, true)
        delete l.serving
        if (l.shared === 3 && (l.taught || s.eco)) {
          if (l.taught) l.follow = true
          if (s.eco) s.eco.stock = Math.min(4, s.eco.stock + l.meat)
          else s.food = meter(s.food + l.meat * 9)
          l.meat = 0
        }
        if (!l.meat) l.raid = 0
        else if (s.eco) l.serving = true
        if (!s.eco && l.shared === 3 && l.taught && l.total === 3) s.voice = { line: 'home', at: s.t }
        fx(s, k, 'heart', 1.66)
        say(
          s,
          s.eco && s.eco.stock > stocked
            ? '幼狮吃饱了 · 巢里存粮 ' + s.eco.stock + ' 份'
            : l.shared === 3 && l.taught
              ? !fieldReady(s)
                ? '分食完成 · ' + advice(s)
                : '最后一课 · 带' + k.name + '去试猎，靠近后发令'
              : k.name + ' 吃饱了 · ' + l.shared + ' / 3' + (l.shared === 1 ? ' · 低吼让它跟随' : ''),
          true
        )
      }
      return '分享食物 · ' + l.meat + ' 份'
    }
    if (fieldReady(s) && l.shared === 3 && l.taught) return '带幼狮出发试猎'
    return l.shared && !l.follow ? '低吼让幼狮跟随' : '回巢休息'
  }
  if (inWater(s, p)) {
    if (p.cd > 0) return '饮水中…'
    if (go) {
      if (s.water < 97) impact(s, p, 'drink')
      s.water = meter(
        s.water +
          (s.eco?.springs.some((id) => onSite(p, s.sites[id], 1.45)) ? 80 : 58) +
          (kin(s, p).lesson === 'water' ? 8 : 0)
      )
      if (dist(p, k) <= 9) {
        const bank = nearest(
          p,
          s.sites,
          (q) => ['pond', 'ford', 'well'].includes(q.kind) && onSite(p, q, 1.45)
        )
        lineageEvent(
          s,
          k,
          'water',
          '跟着' + p.name + '记住了' + (bank?.name ?? '河岸') + '的水路。',
          p,
          bank?.id
        )
      }
      s.drinks++
      p.action = 'drink'
      p.timer = 1.3
      p.cd = 1
      fx(s, p, 'splash')
      say(s, '水分 ' + Math.ceil(s.water))
    }
    return '饮水'
  }
  const d2 = place(s, p, 'rock')
  if (onSite(p, d2, 1.2)) {
    if (go) {
      for (const a of s.sites) if (dist(p, a) < 65) a.seen = true
      d2.active = true
      say(s, '谷地尽收眼底 · 已记下周围地标')
    }
    return '登高望远'
  }
  if (go) say(s, l.meat ? '把食物带到' + d.name : '靠近水源饮水，在家园分享猎物')
  return ''
}
export function reserveReason(s: Savanna) {
  const p = s.animals[0],
    l = s.pride,
    e = s.eco
  if (!l || !e?.stock) return '巢里没有存粮'
  if (!onSite(p, s.sites[s.home], 1.8)) return '回巢后取用'
  if (s.food > 55) return '饱食不高于 55 可取用'
  if (
    s.status !== 'playing' ||
    p.cd > 0 ||
    l.raid ||
    s.enemy ||
    e.enemy ||
    e.chase ||
    e.saga?.mentor ||
    (e.saga && e.saga.phase !== 'idle') ||
    p.action === 'pounce' ||
    child(s)?.action === 'pounce' ||
    away(s)
  )
    return '先结束当前行动'
  return ''
}
export function lionOrder(s: Savanna, key: string) {
  const p = s.animals[0],
    l = s.pride!
  if (p.action === 'pounce' || child(s)?.action === 'pounce') return
  if (key === 'snack') {
    const why = reserveReason(s)
    if (why) {
      say(s, why)
      return
    }
    const e = s.eco!
    e.stock--
    p.action = 'graze'
    p.timer = 1.1
    p.cd = 1.1
    s.food = meter(s.food + 32)
    s.destination = undefined
    fx(s, p, 'heart')
    say(s, '取用一份存粮 · 饱食 +32 · 巢中还有 ' + e.stock + ' 份', true)
    return
  }
  if (key.startsWith('quarry:') && canPick(s)) {
    const q = key.slice(7) as Quarry
    if (!Object.hasOwn(talents, q)) return
    l.choice = l.choice === q ? '' : q
    s.destination = undefined
    l.prey = 0
    track(s, true)
    say(s, l.choice ? '试猎' + species[q].name + ' · 传承「' + talents[q] + '」' : '改为就近试猎')
  }
  if (key === 'formation') {
    if (l.team) delete l.team.resumeWalk
    l.sneak = !l.sneak
    say(s, l.sneak ? '潜行 · 留意气味飘向' : '恢复行走')
  }
  if (key === 'call' && l.team?.phase === 'stalk' && l.team.plan === 'solo') {
    assist(s)
    return
  }
  if (key === 'call' && s.call <= 0) {
    l.scent = kin(s, p).trait === 'keen' ? 8 : 6
    s.call = 7
    track(s, true)
    fx(s, p, 'call', 0.94)
    say(
      s,
      l.meat ? '巢穴在' + s.sites[s.home].name : l.prey ? '发现踪迹 · 靠近再扑' : '附近很安静 · 往水源去'
    )
  }
  if (key === 'care') roar(s)
  if (key === 'charge') attempt(s)
  if (key === 'use') {
    s.destination = undefined
    const t = denUse(s, true)
    if (t.startsWith('等') || t.startsWith('回巢') || t.startsWith('低吼')) say(s, t)
  }
  prideHints(s)
}

function thief(s: Savanna, a: Animal, dt: number) {
  const l = s.pride!,
    p = s.animals[0],
    d = dist(a, p)
  if (l.raid !== a.id || !l.meat || l.respite > 0 || s.protected) {
    if (l.raid === a.id && s.protected) l.raid = 0
    if (a.action === 'flee' && a.timer > 0) {
      approach(a, a.aim, 6.8, dt)
      return
    }
    a.target = 0
    if (dist(a, a.origin) > 3) {
      a.action = 'walk'
      approach(a, a.origin, 2.5, dt)
    } else {
      a.action = 'watch'
      a.speed = 0
    }
    return
  }
  a.target = p.id
  if (a.action === 'pounce') {
    approach(a, a.aim, 15, dt, 0, false)
    if (dist(a, p) < 2.3) {
      if (elephantGuard(s, p)) {
        a.cd = 15
        a.action = 'flee'
        a.aim = radial(a, facing(p, a), 16)
        a.timer = 3
        l.raid = 0
        return
      }
      l.meat--
      delete l.serving
      fx(s, p, 'hit')
      say(s, '鬣狗叼走了一份 · ' + (l.meat ? '剩下一份，快回家' : '下次等它靠近再低吼'), true)
    } else if (a.timer > 0 && dist(a, a.aim) > 0.2) return
    else say(s, '躲开了 · 快带食物回家')
    l.raid = 0
    a.target = 0
    a.cd = 15
    a.timer = 2.8
    a.action = 'flee'
    a.aim = radial(a, facing(p, a), 16)
  } else if (a.action === 'warn') {
    if (a.timer <= 0) {
      a.action = 'pounce'
      a.timer = 0.68
      fx(s, a, 'dust')
    }
  } else if (d < 7.8) {
    a.yaw = facing(a, p)
    a.action = 'warn'
    a.timer = 1.52
    a.speed = 0
    a.aim = radial(a, a.yaw, d + 0.8)
    fx(s, a, 'warn', 1.52)
  } else {
    a.action = 'stalk'
    approach(a, p, 8.8, dt)
  }
}

export function prideActor(s: Savanna, a: Animal, dt: number) {
  const p = s.animals[0],
    l = s.pride!
  if (p.action === 'pounce' && p.target === a.id && l.team?.phase === 'flush') {
    a.action = 'watch'
    a.speed = 0
    return true
  }
  if (teamwork(s, a, dt)) return true
  if (a.kind === 'hyena') {
    thief(s, a, dt)
    return true
  }
  if (member(a)) {
    const cub = a.role === 'young',
      follow = cub && l.follow
    if (cub && a.action === 'pounce') {
      cubLeap(s, a, dt)
      return true
    }
    if (cub && a.timer > 0 && a.action === 'graze' && l.team?.role === 'nurse') {
      const old = s.animals.find(
        (v) => v.role === 'elder' && v.action === 'nuzzle' && v.timer > 0 && dist(v, a) < 4
      )
      if (old) {
        a.speed = 0
        a.yaw = facing(a, old)
        return true
      }
    }
    if (a.timer > 0 && a.action === 'graze' && dist(p, a) < 13) {
      if (dist(a, p) > 2.6) approach(a, p, 7, dt, 2.3)
      else {
        a.speed = 0
        a.yaw = facing(a, p)
      }
      return true
    }
    if (cub && l.meat && s.protected && dist(a, p) > 2.65) {
      a.action = 'walk'
      approach(a, p, 6.5, dt, 2.35)
      return true
    }
    if (l.follow && !l.meat && !l.raid && !l.trial && !l.sneak && restTogether(s, a, dt)) return true
    if (follow && littleGuide(s, a, dt)) return true
    const dest = follow
      ? radial(p, p.yaw + 2.68, 2.5)
      : radial(s.sites[s.home], cub ? 0.3 : -1.2, cub ? 1.8 : 3.3)
    const d = dist(a, dest)
    if (d > 1.2) {
      const speed = Math.min(14, (l.sneak && follow ? 3.6 : 5.9) + Math.max(0, d - 2) * 1.4)
      a.action = speed > 7 ? 'run' : follow && l.sneak ? 'stalk' : 'walk'
      approach(a, dest, speed, dt, 0.4)
    } else {
      a.action = follow
        ? l.sneak
          ? 'stalk'
          : 'watch'
        : !cub || Math.sin(s.t * 0.27) < -0.4
          ? 'rest'
          : 'idle'
      walk(a, facing(a, p), 0, dt)
    }
    return true
  }
  if (!edible(a)) return false
  if ((p.action === 'pounce' && p.target === a.id) || (l.alarm > 0 && child(s)?.target === a.id)) {
    a.speed = 0
    a.action = 'watch'
    return true
  }
  if (a.action === 'flee' && a.timer > 0) {
    a.trust = meter(a.trust - 19 * dt)
    approach(a, a.aim, a.kind === 'gazelle' ? 9 : 7, dt)
    return true
  }
  const d = dist(a, p)
  const scent = Math.cos(l.wind - facing(p, a)) > 0.5
  const seen = towards(a, p) > 0.26
  const noise = p.speed > 7 ? 1.75 : l.sneak ? (l.skills.includes('zebra') ? 0.27 : 0.36) : 1
  const horizon = (scent ? 16 : 12) + (seen ? 2 : 0) + (p.speed > 7 ? 6 : 0)
  if (d < horizon && (!s.protected || d < 8)) {
    const notice = (13 + Math.max(0, 13 - d) * 4 + (d < 4 ? 52 : 0)) * (seen ? 1.42 : 1) * (scent ? 1.8 : 1)
    const still =
      p.speed < 0.3 && d > 5 ? (l.sneak ? (kin(s, p).trait === 'patient' ? 0.17 : 0.24) : 0.65) : 1
    a.trust = meter(
      a.trust + dt * notice * noise * still * (l.cover ? 0.5 : 1) * (s.weather === 'rain' ? 0.72 : 1)
    )
    if (a.trust >= 100) {
      alarmHerd(s, a, 6.5)
      if (a.id === l.prey && !l.meat && (l.sneak || l.scent > 0) && s.until <= s.t && !s.eco?.enemy)
        say(s, '被发现了 · 伏低，从下风处接近')
      return true
    }
    if (a.trust > 62) {
      a.action = 'watch'
      a.yaw = facing(a, p)
      a.timer = 0.4
      a.speed = 0
      return true
    }
  } else a.trust = meter(a.trust - 24 * dt)
  return false
}

export function prideState(s: Savanna, dt: number) {
  const p = s.animals[0],
    k = child(s)!,
    l = s.pride!
  for (const key of ['scent', 'respite', 'alarm', 'chase'] as const) l[key] = Math.max(0, l[key] - dt)
  // Each extra portion takes a real bite. Walking away cancels the next bite.
  if (l.serving) {
    if (!l.meat || !onSite(p, s.sites[s.home], 1.8) || dist(p, k) > 12 || p.action === 'pounce')
      delete l.serving
    else if (p.cd <= 0) denUse(s, true)
  }
  if (k.hp > 0) afterWork(s, dt, fieldReady(s))

  if (k.mood <= 0) k.hp = meter(k.hp - 0.51 * dt)
  if (k.hp <= 0 || p.hp <= 0) {
    s.status = 'ended'
    s.reason =
      k.hp <= 0
        ? k.name + ' 没能等到下一餐。带回食物，及时在巢边分享。'
        : (s.water <= 0
            ? '漫长的缺水耗尽了体力。'
            : s.food <= 0
              ? '暮色降临，饥饿的猎手倒下了。'
              : p.name + ' 没能走出险境。') +
          ' 家族共捕猎成功 ' +
          l.hunts +
          ' 次。'
    addLog(s, s.reason)
  }
  for (let i = s.animals.length - 1; i > 0; i--) {
    const a = s.animals[i]
    if (!member(a) && a.hp <= 0) s.animals.splice(i, 1)
  }
}
export function prideHints(s: Savanna) {
  const p = s.animals[0],
    k = child(s)!,
    l = s.pride!,
    den = s.sites[s.home]
  l.atDen = onSite(p, den, 1.8)
  l.wind = -1.24 + Math.sin(s.t * 0.038) * 2.69 + Math.sin(s.t * 0.11) * 0.32
  l.cover = stalkingRange(s)
  track(s)
  if (p.action === 'pounce' || k.action === 'pounce' || (away(s) && l.team?.phase !== 'flush'))
    l.ready = false
  const h = s.animals.find((a) => a.id === l.raid),
    r = h ? dist(p, h) : Infinity
  const a = s.animals.find((v) => v.id === l.prey)
  const blocked = a && l.range <= l.reach && !clearJump(p, a)
  const fire = s.fires.some((f) => f.r > 1 && dist(f, p) < 13)
  s.alert = fire
    ? '火线靠近 · 绕开火墙，向水边跑'
    : deep(p)
      ? '深水有鳄鱼 · 去浅滩'
      : h && r <= (l.skills.includes('gnu') ? 17 : 12)
        ? '鬣狗抢食 · 低吼驱赶或横移躲扑'
        : s.water < 18
          ? '口渴 · 去水边饮水'
          : k.hp < 26
            ? '幼狮虚弱 · 尽快回巢分享'
            : s.food < 22 && !!s.eco?.stock
              ? l.atDen
                ? '按 B 取一份存粮 · 饱食 +32'
                : '巢里还有存粮 · 回家按 B'
              : l.alert > 74 && a?.action !== 'flee' && !l.ready
                ? '猎物警觉 · 拉开距离再潜行'
                : ''
  s.prompt = denUse(s)
  s.hint =
    k.action === 'pounce'
      ? k.name + ' 扑出去了'
      : l.trial
        ? '试猎成功 · 回' + den.name + '交班'
        : p.action === 'pounce'
          ? '扑击中'
          : l.atDen && s.prompt.startsWith('让')
            ? s.prompt
            : l.meat
              ? l.atDen
                ? s.prompt
                : '带食物回' + den.name + (h ? ' · 小心鬣狗' : '')
              : fieldReady(s) && l.shared === 3 && l.taught
                ? l.ready
                  ? a && dist(k, a) > 14
                    ? '等幼狮跟上'
                    : a && !clearJump(k, a)
                      ? '幼狮面前有障碍 · 向侧面移动'
                      : '发令 · 让' + k.name + '自己扑猎'
                  : blocked
                    ? '绕开前面的树石'
                    : a
                      ? '带' + k.name + '潜行靠近 · 可扑时发令'
                      : l.choice
                        ? '没有找到' + species[l.choice].name + ' · 在家族换目标'
                        : '嗅探猎物，带幼狮试猎'
                : l.shared && !l.follow && !l.taught
                  ? '低吼让' + k.name + '跟随 · 带它捕猎'
                  : !a
                    ? '嗅探野群 · 往水边寻找'
                    : a.action === 'flee'
                      ? '先拉开距离，等野群平静'
                      : l.ready
                        ? '现在扑击 · ' + a.name
                        : blocked
                          ? '树石挡路 · 绕到侧面'
                          : s.stamina < 18
                            ? '停下来恢复体力'
                            : !l.sneak
                              ? '潜行靠近' + a.name + '，看准时机扑击'
                              : Math.cos(l.wind - facing(p, a)) > 0.5
                                ? '气味正飘向猎物 · 绕到侧面'
                                : '潜行接近 · 距离 ' + Math.ceil(l.range) + ' 米'
}
