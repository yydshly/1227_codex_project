import { realm, starters } from '../data'
import type { Realm } from '../data/types'
import type { RecordRun } from './model'

export const gifts = {
  none: ['初行', '平安带回幼崽，让它在下次迁徙中领队'],
  heart: ['守望', '出发时多一层护盾'],
  ear: ['和鸣', '呼唤的冷却缩短两秒'],
  step: ['远行', '出发时多八点生存资源'],
} as const
export type Gift = keyof typeof gifts
export type Family = { generation: number; leader: string; young: string; gift: Gift; childIndex: number }
export type Ancestor = Family & {
  world: Realm
  starter: string
  bond: number
  passed: boolean
  nextGift: Gift
  care: number
  rescued: boolean
  safeCrossings: number
  id: string
  win: boolean
  foal: boolean
}
export type FamilyBook = { lines: Record<string, Family>; ancestry: Ancestor[] }

const names = {
  savanna: ['赤土', '栗子', '麦穗', '小满', '金叶', '朝霞', '流火', '小雨', '晚风', '夏禾', '琥珀', '暖阳'],
  tundra: ['长冬', '霜角', '雪芽', '云杉', '极光', '松针', '冰晶', '落雪', '寒星', '月白', '冬青', '晴川'],
  ocean: ['深蓝', '小沫', '星砂', '蓝湾', '潮汐', '小贝', '浮光', '琉璃', '水月', '银波', '回澜', '海盐'],
  sky: ['南风', '初羽', '云朵', '晓星', '白露', '晚晴', '秋翎', '轻岚', '朝雾', '春分', '长空', '飞絮'],
  ancient: ['岩脊', '松果', '小蕨', '石榴', '青苔', '红岩', '绿芽', '原野', '岩泉', '晨曦', '小丘', '新叶'],
}
export function isFamilyName(world: Realm, name: string) {
  return names[world].includes(name)
}
function nameOf(world: Realm, starter: string, index: number) {
  const variants = names[world]
  const pos = starters(realm(world)).findIndex((a) => a.id === starter)
  return variants[(index + 3 * Math.max(0, pos)) % variants.length]
}
export function founding(world: Realm, starter: string): Family {
  return {
    generation: 1,
    leader: nameOf(world, starter, 0),
    young: nameOf(world, starter, 1),
    childIndex: 1,
    gift: 'none',
  }
}
export function household(p: FamilyBook, w: Realm, starter: string) {
  return { ...(p.lines[starter] ?? founding(w, starter)) }
}
export function nextGift(bond: number, care: number, rescued: boolean, safeCrossings: number): Gift {
  if (bond >= 75 && care >= 2) return 'heart'
  if (rescued) return 'ear'
  return safeCrossings > 0 ? 'step' : 'none'
}
export function settleFamily(p: FamilyBook, rec: RecordRun) {
  const row = rec.kin
  if (!row || rec.challenge || p.ancestry.some((a) => a.id === rec.id)) return
  const { world, starter } = rec
  const current = household(p, world, starter)
  // Names cycle after several losses. A delayed result must still belong to
  // this exact child, even when the same leader and names appear again.
  if (
    current.generation !== row.generation ||
    current.childIndex !== row.childIndex ||
    current.gift !== row.gift ||
    current.young !== row.young ||
    current.leader !== row.leader
  )
    return
  p.ancestry = [row, ...p.ancestry].slice(0, 60)
  if (!row.passed && row.foal) return
  const generation = current.generation + Number(row.passed)
  const leader = row.passed ? current.young : current.leader
  let childIndex = current.childIndex + 1
  if (nameOf(world, starter, childIndex) === leader) childIndex++
  p.lines[starter] = {
    generation,
    leader,
    young: nameOf(world, starter, childIndex),
    childIndex,
    gift: row.passed ? row.nextGift : current.gift,
  }
}
export function validFamily(f: Family, w: Realm, starter: string) {
  const valid = (v: number) => Number.isSafeInteger(v) && v > 0 && v <= 10000000
  return (
    !!f &&
    typeof w === 'string' &&
    Object.prototype.hasOwnProperty.call(names, w) &&
    valid(f.generation) &&
    valid(f.childIndex) &&
    f.generation <= f.childIndex &&
    starters(realm(w)).some((a) => a.id === starter) &&
    names[w].includes(f.leader) &&
    f.young === nameOf(w, starter, f.childIndex) &&
    f.leader !== f.young &&
    typeof f.gift === 'string' &&
    Object.prototype.hasOwnProperty.call(gifts, f.gift)
  )
}
export function validRow(a: Ancestor) {
  return (
    !!a &&
    validFamily(a, a.world, a.starter) &&
    typeof a.id === 'string' &&
    /^[0-9]+-[0-9]+$/.test(a.id) &&
    typeof a.win === 'boolean' &&
    typeof a.foal === 'boolean' &&
    a.passed === (a.win && a.foal) &&
    typeof a.rescued === 'boolean' &&
    [a.bond, a.care, a.safeCrossings].every((v) => Number.isInteger(v) && v >= 0 && v <= 100) &&
    a.nextGift === (a.passed ? nextGift(a.bond, a.care, a.rescued, a.safeCrossings) : 'none')
  )
}
export const stateNames = {
  calm: '随行',
  close: '依偎',
  alarm: '受惊',
  lost: '待援',
  reunion: '重逢',
  home: '到家',
  absent: '走失',
}
export type BondState = keyof typeof stateNames
