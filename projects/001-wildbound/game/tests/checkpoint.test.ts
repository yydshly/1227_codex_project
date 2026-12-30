import test from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/core/checkpoint'
import { worlds } from '../src/data'
import { idle } from '../src/core/model'
for (const w of worlds)
  test(w.title + ' resumes at rest, after a call, and mid-crossing with identical results', () => {
    let j = new Journey({
      world: w.id,
      starter: w.animals[0].id,
      mode: 'quick',
      seed: 352110,
      lineage: 2,
      legacy: w.animals[1].id,
    })
    // The same keyboard-style controls are applied to an uninterrupted reference.
    const reference = new Journey(j.r.config)
    let resumed = 0,
      last = 0,
      rests = 0
    while (j.r.state === 'running' && j.ticks < 18000) {
      if (j.r.stray || j.r.hunt) {
        j.call()
        reference.call()
      }
      const cmd = idle()
      const river = j.r.path.rivers.find((f) => j.r.s >= f.from - 12 && j.r.s < f.to)
      const food = j.r.active.find(
        (i) => !i.used && i.s >= j.r.s && i.s < j.r.s + 16 && ['ally', 'supply', 'cover'].includes(i.kind)
      )
      cmd.target = river?.lane ?? food?.x ?? 0
      cmd.vertical = Math.sign((river?.deep ?? food?.y ?? 0) - j.r.vertical)
      cmd.sprint = j.r.signal.includes('追') && j.r.energy > 20
      cmd.gather = j.r.x > 5 && !j.r.river && !cmd.sprint
      for (let k = 0; k < 8; k++) {
        j.step(cmd)
        reference.step(cmd)
      }
      if ((j.r.state as string) === 'choosing') {
        j = Journey.resume(j.snapshot())
        assert.deepEqual(j.r.choices, reference.r.choices)
        const pick = j.r.choices[0]
        j.choose(pick)
        reference.choose(pick)
        rests++
      }
      if ((j.r.river && j.ticks - last > 500) || (!resumed && j.r.rescues > 0)) {
        const raw = j.snapshot()
        if (!raw) continue
        j = Journey.resume(raw)
        assert.deepEqual(j.r.group, reference.r.group)
        assert.deepEqual(j.r.active, reference.r.active)
        assert.deepEqual(j.r.events, reference.r.events)
        resumed++
        last = j.ticks
      }
    }
    assert.ok(resumed >= 2)
    assert.equal(rests, 2)
    assert.equal(j.r.state, 'won')
    assert.deepEqual(j.r.result(1), reference.r.result(1))
    assert.equal(j.snapshot(), '')
  })
test('compact replay stores changes only, bounds untrusted input, and isolates call presses', () => {
  const j = new Journey({ world: 'savanna', starter: 'gnu', mode: 'quick', seed: 4, lineage: 1 })
  assert.equal(j.snapshot(), '')
  for (let i = 0; i < 580; i++) j.step(idle())
  assert.ok(j.due)
  j.call()
  j.call()
  const raw = j.snapshot(),
    obj = JSON.parse(raw)
  assert.equal(j.due, false)
  assert.ok(raw.length < 450)
  assert.equal(obj.movement.length, 1)
  assert.equal(obj.decisions.length, 1)
  assert.equal(Journey.resume(raw).r.cooldown, j.r.cooldown)
  for (const edit of [
    { version: 789 },
    { ticks: -3 },
    { ticks: 9000000000 },
    { metres: 9876 },
    { movement: [[0, 100, 0, 1]] },
    { size: 200 },
    { decisions: [[10, 'cheat']] },
  ]) {
    assert.throws(() => Journey.resume(JSON.stringify({ ...obj, ...edit })))
  }
  assert.throws(() => Journey.resume('[]'))
  const bad = { ...obj, config: { ...obj.config, starter: 'lion' } }
  assert.throws(() => Journey.resume(JSON.stringify(bad)))
})
