import { injury, screen, familyMove, hurtFactor } from './combat'
import { restTogether } from './comfort'
import { littleGuide } from './nest'
import { chase, dodge } from './chase'
import { elephantGuard, leadOuting } from './generations'
import { species } from '../data'
import { clamp } from '../core/math'
import { herd, member, dist, facing, riverX, type Savanna, type Animal, type Kind } from './model'
import {
  danger,
  confine,
  nearest,
  onSite,
  fx,
  plus,
  spawn,
  roll,
  radial,
  deep,
  approach,
  walk,
  place,
  say,
  meter,
  addLog,
} from './range'
import { prideActor } from './pride'
import { guide, shield, learnFrom } from './learning'
import { openWell } from './life'
import { canRepopulate, impact, migrate } from './ecology'
import { formationForager, onWatch, takeHit, work } from './herdWork'

const groups: [Kind, number, number, number][] = [
  ['zebra', -5, 16, 4],
  ['gnu', 13, 4, 4],
  ['gazelle', 2, -9, 3],
  ['elephant', 14, 29, 2],
  ['giraffe', -23, -2, 2],
  ['buffalo', -28, 44, 3],
  ['elephant', -62, -48, 2],
  ['gnu', -51, -20, 4],
  ['zebra', -68, 20, 3],
  ['gazelle', -17, 61, 3],
  ['buffalo', 19, -58, 2],
  ['giraffe', 33, -71, 2],
  ['gnu', 63, 6, 3],
  ['gazelle', 65, 69, 3],
  ['zebra', 70, -50, 4],
  ['egret', -11, 10, 3],
  ['egret', 40, -26, 3],
  ['egret', 48, 26, 3],
  ['lion', -4, -3, 1],
  ['hyena', -50, 30, 1],
  ['lion', -57, -51, 1],
  ['hyena', 8, 84, 1],
  ['lion', 63, 34, 1],
  ['hyena', 68, -68, 1],
  ['croc', riverX(-10), -10, 1],
  ['croc', riverX(50), 50, 1],
]
const tags: Partial<Record<Kind, string[]>> = {
  elephant: ['长牙', '小丘', '岩石', '厚耳'],
  zebra: ['白袜', '墨线', '银耳', '小溪'],
  gnu: ['青禾', '乌木', '北风', '山岚'],
  buffalo: ['黑角', '岩背', '深涧'],
  giraffe: ['高枝', '月斑'],
  gazelle: ['风铃', '小跳', '飞叶'],
}
function join(s: Savanna, idx: number, n: number) {
  const [kind, x, z] = groups[idx]
  const hunter = species[kind].role === 'hunter' || kind === 'croc'
  const p = radial({ x, z }, n * 2.4, n ? 2.3 + roll(s) * 2 : 0)
  const names = tags[kind],
    tag = names?.[(idx === 3 ? n : idx === 6 ? n + 2 : n) % names.length] ?? species[kind].name
  const a = spawn(
    s,
    kind,
    hunter ? 'hunter' : 'wild',
    p.x,
    p.z,
    names && idx > 6 ? tag + '·' + (idx + 1) : tag,
    idx + 1
  )
  a.origin = { x: p.x, z: p.z }
  a.timer = 2 + roll(s) * 4
  if (hunter) a.cd = idx === 18 ? 10 : 3 + roll(s) * 6
  if (kind === 'zebra' && idx === 0) {
    a.yaw = -0.86
    a.action = 'graze'
    a.timer = 7 + n
  }
  if (kind === 'elephant') a.yaw = -0.3
  confine(a)
}
export function populate(s: Savanna) {
  groups.forEach((g, i) => {
    for (let j = 0; j < g[3]; j++) join(s, i, j)
  })
}
export function replenish(s: Savanna) {
  // Refill only distant herds. A hunted valley stays quiet until the family leaves.
  const candidates = groups
    .map((g, i) => ({ g, i }))
    .filter(
      ({ g: [k, x, z, n], i }) =>
        k !== 'egret' &&
        dist(s.animals[0], { x, z }) > 48 &&
        s.animals.filter((a) => a.role === 'wild' && a.group === i + 1).length < n &&
        species[k].role !== 'hunter' &&
        k !== 'croc' &&
        canRepopulate(s, { x, z })
    )
  const pick = candidates[Math.floor(roll(s) * candidates.length)]
  if (pick && s.animals.length < 94) join(s, pick.i, s.seq % 4)
}
const targetOf = (s: Savanna, a: Animal) => s.animals.find((b) => b.id === a.target)
const fireNear = (s: Savanna, a: Animal) => s.fires.find((f) => dist(a, f) < f.r + 4)
function dig(s: Savanna, a: Animal, dt: number, range: number) {
  if (a.kind !== 'elephant') return false
  const d = nearest(a, s.sites, (q) => q.kind === 'well' && !q.active, range)
  if (!d) {
    a.trust = 0
    return false
  }
  if (dist(a, d) > 2.8) {
    a.action = 'walk'
    approach(a, d, 3.1, dt, 2.4)
    a.trust = 0
  } else {
    a.action = 'dig'
    a.speed = 0
    a.trust += dt
    if (a.trust > 3.6) {
      openWell(s, d)
      a.trust = 0
    }
  }
  return true
}
function wild(s: Savanna, a: Animal, dt: number) {
  if (a.kind === 'egret') {
    const t = s.t * 0.37 + a.phase * 0.01 + a.id * 0.81
    const flight = plus(a.origin, 8.8 * Math.sin(t), 6 * Math.sin(2 * t))
    a.action = 'walk'
    approach(a, flight, 5.2, dt, 0, false)
    return
  }
  const enemy = nearest(
    a,
    s.animals,
    (b) => b.role === 'hunter' && b.cd <= 0 && (!s.pride || b.kind === 'croc'),
    a.kind === 'zebra' ? 18 : 12
  )
  const threat = enemy ?? fireNear(s, a)
  if (threat && a.kind !== 'elephant' && a.kind !== 'buffalo') {
    a.action = 'flee'
    a.timer = 1.7
    a.aim = radial(a, facing(threat, a) + Math.sin(a.id) * 0.54, 11)
  }
  if (a.action === 'flee' && a.timer > 0) {
    const tired = a.hp < 60 || (!s.pride && a.trust > 0)
    approach(a, a.aim, (a.kind === 'gazelle' ? 8.4 : 6.1) * (tired ? 0.68 : 1), dt)
    return
  }
  if (dig(s, a, dt, s.t > 30 ? 29 : 9)) return
  if (s.eco && s.t >= 30) return migrate(s, a, dt)
  if (a.timer <= 0) {
    const where = place(s, a, s.weather === 'drought' || roll(s) < 0.42 ? 'pond' : 'grass'),
      d = dist(a, where)
    if (dist(a, a.origin) > 23 || Math.max(Math.abs(a.z), Math.abs(a.x)) > 92) {
      a.aim = radial(a.origin, roll(s) * 6.28, 4)
      a.action = 'walk'
      a.timer = 12
    } else if (roll(s) < 0.48) {
      a.action =
        where.kind === 'pond' && d < where.r + 1 && where.stock >= 6
          ? 'drink'
          : roll(s) < 0.75
            ? 'graze'
            : 'watch'
      a.timer = 2 + roll(s) * 5
      if (onSite(a, where) && where.kind === 'grass') where.stock = Math.max(0, where.stock - 2)
    } else {
      a.aim =
        d < 21 && roll(s) < 0.55
          ? radial(where, roll(s) * 6.28, where.r * 0.92)
          : radial(a.origin, roll(s) * 6.28, 4 + roll(s) * 9)
      a.timer = 4 + roll(s) * 6
      a.action = 'walk'
    }
  }
  if (a.action === 'walk') {
    approach(a, a.aim, 1.45, dt)
    if (dist(a, a.aim) < 0.4) a.timer = 0
  } else a.speed = 0
}
function follow(s: Savanna, a: Animal, dt: number, i: number, n: number, forager?: Animal) {
  const p = s.animals[0],
    young = a.role === 'young'
  if (work(s, a, dt) || restTogether(s, a, dt)) return
  if (young && (littleGuide(s, a, dt) || guide(s, a, dt))) return
  const space = dist(a, p)
  if (a.mood <= 0 && dig(s, a, dt, Math.min(13, 20 - space))) return
  if (a.timer > 0 && (a.action === 'drink' || a.action === 'graze') && space < 7 && a.mood <= 0) {
    a.speed = 0
    return
  }
  if (a === forager) {
    const d = nearest(p, s.sites, (q) => q.kind === 'grass' && q.stock >= 8, 17)
    if (d) {
      if (!onSite(a, d)) {
        a.action = 'walk'
        approach(a, d, 4.7, dt)
        return
      }
      a.action = 'graze'
      a.speed = 0
      a.cd = 7
      a.timer = 2.2
      d.stock -= 8
      s.food = meter(s.food + 6)
      impact(s, d, 'graze')
      fx(s, a, 'grass')
      return
    }
  }
  const scared = young && !!s.enemy
  const close = young && (a.mood > 0 || scared || s.formation === 'guard')
  const angle = i * 2.39996
  const guard = s.formation === 'guard'
  const target = young
    ? radial(
        p,
        p.yaw + (close ? 1.94 : 2.26) + (p.speed < 0.2 && !scared ? Math.sin(s.t * 0.75) * 0.88 : 0),
        close ? 1.4 : 2.42 + 0.46 * Math.sin(s.t * 1.7)
      )
    : guard
      ? radial(p, ((i - 1) / Math.max(n - 2, 1)) * Math.PI * 2, 3.3 + n * 0.088)
      : radial(p, p.yaw + Math.PI + Math.sin(angle) * 1.44, 2.9 + Math.sqrt(i) * 1.45)
  const d = dist(a, target)
  if (d > 1.04 || p.speed > 0.2) {
    const v = Math.min(Math.max(3.9, p.speed * 0.99) + Math.max(0, d - 1.6) * 1.58, space > 15 ? 17 : 11.5)
    a.action = v > 6.1 ? 'run' : 'walk'
    approach(a, target, v * hurtFactor(a), dt, 0.47)
  } else {
    a.speed = 0
    const calm = Math.sin(s.t * 0.53 + a.id)
    a.action = guard
      ? 'guard'
      : young && a.mood > 0
        ? 'nuzzle'
        : scared
          ? 'watch'
          : calm < -0.36
            ? 'graze'
            : calm > 0.68
              ? 'watch'
              : 'idle'
    if (young && a.action === 'nuzzle') walk(a, facing(a, p), 0, dt)
    else if (guard) walk(a, facing(p, a), 0, dt)
  }
  if (young && space > 9 && space < 25 && a.mood > 0 && a.trust <= 0) {
    a.trust = 24
    say(s, a.name + ' 听见了你的声音', false, 'rescue')
  }
}
function hurt(s: Savanna, h: Animal, b: Animal) {
  const ally = member(b)
  let damage = ally ? (b.role === 'young' ? 39 : 30) : 58
  if (ally) {
    const guardian = nearest(b, s.animals, (a) => a.rescued === true && a.hp > 0, 12)
    if (guardian) {
      guardian.rescued = false
      guardian.action = 'guard'
      guardian.mood = 1.55
      fx(s, b, 'shield', 1.5)
      fx(s, guardian, 'heart', 1.8)
      const message =
        guardian === b ? guardian.name + ' 甩开了猎手' : guardian.name + ' 替' + b.name + '挡下了扑击'
      say(s, '曾经救过的' + message, true)
      s.defended++
      return
    }
    if (dodge(s, b) || (!s.pride && shield(s, b)) || elephantGuard(s, b)) return
    if (!s.pride && takeHit(s, b, h)) {
      learnFrom(s, 'guard')
      return
    }
    const close = dist(b, s.animals[0]) < 10
    const back = nearest(b, s.animals, (a) => member(a) && a.kind === 'buffalo', 10)
    if (close && s.formation === 'guard') damage *= 0.42
    if (back) damage *= 0.6
    if (s.protected && close) damage *= 0.55
    if (b.role === 'young') b.bond = meter(b.bond - 5)
    damage = screen(s, b, damage, h)
    const dropped = b.bundle
    delete b.bundle
    say(
      s,
      species[h.kind].name +
        ' 扑中' +
        b.name +
        ' · 生命 −' +
        Math.round(damage) +
        (dropped ? ' · 草束散落' : ''),
      true
    )
  }
  b.hp = meter(b.hp - Math.round(damage))
  if (ally) injury(s, b, Math.round(damage), h)
  fx(s, b, 'hit')
  if (ally && !s.pride && s.formation === 'guard' && dist(b, s.animals[0]) < 10) learnFrom(s, 'guard')
}
function hunter(s: Savanna, a: Animal, dt: number) {
  const p = s.animals[0]
  const croc = a.kind === 'croc'
  let target = targetOf(s, a)
  const hiding = (b: Animal) => member(b) && dist(p, b) < 10 && (s.hidden || s.protected || s.t < 10)
  const reachable = (b: Animal) => !croc || (deep(b) && Math.abs(a.origin.z - b.z) < 22)
  if (a.action === 'stun' && a.timer > 0) {
    a.speed = 0
    return
  }
  if (a.action === 'pounce') {
    approach(a, a.aim, 16.5, dt, 0, false)
    const hit = nearest(
      a,
      s.animals,
      (b) => b.role !== 'hunter' && b.kind !== 'egret' && b.kind !== 'elephant' && reachable(b),
      1.83
    )
    if (hit) hurt(s, a, hit)
    if (hit || a.timer <= 0 || dist(a, a.aim) < 0.38) {
      a.action = 'flee'
      a.cd = hit ? 10 : 7
      a.target = 0
    }
    return
  }
  if (a.action === 'warn') {
    a.speed = 0
    if (a.timer <= 0) {
      a.action = 'pounce'
      a.timer = 0.76
      fx(s, a, 'dust')
    }
    return
  }
  if (a.cd > 0) {
    const fleeing = a.action === 'stun' || a.action === 'flee'
    if (fleeing && a.action === 'stun') {
      a.action = 'flee'
      a.target = 0
    }
    if (fleeing && dist(a, p) < 17 && !croc) {
      approach(a, radial(a, facing(p, a), 7), 6.1, dt)
      return
    }
    a.action = dist(a, a.origin) > 2 ? 'walk' : 'rest'
    if (a.action === 'walk') approach(a, a.origin, 2.1, dt)
    else a.speed = 0
    return
  }
  // The lion above Amber Pool initially stalks an exposed zebra.
  // Moving nearer, recruiting it, or breaking cover can change the outcome.
  if (a.kind === 'lion' && onSite(a.origin, s.sites[0], 9) && !target && s.t < 11) {
    target = nearest(a, s.animals, (b) => b.kind === 'zebra' && b.role === 'wild', 27)
    if (target) {
      target.trust = 6
      a.target = target.id
    }
  }
  if (!target || hiding(target) || !reachable(target) || dist(a, target) > 29 || target.hp <= 0) {
    target = undefined
    let score = croc ? 17 : a.kind === 'lion' ? 20 : 16
    for (const b of s.animals) {
      if (
        b.role === 'hunter' ||
        b.kind === 'egret' ||
        b.kind === 'elephant' ||
        b.kind === 'buffalo' ||
        !reachable(b) ||
        hiding(b)
      )
        continue
      const based = member(b)
      const rank =
        dist(a, b) -
        (a.grudge === b.id ? 3 : 0) -
        (based ? (b.role === 'young' ? 5 : 2) : 0) +
        (b.kind === 'gazelle' ? 1 : 0)
      if (rank < score) {
        score = rank
        target = b
      }
    }
    a.target = target?.id ?? 0
  }
  if (!target) {
    if (a.timer <= 0 || a.action === 'stalk') {
      a.action = 'walk'
      a.timer = 4 + roll(s) * 5
      if (croc) {
        const z = a.origin.z + 9 * Math.sin(s.t * 0.16)
        a.aim = { x: riverX(z), z }
      } else a.aim = radial(a.origin, roll(s) * 6.28, roll(s) * 11 + 4)
    }
    approach(a, a.aim, 1.85, dt)
    if (dist(a, a.aim) < 0.3) a.action = 'watch'
    return
  }
  const d = dist(target, a)
  // Avoid indefinite pursuits of swift grazers.
  if (a.action === 'stalk' && a.mood <= 0) {
    a.action = 'watch'
    a.cd = 4
    a.target = 0
    return
  }
  if (a.action !== 'stalk') a.mood = 8
  if (d <= 7.7) {
    a.action = 'warn'
    a.speed = 0
    const sentry =
      member(target) && !s.pride ? s.animals.find((b) => onWatch(s, b) && dist(b, target) < 13) : undefined
    a.timer = sentry ? 2.2 : member(target) ? 1.52 : 1.07
    if (sentry) {
      fx(s, sentry, 'call', 1.5)
      if (s.t >= s.until) say(s, sentry.name + ' 发出警报 · 保护' + target.name)
    }
    a.yaw = facing(a, target)
    a.aim = radial(a, a.yaw, d + 1.45)
    fx(s, a, 'warn', a.timer)
  } else {
    a.action = 'stalk'
    const gait = a.hp < 45 ? 0.77 : 1
    approach(a, target, (croc ? 6.4 : a.kind === 'hyena' ? 7 : 7.2) * gait, dt, 0, !croc)
  }
}
export function wildlife(s: Savanna, dt: number) {
  const group = herd(s),
    p = group[0]
  const vision = group.some((a) => a.kind === 'giraffe') ? 41 : 24
  const alarm = group.some((a) => onWatch(s, a)) ? 41 : group.some((a) => a.kind === 'zebra') ? 35 : 21
  const forager = formationForager(s, group)
  const know = nearest(
    p,
    s.animals,
    (a) => a.hp > 0 && danger(a) && a.target > 0 && member(targetOf(s, a) ?? a) && a.role === 'hunter',
    32
  )
  const enemy =
    know ??
    nearest(
      p,
      s.animals,
      (a) =>
        a.role === 'hunter' &&
        a.hp > 0 &&
        a.cd <= 0 &&
        (!s.pride || a.id === s.pride.raid || (a.kind === 'croc' && deep(p))),
      alarm
    )
  if (enemy && !s.enemy) fx(s, enemy, 'warn')
  s.enemy = enemy?.id ?? 0
  s.danger = enemy ? clamp(1 - dist(enemy, p) / 36, 0.15, 1) : 0
  for (const a of s.animals) {
    if (dist(a, p) < vision && !s.seen.includes(a.kind)) s.seen.push(a.kind)
    if (a === p || a.id === s.eco?.escort || a.id === s.eco?.enemy || a.id === s.eco?.mother) continue
    if (a.role === 'young' && s.eco?.saga?.field?.kind === 'shelter') {
      // Keep the child behind the moving windbreak instead of chasing its
      // parent around the circle. Ordinary collision and damage still apply.
      const cover = s.eco.saga.field.at
      if (dist(a, cover) > 0.5) {
        a.action = 'walk'
        approach(a, cover, 4, dt)
      } else {
        a.action = 'rest'
        walk(a, facing(a, p), 0, dt)
      }
      continue
    }
    if (a.hp <= 0 && a.role === 'hunter') continue
    if (a.role === 'hunter' && a.action === 'stun' && a.timer > 0) {
      a.speed = 0
      continue
    }
    if ((s.battle || s.enemy) && member(a) && familyMove(s, a, dt)) continue
    if (chase(s, a, dt) || leadOuting(s, a, dt)) continue
    if (s.pride && prideActor(s, a, dt)) continue
    if (!s.pride && a.role === 'wild' && a.kind !== 'elephant') a.trust = Math.max(0, a.trust - dt)
    if (a.role === 'hunter') hunter(s, a, dt)
    else if (a.role === 'wild') wild(s, a, dt)
    else follow(s, a, dt, group.indexOf(a), group.length, forager)
  }
  for (const d of s.sites)
    if (!d.seen && dist(p, d) < vision * 0.64 + d.r) {
      d.seen = true
      if (s.t > 2 && ['den', 'rock', 'ford', 'well'].includes(d.kind)) addLog(s, '发现' + d.name)
    }
}
