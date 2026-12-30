import test from 'node:test'
import assert from 'node:assert/strict'
import { create, STEP, tick } from '../src/free/simulation'
import { child, dist, riverX, riverHalf, type Savanna } from '../src/free/model'
import {
  guide,
  initLearning,
  learned,
  learnFrom,
  lessonHint,
  lessonProgress,
  shield,
  updateLearning,
  validLearning,
} from '../src/free/learning'
import { order } from '../src/free/life'
import { parse } from '../src/free/save'

function family() {
  const s = create(42),
    p = s.animals[0],
    k = child(s)!
  initLearning(k)
  return { s, p, k }
}
function visit(s: Savanna, name: string) {
  const site = s.sites.find((a) => a.name === name)!
  for (const [i, a] of [s.animals[0], child(s)!].entries()) {
    a.x = site.x + i * 1.8
    a.z = site.z
  }
  return site
}

test('A 1.5 calf retains eligibility, new calves need real practice even as adults', () => {
  const { s, k } = family()
  delete k.memory
  const old = parse(JSON.stringify(s))
  assert.ok(learned(old))
  assert.equal(child(old)?.memory, undefined)
  initLearning(k)
  k.age = 1
  k.bond = 100
  assert.equal(learned(s), false)
  assert.match(lessonHint(s), /饮水/)
  learnFrom(s, 'drink')
  assert.equal(learned(s), false)
  const pond = visit(s, '琥珀潭')
  k.x += 14
  learnFrom(s, 'drink')
  assert.equal(learned(s), false)
  k.x = pond.x + 1.8
  learnFrom(s, 'drink')
  assert.ok(learned(s))
  assert.equal(lessonProgress(s, 'water'), '已学会')
  assert.ok(learned(parse(JSON.stringify(s))))
})

test('Remember separate feeding grounds, even across a save and a change of lesson', () => {
  const { s, k } = family()
  order(s, 'lesson:grass')
  k.age = 1
  const a = visit(s, '青穗坡')
  learnFrom(s, 'graze')
  learnFrom(s, 'graze')
  assert.equal(learned(s), false)
  assert.deepEqual(k.memory!.grass, [a.id])
  assert.match(lessonHint(s), /1\/2/)
  assert.ok(!lessonHint(s).includes(a.name))
  const next = parse(JSON.stringify(s))
  order(next, 'lesson:water')
  const b = visit(next, '星草坪')
  learnFrom(next, 'graze')
  assert.equal(learned(next), false)
  order(next, 'lesson:grass')
  assert.equal(learned(next), true)
  assert.deepEqual(child(next)!.memory!.grass, [a.id, b.id])
})

test('Tapping a route and using resources teaches two skills without shortcuts', () => {
  const s = create(42),
    k = child(s)!
  order(s, 'lesson:grass')
  function feedAt(x: number, z: number) {
    s.destination = { x, z }
    for (let i = 0; i < 25 / STEP && s.destination; i++) tick(s)
    assert.ok(dist(s.animals[0], { x, z }) < 1)
    for (let i = 0; i < 1 / STEP; i++) tick(s)
    order(s, 'use')
  }
  feedAt(6, 16)
  assert.match(s.feed, /寻草 1\/2/)
  feedAt(6, 16)
  assert.equal(s.meals, 2)
  assert.equal(k.memory!.grass.length, 1)
  feedAt(-10, 10)
  assert.equal(s.drinks, 1)
  assert.equal(lessonProgress(s, 'water'), '已学会')
  assert.match(s.feed, /学会识水/)
  assert.doesNotMatch(s.feed, /学会寻草/)
  assert.equal(learned(s), false)
  feedAt(-12, 58)
  assert.equal(k.memory!.grass.length, 2)
  assert.match(s.feed, /学会寻草/)
  assert.ok(learned(s))
  assert.ok(k.memory!.path > 60)
  assert.ok(k.memory!.visits.length >= 3)
  assert.ok(k.age > 0 && k.age < 0.32 && s.eco!.walked > 40)
  assert.ok(learned(parse(JSON.stringify(s))))
})

test('A thirsty family can follow the calf to usable water, recall it, or change course', () => {
  const { s, p, k } = family()
  const pond = visit(s, '琥珀潭')
  learnFrom(s, 'drink')
  p.x = 0
  p.z = 26
  k.x = 1
  k.z = 26
  s.water = 20
  s.waypoint = { x: 26, z: 14, name: '标记地点' }
  const first = dist(k, pond)
  for (let i = 0; i < 48; i++) assert.ok(guide(s, k, STEP))
  assert.ok(dist(k, pond) < first - 4)
  assert.ok(dist(k, p) < 7)
  assert.equal(k.memory!.lead, pond.id)
  assert.match(lessonHint(s), /琥珀潭/)
  assert.equal(s.waypoint.name, '标记地点')
  pond.stock = 0
  guide(s, k, STEP)
  assert.notEqual(k.memory!.lead, pond.id)
  order(s, 'call')
  assert.equal(guide(s, k, STEP), false)
  assert.equal(k.memory!.lead, -1)
})

test('Calf only leads to edible grass and turns back when fire approaches', () => {
  const { s, p, k } = family()
  const a = visit(s, '星草坪')
  learnFrom(s, 'graze')
  const b = visit(s, '青穗坡')
  learnFrom(s, 'graze')
  p.x = 0
  p.z = 26
  k.x = 1
  k.z = 26
  s.food = 21
  a.stock = 0
  assert.equal(guide(s, k, STEP), true)
  assert.equal(k.memory!.lead, b.id)
  s.fires = [{ x: k.x, z: k.z, r: 3 }]
  assert.equal(guide(s, k, STEP), false)
  assert.equal(k.memory!.lead, -1)
})

test('At a shallow crossing the guide waits until the family can actually drink', () => {
  const { s, p, k } = family()
  visit(s, '琥珀潭')
  learnFrom(s, 'drink')
  const ford = s.sites.find((a) => a.name === '南岸浅滩')!
  p.z = k.z = ford.z
  p.x = k.x = riverX(p.z) - riverHalf(p.z) - 3
  s.water = 18
  assert.equal(guide(s, k, STEP), true)
  assert.equal(k.memory!.lead, ford.id)
  p.x += 1.5
  assert.equal(guide(s, k, STEP), false)
  assert.equal(k.memory!.lead, -1)
  order(s, 'use')
  assert.equal(s.drinks, 1)
})

test('Staying in a guard formation alone does not teach a calf to protect the family', () => {
  const { s, p, k } = family()
  order(s, 'lesson:courage')
  order(s, 'formation')
  for (let i = 0; i < 90; i++) tick(s)
  assert.equal(learned(s), false)
  assert.equal(shield(s, p), false)
  learnFrom(s, 'guard')
  assert.equal(learned(s), true)
  const x = k.x
  k.x += 23
  assert.equal(shield(s, p), false)
  k.x = x
  assert.equal(shield(s, p), true)
  const copy = parse(JSON.stringify(s))
  learnFrom(copy, 'guard')
  assert.equal(shield(copy, copy.animals[0]), false)
  assert.equal(learned(copy), true)
  assert.ok(validLearning(child(copy)!))
})

test('A guarded hit teaches the calf to block one later attack, including after a save', () => {
  const s = create(2)
  order(s, 'formation')
  function attack(game: Savanna) {
    const p = game.animals[0],
      k = child(game)!,
      lion = game.animals.find((a) => a.kind === 'lion')!
    k.x = p.x + 3
    k.z = p.z
    Object.assign(lion, {
      x: p.x,
      z: p.z - 0.5,
      cd: 0,
      target: p.id,
      action: 'pounce',
      aim: { x: p.x, z: p.z },
      timer: 0.6,
    })
    tick(game)
    return p.hp
  }
  const hp = attack(s)
  assert.ok(hp < 100)
  assert.match(s.feed, /学会护群/)
  assert.doesNotMatch(s.feed, /学会识水/)
  assert.equal(learned(s), false)
  order(s, 'lesson:courage')
  assert.ok(learned(s))
  assert.equal(child(s)!.memory!.spent, false)
  const next = parse(JSON.stringify(s))
  assert.equal(attack(next), hp)
  assert.equal(child(next)!.memory!.spent, true)
  assert.ok(attack(next) < hp)
})

test('Only actual travelling with the family accelerates growth and each place counts once', () => {
  const { s, p, k } = family()
  p.speed = 5
  for (let i = 0; i < 120; i++) updateLearning(s, STEP)
  assert.equal(k.age, 0)
  for (let i = 0; i < 30; i++) {
    p.x += 0.1
    k.x += 0.1
    updateLearning(s, STEP)
  }
  assert.ok(k.age > 0)
  assert.ok(Math.abs(3 - k.memory!.path) < 0.001)
  const d = visit(s, '双树家园')
  updateLearning(s, STEP)
  p.speed = 0
  const before = k.age
  updateLearning(s, STEP)
  assert.equal(k.age, before)
  assert.deepEqual(k.memory!.visits, [d.id])
  k.x += 18
  p.x++
  p.speed = 5
  updateLearning(s, STEP)
  assert.equal(k.age, before)
})

test('Save validation rejects duplicated and unrelated locations or impossible shield flags', () => {
  const { s, k } = family()
  assert.equal(validLearning(k), true)
  const original = k.memory!
  const grass = s.sites.find((a) => a.kind === 'grass')!.id
  for (const patch of [
    { grass: [grass, grass] },
    { water: grass },
    { lead: 999 },
    { spent: true },
    { path: NaN },
    { last: { x: 4123, z: 5 } },
  ]) {
    k.memory = { ...original, ...patch }
    assert.equal(validLearning(k), false)
  }
})
