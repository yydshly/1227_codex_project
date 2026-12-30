import { child, dist, member, type Animal, type Kind, type Savanna, type Site } from './model'
import { addLog, fx, meter, nearest, onSite, say } from './range'

export const traits = {
  bold: '果敢',
  gentle: '温厚',
  keen: '敏锐',
  patient: '耐心',
  swift: '轻捷',
  steady: '沉着',
} as const
export const paths = { home: '照料幼辈', trail: '开辟食路', guard: '守望林地', water: '寻找水脉' } as const
export type Trait = keyof typeof traits
export type KinPath = keyof typeof paths
const kinds = ['hunt', 'care', 'guard', 'water', 'fire', 'gather', 'journey', 'loss', 'kin'] as const
export type MemoryKind = (typeof kinds)[number]
type Moment = { gen: number; kind: MemoryKind; text: string; site: number; peer: number }
export interface Kin {
  id: number
  name: string
  kind: Kind
  born: number
  parent: number
  trait: Trait
  path: KinPath
  memories: Moment[]
  leader?: number
  pledged?: true
  // One formative experience persists even after childhood memories leave the visible journal.
  lesson?: 'hunt' | 'guard' | 'care' | 'water' | 'gather'
  left: number
  fate: string
  aid?: { site: number; until: number; spent?: number }
}
export interface Lineage {
  members: Kin[]
  generation: number
}
const maxFamily = 80
const traitKeys = Object.keys(traits) as Trait[]
const roots: Record<Trait, KinPath> = {
  bold: 'guard',
  gentle: 'home',
  keen: 'water',
  patient: 'home',
  swift: 'trail',
  steady: 'guard',
}

function profile(id: number, name: string, kind: Kind, born: number, relatives: Kin[], seed: number): Kin {
  // No simulation RNG draws. Current family members have contrasting temperaments whenever possible.
  let h = Math.imul(born, 2654435761) ^ id ^ seed
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const options = traitKeys.filter((t) => !relatives.some((r) => !r.left && r.trait === t))
  const pool = options.length ? options : traitKeys
  const trait = pool[(h >>> 0) % pool.length]
  return { id, name, kind, born, parent: 0, trait, path: roots[trait], memories: [], left: 0, fate: '' }
}

function remember(k: Kin, gen: number, kind: MemoryKind, text: string, peer = 0, site = -1) {
  const a = k.memories
  // Feeding three times is still one story. Preserve distinct relationships and decisive acts.
  const old = a.findIndex(
    (m) => m.gen === gen && m.kind === kind && m.peer === peer && (kind !== 'journey' || m.text === text)
  )
  if (old >= 0) {
    if (a[old].text === text && a[old].site === site) return
    a.splice(old, 1)
  }
  a.unshift({ gen, kind, text: text.slice(0, 122), site, peer })
  if (a.length > 7) a.length = 7
}

function enroll(s: Savanna, l: Lineage, a: Animal) {
  let k = l.members.find((v) => v.id === a.id)
  if (!k) {
    const born = Math.max(1, s.generation - (a.role === 'leader' ? 1 : a.role === 'elder' ? 2 : 0))
    k = profile(a.id, a.name, a.kind, born, l.members, s.seed)
    if (a.role === 'young') k.parent = s.animals[0].id
    if (a.role === 'leader') k.leader = s.generation
    l.members.unshift(k)
    // Preserve active travellers, including former elders who rejoin the herd.
    if (l.members.length > maxFamily) {
      for (let i = l.members.length - 1; i > 0; --i) {
        const q = l.members[i]
        if (q.left && (!q.aid || q.aid.spent || q.aid.until < s.generation)) {
          l.members.splice(i, 1)
          break
        }
      }
    }
  } else {
    k.name = a.name
    if (k.left && member(a) && a.hp > 0) {
      k.left = 0
      k.fate = ''
      delete k.aid
      remember(k, s.generation, 'kin', '听到熟悉的呼唤，再次跟上了队伍。', s.animals[0].id)
    }
  }
  return k
}

// Old saves name each handover, but have no birth IDs for departed leaders.
// Negative keys never collide with the game's monotonically increasing animal IDs.
export function ensureLineage(s: Savanna): Lineage {
  if (s.lineage) return s.lineage
  const l: Lineage = (s.lineage = { members: [], generation: s.generation })
  for (const a of s.animals) if (member(a)) enroll(s, l, a)
  const p = s.animals[0]
  let next = l.members.find((k) => k.id === p.id)!
  for (const row of s.family) {
    const hit = /^第 (\d+) 代 · (.{1,22}?) → (.{1,22}?) · (.+)$/.exec(row)
    if (!hit) continue
    const g = Number(hit[1])
    if (g <= 0 || g >= s.generation || g !== next.leader! - 1) continue
    let elder = l.members.find(
      (k) => k.name === hit[2] && !k.leader && s.animals.some((a) => a.id === k.id && a.role === 'elder')
    )
    if (!elder) {
      elder = profile(-g, hit[2], p.kind, Math.max(1, g - 1), l.members, 0)
      elder.left = Math.min(s.generation, g + 2)
      elder.fate = '离队后的去向未记载。'
      l.members.push(elder)
    }
    elder.leader = g
    elder.born = Math.max(1, g - 1)
    remember(elder, g, 'kin', '把队伍交给了' + hit[3] + ' · ' + hit[4], next.id)
    next.parent = elder.id
    const r = s.eco?.saga?.records.find((v) => v.gen === g)
    if (r)
      remember(elder, g, 'journey', '与' + r.kid + '走过' + s.sites[r.place].name + '。', next.id, r.place)
    next = elder
  }
  const k = child(s)
  if (k) {
    remember(
      kin(s, k),
      s.generation,
      'kin',
      '跟着' + p.name + (s.delta?.inside ? '认识河岸与水纹。' : '认识这片草原。'),
      p.id,
      s.delta?.inside ? -1 : s.home
    )
    if (s.pride?.team?.proof) lineageEvent(s, k, 'hunt', '把独猎的收获带给' + p.name + '。', p)
  }
  return l
}

export function kin(s: Savanna, a: Animal): Kin {
  return enroll(s, ensureLineage(s), a)
}

export function lineageEvent(
  s: Savanna,
  a: Animal,
  kind: MemoryKind,
  text: string,
  peer?: Animal,
  site?: number
) {
  if (!member(a)) return
  const k = kin(s, a)
  const d = site ?? nearest(a, s.sites, () => true, 13)?.id ?? -1
  remember(k, s.generation, kind, text, peer?.id, s.sites[d] ? d : -1)
  if (!k.pledged && !k.left) {
    if (kind === 'guard' || kind === 'loss') k.path = 'guard'
    else if (kind === 'fire') k.path = 'water'
    else if (a.role === 'elder' || a.role === 'herd') {
      if (kind === 'care') k.path = 'home'
      if (kind === 'hunt' || kind === 'gather') k.path = 'trail'
    }
  }
}

export function promiseKin(s: Savanna, id: number, path: KinPath) {
  const k = ensureLineage(s).members.find((v) => v.id === id)
  if (!k || k.left) return
  k.pledged = true
  k.path = path
}

const lessons = {
  hunt: '记得幼时围猎，猎获多补 4 点饱食',
  guard: '记得当年的险情，驱敌恢复 8 点体力',
  care: '记得幼时的照料，照顾幼崽多疗伤 6 点',
  water: '记得幼时水路，饮水多补 8 点',
  gather: '记得幼时草味，采食多补 4 点饱食',
}
export function kinPerk(s: Savanna, a: Animal): string {
  const k = kin(s, a)
  const note = s.pride
    ? a.role === 'elder'
      ? {
          bold: '驱敌后少休息 6 秒',
          gentle: '照料间隔缩短 1 秒',
          keen: '提前 5 米发现抢食者',
          patient: '用存粮喂食多疗伤 8 点',
          swift: '合围跑得更快',
          steady: '护卫能在更远处震退鬣狗',
        }
      : a.role === 'young'
        ? {
            bold: '独猎可多跃 0.7 米',
            gentle: '带回猎物多为母亲疗伤 8 点',
            keen: '顺风时不易暴露',
            patient: '潜近时更难被猎物发现',
            swift: '追猎的脚步更快',
            steady: '独猎成功后少休息 5 秒',
          }
        : {
            bold: '低吼后短时间内扑击恢复更快',
            gentle: '喂食多为幼崽疗伤 8 点',
            keen: '嗅探多维持 2 秒',
            patient: '静伏时更难被猎物发现',
            swift: '扑击后少休息半秒',
            steady: '扑中猎物恢复 5 点体力',
          }
    : a.role === 'leader'
      ? {
          bold: '冲撞后少休息半秒',
          gentle: '安抚多疗伤 8 点',
          keen: '呼唤后少等 1 秒',
          patient: '安抚后少等 4 秒',
          swift: '采草后更快起身',
          steady: '挡住猎手恢复 5 点体力',
        }
      : {
          bold: a.role === 'young' ? '成年后警戒时更快迎敌' : '警戒时能更快挡到家人前面',
          gentle: '带回嫩草为领队疗伤 5 点',
          keen: '采草时手脚更快',
          patient: '采草后少休息 5 秒',
          swift: '往返草地时脚步更快',
          steady: '带回嫩草额外恢复 6 点体力',
        }
  return note[k.trait] + (a.role === 'leader' && k.lesson ? ' · ' + lessons[k.lesson] : '')
}

function haven(s: Savanna, k: Kin): Site {
  const home = s.sites[s.home]
  if (k.path === 'home' && home) return home
  const suitable = (d: Site) =>
    k.path === 'water'
      ? d.kind === 'ford' || (d.kind === 'well' && d.active) || d.kind === 'pond'
      : k.path === 'trail'
        ? d.kind === 'grass'
        : d.kind === 'grove'
  // Prefer somewhere the elder knows. If the old place no longer supports them,
  // choose a nearby patch that still has food or shade.
  const prior = k.memories.map((m) => s.sites[m.site]).find((d) => d && suitable(d) && d.stock > 10)
  const base = home ?? s.animals[0]
  return (
    prior ?? nearest(base, s.sites, (d) => suitable(d) && d.stock > 10) ?? nearest(base, s.sites, suitable)!
  )
}
const aidInfo = {
  trail: '饱食低于 70 时补 24',
  water: '水分低于 70 时补 25',
  guard: '生命不高于 88 的家人恢复 24 点',
  home: '带幼崽回来，饱食低于 70 时补 18，幼崽生命 +15',
}
export function kinAid(s: Savanna, k: Kin): string {
  const gift = k.aid
  if (!gift || gift.spent || gift.until < s.generation) return ''
  return s.sites[gift.site].name + ' · ' + aidInfo[k.path] + ' · 至第 ' + gift.until + ' 代'
}
export function retireKin(s: Savanna, a: Animal, gen = s.generation) {
  const k = kin(s, a)
  if (k.left) return
  k.left = gen
  const d = haven(s, k)
  const what = {
    home: '守在' + d.name + '附近，给回来过夜的幼辈留了一餐。',
    trail: s.pride ? '迁到' + d.name + '，教旁支在草丛里埋伏。' : '在' + d.name + '外重新聚起一支小群。',
    guard: '沿着' + d.name + '巡行，为后辈守下一处养伤的树荫。',
    water: '循着鸟群找到' + d.name + '，把下水的小径踩了出来。',
  }
  k.fate = (k.pledged ? '守着当年的约定，' : '') + what[k.path]
  k.aid = { site: d.id, until: gen + 2 }
  addLog(s, a.name + '离队了。' + k.fate)
}
export function loss(s: Savanna, a: Animal) {
  const k = kin(s, a)
  if (k.left) return
  const f = s.fires.some((v) => dist(a, v) < v.r + 1)
  const site = nearest(a, s.sites, () => true, 18)
  k.left = s.generation
  k.fate =
    (site ? '在' + site.name + '附近，' : '') +
    (f
      ? '没能穿过火线。'
      : s.water <= 0
        ? '倒在找水的路上。'
        : s.food <= 0 || (s.pride && a.role === 'young' && a.mood <= 0)
          ? '没能等到下一餐。'
          : '没能再站起来。')
  for (const b of s.animals)
    if (member(b) && b.hp > 0 && (b.role === 'leader' || dist(a, b) < 12)) {
      lineageEvent(s, b, 'loss', '失去了' + k.name + '。' + k.fate, a, site?.id)
    }
}
// Name later children for their birth season, without drawing from the simulation RNG.
export function seasonalName(s: Savanna) {
  const stems = { sun: '晴晓明金', rain: '雨晚青碧', drought: '白夏赤南', fire: '丹绯赤暮' }[s.weather]
  const ends = '沙岚羽石穗叶树芽云原风枝果花光星泉溪鹿月川松野露'
  const taken = new Set(s.lineage?.members.map((k) => k.name))
  for (let n = 0; n < stems.length * ends.length; n++) {
    const i = (s.births * 17 + s.seq + n * 13) % (stems.length * ends.length)
    const name = stems[i % stems.length] + ends[Math.floor(i / stems.length)]
    if (!taken.has(name)) return name
  }
  return '小禾'
}
export function handoffFamily(s: Savanna) {
  const l = ensureLineage(s)
  if (l.generation === s.generation) return
  const p = s.animals[0]
  const heir = kin(s, p)
  const prior = l.members.find((k) => k.leader === s.generation - 1)
  const year = s.generation - 1
  heir.leader = s.generation
  // The deed itself matters more than a passive skill. If the heir has more than
  // one story, the most recent one at the handover becomes its lifelong lesson.
  const learned = heir.memories.find((m) => m.gen === year && Object.hasOwn(lessons, m.kind))
  if (learned) heir.lesson = learned.kind as keyof typeof lessons
  if (prior && prior !== heir) {
    heir.parent = prior.id
    if (!prior.left) remember(prior, year, 'kin', '把队伍交给了' + heir.name + '。', heir.id, s.home)
    remember(heir, s.generation, 'kin', '接过了' + prior.name + '的队伍。', prior.id, s.home)
  }
  const kid = child(s)
  if (kid)
    lineageEvent(
      s,
      kid,
      'kin',
      '跟着' + p.name + (s.delta?.inside ? '认识河岸与水纹。' : '认识这片草原。'),
      p,
      s.delta?.inside ? -1 : s.home
    )
  l.generation = s.generation
}

function visit(s: Savanna, k: Kin) {
  const g = k.aid!
  const p = s.animals[0]
  const d = s.sites[g.site]
  if (g.spent || s.generation > g.until || !onSite(p, d, 1.5)) return false
  const kid = child(s)
  let effect = ''
  if (k.path === 'guard') {
    const injured = s.animals.filter((a) => member(a) && a.hp > 0 && a.hp <= 88 && onSite(a, d, 3))
    if (!injured.length) return false
    for (const b of injured) b.hp = meter(b.hp + 24)
    effect = '在树荫下养好了伤'
  } else if (k.path === 'water') {
    if (s.water >= 70) return false
    s.water = meter(s.water + 25)
    effect = '沿小径喝到水 · 水分 +25'
  } else {
    if (s.food >= 70 || (k.path === 'home' && (!kid || !onSite(kid, d, 5)))) return false
    s.food = meter(s.food + (k.path === 'home' ? 18 : 24))
    if (k.path === 'home' && kid) kid.hp = meter(kid.hp + 15)
    effect = k.path === 'home' ? '和幼崽分享存粮 · 饱食 +18' : '找到食物 · 饱食 +24'
  }
  g.spent = s.generation
  remember(k, s.generation, 'kin', '留下的帮助传到了' + p.name + '这一代。', p.id, d.id)
  remember(
    kin(s, p),
    s.generation,
    'kin',
    '循着' + k.name + '的足迹，在' + d.name + effect + '。',
    k.id,
    d.id
  )
  fx(s, p, 'heart', 1.7)
  const line = k.name + '留下的帮助 · ' + effect
  if (s.t >= s.until) say(s, line, true)
  else addLog(s, line)
  return true
}

export function tickFamily(s: Savanna, dt: number) {
  if (s.status !== 'ended' && Math.floor(s.t * 2) === Math.floor((s.t - dt) * 2)) return
  const l = ensureLineage(s)
  for (const a of s.animals)
    if (member(a)) {
      if (a.hp <= 0) {
        loss(s, a)
        continue
      }
      const k = kin(s, a)
      if (s.weather === 'fire' && !k.memories.some((m) => m.kind === 'fire' && m.gen === s.generation)) {
        const hit = s.fires.some((f) => f.r > 0.5 && dist(a, f) < f.r + 2)
        const d = s.eco?.refuge.find((id) => onSite(a, s.sites[id]))
        if (hit || d !== undefined)
          lineageEvent(
            s,
            a,
            'fire',
            hit ? '亲眼见过火舌舔过脚边。' : '在' + s.sites[d!].name + '等火线过去。',
            undefined,
            d
          )
      }
    }
  if (s.status !== 'playing') return
  for (const k of l.members) if (k.aid && visit(s, k)) break
}

export function validLineage(s: Savanna): boolean {
  const l = s.lineage
  if (l === undefined) return true
  if (!l || !Array.isArray(l.members) || !l.members.length || l.members.length > maxFamily) return false
  const num = (x: number, min = 0, max = s.generation) => Number.isInteger(x) && x >= min && x <= max
  const id = (x: number) => num(x, -s.generation, s.seq)
  const site = (x: number) => num(x, -1, s.sites.length - 1)
  const text = (x: string, max = 122) =>
    typeof x === 'string' && x.length <= max && !/[<>&"'\u0000-\u001f]/.test(x)
  const ids = new Set()
  if (!num(l.generation, 1)) return false
  return l.members.every((k) => {
    if (!k || !id(k.id) || !k.id || ids.has(k.id) || !id(k.parent) || k.parent === k.id) return false
    ids.add(k.id)
    if (!num(k.born, 1) || !num(k.left) || !!k.left !== !!k.fate || !text(k.fate) || !text(k.name, 22))
      return false
    if (k.leader !== undefined && !num(k.leader, k.born)) return false
    if (k.pledged !== undefined && k.pledged !== true) return false
    if (k.lesson !== undefined && !Object.hasOwn(lessons, k.lesson)) return false
    if (!['lion', 'gnu', 'zebra', 'giraffe', 'buffalo', 'elephant', 'gazelle', 'egret'].includes(k.kind))
      return false
    if (!traitKeys.includes(k.trait) || typeof k.path !== 'string' || !Object.hasOwn(paths, k.path))
      return false
    if (!Array.isArray(k.memories) || k.memories.length > 7) return false
    const g = k.aid
    if (
      g !== undefined &&
      (!g ||
        !k.left ||
        !site(g.site) ||
        g.site < 0 ||
        g.until !== k.left + 2 ||
        (g.spent !== undefined && !num(g.spent, k.left, Math.min(g.until, s.generation))))
    )
      return false
    return k.memories.every(
      (m) => m && num(m.gen, 1) && kinds.includes(m.kind) && site(m.site) && id(m.peer) && text(m.text)
    )
  })
}
