import { species } from '../data'
import {
  child,
  dist,
  facing,
  riverX,
  type Animal,
  type Point,
  type PrideTeam,
  type Quarry,
  type Savanna,
} from './model'
import { addLog, approach, deep, fx, meter, onSite, radial, say, walkable } from './range'
import { impact } from './ecology'
import { shareSurplus } from './provisions'
import { kin, lineageEvent } from './lineage'
import { obstacles } from './sceneryObstacles'

type Option = { id: string; label: string; detail: string; active: boolean; blocked?: string }
const elder = (s: Savanna) => s.animals.find((a) => a.role === 'elder' && a.hp > 0)
const prey = (a: Animal) => a.role === 'wild' && a.hp > 0 && ['gnu', 'gazelle', 'zebra'].includes(a.kind)
const find = (s: Savanna, id: number) => s.animals.find((a) => a.id === id && prey(a))
const nearFire = (s: Savanna, p: Point) => s.fires.some((f) => f.r > 0 && dist(f, p) < f.r + 6)
const home = (s: Savanna, a: Animal) => onSite(a, s.sites[s.home], 1.8)
const right = (p: Point) => p.x > riverX(p.z)
const urgent = (s: Savanna) =>
  !!(
    s.eco?.chase ||
    s.eco?.enemy ||
    s.eco?.saga?.mentor ||
    s.eco?.saga?.left ||
    s.eco?.rush ||
    s.eco?.outing !== -1 ||
    (s.eco?.escort && s.eco.step > 0 && s.eco.step < 3) ||
    (s.eco?.story === 'seeds' && s.eco.step % 2 === 1) ||
    (s.eco?.story === 'passage' && s.eco.step === 1)
  )
export const away = (s: Savanna) => !!s.pride?.team && s.pride.team.phase !== 'idle'
export const initialTeam = (role: PrideTeam['role'] = 'rest'): PrideTeam => ({
  role,
  phase: 'idle',
  plan: 'solo',
  target: 0,
  cargo: 0,
  prize: '',
  proof: '',
  left: 0,
  cooldown: 0,
  support: 0,
  effort: 0,
  catches: 0,
  assists: 0,
})
const get = (s: Savanna) => (s.pride!.team ??= initialTeam())
const positions = { rest: '留守', nurse: '照料', guard: '护送', drive: '合围' }
const quarry = (s: Savanna, k: Animal) => {
  const p = s.animals[0],
    l = s.pride!
  let best: Animal | undefined,
    score = Infinity
  for (const a of s.animals) {
    if (
      !prey(a) ||
      (l.choice && l.choice !== a.kind) ||
      (a.action === 'flee' && a.timer > 0) ||
      a.trust >= 96 ||
      nearFire(s, a) ||
      deep(a) ||
      right(a) !== right(k)
    )
      continue
    const d = dist(k, a)
    if (d > 54 || dist(p, a) > 58) continue
    // Prefer a quiet, reachable flank. The mother's marked animal is a suggestion.
    const rank =
      d + a.trust * 0.13 + (a.id === l.prey ? -6 : 0) + (Math.cos(l.wind - facing(k, a)) > 0.5 ? 3 : 0)
    if (rank < score) {
      best = a
      score = rank
    }
  }
  return best
}
function blocked(s: Savanna, k: Animal) {
  const l = s.pride!,
    p = s.animals[0]
  if (!s.eco) return '下一代开启'
  if (l.trial || l.team?.passed) return '已通过试猎'
  if (!l.shared) return '先喂第一餐'
  if (k.age < 0.3) return '成长至 30% 可围猎'
  if (urgent(s)) return '先完成眼前的挑战'
  if (l.meat) return '先分享猎物'
  if (p.action === 'pounce' || k.action === 'pounce') return '正在扑击'
  if (dist(k, p) > 12) return '等幼狮靠近'
  if (k.hp < 30) return '幼狮需要休养'
  if (deep(k) || nearFire(s, k) || nearFire(s, p)) return '先去安全处'
  if (l.team?.cooldown) return '休息 ' + Math.ceil(l.team.cooldown) + ' 秒'
  return ''
}
export function teamHint(s: Savanna): string {
  const l = s.pride,
    k = child(s)
  if (!l || !k || !s.eco || l.trial) return ''
  const t = l.team
  if (away(s)) return t?.phase === 'return' ? '迎接幼狮' : t?.phase === 'pounce' ? '扑击中' : '召回幼狮'
  if (l.meat && l.follow && l.shared && !l.raid && dist(k, s.animals[0]) < 8) return '就地分食'
  if (!l.shared || k.age < 0.3 || urgent(s) || l.meat || k.hp < 30 || (t?.proof && l.shared >= 3)) return ''
  return t?.cooldown ? '休息 ' + Math.ceil(t.cooldown) + 's' : k.age >= 0.55 ? '幼狮出猎' : '幼狮赶猎'
}
export function lionPost(s: Savanna, a: Animal): string {
  const l = s.pride!,
    t = l.team
  if (a.role === 'elder') {
    if (a.hp <= 0) return '休养中'
    const job = t?.role ?? 'rest'
    const note =
      job === 'nurse'
        ? ' · 余粮 ' + (s.eco?.stock ?? 0) + ' 份'
        : t?.support
          ? ' · 休息 ' + Math.ceil(t.support) + ' 秒'
          : job === 'drive' && t?.target
            ? ' · 正在截击'
            : job === 'guard' && l.raid
              ? ' · 迎敌'
              : ''
    return positions[job] + note
  }
  if (a.role !== 'young') return ''
  if (away(s)) return workHint(s)
  if (l.trial || t?.passed) return '已通过试猎'
  if (t?.proof)
    return (
      '独猎过' +
      species[t.proof].name +
      ' · ' +
      (l.shared < 3 ? '还差 ' + (3 - l.shared) + ' 份食物' : a.age < 0.8 ? '成长 80% 认定成绩' : '试猎已达标')
    )
  if (a.age < 0.3) return '观察捕猎 · 成长 30% 可赶猎'
  if (a.age < 0.55) return '会赶猎 · 成长 55% 可独猎'
  return '能独立捕猎 · 已带回 ' + (t?.catches ?? 0) + ' 次猎物'
}
export function lionOptions(s: Savanna, a: Animal): Option[] {
  const l = s.pride!,
    t = l.team
  if (!l || !s.eco || a.hp <= 0) return []
  if (a.role === 'elder')
    return (
      [
        ['nurse', '照料', '回巢喂幼狮，每次消耗一份存粮'],
        ['guard', '护送', '跟随母狮，靠近时替你赶走抢食的鬣狗'],
        ['drive', '合围', '从侧翼截住猎物，为幼狮争取扑击时机'],
        ['rest', '留守', '留在狮穴休养，不消耗存粮'],
      ] as const
    ).map(([id, label, detail]) => ({ id, label, detail, active: id === (t?.role ?? 'rest') }))
  if (a.role !== 'young' || l.trial || t?.passed) return []
  if (away(s))
    return [
      {
        id: 'recall',
        label: '召回',
        detail: workHint(s),
        active: false,
        blocked: t?.phase === 'pounce' ? '正在扑击' : t?.phase === 'return' ? '正在返回' : '',
      },
    ]
  if (l.meat && l.shared)
    return [
      {
        id: 'share',
        label: '就地分食',
        detail: '在安全处一起吃，余肉不能带回巢',
        active: false,
        blocked: shareBlock(s, a),
      },
    ]
  const reason = blocked(s, a)
  return [
    {
      id: 'auto',
      label: t?.auto ? '改为手动' : '自主觅食',
      detail: t?.auto ? '遇到合适猎物主动出发，召回即关闭' : '55% 起自行寻找近处猎物，后代沿用',
      active: !!t?.auto,
    },
    {
      id: 'flank',
      label: '赶猎',
      detail: '幼狮绕到猎物背后。守住位置，等猎物进入范围按 J',
      active: false,
      blocked: reason,
    },
    {
      id: 'solo',
      label: '独立捕猎',
      detail: '在同岸 54 米内追踪，扑中后会带回分食',
      active: false,
      blocked: a.age < 0.55 ? '成长至 55% 可独猎' : reason,
    },
  ]
}
function shareBlock(s: Savanna, k: Animal) {
  const l = s.pride!
  return !l.meat || !l.shared
    ? '先回巢分享第一餐'
    : l.raid
      ? '先甩开鬣狗'
      : !l.follow || dist(k, s.animals[0]) > 8
        ? '叫幼狮到身旁'
        : nearFire(s, k) || deep(k) || urgent(s)
          ? '先到安全处'
          : ''
}
export function canAssist(s: Savanna): boolean {
  const t = s.pride?.team
  if (t?.phase !== 'stalk' || t.plan !== 'solo' || t.helped || s.call > 0 || s.stamina < 12) return false
  const target = find(s, t.target)
  return !!target && dist(s.animals[0], target) <= 24
}
export function assist(s: Savanna) {
  const l = s.pride!,
    t = l.team!,
    a = find(s, t.target),
    p = s.animals[0]
  if (!a || !canAssist(s)) {
    say(s, '靠近猎物到 24 米 · 需要 12 点体力')
    return
  }
  s.stamina -= 12
  s.call = 7
  p.yaw = facing(p, a)
  p.action = 'guard'
  p.timer = 0.73
  t.helped = true
  t.turn = 2.2
  a.yaw = facing(a, p)
  a.action = 'watch'
  a.speed = 0
  a.timer = 0
  a.trust = Math.min(55, a.trust)
  t.effort = Math.min(45, t.effort)
  fx(s, p, 'call', 1.5)
  fx(s, a, 'warn', 1)
  say(s, a.name + ' 回过头来 · 给' + child(s)!.name + '争取了两秒')
}
export function workHint(s: Savanna) {
  const l = s.pride!,
    t = l.team,
    k = child(s)!
  if (!t || !k || t.phase === 'idle') return ''
  if (t.phase === 'return')
    return (
      k.name + (t.cargo ? ' 带着猎物回来' : ' 正在归队') + ' · ' + Math.ceil(dist(s.animals[0], k)) + ' 米'
    )
  if (t.phase === 'pounce') return k.name + ' 扑了出去'
  if (t.phase === 'flush') return l.ready ? '猎物进圈 · 现在按 J 猛扑' : '守住原地 · 准备按 J'
  const a = find(s, t.target)
  if (canAssist(s)) return k.name + ' 追踪中 · R 低吼助攻，体力 −12'
  return (
    k.name +
    (t.plan === 'solo' ? ' 正在潜猎' : ' 绕到侧翼') +
    (a ? ' · 距' + species[a.kind].name + ' ' + Math.ceil(dist(k, a)) + ' 米' : '')
  )
}
export function teamOrder(s: Savanna, key: string) {
  const l = s.pride!,
    k = child(s),
    p = s.animals[0]
  if (!k || !s.eco) return
  const [, id, task] = key.split(':')
  const a = key === 'team' ? k : s.animals.find((v) => v.id === Number(id))
  if (!a) return
  if (a.role === 'elder') {
    if (a.hp <= 0 || !Object.hasOwn(positions, task)) return
    const t = get(s)
    t.role = task as PrideTeam['role']
    a.target = 0
    a.timer = 0
    say(s, a.name + ' 改为' + positions[t.role], true)
    return
  }
  if (a !== k) return
  if (task === 'auto' && !away(s) && !l.trial) {
    const t = get(s)
    t.auto = !t.auto
    say(s, t.auto ? k.name + ' 会自己寻找合适的猎物' : '由你决定何时出猎', true)
    return
  }
  const command =
    key === 'team' ? (away(s) ? 'recall' : l.meat ? 'share' : k.age >= 0.55 ? 'solo' : 'flank') : task
  if (command === 'recall') {
    if (!away(s)) return
    const t = l.team!
    if (t.phase === 'pounce' || t.phase === 'return') {
      say(s, workHint(s))
      return
    }
    t.auto = false
    return recall(s, '听到你的呼唤，' + k.name + '放弃了追逐')
  }
  if (away(s) || l.trial || p.action === 'pounce' || k.action === 'pounce') return
  if (command === 'share') {
    const why = shareBlock(s, k)
    if (why) {
      say(s, why)
      return
    }
    const n = l.meat
    l.meat = 0
    delete l.serving
    feed(s, k, p, n, true)
    s.destination = undefined
    say(s, '一家人就地分享了 ' + n + ' 份肉 · ' + l.shared + '/3', true)
    return
  }
  if ((command !== 'solo' && command !== 'flank') || l.team?.passed) return
  const reason = blocked(s, k)
  if (reason) {
    say(s, reason)
    return
  }
  if (command === 'solo' && k.age < 0.55) {
    say(s, '成长到 55% 后可以独猎')
    return
  }
  const mark = quarry(s, k)
  if (!mark) {
    say(s, '同岸 54 米内没有合适猎物 · 去有蹄印的水草边')
    return
  }
  startHunt(s, k, mark, command, false)
}
function startHunt(s: Savanna, k: Animal, mark: Animal, command: PrideTeam['plan'], autonomous: boolean) {
  const t = get(s),
    l = s.pride!
  t.helped = false
  t.turn = 0
  t.plan = command
  t.phase = 'stalk'
  t.left = 20
  t.effort = 0
  t.target = mark.id
  k.target = mark.id
  k.timer = 0
  k.action = 'stalk'
  l.follow = true
  l.prey = mark.id
  if (!autonomous && !l.sneak) {
    // Only this hunt asked the mother to crouch. A player's own stance
    // (including an explicit switch mid-hunt) outlives the command.
    t.resumeWalk = true
    l.sneak = true
  }
  fx(s, k, 'star', 1.2)
  if (!autonomous) s.destination = undefined
  say(
    s,
    k.name +
      (autonomous ? ' 自己追上了' : command === 'solo' ? ' 瞄准了' : ' 绕向') +
      mark.name +
      ' · ' +
      (command === 'solo' ? '保持安静，别惊动猎物' : '等猎物过来再按 J'),
    true
  )
}

export function feed(s: Savanna, k: Animal, who: Animal, n: number, withParent: boolean, brought = false) {
  const l = s.pride!
  const q = kin(s, who)
  if (!brought) {
    lineageEvent(s, who, 'care', (withParent ? '把猎物先让给了' : '从巢中取出存粮喂给') + k.name + '。', k)
    lineageEvent(
      s,
      k,
      'care',
      '记得' + who.name + (withParent ? '分来的第一口肉。' : '从巢里带来的食物。'),
      who
    )
    if (q.trait === (withParent ? 'gentle' : 'patient')) k.hp = meter(k.hp + 8)
    if (withParent && q.lesson === 'care') k.hp = meter(k.hp + 6)
  }
  l.shared = Math.min(3, l.shared + n)
  l.total += n
  s.meals += n
  if (!s.eco) k.age = l.shared === 3 && l.taught ? 1 : 0.15 + l.shared * 0.225
  else k.age = Math.max(k.age, 0.08 + l.shared * 0.02)
  k.bond = meter(k.bond + n * 20)
  k.hp = meter(k.hp + n * 34)
  k.mood = 58
  who.action = 'nuzzle'
  who.timer = 1.7
  k.action = 'graze'
  k.timer = 1.85
  if (withParent) {
    s.food = meter(s.food + 18 * n)
    who.hp = meter(who.hp + 6)
  }
  fx(s, k, 'heart', 1.66)
}
export function clearJump(a: Point, b: Point) {
  const x = b.x - a.x,
    z = b.z - a.z,
    d = x * x + z * z
  if (d < 0.01) return true
  return !obstacles.some((o) => {
    if (Math.abs(o.x - a.x) > 14 || Math.abs(o.z - a.z) > 14) return false
    const t = Math.max(0, Math.min(1, ((o.x - a.x) * x + (o.z - a.z) * z) / d))
    return (a.x + t * x - o.x) ** 2 + (a.z + t * z - o.z) ** 2 < (o.r + 0.15) ** 2
  })
}
function recall(s: Savanna, line: string) {
  const t = s.pride!.team!,
    k = child(s)!
  if (t.resumeWalk) {
    s.pride!.sneak = false
    delete t.resumeWalk
  }
  t.phase = 'return'
  t.turn = 0
  t.left = 0
  t.target = 0
  t.cooldown = 4
  k.timer = 0
  k.target = 0
  k.action = 'run'
  if (line) say(s, line)
}

const range = (s: Savanna, t: PrideTeam) =>
  t.plan === 'solo'
    ? Math.min(8, 4.65 + child(s)!.age * 2.15 + (s.pride!.skills.includes('gazelle') ? 0.7 : 0))
    : 0
function pullBack(s: Savanna, a: Animal) {
  a.timer = 2.6
  a.action = 'flee'
  a.trust = 100
  a.aim = radial(a, facing(child(s)!, a), 15)
}
function bringHome(s: Savanna, k: Animal, dt: number) {
  const p = s.animals[0],
    l = s.pride!,
    t = l.team!
  k.action = 'run'
  if (dist(k, p) > 2.65) {
    approach(k, p, Math.min(14, 8 + dist(k, p) * 0.24), dt, 2)
    return
  }
  t.phase = 'idle'
  k.speed = 0
  k.action = 'watch'
  k.yaw = facing(k, p)
  if (!t.cargo) return
  const prize = t.prize as Quarry
  const needed = Math.max(1, 3 - l.shared)
  const n = Math.min(needed, t.cargo)
  const extra = t.cargo - n
  if (extra && s.eco && home(s, p)) s.eco.stock = Math.min(4, s.eco.stock + extra)
  else if (extra && !shareSurplus(s, k)) s.food = meter(s.food + 9)
  t.cargo = 0
  t.prize = ''
  t.catches++
  l.taught = true
  if (!t.proof) {
    t.proof = prize
    t.combined = !!t.helped
  }
  feed(s, k, p, n, true, true)
  if (kin(s, k).trait === 'gentle') p.hp = meter(p.hp + 8)
  lineageEvent(s, k, 'hunt', '把亲自猎到的' + species[prize].name + '带回给了' + p.name + '。', p)
  lineageEvent(s, p, 'care', '吃到了' + k.name + '独自猎回的' + species[prize].name + '。', k)
  const memory = k.name + ' 把自己猎到的' + species[prize].name + '带给了' + p.name + '。'
  l.memory.unshift(memory)
  l.memory.length = Math.min(l.memory.length, 20)
  addLog(s, memory)
  say(s, k.name + ' 带回了' + species[prize].name + ' · 一起分食 ' + n + ' 份', true)
}
function huntCub(s: Savanna, k: Animal, t: PrideTeam, dt: number) {
  const l = s.pride!,
    p = s.animals[0],
    a = find(s, t.target)
  if (t.phase === 'return') return bringHome(s, k, dt)
  if (!a) {
    recall(s, '猎物已经离开 · 幼狮归队')
    return
  }
  if (t.phase === 'pounce') {
    approach(k, k.aim, dist(k, k.aim) / Math.max(dt, k.timer + dt), dt, 0, false)
    if (k.timer > 0.008) return
    if (dist(a, k) > 2.4 || !clearJump(k, a)) {
      pullBack(s, a)
      recall(s, '扑空了 · ' + k.name + '正跑回你身边')
      return
    }
    impact(s, a, 'hunt')
    a.hp = 0
    t.prize = a.kind as Quarry
    t.cargo = a.kind === 'gazelle' ? 1 : 2
    l.prey = 0
    l.hunts++
    l.ready = false
    l.scent = 0
    for (const b of s.animals) if (prey(b) && dist(b, k) < 10) pullBack(s, b)
    recall(s, k.name + ' 独自扑中了' + a.name + ' · 等它带回来')
    t.cooldown = kin(s, k).trait === 'steady' ? 16 : 21
    fx(s, k, 'star', 1.6)
    return
  }
  t.left = Math.max(0, t.left - dt)
  if (nearFire(s, k) || nearFire(s, a) || deep(a) || deep(k) || dist(k, p) > 62 || k.hp < 22 || urgent(s)) {
    recall(s, '外面不安全 · ' + k.name + '放弃了追踪')
    return
  }
  if (!t.left || (a.action === 'flee' && a.timer > 0) || a.trust >= 100) {
    recall(s, k.name + ' 跟丢了猎物 · 留意风向，试试让长辈合围')
    return
  }
  if (t.phase === 'flush') {
    k.action = 'run'
    approach(k, a, 7.2, dt, 4)
    return
  }
  const d = dist(k, a)
  const trait = kin(s, k).trait
  const old = t.role === 'drive' ? elder(s) : undefined
  const pinned = !!t.turn || (!!old && old.action === 'guard' && old.target === a.id && dist(old, a) < 9)
  if (t.plan === 'flank') {
    // Cross behind the quarry, then drive it toward the waiting lioness.
    const behind = walkable(a, radial(a, facing(p, a), 4.5))
    k.action = 'stalk'
    approach(k, behind, trait === 'swift' ? 7.4 : 6.55, dt, 0.65)
    if (dist(k, behind) < 2.5 || (d < 7 && t.left < 10)) {
      t.phase = 'flush'
      t.left = Math.min(11, dist(p, a) / 6 + 4.2)
      a.aim = { x: p.x, z: p.z }
      a.action = 'run'
      a.timer = 0
      a.trust = 35
      l.taught = true
      fx(s, k, 'call', 1.1)
      say(s, k.name + ' 把猎物赶向你了 · 等进入扑击范围按 J')
    }
    return
  }
  // A headwind buys time. Once a herd has detected the cub, it can still
  // escape during the leap. No guaranteed hits and no spawning a substitute.
  const wind = Math.cos(l.wind - facing(k, a)),
    seen = Math.cos(facing(a, k) - a.yaw) > 0.3
  if (d < 15) {
    const rate =
      (7 + Math.max(0, 12 - d) * 3) *
      (seen ? 1.4 : 0.65) *
      (wind > 0.5 ? (trait === 'keen' ? 1.25 : 1.75) : 1) *
      (trait === 'patient' ? 0.8 : 1) *
      (pinned ? 0.35 : 1) *
      (s.weather === 'rain' ? 0.65 : 1)
    t.effort = Math.min(100, t.effort + dt * rate)
    if (t.effort >= 100) {
      pullBack(s, a)
      recall(s, a.name + ' 闻到了气味 · 换到下风处再试')
      return
    }
  }
  const reach = range(s, t) + (pinned ? 1.4 : 0) + (trait === 'bold' ? 0.7 : 0)
  if (d <= reach && clearJump(k, a)) {
    k.action = 'pounce'
    k.timer = 0.56
    k.yaw = facing(k, a)
    k.aim = { x: a.x, z: a.z }
    t.phase = 'pounce'
    if (pinned) {
      t.assists++
      t.helped = true
      if (old && !t.turn) {
        lineageEvent(s, old, 'hunt', '截住' + a.name + '，给' + k.name + '腾出扑击的空当。', k)
        lineageEvent(s, k, 'kin', old.name + '在另一侧堵住了猎物的退路。', old)
      }
    }
    if ((t.effort > 84 || a.trust > 80) && !pinned) pullBack(s, a)
    fx(s, k, 'dust', 0.6)
    return
  }
  k.action = d > 17 ? 'run' : 'stalk'
  approach(k, a, (d > 17 ? 7.9 : 4.9 + k.age) * (trait === 'swift' ? 1.12 : 1), dt, 1.4)
}
function huntElder(s: Savanna, a: Animal, t: PrideTeam, dt: number) {
  const l = s.pride!,
    p = s.animals[0],
    k = child(s)!
  if (!a.hp || t.role === 'rest') return false
  const trait = kin(s, a).trait
  if (t.role === 'nurse') {
    if (a.timer > 0 && a.action === 'nuzzle') {
      a.speed = 0
      return true
    }
    const e = s.eco
    if (
      !e ||
      !home(s, k) ||
      away(s) ||
      !e.stock ||
      l.meat ||
      l.trial ||
      l.shared >= 3 ||
      k.action === 'pounce' ||
      (l.follow && dist(k, p) > 8)
    )
      return false
    if (t.support > 0) return false
    if (dist(a, k) > 2.6) {
      a.action = 'walk'
      approach(a, k, 5.4, dt, 2.2)
      return true
    }
    a.yaw = facing(a, k)
    a.speed = 0
    e.stock--
    t.support = trait === 'gentle' ? 3 : 4
    t.assists++
    feed(s, k, a, 1, false)
    say(s, a.name + ' 从巢里拿出一份肉喂' + k.name + ' · ' + l.shared + '/3', true)
    return true
  }
  const raid = l.raid && s.animals.find((v) => v.id === l.raid && v.hp > 0)
  let dest = radial(p, p.yaw - 2.45, 3.3),
    pace = 7.6
  a.target = 0
  if (t.role === 'guard' && raid && !t.support && dist(raid, p) < (trait === 'keen' ? 24 : 19)) {
    a.target = raid.id
    dest = raid
    pace = 10.2
    if (dist(a, raid) < (trait === 'steady' ? 8 : 6.3)) {
      raid.action = 'flee'
      raid.timer = 3.2
      raid.target = 0
      raid.cd = 14
      raid.aim = radial(raid, facing(a, raid), 15)
      l.raid = 0
      s.defended++
      t.support = trait === 'bold' ? 18 : 24
      t.assists++
      lineageEvent(s, a, 'guard', '冲向抢食的鬣狗，护住了' + p.name + '带回的肉。', p)
      lineageEvent(s, p, 'guard', a.name + '挡住了鬣狗，保住了一家人的晚餐。', a)
      fx(s, a, 'call', 1)
      fx(s, raid, 'shock')
      say(s, a.name + ' 赶走了抢食的鬣狗 · 可以带肉回家了', true)
    }
  } else if (t.role === 'drive' && t.phase === 'stalk') {
    const target = find(s, t.target)
    if (target && !nearFire(s, target)) {
      dest = walkable(target, radial(target, facing(k, target) + 0.67, 4.2))
      if (!deep(dest)) {
        a.target = t.target
        pace = trait === 'swift' ? 12 : 10
        if (dist(a, dest) < 2.6) {
          a.aim = dest
          a.action = 'guard'
          a.speed = 0
          a.yaw = facing(a, target)
          return true
        }
      } else dest = p
    }
  }
  a.aim = { x: dest.x, z: dest.z }
  if (dist(a, dest) > 1.5) {
    a.action = 'run'
    approach(a, dest, Math.min(13, pace + dist(a, dest) * 0.1), dt, 0.85)
  } else {
    a.speed = 0
    a.action = 'watch'
    a.yaw = facing(a, k)
  }
  return true
}
export function teamwork(s: Savanna, a: Animal, dt: number) {
  const l = s.pride!,
    t = l.team
  if (!t) return false
  if (a.role === 'young' && t.phase !== 'idle') {
    huntCub(s, a, t, dt)
    return true
  }
  if (a.role === 'elder') return huntElder(s, a, t, dt)
  if (!t.target || a.id !== t.target || (a.action === 'flee' && a.timer > 0) || !a.hp) return false
  if (t.phase === 'flush') {
    const d = dist(a, a.aim)
    if (d > 3.5) {
      a.action = 'run'
      approach(a, a.aim, 7.3, dt, 3.2)
    } else {
      a.action = 'watch'
      a.speed = 0
      if (t.left > 2.6) t.left = 2.6
      if (t.left < 0.15) pullBack(s, a)
    }
    return true
  }
  if (t.turn && t.phase === 'stalk') {
    a.yaw = facing(a, s.animals[0])
    a.speed = 0
    a.action = 'watch'
    return true
  }
  if (t.phase === 'pounce') {
    a.action = 'watch'
    a.speed = 0
    return true
  }
  if (t.phase === 'stalk' && t.role === 'drive') {
    const old = elder(s)
    if (old?.target === a.id && old.action === 'guard' && dist(old, a) < 9) {
      a.action = 'watch'
      a.speed = 0
      a.yaw = facing(a, old)
      return true
    }
  }
  return false
}
export function endFlank(s: Savanna, success: boolean) {
  const t = s.pride?.team
  if (!t || (t.phase !== 'flush' && t.phase !== 'stalk')) return
  recall(s, '')
  if (success) {
    t.assists++
    t.cooldown = 8
  }
}
export function afterWork(s: Savanna, dt: number, ready: boolean) {
  const l = s.pride!,
    t = l.team,
    k = child(s)!
  if (!t) return
  t.cooldown = Math.max(0, t.cooldown - dt)
  t.support = Math.max(0, t.support - dt)
  if (t.turn) t.turn = Math.max(0, t.turn - dt)
  if (t.target && !find(s, t.target)) recall(s, '')
  // Check opportunities twice a second. Never override a player's navigation or
  // launch during a timed delivery, a drinking stop, a crossing or an emergency.
  const p = s.animals[0]
  if (
    t.auto &&
    t.phase === 'idle' &&
    Math.floor(s.t * 2) !== Math.floor((s.t - dt) * 2) &&
    k.age >= 0.55 &&
    l.follow &&
    (!t.proof || l.shared < 3) &&
    !l.raid &&
    !l.meat &&
    !l.trial &&
    !l.serving &&
    k.timer <= 0 &&
    p.timer <= 0 &&
    s.t >= s.until &&
    !s.destination &&
    p.speed < 1 &&
    s.food > 5 &&
    s.water > 18 &&
    s.weather !== 'fire' &&
    s.danger < 0.3 &&
    !(s.road?.event && !s.road.event.result) &&
    !(s.eco?.saga && s.eco.saga.choice === -1) &&
    !blocked(s, k)
  ) {
    const mark = quarry(s, k)
    if (mark && dist(k, mark) < 33 && mark.trust < 55) startHunt(s, k, mark, 'solo', true)
  }
  if (
    t.phase === 'idle' &&
    t.proof &&
    l.taught &&
    l.shared >= 3 &&
    !l.meat &&
    !l.trial &&
    k.age >= 0.8 &&
    k.action !== 'pounce'
  ) {
    if (!t.passed) {
      t.passed = true
      k.bond = 100
      fx(s, k, 'star', 1.5)
      addLog(s, k.name + ' 已通过独猎，不用再进行成年试猎。')
      if (!ready) say(s, k.name + ' 已通过试猎 · 一起完成旅程，长大后交班')
    }
    if (!ready) return
    l.trial = t.proof
    l.choice = ''
    l.prey = 0
    l.ready = false
    l.follow = true
    l.sneak = false
    k.bond = 100
    fx(s, k, 'birth', 2.1)
    say(s, k.name + ' 已独自猎到' + species[t.proof].name + ' · 回巢交班', true)
  }
}
export function validTeam(s: Savanna): boolean {
  const l = s.pride,
    t = l?.team
  if (!l) return true
  if (l.serving !== undefined && (l.serving !== true || !l.meat || !l.shared)) return false
  if (t === undefined) return true
  if (
    !t ||
    !s.eco ||
    !Object.hasOwn(positions, t.role) ||
    !['idle', 'stalk', 'flush', 'pounce', 'return'].includes(t.phase) ||
    !['solo', 'flank'].includes(t.plan)
  )
    return false
  const n = (v: number, max: number) => Number.isFinite(v) && v >= 0 && v <= max
  if (!n(t.left, 20) || !n(t.cooldown, 21) || !n(t.support, 24) || !n(t.effort, 100)) return false
  for (const v of [t.catches, t.assists, t.target, t.cargo])
    if (!n(v, 1e8) || !Number.isInteger(v)) return false
  for (const v of [t.prize, t.proof]) if (!['', 'zebra', 'gnu', 'gazelle'].includes(v)) return false
  if (!!t.proof !== !!t.catches || (t.proof && (!l.taught || !l.shared))) return false
  if (t.cargo !== (t.prize === 'gazelle' ? 1 : t.prize ? 2 : 0) || (t.cargo && t.phase !== 'return'))
    return false
  const k = child(s)!
  if (
    t.turn !== undefined &&
    (!n(t.turn, 2.2) ||
      (t.turn && (!t.helped || t.plan !== 'solo' || !['stalk', 'pounce'].includes(t.phase))))
  )
    return false
  if (
    (t.helped !== undefined && typeof t.helped !== 'boolean') ||
    (t.combined !== undefined && (typeof t.combined !== 'boolean' || !t.proof))
  )
    return false
  if (t.auto !== undefined && typeof t.auto !== 'boolean') return false
  if (t.resumeWalk !== undefined && (t.resumeWalk !== true || t.phase === 'idle' || t.phase === 'return'))
    return false
  if (t.passed !== undefined && (t.passed !== true || !t.proof || k.age < 0.8 || l.shared !== 3)) return false
  if (t.phase === 'idle' || t.phase === 'return')
    return (
      t.target === 0 &&
      t.left === 0 &&
      (!t.cargo || (l.follow && l.shared > 0 && t.plan === 'solo' && !l.meat && !l.trial))
    )
  if ((t.plan === 'solo' && k.age < 0.55) || (t.plan === 'flank' && k.age < 0.3)) return false
  if (
    !l.follow ||
    l.trial ||
    l.meat ||
    !l.shared ||
    !t.target ||
    !find(s, t.target) ||
    t.left <= 0 ||
    k.target !== t.target
  )
    return false
  if (t.phase === 'pounce') return t.plan === 'solo' && k.action === 'pounce' && k.timer <= 0.56
  if (t.phase === 'flush') return t.plan === 'flank'
  return k.action !== 'pounce'
}

export function canPick(s: Savanna): boolean {
  const l = s.pride,
    k = child(s)
  return !!l && !!k && l.shared >= 1 && k.age >= 0.55 && !l.trial && !l.team?.proof && !l.meat && !away(s)
}
