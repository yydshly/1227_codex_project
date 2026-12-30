import test from 'node:test'
import assert from 'node:assert/strict'
import { familySample } from '../src/free/tryFamily'
import { child, dist, type Savanna } from '../src/free/model'
import { order } from '../src/free/life'
import { create, tick, STEP } from '../src/free/simulation'
import { parse } from '../src/free/save'
import { canAssist, away, teamHint } from '../src/free/prideWork'

const resume = (s: Savanna) => parse(JSON.stringify(s))
function run(s: Savanna, seconds: number, stop?: () => boolean) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    tick(s)
    if (stop?.()) return
  }
}
function assign(s: Savanna, role: 'young' | 'elder', task: string) {
  const a = s.animals.find((a) => a.role === role)!
  order(s, 'family:' + a.id + ':' + task)
}
test('One key shares two bites over time. A saved second bite consumes real meat once.', () => {
  const s = create(42, 'lion')
  order(s, 'formation')
  s.destination = { x: -15, z: 13 }
  run(s, 6, () => s.pride!.ready)
  order(s, 'charge')
  run(s, 1)
  const den = s.sites[s.home]
  s.destination = { x: den.x, z: den.z }
  run(s, 6, () => !s.destination)
  order(s, 'use')
  assert.equal(s.pride!.shared, 1)
  const t = resume(s)
  run(t, 1.4)
  assert.equal(t.pride!.shared, 2)
  assert.equal(t.pride!.meat, 0)
  assert.equal(t.meals, 2)
  assert.equal(resume(t).pride!.serving, undefined)
})
test('The hunt sample needs no mother pounce. Stalk, assist, leap, return, share, then hand over', () => {
  let s = familySample('hunt')
  const previous = s.pride!.hunts
  const p = s.animals[0],
    cub = child(s)!
  assign(s, 'elder', 'drive')
  order(s, 'team')
  const id = s.pride!.team!.target
  assert.ok(canAssist(s))
  const stamina = s.stamina
  order(s, 'call')
  order(s, 'call')
  assert.equal(s.stamina, stamina - 12)
  assert.ok(!canAssist(s))
  const a = s.animals.find((a) => a.id === id)!
  run(s, 0.5)
  assert.equal(a.action, 'watch')
  assert.equal(a.speed, 0)
  s = resume(s)
  run(s, 7, () => s.pride!.team!.phase === 'pounce')
  assert.equal(child(s)!.action, 'pounce')
  assert.equal(s.pride!.hunts, previous)
  s = resume(s)
  run(s, 0.67)
  assert.ok(!s.animals.some((v) => v.id === id))
  assert.equal(s.pride!.team!.phase, 'return')
  assert.equal(s.pride!.shared, 2)
  assert.equal(s.pride!.team!.cargo, 2)
  s = resume(s)
  run(s, 8, () => !away(s))
  assert.ok(dist(s.animals[0], p) < 0.1)
  assert.equal(s.pride!.hunts, previous + 1)
  assert.equal(s.pride!.shared, 3)
  assert.ok(s.pride!.team!.combined)
  assert.equal(s.pride!.trial, 'zebra')
  const t = resume(s)
  order(t, 'use')
  assert.equal(t.generation, 11)
  assert.equal(t.animals[0].id, cub.id)
  assert.equal(t.pride!.team!.role, 'drive')
  assert.equal(t.pride!.team!.proof, '')
  assert.equal(resume(t).pride!.shared, 0)
})
test('An early adolescent drives the target. A pounce at the first ready frame connects.', () => {
  const s = familySample('hunt'),
    k = child(s)!
  k.age = 0.32
  // Keep the training fixture in its early age bracket.
  s.eco!.born = s.t - 29
  s.eco!.work = 0
  assign(s, 'young', 'solo')
  assert.ok(!away(s))
  assert.equal(teamHint(s), '幼狮赶猎')
  order(s, 'team')
  run(s, 18, () => s.pride!.ready)
  assert.equal(s.pride!.team!.phase, 'flush')
  assert.ok(s.pride!.ready)
  const t = resume(s)
  order(t, 'charge')
  run(t, 1.15)
  assert.equal(t.pride!.meat, 2)
  assert.ok(!t.pride!.team!.proof)
  assert.equal(t.pride!.trial, '')
  assert.equal(t.pride!.team!.assists, 1)
})
test('An autonomous cub waits for a pause, can be recalled and never earns food on a cancelled stalk', () => {
  const s = familySample('hunt'),
    l = s.pride!,
    count = s.animals.length
  assign(s, 'young', 'auto')
  run(s, 1)
  assert.ok(!away(s))
  run(s, 7, () => away(s))
  assert.equal(l.team!.phase, 'stalk')
  order(s, 'team')
  assert.equal(l.team!.auto, false)
  run(s, 8)
  assert.equal(l.team!.catches, 0)
  assert.equal(l.shared, 2)
  assert.equal(count, s.animals.length)
  assert.equal(resume(s).pride!.team!.phase, 'idle')
})
test('A nurse consumes stock and a guard has to reach a real thief', () => {
  const s = familySample('hunt')
  const e = s.eco!,
    l = s.pride!,
    k = child(s)!,
    old = s.animals.find((a) => a.role === 'elder')!
  const before = e.stock
  assign(s, 'elder', 'nurse')
  run(s, 1)
  assert.equal(old.action, 'nuzzle')
  assert.equal(e.stock, before - 1)
  assert.equal(k.action, 'graze')
  run(s, 4)
  assert.equal(e.stock, before - 1)
  assign(s, 'elder', 'guard')
  const thief = s.animals.find((a) => a.kind === 'hyena')!,
    p = s.animals[0]
  p.x = old.x = 61
  p.z = old.z = 7
  l.raid = thief.id
  l.meat = 1
  thief.x = 58
  thief.z = 7
  run(s, 0.2)
  assert.equal(l.raid, 0)
  assert.equal(thief.action, 'flee')
  assert.equal(l.meat, 1)
  assert.ok(resume(s).pride!.team!.support)
})
test('Malformed jobs, cargo and impossible chase references cannot enter the live save', () => {
  for (const data of [
    { cargo: 2 },
    { target: 999999 },
    { auto: 1 },
    { left: NaN },
    { phase: 'pounce' },
    { turn: 12 },
    { role: 'scout' },
    { passed: true },
    { combined: true },
  ]) {
    const s = familySample('hunt')
    order(s, 'team')
    Object.assign(s.pride!.team!, data)
    assert.throws(() => resume(s))
  }
})
