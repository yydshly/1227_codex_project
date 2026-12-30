import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultProfile, collect } from '../src/platform/save'
import { parseProfile } from '../src/platform/migration'
import { redeem, shop } from '../src/data/rewards'
import { worlds, realm, species } from '../src/data'
import { Run, STEP } from '../src/core/run'
import { type Realm } from '../src/data/types'
import { play, pilot } from './driver'
import { persist, profile, RewardedOption, type MiniHost } from '../platforms/mini/host'

const sample = (world: Realm = 'savanna', seed = 401) =>
  play(new Run({ world, mode: 'quick', lineage: 1, seed, starter: realm(world).animals[0].id }))
const check = (p: unknown) => parseProfile(JSON.stringify(p))
function atTime(record: ReturnType<typeof sample>, created: number) {
  const id = created + '-' + record.seed
  return { ...record, id, created, ...(record.kin ? { kin: { ...record.kin, id } } : {}) }
}
test('collect is idempotent and carries the most numerous surviving species to the next generation', () => {
  const p = defaultProfile()
  const record = sample()
  assert.ok(record.win)
  collect(p, record)
  const state = JSON.stringify(p)
  collect(p, record)
  assert.equal(JSON.stringify(p), state)
  assert.equal(p.amber, record.reward)
  assert.equal(p.season.savanna, 1)
  assert.equal(p.best.savanna?.id, record.id)
  assert.equal(record.count[p.offspring.savanna!], Math.max(...Object.values(record.count)))
  assert.equal(p.achievements.includes('first'), true)
  assert.equal(p.achievements.includes('family'), true)
  const next = new Run({
    world: 'savanna',
    starter: 'zebra',
    mode: 'quick',
    seed: 2,
    lineage: 2,
    legacy: p.offspring.savanna,
  })
  assert.equal(next.group.length, 4)
  assert.equal(next.group[3].type, p.offspring.savanna)
  assert.deepEqual(check(p), p)
})
test('new evolution is inherited after reaching home, failure leaves the gene intact', () => {
  const p = defaultProfile()
  const r = sample('ancient')
  assert.ok(r.win)
  collect(p, r)
  assert.equal(p.gene, 'basalt')
  const next = new Run({
    world: 'ancient',
    starter: r.starter,
    mode: 'quick',
    lineage: 2,
    seed: 129,
    trait: p.gene,
  })
  assert.ok(next.has('basalt'))
  while (next.state === 'running' && next.elapsed < 90) next.step(STEP, pilot(next))
  assert.ok(next.choices.includes('clutch'))
  next.choose('clutch')
  const second = play(next)
  assert.ok(second.win)
  collect(p, second)
  assert.equal(p.gene, 'clutch')
  const failed = new Run({
    world: 'ancient',
    starter: r.starter,
    mode: 'quick',
    lineage: 3,
    seed: 130,
    trait: 'crest',
  })
  failed.water = 0
  const loss = play(failed, 'idle')
  assert.equal(loss.win, false)
  collect(p, loss)
  assert.equal(p.gene, 'clutch')
  assert.equal(p.season.ancient, 2)
  assert.equal(p.runs, 3)
  assert.deepEqual(check(p), p)
})
test('five worlds contribute to the shared handbook, badges and personal records', () => {
  const p = defaultProfile()
  for (const [i, w] of worlds.entries()) {
    const r = sample(w.id, 351 + i)
    assert.ok(r.win)
    collect(p, r)
    assert.equal(p.best[w.id]?.id, r.id)
    assert.ok(p.discovered.every((id) => Object.hasOwn(species, id)))
  }
  assert.ok(p.achievements.includes('world'))
  assert.equal(p.wins, 5)
  assert.deepEqual(check(p), p)
})
test('only the last 30 runs remain in the journal, best routes and totals survive', () => {
  const p = defaultProfile()
  const a = sample()
  for (let i = 1; i <= 45; i++) collect(p, atTime(a, i))
  assert.equal(p.records.length, 30)
  assert.equal(p.records[29].created, 16)
  assert.equal(p.best.savanna?.created, 1)
  assert.equal(p.runs, 45)
  assert.deepEqual(check(p), p)
})
test('owned cosmetics are reusable, no negative currency or repeated charges', () => {
  const p = defaultProfile()
  assert.equal(redeem(p, 'unknown'), false)
  assert.equal(redeem(p, 'aqua'), false)
  p.amber = shop.reduce((n, it) => n + it.cost, 0)
  for (const entry of shop) assert.equal(redeem(p, entry.id), true)
  assert.equal(p.amber, 0)
  assert.ok(p.decor.includes('tree'))
  assert.equal(redeem(p, 'tree'), true)
  assert.ok(!p.decor.includes('tree'))
  assert.equal(redeem(p, 'aqua'), true)
  assert.equal(p.skin, 'aqua')
  assert.equal(p.amber, 0)
  assert.deepEqual(check(p), p)
})
test('malformed, oversized or invalid imports fail validation before use', () => {
  const p = defaultProfile()
  const r = sample()
  for (const change of [
    { world: 'bad' },
    { lead: { savanna: 'lion' } },
    { lead: { ocean: 'zebra' } },
    { offspring: { sky: 'gnu' } },
    { effects: -1 },
    { motion: 'true' },
    { mode: 'free' },
    { amber: 1.2 },
    { music: 119 },
    { gene: 'zebra' },
    { records: [{ ...r, reason: '<div>spoof</div>' }] },
    { records: [{ ...r, trail: [{ s: 1, x: 999, y: 0 }] }] },
    { records: [{ ...r, count: { gnu: 181 } }] },
    { skin: 'aqua' },
    { wins: null },
    { version: 2 },
  ])
    assert.throws(() => check({ ...p, ...change }))
  assert.throws(() => parseProfile(JSON.stringify(p).replace('{', '{"__proto__":1,')))
  assert.throws(() => parseProfile(' '.repeat(3 * 1024 * 1024 + 1)))
  assert.throws(() => parseProfile('{"version":'))
  assert.deepEqual(check(p), p)
})
test('native host snapshot trims journal without changing the in-memory profile', () => {
  let value = ''
  const api = {
    setStorageSync: (_k: string, s: string) => {
      value = s
    },
    getStorageSync: () => value,
  } as unknown as MiniHost
  assert.equal(profile(api).mode, 'quick')
  const p = defaultProfile()
  const r = sample()
  for (let i = 1; i <= 16; i++) collect(p, atTime(r, i))
  assert.equal(persist(api, p), true)
  const stored = profile(api)
  assert.equal(p.records.length, 16)
  assert.equal(stored.records.length, 12)
  assert.equal(stored.runs, 16)
  assert.equal(stored.best.savanna?.id, p.best.savanna?.id)
})
test('rewarded video is opt-in and completion pays exactly once, including duplicate close events', async () => {
  let credit = 0,
    errors = 0,
    shown = 0,
    closed!: (v?: { isEnded: boolean }) => void,
    failed!: () => void
  const host = {
    createRewardedVideoAd: () => ({
      onClose: (cb: typeof closed) => (closed = cb),
      onError: (cb: typeof failed) => (failed = cb),
      load: async () => {},
      show: async () => {
        shown++
      },
    }),
  } as unknown as MiniHost
  const disabled = new RewardedOption(host, '', () => errors++)
  assert.equal(disabled.available, false)
  const ad = new RewardedOption(host, 'test', () => errors++)
  const pay = () => (credit += 8)
  await Promise.all([ad.show(pay), ad.show(pay)])
  assert.equal(shown, 1)
  closed({ isEnded: false })
  assert.equal(credit, 0)
  await ad.show(pay)
  closed(undefined)
  assert.equal(credit, 0)
  await ad.show(pay)
  closed({ isEnded: true })
  closed({ isEnded: true })
  assert.equal(credit, 8)
  await ad.show(pay)
  failed()
  closed({ isEnded: true })
  assert.equal(errors, 1)
  assert.equal(credit, 8)
  assert.equal(ad.available, true)
})
