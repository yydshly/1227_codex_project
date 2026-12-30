import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/core/checkpoint'
import { idle, type Command } from '../src/core/model'
import { worlds } from '../src/data'
import { defaultProfile, collect } from '../src/platform/save'
import { parseProfile } from '../src/platform/migration'
import { inheritance } from '../src/core/story'
import { household } from '../src/core/family'
import { Conductor } from '../src/core/score'
import { pilot } from './driver'

function open(w = worlds[0], mode: 'quick' | 'journey' | 'wild' = 'quick', action = true) {
  const p = defaultProfile(),
    starter = w.animals[0].id
  return new Journey({
    starter,
    world: w.id,
    seed: 352110,
    mode,
    lineage: 1,
    family: household(p, w.id, starter),
    history: inheritance(p, w.id, starter),
    ...(action ? { action: true } : {}),
  })
}
function advance(j: Journey, until = () => false, kind: 'idle' | 'active' = 'active') {
  const r = j.r
  while (!until() && j.ticks < 34000) {
    if (r.state === 'choosing') {
      if (r.story?.pending) assert.ok(j.decide(0))
      else j.choose(r.choices[0])
      continue
    }
    if (r.state !== 'running') return
    const cmd = pilot(r, kind, () => j.call())
    for (let i = 0; i < 5 && !until(); i++) j.step(cmd)
  }
  assert.ok(j.ticks < 34000)
}
const steps = (j: Journey, n: number, c: Command = idle()) => {
  for (let i = 0; i < n; i++) j.step(c)
}
test('first strike follows a locked lane, clears on a sidestep and costs resources on a miss', () => {
  const j = open(),
    { r } = j,
    a = r.action!
  advance(j, () => !!a.rush)
  assert.ok(r.elapsed < 4)
  const other = Journey.resume(j.snapshot())
  const score = new Conductor()
  assert.equal(score.sample(r).track, 'stalk')
  const x = a.rush!.x
  steps(j, 30, { ...idle(), axis: 1 })
  assert.equal(a.rush?.x, x)
  steps(j, 73)
  steps(other, 103, { ...idle(), jump: true, sprint: true })
  assert.equal(a.combo, 1)
  assert.equal(other.r.action?.combo, 0)
  assert.ok(other.r.water < r.water)
  assert.equal(other.r.action?.good, false)
  assert.ok(score.sample(r).voices.every((v) => v.voice !== 'roar'))
})
test('food hunt freezes the route, rewards steering, supports rushes and has a real deadline', () => {
  const j = open(),
    { r } = j,
    a = r.action!
  advance(j, () => !!a.arena)
  const s = r.s,
    bag = a.medals
  assert.equal(a.arena?.kind, 'gather')
  const stationary = Journey.resume(j.snapshot())
  steps(j, 5, { ...idle(), axis: -1, vertical: 1, jump: true })
  assert.ok(a.arena!.x < 0 && a.arena!.z > 0 && a.arena!.dash > 0)
  assert.deepEqual(Journey.resume(j.snapshot()).r.action?.arena, a.arena)
  assert.equal(s, r.s)
  advance(j, () => !a.arena)
  advance(stationary, () => !stationary.r.action?.arena, 'idle')
  assert.equal(s, stationary.r.s)
  assert.equal(stationary.r.action?.medals, bag)
  assert.ok(a.medals > bag)
  assert.ok(stationary.r.elapsed > r.elapsed)
})
test('jump has a finite arc and must be timed, not held indefinitely', () => {
  const j = open(),
    r = j.r,
    a = r.action!
  advance(j, () => !!a.barrier && a.barrier.s - r.s < 4.8)
  const grounded = Journey.resume(j.snapshot())
  const wins = a.wins
  steps(j, 21, { ...idle(), jump: true })
  assert.ok(a.jump > 2)
  assert.deepEqual(Journey.resume(j.snapshot()).r.action?.jump, a.jump)
  steps(j, 40, { ...idle(), jump: true })
  steps(grounded, 61)
  assert.equal(a.jump, 0)
  assert.equal(a.wins, wins + 1)
  assert.equal(grounded.r.action?.wins, wins)
  assert.equal(grounded.r.action?.combo, 0)
})
test('standing still loses the defence, exposes the calf and allows an actual rescue', () => {
  const j = open(),
    a = j.r.action!
  advance(j, () => a.arena?.kind === 'defend')
  const idleGame = Journey.resume(j.snapshot())
  const before = j.r.bond
  advance(j, () => !a.arena)
  advance(idleGame, () => !idleGame.r.action?.arena, 'idle')
  assert.ok(j.r.bond >= before)
  assert.equal(a.good, true)
  assert.equal(idleGame.r.action?.good, false)
  assert.equal(idleGame.r.stray?.id, 1)
  idleGame.call()
  assert.equal(idleGame.r.stray, undefined)
  assert.ok(idleGame.r.foal)
})
test('1.3 checkpoints keep previous rules and refuse new buttons without the action flag', () => {
  const j = open(worlds[0], 'quick', false)
  steps(j, 145)
  assert.equal(Journey.resume(j.snapshot()).r.action, undefined)
  const tape = JSON.parse(j.snapshot())
  tape.movement[0][3] = 8
  assert.throws(() => Journey.resume(JSON.stringify(tape)))
  tape.config.action = 'on'
  assert.throws(() => Journey.resume(JSON.stringify(tape)))
})
for (const world of worlds)
  test(world.id + ' includes four action types and settles exactly once', () => {
    const j = open(world)
    advance(j)
    const res = j.r.result(654321)
    assert.equal(res.win, true)
    assert.ok(res.action!.wins >= 8)
    assert.ok(res.action!.best >= 8)
    assert.ok(res.story?.entries.some((e) => e.title === '寸步不让'))
    assert.ok(res.story?.entries.some((e) => e.title === '满载而归'))
    const profile = defaultProfile()
    collect(profile, res)
    collect(profile, res)
    assert.equal(profile.amber, res.reward)
    const restored = parseProfile(JSON.stringify(profile))
    assert.deepEqual(restored.records[0].action, res.action)
    res.action!.best = -1
    assert.throws(() => parseProfile(JSON.stringify(profile)))
  })
