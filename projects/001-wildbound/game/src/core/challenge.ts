import { worlds, realm, starters } from '../data'
import { modes } from '../data/types'
import type { Expedition, RecordRun } from './model'
import { random } from './math'

export type RouteKey = Pick<Expedition, 'world' | 'mode' | 'starter' | 'seed'>
export type Trial = RouteKey & { challenge: string }
export interface DayScore {
  day: string
  score: number
  earned: boolean
}
const worldLetters = 'AIOSP',
  modeLetters = 'JQW'
export const BONUS = 8
const goals = [
  ['带幼崽抵达', (r: RecordRun) => r.foal],
  ['带领至少 40 只动物抵达', (r: RecordRun) => r.survived >= 40],
  ['收集至少 3 枚琥珀并抵达', (r: RecordRun) => r.pearls + (r.action?.medals ?? 0) >= 3],
  ['走招募路线并抵达', (r: RecordRun) => r.events.some((e) => e.reason === '招募路线')],
  ['救下觅食的野群并抵达', (r: RecordRun) => r.events.some((e) => e.type === 'wildlife')],
] as const
export const dayAt = (now = Date.now()) => new Date(now + 8 * 3600000).toISOString().slice(0, 10)
export const isDay = (day?: string): day is string =>
  typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day))
export function daily(day = dayAt()): Trial {
  const number = Math.floor(Date.parse(day) / 86400000)
  const rand = random(number ^ 0xaa47cd)
  const w = worlds[Math.abs(number) % worlds.length]
  return {
    world: w.id,
    mode: 'quick',
    seed: Math.floor(100000 + 900000 * rand()),
    starter: starters(w)[Math.floor(4 * rand())].id,
    challenge: day,
  }
}
export const objective = (seed: number) => goals[seed % goals.length][0]
export function complete(r: RecordRun) {
  return r.win && goals[r.seed % goals.length][1](r)
}
export function routeCode(r: RouteKey) {
  const world = realm(r.world)
  const w = worldLetters[worlds.indexOf(world)],
    m = modeLetters[modes.findIndex((n) => n.id === r.mode)]
  const leader = starters(world).findIndex((n) => n.id === r.starter) + 1
  return 'WD1-' + w + m + leader + '-' + String(r.seed).padStart(6, '0')
}
export function parseRoute(value: string): Trial | undefined {
  const parts = /^WD1-([A-Z])([A-Z])([1-4])-(\d{6})$/.exec(value.trim().toUpperCase())
  if (!parts) return
  const w = worlds[worldLetters.indexOf(parts[1])],
    m = modes[modeLetters.indexOf(parts[2])]
  if (!w || !m) return
  return {
    world: w.id,
    mode: m.id,
    starter: starters(w)[Number(parts[3]) - 1].id,
    seed: Number(parts[4]),
    challenge: 'shared',
  }
}
// Only a route which matches the generated day can earn a daily bonus. Scores stay on this device.
export function settleDaily(records: DayScore[], r: RecordRun) {
  const day = r.challenge
  if (!isDay(day) || routeCode(r) !== routeCode(daily(day))) return 0
  let entry = records.find((d) => d.day === day)
  if (!entry) {
    entry = { day, score: 0, earned: false }
    records.unshift(entry)
    if (records.length > 31) records.pop()
  }
  entry.score = Math.max(entry.score, r.score)
  if (!complete(r) || entry.earned) return 0
  entry.earned = true
  return BONUS
}
