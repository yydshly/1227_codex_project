import { watch, writeSafe, fields, lock } from './vault'
import type { FieldBook } from '../core/story'
import { settleDaily, type DayScore } from '../core/challenge'
import { parseProfile } from './migration'
import { traits, type Trait } from '../data/perks'
import type { ModeId, Realm } from '../data/types'
import type { RecordRun } from '../core/model'
import { species } from '../data'
import { settleFamily, type FamilyBook } from '../core/family'
export type Quality = 'auto' | 'light' | 'high'
export interface Profile extends FamilyBook, FieldBook {
  version: 1
  gene?: Trait
  world: Realm
  mode: ModeId
  lead: Partial<Record<Realm, string>>
  narration: boolean
  muted: boolean
  music: number
  effects: number
  quality: Quality
  motion: boolean
  labels: boolean
  tutorial: boolean
  records: RecordRun[]
  best: Partial<Record<Realm, RecordRun>>
  discovered: string[]
  amber: number
  owned: string[]
  skin: string
  decor: string[]
  wins: number
  runs: number
  saved: number
  born: number
  family: Record<string, number>
  offspring: Partial<Record<Realm, string>>
  season: Partial<Record<Realm, number>>
  achievements: string[]
  challenges: DayScore[]
}
export const defaultProfile = (): Profile => ({
  version: 1,
  world: 'savanna',
  mode: 'journey',
  lead: {},
  narration: true,
  muted: false,
  music: 42,
  effects: 68,
  quality: 'auto',
  motion: true,
  labels: true,
  tutorial: true,
  records: [],
  best: {},
  discovered: ['gnu'],
  amber: 0,
  owned: ['dawn'],
  skin: 'dawn',
  decor: [],
  wins: 0,
  runs: 0,
  saved: 0,
  born: 0,
  family: {},
  stories: {},
  lines: {},
  ancestry: [],
  offspring: {},
  season: {},
  achievements: [],
  challenges: [],
})
export const KEY = fields.profile
export function store(p: Profile) {
  try {
    const raw = JSON.stringify(p)
    parseProfile(raw)
    const previous = watch(KEY)
    return writeSafe(KEY, raw, parseProfile, false, !!previous && JSON.parse(previous).runs !== p.runs)
  } catch {
    return false
  }
}
export function load(): Profile {
  try {
    const raw = watch(KEY)
    if (raw === null) return defaultProfile()
    return { ...defaultProfile(), ...parseProfile(raw) }
  } catch {
    lock(KEY)
    return defaultProfile()
  }
}
export function collect(p: Profile, r: RecordRun) {
  if (p.records.find((prev) => prev.id === r.id)) return
  if (r.story && r.story.next.chapter !== (p.stories[r.starter]?.chapter ?? 1) + 1) return
  const last = p.ancestry[0]
  settleFamily(p, r)
  if (r.story && !r.challenge && p.ancestry[0] !== last && p.ancestry[0]?.id === r.id)
    p.stories[r.starter] = r.story.next
  p.records = [r, ...p.records].slice(0, 30)
  const extra = settleDaily(p.challenges, r)
  if (extra) {
    r.reward += extra
    r.bonus = extra
  }
  p.amber += r.reward
  p.runs++
  p.saved += r.rescues
  p.discovered = [...new Set([...p.discovered, ...r.seen])].filter((k) => k in species)
  if (r.win) {
    p.wins++
    // Trials contribute to wins, rewards and season statistics. Only normal
    // expeditions can change the family, residents or inherited traits.
    if (!r.challenge) {
      p.born += r.born
      if (r.world === 'ancient') {
        const acquired = r.perks.filter((k) => traits.some((t) => k === t))
        p.gene = acquired[acquired.length - 1] as Trait | undefined
      }
      for (const [id, n] of Object.entries(r.count)) p.family[id] = (p.family[id] || 0) + n
      p.offspring[r.world] = Object.entries(r.count)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])[0][0]
    }
    const badge = (id: string, when: boolean) => {
      if (when && !p.achievements.includes(id)) p.achievements.push(id)
    }
    badge('first', true)
    badge('family', r.foal && r.events.some((e) => e.type === 'rescue' && e.reason !== '接回同伴'))
    badge('hundred', r.survived >= 100)
    badge('wild', r.mode === 'wild')
    p.season[r.world] = (p.season[r.world] || 0) + 1
    if ((p.best[r.world]?.score ?? 0) < r.score) p.best[r.world] = r
    badge('world', Object.keys(p.best).length >= 5)
  }
  if (!p.achievements.includes('all') && Object.keys(species).every((k) => p.discovered.includes(k)))
    p.achievements.push('all')
}
