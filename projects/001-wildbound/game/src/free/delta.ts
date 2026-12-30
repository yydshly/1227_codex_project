import { injury, screen, swing, hurtFactor, familyMove, jaw } from './combat'
import { child, dist, facing, herd, DAY, type Animal, type Point, type Savanna } from './model'
import { fx, say, radial, meter } from './range'
import { inherit } from './life'
import { newLeader } from './pride'
import { lineageEvent, loss } from './lineage'
import {
  banks,
  gate,
  eddy,
  bound,
  current,
  depth,
  first,
  gauge,
  level,
  names,
  nearby,
  pantry,
  patrol,
  period,
  type Delta,
} from './river'

export const ford = 22
export function blocked(s: Savanna) {
  if (!child(s)) return '先在家园迎接幼崽'
  if (
    s.eco?.enemy ||
    s.eco?.chase ||
    s.eco?.rush ||
    s.road?.event ||
    s.eco?.saga?.mentor ||
    s.eco?.timer ||
    (s.eco?.saga && (s.eco.saga.phase !== 'idle' || s.eco.saga.left > 0)) ||
    (s.eco?.story === 'elephant' && s.eco.step > 0 && s.eco.step < 3)
  )
    return '先完成眼前的护送或挑战'
  const l = s.pride
  if (l && (l.meat || l.trial || l.raid || l.ready || (l.team && l.team.phase !== 'idle')))
    return '先结束捕猎，安顿猎物'
  if (s.status !== 'playing') return '先继续游戏'
  return ''
}
function note(s: Savanna, line: string) {
  const d = s.delta!
  d.notes.unshift('第 ' + s.generation + ' 代 · ' + s.animals[0].name + ' · ' + line)
  d.notes.length = Math.min(d.notes.length, 36)
  say(s, line, true)
}
function placeFamily(s: Savanna, at: Point) {
  const group = herd(s)
  group.forEach((a, i) => {
    const pos = radial(at, i * 2.39, i ? 1.1 + Math.sqrt(i) * 1.22 : 0)
    Object.assign(a, { ...pos, aim: { ...pos }, yaw: 0.51, action: 'idle', speed: 0, timer: 0, target: 0 })
    if (a.memory) {
      a.memory.last = undefined
      a.memory.lead = -1
    }
  })
  s.destination = s.waypoint = s.voice = undefined
  s.effects = []
  s.enemy = s.danger = 0
  if (s.eco) s.eco.last = undefined
}
export function enterDelta(s: Savanna) {
  const reason = blocked(s)
  if (reason || dist(s.animals[0], s.sites[ford]) > 10 || s.delta?.inside) {
    if (reason) say(s, reason)
    return false
  }
  const d: Delta = s.delta ?? {
    inside: false,
    visits: 0,
    clock: 0,
    born: 0,
    den: -1,
    shared: false,
    strength: 0,
    stores: 0,
    meals: 0,
    due: 95,
    cooldown: 4,
    dodge: 0,
    guard: 0,
    tight: false,
    flood: -0.22,
    crest: 0,
    cycles: 0,
    drained: false,
    reinforced: false,
    lost: 0,
    safe: false,
    refuge: 0,
    story: 0,
    step: 0,
    rounds: 0,
    choice: -1,
    watched: 0,
    taught: false,
    alley: 0,
    rescued: 0,
    harvest: banks.map(() => 0),
    dwell: 0,
    notes: [],
    stop: -1,
    visitsMask: 0,
    oldWeather: s.weather,
    oldLeft: s.weatherLeft,
    oldFollow: false,
    oldFormation: s.formation,
    oldFires: [],
  }
  s.delta = d
  if (d.generation !== undefined && s.generation !== d.generation) {
    d.born = d.clock
    d.meals = 0
    d.taught = false
    d.choice = -1
    d.step = !d.story && d.den >= 0 ? 1 : 0
  }
  d.generation = s.generation
  d.inside = true
  d.visits++
  d.oldWeather = s.weather
  d.oldLeft = s.weatherLeft
  d.oldFires = s.fires
  d.oldFormation = s.formation
  d.oldFollow = !!s.pride?.follow
  if (s.pride) {
    s.pride.follow = true
    s.pride.atDen = false
    s.pride.sneak = false
    s.pride.scent = 0
    s.pride.prey = 0
  }
  s.fires = []
  s.weather = 'sun'
  s.weatherLeft = 45
  placeFamily(s, banks[gate])
  const kid = child(s)!
  note(
    s,
    d.visits === 1 ? kid.name + '第一次听见峡谷里的水声 · 往高处找巢' : '沿回风渡重返湿地 · 两岸仍认得你'
  )
  lineageEvent(
    s,
    kid,
    'journey',
    '跟着' + s.animals[0].name + '离开南岸浅滩，走进水草齐肩的湿地。',
    s.animals[0],
    ford
  )
  deltaHints(s)
  return true
}
export function leaveDelta(s: Savanna) {
  const d = s.delta!
  if (
    !d.inside ||
    s.status !== 'playing' ||
    dist(s.animals[0], banks[gate]) > 6 ||
    d.strike ||
    d.companion ||
    d.raid
  )
    return false
  d.swim = undefined
  d.prey = undefined
  d.inside = false
  d.stop = -1
  s.fires = d.oldFires
  d.oldFires = []
  s.weather = d.oldWeather
  s.weatherLeft = d.oldLeft
  s.formation = d.oldFormation
  if (s.pride) {
    s.pride.follow = d.oldFollow && s.pride.shared > 0
    s.pride.atDen = false
  }
  placeFamily(s, s.sites[ford])
  // A cub staying at the den walks back with the normal pride AI after landing.
  s.water = Math.max(s.water, 70)

  note(s, '回到南岸浅滩 · 河谷的巢址和盟约已保留')
  return true
}
const foodPlace = (s: Savanna) => {
  const d = s.delta!
  const choices = pantry.filter((i) => d.harvest[i] <= d.clock && depth(d, banks[i]) < 0.8)
  return first(s.animals[0], choices.length ? choices : [8, 9])
}
function reward(s: Savanna, amount: number) {
  const d = s.delta!,
    k = child(s)!
  d.meals++
  s.food = meter(s.food + amount)
  s.water = meter(s.water + 18)
  k.hp = meter(k.hp + 18)
  k.bond = meter(k.bond + 9)
  if (s.pride) {
    s.pride.shared = Math.min(3, s.pride.shared + 1)
    s.pride.total++
    k.mood = meter(k.mood + 40)
  }
  d.stores = Math.min(9, d.stores + 1)
  s.meals++
  fx(s, k, 'heart', 1.6)
}
function familyMeal(s: Savanna) {
  const d = s.delta!
  if (!d.stores) {
    say(s, '没有储粮 · 在地图上寻找食场')
    return
  }
  if (s.food > 90 && child(s)!.hp > 85) {
    say(s, '家人都吃饱了')
    return
  }
  d.stores--
  s.food = meter(s.food + 33)
  child(s)!.hp = meter(child(s)!.hp + 18)
  say(s, '分食储粮 · 还剩 ' + d.stores + ' 份')
}
function settle(s: Savanna, i: number, share: boolean) {
  const d = s.delta!,
    k = child(s)!
  if (share && s.food < 24) {
    say(s, '结盟需要 12 饱食，先去食场补给')
    return
  }
  if (share) s.food -= 12
  d.stop = -1
  d.shared = share
  d.den = i
  d.strength = share ? 82 : 100
  d.raid = undefined
  d.due = d.clock + (share ? 111 : 67)
  d.guard = 0
  d.stores = Math.min(9, d.stores + (share ? 1 : 2))
  if (share) d.alley++
  d.watched = d.clock
  if (!d.story && d.step === 0) d.step = 1
  k.bond = meter(k.bond + 8)
  fx(s, k, 'birth', 2)
  note(
    s,
    share ? '与旧群共用' + banks[i].name + ' · 盟群会示警' : '守下' + banks[i].name + ' · 独享食场，留意回袭'
  )
  lineageEvent(
    s,
    k,
    share ? 'kin' : 'guard',
    (share ? '把食物分给旧群，一起守住' : '跟着家人守住了') + banks[i].name + '。',
    s.animals[0]
  )
}
function challenge(s: Savanna, i: number) {
  const d = s.delta!,
    p = s.animals[0]
  const loc = radial(banks[i], facing(banks[i], p) + Math.PI, 13)
  d.raid = { ...loc, target: i, resolve: 2, phase: 0 }
  s.destination = undefined
  d.stop = -1
  fx(s, loc, 'warn', 2)
  say(s, '对方绕向巢口 · 等压近按 J，逼退两次')
}
const refuge = (d: Delta) => (d.den === 0 || d.den === 2 ? d.den : d.refuge)
const duty = (d: Delta) =>
  d.story === 1 ? '小水牛' : d.story === 3 ? '角马群' : d.story === 6 ? '走散的长辈' : '同行者'
export const storyBlurb = [
  '试着在两岸之间找一条活路。低洲丰饶，洪水却能一夜淹没巢口。',
  '一头小水牛被洪水困在白翅滩。带它到高地，它的族群会认得你。',
  '峡口堵住了。开一条分洪道保全低洲，或把倒木留给家园作堤。',
  '角马群想借你们探过的浅滩。让它们先过，别让水下的黑影追上幼兽。',
  '两岸食物渐少。留给邻群一顿饭，或用实力守住自己的食场。',
  '退水留下了泥滩。趁涨水前把上游的种子带下来，让嫩芽扎根。',
  '长辈在峡谷听见了故乡的呼声。带它顺流而下，重走来时的路。',
]
export function mission(s: Savanna): { id: number; text: string; action: string } {
  const d = s.delta!,
    n = d.step
  if (d.den < 0)
    return { id: d.stop >= 0 && d.stop < 3 ? d.stop : 0, text: '选巢 · 高岛或低汀', action: '商议巢址' }
  const entry = (id: number, text: string, action: string) => ({ id, text, action })
  const feed = () => entry(foodPlace(s), s.pride ? '浅湾伏猎 · 教幼狮扑击' : '带孩子寻找水草', '觅食')
  const home = () => entry(d.den, '带孩子回巢', '回到家人身旁')
  if (n === 3) {
    if (!d.meals) return feed()
    if (child(s)!.age < 1)
      return entry(d.den, canSwim(s) ? '陪伴成长 · 按 Q 练穿浪' : '陪伴成长 · 可巡岸或补给', '休整')
    if (s.food < 30) return feed()
    if (s.water < 25) return entry(d.den, '先在巢口喝水，再交班', '靠岸休整')
    return entry(d.den, '回巢让' + child(s)!.name + '接班', '交给下一代')
  }
  switch (d.story) {
    case 0:
      return n === 1 ? entry(11, '从浅滩试水 · 学会辨流', '教孩子辨认水流') : d.meals ? home() : feed()
    case 1:
      return n === 0
        ? entry(6, '白翅滩传来幼兽的叫声', '救出小水牛')
        : n === 1
          ? entry(refuge(d), '护送小水牛去高处', '送回牛群')
          : home()
    case 2:
      return n === 0
        ? entry(5, '从峡谷探查洪峰', '查看瀑下的水痕')
        : n === 1
          ? entry(7, '处理堵住水道的倒木', '选择水道的命运')
          : home()
    case 3:
      return n === 0
        ? entry(8, '在东岸接应角马群', '招呼角马群')
        : n === 1
          ? entry(11, '等角马群过浅滩', '带队涉水')
          : entry(0, '把野群带到西岸', '送野群上岸')
    case 4:
      return n === 0
        ? entry(9, '西岸旧群失去了食场', '决定是否接纳')
        : n === 1
          ? entry(8, '守住象耳林', '召集邻群')
          : home()
    case 5:
      return n === 0
        ? entry(5, '采上游水草的种子', '含住种子')
        : n === 1
          ? entry(d.cycles % 2 ? 4 : 10, '把草籽留在下游', '播下种子')
          : home()
    default:
      return n === 0
        ? entry(2, '赤峡台有熟悉的蹄印', '唤回长辈')
        : n === 1
          ? entry(3, '带长辈认出回家的渡口', '回望故乡')
          : home()
  }
}
function finish(s: Savanna) {
  const d = s.delta!,
    k = child(s)!
  d.step = 3
  d.companion = undefined
  const line = [
    k.name + '学会了辨认水纹，知道哪里可以过河。',
    '小水牛跑回了母亲身边，牛群会在争地时来帮忙。',
    d.drained ? '倒木冲开了缺口，今后洪峰变低，水流也慢了。' : '倒木垒成护堤，低汀可以熬过洪峰。',
    '最后一头角马平安上岸，浅滩成了家族的安全通道。',
    d.shared ? '旧群接受了分食的约定，会提前为你示警。' : '旧群让出了食场，家族获得额外储粮。',
    '湿地冒出一片新芽，食场的恢复加快了。',
    '长辈嗅到了故乡的气味。它把回风渡的路教给了' + k.name + '。',
  ][d.story]
  if (d.story === 1) d.rescued++
  if (d.story === 3) d.safe = true
  if (d.story === 5) d.crest++
  if (d.story === 6 || d.story === 4) d.stores = Math.min(9, d.stores + 2)
  if (d.story === 4 && d.shared) d.alley++
  d.strength = meter(d.strength + 24)
  k.bond = meter(k.bond + 12)
  lineageEvent(s, k, 'journey', line, s.animals[0])
  fx(s, k, 'star', 2)
  note(s, line)
}

function succession(s: Savanna) {
  const d = s.delta!,
    p = s.animals[0],
    k = child(s)!
  if (s.food < 30 || s.water < 25 || dist(p, k) > 12 || d.raid) {
    say(s, '先守住巢址 · 食物 30、水分 25，等孩子回来')
    return
  }
  const before = s.generation
  if (s.pride) {
    newLeader(s, true)
    s.pride.follow = true
    d.oldFollow = false
  } else {
    if (k.memory) k.memory.water = -2
    s.lesson = 'water'
    inherit(s, k)
  }
  if (s.generation === before) return
  d.generation = s.generation
  d.swimmer = d.trained === k.id ? k.id : undefined
  d.swim = undefined
  d.rounds++
  d.born = d.clock
  d.step = d.meals = 0
  d.taught = false
  d.choice = -1
  d.prey = undefined
  const lastStory = d.story
  const arc = d.shared ? [0, 1, 2, 4, 3, 5, 6] : [0, 2, 1, 3, 4, 6, 5]
  d.story =
    d.rounds === 1
      ? arc[1]
      : d.rounds === 2
        ? d.rescued
          ? 2
          : 1
        : d.rounds === 3
          ? arc[3]
          : d.rounds === 4
            ? d.safe
              ? 4
              : 3
            : d.rounds === 5
              ? arc[5]
              : d.rounds === 6
                ? d.crest
                  ? 6
                  : 5
                : 1 + ((d.rounds * 5 + d.lost + d.alley + d.cycles) % 6)
  if (d.rounds >= 7 && d.story === lastStory) d.story = 1 + (d.story % 6)
  d.due = Math.max(d.due, d.clock + 42)
  d.strength = meter(d.strength + 12)
  placeFamily(s, banks[d.den])
  const born = child(s)!
  s.family[0] =
    '第 ' +
    before +
    ' 代 · ' +
    p.name +
    ' → ' +
    k.name +
    ' · ' +
    banks[d.den].name +
    (d.shared ? '共栖' : '守土')
  s.reason = k.name + '接过了' + banks[d.den].name + '。' + born.name + '在水声中出生。'
  note(s, s.reason)
  lineageEvent(s, born, 'kin', '在' + banks[d.den].name + '出生。', k)
}
export const choiceAt = (s: Savanna) => {
  const d = s.delta!,
    i = nearby(s.animals[0])
  if (d.strike || d.raid || (urgent(d) && i === refuge(d))) return ''
  if (i >= 0 && i < 3 && i !== d.den && (d.den < 0 || d.stop === i) && (!d.companion || d.den < 0) && !d.raid)
    return 'claim'
  if (d.story === 2 && d.step === 1 && i === 7) return 'wood'
  if (d.story === 4 && d.step === 0 && i === 9) return 'join'
  return ''
}
export const choices = {
  claim: ['分食结盟 −12', '驱赶旧群'],
  wood: ['开渠分洪', '筑堤护巢'],
  join: ['让出食物 −12', '争夺食场'],
}
function decide(s: Savanna, side: number) {
  const d = s.delta!,
    i = nearby(s.animals[0]),
    what = choiceAt(s)
  if (!what) return
  if (what === 'claim') {
    if (depth(d, banks[i]) > 0.14 && !d.reinforced) {
      say(s, '水已经漫过巢口，改选高岛或等待退水')
      return
    }
    if (side === 0) settle(s, i, true)
    else challenge(s, i)
  } else if (what === 'wood') {
    d.drained = side === 0
    d.reinforced = side === 1
    d.flood = level(d)
    d.step = 2
    fx(s, banks[7], 'splash', 2)
    note(s, d.drained ? '水冲过缺口 · 洪峰变低' : '倒木聚成堤岸 · 低汀巢口能避洪了')
  } else {
    if (!side && s.food < 24) {
      say(s, '先吃饱再分食')
      return
    }
    d.shared = !side
    d.step = 1
    if (!side) s.food -= 12
    else challenge(s, d.den)
    note(s, side ? '旧群奔向你的巢 · 回去迎战' : '两岸野群共用食场')
  }
  if (what !== 'claim') d.choice = side
}
export function flooded(d: Delta) {
  return d.den === 1 && !d.reinforced && depth(d, banks[1]) > 0.08
}
const urgent = (d: Delta) => d.den >= 0 && flooded(d) && d.dwell !== d.cycles + 1
export function objective(s: Savanna) {
  const d = s.delta!,
    p = s.animals[0],
    k = child(s)!
  if (d.raid && !urgent(d)) return { id: d.raid.target, text: '守住巢口 · 压近时按 J', action: '迎战' }
  if (urgent(d)) return { id: refuge(d), text: '巢口进水 · 先上高岛', action: '安顿家人' }
  if (d.stop >= 0 && dist(p, banks[d.stop]) >= 6)
    return { id: d.stop, text: '沿岸前往' + banks[d.stop].name, action: '' }
  if (s.food < 22 && !d.stores) return { id: foodPlace(s), text: '饥饿 · 寻找食场', action: '' }
  if (k.hp < 36 && s.food >= 15)
    return { id: d.den < 0 ? gate : d.den, text: '幼崽虚弱 · 靠近按 F', action: '' }
  const next = mission(s)
  if (flooded(d) && next.id === d.den)
    return { id: refuge(d), text: '低汀还在水下 · 等退水或去食场', action: '休整' }
  return next
}
function interact(s: Savanna, commit = false) {
  const p = s.animals[0],
    d = s.delta!,
    k = child(s)!,
    i = nearby(p)
  const goal = mission(s)
  const doIt = (msg: string, go: () => void) => {
    if (commit) {
      s.destination = undefined
      go()
    }
    return msg
  }
  if (d.swim && !d.strike) {
    const a = d.swim,
      target = eddy(d)
    if (dist(p, target) > 3.2) return '追上金色水纹'
    if (dist(k, target) > 5.7) return '等幼崽跟上 · R 召回'
    return doIt('拍水 · 带孩子穿浪', () => {
      fx(s, k, 'splash', 1.1)
      a.passed++
      if (a.passed === 3) {
        d.trained = k.id
        d.swim = undefined
        k.bond = meter(k.bond + 15)
        p.hp = meter(p.hp + 8)
        s.stamina = 100
        const line = k.name + '学会借力游水，接班后逆流漂移减半。'
        lineageEvent(s, k, 'journey', line, p)
        note(s, line)
        fx(s, k, 'star', 1.1)
      } else say(s, '穿过了第 ' + a.passed + ' 道浪 · 继续向下游')
    })
  }
  if (d.strike && !d.strike.hit) return '水下伏击 · 按 J 侧闪'
  if (d.raid && dist(p, d.raid) < 9) return '等逼近按 J'
  const choice = choiceAt(s)
  if (choice)
    return doIt(choice === 'claim' ? '选共栖或驱赶' : '选择对策', () => say(s, '点两种选择之一，或按 1 / 2'))
  if (urgent(d) && i === refuge(d))
    return doIt('全家上高地', () => {
      d.dwell = d.cycles + 1
      d.stop = -1
      d.strength = meter(d.strength + 15)
      s.stamina = 100
      fx(s, p, 'shield', 2)
      note(s, '大家平安登上高岛 · 退水前保住了储粮')
    })
  if (i === gate && d.stop === gate && !d.companion) return '返回草原'
  if (d.den >= 0 && goal.id === i && d.step < 3 && (d.story !== 0 || d.step === 1 || !!d.meals)) {
    return doIt(goal.action, () => {
      if (dist(k, p) > 11) {
        say(s, '等' + k.name + '跟上 · 按 R 召回')
        return
      }
      if (d.companion && dist(d.companion, p) > 9) {
        say(s, '等' + duty(d) + '赶到 · 靠近它或按 R')
        return
      }
      if (d.step === 2) {
        if (flooded(d) && i === d.den) {
          say(s, '水还没退 · 先去高岛休整')
          return
        }
        finish(s)
        return
      }
      if (d.step === 0 && [1, 3, 6].includes(d.story)) {
        d.companion = { x: p.x + 1, z: p.z + 2 }
        say(s, duty(d) + '跟上来了 · 别离开它太远', true)
      } else if (d.step === 1 && d.story === 1) {
        d.companion = undefined
        fx(s, k, 'heart', 2)
        say(s, '母牛认出了幼兽。它们记住了你的气味。', true)
      } else if (!d.story) {
        s.water = 100
        s.drinks++
        if (k.memory) k.memory.water = -2
        d.taught = true
        fx(s, k, 'splash')
        say(s, '横过水流时，' + k.name + '学会朝上游偏一点', true)
      } else {
        fx(s, p, 'star')
        say(s, goal.action + ' · 和孩子一起继续走', true)
      }
      d.step++
      k.bond = meter(k.bond + 5)
      d.stop = -1
    })
  }
  if (
    d.den >= 0 &&
    i === d.den &&
    d.step === 3 &&
    d.meals &&
    k.age >= 1 &&
    s.food >= 30 &&
    s.water >= 25 &&
    !flooded(d)
  )
    return doIt('让' + k.name + '接班', () => succession(s))
  if (pantry.includes(i)) {
    if (d.harvest[i] > d.clock) return '食场休养 · ' + Math.ceil(d.harvest[i] - d.clock) + '秒'
    if (depth(d, banks[i]) > 0.8) return '水太深 · 去高地觅食'
    if (s.pride)
      return doIt(d.prey ? '靠近猎物 · 按 J 猛扑' : '潜入芦苇 · 寻猎', () => {
        if (!d.prey) {
          const spot = radial(banks[i], facing(p, banks[i]), 8)
          d.prey = { ...bound(spot), origin: i, bolt: 0 }
          d.tight = true
          say(s, '猎物在前方 · 慢行靠近 6 米内按 J')
        } else s.destination = { x: d.prey.x, z: d.prey.z }
      })
    return doIt('连根拔出水草', () => {
      d.harvest[i] = d.clock + Math.max(24, 67 - d.crest * 8)
      reward(s, d.den === 1 ? 64 : 49)
      fx(s, p, 'grass')
      p.timer = 1.25
      p.action = 'graze'
      say(s, k.name + '咬住另一头 · 分到莲根和一份储粮', true)
    })
  }
  if (i === d.den && i >= 0 && !flooded(d))
    return doIt('靠岸休整', () => {
      s.water = 100
      p.hp = meter(p.hp + 10)
      s.stamina = 100
      k.hp = meter(k.hp + 8)
      if (d.watched + 14 < d.clock && d.strength < 96) {
        d.strength = meter(d.strength + 9)
        d.watched = d.clock
      }
      say(s, '靠在一起歇脚 · 水分回满，恢复生命')
    })
  if (i === gate && !d.companion) return d.den < 0 ? '打开地图选巢' : '返回草原'
  if (depth(d, p) > 0.015 || i >= 0)
    return doIt('汲水', () => {
      s.water = 100
      s.drinks++
      fx(s, p, 'splash')
      if (k.memory) k.memory.water = -2
      p.timer = 1
      p.action = 'drink'
      say(s, '在水边喝足了水')
    })
  return ''
}
function defense(s: Savanna) {
  const p = s.animals[0],
    d = s.delta!,
    k = child(s)!
  if (s.charge > 0) return
  const c = d.strike
  if (c && !c.hit && c.t < 2.75) {
    const dir = facing(c.from, c.to)
    const toward = Math.sin(p.yaw - dir) < 0 ? -1 : 1
    const q = bound(radial(p, dir + (toward * Math.PI) / 2, 4.6))
    Object.assign(p, q)
    if (dist(k, p) < 11) Object.assign(k, bound(radial(p, dir, 0.9)))
    d.dodge = Math.max(1.5, (d.shared || d.alley ? 3.75 : 3.17) - c.t)
    s.charge = 3
    s.stamina = meter(s.stamina - 10)
    fx(s, p, 'splash', 1.1)
    say(s, '带孩子跃出咬合线')
    return
  }
  const r = d.raid
  if (r && dist(r, p) < 9) {
    if (r.phase < 1.1 || r.phase > 3.95) {
      say(s, '太早了 · 等对方压低头再出击')
      return
    }
    r.resolve--
    r.phase = 0
    s.charge = 1.2
    fx(s, r, 'shock')
    if (!r.resolve) {
      if (r.target !== d.den) settle(s, r.target, false)
      else {
        d.raid = undefined
        d.due = d.clock + 83
        d.strength = meter(d.strength + 25)
        note(s, '守住了巢口 · 旧群退回芦苇深处')
      }
      k.bond = meter(k.bond + 7)
      s.defended++
      if (k.memory) k.memory.defended = true
    } else {
      Object.assign(r, radial(banks[r.target], facing(banks[r.target], r) + 1.7, 9))
      say(s, '逼退一次 · 它正从侧面回来')
    }
    return
  }
  if (d.prey && s.pride) {
    if (dist(d.prey, p) > 6.6) {
      say(s, '再近些 · 6 米内出击')
      return
    }
    Object.assign(p, { x: d.prey.x, z: d.prey.z })
    p.action = 'pounce'
    p.timer = 0.55
    fx(s, p, 'splash')
    d.harvest[d.prey.origin] = d.clock + 46
    d.prey = undefined
    d.tight = false
    reward(s, 66)
    s.pride.hunts++
    s.pride.taught = true
    k.mood = 70
    s.charge = 2
    lineageEvent(s, k, 'hunt', '藏在浅水的芦苇丛中，第一次学会截住猎物。', p)
    say(s, k.name + '守住了退路 · 全家分食，留下一份', true)
    return
  }
  if (s.stamina < 10) return
  s.stamina -= 10
  d.dodge = 0.62
  s.charge = 1.8
  fx(s, p, 'splash')
}
export function canSwim(s: Savanna) {
  const d = s.delta!
  return (
    d.den >= 0 &&
    d.step === 3 &&
    d.meals > 0 &&
    d.trained !== child(s)?.id &&
    !d.raid &&
    !d.strike &&
    !d.prey &&
    !urgent(d)
  )
}
export function deltaOrder(s: Savanna, key: string) {
  if (s.battle?.swing) return
  const d = s.delta!,
    k = child(s)!,
    p = s.animals[0]
  if (key === 'play') {
    if (d.swim) {
      d.swim = undefined
      s.destination = undefined
      say(s, '回到岸上 · 随时可以再试')
    } else if (canSwim(s)) {
      d.swim = { z: Math.min(30, Math.max(-57, p.z - 8)), start: d.clock, until: d.clock + 39, passed: 0 }
      d.stop = -1
      s.destination = eddy(d)
      say(s, '带孩子追三道水纹 · 进入金圈按 E 拍水', true)
    }
  } else if (key === 'use' && d.prey && !d.strike) s.destination = { x: d.prey.x, z: d.prey.z }
  else if (key === 'use') interact(s, true)
  else if (key === 'charge') defense(s)
  else if (key === 'formation') {
    d.tight = !d.tight
    say(s, d.tight ? '收紧队列 · 放慢脚步，减少惊动鳄鱼' : '散开快走 · 水花会引来鳄鱼')
  } else if (key === 'care' && !s.care) {
    if (dist(p, k) > 7) {
      say(s, '离孩子太远，先按 R 召回')
      return
    }
    s.care = 9
    k.bond = meter(k.bond + 12)
    k.hp = meter(k.hp + 13)
    k.mood = 3
    k.timer = 2.1
    k.action = 'nuzzle'
    fx(s, k, 'heart')
    say(s, k.name + '把头埋进你的颈窝 · 亲密 +12')
  } else if (key === 'call' && !s.call) {
    d.guard = 6
    s.call = 8
    fx(s, p, 'call')
    say(s, '家人向你靠拢 · 六秒内加快跟随')
  } else if (key === 'snack') familyMeal(s)
  else if (key === 'path:0' || key === 'path:1') decide(s, Number(key.at(-1)))
  deltaHints(s)
}

function approach(a: Point, to: Point, v: number, dt: number) {
  const h = dist(a, to),
    amount = h ? Math.min(1, (dt * v) / h) : 0
  a.x += (to.x - a.x) * amount
  a.z += (to.z - a.z) * amount
  bound(a)
}
function walk(a: Animal, to: Point, v: number, dt: number) {
  const angle = facing(a, to) - a.yaw
  a.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 11)
  a.speed = Math.min(v, dist(a, to) / dt)
  approach(a, to, v, dt)
  a.action = v > 7.4 ? 'run' : 'walk'
}
function emergency(s: Savanna, d: Delta, dt: number) {
  const p = s.animals[0],
    k = child(s)!
  if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - dt)
  if (!d.strike && !d.cooldown && depth(d, p) > 0.35 && (!d.safe || dist(p, banks[11]) > 9)) {
    for (let i = 0; i < 5; i++) {
      if (d.jaws?.[i]?.gone || d.jaws?.[i]?.stun) continue
      const a = patrol(d, i)
      if (dist(a, p) > (d.tight ? 3.6 : p.speed > 6 ? 15 : 10) || depth(d, a) < 0.25) continue
      // Commit to the projected crossing, giving the family time to leave the lane.
      const seconds = d.shared || d.alley ? 2.7 : 2.12
      const ahead = Math.min(10, p.speed * seconds, s.destination ? dist(p, s.destination) : Infinity)
      const target = radial(p, p.yaw, ahead)
      target.z += Math.min(3, current(d, p) * seconds)
      const to = bound(radial(target, facing(a, target), 1.48))
      d.strike = { ...a, id: i, from: a, to, t: 0, hit: false }
      fx(s, a, 'warn', 1.7)
      break
    }
  }
  const c = d.strike
  if (!c) return
  c.t += dt
  const warning = d.shared || d.alley ? 2.7 : 2.12
  if (c.t < warning) return
  approach(c, c.to, 19, dt)
  if (!c.hit && d.dodge <= 0 && (dist(c, p) < 2.45 || dist(c, k) < 1.75)) {
    const factor = d.tight || d.guard > 0 ? 0.62 : 1
    c.hit = true
    if (dist(c, p) < 2.45) {
      const hit = screen(s, p, 24 * factor, undefined, c.id)
      p.hp = meter(p.hp - hit)
      injury(s, p, hit, undefined, c.id)
      s.stamina = meter(s.stamina - 21)
    } else {
      const hit = screen(s, k, 22 * factor, undefined, c.id)
      k.hp = meter(k.hp - hit)
      injury(s, k, hit, undefined, c.id)
      k.bond = meter(k.bond - 4)
    }
    fx(s, p, 'hit', 1.1)
    say(s, '鳄鱼咬住了后腿 · 下次横移出红线或按 J')
  }
  if (c.t > warning + 1.02) {
    if (!c.hit) {
      s.defended++
      k.bond = meter(k.bond + 3)
      if (k.memory) k.memory.defended = true
      if (!d.taught) lineageEvent(s, k, 'guard', '看见气泡就向侧面跳开，躲过了鳄鱼。', p)
      d.taught = true
      fx(s, k, 'shield')
      say(s, k.name + '记住了气泡下的危险')
    }
    const j = jaw(d, c.id)
    j.stun = c.hit ? 1.25 : 4.3
    j.at = { x: c.x, z: c.z }
    d.cooldown = 18
    d.strike = undefined
  }
}
function rivals(s: Savanna, d: Delta, dt: number) {
  const p = s.animals[0]
  if (!d.raid && d.den >= 0 && d.clock > d.due && !flooded(d)) {
    const onward = s.destination
    challenge(s, d.den)
    // Warn without stranding swimmers in deep water.
    s.destination = onward
    const r = d.raid as Delta['raid']
    if (r) {
      Object.assign(r, bound(radial(banks[d.den], d.rounds + 1.6, d.shared ? 54 : 40)))
      if (d.rescued) r.resolve = 1
    }
    say(s, (d.shared ? '盟群示警 · ' : '') + '旧群正在接近' + banks[d.den].name + '，回去迎战', true)
  }
  const r = d.raid
  if (!r) return
  const at = banks[r.target]
  if (dist(r, at) > 4.1) {
    approach(r, at, 2.8, dt)
    return
  }
  r.phase += dt
  if (r.phase >= 4) {
    r.phase = 0
    const defended = d.guard > 0 && dist(p, at) < 9
    if (defended) {
      r.resolve--
      fx(s, p, 'shield')
      if (!r.resolve) {
        if (d.den !== r.target) settle(s, r.target, false)
        else {
          d.raid = undefined
          d.due = d.clock + 70
          note(s, '家人并肩逼退了旧群')
        }
      }
    } else if (r.target === d.den) {
      d.strength = meter(d.strength - 18)
      if (!d.strength) {
        d.den = -1
        d.raid = undefined
        d.stores = Math.floor(d.stores / 2)
        d.lost++
        d.stop = -1
        note(s, '旧群夺走了巢 · 地图上重新选址，或夺回来')
      } else say(s, '巢口失守 · 控制力 −18，靠近后按 J 或 R')
    } else if (dist(p, at) > 14) {
      d.raid = undefined
      say(s, '旧群留在岛上，随时可以再来')
    } else {
      p.hp = meter(p.hp - 7)
      injury(s, p, 7)
      fx(s, p, 'hit')
      say(s, '被挤出一步 · 见到金色提示按 J')
    }
  }
}
function drift(s: Savanna, dt: number, c: Point & { sprint: boolean }) {
  const d = s.delta!,
    p = s.animals[0],
    group = herd(s),
    k = child(s)!
  const axis = Math.hypot(c.x, c.z)
  if (axis > 0.08) {
    s.destination = undefined
    d.stop = -1
  }
  if (s.destination && dist(p, s.destination) < 0.72) s.destination = undefined
  const target = axis > 0.08 ? { x: p.x + c.x, z: p.z + c.z } : s.destination
  const speed = d.dodge > 0.25 ? 8 : d.tight ? 4.25 : c.sprint && s.stamina > 2 ? 10 : 6.65
  const deep = depth(d, p),
    flow = current(d, p)
  const before = { x: p.x, z: p.z }
  if (swing(s, dt)) {
    // The lunge sets its own velocity. Current still affects both bodies.
  } else if (target) {
    p.timer = 0
    walk(p, target, (hurtFactor(p) * speed) / (1 + Math.min(1.05, deep * 0.59)), dt)
    if (d.tight && s.pride) p.action = 'stalk'
  } else {
    p.speed = 0
    if (!p.timer) p.action = deep > 0.38 ? 'watch' : 'idle'
  }
  if (flow > 0.05) {
    p.z +=
      flow *
      dt *
      (d.tight ? 0.55 : 1) *
      (d.dodge ? 0.2 : target && target.z < p.z ? (d.swimmer === p.id ? 0.28 : 0.57) : 1)
    bound(p)
  }
  const moved = dist(before, p)
  const tired = deep > 0.89 && !s.protected
  s.stamina = meter(s.stamina + dt * (tired ? -(d.tight ? 2.5 : 6.2) : target && speed > 8 ? -12 : 8))
  if (tired && s.stamina <= 0) p.hp = meter(p.hp - 4 * dt)
  if (moved > 0.04 && deep > 0.09 && Math.floor(s.t * 3) !== Math.floor((s.t - dt) * 3))
    fx(s, p, 'splash', 0.6)
  for (let j = 1; j < group.length; j++) {
    const a = group[j],
      kid = a === k,
      gap = dist(a, p)
    if ((s.battle || d.strike) && familyMove(s, a, dt)) continue
    const r = kid ? (d.tight || d.guard ? 1.65 : 2.72) : 2.4 + Math.sqrt(j) * 1.68
    const pos = bound(radial(p, p.yaw + (kid ? 2.31 : 3.14 + Math.sin(j * 2.4) * 1.82), r))
    const fast = d.guard > 0 || gap > 12
    if (dist(pos, a) > 0.7) {
      walk(a, pos, hurtFactor(a) * (fast ? 12 : kid ? 6.7 + k.age * 2 : 8.6), dt)
    } else {
      a.speed = 0
      a.action = kid && a.timer ? 'nuzzle' : s.protected ? 'rest' : 'watch'
    }
    const water = current(d, a)
    a.z += dt * water * (fast ? 0.15 : d.tight ? 0.57 : kid ? 1.34 : 0.87)
    bound(a)
  }
  if (d.companion) {
    const q = d.companion
    if (dist(q, p) > 3.8 && (dist(q, p) < 19 || d.guard)) approach(q, p, d.guard ? 12 : 5.68, dt)
  }
  if (d.prey) {
    const prey = d.prey
    if (dist(p, prey) < 10 && !d.tight) prey.bolt = 1.1
    if (prey.bolt > 0) {
      prey.bolt = Math.max(0, prey.bolt - dt)
      approach(prey, radial(p, facing(p, prey), 25), 6.6, dt)
    }
    if (dist(p, prey) > 22) {
      d.prey = undefined
      say(s, '猎物逃入了芦苇丛')
    }
  }
}
export function deltaTick(s: Savanna, c: Point & { sprint: boolean }, dt: number) {
  const d = s.delta!,
    k = child(s)!,
    p = s.animals[0]
  d.clock += dt
  d.cycles = Math.floor(d.clock / period)
  const since = d.clock % period
  s.day = 1 + Math.floor(s.t / DAY)
  s.sun = (0.023 + s.t / DAY) % 1
  s.weather = since > 34 && since < 72 ? 'rain' : 'sun'
  s.weatherLeft = Math.min(99, gauge(d)[1])
  for (const a of herd(s)) {
    a.phase = (a.phase + dt * (2 + Math.min(a.speed, 12) * 2.1)) % 6.283
    a.timer = Math.max(0, a.timer - dt)
  }
  d.dodge = Math.max(0, d.dodge - dt)
  d.guard = Math.max(0, d.guard - dt)
  s.effects = s.effects.filter((f) => s.t < f.start + f.life)
  const previous = flooded(d)
  d.flood = level(d)
  if (flooded(d) && !previous) {
    if (d.raid?.target === 1) {
      d.raid = undefined
      d.due = d.clock + 63
    }
    note(s, '睡莲汀被淹 · 带孩子去高地，储粮在流失')
    d.stop = -1
  }
  if (urgent(d)) {
    d.strength = meter(d.strength - dt * 1.12)
    if (Math.floor(d.clock / 9) !== Math.floor((d.clock - dt) / 9) && d.stores) d.stores--
    if (!d.strength) {
      d.den = -1
      d.lost++
      d.raid = undefined
      note(s, '巢被冲走了 · 在高地重建家园')
    }
  }
  drift(s, dt, c)
  if (s.waypoint && dist(p, s.waypoint) < 3) s.waypoint = undefined
  const i = nearby(p)
  if (d.stop >= 0 && i === d.stop && (i === d.den || (i >= 3 && i !== gate))) d.stop = -1
  if (d.stop >= 0 && i !== d.stop && !s.destination) d.stop = -1
  if (i >= 0) d.visitsMask |= 1 << i
  s.protected =
    i >= 0 && ((i === d.den && !flooded(d)) || i === gate || (i === refuge(d) && d.dwell === d.cycles + 1))
  s.hidden = d.tight
  emergency(s, d, dt)
  rivals(s, d, dt)
  if (d.swim && (d.swim.until <= d.clock || d.raid || urgent(d))) {
    if (!d.raid && !urgent(d)) say(s, '浪花远了 · 按 Q 可以重试')
    d.swim = undefined
    s.destination = undefined
  }
  s.danger = d.strike ? 1 : d.raid && dist(p, d.raid) < 12 ? 0.5 : 0
  s.food = meter(s.food - dt * (s.protected ? 0.183 : 0.287))
  s.water = meter(s.water - dt * (s.weather === 'rain' ? 0.076 : 0.195))
  if (!s.food || !s.water) p.hp = meter(p.hp - dt * 1.7)
  else if (s.protected) {
    if (p.hp > 0) p.hp = meter(p.hp + dt * 1.32)
    if (k.hp > 0) k.hp = meter(k.hp + dt * 0.99)
  }
  if (dist(p, k) < 12 && s.food && s.water) {
    const progress =
      (d.clock - d.born) / (d.rounds === 0 ? 134 : 108) + 0.053 * d.step + Math.min(2, d.meals) * 0.048
    k.age = Math.max(k.age, Math.min(1, progress, k.age + 0.019 * dt))
  }
  if (!p.hp || !k.hp) {
    s.status = 'ended'
    const last = s.battle?.tracks[0]
    s.reason =
      last?.loss && last.wet && s.t - last.at < 0.1
        ? last.name + '在' + banks[last.site].name + '没能逃过扑击。看到红线先侧闪，再判断要不要追击。'
        : !k.hp
          ? k.name + '没能游回岸边。'
          : !s.food
            ? '食物耗尽了。下次在上游留一份储粮。'
            : '水流带走了领队。下一次，沿高地寻找缓流。'
    loss(s, !p.hp ? p : k)
    return
  }
  deltaHints(s)
}
export function deltaHints(s: Savanna) {
  const d = s.delta!,
    p = s.animals[0],
    k = child(s)!,
    r = d.raid
  const q = objective(s)
  s.hint = q.text
  s.prompt = interact(s)
  s.alert =
    d.strike && !d.strike.hit
      ? '气泡逼近 · 横移或按 J 侧闪'
      : r && dist(p, r) < 9
        ? r.phase > 1.1
          ? '现在按 J 逼退 · 还剩 ' + r.resolve + ' 次'
          : '守在巢口 · 等它伏低'
        : d.companion && dist(d.companion, p) > 16
          ? '落在后面了 · 按 R 呼回' + duty(d)
          : urgent(d)
            ? '巢口进水 · 尽快转移到高岛'
            : s.food < 19
              ? d.stores
                ? '食物不足 · B 吃储粮'
                : '尽快觅食'
              : s.water < 20
                ? '靠近水面按 E 喝水'
                : dist(p, k) > 11
                  ? '幼崽被冲远了 · 按 R 召回'
                  : depth(d, p) > 1.05
                    ? '急流 · 空格收队减轻漂移'
                    : r
                      ? '旧群来袭 · 回' + banks[r.target].name
                      : ''
  if (!d.strike && depth(d, p) > 0.89 && s.stamina < 26)
    s.alert = s.stamina <= 0 ? '体力耗尽 · 正在受伤，立刻上岸' : '体力将尽 · 趁早游回浅水'
  if (d.swim) {
    const a = d.swim
    s.hint = '穿浪 ' + a.passed + '/3 · ' + Math.ceil(a.until - d.clock) + ' 秒 · 金圈内按 E'
  }
  if (d.prey && !d.strike && !d.raid) {
    s.hint = '猎物 ' + Math.ceil(dist(p, d.prey)) + ' m · 6 米内按 J'
    s.prompt = dist(p, d.prey) < 6.6 ? '按 J 猛扑' : '靠近猎物'
  }
}
export { names }
