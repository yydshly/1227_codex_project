import test from 'node:test'
import assert from 'node:assert/strict'
import { create, tick, STEP } from '../src/free/simulation'
import { order, visit, fallen } from '../src/free/life'
import { child, herd, dist, LIMIT, riverX, type Savanna } from '../src/free/model'
import { deep } from '../src/free/range'
import { parse } from '../src/free/save'

function seconds(s: Savanna, n: number) {
  for (let i = 0; i < Math.round(n / STEP); i++) tick(s)
}
const load = (s: Savanna) => parse(JSON.stringify(s))
// Use the same move and interact commands as a tap on the ground and E.
function walkTo(s: Savanna, x: number, z: number) {
  s.destination = { x, z }
  for (let i = 0; i < 12 / STEP && s.destination; i++) tick(s)
  assert.ok(dist(s.animals[0], { x, z }) < 1)
  order(s, 'use')
}
test('Open savanna: waiting does not move the player or stop the wildlife clock', () => {
  const s = create(42),
    p = s.animals[0],
    animal = s.animals.find((a) => a.kind === 'egret')!
  const before = { ...p },
    bird = { ...animal }
  seconds(s, 4)
  assert.equal(dist(p, before), 0)
  assert.ok(dist(animal, bird) > 0.2)
  assert.ok(s.water < 59 && s.food < 66 && child(s)!.age > 0)
  s.destination = { x: 12, z: 20 }
  tick(s, { x: -1, z: 0, sprint: true })
  assert.ok(p.x < before.x && s.stamina < 100)
  assert.equal(s.destination, undefined)
})

test('Open savanna: nutrition, call and care have costs, cooldowns and finite stocks', () => {
  const s = create(42)
  const k = child(s)!
  const initial = s.food
  order(s, 'call')
  order(s, 'call')
  assert.equal(s.food, initial - 4)
  assert.equal(herd(s).length, 3)
  assert.equal(s.recruited, 1)
  const bond = k.bond
  order(s, 'care')
  order(s, 'care')
  assert.equal(k.bond, bond + 16)
  assert.equal(s.food, initial - 7)
  walkTo(s, 6, 16)
  const source = visit(s)!
  assert.equal(source.kind, 'grass')
  assert.ok(source.stock < 100)
  assert.equal(s.hay, 1)
  order(s, 'use')
  assert.equal(s.hay, 1)
  for (let i = 0; i < 5; i++) {
    seconds(s, 1)
    order(s, 'use')
  }
  assert.ok(source.stock >= 0 && source.stock < 22)
  assert.equal(s.hay, 4)
  walkTo(s, -10, 10)
  assert.equal(s.water, 100)
  assert.equal(s.drinks, 1)
})

test('Open savanna: upgrading an old family mid-journey and witnessing the next seasonal cycle', () => {
  const s = create(42)
  const founder = s.animals[0],
    first = child(s)!
  delete s.eco
  order(s, 'call')
  order(s, 'care')
  walkTo(s, 6, 16)
  seconds(s, 1)
  order(s, 'use')
  walkTo(s, -10, 10)
  walkTo(s, -27, 20)
  assert.ok(s.sites[s.home].active)
  assert.equal(s.hay, 0)
  seconds(s, 18)
  order(s, 'care')
  seconds(s, 63)
  assert.equal(s.weather, 'drought')
  assert.ok(first.age >= 1 && first.bond >= 60)
  order(s, 'use')
  assert.equal(s.status, 'victory')
  assert.equal(s.generation, 2)
  assert.equal(s.animals[0].id, first.id)
  assert.equal(founder.role, 'elder')
  assert.deepEqual(s.legacy, ['water'])
  const next = load(s),
    second = child(next)!
  const frozen = next.t
  seconds(next, 1)
  assert.equal(next.t, frozen)
  next.status = 'playing'
  assert.equal(next.eco?.story, 'elephant')
  order(next, 'lesson:grass')
  order(next, 'care')
  seconds(next, 22)
  order(next, 'care')
  seconds(next, 19)
  assert.equal(next.weather, 'fire')
  assert.ok(next.fires.length > 0)
  seconds(next, 36)
  assert.equal(next.weather, 'rain')
  assert.equal(next.day, 2)
  assert.equal(next.fires.length, 0)
  walkTo(next, -10, 10)
  walkTo(next, 6, 16)
  walkTo(next, -12, 58)
  walkTo(next, -27, 20)
  assert.equal(next.generation, 2)
  assert.equal(next.status, 'playing')
  assert.ok(second.age < 1)
  assert.equal(next.eco?.step, 0)
  assert.equal(next.family.length, 1)
  assert.equal(next.births, 2)
  assert.ok(next.animals.every((a) => Math.max(Math.abs(a.x), Math.abs(a.z)) <= LIMIT + 0.1))
  assert.equal(load(next).generation, 2)
})

test('Open savanna: elephant opens a spring while salt provides another option', () => {
  const s = create(42)
  const well = s.sites.find((a) => a.kind === 'well')!
  const elephant = s.animals.find((a) => a.kind === 'elephant')!
  elephant.x = well.x
  elephant.z = well.z
  seconds(s, 5)
  assert.ok(well.active && well.stock > 0 && s.dug)
  const second = s.sites.find((a) => a.kind === 'well' && !a.active)!
  const p = s.animals[0]
  p.x = second.x
  p.z = second.z
  order(s, 'use')
  assert.equal(second.active, false)
  s.salt = 2
  order(s, 'use')
  assert.equal(s.salt, 0)
  assert.ok(second.active && second.stock > 0)
})

// Fixture at the final fraction of a second before a lion commits its pounce.
function hunt() {
  const s = create(2),
    p = s.animals[0],
    k = child(s)!,
    lion = s.animals.find((a) => a.kind === 'lion')!
  s.t = 10
  k.x = 3
  k.z = 26
  s.animals = [p, k, lion]
  Object.assign(lion, { x: 0, z: 20, cd: 0, action: 'warn', timer: 0.25, aim: { x: 0, z: 26 }, target: p.id })
  return { s, p, k, lion }
}
test('Open savanna: grouping reduces damage, an active charge interrupts the predator', () => {
  const idle = hunt(),
    guard = hunt(),
    charge = hunt()
  order(guard.s, 'formation')
  order(charge.s, 'charge')
  for (const setup of [idle, guard, charge]) seconds(setup.s, 1)
  assert.ok(idle.p.hp < guard.p.hp && guard.p.hp < 100)
  assert.equal(charge.p.hp, 100)
  assert.equal(charge.s.defended, 1)
  assert.equal(charge.lion.action, 'stun')
  assert.ok(charge.s.stamina < 100 && charge.s.charge > 0)
})

test('Open savanna: a drink at the starting pool opens a real opportunity to save a zebra', () => {
  const s = create(42)
  order(s, 'call')
  walkTo(s, -10, 10)
  const prior = herd(s).length
  while (s.t < 18 && !s.alert.includes('救下')) tick(s)
  assert.ok(s.alert.includes('救下'))
  seconds(s, 0.85)
  order(s, 'charge')
  seconds(s, 0.6)
  assert.equal(herd(s).length, prior + 1)
  assert.ok(herd(s).some((a) => a.kind === 'zebra' && a.rescued))
  assert.equal(load(s).defended, 1)
})
test('Open savanna: a rescue creates a companion that can avert a later hit exactly once', () => {
  const { s, p, lion } = hunt()
  const wild = create(42).animals.find((a) => a.kind === 'zebra')!
  wild.x = 0
  wild.z = 16
  lion.target = wild.id
  s.animals.push(wild)
  order(s, 'charge')
  seconds(s, 0.6)
  assert.ok(wild.rescued)
  assert.equal(wild.role, 'herd')
  const stored = load(s)
  const same = stored.animals.find((a) => a.id === wild.id)!
  const next = stored.animals.find((a) => a.id === lion.id)!
  const r = stored.animals[0]
  for (let i = 0; i < 3; i++) {
    Object.assign(same, { x: r.x + 3, z: r.z + 1 })
    Object.assign(next, {
      x: r.x,
      z: r.z - 0.5,
      cd: 0,
      target: r.id,
      action: 'pounce',
      aim: { x: r.x, z: r.z },
      timer: 0.6,
    })
    tick(stored)
    assert.ok(!same.rescued)
    assert.equal(r.hp, i < 2 ? p.hp : p.hp - 30)
    assert.equal(child(stored)!.memory!.spent, i > 0)
  }
})
test('Open savanna: a fatal attack without a successor produces a valid final save', () => {
  const { s, p } = hunt()
  p.hp = 1
  seconds(s, 1)
  assert.equal(s.status, 'ended')
  assert.equal(load(s).animals[0].hp, 0)
  const at = s.t
  order(s, 'care')
  seconds(s, 1)
  assert.equal(s.t, at)
})
test('Open savanna: a grown calf can lead if a parent falls', () => {
  const { s, p, k } = hunt()
  p.hp = 1
  k.age = 1
  seconds(s, 1)
  assert.equal(s.status, 'playing')
  assert.equal(s.generation, 2)
  assert.equal(s.animals[0].id, k.id)
  assert.ok(!s.animals.includes(p))
  assert.equal(child(load(s)), undefined)
})
test('Open savanna: loss is recorded, raising another calf costs reserves and a nest', () => {
  const s = create(42),
    k = child(s)!
  k.hp = 0
  fallen(s)
  assert.equal(child(s), undefined)
  assert.ok(s.log.some((x) => x.text.includes(k.name)))
  const d = s.sites.find((a) => a.kind === 'den')!
  s.animals[0].x = d.x
  s.animals[0].z = d.z
  s.hay = 2
  order(s, 'use')
  order(s, 'use')
  assert.equal(child(s), undefined)
  const food = s.food,
    water = s.water
  s.hay = 1
  order(s, 'use')
  assert.notEqual(child(s)!.id, k.id)
  assert.equal(s.hay, 0)
  assert.equal(s.water, water - 15)
  assert.equal(s.food, food - 15)
  assert.equal(s.births, 2)
})
test('Open savanna: recall brings an isolated calf back within care range', () => {
  const s = create(42),
    k = child(s)!
  k.x = 14
  order(s, 'care')
  assert.equal(s.care, 0)
  order(s, 'call')
  seconds(s, 2)
  assert.ok(dist(k, s.animals[0]) < 8)
  order(s, 'care')
  assert.ok(s.care > 0)
})
test('Open savanna: both fords stay safe, the channel between them drains stamina', () => {
  const s = create(42)
  const fords = s.sites.filter((a) => a.kind === 'ford')
  assert.equal(fords.length, 2)
  assert.ok(fords.every((d) => !deep(d)))
  s.animals[0].z = 0
  s.animals[0].x = riverX(0)
  assert.ok(deep(s.animals[0]))
  seconds(s, 2)
  assert.ok(s.animals[0].z > 0 && s.stamina < 100)
})
test('Open savanna: saved weather, AI and herd decisions resume deterministically', () => {
  const s = create(354)
  order(s, 'call')
  seconds(s, 5)
  const copy = load(s)
  seconds(copy, 10)
  seconds(s, 10)
  assert.deepEqual(load(copy), load(s))
  for (const bad of [
    { animals: [] },
    { version: 0 },
    { home: 0 },
    { water: 101 },
    { weather: 'unknown' },
    { destination: { x: Infinity, z: 9 } },
  ]) {
    assert.throws(() => parse(JSON.stringify({ ...s, ...bad })))
  }
  const a = load(s)
  a.animals[1].name = '<img>'
  assert.throws(() => load(a))
  a.animals[1].name = '栗子'
  a.animals[1].id = a.animals[0].id
  assert.throws(() => load(a))
})

test('Open savanna: autonomous foraging harvests local grass and feeds the family', () => {
  const s = create(42)
  order(s, 'call')
  order(s, 'formation')
  order(s, 'formation')
  assert.equal(s.formation, 'forage')
  const grass = s.sites.find((d) => d.name === '青穗坡')!
  const food = s.food
  seconds(s, 10)
  assert.ok(s.food > food)
  assert.ok(grass.stock < 100)
  assert.equal(s.hay, 0)
})

test('Open savanna: a den consumes resources, protects its inhabitants and can move', () => {
  const s = create(42)
  const [first, second] = s.sites.filter((d) => d.kind === 'den')
  const p = s.animals[0]
  p.x = first.x
  p.z = first.z
  order(s, 'use')
  assert.equal(s.home, -1)
  s.hay = 8
  s.salt = 2
  for (let i = 1; i <= 3; i++) {
    order(s, 'use')
    assert.equal(s.level, i)
  }
  tick(s)
  assert.equal(s.protected, true)
  assert.equal(s.salt, 0)
  assert.equal(s.hay, 2)
  p.x = second.x
  p.z = second.z
  order(s, 'use')
  assert.equal(s.home, second.id)
  assert.equal(s.hay, 0)
  assert.equal(first.active, false)
  assert.equal(second.active, true)
  assert.equal(load(s).home, second.id)
})

test('Open savanna: the maturity line finishes before an immediate handover', () => {
  const s = create(2412)
  delete s.eco
  order(s, 'call')
  s.hay = 2
  const den = s.sites[3]
  const k = child(s)!
  const p = s.animals[0]
  p.x = k.x = den.x
  p.z = k.z = den.z
  k.bond = 88
  k.memory!.water = 0
  k.age = 0.928
  s.nextBirth = 0
  order(s, 'use')
  seconds(s, 0.4)
  const announced = s.voice
  assert.equal(announced?.line, 'home')
  while (k.age < 1 && s.t < 9) tick(s)
  assert.ok(s.t - announced!.at > 4)
  order(s, 'use')
  assert.equal(s.voice?.line, 'inherit')
  assert.equal(s.generation, 2)
})

test('Open savanna: sustained movement respects boundaries and thirst eventually ends a stranded run', () => {
  const s = create(42)
  s.animals = herd(s)
  const p = s.animals[0]
  p.x = LIMIT
  for (let i = 0; i < 10; i++) tick(s, { x: 1, z: 0, sprint: true })
  assert.ok(p.x <= LIMIT)
  s.water = 0
  seconds(s, 46)
  assert.equal(s.status, 'ended')
  assert.equal(load(s).status, 'ended')
})

test('A full stomach preserves hay outside a site and a deliberate snack works by the water', () => {
  const s = create(112)
  s.food = 60
  s.hay = 2
  order(s, 'use')
  assert.equal(s.hay, 2)
  Object.assign(s.animals[0], { x: -10, z: 10 })
  order(s, 'snack')
  assert.equal(s.hay, 1)
  assert.equal(s.food, 84)
  order(s, 'snack')
  assert.equal(s.hay, 1)
})
test('Drinking while starving never restores health, bond or consumes unnecessary water', () => {
  const s = create(112)
  s.animals = herd(s)
  for (const a of s.animals) Object.assign(a, { x: -10, z: 10 })
  s.food = 0
  s.water = 60
  s.animals[0].hp = 40
  const bond = child(s)!.bond
  order(s, 'use')
  const stock = s.sites[0].stock
  for (let i = 0; i < 21; i++) {
    seconds(s, 1)
    order(s, 'use')
  }
  assert.ok(s.sites[0].stock >= stock)
  assert.equal(child(s)!.bond, bond)
  assert.equal(s.status, 'ended')
})
test('A blocked ground click does not keep the player walking in place', () => {
  const s = create(112)
  s.destination = { x: 6.45, z: 9.95 }
  seconds(s, 10)
  assert.equal(s.destination, undefined)
  assert.equal(s.animals[0].speed, 0)
})
