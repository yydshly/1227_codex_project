import test from 'node:test'
import assert from 'node:assert/strict'
import { create, tick, STEP } from '../src/free/simulation'
import { child, herd, dist, type Savanna, type Point } from '../src/free/model'
import { order } from '../src/free/life'
import { parse } from '../src/free/save'
import { banks, depth, patrol, level, current, gate, eddy } from '../src/free/river'
import {
  enterDelta,
  leaveDelta,
  objective,
  deltaHints,
  ford,
  mission,
  choiceAt,
  flooded,
} from '../src/free/delta'
function advance(s: Savanna, n: number) {
  for (let i = 0; i < Math.round(n / STEP); i++) tick(s)
}
function at(s: Savanna, q: Point) {
  for (const a of herd(s)) {
    a.x = q.x
    a.z = q.z
  }
  s.destination = undefined
}
function start(mode: 'lion' | 'gnu' = 'gnu') {
  const s = create(4139, mode)
  assert.equal(enterDelta(s), false)
  at(s, s.sites[ford])
  assert.equal(enterDelta(s), true)
  return s
}
const reload = (s: Savanna) => parse(JSON.stringify(s))
function clock(s: Savanna, t: number) {
  const d = s.delta!
  d.clock = t
  d.flood = level(d)
  d.cycles = Math.floor(t / 124)
}
test('南岸迁居要到渡口，两次往返保留原来的成员与巢址', () => {
  for (const kind of ['gnu', 'lion'] as const) {
    const s = start(kind),
      d = s.delta!,
      ids = herd(s).map((a) => a.id)
    at(s, banks[0])
    order(s, 'path:0')
    assert.equal(d.den, 0)
    assert.equal(leaveDelta(s), false)
    at(s, banks[gate])
    assert.ok(leaveDelta(s))
    const r = reload(s)
    assert.ok(enterDelta(r))
    assert.equal(r.delta!.visits, 2)
    assert.equal(r.delta!.den, 0)
    assert.deepEqual(
      herd(r).map((a) => a.id),
      ids
    )
    assert.ok(reload(r).delta!.inside)
  }
})

test('洪峰动态淹没低洲，先撤到高岛可保住余粮，退水恢复巢口', () => {
  const s = start(),
    d = s.delta!
  at(s, banks[1])
  order(s, 'path:0')
  d.stores = 6
  clock(s, 48)
  advance(s, 17)
  assert.ok(flooded(d))
  assert.ok(d.strength < 82 && d.stores < 6, [d.strength, d.stores, d.clock, d.den].join(' '))
  assert.equal(objective(s).id, 0)
  at(s, banks[0])
  d.stop = 0
  assert.equal(choiceAt(s), '')
  order(s, 'use')
  const food = d.stores,
    n = d.strength
  advance(s, 17)
  assert.equal(d.stores, food)
  assert.equal(d.strength, n)
  assert.notEqual(objective(s).id, 1)
  clock(s, 111)
  assert.equal(flooded(d), false)
  assert.ok(reload(s))
})
test('峡谷急流、分洪和低洲护堤影响不同', () => {
  const d = start().delta!
  const s = start()
  clock(s, 65)
  d.flood = s.delta!.flood
  assert.ok(current(d, banks[7]) > current(d, banks[11]))
  assert.ok(depth(d, banks[0]) === 0)
  d.den = 1
  assert.ok(flooded(d))
  d.reinforced = true
  assert.equal(depth(d, banks[1]), 0)
  assert.ok(!flooded(d))
  d.drained = true
  assert.ok(level(d, 65) < d.flood)
})
test('水下伏击带锁定方向，跳出红线后鳄鱼扑空，留在原地会受伤', () => {
  for (const dodge of [false, true]) {
    const s = start(),
      d = s.delta!
    clock(s, 6)
    d.cooldown = 0
    at(s, patrol(d, 1))
    tick(s)
    assert.ok(d.strike)
    const r = reload(s)
    if (dodge) order(r, 'charge')
    advance(r, 3.3)
    assert.equal(r.delta!.strike, undefined)
    assert.equal(r.animals[0].hp < 100 || child(r)!.hp < 100, !dodge)
    assert.ok(reload(r))
  }
})
test('驱逐需要两次出手，放弃防卫会丢巢，仍可带同行者重新占领', () => {
  const s = start(),
    d = s.delta!
  at(s, banks[2])
  order(s, 'path:1')
  assert.ok(d.raid)
  order(s, 'charge')
  assert.equal(d.raid.resolve, 2)
  advance(s, 5)
  order(s, 'charge')
  assert.equal(d.raid.resolve, 1)
  advance(s, 3.4)
  order(s, 'charge')
  assert.equal(d.den, 2)
  assert.equal(d.shared, false)
  d.strength = 12
  d.due = d.clock
  advance(s, 26)
  assert.equal(d.den, -1)
  d.companion = { x: 0, z: 0 }
  assert.equal(choiceAt(s), 'claim')
  order(s, 'path:0')
  assert.equal(d.den, 2)
})
test('穿浪的三个活动目标、随行和接班技能均可读档', () => {
  const s = start(),
    d = s.delta!
  at(s, banks[0])
  order(s, 'path:0')
  d.step = 3
  d.meals = 1
  order(s, 'play')
  assert.ok(d.swim)
  for (let i = 0; i < 3; i++) {
    const t = eddy(d)
    at(s, t)
    const r = reload(s)
    assert.deepEqual(eddy(r.delta!), t)
    order(s, 'use')
  }
  assert.equal(d.swim, undefined)
  assert.equal(d.trained, child(s)!.id)
  at(s, banks[0])
  child(s)!.age = 1
  order(s, 'use')
  assert.equal(d.swimmer, s.animals[0].id)
  assert.ok(reload(s))
})
test('完整七章顺序随立足选择分岔，每代接班可读档，回草原继续生存', () => {
  for (const kind of ['gnu', 'lion'] as const) {
    let s = start(kind)
    const stories = new Set<number>()
    for (let i = 0; i < 7; i++) {
      const d = s.delta!
      stories.add(d.story)
      d.due = d.clock + 200
      if (!i) {
        at(s, banks[0])
        order(s, kind === 'gnu' ? 'path:0' : 'path:1')
        if (kind === 'lion') {
          advance(s, 5)
          order(s, 'charge')
          advance(s, 3.4)
          order(s, 'charge')
        }
      }
      assert.equal(d.den, 0)
      d.due = d.clock + 200
      s.food = 96
      s.water = 95
      const kid = child(s)!
      for (let j = 0; j < 8; j++) {
        const goal = mission(s)
        at(s, banks[goal.id])
        if (d.companion) d.companion = { x: kid.x, z: kid.z }
        if (d.step === 3 && d.meals) break
        if (choiceAt(s)) {
          order(s, 'path:0')
          continue
        }
        deltaHints(s)
        order(s, 'use')
        if (d.prey) {
          at(s, d.prey)
          s.charge = 0
          order(s, 'charge')
        }
      }
      assert.equal(d.step, 3, kind + ' 第' + (i + 1) + '代 ' + s.hint)
      assert.ok(d.meals)
      at(s, banks[0])
      advance(s, i ? 95 : 115)
      assert.equal(kid.age, 1)
      order(s, 'use')
      assert.equal(
        s.status,
        'victory',
        [kind, i, d.den, kid.age, s.hint, s.prompt, s.feed, s.food, s.water, d.clock].join(' ')
      )
      assert.equal(s.animals[0].id, kid.id)
      assert.equal(s.generation, i + 2)
      assert.equal(s.delta!.inside, true)
      s = reload(s)
      s.status = 'playing'
    }
    assert.equal(stories.size, 7)
    at(s, banks[gate])
    assert.ok(leaveDelta(s))
    advance(s, 0.2)
    s = reload(s)
    assert.equal(s.generation, 8)
  }
})
test('拒绝损坏的区域、时钟、追击和选择数据', () => {
  const s = start()
  for (const invalid of [
    { clock: -1 },
    { flood: 9 },
    { den: 3 },
    { story: 15 },
    { raid: { x: 4, z: 3, target: 6 } },
    { strike: null },
    { swim: { passed: 4 } },
    { notes: ['<bad>'] },
  ])
    assert.throws(() => reload({ ...s, delta: { ...s.delta!, ...invalid } as typeof s.delta }))
  assert.ok(dist(s.animals[0], banks[gate]) < 1)
})
