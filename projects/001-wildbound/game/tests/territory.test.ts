import test from 'node:test'
import assert from 'node:assert/strict'
import { familySample } from '../src/free/tryFamily'
import { parse } from '../src/free/save'
import { child, dist, type Savanna } from '../src/free/model'
import { choosePath } from '../src/free/saga'
import { settle } from '../src/free/branches'
import { pathMemory } from '../src/free/sagaBook'
import { chart, groundGift, stopAt } from '../src/free/territory'
import { denOptions, setHomeward, arrive } from '../src/free/settlement'
import { order } from '../src/free/life'
import { tick, STEP } from '../src/free/simulation'

const reload = (s: Savanna) => parse(JSON.stringify(s))
function finished() {
  const s = familySample(31),
    e = s.eco!,
    b = e.saga!
  choosePath(s, 0)
  e.step = 3
  e.target = -1
  settle(s, b)
  pathMemory(s)
  return reload(s)
}
test('两条支路的实地位置不同，干湿变化与重读不会移动已接下的任务', () => {
  const s = familySample(31)
  assert.equal(s.waypoint, undefined)
  assert.equal(stopAt(s, 0, 0)!.name, '白鹭·旧辙')
  assert.equal(stopAt(s, 0, 1)!.name, '荆棘·象道')
  assert.ok(dist(stopAt(s, 0, 0)!, stopAt(s, 0, 1)!) > 16)
  choosePath(s, 0)
  const pin = stopAt(s, 0)!
  assert.ok(dist(pin, s.sites[pin.id]) >= 8)
  for (const area of s.eco!.basins) area.wet = 1
  assert.deepEqual(stopAt(reload(s), 0), pin)
  const a = s.eco!.saga!.arc!
  a.terrain![0][0].key = -789
  assert.throws(() => reload(s))
})
test('同一家族在失水或丰水时发现不同生境，避开刚走过的地块', () => {
  const s = finished(),
    e = s.eco!,
    b = e.saga!,
    a = b.arc!
  const route = () => chart(s, 0, ['seep', 'circle', 'break'], a.pond, b.records)
  for (const q of e.basins) q.wet = 9
  const dry = route()
  for (const q of e.basins) q.wet = 98
  const rain = route()
  assert.equal(dry[0].cover, 'salt')
  assert.equal(rain[0].cover, 'reed')
  assert.ok([...dry, ...rain].every((q) => !b.records[0].plots!.includes(q.key)))
  b.records[0].places![0] = '不存在的地点'
  assert.throws(() => reload(s))
})
test('亲历兽径得食，亲人代办不重复获取地块补给', () => {
  const s = familySample(31)
  choosePath(s, 0)
  s.food = 44
  s.water = 35
  groundGift(s, 0, true)
  assert.equal(s.food, 52)
  s.eco!.saga!.arc!.helper = '长辈'
  assert.equal(groundGift(s, 1, true), '')
  assert.equal(s.water, 35)
})
test('迁巢在两代到齐后才扣一份口粮，读档保留新家与家族记录', () => {
  const s = finished()
  const old = s.home,
    food = s.eco!.stock
  const next = setHomeward(s, true)!
  assert.ok(next, denOptions(s)!.blocked)
  assert.equal(s.eco!.stock, food)
  const t = reload(s)
  const p = t.animals[0],
    k = child(t)!
  p.x = next.x
  p.z = next.z
  arrive(t)
  assert.equal(t.home, old)
  k.x = next.x
  k.z = next.z
  arrive(t)
  arrive(t)
  const after = reload(t)
  assert.equal(after.home, next.id)
  assert.equal(after.eco!.stock, food - 1)
  assert.ok(after.sites[next.id].active && !after.sites[old].active)
  assert.equal(after.eco!.saga!.records[0].den, next.id)
  assert.equal(denOptions(after), undefined)
})
test('改走旧巢不收费，存粮不足不出发，拒绝错指水塘的搬家存档', () => {
  const s = finished(),
    n = s.eco!.stock
  setHomeward(s, true)
  setHomeward(s, false)
  assert.equal(s.eco!.saga!.moving, undefined)
  assert.equal(s.eco!.stock, n)
  s.eco!.stock = 0
  assert.equal(setHomeward(s, true), undefined)
  s.eco!.saga!.moving = 0
  assert.throws(() => reload(s))
})
test('母狮只能在家取粮，按住快捷键或连点不会多扣', () => {
  const s = familySample(31),
    p = s.animals[0],
    d = s.sites[s.home]
  s.food = 15
  s.eco!.stock = 2
  p.x = 0
  p.z = 0
  order(s, 'snack')
  assert.equal(s.eco!.stock, 2)
  p.x = d.x
  p.z = d.z
  order(s, 'snack')
  order(s, 'snack')
  assert.equal(s.food, 47)
  assert.equal(s.eco!.stock, 1)
})
test('暴雨中从东岸点击月牙焦林，途经浅滩而不会被水流冲到停步', () => {
  const s = familySample(31),
    dest = { x: 19, z: -48 }
  s.weather = 'rain'
  s.weatherLeft = 58
  s.destination = { ...dest }
  let ford = false
  for (let i = 0; s.destination && i < 50 / STEP; i++) {
    tick(s)
    if ([21, 22].some((id) => dist(s.animals[0], s.sites[id]) < 6)) ford = true
  }
  assert.ok(ford)
  assert.ok(dist(s.animals[0], dest) < 1, s.feed)
})
