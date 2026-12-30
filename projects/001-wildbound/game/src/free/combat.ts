import { child, dist, facing, herd, member, type Animal, type Savanna, type Point } from './model'
import { say, fx, meter, radial, nearest, spawn, addLog, approach, walkable, deep } from './range'
import { lineageEvent } from './lineage'
import { banks, patrol, bound, depth, type Delta } from './river'
import { basin, canRepopulate } from './ecology'
import { species } from '../data'

// Wilderness enemies keep their regular identities. In the delta the five
// roaming crocodiles are indexed by river lane instead of real herd ids.
export type Jaws = { hp: number; gone: number; stun: number; at: Point; victim?: number; succession?: number }
export type Fallen = Point & {
  at: number
  yaw: number
  lane?: number
  kind: 'lion' | 'hyena' | 'croc'
  generation: number
  wet: boolean
  name: string
  site: number
  remaining: number
  loss: boolean
}
export type Battle = {
  mode: 'cover' | 'flank'
  rest: number
  cooldown: number
  swing?: { id: number; left: number; to: Point; wet: boolean }
  tracks: Fallen[]
  wins: number
  rescues: number
}
export function book(s: Savanna) {
  return (s.battle ??= { mode: 'cover', rest: 0, cooldown: 0, tracks: [], wins: 0, rescues: 0 })
}
const markings = ['裂耳', '铜眼', '黑背', '白爪', '独斑', '灰尾', '长吻', '缺牙']
export const nameOf = (a: Animal) =>
  species[a.kind].name + '·' + (a.name === species[a.kind].name ? markings[a.id % 8] : a.name)
const jawName = (i: number, j?: Jaws) =>
  '鳄鱼·' +
  ['短吻', '青背', '石尾', '黄眼', '钩牙', '斑鳞', '银背', '老桩'][(i + 5 * (j?.succession || 0)) % 8]
export function jaw(d: Delta, i: number) {
  d.jaws ??= Array.from({ length: 5 }, (_, n) => ({ hp: 100, gone: 0, stun: 0, at: patrol(d, n) }))
  return d.jaws[i]
}
export function stalker(d: Delta, i: number) {
  const a = d.jaws?.[i]
  if (a?.gone) return
  if (a?.stun) return a.at
  return d.strike?.id === i ? d.strike : patrol(d, i)
}
export type Rival = Point & {
  id: number
  hp: number
  open: boolean
  kind: Animal['kind']
  name: string
  victim?: number
  distance: number
}
export function opponent(s: Savanna): Rival | undefined {
  const p = s.animals[0],
    d = s.delta
  if (d?.inside) {
    let target: Rival | undefined
    for (let i = 0; i < 5; i++) {
      const pos = stalker(d, i)
      if (!pos || (depth(d, pos) < 0.12 && !d.jaws?.[i]?.stun && d.strike?.id !== i)) continue
      const gap = dist(p, pos)
      if (gap > 12 && d.strike?.id !== i) continue
      if (target && target.distance < gap && d.strike?.id !== i) continue
      const j = d.jaws?.[i]
      target = {
        x: pos.x,
        z: pos.z,
        id: i,
        hp: j?.hp ?? 100,
        kind: 'croc',
        open: !!j?.stun,
        name: jawName(i, j),
        distance: gap,
        victim: j?.victim,
      }
      if (d.strike?.id === i) break
    }
    return target
  }
  const eligible = (h: Animal) => h.role === 'hunter' && h.hp > 0 && h.id !== s.eco?.enemy
  const hot = nearest(
    p,
    s.animals,
    (h) =>
      eligible(h) &&
      (h.action === 'pounce' || h.action === 'warn' || h.action === 'stun' || s.pride?.raid === h.id),
    12
  )
  const a = hot ?? nearest(p, s.animals, eligible, 11)
  if (!a) return
  return {
    id: a.id,
    x: a.x,
    z: a.z,
    hp: a.hp,
    kind: a.kind,
    name: nameOf(a),
    open: a.action === 'stun' || (a.action === 'flee' && a.cd > 9),
    distance: dist(a, p),
    victim: a.grudge,
  }
}
export const readyAlly = (s: Savanna, at: Point) =>
  nearest(
    at,
    s.animals,
    (a) =>
      member(a) &&
      a !== s.animals[0] &&
      a.hp >= 40 &&
      (a.role !== 'young' || (a.age >= 0.7 && a.bond >= 55)) &&
      !a.bundle &&
      a.action !== 'pounce' &&
      !a.wound,
    10
  )
const zone = (s: Savanna) => (s.delta?.inside ? banks : s.sites)
export const nearbySite = (s: Savanna, p: Point) =>
  zone(s).reduce((j, b, i, v) => (dist(p, b) < dist(p, v[j]) ? i : j), 0)
export const siteOf = (s: Savanna, m: Fallen) => (m.wet ? banks : s.sites)[m.site]?.name || '河岸'
function track(s: Savanna, at: Point, kind: Animal['kind'], name: string, loss = false, lane?: number) {
  const t = book(s).tracks
  const wet = !!s.delta?.inside
  t.unshift({
    at: s.t,
    lane,
    yaw: facing(at, s.animals[0]),
    x: at.x,
    z: at.z,
    kind: kind as Fallen['kind'],
    generation: s.generation,
    wet,
    name,
    site: nearbySite(s, at),
    remaining: loss ? 0 : wet ? 165 : 190,
    loss,
  })
  // Keep active territories even when the illustrated journal fills up.
  if (t.length > 28) {
    let i = t.length - 1
    while (i > 0 && t[i].remaining) i--
    t.splice(i > 0 ? i : t.length - 1, 1)
  }
}
export function injury(s: Savanna, b: Animal, amount: number, enemy?: Animal, lane?: number) {
  if (!member(b) || (amount < 6 && b.hp > 0)) return
  const wet = !!s.delta?.inside
  const fatal = b.hp <= 0
  b.wound = Math.min(95, (b.wound || 0) + Math.max(13, amount * 1.58))
  b.scar = Math.min(99, (b.scar || 0) + 1)
  if (enemy) enemy.grudge = b.id
  if (wet && lane !== undefined) jaw(s.delta!, lane).victim = b.id
  const foe = enemy ? nameOf(enemy) : lane !== undefined ? jawName(lane, s.delta?.jaws?.[lane]) : '对手'
  const place = zone(s)[nearbySite(s, b)].name
  const line = place + '附近，' + b.name + (fatal ? '倒在了' : '受伤于') + foe + '的扑击。'
  if (fatal) track(s, b, enemy?.kind ?? 'croc', b.name, true)
  lineageEvent(s, b, 'guard', line, undefined, wet ? -1 : undefined)
  const witness = child(s) === b ? s.animals[0] : child(s)
  if (witness && dist(witness, b) < 22) lineageEvent(s, witness, 'guard', line, b, wet ? -1 : undefined)
  if (fatal) addLog(s, line)
}
function victory(s: Savanna, at: Point, kind: Animal['kind'], name: string, helper?: Animal, lane?: number) {
  const wet = !!s.delta?.inside,
    b = book(s),
    p = s.animals[0],
    k = child(s)
  b.wins++
  track(s, at, kind, name, false, lane)
  const event = b.tracks[0]
  const line = siteOf(s, event) + ' · ' + p.name + (helper ? '与' + helper.name : '') + '击杀了' + name
  if (wet) {
    const d = s.delta!
    d.notes.unshift('第 ' + s.generation + ' 代 · ' + line)
    d.notes.length = Math.min(d.notes.length, 36)
    d.cooldown = Math.max(d.cooldown, 15)
    d.strike = undefined
  } else {
    const water = basin(s, at)
    if (water) water.pressure = meter(water.pressure - 17)
  }
  fx(s, at, 'down', 1.3)
  lineageEvent(s, p, 'guard', line, helper, wet ? -1 : event.site)
  if (k && dist(k, p) < 16) {
    lineageEvent(s, k, 'guard', line + '，我记得它扑来的方向。', p, wet ? -1 : event.site)
    k.bond = meter(k.bond + 6)
    if (k.memory) k.memory.defended = true
    if (k.age >= 0.42 && k.bond >= 48 && !k.veteran) {
      k.veteran = true
      lineageEvent(s, k, 'guard', '学会侧击。避开正面，接班后近身搏斗伤害增加 7。', p, wet ? -1 : event.site)
      addLog(s, k.name + '学会侧击 · 接班后搏斗伤害 +7')
    }
  }
  if (helper && helper !== k) lineageEvent(s, helper, 'guard', line, p, wet ? -1 : event.site)
  say(s, line + ' · ' + (wet ? '这条水道暂时安全，仍要留意附近的气泡' : '野群会回来，草场也会吃紧'), true)
}
export function impactEnemy(s: Savanna, h: Animal, n: number, helper?: Animal) {
  if (h.hp <= 0 || h.id === s.eco?.enemy) return false
  h.hp = meter(h.hp - n)
  if (h.hp > 0) return false
  if (s.pride?.raid === h.id) s.pride.raid = 0
  if (s.enemy === h.id) s.enemy = 0
  for (const a of s.animals) if (a.target === h.id) a.target = 0
  victory(s, h, h.kind, nameOf(h), helper)
  return true
}
export function fever(a: Animal) {
  return (a.exposure || 0) >= 18
}
export function hurtFactor(a: Animal) {
  return fever(a) ? 0.64 : a.wound ? (a.wound > 43 ? 0.71 : 0.86) : 1
}
export function attack(s: Savanna) {
  const b = book(s),
    p = s.animals[0],
    r = opponent(s)
  if (b.cooldown > 0 || b.swing || p.action === 'pounce' || p.action === 'charge') return
  if (!r || r.distance > 8.5) return say(s, '靠近猎手到 8 米内 · 先看它扑向谁')
  if (s.stamina < 19) return say(s, '先恢复到 19 体力，再迎战')
  if (!s.delta?.inside && s.pride?.team && s.pride.team.phase !== 'idle') return say(s, '先召回出猎的家人')
  if (!s.delta?.inside && dist(walkable(p, r), r) > 2) return say(s, '树石挡住了去路 · 换一侧接近')
  b.cooldown = 1.65
  b.swing = { id: r.id, left: 0.43, to: { x: r.x, z: r.z }, wet: !!s.delta?.inside }
  s.stamina -= 19
  s.destination = undefined
  p.yaw = facing(p, r)
  p.action = s.pride ? 'pounce' : 'charge'
  p.timer = 0.43
  fx(s, p, s.delta?.inside ? 'splash' : 'dust', 0.67)
}
export function swing(s: Savanna, dt: number) {
  const b = s.battle,
    w = b?.swing
  if (!b || !w) return false
  const p = s.animals[0],
    d = s.delta
  if (w.wet !== !!d?.inside) {
    delete b.swing
    return false
  }
  const h = w.wet ? undefined : s.animals.find((a) => a.role === 'hunter' && a.id === w.id && a.hp > 0)
  const at = d?.inside ? stalker(d, w.id) : h
  w.left -= dt
  if (at && w.left > 0.24) {
    w.to = { x: at.x, z: at.z }
    p.yaw = facing(p, at)
  }
  if (w.wet) {
    const step = Math.min(21 * dt, Math.max(0, dist(p, w.to) - 1.92))
    Object.assign(p, bound(radial(p, p.yaw, step)))
    p.speed = step / dt
  } else approach(p, w.to, 22, dt, 1.92)
  if (w.left > 0) return true
  delete b.swing
  p.action = 'idle'
  p.target = 0
  p.speed = p.timer = 0
  if (!at || dist(p, at) > 3.25) {
    say(s, '扑空了 · 等它冲过头再反击')
    return true
  }
  const j = d?.inside ? jaw(d, w.id) : undefined
  const open = h ? h.action === 'stun' || (h.action === 'flee' && h.cd > 9) : !!j?.stun
  const helper = b.mode === 'flank' ? readyAlly(s, at) : undefined
  const power = (s.pride ? 56 : 43) + (open ? 15 : 0) + (helper ? (helper.kind === 'buffalo' ? 32 : 22) : 0)
  const damage = Math.round((power + (p.veteran ? 7 : 0)) * hurtFactor(p))
  if (helper) {
    helper.yaw = facing(helper, at)
    helper.bond = meter(helper.bond + 4)
    fx(s, helper, 'shield', 0.87)
  }
  const incoming = open ? 0 : h?.kind === 'hyena' ? 14 : h?.kind === 'lion' ? 22 : 28
  if (incoming) retaliate(s, incoming, h, w.wet ? w.id : undefined)
  fx(s, at, 'hit', 0.65)
  if (!p.hp) return true
  s.defended++
  if (h) {
    if (impactEnemy(s, h, damage, helper)) return true
    if (s.pride?.raid === h.id) s.pride.raid = 0
    h.action = 'stun'
    h.timer = 2.75
    h.speed = 0
    h.target = 0
    h.cd = 14
  } else if (j && d) {
    j.hp = meter(j.hp - damage)
    j.stun = 3.6
    j.at = { x: at.x, z: at.z }
    d.strike = undefined
    d.cooldown = 12
    if (!j.hp) {
      j.gone = 165
      j.stun = 0
      victory(s, at, 'croc', jawName(w.id, j), helper, w.id)
      return true
    }
  }
  say(
    s,
    (helper ? helper.name + '夹击 · ' : '') +
      '命中 −' +
      damage +
      ' · ' +
      (incoming ? '负伤，留意体力' : '对手失衡，追击或撤离'),
    true
  )
  return true
}

function retaliate(s: Savanna, n: number, h?: Animal, lane?: number) {
  const p = s.animals[0]
  const a = screen(s, p, n, h, lane)
  const damage = Math.round(a * ((s.delta?.inside ? s.delta.tight : s.formation === 'guard') ? 0.75 : 1))
  p.hp = meter(p.hp - damage)
  injury(s, p, damage, h, lane)
  fx(s, p, 'hit', 0.44)
}
export function screen(s: Savanna, target: Animal, n: number, enemy?: Animal, lane?: number) {
  if (s.battle?.mode === 'flank') return n
  const guard = nearest(
    target,
    s.animals,
    (a) =>
      a.rescued !== false &&
      a !== target &&
      a !== s.animals[0] &&
      member(a) &&
      a.role !== 'young' &&
      a.hp > 44 &&
      !a.wound &&
      !a.bundle,
    6
  )
  if (!guard) return n
  const cost = Math.round(n * 0.51)
  guard.hp = meter(guard.hp - cost)
  injury(s, guard, cost, enemy, lane)
  book(s).rescues++
  fx(s, guard, 'shield', 1.1)
  const line = guard.name + '替' + target.name + '挡了一击。'
  lineageEvent(s, target, 'guard', line, guard, s.delta?.inside ? -1 : undefined)
  lineageEvent(s, guard, 'guard', line, target, s.delta?.inside ? -1 : undefined)
  addLog(s, line)
  return n - cost
}
export function fieldOrder(s: Savanna, key: string) {
  if (s.status !== 'playing') return
  if (key === 'fight') return attack(s)
  const b = book(s)
  if (key === 'stance') {
    b.mode = b.mode === 'cover' ? 'flank' : 'cover'
    say(s, b.mode === 'cover' ? '护幼 · 成年家人接应，替伤者分担扑击' : '夹击 · 健壮家人绕到侧翼，合力出击')
    return
  }
  if (key !== 'tend') return
  const p = s.animals[0]
  const a = casualty(s)
  if (!a) return say(s, '没有需要照料的伤口')
  if (b.rest || b.swing || s.danger > 0.13 || (s.delta?.inside && s.delta.strike))
    return say(s, '先脱离危险再疗伤')
  if (dist(p, a) > 8) return say(s, '先靠近' + a.name + ' · 8 米内照料')
  if (s.food < 8 || s.water < 7) return say(s, '疗伤需要 8 饱食和 7 水分')
  s.food -= 8
  s.water -= 7
  b.rest = 12
  const nurse = nearest(a, herd(s), (v) => v !== a && v.hp > 40 && !v.wound, 8)
  a.hp = meter(a.hp + (nurse ? 23 : 15))
  delete a.exposure
  a.wound = Math.max(0, (a.wound || 0) - (nurse ? 54 : 34))
  fx(s, a, 'heart', 1.3)
  const line =
    (nurse ? nurse.name + '帮' + a.name + '清理了伤口' : a.name + '停下来舔舐伤口') +
    (a.wound ? ' · 仍需静养' : ' · 行动恢复')
  if (nurse) {
    nurse.bond = meter(nurse.bond + 4)
    lineageEvent(s, nurse, 'guard', line, a, s.delta?.inside ? -1 : undefined)
    lineageEvent(s, a, 'guard', line, nurse, s.delta?.inside ? -1 : undefined)
    nurse.action = 'nuzzle'
    nurse.timer = 1.3
  }
  say(s, line, true)
}
export function casualty(s: Savanna) {
  let worst: Animal | undefined
  for (const a of s.animals) if (member(a) && a.wound && a.hp > 0 && (!worst || a.hp < worst.hp)) worst = a
  return worst
}
export function familyMove(s: Savanna, a: Animal, dt: number) {
  const p = s.animals[0]
  if (
    (!s.delta?.inside && a.duty === 'watch' && s.battle?.mode !== 'flank') ||
    // During a theft, the pride's existing guard and den assignments
    // take precedence. The thief is trying to grab meat, not the cub.
    (!s.delta?.inside && s.pride && (s.pride.meat || !s.pride.follow) && s.battle?.mode !== 'flank') ||
    (!s.battle &&
      !s.delta?.inside &&
      !s.animals.some(
        (h) =>
          h.id === s.enemy &&
          (h.action === 'warn' || h.action === 'pounce') &&
          s.animals.some((b) => b.id === h.target && member(b))
      )) ||
    s.eco?.enemy ||
    (s.pride?.raid && s.pride.team?.role === 'guard' && !s.delta?.inside)
  )
    return false
  if (
    !member(a) ||
    a === p ||
    a.bundle ||
    a.action === 'pounce' ||
    (a.timer > 0 && a.action === 'graze') ||
    (s.pride?.team?.phase && s.pride.team.phase !== 'idle')
  )
    return false
  const target = opponent(s)
  if (!target || dist(a, p) > 16 || s.eco?.chase || s.eco?.saga?.field || (s.delta?.inside && s.delta.swim))
    return false
  const flank = s.battle?.mode === 'flank'
  const attack = flank && a === readyAlly(s, target)
  const angle = facing(p, target)
  const to = attack
    ? radial(target, angle + 1.9, 1.8)
    : a.role === 'young' || a.wound
      ? radial(p, angle + Math.PI, 3.4)
      : radial(p, angle + (a.id % 2 ? 0.58 : -0.58), 2.2)
  if (s.delta?.inside) bound(to)
  if (dist(a, to) > 1.55) {
    a.action = 'run'
    if (s.delta?.inside) {
      a.yaw = facing(a, to)
      a.speed = 8 * hurtFactor(a)
      Object.assign(a, bound(radial(a, a.yaw, Math.min(dist(a, to), a.speed * dt))))
    } else approach(a, to, 8 * hurtFactor(a), dt, 0.9)
  } else {
    a.action = 'guard'
    a.speed = 0
    a.yaw = facing(a, target)
  }
  return true
}
export function battleTick(s: Savanna, dt: number) {
  const b = s.battle,
    d = s.delta,
    wet = !!d?.inside,
    p = s.animals[0]
  if (d?.inside && d.jaws) {
    d.jaws.forEach((j, i) => {
      if (j.stun) j.stun = Math.max(0, j.stun - dt)
      if (j.gone) {
        j.gone = Math.max(0.01, j.gone - dt)
        if (j.gone <= 0.01 && dist(p, patrol(d, i)) > 18) {
          d.jaws![i] = { hp: 100, gone: 0, stun: 0, at: patrol(d, i), succession: (j.succession || 0) + 1 }
          addLog(s, '河湾又浮出陌生的背脊。一条新鳄鱼占据了水道。')
        }
      }
    })
  }
  for (const a of s.animals)
    if (a.wound && member(a) && a.hp > 0) {
      const quiet = s.protected && dist(a, p) < 12 && !s.danger
      const aid = quiet && s.food > 15 && s.water > 15
      // Untreated wounds can turn feverish. Reaching a stocked refuge or
      // cleaning the wound in time prevents the extra drain on water.
      const ill = fever(a)
      const soaked = wet ? depth(d!, a) > 0.34 : deep(a)
      if (aid) a.exposure = Math.max(0, (a.exposure || 0) - dt * 2)
      else if (a.wound > 12) a.exposure = Math.min(25, (a.exposure || 0) + dt * (soaked ? 2 : 1))
      if (!ill && fever(a)) {
        const msg = a.name + '伤口发炎 · 耗水加快，按 I 清创或回巢静养'
        say(s, msg, true)
        lineageEvent(
          s,
          a,
          'care',
          msg.split(' · ')[0] + '，还得找到干燥的地方休养。',
          undefined,
          wet ? -1 : undefined
        )
      }
      if (fever(a)) s.water = meter(s.water - dt * 0.31)
      a.wound = Math.max(0, a.wound - dt * (aid ? 2.8 : fever(a) ? 0.29 : a.speed > 7 ? 0.22 : 0.67))
      if (!a.wound) delete a.exposure
      if (aid) a.hp = meter(a.hp + dt * 0.55)
      if (!a.wound) say(s, a.name + '的伤口愈合了 · 恢复正常速度')
    }
  if (!b) return
  b.rest = Math.max(0, b.rest - dt)
  b.cooldown = Math.max(0, b.cooldown - dt)
  for (const t of b.tracks) {
    if (!t.remaining || t.wet !== wet) continue
    t.remaining = wet && t.lane !== undefined ? d?.jaws?.[t.lane]?.gone || 0 : Math.max(0, t.remaining - dt)
    if (wet) continue
    if (t.remaining > 0) {
      // Browsers return to a safe feeding ground, increasing grazing pressure.
      const q = basin(s, t)
      if (q && t.kind !== 'croc' && Math.floor(s.t) !== Math.floor(s.t - dt)) {
        const n = s.animals.filter((a) => a.role === 'wild' && a.kind !== 'egret' && dist(t, a) < 26).length
        q.pressure = meter(q.pressure + Math.min(7, n) * 0.062)
        for (const site of s.sites)
          if (site.kind === 'grass' && dist(site, t) < 28 && site.stock > 0)
            site.stock = Math.max(0, site.stock - n * 0.08)
      }
    } else {
      if (dist(t, p) < 32 || s.animals.length >= 100 || (!canRepopulate(s, t) && t.kind !== 'croc')) {
        t.remaining = 18
        continue
      }
      const q = spawn(
        s,
        t.kind,
        'hunter',
        t.x,
        t.z,
        t.kind === 'croc' ? '断鳞' : t.kind === 'lion' ? '灰鬃' : '斑耳'
      )
      q.cd = 6
      addLog(s, siteOf(s, t) + ' · 新的' + species[q.kind].name + '进入了空出的猎场')
    }
  }
}
