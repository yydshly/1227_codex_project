import test from 'node:test'
import assert from 'node:assert/strict'
import { create } from '../src/free/simulation'
import { birth, inherit } from '../src/free/life'
import { child } from '../src/free/model'
import { tenGenerations } from './gnuJourney'
import { spawn } from '../src/free/range'
import { parse } from '../src/free/save'

// A complete session at the normal 30 Hz clock. All progress comes from game
// inputs, including the pause after each handover.
test('A wildebeest herd can raise ten generations, with six distinct branches after the fourth handover', () => {
  tenGenerations().testFifthBranch()
})

// Focused retirement fixture for older saves that accumulated many wild elders.
test('The oldest retirees can leave without taking native herds, current family or active prey', () => {
  const s = create(42)
  const natives = s.animals.filter((a) => a.role === 'wild')
  const kid = child(s)!
  const names = new Set([kid.name])
  const retired = Array.from({ length: 23 }, () => {
    const a = birth(s)
    names.add(a.name)
    a.role = 'wild'
    a.age = 1
    delete a.memory
    return a
  })
  assert.equal(names.size, 24)
  const hunter = s.animals.find((a) => a.role === 'hunter')!
  hunter.target = retired[0].id
  const elders = ['南风', '长夏'].map((name) => spawn(s, 'gnu', 'elder', 1, 26, name))
  inherit(s, kid)
  assert.ok(natives.every((a) => s.animals.includes(a)))
  assert.ok(elders.every((a) => s.animals.includes(a)))
  assert.ok(s.animals.includes(retired[0]))
  assert.equal(hunter.target, retired[0].id)
  assert.ok(!s.animals.includes(retired[1]))
  assert.equal(s.animals.filter((a) => a.role === 'wild' && a.kind === 'gnu' && a.group === 0).length, 6)
  assert.equal(parse(JSON.stringify(s)).animals[0].id, kid.id)
})
