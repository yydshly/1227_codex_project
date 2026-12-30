import assert from 'node:assert/strict'
import test from 'node:test'
import { child, type Savanna } from '../src/free/model'
import { order, fallen } from '../src/free/life'
import { create, STEP, tick, updateHints, weatherDuration } from '../src/free/simulation'
import { fieldReady, growth, startGeneration, elephantGuard } from '../src/free/generations'
import { parse } from '../src/free/save'
import { dodge } from '../src/free/chase'
import { fieldNotes } from '../src/free/ecoUi'

const restore = (s: Savanna) => parse(JSON.stringify(s))
function pair(s: Savanna, id: number) {
  const { x, z } = s.sites[id]
  Object.assign(s.animals[0], { x, z })
  Object.assign(child(s)!, { x: x + 1.8, z })
}
function betweenLessons(mode: 'gnu' | 'lion') {
  const s = create(42, mode)
  s.home = 3
  s.level = 1
  s.sites[3].active = true
  if (s.pride) Object.assign(s.pride, { follow: true, shared: 3, taught: true })
  const e = s.eco!
  e.trips = [6]
  e.step = 3
  e.refuge = [33]
  e.springs = [6]
  child(s)!.age = 0.39
  pair(s, 33)
  return s
}

test('Waiting and stocking the den cannot replace the young animal’s work', () => {
  const s = create(42, 'lion')
  const k = child(s)!
  Object.assign(s.pride!, { follow: true, shared: 3, taught: true })
  s.t = 900
  for (let i = 0; i < 240; i++) growth(s, 1)
  assert.equal(k.age, 0.49)
  assert.equal(fieldReady(s), false)
  order(s, 'quarry:gnu')
  assert.equal(s.pride!.choice, '')
  assert.deepEqual(s.eco!.trips, [])
  assert.equal(s.eco!.walked, 0)
  assert.equal(s.eco!.target, 5)
})

for (const mode of ['gnu', 'lion'] as const)
  test(mode + ' can lose, retry, save during the chase, and dodge one attack', () => {
    let s = betweenLessons(mode)
    order(s, 'play')
    assert.ok(restore(s).eco!.chase)
    for (let i = 0; i < 460; i++) tick(s)
    assert.equal(restore(s).eco!.chase, undefined)
    assert.equal(s.eco!.dodge, undefined)
    order(s, 'play')
    let reloaded = false
    for (let i = 0; i < 500 && s.eco!.chase; i++) {
      const q: NonNullable<import('../src/free/model').Ecology['chase']> = s.eco!.chase!
      if (q.phase === 'mark' && !reloaded) {
        s = restore(s)
        assert.deepEqual(s.eco!.chase, q)
        reloaded = true
      }
      const dx = q.round === 1 ? -1 : 1
      const move = q.phase === 'mark' && Math.abs(s.animals[0].x - q.aim.x) < 3.6
      tick(s, { x: move ? dx : 0, z: 0, sprint: false })
    }
    assert.ok(reloaded)
    assert.equal(s.eco!.dodge, 'ready')
    s = restore(s)
    assert.ok(!dodge(s, s.animals[0]))
    assert.ok(dodge(s, child(s)!))
    assert.ok(!dodge(s, child(s)!))
    order(s, 'play')
    assert.ok(!s.eco!.chase)
  })

test('A sheltered family gets no escape alert. Across the river a closer ford is suggested instead', () => {
  const s = betweenLessons('lion'),
    e = s.eco!
  s.weather = 'fire'
  s.weatherLeft = 22
  s.fires = [{ x: -15, z: -39, r: 1.8 }]
  growth(s, STEP)
  updateHints(s)
  assert.ok(e.sheltered)
  assert.doesNotMatch(s.alert, /火线|避火/)
  pair(s, 24)
  updateHints(s)
  assert.match(s.alert, /南岸浅滩/)
  s.weather = 'rain'
  growth(s, STEP)
  s.weather = 'fire'
  growth(s, STEP)
  assert.equal(e.sheltered, false)
})

test('A new calf must earn its own growth and lessons while the family keeps its work on the land', () => {
  const s = betweenLessons('gnu'),
    e = s.eco!
  s.t = 180
  e.work = 145
  e.walked = 240
  e.stops = [6, 8, 5]
  e.dodge = 'ready'
  child(s)!.hp = 0
  fallen(s)
  assert.ok(!child(s))
  s.t += 140
  Object.assign(s.animals[0], { x: -27, z: 20 })
  s.hay = 3
  order(s, 'use')
  assert.ok(child(s))
  assert.equal(e.work, 0)
  assert.deepEqual(e.trips, [])
  assert.equal(e.dodge, undefined)
  assert.equal(e.born, s.t)
  assert.equal(e.walked, 0)
  assert.deepEqual(e.stops, [])
  assert.deepEqual(restore(s).eco!.refuge, [33])
})

test('Seed moisture survives a reload and expires without erasing the first delivery', () => {
  let s = betweenLessons('lion')
  s.generation = 4
  s.home = 23
  s.sites[23].active = true
  startGeneration(s)
  pair(s, 22)
  order(s, 'use')
  assert.equal(s.eco!.timer, 36)
  pair(s, s.eco!.route[1])
  order(s, 'use')
  pair(s, 22)
  order(s, 'use')
  assert.equal(s.eco!.step, 3)
  s.animals[0].speed = 9
  growth(s, 10)
  s = restore(s)
  assert.equal(s.eco!.timer, 17)
  growth(s, 10)
  assert.equal(s.eco!.step, 2)
  assert.equal(s.eco!.target, 22)
  assert.deepEqual(s.eco!.nursery, [])
})

test('Family memory stays across the fourth season and later droughts remain bounded', () => {
  const s = betweenLessons('gnu')
  s.eco!.friends = 1
  const first = weatherDuration(s, 'drought')
  for (let i = 2; i <= 18; i++) {
    s.generation = i
    startGeneration(s)
    assert.ok(elephantGuard(s, child(s)!))
    assert.ok(!elephantGuard(s, child(s)!))
    if (i === 5) assert.ok(weatherDuration(s, 'drought') > first)
    assert.equal(restore(s).eco!.rescued, i - 1)
  }
  assert.equal(weatherDuration(s, 'drought'), first + 21)
  assert.match(fieldNotes(restore(s)), /豆芽的家人/)
})

test('Invalid saved routes, chase counters and references are rejected before play resumes', () => {
  const s = betweenLessons('lion')
  order(s, 'play')
  assert.ok(restore(s).eco!.chase)
  for (const corrupt of [
    { route: [1, 6, 33, 33] },
    { trips: [3] },
    { enemy: 999 },
    { chronicle: ['<p>'] },
    { chase: { ...s.eco!.chase, score: 4 } },
  ]) {
    const testSave = structuredClone(s)
    Object.assign(testSave.eco!, corrupt)
    assert.throws(() => restore(testSave))
  }
})
