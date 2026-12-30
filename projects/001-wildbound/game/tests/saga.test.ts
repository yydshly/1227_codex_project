import test from 'node:test'
import assert from 'node:assert/strict'
import { familySample } from '../src/free/tryFamily'
import { currentPlan, weave, type Share } from '../src/free/sagaBook'
import { sagaInfo, sagaUse, tickSaga, sagaInput, sagaProgress } from '../src/free/saga'
import { startGeneration } from '../src/free/generations'
import { ecology } from '../src/free/ecology'
import { child, type Savanna } from '../src/free/model'
import { order } from '../src/free/life'
import { parse } from '../src/free/save'
import { rushGoal } from '../src/free/stampede'

const reload = (s: Savanna) => parse(JSON.stringify(s))
test('The fifth-generation fork responds to lived history, fire and wildlife pressure', () => {
  const s = familySample(5),
    e = s.eco!
  // Restore a settled watershed after the opening hunt in the sample.
  for (const b of e.basins) {
    b.pressure = 0
    b.wet = 75
    b.burn = 0
  }
  s.weather = 'sun'
  assert.equal(weave(s, []).id, 'call')
  e.past!.calmed = false
  assert.notEqual(weave(s, []).id, 'call')
  e.basins[1].pressure = 100
  assert.equal(weave(s, []).id, 'silence')
  e.basins[1].pressure = 0
  e.basins[2].burn = 50
  assert.equal(weave(s, []).id, 'cinders')
  assert.equal(reload(s).eco!.saga!.id, 'call')
})

test('Both sample families can start on the spot. Prices and routes lock once even after reload', () => {
  for (const gen of [5, 10] as const) {
    const s = familySample(gen)
    const plan = currentPlan(s.eco!.saga!)
    s[plan.price] = plan.amount - 1
    assert.ok(sagaInfo(s)!.options[0].blocked)
    order(s, 'path:0')
    assert.equal(s.eco!.saga!.choice, -1)
    s[plan.price] = 100
    order(s, 'path:0')
    const t = reload(s)
    order(t, 'path:1')
    order(t, 'path:0')
    assert.equal(t.eco!.saga!.choice, 0)
    assert.equal(t[plan.price], 100 - plan.amount)
    order(t, 'use')
    assert.equal(t.eco!.saga!.phase, 'echo')
    order(t, 'call')
    assert.equal(t.eco!.saga!.count, 0)
    tickSaga(t, 2)
    order(t, 'call')
    assert.equal(reload(t).eco!.saga!.count, 1)
    assert.equal(familySample(gen).eco!.saga!.choice, -1)
  }
})

test('A near-adult taught cub stays with the hunt and a separated adult can rejoin', () => {
  const s = familySample(10)
  const l = s.pride!,
    k = child(s)!
  l.shared = 3
  l.taught = true
  k.age = 0.99
  s.care = 0
  order(s, 'care')
  assert.ok(l.follow)
  l.follow = false
  k.age = 1
  order(s, 'care')
  assert.ok(l.follow)
  assert.equal(k.timer, 0)
})

test('Save validation rejects mismatched records, imaginary jobs, altered routes and early lessons', () => {
  const s = familySample(10)
  order(s, 'path:1')
  for (const mutate of [
    (b: Savanna) => (b.eco!.saga!.records[0].gen = 10),
    (b: Savanna) => (b.eco!.saga!.phase = 'quiet' as const),
    (b: Savanna) => (b.eco!.route[1] = 3),
    (b: Savanna) => (b.eco!.saga!.mentor = 1),
    (b: Savanna) => (b.eco!.past!.vow = 'kin' as const),
  ]) {
    const a = reload(s)
    mutate(a)
    assert.throws(() => reload(a))
  }
})

// Isolate the chapter logic here. Movement and survival are exercised in
// gnu-family.test.ts. Resolve each live challenge at its saved marker.
function resolveTenth(side: Share) {
  const s = familySample(10),
    e = s.eco!,
    k = child(s)!,
    p = s.animals[0]
  order(s, 'path:' + side)
  for (let i = 0; i < 3; i++) {
    const d = s.sites[e.route[i]]
    p.x = k.x = d.x
    p.z = k.z = d.z
    assert.ok(sagaUse(s, true))
    for (let j = 0; j < 650 && e.step === i; j++) {
      const a = rushGoal(s)
      if (a) {
        p.x = a.x
        p.z = a.z
      }
      tickSaga(s, 1 / 30)
      if (
        (e.saga!.phase === 'echo' && e.saga!.left < 1.5) ||
        (e.enemy && s.animals.some((a) => a.id === e.enemy && a.action === 'warn'))
      )
        sagaInput(s, 'call')
    }
    assert.equal(e.step, i + 1, sagaProgress(s))
    reload(s)
  }
  assert.equal(e.saga!.records[0].side, side)
  s.generation++
  e.stock = 0
  s.water = 40
  startGeneration(s)
  assert.notEqual(s.eco!.story, 'testament')
  return reload(s)
}

test('The tenth generation can leave lasting habitat recovery or supplies for the next family', () => {
  const land = resolveTenth(0),
    kin = resolveTenth(1)
  assert.equal(land.eco!.past!.vow, 'land')
  assert.equal(kin.eco!.past!.vow, 'kin')
  assert.equal(kin.eco!.stock, 1)
  assert.equal(kin.water, 50)
  for (const s of [land, kin]) {
    s.eco!.basins[0].pressure = 70
    ecology(s, 1)
  }
  assert.ok(land.eco!.basins[0].pressure < kin.eco!.basins[0].pressure)
})

test('An interrupted old rotation can be read without replaying a first-generation story', () => {
  const s = familySample(5),
    e = s.eco!
  delete e.saga
  delete e.past
  e.story = 'spring'
  e.route = [25, 20, 28, 28]
  e.step = 2
  e.target = 28
  const t = reload(s)
  assert.ok(t.eco!.saga)
  assert.equal(t.eco!.saga!.choice, -1)
  assert.equal(t.eco!.step, 0)
  assert.deepEqual(t.eco!.basins, e.basins)
  assert.equal(t.pride!.shared, s.pride!.shared)
  assert.equal(child(t)!.age, child(s)!.age)
  reload(t)
})
