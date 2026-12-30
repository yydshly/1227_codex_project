import test from 'node:test'
import assert from 'node:assert/strict'
import { create, STEP, tick } from '../src/free/simulation'
import { child, type Savanna } from '../src/free/model'
import { kin } from '../src/free/lineage'
import { order } from '../src/free/life'
import { parse } from '../src/free/save'
import { familySample } from '../src/free/tryFamily'
import { provisionTick, provisionNote, toggleProvisions, validProvisions } from '../src/free/provisions'
import { panel } from '../src/free/panels'
import { initialTeam, teamwork } from '../src/free/prideWork'

const reload = (s: Savanna) => parse(JSON.stringify(s))
function walk(s: Savanna, index: number) {
  const d = s.sites[index]
  const p = s.animals[0],
    k = child(s)!
  p.x = d.x
  p.z = d.z
  p.speed = 5
  k.x = d.x + 2
  k.z = d.z
  s.destination = { x: d.x + 12, z: d.z }
  s.water = 27
  s.food = 40
  return d
}

test('两种家族都能在分工页决定是否顺路补给，首代教学与旧世界保留手动操作', () => {
  for (const mode of ['gnu', 'lion'] as const) {
    const s = create(42, mode)
    const place = walk(s, 0)
    provisionTick(s, STEP)
    assert.equal(s.water, 27)
    assert.equal(place.stock, 100)
    assert.match(
      panel('herd', s, () => ''),
      /data-free="provisions" aria-pressed="true"/
    )
    toggleProvisions(s)
    const t = reload(s)
    assert.match(
      panel('herd', t, () => ''),
      /data-free="provisions" aria-pressed="false"/
    )
    t.generation = 2
    provisionTick(t, STEP)
    assert.equal(t.water, 27)
    toggleProvisions(t)
    provisionTick(t, STEP)
    assert.ok(t.water > 27)
    assert.equal(t.sites[0].stock, 96)
    if (!t.pride) assert.equal(child(t)!.memory!.water, 0)
    delete t.eco
    assert.doesNotMatch(
      panel('herd', t, () => ''),
      /data-free="provisions"/
    )
  }
})
test('携带识水经验的同行者能多补水，存档和切换开关不能刷新饮水间隔', () => {
  const s = familySample(31)
  const site = walk(s, 0)
  site.stock = 100
  const route = s.destination
  const before = s.eco!.basins[0].pressure
  kin(s, child(s)!).trait = 'keen'
  s.until = s.t + 2
  s.feed = '火势将至'
  provisionTick(s, STEP)
  assert.equal(s.water, 71)
  assert.equal(site.stock, 96)
  assert.equal(s.eco!.basins[0].pressure, before + 3)
  assert.equal(s.feed, '火势将至')
  assert.equal(s.destination, route)
  assert.match(provisionNote(s), /1 次/)
  const t = reload(s)
  t.water = 15
  toggleProvisions(t)
  toggleProvisions(t)
  provisionTick(t, 1)
  assert.equal(t.sites[0].stock, 96)
  assert.equal(t.water, 15)
  provisionTick(t, 22)
  assert.equal(t.sites[0].stock, 92)
  assert.equal(t.water, 59)
})
test('孤身、起火、枯井、深水、追猎中途与手动采草都不能再拿一份补给', () => {
  for (const danger of ['alone', 'fire', 'dry', 'well', 'deep', 'prey', 'event', 'guard']) {
    const s = familySample(31),
      p = s.animals[0],
      d = walk(s, danger === 'well' ? 6 : 0)
    if (danger === 'alone') child(s)!.x += 32
    if (danger === 'fire') s.fires.push({ x: p.x, z: p.z, r: 2 })
    if (danger === 'dry') d.stock = 9
    if (danger === 'well') d.active = false
    if (danger === 'deep') {
      p.x = 38
      p.z = 0
      child(s)!.x = 39
      child(s)!.z = 0
    }
    if (danger === 'prey') s.pride!.sneak = true
    if (danger === 'event') s.eco!.saga!.phase = 'guard'
    if (danger === 'guard') s.formation = 'guard'
    provisionTick(s, STEP)
    assert.equal(s.water, 27, danger)
  }
})
test('草食家族只吃脚下的草，留 22 单位草料与两份迁居干草，不会替玩家囤草', () => {
  const s = create(42),
    d = walk(s, 1)
  s.generation = 2
  s.hay = 2
  d.stock = 34
  s.formation = 'forage'
  provisionTick(s, STEP)
  assert.equal(d.stock, 34)
  s.formation = 'trail'
  provisionTick(s, STEP)
  assert.equal(d.stock, 22)
  assert.equal(s.hay, 2)
  assert.ok(s.food >= 58)
  assert.deepEqual(child(s)!.memory!.grass, [1])
  s.food = 11
  provisionTick(s, 27)
  assert.equal(s.food, 11)
  s.hay = 3
  provisionTick(s, STEP)
  assert.equal(s.food, 35)
  assert.equal(s.hay, 2)
})
test('母狮只吃巢中余粮，照料幼狮的两份与最后一份不会被抢用', () => {
  const s = familySample(31)
  const e = s.eco!
  s.food = 15
  provisionTick(s, STEP)
  assert.equal(s.food, 47)
  assert.equal(e.stock, 2)
  s.food = 15
  provisionTick(s, 27)
  assert.equal(e.stock, 2)
  assert.equal(s.food, 15)
  s.pride!.team!.role = 'rest'
  e.stock = 1
  provisionTick(s, STEP)
  assert.equal(e.stock, 1)
  e.stock = 2
  walk(s, 0)
  s.food = 15
  provisionTick(s, STEP)
  assert.equal(e.stock, 2)
})
test('独猎带回的第二份猎物在野外让给饥饿的母亲，幼狮照常吃第一份', () => {
  const s = familySample('hunt')
  const t = (s.pride!.team! = initialTeam()),
    k = child(s)!
  walk(s, 0)
  s.food = 15
  kin(s, k).trait = 'gentle'
  Object.assign(t, { phase: 'return', prize: 'zebra', cargo: 2 })
  teamwork(s, k, STEP)
  assert.equal(t.cargo, 0)
  assert.equal(t.catches, 1)
  assert.equal(s.pride!.shared, 3)
  assert.equal(s.food, 55)
  assert.equal(s.provisions!.assisted, 1)
  assert.ok(!teamwork(s, k, STEP))
  assert.equal(s.food, 55)
})
test('独猎召回后恢复原速度，玩家自己选择的潜行不会被覆盖', () => {
  for (const stance of ['moving', 'sneaking', 'switched']) {
    const s = familySample('hunt')
    if (stance === 'sneaking') order(s, 'formation')
    order(s, 'team')
    assert.equal(s.pride!.sneak, true)
    const t = reload(s)
    if (stance === 'switched') {
      order(t, 'formation')
      order(t, 'formation')
    }
    order(t, 'team')
    for (let i = 0; i < 30; i++) tick(t)
    assert.equal(t.pride!.sneak, stance !== 'moving')
    assert.equal(reload(t).pride!.team!.resumeWalk, undefined)
  }
})
test('拒绝超长冷却、错误开关与空闲时出现的临时潜行状态', () => {
  for (const data of [{ meal: 27 }, { drink: -1 }, { assisted: 0.5 }, { enabled: 'true' }]) {
    const s = familySample(31)
    toggleProvisions(s)
    Object.assign(s.provisions!, data)
    assert.equal(validProvisions(s), false)
  }
  const s = familySample(31)
  s.pride!.team!.resumeWalk = true
  assert.throws(() => reload(s))
})
