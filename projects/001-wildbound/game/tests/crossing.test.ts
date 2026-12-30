import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { Crossing, fordPoint, nearFord, reeds, junction, landing, end, events } from '../src/free/crossing'
import { CrossingShot } from '../src/free/crossArt'
import { create } from '../src/free/simulation'
import { herd, child, dist, type Savanna } from '../src/free/model'
import { depth } from '../src/free/river'
import { parse } from '../src/free/save'

const load = (s: Savanna) => parse(JSON.stringify(s))
function start(mode: 'lion' | 'gnu' = 'gnu') {
  const s = create(4139, mode)
  assert.equal(nearFord(s), false)
  assert.throws(() => new Crossing(s))
  const { x, z } = fordPoint(s)
  for (const a of herd(s)) Object.assign(a, { x, z })
  return s
}
function question(f: Crossing) {
  f.skipShot()
  assert.equal(f.skip, !!f.count)
  for (let i = 0; i < 120 && !f.deciding; i++) f.step(0.12)
  assert.equal(f.time, junction)
  f.step(123)
  assert.ok(f.deciding)
}
test('渡河的地点、事件和家族在抉择前保持原样，一次选择只写一笔', () => {
  for (const mode of ['lion', 'gnu'] as const) {
    let s = start(mode)
    const ids = herd(s).map((a) => a.id)
    for (let i = 0; i < 8; i++) {
      const old = JSON.stringify(s),
        f = new Crossing(s)
      assert.ok(nearFord(s))
      assert.equal(f.count, i)
      assert.equal(f.choose(0), false)
      question(f)
      f.paused = true
      const at = f.elapsed
      f.step(0.12)
      assert.equal(f.elapsed, at)
      assert.equal(f.choose(0), false)
      f.paused = false
      assert.equal(f.choose(2), false)
      assert.ok(f.choose(i % 2))
      assert.equal(f.choose(1), false)
      assert.ok(f.after.delta!.notes[0].includes(f.result.line))
      for (let j = 0; j < 120 && !f.completed; j++) f.step(0.12)
      assert.equal(f.time, end)
      assert.equal(JSON.stringify(s), old)
      s = load(f.after)
      assert.equal(s.delta!.inside, i % 2 === 0)
      assert.deepEqual(
        herd(s).map((a) => a.id),
        ids
      )
      assert.ok(dist(child(s)!, s.animals[0]) < 4)
    }
  }
})
test('暴雨会提前洪峰，每四次覆盖四个不同事件，换轮不紧邻重复', () => {
  let s = start(),
    prior = ''
  for (let block = 0; block < 5; block++) {
    const seen = new Set<string>()
    for (let i = 0; i < 4; i++) {
      if (block % 2 === 0) s.weather = 'rain'
      const f = new Crossing(s)
      if (!block && !i) assert.equal(f.event, 'surge')
      assert.notEqual(f.event, prior)
      prior = f.event
      seen.add(prior)
      question(f)
      f.choose(i % 2)
      s = load(f.after)
    }
    assert.deepEqual(seen, new Set(events))
  }
})
test('两种选择影响家族资源、关系、记忆与下次预警', () => {
  let s = start()
  for (let i = 0; i < 4; i++) {
    s.food = s.stamina = 60
    child(s)!.bond = 40
    const a = new Crossing(s),
      b = new Crossing(s)
    const base = a.after.water
    question(a)
    question(b)
    a.choose(0)
    b.choose(1)
    assert.equal(a.event, events[i])
    assert.notDeepEqual(a.after.delta!.notes, b.after.delta!.notes)
    if (i === 0) {
      assert.equal(a.after.food, 54)
      assert.equal(b.after.stamina, 44)
      assert.ok(child(a.after)!.memory?.defended)
    }
    if (i === 1) {
      assert.equal(a.after.stamina, 46)
      assert.equal(child(a.after)!.bond, 52)
      assert.equal(b.after.water, base - 5)
    }
    if (i === 2) {
      assert.equal(a.after.food, 52)
      assert.equal(b.after.stamina, 48)
    }
    if (i === 3) assert.equal(a.after.delta!.alley, b.after.delta!.alley + 1)
    s = load(a.after)
  }
})
test('急停、跳过和慢帧仍完整遮住两次场景切换，幼崽在水中等待救援', () => {
  const f = new Crossing(new Crossing(start()).after, false),
    shot = new CrossingShot(f, new PerspectiveCamera())
  assert.equal(f.event, 'calf')
  f.skipShot()
  let switches = 0
  for (let i = 0; i < 100 && !f.completed; i++) {
    const scene = f.scene
    f.step(0.4)
    shot.prepare()
    if (scene !== f.scene) {
      switches++
      assert.ok(f.time === reeds || f.time === landing)
      assert.equal(f.veil, 1)
    }
    if (f.deciding) {
      assert.ok(depth(f.scene.delta!, child(f.scene)!) > 0.1)
      assert.ok(dist(f.scene.animals[0], child(f.scene)!) > 4)
      f.choose(0)
    }
  }
  assert.equal(switches, 2)
  assert.ok(f.completed)
})
test('夜渡、旱季与下一代返乡有独立解说，旧存档可读，异常记账拒绝加载', () => {
  const s = start()
  s.sun = 0.78
  assert.equal(new Crossing(s).line, 2)
  s.sun = 0.1
  s.weather = 'drought'
  const f = new Crossing(s)
  assert.equal(f.line, 1)
  const wet = f.after
  wet.generation++
  assert.equal(new Crossing(wet).line, 4)
  wet.generation--
  delete wet.delta!.firstCross
  delete wet.delta!.crossMask
  delete wet.delta!.lastFord
  assert.ok(load(wet))
  wet.delta!.crossMask = 16
  assert.throws(() => load(wet))
  wet.delta!.crossMask = 1
  wet.delta!.lastFord = -1
  assert.throws(() => load(wet))
})
