import { child, dist, type Savanna, type Site } from './model'
import { basin } from './ecology'
import { lineageEvent } from './lineage'
import { stopAt } from './territory'
import { addLog, fx, onSite, say } from './range'

// Alternate dens are chosen by the last expedition, not by cursor position.
// Committing to a journey spends nothing until the family actually reaches it.
function reason(s: Savanna, d: Site) {
  const e = s.eco!,
    l = s.pride,
    k = child(s)
  if (!k || k.hp <= 0) return '等孩子回到身边'
  if (e.saga?.mentor || e.chase || e.enemy || s.enemy) return '先结束当前行动'
  if (l?.meat || l?.raid || (l?.team && l.team.phase !== 'idle')) return '先结束狩猎并安顿食物'
  if (l && !l.follow) return '先叫幼狮跟上'
  if (s.fires.some((f) => f.r > 0 && dist(f, d) < 10 + f.r)) return '新巢附近有火，等火势过去'
  if (l ? e.stock < 1 : s.hay < 2) return l ? '巢中至少留一份存粮' : '至少备好两份干草'
  return ''
}
export function denOptions(s: Savanna) {
  const e = s.eco,
    b = e?.saga,
    d = s.sites[s.home]
  if (!e || !b?.arc?.terrain || !d || e.step !== 3 || b.resettled || s.status !== 'playing' || !child(s))
    return
  const origin = stopAt(s, 2)!
  const last = b.records[0]
  const family = last.outcome === 'haven' || last.outcome === 'kin'
  const river = last.outcome === 'spring'
  function suitability(site: Site) {
    const r = basin(s, site)!
    const nearKin = s.lineage?.members.some(
      (k) => k.aid && !k.aid.spent && k.aid.until >= s.generation && dist(s.sites[k.aid.site], site) < 36
    )
    return (
      (100 - r.wet) * (river ? 1 : 0.33) +
      r.pressure * 0.7 +
      r.burn * 1.4 +
      dist(origin, site) * 0.79 -
      (nearKin ? (family ? 48 : 18) : 0)
    )
  }
  const options = s.sites.filter((q) => q.kind === 'den' && q !== d)
  const next =
    options.find((q) => q.id === b.moving) ?? options.sort((a, b) => suitability(a) - suitability(b))[0]
  const water = basin(s, next)!
  const benefactor = s.lineage?.members.find(
    (k) => k.aid && !k.aid.spent && k.aid.until >= s.generation && dist(s.sites[k.aid.site], next) < 36
  )
  const why =
    (benefactor ? benefactor.name + '在附近留过补给。' : '') +
    s.sites[water.pond].name +
    '含水 ' +
    Math.round(water.wet) +
    '% · 水草压力 ' +
    Math.round(water.pressure)
  return {
    home: d,
    next,
    why,
    cost: (s.pride ? '存粮 −1' : '干草 −2') + '，到达后安家，后代从新巢出发',
    blocked: reason(s, next),
  }
}
export function setHomeward(s: Savanna, move: boolean) {
  const choice = denOptions(s)
  if (!choice || (move && choice.blocked)) return
  const dest = move ? choice.next : choice.home
  const b = s.eco!.saga!
  if (move) b.moving = dest.id
  else delete b.moving
  s.waypoint = { x: dest.x, z: dest.z, name: dest.name }
  say(s, move ? '前往' + dest.name + '安家 · 手记可改回原巢' : '回' + dest.name + '交班')
  return dest
}
export function arrive(s: Savanna) {
  const e = s.eco!,
    b = e.saga!
  if (b.moving === undefined || s.status !== 'playing') return
  const d = s.sites[b.moving],
    p = s.animals[0],
    k = child(s)
  if (!onSite(p, d, 1.6)) {
    if (!s.waypoint || s.waypoint.name !== d.name) {
      delete b.moving
      return
    }
    if (!s.destination && !s.road?.event?.onward && dist(p, d) > d.r + 2) {
      delete b.moving
      s.waypoint = undefined
      say(s, '已停下 · 留在原家园，手记可重新选址')
    }
    return
  }
  if (!k || dist(k, d) > 13) return
  const no = reason(s, d)
  delete b.moving
  s.waypoint = undefined
  if (no) {
    say(s, no + ' · 仍住在原巢')
    return
  }
  const old = s.sites[s.home]
  old.active = false
  d.active = true
  d.seen = true
  s.home = d.id
  if (s.pride) {
    e.stock--
    s.pride.atDen = true
  } else s.hay -= 2
  b.resettled = true
  b.records[0].den = d.id
  s.destination = undefined
  const message = '从' + old.name + '迁到' + d.name + '。'
  for (const a of [p, k]) lineageEvent(s, a, 'kin', message, a === p ? k : p, d.id)
  addLog(s, '第' + s.generation + '代 · ' + message)
  fx(s, d, 'birth', 2)
  say(s, '新家在' + d.name + ' · 满足条件后按 E 交班')
}
