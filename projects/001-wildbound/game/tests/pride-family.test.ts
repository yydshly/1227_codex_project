import test from 'node:test'
import assert from 'node:assert/strict'
import { create, tick, updateHints, STEP } from '../src/free/simulation'
import { child, dist, type Quarry } from '../src/free/model'
import { order } from '../src/free/life'
import { fieldReady, guidePoint } from '../src/free/generations'
import { walkable } from '../src/free/range'
import { parse } from '../src/free/save'

// Replay the four-generation browser session with the same inputs and 30 Hz clock.
// Each stop uses a visible landmark, quest marker or moving quarry.
test('Lionesses can raise four successive heirs from a fresh den and keep their changes to the savanna', () => {
  let s = create(42, 'lion')
  const den = s.home
  function wait(seconds: number, stop?: () => boolean) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      tick(s)
      if (s.status === 'ended' || !child(s)) assert.fail(s.reason || s.feed)
      if (stop?.()) break
    }
  }
  function press(key: string, delay = 0) {
    order(s, key)
    updateHints(s)
    wait(delay)
  }
  function go(marker: number | 'route' | 'home', useAfterArrival?: number) {
    const target = marker === 'route' ? guidePoint(s) : s.sites[marker === 'home' ? s.home : marker]
    assert.ok(target, s.hint)
    s.destination = walkable(s.animals[0], target)
    wait(65, () => !s.destination)
    assert.ok(!s.destination, 'Could not reach ' + marker)
    wait(0.64)
    if (useAfterArrival !== undefined) press('use', useAfterArrival)
  }
  function stalk() {
    const l = s.pride!
    if (!l.sneak) press('formation')
    press('call')
    for (let i = 0; i < 35 && !l.ready && l.prey; i++) {
      const target = s.animals.find((a) => a.id === l.prey)
      assert.ok(target)
      s.destination = walkable(s.animals[0], target)
      wait(0.62, () => l.ready)
    }
    wait(0.18)
  }
  function hunt(delay: number) {
    stalk()
    press('charge', delay)
  }
  function guard() {
    go('route', 0)
    wait(5, () => {
      const thief = s.animals.find((a) => a.id === s.eco!.enemy)
      return !!thief && dist(s.animals[0], thief) < 11
    })
    assert.ok(s.eco!.enemy)
    press('call', 2)
    assert.equal(s.eco!.enemy, 0)
  }
  function handover(prey: Quarry, delay: number) {
    const e = s.eco!,
      heir = child(s)!,
      generation = s.generation
    assert.ok(fieldReady(s), s.hint)
    assert.equal(e.step, e.route.length)
    assert.equal(e.trips.length, 2)
    assert.equal(heir.age, 1)
    assert.equal(s.pride!.shared, 3)
    assert.ok(s.pride!.taught)
    stalk()
    press('care', delay)
    assert.equal(s.pride!.trial, prey, s.feed)
    go('home', 0)
    assert.equal(s.status, 'victory', s.feed)
    assert.equal(s.generation, generation + 1)
    assert.equal(s.animals[0].id, heir.id)
    assert.equal(s.family.length, generation)
    assert.ok(s.pride!.skills.includes(prey))
    assert.deepEqual(s.eco!.trips, [])
    assert.equal(s.pride!.shared, 0)
    assert.equal(parse(JSON.stringify(s)).generation, s.generation)
    s.status = 'playing' // Continue on the handover screen.
  }

  // Feeding and demonstrating a hunt no longer mature the first cub.
  hunt(2)
  press('use', 1.9)
  press('care')
  go('home', 1.4)
  press('use', 3)
  press('care', 0.7)
  hunt(1)
  go('home', 2)
  assert.equal(s.pride!.shared, 3)
  assert.ok(s.pride!.taught)
  assert.ok(child(s)!.age < 0.35)
  assert.ok(!fieldReady(s))
  go('route', 1.8)
  go('route', 2)
  go('route', 3)
  assert.deepEqual(s.eco!.springs, [6])
  assert.deepEqual(s.eco!.refuge, [33])
  go('route', 9)
  hunt(1.4)
  go('home', 1.4)
  go(0, 3)
  go('route', 1)
  go('route', 2.3)
  press('call', 4)
  go('route')
  wait(11)
  assert.equal(s.weather, 'fire')
  assert.ok(s.eco!.sheltered)
  assert.ok(!fieldReady(s))
  go(6, 13)
  assert.ok(s.eco!.firePassed)
  wait(4)
  handover('zebra', 1)
  assert.ok(s.t > 150)

  // Miss the first pounce, then let the hyena scare the elephant calf.
  assert.equal(s.eco!.story, 'elephant')
  hunt(1)
  go('home', 1.3)
  press('use', 2)
  press('care', 0.8)
  hunt(1.25)
  go('home', 1.4)
  press('use', 2)
  press('care', 1)
  go('route', 3.25)
  assert.ok(s.eco!.enemy)
  wait(5)
  assert.equal(s.eco!.trust, 0)
  const escort = s.eco!.escort
  s = parse(JSON.stringify(s))
  assert.equal(s.eco!.escort, escort)
  assert.equal(s.eco!.trust, 0)
  press('use', 1)
  assert.ok(s.eco!.trust > 0)
  go('route', 2)
  go('route', 2)
  assert.equal(s.eco!.friends, 1)
  assert.match(s.eco!.chronicle[0], /受惊的豆芽/)
  go('route', 4)
  hunt(1.2)
  go('home', 3)
  guard()
  go(15, 6)
  go(20, 6)
  handover('gazelle', 0.9)

  // The reunited herd protects the third family on the way back from a hunt.
  assert.equal(s.eco!.story, 'passage')
  assert.ok(s.eco!.shield)
  wait(2)
  hunt(1.25)
  wait(2.4)
  go('home', 1.5)
  press('use', 1.2)
  press('care', 1)
  go('route', 1)
  assert.equal(s.eco!.rescued, 1)
  assert.ok(!s.eco!.shield)
  go('route')
  assert.equal(s.eco!.step, 2)
  go('route', 1.4)
  assert.equal(s.home, 23)
  assert.ok(!s.sites[den].active)
  assert.equal(s.eco!.crossings, 1)
  wait(3)
  go('route', 2)
  hunt(1)
  go('home', 1.4)
  go(25, 1.5)
  go(27)
  wait(3)
  go(29, 6)
  go('route', 1.55)
  press('call', 2.8)
  go(30)
  wait(2)
  go(29, 9)
  press('quarry:gnu', 1)
  handover('gnu', 1.3)

  // Two water deliveries restore the eastern pasture before the next fire.
  assert.equal(s.eco!.story, 'seeds')
  assert.equal(s.home, 23)
  const pasture = s.eco!.route[1]
  hunt(1)
  go('home', 1.25)
  press('use', 2.8)
  press('care', 1)
  go('route', 1.4)
  go('route', 1.3)
  assert.equal(s.eco!.step, 2)
  assert.deepEqual(s.eco!.nursery, [])
  go('route', 1.3)
  go('route', 1.4)
  assert.deepEqual(s.eco!.nursery, [pasture])
  go(22, 2.4)
  go('route', 2.4)
  hunt(1.2)
  go('home', 1.4)
  guard()
  go(25)
  wait(3)
  go(29, 5)
  wait(7)
  handover('zebra', 1.2)
  assert.equal(s.generation, 5)
  assert.equal(s.eco!.story, 'call')
  assert.equal(s.eco!.saga!.choice, -1)
  const memories = parse(JSON.stringify(s)).eco!.chronicle.join(' ')
  for (const detail of ['象足井', '豆芽', '雨季家园', s.sites[pasture].name])
    assert.ok(memories.includes(detail))
  assert.equal(s.home, 23)
  assert.deepEqual(s.eco!.nursery, [pasture])
  assert.deepEqual(s.eco!.springs, [6])
  assert.deepEqual(s.eco!.refuge, [33])
  assert.equal(s.eco!.crossings, 1)
  assert.equal(s.eco!.friends, 1)
  assert.deepEqual(s.pride!.skills, ['zebra', 'gazelle', 'gnu'])
})
