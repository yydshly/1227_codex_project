import { child, facing, dist, type Savanna, type Point, type Animal } from './model'
import { fx, meter, say, addLog, radial, approach, walk, walkable } from './range'
import { basin } from './ecology'
import { lineageEvent, kin, traits } from './lineage'
export interface Nest {
  witness: number
  name: string
  gen: number
  site: number
  phase: 'invited' | 'seek' | 'watch' | 'fly' | 'wait' | 'return' | 'follow' | 'done'
  progress: number
  chosen?: 'watch' | 'fly'
  date?: number
  gift?: number
  finished?: number
}
export function localDay(now = new Date()) {
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()
}
export function hasReturned(s: Savanna, today = localDay()) {
  const n = s.nest
  return (
    !!n &&
    (n.phase === 'return' ||
      n.phase === 'follow' ||
      (n.phase === 'wait' && ((n.date !== undefined && today > n.date) || s.generation > n.gen)))
  )
}
export function awaken(s: Savanna, today = localDay()) {
  const n = s.nest
  if (!n || n.phase !== 'wait' || !hasReturned(s, today)) return
  n.phase = 'return'
  const line = n.name + '当年守过的小白鹭飞回来了 · 族群里查看'
  addLog(s, line)
  if (s.status === 'playing') say(s, line, true)
}
function safe(s: Savanna, d: Point) {
  return !s.fires.some((f) => f.r > 0 && dist(f, d) < f.r + 9)
}
function free(s: Savanna) {
  const e = s.eco,
    l = s.pride
  return (
    s.status === 'playing' &&
    s.danger < 0.66 &&
    !e?.enemy &&
    !e?.rush &&
    !e?.chase &&
    !e?.saga?.mentor &&
    (!e?.saga || (e.saga.phase === 'idle' && !e.saga.left && e.saga.choice !== -1)) &&
    !s.road?.event &&
    !l?.raid &&
    !l?.sneak &&
    !l?.trial &&
    !l?.meat &&
    !l?.ready &&
    (!l || l.follow) &&
    !(e?.story === 'elephant' && e.step > 0 && e.step < 3)
  )
}
function witnessed(s: Savanna, n: Nest) {
  return s.animals.find((a) => a.id === n.witness && a.hp > 0)
}

export function nestGoal(s: Savanna, n = s.nest!) {
  const site = s.sites[n.site]
  if (n.phase === 'follow' || n.phase === 'done') return s.sites[n.gift!]
  return site
}
function propose(s: Savanna, k: Animal) {
  if (k.age < 0.14 || k.bond < 46 || s.home < 0 || dist(k, s.animals[0]) > 7 || !free(s)) return
  const mind = kin(s, k)
  const p = s.animals[0]
  const choices = s.sites.filter(
    (d) =>
      ['grass', 'grove', 'pond', 'rock'].includes(d.kind) &&
      dist(p, d) < 52 &&
      dist(p, d) > 12 &&
      safe(s, d) &&
      !s.eco?.route.includes(d.id) &&
      d.id !== s.nest?.site
  )
  if (!choices.length) return
  const want = {
    bold: 'rock',
    gentle: 'grove',
    keen: 'pond',
    patient: 'pond',
    swift: 'grass',
    steady: 'grove',
  }[mind.trait]
  const score = (d: (typeof choices)[number]) => dist(p, d) + (d.seen ? 15 : 0) - (d.kind === want ? 13 : 0)
  const site = choices.sort((a, b) => score(a) - score(b))[0]
  s.nest = { witness: k.id, name: k.name, gen: s.generation, site: site.id, progress: 0, phase: 'invited' }
  addLog(s, traits[mind.trait] + '的' + k.name + '发现了白色的飞羽，正朝' + site.name + '张望。')
  fx(s, k, 'star', 2)
}

export function birdPoint(s: Savanna, n = s.nest!) {
  const d = s.sites[n.site]
  if (n.phase === 'fly') {
    const t = Math.min(1, n.progress / 7)
    return radial(d, n.site + t * 4.6, 5.6 * t)
  }
  return d
}
export function nestOrder(s: Savanna, action: string) {
  const n = s.nest,
    p = s.animals[0]
  if (!n || !free(s)) return
  const d = s.sites[n.site]
  if (action === 'later') {
    if (n.phase === 'seek') n.phase = 'invited'
    else if (n.phase === 'follow') n.phase = 'return'
    else return
    s.destination = undefined
    return
  }
  if (action === 'watch' || action === 'fly') {
    if (n.phase !== 'seek' || dist(p, d) > 11 || !safe(s, d)) return
    n.phase = action
    n.progress = 0
    s.destination = undefined
    say(s, action === 'watch' ? '慢慢退开，给小白鹭留出起飞的地方' : '跟着白鹭的低飞路线，陪它试飞')
    return birdPoint(s)
  }
  if (action !== 'seek') return
  if (n.phase === 'invited') n.phase = 'seek'
  else if (n.phase === 'return') {
    const food = n.chosen === 'fly'
    const spots = s.sites.filter(
      (a) => a.kind === (food ? 'grass' : 'pond') && a.id !== n.site && safe(s, a) && dist(p, a) > 10
    )
    const rank = (a: (typeof spots)[number]) => dist(p, a) * 0.84 + a.stock * 0.33
    const gift = spots.sort((a, b) => rank(a) - rank(b))[0]
    if (!gift) return
    n.gift = gift.id
    n.phase = 'follow'
  }
  if (!['seek', 'follow', 'fly', 'watch'].includes(n.phase)) return
  const target = n.phase === 'follow' ? nestGoal(s) : birdPoint(s)
  if (!safe(s, target)) {
    say(s, '那里有山火，先留在安全地带')
    return
  }
  s.waypoint = undefined

  const gap = n.phase === 'watch' || n.phase === 'seek' ? 6 : 0
  const offset = gap ? radial(target, facing(target, p), gap) : target
  s.destination = walkable(p, offset)
  return target
}
function takeWing(s: Savanna, n: Nest) {
  const young = witnessed(s, n)
  const d = s.sites[n.site]
  const watching = n.phase === 'watch'
  n.chosen = watching ? 'watch' : 'fly'
  n.phase = 'wait'
  n.date = localDay()
  n.gen = s.generation
  n.progress = 0
  const p = s.animals[0]

  const a = young ?? p
  a.bond = meter(a.bond + 10)
  fx(s, a, 'heart', 1.8)
  if (watching) {
    s.water = meter(s.water + 16)
    lineageEvent(
      s,
      a,
      'water',
      '在' + d.name + '静静退开，看见白鹭踩出了浅水。',
      p === a ? child(s) : p,
      d.id
    )
  } else {
    s.stamina = 100
    a.hp = meter(a.hp + 16)
    lineageEvent(
      s,
      a,
      'care',
      '追着白鹭跑过' + d.name + '，直到那双翅膀越过树梢。',
      p === a ? child(s) : p,
      d.id
    )
  }
  say(s, (watching ? '浅水润了喉咙 · 水分 +16' : '小白鹭飞起来了 · 体力回满') + ' · 次日或下一代再见', true)
}
function returnFlight(s: Savanna, n: Nest) {
  const p = s.animals[0],
    d = nestGoal(s, n),
    k = child(s)
  const pool = n.chosen === 'watch'
  // Only restore a real site and apply the benefit on arrival.
  d.stock = 100
  d.seen = true
  const area = basin(s, d)
  if (area) {
    if (pool) area.wet = meter(area.wet + 14)
    else area.pressure = meter(area.pressure - 12)
  }
  if (pool) s.water = 100
  else if (s.pride) {
    if (s.eco) s.eco.stock = Math.min(4, s.eco.stock + 1)
  } else {
    s.food = meter(s.food + 34)
    s.hay = Math.min(24, s.hay + 1)
  }
  const line = pool
    ? '飞回来的白鹭带我们找到了' + d.name + '的新泉。'
    : '当年的小鸟带着幼鸟，落在' + d.name + '的新草里。'
  lineageEvent(s, p, pool ? 'water' : 'journey', line, k, d.id)
  if (k && dist(p, k) < 12) {
    k.bond = meter(k.bond + 8)
    lineageEvent(s, k, 'kin', '跟着' + p.name + '，认出了' + n.name + '当年陪过的白鹭。', p, d.id)
  }

  n.phase = 'done'
  n.progress = 0
  n.finished = s.generation
  fx(s, p, pool ? 'splash' : 'grass', 2)
  say(
    s,
    line +
      (pool
        ? '水塘蓄满 · 流域水分回升'
        : s.pride
          ? '草间拾到余肉 · 巢中存粮最多 4 份'
          : '嫩草恢复 · 留下一份干草'),
    true
  )
}
export function nestTick(s: Savanna, dt: number) {
  const n = s.nest
  if (!n) {
    const k = child(s)
    if (k && Math.floor(s.t - dt) !== Math.floor(s.t)) propose(s, k)
    return
  }
  if (n.phase === 'wait' || n.phase === 'done') {
    n.progress = Math.min(8, n.progress + dt)
    if (n.phase === 'wait' && n.gen < s.generation) awaken(s)
    return
  }
  const kid = witnessed(s, n)
  if (kid) n.name = kid.name
  if (n.phase === 'return' || n.phase === 'invited' || !free(s)) return
  const p = s.animals[0]
  const d = nestGoal(s, n)
  if (!safe(s, d)) return
  if (n.phase === 'follow') {
    if (dist(d, p) < d.r + 1) returnFlight(s, n)
    return
  }
  if (n.phase === 'seek') return
  const gap = dist(p, birdPoint(s))
  const ok = n.phase === 'watch' ? gap >= 4 && gap <= 11 && p.speed < 0.2 : gap < 3.8
  n.progress = Math.max(0, n.progress + (ok ? dt : n.phase === 'watch' ? -dt * 0.8 : 0))
  if (n.progress >= (n.phase === 'watch' ? 4 : 7)) takeWing(s, n)
}

// Let the actual child break formation, look back and then fall into step.
export function littleGuide(s: Savanna, a: Animal, dt: number) {
  const n = s.nest,
    p = s.animals[0]
  if (
    !n ||
    a.id !== n.witness ||
    a.hp <= 0 ||
    dist(p, a) > 10 ||
    a.timer > 0 ||
    !free(s) ||
    s.weather === 'fire'
  )
    return false
  if (n.phase === 'invited' && p.speed < 0.2 && s.t % 18 < 3) {
    a.action = 'watch'
    a.speed = 0
    walk(a, facing(a, s.t % 18 < 2 ? s.sites[n.site] : p), 0, dt)
    return true
  }
  if (!['seek', 'watch', 'fly', 'follow'].includes(n.phase)) return false
  const target = n.phase === 'follow' ? nestGoal(s) : birdPoint(s)
  if (!safe(s, target)) return false
  const gap = dist(p, target)
  const beside = n.phase === 'watch' || gap < 8
  const ahead = radial(p, facing(p, target) + (beside ? 1.55 : 0.45), beside ? 1.8 : 3.5)
  if (dist(a, ahead) > 1) {
    a.action = 'walk'
    approach(a, ahead, Math.min(9, 4 + p.speed), dt, 0.8)
  } else {
    a.speed = 0
    a.action = 'watch'
    walk(a, facing(a, beside || s.t % 4 > 1 ? target : p), 0, dt)
  }
  return true
}

export function nestNote(s: Savanna) {
  const n = s.nest
  if (!n) return ''
  const here = s.sites[n.site].name
  switch (n.phase) {
    case 'invited':
      return n.name + '频频回头。' + here + '的草叶上挂着一根白羽。'
    case 'wait':
      return (
        n.name +
        (n.chosen === 'watch' ? '等到白鹭妈妈接走了雏鸟。' : '陪一只白鹭学会了飞。') +
        '明天再来，或让下一代领队，看看它去了哪里。'
      )
    case 'return':
      return '当年的小白鹭回来了。' + (n.chosen === 'watch' ? '它在水边一遍遍盘旋。' : '身后还跟着一对幼鸟。')
    case 'done':
      return n.name + '在' + here + '守过的白鹭，带家族找到了' + nestGoal(s).name + '。'
    case 'follow':
      return '跟着白鹭去' + nestGoal(s).name + '，看看它带来了什么。'
    default:
      return here + '的雏鸟想飞过草丛。留出距离，或陪它跑一程。'
  }
}
export function nestPrompt(s: Savanna) {
  const n = s.nest,
    p = s.animals[0]
  if (!n || !free(s) || s.water < 23 || s.food < 23 || n.phase === 'done' || n.phase === 'wait') return
  const name = nestGoal(s).name
  if (n.phase === 'invited')
    return { text: n.gen === s.generation ? n.name + '在看什么？' : n.name + '留下的白羽', label: '跟去看看' }
  if (n.phase === 'return') return { text: '白鹭回来了', label: '跟随' }
  const gap = dist(p, birdPoint(s))
  if (n.phase === 'seek' && gap <= 11) return { text: '雏鸟在试飞', choice: true }

  if (n.phase === 'watch')
    return {
      text:
        gap < 4
          ? '太近，退几步'
          : gap > 11
            ? '离鸟近一点'
            : '屏息等候 ' + Math.floor((n.progress / 4) * 100) + '%',
      label: '调距离',
    }
  if (n.phase === 'fly')
    return { text: '贴近雏鸟 ' + Math.floor((n.progress / 7) * 100) + '%', label: '追上' }
  return { text: name + ' · ' + Math.round(dist(nestGoal(s), p)) + ' m', label: '循羽毛' }
}
