import test from 'node:test'
import assert from 'node:assert/strict'
import { familySample } from '../src/free/tryFamily'
import { parse } from '../src/free/save'
import { child, dist, type Savanna } from '../src/free/model'
import { choosePath } from '../src/free/saga'
import { guidePoint } from '../src/free/generations'
import { travelRate, roadCard, roadOrder, roadTick, inheritRoad, type RoadEvent } from '../src/free/road'
import { tick, STEP } from '../src/free/simulation'
const reload = (s: Savanna) => parse(JSON.stringify(s))
function start() {
  const s = familySample(31)
  choosePath(s, 0)
  const g = guidePoint(s)!
  s.destination = { x: g.x, z: g.z }
  return s
}
function walk() {
  const s = start()
  for (let i = 0; i < 250 && !s.road?.event; i++) tick(s)
  assert.equal(s.road?.event?.kind, 'calf')
  return reload(s)
}
test('实机试玩路线遇到小象，花费一次，读档后救援成功并继续原目标', () => {
  const s = walk(),
    dest = s.destination,
    stamina = s.stamina
  assert.equal(roadCard(s)!.options!.length, 2)
  assert.ok(roadOrder(s, 'road:0'))
  assert.ok(!roadOrder(s, 'road:0'))
  assert.equal(s.stamina, stamina - 16)
  const q = reload(s)
  for (let a = 0; a < 6 / STEP && !q.road!.event!.result; a++) tick(q)
  assert.equal(q.road!.history[0].result, 'win')
  assert.ok(q.eco!.shield)
  assert.deepEqual(q.destination, dest)
  assert.equal(travelRate(q, false, false), 1)
  const t = reload(q)
  for (let i = 0; i < 12 / STEP && t.destination; i++) tick(t)
  assert.ok(dist(t.animals[0], dest!) < 1)
  assert.equal(t.road!.history.length, 1)
})
test('母象回应看准时机，失败、离去、选择不打扰均不会白拿奖励', () => {
  const s = walk()
  roadOrder(s, 'road:1')
  Object.assign(s.animals[0], s.road!.event!.goal)
  const water = s.water
  for (let i = 0; i < 3; i++) roadOrder(s, 'road:act')
  assert.equal(s.road!.history[0].result, 'miss')
  assert.equal(s.water, water)
  const t = walk(),
    d = t.destination
  roadOrder(t, 'road:pass')
  assert.equal(t.road!.history.length, 0)
  assert.deepEqual(t.destination, d)
  const q = walk()
  roadOrder(q, 'road:0')
  q.destination = { x: -12, z: -18 }
  tick(q)
  assert.deepEqual(q.destination, { x: -12, z: -18 })
  assert.equal(q.road!.event, undefined)
  assert.equal(q.road!.history.length, 0)
})
test('钟速切换只用于安全长路，手动、跟拍、临近目标、险情和持久设置覆盖快行', () => {
  const s = start()
  tick(s)
  assert.ok(travelRate(s, false, false) > 1)
  assert.equal(travelRate(s, true, false), 1)
  assert.equal(travelRate(s, false, true), 1)
  s.food = 5
  assert.equal(travelRate(s, false, false), 1)
  s.food = 50
  s.pride!.sneak = true
  assert.equal(travelRate(s, false, false), 1)
  s.pride!.sneak = false
  roadOrder(s, 'pace')
  roadOrder(s, 'road:quiet')
  const t = reload(s)
  assert.equal(travelRate(t, false, false), 1)
  roadOrder(t, 'pace')
  for (let i = 0; i < 15 / STEP && t.destination; i++) tick(t)
  assert.equal(travelRate(t, false, false), 1)
  assert.equal(t.road!.count, 0)
})
test('读档拒绝损坏的支线场景、目标、历史或过期动作数据', () => {
  const s = walk()
  for (const edit of [
    { kind: '<a>' },
    { time: -7 },
    { goal: { x: -900, z: 1 } },
    { result: 'win' },
    { choice: 2 },
    { note: '<svg>' },
  ]) {
    const t = reload(s)
    Object.assign(t.road!.event!, edit)
    assert.throws(() => reload(t))
  }
  s.road!.count = 9
  assert.throws(() => reload(s))
})
test('跟随者换名仍能继承，没在现场的孩子不能冒领，不重复发放', () => {
  const s = walk(),
    k = child(s)!
  roadOrder(s, 'road:1')
  const v = s.road!.event!
  Object.assign(s.animals[0], v.goal)
  k.x = v.goal.x
  k.z = v.goal.z
  v.time = 1.22
  assert.ok(roadCard(s)!.ready)
  roadOrder(s, 'use')
  assert.equal(s.road!.history[0].witness, k.id)
  const absent = reload(s)
  absent.generation++
  inheritRoad(absent)
  assert.equal(absent.eco!.dodge, undefined)
  k.name = '新名字'
  s.animals[0] = k
  s.generation++
  inheritRoad(s)
  assert.equal(s.eco!.dodge, 'ready')
  const n = s.log.length
  inheritRoad(s)
  assert.equal(s.log.length, n)
})
test('八类现场与两种决定都可到达结果，支线不改主线进度', () => {
  const kinds: RoadEvent['kind'][] = ['egret', 'herd', 'calf', 'fire', 'nest', 'feast', 'ambush', 'elder']
  for (const kind of kinds)
    for (const i of [0, 1]) {
      const s = walk()
      const v = s.road!.event!
      v.kind = kind
      if (kind === 'elder') v.peer = '故人'
      assert.ok(roadOrder(s, 'road:' + i))
      for (let j = 0; j < 9 / STEP && !v.result; j++) {
        tick(s)
        if (roadCard(s)?.ready) roadOrder(s, 'road:act')
        if (j % 20 === 1) reload(s)
      }
      assert.equal(v.result, 'win', kind + i)
      assert.equal(s.eco!.step, 0)
      assert.equal(reload(s).road!.history.length, 1)
    }
})
test('未完成首代登高前不打断教学，登高后最多遇见一次鸟群', () => {
  const s = start()
  s.generation = 1
  roadTick(s, STEP, 0.2)
  assert.ok(!s.road)
  s.eco!.step = 1
  for (let i = 0; i < 1000; i++) roadTick(s, STEP, 0.2)
  assert.equal((s as Savanna).road?.count, 1)
})
