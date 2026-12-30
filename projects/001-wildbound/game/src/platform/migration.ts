import { validLegacy, validChronicle } from '../core/story'
import { isDay, BONUS } from '../core/challenge'
import type { Profile } from './save'
import { worlds, species, starters, realm } from '../data'
import { modes } from '../data/types'
import { traits, perks } from '../data/perks'
import { shop, styles, objects, badges } from '../data/rewards'
import type { RecordRun } from '../core/model'
import { validFamily, validRow } from '../core/family'
const MAX_BYTES = 3 * 1024 * 1024
const invalid = () => {
  throw new Error('不是可用的野渡存档')
}
const check = (ok: unknown) => {
  if (!ok) invalid()
}
const num = (v: unknown, min = 0, max = 1e10) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const ids = Object.keys(species),
  worldIds = worlds.map((w) => w.id)
function dict(value: unknown, keys: string[], ok: (arg: unknown) => boolean) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  for (const [k, v] of Object.entries(value as object)) check(keys.includes(k) && ok(v))
}
function entries(value: unknown, keys: string[]) {
  check(
    Array.isArray(value) &&
      value.length <= keys.length &&
      new Set(value).size === value.length &&
      value.every((v) => keys.includes(v))
  )
}
function record(r: RecordRun) {
  check(r && worldIds.includes(r.world) && modes.some((m) => m.id === r.mode && m.length === r.length))
  check(starters(realm(r.world)).some((m) => m.id === r.starter))
  check(typeof r.win === 'boolean' && typeof r.foal === 'boolean')
  if (r.action !== undefined)
    check(
      !!r.action &&
        [r.action.wins, r.action.medals, r.action.best].every((v) => Number.isInteger(v) && num(v, 0, 500))
    )
  if (r.story !== undefined) check(!!r.kin && !r.challenge && validChronicle(r.story, r.world, r.distance))
  if (r.kin !== undefined)
    check(
      !r.challenge &&
        validRow(r.kin) &&
        r.kin.id === r.id &&
        r.kin.world === r.world &&
        r.kin.starter === r.starter &&
        r.kin.foal === r.foal &&
        r.kin.win === r.win
    )
  check(
    Number.isInteger(r.seed) &&
      num(r.seed, 0, 999999) &&
      num(r.created, 0, 8640000000000000) &&
      typeof r.id === 'string' &&
      /^[0-9]+-[0-9]+$/.test(r.id)
  )
  for (const key of [
    'distance',
    'score',
    'survived',
    'peak',
    'loss',
    'rescues',
    'crossings',
    'lineage',
    'reward',
    'born',
    'pearls',
    'duration',
  ] as const)
    check(num(r[key]))
  check(r.distance <= r.length && r.survived <= r.peak && r.peak <= 180 && r.born <= 12)
  check(r.challenge === undefined || r.challenge === 'shared' || isDay(r.challenge))
  check(r.bonus === undefined || r.bonus === BONUS)
  check(typeof r.reason === 'string' && r.reason.length < 100)
  const mark = (pt: { s: number; x: number }) => num(pt.s, 0, 3200) && num(pt.x, -20, 20)
  check(Array.isArray(r.trail) && r.trail.length <= 500 && r.trail.every((t) => mark(t) && num(t.y, -5, 5)))
  check(
    Array.isArray(r.events) &&
      r.events.length <= 500 &&
      r.events.every(
        (t) => mark(t) && typeof t.reason === 'string' && t.reason.length < 100 && typeof t.type === 'string'
      )
  )
  dict(r.count, ids, (v) => num(v, 0, 180))
  entries(r.seen, ids)
  entries(r.perks, Object.keys(perks(worlds[0])))
  return true
}
// Validate before a foreign save reaches templates, storage, or 3D assets.
export function parseProfile(raw: string): Profile {
  check(raw.length <= MAX_BYTES)
  const p: Profile = JSON.parse(raw, (key, v) => {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) invalid()
    if (typeof v === 'string' && (/[<>&"'\x00-\x1F]/.test(v) || v.length > 180)) invalid()
    return v
  })
  check(p?.version === 1 && worldIds.includes(p.world) && modes.some((m) => m.id === p.mode))
  check(['high', 'light', 'auto'].includes(p.quality))
  check(num(p.music, 0, 100) && num(p.effects, 0, 100))
  for (const k of ['muted', 'tutorial', 'labels', 'motion'] as const) check(typeof p[k] === 'boolean')
  for (const k of ['wins', 'runs', 'saved', 'born', 'amber'] as const)
    check(num(p[k]) && Number.isInteger(p[k]))
  check(Array.isArray(p.records) && p.records.length <= 30 && p.records.every(record))
  dict(p.best, worldIds, (v) => record(v as RecordRun))
  for (const key of ['lead', 'offspring'] as const) dict(p[key], worldIds, (v) => ids.includes(String(v)))
  for (const w of worlds) {
    if (p.lead[w.id]) check(starters(w).some((a) => a.id === p.lead[w.id]))
    if (p.offspring[w.id])
      check(w.animals.some((a) => a.id === p.offspring[w.id] && !['ambush', 'hunter'].includes(a.role)))
    if (p.best[w.id]) check(p.best[w.id]!.world === w.id)
  }
  dict(p.family, ids, (v) => num(v))
  if (p.stories === undefined) p.stories = {}
  dict(p.stories, ids, () => true)
  for (const [starter, v] of Object.entries(p.stories)) {
    const w = worlds.find((w) => starters(w).some((a) => a.id === starter))
    check(w && validLegacy(v, w.id))
  }
  if (p.narration === undefined) p.narration = true
  check(typeof p.narration === 'boolean')
  if (p.lines === undefined) p.lines = {}
  if (p.ancestry === undefined) p.ancestry = []
  dict(p.lines, ids, () => true)
  for (const [starter, f] of Object.entries(p.lines)) {
    const w = worlds.find((v) => starters(v).some((a) => a.id === starter))
    check(w && validFamily(f, w.id, starter))
  }
  check(Array.isArray(p.ancestry) && p.ancestry.length <= 60 && p.ancestry.every(validRow))
  dict(p.season, worldIds, (v) => num(v))
  entries(
    p.achievements,
    badges.map((a) => a[0])
  )
  entries(p.discovered, ids)
  entries(
    p.owned,
    shop.map((m) => m.id)
  )
  entries(
    p.decor,
    objects.map((m) => m.id)
  )
  check(p.decor.every((id) => p.owned.includes(id)))
  check(styles.some((m) => p.skin === m.id) && p.owned.includes(p.skin))
  if (p.challenges === undefined) p.challenges = []
  check(
    Array.isArray(p.challenges) &&
      p.challenges.length <= 31 &&
      p.challenges.every((d) => isDay(d.day) && num(d.score) && typeof d.earned === 'boolean')
  )
  check(p.gene === undefined || traits.includes(p.gene))
  return p
}
export function backup(p: Profile) {
  const link = document.createElement('a')
  const blob = new Blob([JSON.stringify(p)], { type: 'application/json' })
  link.href = URL.createObjectURL(blob)
  link.download = '野渡存档-' + new Date().toISOString().slice(0, 10) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 4500)
}
export function chooseFile(ready: (p: Profile) => void, fail: () => void) {
  const el = document.createElement('input')
  el.type = 'file'
  el.accept = 'application/json,.json'
  el.onchange = async () => {
    try {
      const f = el.files?.[0]
      if (!f) return
      if (f.size > MAX_BYTES) invalid()
      ready(parseProfile(await f.text()))
    } catch {
      fail()
    }
  }
  el.click()
}
