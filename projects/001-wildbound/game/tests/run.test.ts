import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, STEP } from '../src/core/run'
import { idle, type Command } from '../src/core/model'
import { MAX_HERD } from '../src/core/flock'
import { share, stalking } from '../src/core/ecology'
import { alertText } from '../src/core/signals'
import { realm, species, starters, worlds } from '../src/data'
import { traits } from '../src/data/perks'
import { route, EDGE } from '../src/core/routes'
import { modes, type Realm } from '../src/data/types'
import { play } from './driver'

function make(world: Realm = 'savanna', seed = 129) {
  return new Run({ world, seed, lineage: 1, mode: 'quick', starter: realm(world).animals[0].id })
}
function move(r: Run, seconds: number, cmd: Partial<Command> = {}) {
  const input = { ...idle(), ...cmd }
  for (let k = 0; k < Math.round(seconds / STEP); k++) r.step(STEP, input)
}
function disableItems(r: Run) {
  r.active.length = 0
  r.nextItem = r.path.items.length
}
test('all five worlds use unique species, valid leaders and deterministic routes', () => {
  assert.equal(
    Object.keys(species).length,
    worlds.reduce((n, w) => n + w.animals.length, 0)
  )
  assert.equal(worlds.length, 5)
  for (const w of worlds) {
    assert.equal(starters(w).length, 4)
    assert.equal(w.stages.length, 5)
    assert.ok(w.animals.some((a) => a.role === 'ambush') && w.animals.some((a) => a.role === 'hunter'))
    for (const m of modes) {
      const a = route(w, m.id, 42)
      assert.deepEqual(a, route(w, m.id, 42))
      assert.notDeepEqual(a, route(w, m.id, 43))
      assert.equal(a.length, m.length)
      assert.ok(
        a.items.every(
          (it, i) =>
            it.s >= 0 &&
            it.s <= a.length &&
            (!i || it.s >= a.items[i - 1].s) &&
            (!it.type || w.animals.some((a) => a.id === it.type))
        )
      )
      assert.ok(a.rivers.every((f) => Math.abs(f.lane) < EDGE && f.to > f.from && f.to < a.length))
      assert.ok(a.forks.every((f) => !a.rivers.some((r) => f.s >= r.from && f.s <= r.to)))
      assert.ok(a.items.some((i) => i.prey?.pasture))
    }
  }
})
test('input is bounded, sprint locks out at exhaustion, a full herd stays finite', () => {
  const r = make()
  disableItems(r)
  r.recruit('elephant', 300, 0)
  assert.equal(r.group.length, MAX_HERD)
  r.energy = 2
  move(r, 0.7, { sprint: true, axis: 1 })
  assert.ok(!r.sprint && r.exhausted)
  move(r, 4, { axis: 1 })
  assert.equal(r.x, EDGE)
  assert.ok(!r.exhausted)
  move(r, 5, { axis: -1 })
  assert.equal(r.x, -EDGE)
  assert.ok(r.group.every((m) => Math.abs(m.x) <= 15.61 && [m.y, m.phase, m.s, m.yaw].every(Number.isFinite)))
  r.separate(true)
  r.recruit('zebra', 50, 0)
  r.call()
  assert.equal(r.group.length, MAX_HERD)
  assert.equal(r.group[1].id, 1)
  assert.equal(r.rescues, 1)
})
test('a shield absorbs one strong blow, gathering blocks normal attacks, a guard can block ambushes', () => {
  const r = make()
  r.shield = 1
  r.hit('追击', true)
  assert.equal(r.shield, 0)
  r.hit('追击')
  assert.equal(r.loss, 0)
  r.grace = 0
  r.gather = 1
  r.hit('追击')
  assert.equal(r.energy, 88)
  assert.equal(r.loss, 0)
  r.grace = 0
  r.hit('伏击', true)
  assert.ok(r.loss > 0)
  const guarded = make()
  guarded.recruit('buffalo', 2, 0)
  guarded.gather = 1
  guarded.hit('伏击', true)
  assert.equal(guarded.loss, 0)
})
test('resource exhaustion ends a run, last hope fires once, no post-result mutation', () => {
  const r = make()
  disableItems(r)
  r.water = 0
  r.taken.add('second')
  move(r, 0.1)
  assert.ok(r.lastChance && r.water > 74)
  r.water = 0
  move(r, 14)
  assert.equal(r.state, 'lost')
  const before = r.result(10)
  assert.equal(before.survived, 0)
  move(r, 3, { sprint: true })
  r.call()
  r.choose('bond')
  assert.deepEqual(r.result(10), before)
})
test('named juvenile is distinct from hatchlings, and calling cannot be spammed', () => {
  const r = make('ancient')
  r.group[2].young = true
  r.separate(false)
  assert.equal(r.strayName, '同伴')
  r.call()
  assert.ok(!r.stray)
  assert.equal(r.rescues, 1)
  r.energy = 12
  r.call()
  assert.equal(r.energy, 12)
  r.separate(true)
  assert.equal(r.strayName, r.world.foal)
  assert.ok(alertText(r).includes('呼唤'))
  r.call()
  assert.equal(r.rescues, 2)
  r.separate(true)
  disableItems(r)
  move(r, 12.5)
  assert.equal(r.foal, false)
  assert.equal(r.loss, 1)
})
test('only an offered perk may be taken, once per rest', () => {
  const r = make('ancient')
  disableItems(r)
  r.s = r.path.rest[0]
  r.rescueEvent = true
  move(r, 0.1)
  assert.equal(r.state, 'choosing')
  assert.deepEqual(r.choices, traits)
  const d = r.s
  r.choose('speed')
  move(r, 0.5, { sprint: true })
  assert.equal(r.s, d)
  r.choose('clutch')
  r.choose('crest')
  assert.equal(r.taken.size, 1)
  assert.equal(r.group.filter((m) => m.young).length, 5)
  r.s = r.path.rest[1]
  move(r, 0.1)
  assert.ok(!r.choices.some((p) => traits.some((t) => t === p)))
  r.choose(r.choices[0])
  assert.equal(r.group.filter((m) => m.young).length, 9)
})
test('cold rewards a tight formation, but thin ice breaks under its weight', () => {
  const cold = make('tundra'),
    tight = make('tundra')
  for (const r of [cold, tight]) {
    disableItems(r)
    r.recruit(r.config.starter, 12, 0)
  }
  move(cold, 3)
  move(tight, 3, { gather: true })
  assert.ok(tight.water > cold.water)
  const ice = tight.path.rivers[0]
  tight.s = ice.from + 1
  tight.x = -ice.lane
  tight.rescueEvent = true
  move(tight, 2.35, { gather: true })
  assert.ok(tight.events.some((e) => e.reason.includes('冰层断裂')))
  cold.s = ice.from + 1
  cold.x = ice.lane
  move(cold, 2.35, { gather: true })
  assert.equal(cold.loss, 0)
})
test('sky and ocean distinguish obstacles above, below and at the leader', () => {
  for (const w of ['ocean', 'sky'] as const) {
    const r = make(w)
    disableItems(r)
    const rock = r.path.items.find((i) => i.kind === 'rock')!
    rock.s = 0.16
    rock.y = 1
    rock.x = 0
    r.vertical = -1
    r.active.push(rock)
    move(r, 0.025)
    assert.equal(r.loss, 0)
    assert.ok(!rock.used)
    r.vertical = 1
    move(r, 0.025)
    assert.equal(r.loss, 1)
  }
})
test('choice of route trades supplies for new allies, amber and a hunter', () => {
  const safe = make(),
    risk = make()
  for (const r of [safe, risk]) {
    disableItems(r)
    const fork = r.path.forks[0]
    r.s = fork.s
    r.water = 25
    r.energy = 31
    r.rescueEvent = true
    r.restIndex = 1
    r.x = fork.safe * (r === safe ? 5 : -5)
    move(r, 0.1)
  }
  assert.equal(safe.path.forks[0].chosen, 'safe')
  assert.equal(risk.path.forks[0].chosen, 'risk')
  assert.ok(safe.water > risk.water && safe.energy > risk.energy)
  assert.equal(risk.group.length - safe.group.length, 6)
  assert.equal(risk.pearls, 2)
  assert.ok(risk.active.some((it) => it.kind === 'hunter'))
})
test('a grazing group eats shared food, then draws a hunter away unless called', () => {
  const r = make()
  disableItems(r)
  const hunter = r.path.items.find((i) => i.prey)!
  const prey = hunter.prey!,
    food = prey.pasture!
  r.s = prey.s - 44
  r.rescueEvent = true
  r.restIndex = 1
  r.active.push(prey, hunter, food)
  r.x = prey.x > 0 ? -10 : 10
  move(r, 5)
  assert.ok(share(food, 3) < 1 && share(food, 120) < share(food, 3))
  assert.equal(stalking(hunter), prey)
  assert.ok(Math.abs(prey.x - food.x) < 3)
  const x = hunter.x
  r.call()
  assert.ok(prey.used)
  assert.equal(stalking(hunter), undefined)
  assert.equal(r.pearls, 2)
  move(r, 0.65)
  assert.ok(Math.abs(hunter.x - r.x) < Math.abs(x - r.x))
  assert.ok(r.events.some((e) => e.type === 'wildlife'))
})
test('same seed and decisions yield the identical field record including events', () => {
  const a = play(make())
  const b = play(make())
  assert.deepEqual(a, b)
  assert.equal(a.win, true)
  assert.ok(a.peak >= a.survived && a.survived > 0)
  assert.equal(a.perks.length, 2)
})
for (const w of worlds)
  test(w.title + ' can be completed using only normal inputs and offered choices', () => {
    const r = make(w.id, 352110)
    const record = play(r)
    assert.equal(record.win, true)
    assert.equal(record.survived + record.loss, r.joined + 3)
    assert.ok(record.foal && record.rescues > 0)
    assert.equal(record.crossings, 2)
    assert.ok(record.duration > 110 && record.duration < 265)
    assert.equal(record.distance, record.length)
    assert.ok(record.peak <= MAX_HERD)
    assert.equal(
      Object.values(record.count).reduce((a, b) => a + b, 0),
      record.survived
    )
  })
