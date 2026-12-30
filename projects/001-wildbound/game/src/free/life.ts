import { impactEnemy, fieldOrder } from './combat'
import { deltaOrder } from './delta'
import { seasonalName } from './lineage'
import { sagaInput } from './saga'
import { kin as relative, lineageEvent, loss, retireKin } from './lineage'
import { invite, stopChase } from './chase'
import { species } from '../data'
import {
  child,
  dist,
  member,
  herd,
  formations,
  lessons,
  riverX,
  riverHalf,
  facing,
  type Savanna,
  type Animal,
  type Site,
  type Point,
  type Lesson,
} from './model'
import { nearest, onSite, radial, fx, say, spawn, meter, addLog, approach } from './range'
import { herdOrder } from './herdWork'
import { teamOrder } from './prideWork'
import { initLearning, learned, learnFrom, lessonHint } from './learning'
import {
  resetChildProgress,
  startGeneration,
  expeditionUse,
  defendCalf,
  advice,
  fieldReady,
} from './generations'
import { impact } from './ecology'
import { lionOrder } from './pride'
export const MAX = 32
const names = [
  '栗子',
  '小雨',
  '小满',
  '琥珀',
  '禾苗',
  '暮云',
  '浅浅',
  '冬青',
  '清露',
  '星河',
  '月牙',
  '小树',
  '山茶',
  '飞絮',
  '青岚',
  '白露',
  '霜叶',
  '麦穗',
  '朝霞',
  '石榴',
  '云朵',
  '细雪',
  '木棉',
  '晨星',
]
const retiredLimit = 6

// Native herds are assigned positive group numbers. Only family-born
// wildebeest stay in group zero when they leave the travelling herd.
function settle(s: Savanna, animal: Animal, home: Point, cooldown: number) {
  delete animal.duty
  delete animal.bundle
  animal.role = 'wild'
  retireKin(s, animal)
  animal.origin = { x: home.x, z: home.z }
  animal.cd = cooldown
  if (animal.kind !== 'gnu' || animal.group !== 0) return
  const retired = s.animals.filter((a) => a.kind === 'gnu' && a.group === 0 && a.role === 'wild')
  if (retired.length <= retiredLimit) return

  // Older saves can contain many retirees. Keep the newest retiree and
  // anyone still being pursued, even if the excess has to leave later.
  const keep = new Set(s.animals.map((a) => a.target))
  keep.add(animal.id)
  const leaving = retired
    .filter((a) => !keep.has(a.id))
    .sort((a, b) => a.id - b.id)
    .slice(0, retired.length - retiredLimit)
  if (!leaving.length) return
  s.animals = s.animals.filter((a) => !leaving.includes(a))
  addLog(s, leaving[0].name + (leaving.length > 1 ? '等长辈' : '') + '随野群迁往远方。')
}

export function birth(s: Savanna) {
  const p = s.animals[0],
    name = names[s.births++] ?? seasonalName(s)
  const kid = spawn(s, 'gnu', 'young', p.x + 1.65, p.z + 1.1, name === p.name ? '红豆' : name)
  initLearning(kid)
  kid.yaw = p.yaw - 0.4
  s.nextBirth = 28
  fx(s, kid, 'birth', 2.4)
  return kid
}
export function inherit(s: Savanna, kid: Animal, lost = false) {
  const p = s.animals[0]
  const passed = learned(s)
  s.family.unshift(
    '第 ' +
      s.generation +
      ' 代 · ' +
      p.name +
      ' → ' +
      kid.name +
      ' · ' +
      (passed ? lessons[s.lesson] : '临危接班')
  )
  s.family.length = Math.min(s.family.length, 36)
  s.generation++
  if (passed && !s.legacy.includes(s.lesson)) s.legacy.push(s.lesson)
  const i = s.animals.indexOf(kid)
  s.animals[i] = p
  p.role = 'elder'
  p.action = 'idle'
  p.timer = 0
  s.animals[0] = kid
  delete kid.memory
  delete kid.duty
  delete kid.bundle
  kid.cd = 0
  kid.role = 'leader'
  kid.timer = 0
  kid.hp = 100
  kid.action = 'idle'
  kid.aim = { x: kid.x, z: kid.z }
  s.destination = undefined
  s.lesson = (['water', 'courage', 'grass'] as const).find((k) => !s.legacy.includes(k)) ?? 'water'
  if (!lost) {
    const elders = s.animals.filter((a) => a.role === 'elder')
    if (elders.length >= 3 || herd(s).length >= MAX) {
      const old = elders[0]
      settle(s, old, p, 45)
    }
    s.water -= 15
    s.food -= 15
    const baby = birth(s)
    say(s, kid.name + ' 领队，幼崽' + baby.name + '出生了', true, 'inherit')
  } else {
    say(s, p.name + ' 倒下了，' + kid.name + ' 接下族群', true, 'inherit')
  }
  startGeneration(s)
  if (!lost) {
    s.status = 'victory'
    s.won = true
    s.reason = '长大的' + kid.name + '记得来时的路。家族有了新的领队。'
  }
}
export function fallen(s: Savanna) {
  const a = s.animals[0]
  if (a.hp <= 0) {
    loss(s, a)
    const k = child(s)
    // No free supplies on succession. A bonded adult must reach food or
    // water before its own strength runs out.
    const famine = !s.water || !s.food
    if (k && k.age >= 1 && k.hp > 0 && (!famine || (s.home >= 0 && k.bond >= 60 && dist(a, k) < 13))) {
      const strength = k.hp
      inherit(s, k, true)
      if (famine) {
        s.waypoint = undefined
        k.hp = Math.min(80, strength)
        const why = s.water <= 0 ? '水' : '草'
        s.family[0] += ' · 断' + why + '中接班'
        lineageEvent(s, k, 'guard', '没有等到' + a.name + '起身。第一次独自带队找' + why + '。', a)
        say(s, a.name + '倒下了 · ' + k.name + '带队，立即找' + why, true, 'inherit')
      }
    } else {
      s.status = 'ended'
      s.reason =
        s.water <= 0
          ? '最后一滴水也喝完了。下一次，试着在旱季之前找到象井。'
          : s.food <= 0
            ? '草料耗尽。分头觅食可以帮你熬过缺粮时刻。'
            : s.fires.some((f) => dist(a, f) < f.r)
              ? '火线追上了队伍。到水中躲避，或从火线缺口逃生。'
              : '领队没能站起来。围护、水牛和冲撞都能保护族群。'
      addLog(s, a.name + ' 的足迹停在了这里。')
      return
    }
  }
  for (let i = s.animals.length - 1; i > 0; i--) {
    const gone = s.animals[i]
    if (gone.hp > 0) continue
    if (member(gone) && gone !== a) {
      loss(s, gone)
      say(s, gone.name + ' 没能回来' + (gone.role === 'young' ? ' · 回家园可再育幼崽' : ''), true)
    }
    if (gone.role === 'young') resetChildProgress(s)
    if (
      gone.role !== 'hunter' ||
      !s.battle?.tracks.some((t) => !t.loss && t.at === s.t && dist(t, gone) < 0.1)
    )
      fx(s, gone, 'down', 1.4)
    s.animals.splice(i, 1)
  }
}
export const atBank = (p: Point) => Math.abs(p.x - riverX(p.z)) <= riverHalf(p.z) + 2
export const visit = (s: Savanna, p = s.animals[0]) => nearest(p, s.sites, (a) => onSite(p, a, 1.6))
const benefits: Record<string, string> = {
  zebra: '更早预警',
  gazelle: '奔跑加速',
  buffalo: '替队伍挡伤',
  giraffe: '看得更远',
  elephant: '靠近干井时挖水',
  gnu: '跟随你同行',
}
export function recruit(s: Savanna) {
  const p = s.animals[0]
  return nearest(
    p,
    s.animals,
    (a) =>
      a.role === 'wild' &&
      a.kind !== 'egret' &&
      a.id !== s.eco?.escort &&
      a.id !== s.eco?.mother &&
      a.cd <= 0,
    12
  )
}
function call(s: Savanna) {
  if (s.call > 0) {
    say(s, '再等 ' + Math.ceil(s.call) + ' 秒呼唤')
    return
  }
  const a = recruit(s),
    p = s.animals[0]
  fx(s, p, 'call', 1.45)
  // A call always summons the family, even when a local recruit is unaffordable.
  s.call = relative(s, p).trait === 'keen' ? 2 : 3
  for (const m of herd(s)) if (m !== p) m.mood = 3
  if (!a) {
    say(s, '同伴向你靠拢 · 靠近野群 12 米内呼唤')
    return
  }
  if (herd(s).length >= MAX) {
    say(s, '队伍已满 · 最多同行 ' + MAX + ' 只')
    return
  }
  if (s.water <= 12 || s.food <= 12) {
    say(s, '补足食水再招募 · 各需高于 12')
    return
  }
  const cost = a.kind === 'elephant' || a.kind === 'buffalo' ? 1 : 0
  if (s.salt < cost) {
    say(s, '招募' + species[a.kind].name + '需要 1 份盐')
    s.call = 1
    return
  }
  s.salt -= cost
  s.food -= 4
  a.role = 'herd'
  a.bond = 45
  a.timer = 0
  a.action = 'walk'
  a.mood = 4
  s.recruited++
  lineageEvent(s, a, 'kin', '听见' + p.name + '的呼唤，离开野群跟它同行。', p)
  lineageEvent(s, p, 'kin', '把' + a.name + '叫到了身边。', a)
  fx(s, a, 'heart')
  say(s, a.name + ' 加入 · ' + benefits[a.kind], true)
  const kin = child(s)
  if (kin) kin.bond = meter(kin.bond + 4)
}
function care(s: Savanna) {
  const a = child(s)
  if (!a) {
    say(s, '到家园迎接新幼崽')
    return
  }
  if (s.care > 0) {
    say(s, '再等 ' + Math.ceil(s.care) + ' 秒安抚')
    return
  }
  if (dist(s.animals[0], a) > 8) {
    say(s, a.name + ' 还在远处 · 先呼唤')
    return
  }
  if (s.food < 4) {
    say(s, '安抚需要 3 点食物')
    return
  }
  s.food -= 3
  const p = s.animals[0],
    parent = relative(s, p)
  s.care = parent.trait === 'patient' ? 10 : 14
  a.bond = meter(a.bond + 16)
  a.hp = meter(a.hp + 20 + (parent.trait === 'gentle' ? 8 : 0) + (parent.lesson === 'care' ? 6 : 0))
  lineageEvent(s, p, 'care', '停下来，等' + a.name + '靠在肩上。', a)
  lineageEvent(s, a, 'care', '在' + p.name + '身边安下心来。', p)
  a.mood = 3
  a.action = 'nuzzle'
  a.timer = 2.8
  fx(s, a, 'heart', 2)
  say(s, a.name + ' 靠了过来 · 亲密 +16', a.bond <= 52)
}
function denAction(s: Savanna, d: Site, commit: boolean) {
  const k = child(s),
    all = herd(s),
    old = s.sites[s.home]
  if (d.id !== s.home) {
    if (
      old &&
      ((s.destination && dist(s.destination, d) > d.r + 2) || (s.waypoint && dist(s.waypoint, d) > d.r + 2))
    ) {
      if (commit) say(s, '途经' + d.name + ' · 要搬家，请在地图点这处巢址')
      return '路过巢址 · 地图选址迁居'
    }
    if (s.hay < 2) return '筑巢还缺 ' + (2 - s.hay) + ' 干草'
    if (commit) {
      if (old) old.active = false
      d.active = true
      s.home = d.id
      s.level = Math.max(1, s.level)
      s.hay -= 2
      fx(s, d, 'star', 2)
      say(s, '在' + d.name + (old ? '安下新家' : '筑巢了') + ' · 可在这里休养', true)
    }
    return (old ? '迁居' : '筑巢') + ' · 2 干草'
  }
  if (!k) {
    if (s.hay < 1 || s.water < 25 || s.food < 25) return '育幼需 1 草，食水各达 25'
    if (commit) {
      s.hay--
      s.water -= 15
      s.food -= 15
      if (all.length >= MAX) {
        const leave = all.find((a) => a.role === 'elder') ?? all.find((a) => a.role === 'herd')
        if (leave) {
          settle(s, leave, d, 40)
          leave.rescued = false
        }
      }
      resetChildProgress(s)
      const kid = birth(s)
      lineageEvent(
        s,
        kid,
        'kin',
        '在' + d.name + '出生，第一次见到了' + s.animals[0].name + '。',
        s.animals[0],
        d.id
      )
      lineageEvent(s, s.animals[0], 'kin', '在' + d.name + '迎来了' + kid.name + '。', kid, d.id)
      say(s, '家园里诞生了' + kid.name, true)
    }
    return '育幼 · 1 草 / 食水各 15'
  }
  if (k.age >= 1 && k.bond >= 60 && all.length >= 3 && s.nextBirth <= 0) {
    if (!fieldReady(s)) return advice(s)
    if (!learned(s)) return lessonHint(s)
    if (s.water < 35 || s.food < 35) return '交班需食水各达 35'
    if (dist(k, d) > 14) return '呼唤' + k.name + '回家'
    if (commit) inherit(s, k)
    return '让' + k.name + '接班 · 食水各 15'
  }
  if (s.level < 3 && s.hay >= 2 && s.salt >= 1) {
    if (commit) {
      s.hay -= 2
      s.salt--
      s.level++
      fx(s, d, 'star', 2)
      say(s, '家园 ' + s.level + ' 级 · ' + (s.level === 2 ? '扩大守护范围' : '火线无法伤害巢区'), true)
    }
    return '加固 · 2 草 1 盐'
  }
  return k.age < 1
    ? '休养 · 成长 ' + Math.floor(k.age * 100) + '%'
    : k.bond < 60
      ? '亲密达 60 可交班'
      : all.length < 3
        ? '再招 1 只可交班'
        : '在家休养'
}
function eat(s: Savanna, action: 'drink' | 'graze', p: Point, nourishing: boolean) {
  const me = s.animals[0]
  if (nourishing) me.hp = meter(me.hp + 5)
  for (const m of herd(s)) {
    if (dist(m, me) > 9) continue
    m.action = action
    m.timer = 1.5
    m.speed = 0
    if (nourishing && m.role === 'young') m.bond = meter(m.bond + 3)
  }
  fx(s, p, action === 'drink' ? 'splash' : 'grass')
}
export function use(s: Savanna, commit = false) {
  const p = s.animals[0],
    d = visit(s)
  if (commit) s.destination = undefined
  if (d?.kind === 'den') {
    const before = s.feed
    const prompt = denAction(s, d, commit)
    if (commit && s.feed === before && s.status === 'playing') say(s, prompt)
    return prompt
  }
  if (d?.kind === 'salt' || d?.kind === 'grass') {
    if (p.cd > 0) return '采集中…'
    const green = d.kind === 'grass'
    if (d.stock < (green ? 22 : 34)) {
      const t = green ? '等草长回来' : '盐地正在恢复'
      if (commit) say(s, t)
      return t
    }
    if (commit) {
      p.cd = 0.85
      if (green) {
        const q = relative(s, p)
        if (q.trait === 'swift') p.cd = 0.55
        d.stock -= 22
        s.hay = Math.min(24, s.hay + 1)
        s.meals++
        const heal = s.food < 85 && s.water > 0
        s.food = meter(s.food + (s.legacy.includes('grass') ? 47 : 35) + (q.lesson === 'gather' ? 4 : 0))
        s.stamina = meter(s.stamina + 18)
        eat(s, 'graze', p, heal)
        say(s, '吃下嫩草 · 干草 ' + s.hay + ' / 24', s.meals === 1)
        impact(s, p, 'graze')
        learnFrom(s, 'graze')
        const k = child(s)
        if (k && dist(p, k) <= 9)
          lineageEvent(s, k, 'gather', '跟着' + p.name + '尝过' + d.name + '的嫩草。', p, d.id)
      } else {
        if (s.salt >= 12) {
          say(s, '盐袋已满')
          return '盐袋已满'
        }
        d.stock -= 34
        s.salt++
        fx(s, p, 'star')
        say(s, '拾取矿盐 · 可招募大象或水牛', s.salt === 1)
      }
    }
    return green ? '采食 · 干草 +1' : '拾盐 +1'
  }
  if (d?.kind === 'well' && !d.active) {
    const text = s.salt >= 2 ? '挖井 · 2 盐' : '带象来挖井或备 2 盐'
    if (commit) {
      if (s.salt < 2) say(s, text)
      else {
        s.salt -= 2
        openWell(s, d)
      }
    }
    return text
  }
  if (d?.kind === 'pond' || d?.kind === 'well' || atBank(p)) {
    if (d && d.kind !== 'ford' && d.stock < 6) {
      if (commit) say(s, '这里干涸了 · 试试河流或象井')
      return '水源干涸'
    }
    if (p.cd > 0) return '饮水中…'
    if (commit) {
      p.cd = 0.88
      const heal = s.water < 85 && s.food > 0
      if (s.water < 97 && d && d.kind !== 'ford') d.stock = Math.max(0, d.stock - 6)
      if (s.water < 97) impact(s, p, 'drink')
      s.water = meter(
        s.water + (d && s.eco?.springs.includes(d.id) ? 80 : 55) + (relative(s, p).lesson === 'water' ? 8 : 0)
      )
      s.drinks++
      eat(s, 'drink', p, heal)
      say(s, '喝饱水了 · 水分 ' + Math.round(s.water), s.drinks === 1)
      learnFrom(s, 'drink')
      const k = child(s)
      if (k && dist(p, k) <= 9)
        lineageEvent(s, k, 'water', '记得' + p.name + '带自己到' + (d?.name ?? '河岸') + '喝水。', p, d?.id)
    }
    return '饮水'
  }
  if (d?.kind === 'rock') {
    if (commit) {
      const found = s.sites.filter((a) => !a.seen && dist(a, p) < 68)
      for (const a of found) a.seen = true
      d.active = true
      fx(s, p, 'call', 2)
      say(
        s,
        found.length ? '登高望远 · 新发现 ' + found.length + ' 处地标' : '周围的地标都已记下',
        !!found.length
      )
    }
    return '登高望远'
  }
  if (d?.kind === 'grove') {
    if (commit) {
      p.timer = 3
      p.action = 'rest'
      say(s, '停在树荫下 · 避暑、隐蔽、疗伤')
    }
    return '树下休息'
  }
  if (commit) {
    if (s.hay && s.food < 35) snack(s)
    else say(s, '靠近水源、嫩草或家园再互动')
  }
  return s.hay && s.food < 35 ? '吃干草 · 1 份' : ''
}
function snack(s: Savanna) {
  const p = s.animals[0]
  if (!s.hay || s.food >= 94) {
    say(s, !s.hay ? '还没有干草' : '已经吃饱了')
    return
  }
  if (p.cd > 0) {
    say(s, '等一下再吃')
    return
  }
  p.cd = 0.85
  s.hay--
  eat(s, 'graze', p, s.food < 85 && s.water > 0)
  s.food = meter(s.food + 24)
  say(s, '吃下储备 · 剩 ' + s.hay + ' 份干草')
}
export function openWell(s: Savanna, d: Site) {
  if (d.active) return
  s.dug = true
  d.active = true
  d.stock = 100
  fx(s, d, 'splash', 2.1)
  if (dist(s.animals[0], d) < 25) {
    say(s, d.name + ' 涌出了清水', true, 'guide')
    d.seen = true
  } else addLog(s, '象群在' + d.name + '挖出了水。')
}
export function strike(s: Savanna, a: Animal) {
  if (impactEnemy(s, a, a.action === 'warn' || a.action === 'pounce' ? 54 : 38)) {
    s.defended++
    return
  }
  a.timer = 1.75
  a.action = 'stun'
  a.cd = 13
  a.speed = 0
  const k = child(s)
  if (k) k.bond = meter(k.bond + 6)
  s.defended++
  fx(s, a, 'hit')
  fx(s, a, 'shock', 0.65)
  const prey = s.animals.find((v) => v.id === a.target)
  const p = s.animals[0],
    q = relative(s, p)
  s.stamina = meter(s.stamina + (q.trait === 'steady' ? 5 : 0) + (q.lesson === 'guard' ? 8 : 0))
  if (k && dist(k, p) <= 15)
    lineageEvent(s, k, 'guard', '学着' + p.name + '迎向' + species[a.kind].name + '。', p)
  a.target = 0
  if (prey?.role === 'wild' && prey.hp > 0 && dist(a, prey) < 28 && herd(s).length < MAX) {
    prey.role = 'herd'
    prey.bond = 86
    prey.rescued = true
    prey.mood = 5
    prey.timer = 0
    prey.action = 'run'
    s.recruited++
    lineageEvent(s, p, 'guard', '从' + species[a.kind].name + '口中救下了' + prey.name + '。', prey)
    lineageEvent(s, prey, 'guard', '没忘记' + p.name + '替自己挡下追击的那一刻。', p)
    fx(s, prey, 'heart', 2)
    say(s, '救下' + prey.name + ' · 它将替家族挡下一扑', true, 'rescue')
    learnFrom(s, 'guard')
    return
  }
  say(s, '击退' + species[a.kind].name + ' · 族群脱险', true, s.defended === 1 && k ? 'guard' : undefined)
  lineageEvent(
    s,
    p,
    'guard',
    '冲散了身后的' + species[a.kind].name + '。',
    prey && member(prey) ? prey : undefined
  )
  learnFrom(s, 'guard')
}
export function order(s: Savanna, key: string) {
  if (s.status !== 'playing') return
  if (['stance', 'fight', 'tend'].includes(key)) return fieldOrder(s, key)
  if (s.battle?.swing) return
  if (s.delta?.inside) return deltaOrder(s, key)
  if (key === 'team' || key.startsWith('family:')) {
    if (s.pride) teamOrder(s, key)
    else if (key !== 'team') herdOrder(s, key)
    return
  }
  if (sagaInput(s, key)) return
  if (key === 'play') {
    invite(s)
    return
  }
  if (s.eco?.chase && ['care', 'charge', 'call', 'use'].includes(key)) stopChase(s)
  if (defendCalf(s, key)) return
  if (
    key === 'use' &&
    s.animals[0].action !== 'pounce' &&
    child(s)?.action !== 'pounce' &&
    expeditionUse(s, true)
  )
    return
  if (s.pride) {
    lionOrder(s, key)
    return
  }
  if (key === 'snack') {
    snack(s)
    return
  }
  const p = s.animals[0]
  if (key === 'use') use(s, true)
  if (key === 'care') care(s)
  if (key === 'call') call(s)
  if (key === 'formation') {
    s.formation = s.formation === 'trail' ? 'guard' : s.formation === 'guard' ? 'forage' : 'trail'
    say(
      s,
      formations[s.formation] +
        ' · ' +
        (s.formation === 'guard'
          ? '保护幼崽，减速减伤'
          : s.formation === 'forage'
            ? '同伴去采草，小心落单'
            : '伙伴跟紧领队')
    )
    fx(s, p, 'shield')
  }
  if (key.startsWith('lesson:')) {
    const t = key.slice(7) as Lesson
    if (Object.hasOwn(lessons, t) && child(s)) {
      s.lesson = t
      say(s, '本季学会' + lessons[t] + ' · 接班后传下', true)
    }
  }
  if (key === 'charge' && s.charge <= 0) {
    if (s.stamina < 15) {
      say(s, '体力不足 · 停下恢复')
      return
    }
    s.destination = undefined
    const target = nearest(p, s.animals, (a) => a.role === 'hunter' && a.hp > 0 && a.cd <= 0, 17)
    p.yaw = target ? facing(p, target) : p.yaw
    const range = target ? Math.min(14, dist(p, target)) : 9
    p.aim = radial(p, p.yaw, range + (s.legacy.includes('courage') ? 2 : 0))
    p.timer = 0.04 + dist(p, p.aim) / 27
    p.action = 'charge'
    s.charge = (s.legacy.includes('courage') ? 1.6 : 2.25) - (relative(s, p).trait === 'bold' ? 0.5 : 0)
    s.stamina -= 15
    fx(s, p, 'dust', 0.66)
  }
}
export function lunge(s: Savanna, p: Animal, dt: number) {
  approach(p, p.aim, 27, dt, 0, false)
  const hunter = nearest(p, s.animals, (a) => a.role === 'hunter' && a.hp > 0 && a.cd <= 0, 3.1)
  if (hunter) {
    strike(s, hunter)
    p.timer = 0
    p.speed = 0
    p.action = 'idle'
  }
}
