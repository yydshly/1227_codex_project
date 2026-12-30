import test from 'node:test'
import assert from 'node:assert/strict'
import { create, STEP, tick } from '../src/free/simulation'
import { child, dist, type Point } from '../src/free/model'
import { parse } from '../src/free/save'
import { choosePath, sagaUse } from '../src/free/saga'
import { approach, deep, walkable } from '../src/free/range'
import {
  startRush,
  tickRush,
  rushGoal,
  rushHint,
  validRush,
  safeRadius,
  recovery,
  windowTime,
} from '../src/free/stampede'
import { Runners } from '../src/free/stampedeArt'
import { FamilyVisit } from '../src/free/sagaArt'
import { PerspectiveCamera } from 'three'
import type { PoolSet } from '../src/view/pool'
import type { Landscape } from '../src/free/terrain'
import { startGeneration } from '../src/free/generations'

test('第五代角马和母狮都可在每次冲击前后存读，完整推进剧情', () => {
  for (const mode of ['gnu', 'lion'] as const)
    for (const id of ['herd', 'storm'] as const) {
      let s = create(42, mode)
      s.generation = 5
      s.home = 23
      s.sites[23].active = true
      s.level = 1
      startGeneration(s)
      if (s.pride) {
        s.pride.shared = 1
        s.pride.follow = true
      }
      const site = s.sites[27],
        e = s.eco!
      e.story = e.saga!.id = id
      e.saga!.routes[0] = [27, 25, 24]
      choosePath(s, 0)
      Object.assign(s.animals[0], { x: site.x, z: site.z })
      Object.assign(child(s)!, { x: site.x + 1, z: site.z })
      sagaUse(s, true)
      assert.equal(e.saga!.phase, 'rush')
      let wave = -1,
        frame = 0,
        restores = 0
      for (let i = 0; i < 480 && s.eco!.rush; i++) {
        const q = s.eco!.rush
        if (wave !== q.wave) {
          wave = q.wave
          frame = 0
        }
        if (frame === 18) s.destination = rushGoal(s)
        if (frame === 48 || frame === 118) {
          const expected = rushGoal(s)
          s = parse(JSON.stringify(s))
          assert.deepEqual(rushGoal(s), expected)
          restores++
        }
        tick(s)
        frame++
      }
      assert.equal(restores, 6)
      assert.equal(s.eco!.rush, undefined)
      assert.equal(s.eco!.step, 1)
      assert.equal(s.status, 'playing')
    }
})

for (const storm of [false, true]) {
  test((storm ? '雷暴' : '奔涌') + '三次转移，所有地点在反应 0.6 秒后仍可用普通步速到达', () => {
    const s = create(42),
      p = s.animals[0]
    const count = s.animals.length
    for (const site of s.sites) {
      Object.assign(p, { x: site.x, z: site.z })
      s.destination = { x: 4, z: 7 }
      startRush(s, storm)
      const q = s.eco!.rush!
      startRush(s, !storm)
      assert.equal(s.eco!.rush, q)
      assert.equal(s.destination, undefined)
      let wave = -1,
        delay = 0,
        result,
        time = 0
      let goal: Point = q.origin
      for (; time < 16 && !result; time += STEP) {
        assert.ok(validRush(q))
        if (q.wave !== wave) {
          wave = q.wave
          const next = rushGoal(s)!
          assert.ok(dist(next, goal) > 2 * safeRadius)
          goal = walkable(p, next)
          delay = 18
        }
        if (--delay < 0 && dist(p, goal) > 0.54) approach(p, goal, deep(p) ? 2.7 : 5.88, STEP)
        result = tickRush(s, STEP)
      }
      assert.equal(result, 'win', site.name)
      assert.equal(q.passed, 3, site.name)
      assert.ok(time >= 14 && time <= 14.4)
      assert.equal(s.eco!.rush, undefined)
      assert.equal(rushGoal(s), undefined)
      assert.equal(rushHint(s), '')
    }
    assert.equal(p.hp, 100)
    assert.equal(s.stamina, 100)
    assert.equal(s.animals.length, count)
  })
}

test('场外或不动都无法通关，低血量仍可回场再试，命中后读档不重扣体力', () => {
  const s = create(19),
    p = s.animals[0]
  p.hp = 2
  startRush(s, false)
  const origin = s.eco!.rush!.origin
  assert.match(rushHint(s), /青圈/)
  tickRush(s, windowTime + 0.05)
  assert.equal(p.hp, 1)
  assert.equal(s.stamina, 88)
  const loaded = JSON.parse(JSON.stringify(s))
  assert.ok(validRush(loaded.eco.rush))
  tickRush(loaded, 0.2)
  assert.equal(loaded.stamina, 88)
  assert.equal(loaded.eco.rush.passed, 0)
  p.x += 18
  for (let i = 0; i < 500 && s.eco!.rush; i++) {
    const result = tickRush(s, STEP)
    if (!s.eco!.rush) assert.equal(result, 'lose')
  }
  assert.equal(s.eco!.rush, undefined)
  assert.equal(p.hp, 1)
  assert.equal(s.stamina, 64)
  assert.equal(s.status, 'playing')
  Object.assign(p, origin)
  startRush(s, true)
  for (let i = 0; i < 3; i++) {
    Object.assign(p, i < 2 ? rushGoal(s) : origin)
    if (i < 2) assert.match(rushHint(s), /守住/)
    tickRush(s, windowTime + 0.05)
    assert.equal(s.eco!.rush!.passed, Math.min(2, i + 1))
    s.eco!.rush = JSON.parse(JSON.stringify(s.eco!.rush))
    const result = tickRush(s, recovery)
    assert.equal(result, i === 2 ? 'win' : undefined)
  }
  assert.equal(s.eco!.rush, undefined)
  assert.equal(p.hp, 1)
})

test('读档校验拦截伪造的波次、得分和落雷结算状态', () => {
  const s = create(102)
  startRush(s, true)
  const q = s.eco!.rush!
  assert.ok(validRush(q))
  for (const patch of [
    { origin: null },
    { yaw: Infinity },
    { side: 0 },
    { storm: 0 },
    { wave: 3 },
    { wave: 0.5 },
    { left: 0 },
    { passed: 1 },
    { left: 0.1 },
    { hit: false },
  ]) {
    assert.equal(validRush({ ...q, ...patch }), false)
  }
  s.status = 'ended'
  const left = q.left
  tickRush(s, 1)
  assert.equal(q.left, left)
})

test('冲过的兽群使用独立动物，不能被捕食，不挤占草原种群', () => {
  const s = create(51)
  startRush(s, false)
  const q = s.eco!.rush!
  const before = JSON.stringify(s)
  const herd = new Runners()
  const frame = (low: boolean) => {
    const ids = new Set<number>()
    herd.frame(q, low, (a) => {
      assert.ok(a.id < 0 && !ids.has(a.id))
      assert.ok(a.kind === 'buffalo' || a.kind === 'gnu')
      ids.add(a.id)
    })
    return ids.size
  }
  const low = frame(true)
  assert.ok(low >= 10 && frame(false) > low)
  assert.equal(JSON.stringify(s), before)
})

test('绕开岩石的兽群也不会闯入青圈', () => {
  const s = create(31),
    herd = new Runners()
  for (const site of s.sites) {
    delete s.eco!.rush
    Object.assign(s.animals[0], { x: site.x, z: site.z, yaw: 0 })
    startRush(s, false)
    const q = s.eco!.rush!
    for (q.wave = 0; q.wave < 3; q.wave++) {
      const goal = rushGoal(s)!
      for (q.left = recovery + 0.6; q.left > 0; q.left -= 0.1) {
        herd.frame(q, false, (a) => assert.ok(dist(goal, a) > safeRadius + 0.75))
      }
    }
  }
})

test('豆芽在回应窗口抬头，相认后小象靠近，演出不写入世界或存档', () => {
  const s = create(42, 'lion')
  s.generation = 5
  startGeneration(s)
  const p = s.animals[0],
    e = s.eco!,
    b = e.saga!,
    site = s.sites[27]
  Object.assign(p, { x: site.x, z: site.z + 1 })
  Object.assign(e, { story: 'call', step: 2, route: [21, 26, 27] })
  Object.assign(b, { id: 'call', phase: 'echo', left: 2, choice: 0 })
  const pool = { get: () => ({ put() {} }) } as unknown as PoolSet
  const land = { height: () => 0 } as unknown as Landscape
  const visit = new FamilyVisit(pool, land)
  const cam = new PerspectiveCamera(47, 16 / 9)
  cam.rotation.y = -0.88
  let calls = 0,
    calfRange = 0
  function draw() {
    const before = JSON.stringify(s)
    visit.frame(s, cam, true, (a, call) => {
      calls++
      if (a.age === 1) {
        assert.equal(a.name, '豆芽')
        if (e.step === 2) assert.equal(call, b.left <= 1.55)
      } else calfRange = dist(a, p)
    })
    assert.equal(JSON.stringify(s), before)
  }
  draw()
  s.t += 0.5
  b.left = 1.5
  draw()
  assert.equal(calls, 4)
  const initial = calfRange
  e.started = s.t
  e.step = 3
  b.phase = 'idle'
  for (let i = 0; i < 40; i++) {
    s.t += 0.1
    draw()
  }
  assert.ok(calfRange < initial - 2)
  calls = 0
  s.t = e.started + 20
  draw()
  assert.equal(calls, 0)
})
