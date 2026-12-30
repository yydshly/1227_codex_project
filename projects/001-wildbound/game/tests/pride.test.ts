import test from 'node:test'
import assert from 'node:assert/strict'
import { create, tick, STEP } from '../src/free/simulation'
import { order } from '../src/free/life'
import { child, dist, type Savanna } from '../src/free/model'
import { parse, PRIDE, RANGE, read, storeRange } from '../src/free/save'

const hunt = (seed = 42) => create(seed, 'lion')
const resume = (s: Savanna) => parse(JSON.stringify(s))
const seconds = (s: Savanna, n: number) => {
  for (let i = 0; i < Math.round(n / STEP); i++) tick(s)
}
// Ordinary game inputs only: a tap sets the ground destination. The test presses
// J in response to the same “可猛扑” state as the player.
function walk(s: Savanna, x: number, z: number, attack = false) {
  s.destination = { x, z }
  for (let i = 0; i < 25 / STEP && s.destination; i++) {
    tick(s)
    if (attack && s.pride!.ready) {
      order(s, 'charge')
      assert.equal(s.animals[0].action, 'pounce')
      return
    }
  }
  assert.equal(attack, false, 'did not get a clean shot')
  assert.ok(dist(s.animals[0], { x, z }) < 1)
}
function firstCatch() {
  const s = hunt()
  order(s, 'formation')
  order(s, 'call')
  walk(s, -15, 13, true)
  seconds(s, 0.65)
  assert.equal(s.pride!.hunts, 1)
  assert.equal(s.pride!.meat, 2)
  return s
}
test('The lioness and cub have a den and separate progress from the grazing family', () => {
  const s = hunt()
  assert.notEqual(PRIDE, RANGE)
  assert.equal(s.animals[0].kind, 'lion')
  assert.equal(child(s)!.kind, 'lion')
  assert.equal(child(s)!.memory, undefined)
  assert.equal(s.sites[s.home].kind, 'den')
  assert.ok(s.pride!.atDen)
  assert.equal(resume(s).pride!.hunts, 0)
  assert.equal(create(42).pride, undefined)
  order(s, 'care')
  assert.equal(s.pride!.follow, false)
  order(s, 'use')
  assert.equal(s.pride!.shared, 0)
})
test('Tracking, crouch and sprint affect stealth and the ready signal', () => {
  const s = hunt(),
    p = s.pride!
  order(s, 'call')
  assert.ok(p.scent > 0 && s.call > 0 && p.prey)
  order(s, 'formation')
  assert.ok(p.sneak)
  const reach = p.reach
  tick(s, { x: 0, z: 1, sprint: true })
  assert.equal(p.sneak, false)
  assert.ok(p.reach < reach)
  assert.ok(s.stamina < 100)
  seconds(s, 6.5)
  assert.equal(p.scent, 0)
})
test('An early pounce misses and alerts the herd; cooldown blocks an instant retry', () => {
  const s = hunt(),
    p = s.pride!
  const zebra = s.animals.find((a) => a.id === p.prey)!
  order(s, 'formation')
  s.destination = { x: -15, z: 13 }
  for (let i = 0; i < 4 / STEP && !p.ready; i++) tick(s)
  assert.ok(p.ready)
  order(s, 'formation')
  assert.ok(p.range > p.reach)
  order(s, 'charge')
  assert.equal(s.animals[0].action, 'pounce')
  seconds(s, 0.57)
  assert.equal(p.meat, 0)
  assert.equal(p.hunts, 0)
  assert.equal(zebra.action, 'flee')
  assert.ok(s.charge > 0)
  const reserve = s.stamina
  order(s, 'charge')
  assert.equal(s.stamina, reserve)
  assert.notEqual(s.animals[0].action, 'pounce')
})
test('The first kill is resumable and yields two portions, not unlimited food', () => {
  const s = hunt()
  order(s, 'formation')
  order(s, 'call')
  const id = s.pride!.prey
  walk(s, -15, 13, true)
  seconds(s, 0.17)
  const mid = resume(s)
  assert.equal(mid.animals[0].action, 'pounce')
  for (const game of [s, mid]) {
    seconds(game, 0.5)
    assert.equal(game.pride!.meat, 2)
    assert.equal(game.pride!.hunts, 1)
    assert.ok(!game.animals.some((a) => a.id === id))
    order(game, 'use')
    assert.equal(game.pride!.shared, 0)
    assert.equal(game.pride!.meat, 2)
    assert.equal(game.drinks, 1)
    assert.equal(game.water, 100)
  }
  assert.deepEqual(resume(s).pride, resume(mid).pride)
  assert.deepEqual(resume(s).animals[0], resume(mid).animals[0])
})
function returnHome(s: Savanna) {
  const d = s.sites[s.home]
  walk(s, d.x, d.z)
  assert.ok(s.pride!.atDen)
}
test('A cub that stays in the den can be fed, but cannot inherit without seeing a hunt', () => {
  const s = firstCatch(),
    p = s.pride!,
    k = child(s)!
  const before = k.age
  returnHome(s)
  order(s, 'use')
  order(s, 'use')
  assert.equal(p.shared, 1)
  assert.ok(k.age > before)
  assert.equal(p.meat, 1)
  seconds(s, 1.25)
  order(s, 'use')
  assert.equal(p.shared, 2)
  assert.equal(p.meat, 0)
  seconds(s, 1.25)
  order(s, 'use')
  assert.equal(p.shared, 2)
  order(s, 'formation')
  order(s, 'call')
  walk(s, -3, 18, true)
  seconds(s, 0.67)
  assert.equal(p.hunts, 2)
  returnHome(s)
  order(s, 'use')
  seconds(s, 1.25)
  order(s, 'use')
  assert.equal(p.shared, 3)
  assert.equal(p.taught, false)
  assert.ok(k.age < 1)
  assert.equal(s.generation, 1)
})
test('A hyena can steal a portion; a timely roar protects the kill without commanding the cub', () => {
  const saved = firstCatch(),
    safe = resume(saved)
  assert.ok(saved.pride!.raid)
  const thief = safe.animals.find((a) => a.id === safe.pride!.raid)!
  for (let i = 0; dist(safe.animals[0], thief) > 11 && i < 20 / STEP; i++) tick(safe)
  assert.ok(dist(safe.animals[0], thief) <= 11)
  order(safe, 'care')
  assert.equal(safe.pride!.raid, 0)
  assert.equal(safe.defended, 1)
  assert.equal(thief.action, 'flee')
  assert.equal(safe.pride!.follow, false)
  seconds(safe, 2)
  assert.equal(safe.pride!.meat, 2)
  seconds(saved, 18)
  assert.equal(saved.pride!.meat, 1)
})
function firstTrial() {
  const s = firstCatch(),
    p = s.pride!,
    mother = s.animals[0],
    cub = child(s)!
  // Upgrade path: cub born in the previous version finishes its original trial.
  delete s.eco
  returnHome(s)
  order(s, 'use')
  seconds(s, 1.3)
  order(s, 'use')
  order(s, 'care')
  assert.equal(p.follow, true)
  seconds(s, 1)
  order(s, 'formation')
  order(s, 'call')
  walk(s, -3, 18, true)
  seconds(s, 0.67)
  assert.equal(p.hunts, 2)
  assert.ok(p.taught)
  returnHome(s)
  order(s, 'use')
  assert.equal(p.shared, 3)
  assert.equal(p.follow, true)
  assert.equal(p.meat, 0)
  assert.equal(p.trial, '')
  seconds(s, 1.25)
  order(s, 'use')
  assert.equal(s.status, 'playing')
  assert.equal(s.generation, 1)
  order(s, 'formation')
  order(s, 'call')
  s.destination = { x: -63, z: 20 }
  for (let i = 0; i < 15 / STEP && !p.ready; i++) tick(s)
  assert.ok(p.ready)
  const prey = s.animals.find((a) => a.id === p.prey)!
  assert.equal(prey.kind, 'zebra')
  assert.ok(dist(cub, prey) <= 14)
  return { s, p, cub, mother, prey }
}
test('A 1.6 cub can finish its original trial and pass on a skill after upgrade', () => {
  const { s, p, cub, mother, prey } = firstTrial()
  // At the same moment J can still hunt, but it would not teach the final skill.
  const solo = resume(s)
  order(solo, 'charge')
  seconds(solo, 0.67)
  assert.equal(solo.pride!.hunts, 3)
  assert.equal(solo.pride!.trial, '')
  returnHome(solo)
  order(solo, 'use')
  assert.equal(solo.generation, 1)
  order(s, 'care')
  assert.equal(cub.action, 'pounce')
  const mid = resume(s)
  for (const game of [s, mid]) {
    seconds(game, 1.5)
    assert.ok(!game.animals.some((a) => a.id === prey.id))
    assert.equal(game.pride!.trial, 'zebra')
    assert.equal(game.generation, 1)
  }
  assert.equal(cub.age, 1)
  returnHome(s)
  seconds(s, 1.2)
  order(s, 'use')
  assert.equal(s.status, 'victory')
  assert.equal(s.generation, 2)
  assert.equal(s.animals[0], cub)
  assert.equal(mother.role, 'elder')
  assert.equal(child(s)!.kind, 'lion')
  assert.ok(child(s)!.age < 1)
  assert.ok(p.total >= 3)
  assert.equal(p.shared, 0)
  assert.equal(p.follow, false)
  assert.equal(p.taught, false)
  assert.equal(p.trial, '')
  assert.deepEqual(p.skills, ['zebra'])
  const next = resume(s)
  const t = next.t
  seconds(next, 0.5)
  assert.equal(next.t, t)
  next.status = 'playing'
  seconds(next, 2)
  assert.ok(next.t > t)
  assert.equal(next.generation, 2)
  assert.equal(next.pride!.memory.length, 1)
  assert.match(next.pride!.memory[0], /麦粒/)
  assert.equal(next.family.length, 1)
  assert.deepEqual(next.pride!.skills, ['zebra'])
})
test('Inherited zebra stealth slows detection and gazelle hunting extends pounce reach', () => {
  const plain = hunt(),
    stealth = hunt(),
    leap = hunt()
  stealth.pride!.skills = ['zebra']
  leap.pride!.skills = ['gazelle']
  for (const game of [plain, stealth, leap]) {
    order(game, 'formation')
    for (let i = 0; i < 2 / STEP; i++) tick(game, { x: 11.5, z: -7, sprint: false })
  }
  const expected = plain.pride!.alert
  assert.ok(expected > 0 && expected < 100)
  assert.ok(Math.abs(stealth.pride!.alert - expected * 0.75) < 0.001)
  assert.ok(Math.abs(leap.pride!.reach - plain.pride!.reach - 1.5) < 0.001)
})
test('Inherited gnu strength lets a roar repel a thief five metres farther away', () => {
  const basic = firstCatch(),
    id = basic.pride!.raid
  const thief = basic.animals.find((a) => a.id === id)!
  for (let i = 0; dist(basic.animals[0], thief) > 16 && i < 20 / STEP; i++) tick(basic)
  assert.ok(dist(basic.animals[0], thief) > 12 && dist(basic.animals[0], thief) <= 16)
  const strong = resume(basic)
  strong.pride!.skills = ['gnu']
  order(basic, 'care')
  order(strong, 'care')
  assert.equal(basic.pride!.raid, id)
  assert.equal(strong.pride!.raid, 0)
  assert.equal(strong.defended, 1)
})
test('Hunger can end the cub’s story at the den even while its mother survives', () => {
  const s = hunt()
  const k = child(s)!
  k.mood = 0.25
  k.hp = 0.2
  seconds(s, 1)
  assert.equal(k.hp, 0)
  assert.equal(s.status, 'ended')
  assert.ok(s.animals[0].hp > 0)
  assert.match(s.reason, /麦粒/)
  assert.equal(resume(s).status, 'ended')
})
test('Independent local saves recover the previous hunt and reject a misplaced grazing save', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const entries = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
    },
  })
  try {
    assert.equal(storeRange(create(55)), true)
    assert.equal(storeRange(firstCatch()), true)
    assert.equal(storeRange(hunt(26), true), true)
    assert.equal(read('lion')?.pride?.hunts, 0)
    assert.equal(read()?.pride, undefined)
    assert.equal(read()?.animals[0].kind, 'gnu')
    entries.set(PRIDE, entries.get(RANGE)!)
    assert.equal(read('lion')?.pride?.hunts, 1)
    entries.delete(PRIDE + ':previous')
    assert.equal(read('lion'), undefined)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
test('Invalid hunting progress and a missing cub cannot be loaded', () => {
  const s = hunt()
  for (const patch of [
    { shared: 4 },
    { meat: -1 },
    { raid: s.animals[0].id },
    { memory: ['<tag>'] },
    { follow: 1 },
    { trial: 'elephant' },
    { skills: ['lion'] },
    { skills: ['gnu', 'gnu'] },
  ]) {
    assert.throws(() => parse(JSON.stringify({ ...s, pride: { ...s.pride, ...patch } })))
  }
  s.animals = s.animals.filter((a) => a.role !== 'young')
  assert.throws(() => resume(s))
})

test('A family can deliberately track one species during the cub trial and switch its choice', () => {
  const { s, p } = firstTrial()
  for (const kind of ['gazelle', 'gnu', 'zebra'] as const) {
    order(s, 'quarry:' + kind)
    assert.equal(p.choice, kind)
    seconds(s, 0.2)
    assert.equal(s.animals.find((a) => a.id === p.prey)?.kind, kind)
    assert.equal(resume(s).pride!.choice, kind)
  }
  order(s, 'quarry:zebra')
  assert.equal(p.choice, '')
  order(s, 'quarry:buffalo')
  assert.equal(p.choice, '')
  assert.throws(() => parse(JSON.stringify({ ...s, pride: { ...p, choice: 'buffalo' } })))
})
