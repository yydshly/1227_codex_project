import assert from 'node:assert/strict'
import test from 'node:test'
import { Journey } from '../src/core/checkpoint'
import { daily, parseRoute, routeCode } from '../src/core/challenge'
import { founding, household, nextGift, validFamily, validRow, type Family } from '../src/core/family'
import { idle, type Expedition } from '../src/core/model'
import { Run, STEP } from '../src/core/run'
import { starters, worlds } from '../src/data'
import { collect, defaultProfile } from '../src/platform/save'
import { parseProfile } from '../src/platform/migration'
import { play } from './driver'

const reload = (value: unknown) => parseProfile(JSON.stringify(value))

function exhaust(r: Run, now: number) {
  // Advance the final dry tick through the normal loss and settlement path.
  r.water = 0
  r.thirst = 13 - STEP / 2
  r.step(STEP, idle())
  assert.equal(r.state, 'lost')
  return r.result(now)
}

for (const [index, world] of worlds.entries()) {
  const [first, other] = starters(world)
  const config: Expedition = {
    world: world.id,
    mode: 'quick',
    starter: first.id,
    seed: 352110,
    lineage: 1,
    family: founding(world.id, first.id),
  }

  test(world.title + ' replays care and a named rescue, then hands leadership to that child once', () => {
    const book = defaultProfile()
    const initial = household(book, world.id, first.id)
    const j = new Journey(config)
    const before = j.r.water
    assert.equal(j.r.bondState, 'calm')
    assert.ok(j.comfort())
    assert.equal(j.r.bondState, 'close')
    assert.equal(j.r.water, before - 4)
    assert.equal(j.r.bond, 42)
    assert.equal(j.comfort(), false)
    assert.equal(j.r.care, 1)

    // Stop on the actual separation tick. All inputs go through Journey so the
    // checkpoint must reproduce the same roster, timers and selected child.
    while (j.r.state === 'running' && j.r.stray?.id !== 1 && j.ticks < 2000) {
      if (j.r.stray) j.call()
      if (j.r.care < 2 && !j.r.careBlock) j.comfort()
      j.step(idle())
    }
    assert.equal(j.r.stray?.id, 1)
    assert.equal(j.r.strayName, initial.young)
    assert.equal(j.r.bondState, 'lost')
    assert.equal(j.r.care, 2)
    assert.equal(j.r.rescuedYoung, false)
    assert.equal(j.comfort(), false)
    const restored = Journey.resume(j.snapshot())
    assert.deepEqual(restored.r.stray, j.r.stray)
    assert.deepEqual(restored.r.family, initial)
    assert.equal(restored.r.careCooldown, j.r.careCooldown)
    assert.equal(restored.r.remaining, j.r.remaining)
    const bond = j.r.bond
    restored.call()
    j.call()
    const reunion = Journey.resume(restored.snapshot())
    assert.equal(reunion.r.bondState, 'reunion')
    assert.equal(reunion.r.group[1].id, 1)
    assert.equal(reunion.r.bond, Math.min(100, bond + 25))
    assert.equal(reunion.r.rescuedYoung, true)
    assert.deepEqual(reunion.r.events, j.r.events)
    assert.deepEqual(reunion.r.group, j.r.group)
    assert.ok(reunion.r.events.some((e) => e.type === 'rescue' && e.reason.includes(initial.young)))
    const rec = play(reunion.r)
    assert.equal(rec.win, true)
    assert.equal(reunion.r.bondState, 'home')
    assert.ok(rec.kin?.passed && rec.kin.rescued)
    assert.equal(rec.kin.nextGift, 'heart')
    assert.ok(rec.kin.safeCrossings > 0 && rec.kin.safeCrossings <= rec.crossings)
    assert.ok(validRow(rec.kin))
    collect(book, rec)
    collect(book, rec)
    assert.equal(book.runs, 1)
    const successor = household(reload(book), world.id, first.id)
    assert.equal(successor.generation, 2)
    assert.equal(successor.leader, initial.young)
    assert.notEqual(successor.young, successor.leader)
    assert.equal(successor.gift, 'heart')
    // A later submission from the previous generation cannot replace the heir.
    collect(book, reunion.r.result(2))
    assert.deepEqual(book.ancestry, [rec.kin])
    assert.deepEqual(book.lines[first.id], successor)
    const next = new Run({ ...config, lineage: 2, family: successor })
    assert.equal(next.shield, 1)
    const failed = exhaust(next, 3)
    assert.equal(failed.kin?.passed, false)
    assert.equal(failed.kin?.nextGift, 'none')
    collect(book, failed)
    const line = household(reload(book), world.id, first.id)
    assert.equal(line.generation, 2)
    assert.equal(line.leader, successor.leader)
    assert.equal(line.gift, 'heart')
    assert.notEqual(line.young, successor.young)
    assert.deepEqual(household(book, world.id, other.id), founding(world.id, other.id))
  })

  test(
    world.title + ' distinguishes a missing companion, a close rescue and reaching home without the heir',
    () => {
      const r = new Run(config)
      const child = r.group[1]
      const count = r.group.length
      const bond = r.bond
      r.separate(false)
      assert.equal(r.strayName, '同伴')
      r.remaining = STEP / 2
      r.step(STEP, idle())
      assert.equal(r.group.length, count - 1)
      assert.equal(r.loss, 1)
      assert.equal(r.foal, true)
      assert.equal(r.bond, bond)
      r.separate(true)
      assert.equal(r.stray, child)
      child.x = r.x
      r.step(STEP, idle())
      assert.equal(r.group[1], child)
      assert.equal(r.stray, undefined)
      assert.equal(r.rescues, 1)
      assert.equal(r.rescuedYoung, true)
      assert.equal(r.bondState, 'reunion')

      const otherStart = founding(world.id, other.id)
      const orphaned = new Run({ ...config, starter: other.id, family: otherStart, seed: 351 + index })
      orphaned.separate(true)
      orphaned.remaining = STEP / 2
      orphaned.step(STEP, idle())
      assert.equal(orphaned.bondState, 'absent')
      assert.equal(orphaned.comfort(), false)
      const win = play(orphaned)
      assert.equal(win.win, true)
      assert.equal(win.foal, false)
      assert.equal(win.kin?.passed, false)
      assert.equal(win.kin?.nextGift, 'none')
      const book = defaultProfile()
      collect(book, win)
      const current = household(reload(book), world.id, other.id)
      assert.equal(current.generation, 1)
      assert.equal(current.leader, otherStart.leader)
      assert.notEqual(current.young, otherStart.young)
      assert.equal(book.lines[first.id], undefined)
    }
  )
}

test('daily and shared routes neither receive a household gift nor advance its lineage', () => {
  const played = new Set()
  for (let i = 0; i < 5; i++) {
    const day = daily('2026-12-' + (20 + i))
    const shared = parseRoute(routeCode(day))
    assert.ok(shared)
    played.add(day.world)
    const book = defaultProfile()
    const founder = founding(day.world, day.starter)
    const family: Family = { ...founder, gift: 'heart' }
    book.lines[day.starter] = { ...family }
    book.gene = 'crest'
    book.born = 7
    book.offspring[day.world] = day.starter
    book.family[day.starter] = 5
    for (const trial of [day, shared]) {
      const run = new Run({ ...trial, lineage: 1, family })
      assert.deepEqual(run.family, founder)
      assert.equal(run.shield, 0)
      play(run)
      const rec = run.result(trial === day ? 1 : 2)
      assert.ok(rec.win && rec.foal)
      assert.equal(rec.kin, undefined)
      collect(book, rec)
    }
    assert.equal(book.records.length, 2)
    assert.equal(book.season[day.world], 2)
    assert.equal(book.wins, 2)
    assert.equal(book.born, 7)
    assert.equal(book.gene, 'crest')
    assert.deepEqual(book.offspring, { [day.world]: day.starter })
    assert.deepEqual(book.family, { [day.starter]: 5 })
    assert.deepEqual(book.ancestry, [])
    assert.deepEqual(book.lines, { [day.starter]: family })
    assert.deepEqual(reload(book), book)
  }
  assert.equal(played.size, worlds.length)
})

const base: Expedition = { world: 'savanna', starter: 'gnu', mode: 'quick', lineage: 1, seed: 401 }
test('survival resources gate comfort and gifts follow the recorded care, rescue and crossing priority', () => {
  const r = new Run(base)
  r.water = 14
  assert.equal(r.comfort(), false)
  r.water = 15
  r.energy = 82
  r.panic = 0.8
  assert.equal(r.bondState, 'alarm')
  assert.ok(r.comfort())
  assert.equal(r.energy, 94)
  assert.equal(r.panic, 0)
  assert.equal(r.water, 11)
  assert.equal(nextGift(75, 2, true, 1), 'heart')
  assert.equal(nextGift(74, 2, true, 1), 'ear')
  assert.equal(nextGift(75, 1, false, 1), 'step')
  assert.equal(nextGift(100, 0, false, 0), 'none')
  const family = founding('savanna', 'gnu')
  const runner = new Run({ ...base, family: { ...family, gift: 'step' } })
  assert.equal(runner.water, new Run(base).water + 8)
  const caller = new Run({ ...base, family: { ...family, gift: 'ear' } })
  caller.call()
  assert.equal(caller.cooldown, r.callDelay - 2)
})

test('old journals migrate, malformed family and ancestry records are rejected', () => {
  const book = defaultProfile()
  const rec = play(new Run(base))
  const former = defaultProfile()
  const legacyRecord = { ...rec }
  delete legacyRecord.kin
  collect(former, legacyRecord)
  const old: Partial<typeof former> = { ...former }
  delete old.lines
  delete old.ancestry
  assert.deepEqual(reload(old), former)
  assert.deepEqual(household(reload(old), base.world, base.starter), founding(base.world, base.starter))
  collect(book, rec)
  assert.ok(rec.kin)
  const row = rec.kin
  const f = book.lines.gnu
  assert.ok(validFamily(f, 'savanna', 'gnu'))
  assert.deepEqual(reload(book), book)
  for (const edit of [
    { generation: 0 },
    { generation: 1.5 },
    { generation: f.childIndex + 1 },
    { childIndex: -1 },
    { childIndex: 1e8 },
    { young: f.leader },
    { leader: '不在族谱' },
    { gift: 'unknown' },
    { gift: ['heart'] },
  ])
    assert.throws(() => reload({ ...book, lines: { gnu: { ...f, ...edit } } }))
  assert.throws(() => reload({ ...book, lines: { lion: f } }))
  for (const edit of [
    { bond: -1 },
    { care: 1.5 },
    { safeCrossings: 101 },
    { rescued: 'yes' },
    { passed: !row.passed },
    { nextGift: 'unknown' },
    { id: 'bad' },
    { id: [row.id] },
    { world: [row.world] },
    { world: 'ocean' },
    { starter: 'lion' },
  ])
    assert.throws(() => reload({ ...book, ancestry: [{ ...row, ...edit }] }))
  assert.throws(() => reload({ ...book, records: [{ ...rec, kin: { ...row, id: '77-42' } }] }))
  assert.throws(() => reload({ ...book, records: [{ ...rec, challenge: 'shared' }] }))
})

test('checkpoint rejects invalid families, challenge inheritance and impossible repeated comfort', () => {
  const family = founding(base.world, base.starter)
  const j = new Journey({ ...base, family })
  j.step(idle())
  j.comfort()
  const raw = JSON.parse(j.snapshot())
  for (const extra of [
    { family: { ...family, gift: 'unknown' } },
    { family: { ...family, gift: ['heart'] } },
    { family: { ...family, young: '非法名字' } },
    { family: { ...family, childIndex: 0 } },
    { challenge: 'shared' },
    { challenge: '2026-12-27' },
  ])
    assert.throws(() => Journey.resume(JSON.stringify({ ...raw, config: { ...raw.config, ...extra } })))
  assert.throws(() =>
    Journey.resume(
      JSON.stringify({
        ...raw,
        decisions: [
          [1, 'care'],
          [1, 'care'],
        ],
      })
    )
  )
})

test('a stale result cannot be applied when the same pair of names comes around again', () => {
  const delayed = play(new Run(base))
  const book = defaultProfile()
  for (let now = 10; now < 21; now++) {
    const family = household(book, base.world, base.starter)
    collect(book, exhaust(new Run({ ...base, family }), now))
  }
  const current = household(book, base.world, base.starter)
  assert.equal(current.young, delayed.kin!.young)
  assert.equal(current.leader, delayed.kin!.leader)
  assert.equal(current.generation, delayed.kin!.generation)
  assert.notEqual(current.childIndex, delayed.kin!.childIndex)
  collect(book, delayed)
  assert.deepEqual(book.lines.gnu, current)
  assert.equal(book.ancestry.length, 11)
})

test('a full ancestry keeps sixty recent journeys and never reuses the living leader as the child', () => {
  const book = defaultProfile()
  for (let i = 1; i <= 65; i++) {
    const family = household(book, base.world, base.starter)
    assert.notEqual(family.leader, family.young)
    collect(book, exhaust(new Run({ ...base, family }), i))
  }
  assert.equal(book.ancestry.length, 60)
  assert.equal(book.ancestry[0].id, '65-401')
  assert.equal(book.ancestry.at(-1)?.id, '6-401')
  assert.equal(book.lines.gnu.generation, 1)
  assert.deepEqual(reload(book), book)
})
