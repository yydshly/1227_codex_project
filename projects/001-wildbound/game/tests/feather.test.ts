import test from 'node:test'
import assert from 'node:assert/strict'
import { create, STEP } from '../src/free/simulation'
import { child, type Savanna } from '../src/free/model'
import { fallen } from '../src/free/life'
import { wayfinder } from '../src/free/ecoUi'
import { parse } from '../src/free/save'
import {
  hasReturned,
  nestTick,
  nestOrder,
  nestGoal,
  awaken,
  localDay,
  birdPoint,
  nestNote,
} from '../src/free/nest'
function setup() {
  const s = create(43)
  const k = child(s)!
  s.home = 3
  s.sites[3].active = true
  s.level = 1
  k.age = 0.42
  k.bond = 72
  s.nest = { witness: k.id, name: k.name, phase: 'invited', gen: 1, site: 2, progress: 0 }
  return s
}
const reload = (s: Savanna) => parse(JSON.stringify(s))
for (const choice of ['watch', 'fly'])
  test('白羽 · ' + choice + ' 存档、次日相认、重逢只兑现一次', () => {
    let s = setup()
    nestOrder(s, 'seek')
    const d = nestGoal(s)
    Object.assign(s.animals[0], { x: d.x + 6, z: d.z })
    nestOrder(s, choice)
    for (let i = 0; i < 245; i++) {
      if (choice === 'fly') {
        const a = birdPoint(s)
        s.animals[0].x = a.x
        s.animals[0].z = a.z
      }
      nestTick(s, STEP)
      if (i === 70) s = reload(s)
    }
    assert.equal(s.nest!.phase, 'wait')
    s = reload(s)
    awaken(s)
    assert.equal(s.nest!.phase, 'wait')
    awaken(s, localDay() + 1)
    assert.equal(s.nest!.phase, 'return')
    nestOrder(s, 'seek')
    s = reload(s)
    const gift = nestGoal(s)
    assert.equal(gift.kind, choice === 'watch' ? 'pond' : 'grass')
    Object.assign(s.animals[0], { x: gift.x, z: gift.z })
    nestTick(s, STEP)
    assert.equal(s.nest!.phase, 'done')
    assert.ok(nestNote(s).includes(gift.name))
    gift.stock = 21
    s = reload(s)
    awaken(s, localDay() + 3)
    nestTick(s, STEP)
    assert.equal(s.sites[gift.id].stock, 21)
  })
test('草场断粮后避开烧焦和耗尽的地点', () => {
  const s = setup()
  s.food = 6
  s.sites[1].stock = 0
  s.fires.push({ ...s.sites[7], r: 4 })
  const goal = wayfinder(s)!
  assert.ok(![s.sites[1].name, s.sites[7].name].includes(goal.name))
  assert.ok(s.sites.some((a) => a.name === goal.name && a.kind === 'grass'))
})

test('不信任、未成年、离群的孩子无法临危接班，成年近亲继任仍需觅食', () => {
  for (const option of ['bond', 'age', 'away', 'near']) {
    const s = setup()
    const a = s.animals[0],
      k = child(s)!
    k.age = option === 'age' ? 0.95 : 1
    k.bond = option === 'bond' ? 45 : 70
    k.x = a.x + (option === 'away' ? 14 : 1)
    k.z = a.z
    s.food = 0
    a.hp = 0
    fallen(s)
    if (option === 'near') {
      assert.equal(s.status, 'playing')
      assert.equal(s.animals[0].id, k.id)
      assert.equal(s.generation, 2)
      assert.equal(s.food, 0)
      assert.ok(!s.animals.includes(a))
      assert.equal(reload(s).generation, 2)
    } else assert.equal(s.status, 'ended')
  }
})
test('无白羽老档可读，错误位置和伪造阶段不可读', () => {
  const s = setup()
  assert.throws(() => reload({ ...s, nest: { ...s.nest!, site: 999 } }))
  assert.throws(() => reload({ ...s, nest: { ...s.nest!, phase: 'follow' } }))
  delete s.nest
  assert.ok(!reload(s).nest)
})
test('白羽不要求隔天上线，接班和隔天回来都能续上，旧日重复登录不重发', () => {
  const s = setup()
  Object.assign(s.nest!, { phase: 'wait', chosen: 'watch', date: 20261231 })
  assert.ok(!hasReturned(s, 20261230))
  assert.ok(!hasReturned(s, 20261231))
  assert.ok(hasReturned(s, 20270101))
  s.generation++
  awaken(s, 20261231)
  assert.equal(s.nest!.phase, 'return')
  const n = s.log.length
  awaken(s, 20270101)
  assert.equal(s.log.length, n)
})
test('地图标点优先，清除后恢复正确的补给路线', () => {
  const s = setup()
  s.food = 10
  s.waypoint = { name: '南岸', x: 38, z: 24 }
  assert.equal(wayfinder(s)?.name, '南岸')
  delete s.waypoint
  assert.equal(wayfinder(s)?.name, '青穗坡')
})
