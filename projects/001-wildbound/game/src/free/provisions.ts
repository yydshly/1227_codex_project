import { child, dist, member, riverHalf, riverX, type Animal, type Savanna, type Site } from './model'
import { addLog, deep, fx, meter, nearest, onSite, say } from './range'
import { learnFrom } from './learning'
import { impact } from './ecology'
import { kin, lineageEvent } from './lineage'

/** Short rests belong to the whole family, even if a player changes
 * assignments, toggles the setting, saves, or hands over the lead. */
export interface Provisions {
  enabled: boolean
  drink: number
  meal: number
  assisted: number
}

const waterRest = 22
const foodRest = 26
const fresh = (): Provisions => ({ enabled: true, drink: 0, meal: 0, assisted: 0 })
export function validProvisions(s: Savanna) {
  const v = s.provisions
  const clock = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max
  return (
    v === undefined ||
    !!(
      s.eco &&
      v &&
      typeof v.enabled === 'boolean' &&
      clock(v.drink, waterRest) &&
      clock(v.meal, foodRest) &&
      Number.isInteger(v.assisted) &&
      clock(v.assisted, 1e9)
    )
  )
}
export const provisionEnabled = (s: Savanna) => !!s.eco && s.generation > 1 && s.provisions?.enabled !== false
export function toggleProvisions(s: Savanna) {
  if (!s.eco || s.status !== 'playing') return
  const v = (s.provisions ??= fresh())
  v.enabled = !v.enabled
  say(
    s,
    v.enabled ? (s.generation === 1 ? '下一代会顺路补给' : '顺路补给已开启') : '顺路补给已关闭 · 原有分工不变'
  )
}
export function provisionNote(s: Savanna) {
  if (!s.eco) return ''
  if (s.provisions?.enabled === false) return '饮食由你安排，原有分工照常。'
  if (s.generation === 1) return '这一代先亲自照顾孩子，第二代起生效。'
  const count = s.provisions?.assisted
  const family = s.pride ? '回巢缺食时留一份存粮，独猎余肉可分食。' : '经过草甸顺路采食，饿急时留两份干草。'
  return (count ? '家族已补给 ' + count + ' 次。' : '同行口渴时就近饮水。') + family
}

function report(s: Savanna, water: boolean, line: string, actor: Animal = s.animals[0]) {
  const state = (s.provisions ??= fresh())
  if (water) state.drink = waterRest
  else state.meal = foodRest
  state.assisted++
  fx(s, actor, water ? 'splash' : s.pride ? 'heart' : 'grass', 1.2)
  // Don't displace a lesson, a relative's visit, or a challenge cue.
  if (s.until <= s.t && !s.alert && !s.road?.event) say(s, line, true)
  else addLog(s, line)
}

// On a successful hunt the whole first portion always belongs to the cub.
// A second portion in the field used to contribute nine points regardless
// of need. A hungry parent now gets a full share instead. No extra prey.
export function shareSurplus(s: Savanna, k: Animal) {
  if (!provisionEnabled(s) || s.food > 43) return false
  const amount = kin(s, k).trait === 'gentle' ? 22 : 18
  s.food = meter(s.food + amount)
  report(s, false, k.name + ' 把多猎到的一份让给了' + s.animals[0].name + ' · 饱食 +' + amount, k)
  return true
}

function helpAt(s: Savanna, p: Animal, family: Animal[], site: Site | undefined, water: boolean) {
  const skill = water ? 'water' : 'gather'
  const experienced = (a: Animal) => {
    const profile = kin(s, a)
    return (
      profile.lesson === skill ||
      (water ? profile.trait === 'keen' : profile.trait === 'patient') ||
      (site && profile.memories.some((m) => m.kind === skill && m.site === site.id))
    )
  }
  const guide = family.find(experienced) ?? p
  const source = site?.name ?? '河岸'
  const familiar = experienced(guide)
  const gain = water
    ? (s.eco!.springs.includes(site?.id ?? -1) ? 45 : 36) + (familiar ? 8 : 0)
    : 18 + (familiar ? 4 : 0)
  if (site && site.kind !== 'ford') site.stock -= water ? 4 : 12
  impact(s, p, water ? 'drink' : 'graze')
  if (water) {
    s.water = meter(s.water + gain)
    s.drinks++
  } else {
    s.food = meter(s.food + gain)
    s.meals++
  }
  const k = child(s)
  if (k && family.includes(k)) {
    // A real visit can teach a calf. Never replace its own hunting story
    // or an earlier field lesson with repeated passive memories.
    if (!s.pride) learnFrom(s, water ? 'drink' : 'graze')
    if (
      !kin(s, k).memories.some(
        (m) => m.gen === s.generation && ['hunt', 'guard', 'care', 'water', 'gather'].includes(m.kind)
      )
    ) {
      const who = guide === k ? p : guide
      lineageEvent(
        s,
        k,
        skill,
        '和' + who.name + '一起在' + source + (water ? '喝过水。' : '吃过嫩草。'),
        who,
        site?.id
      )
    }
  }
  report(
    s,
    water,
    (familiar ? guide.name + ' 领路 · ' : '顺路补给 · ') + source + (water ? ' 水分 +' : ' 饱食 +') + gain,
    guide
  )
}

export function provisionTick(s: Savanna, dt: number) {
  const e = s.eco,
    l = s.pride,
    p = s.animals[0],
    v = s.provisions
  if (!e || s.status !== 'playing') return
  if (v) {
    v.drink = Math.max(0, v.drink - dt)
    v.meal = Math.max(0, v.meal - dt)
  }
  if (!provisionEnabled(s)) return
  const thirsty = !v?.drink && s.water <= 52
  const hungry = !v?.meal && s.food <= (l ? 28 : 46)
  if (!thirsty && !hungry) return
  const scene = s.road?.event
  if (
    s.enemy ||
    e.enemy ||
    e.chase ||
    e.rush ||
    e.outing >= 0 ||
    e.saga?.mentor ||
    e.saga?.left ||
    (e.saga && e.saga.phase !== 'idle') ||
    (scene?.choice !== undefined && !scene.result) ||
    (e.story === 'seeds' && e.step % 2 === 1) ||
    p.cd > 0 ||
    p.timer > 0 ||
    p.hp <= 0 ||
    p.action === 'pounce' ||
    p.action === 'charge' ||
    l?.raid ||
    l?.serving ||
    l?.sneak ||
    (l?.team && l.team.phase !== 'idle') ||
    s.formation === 'guard' ||
    deep(p) ||
    s.fires.some((f) => f.r > 0 && dist(f, p) < f.r + 5)
  )
    return
  const family = s.animals.filter(
    (a) => a !== p && member(a) && a.hp > 0 && !a.bundle && !a.duty && dist(a, p) <= 9
  )
  if (!family.length) return
  if (l && hungry && !l.meat && !e.saga?.moving && onSite(p, s.sites[s.home], 1.8)) {
    // The nurse has first claim on the cub's meals. Always keep an
    // emergency/relocation portion, even for a fully fed family.
    const meals = l.team?.role === 'nurse' ? 3 - l.shared : 0
    if (e.stock > Math.max(1, meals) && l.shared > 0) {
      e.stock--
      s.food = meter(s.food + 32)
      report(s, false, '回巢补给 · 饱食 +32 · 存粮还剩 ' + e.stock + ' 份')
      return
    }
  }
  if (p.speed <= 0.5) return
  if (thirsty) {
    const river = Math.abs(p.x - riverX(p.z)) <= riverHalf(p.z) + 1
    const source = nearest(
      p,
      s.sites,
      (d) =>
        onSite(p, d) &&
        (d.kind === 'ford' ? river : (d.kind === 'pond' || (d.kind === 'well' && d.active)) && d.stock >= 10)
    )
    if (source || river) return helpAt(s, p, family, source, true)
  }
  if (l || !hungry || s.formation === 'forage' || s.animals.some((a) => a.duty === 'graze' || a.bundle))
    return
  const grass = nearest(p, s.sites, (d) => d.kind === 'grass' && onSite(p, d) && d.stock >= 34)
  if (grass) return helpAt(s, p, family, grass, false)
  if (s.food < 20 && s.hay > 2) {
    s.hay--
    s.food = meter(s.food + 24)
    report(s, false, '路上吃了一份干草 · 饱食 +24 · 还剩 ' + s.hay + ' 份')
  }
}
