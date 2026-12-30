import test from 'node:test'
import assert from 'node:assert/strict'
import { basin, canRepopulate, ecology, impact, migrationTarget, seedEcology } from '../src/free/ecology'
import { replenish, wildlife } from '../src/free/behaviour'
import { order } from '../src/free/life'
import { create, STEP, tick } from '../src/free/simulation'
import { dist, type Savanna, type Weather } from '../src/free/model'
import { parse } from '../src/free/save'

function world() {
  const s = create(42)
  assert.ok(s.eco)
  return s
}
function climate(s: Savanna, weather: Weather, seconds: number) {
  s.weather = weather
  for (let i = 0; i < seconds; i++) {
    ecology(s, 1)
    s.eco!.weather = s.weather
    s.t++
  }
}
function loneZebra() {
  const s = world()
  const a = s.animals.find((a) => a.kind === 'zebra')!
  s.animals = [s.animals[0], s.animals[1], a]
  a.action = 'idle'
  a.timer = 0
  return { s, a }
}
function forageFor(s: Savanna, seconds: number) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    s.t += STEP
    for (const a of s.animals) a.timer = Math.max(0, a.timer - STEP)
    wildlife(s, STEP)
  }
}

test('A 1.6 save retains its prior clock. Four separate basins belong to new families', () => {
  const s = world()
  const ponds = s.sites.filter((d) => d.kind === 'pond')
  assert.equal(s.eco!.season, 1)
  assert.deepEqual(
    ponds.map((d) => basin(s, d)!.pond),
    [0, 9, 15, 29]
  )
  assert.equal(basin(s, s.sites[6])!.pond, 9)
  assert.equal(basin(s, s.sites[17])!.pond, 15)
  assert.equal(basin(s, s.sites[24])!.pond, 29)
  delete s.eco
  const old = parse(JSON.stringify(s))
  const before = JSON.stringify(old)
  seedEcology(old)
  impact(old, old.sites[1], 'hunt')
  ecology(old, STEP)
  assert.equal(basin(old, old.sites[1]), undefined)
  assert.equal(JSON.stringify(old), before)
})

test('A hunt displaces local wildlife; rain relieves pressure and advances the front only once', () => {
  const s = world(),
    where = s.sites[1],
    b = basin(s, where)!
  impact(s, where, 'drink')
  impact(s, where, 'graze')
  assert.equal(b.pressure, 11)
  for (let i = 0; i < 2; i++) impact(s, where, 'hunt')
  assert.equal(b.pressure, 59)
  assert.ok(s.log.some((line) => line.text.includes('琥珀潭') && line.text.includes('迁出')))
  assert.equal(basin(s, s.sites[9])!.pressure, 0)
  for (const d of s.sites) if (d.kind === 'pond') d.stock = 0
  climate(s, 'rain', 8)
  assert.ok(s.sites[9].stock > s.sites[0].stock)
  assert.equal(s.eco!.season, 2)
  assert.equal(s.eco!.front, 9)
  const saved = parse(JSON.stringify(s))
  climate(saved, 'rain', 38)
  assert.equal(saved.eco!.season, 2)
  assert.ok(saved.eco!.basins[0].pressure < 38)
  for (const id of [15, 29, 0]) {
    climate(saved, 'sun', 1)
    climate(saved, 'rain', 1)
    assert.equal(saved.eco!.front, id)
  }
})

test('The live clock charges grazing pressure once and preserves it across a reload', () => {
  const s = world(),
    d = s.sites[1]
  s.destination = { x: d.x, z: d.z }
  for (let i = 0; i < 5 / STEP && s.destination; i++) tick(s)
  order(s, 'use')
  order(s, 'use')
  assert.equal(s.meals, 1)
  assert.equal(basin(s, d)!.pressure, 8)
  const resumed = parse(JSON.stringify(s))
  for (let i = 0; i < STEP ** -1; i++) tick(resumed)
  const pressure = basin(resumed, d)!.pressure
  assert.ok(pressure < 8 && pressure > 7)
  assert.equal(basin(resumed, s.sites[15])!.pressure, 0)
})

test('Fire scars slow new shoots. A replanted pasture recovers 60% faster', () => {
  const s = world(),
    plot = s.sites[1],
    b = basin(s, plot)!
  s.fires = [{ x: plot.x, z: plot.z, r: 2 }]
  climate(s, 'fire', 1)
  assert.equal(plot.stock, 0)
  assert.equal(b.burn, 45)
  assert.equal(basin(s, s.sites[15])!.burn, 0)
  s.fires = []
  const nursery = structuredClone(s)
  nursery.eco!.nursery.push(plot.id)
  climate(s, 'rain', 6)
  climate(nursery, 'rain', 6)
  assert.equal(b.burn, 36)
  assert.ok(plot.stock > 0 && plot.stock < 6)
  assert.ok(Math.abs(nursery.sites[plot.id].stock / plot.stock - 1.6) < 0.001)
  climate(s, 'rain', 32)
  assert.equal(b.burn, 0)
  assert.ok(plot.stock > 22)
})

test('Repeated dry spells leave one deep water source. The rain replenishes every watershed', () => {
  const s = world()
  for (let i = 0; i < 8; i++) {
    climate(s, 'sun', 64)
    climate(s, 'drought', 52)
    climate(s, 'fire', 34)
    const ponds = s.sites.filter((d) => d.kind === 'pond')
    assert.ok(ponds.some((d) => d.stock < 6))
    assert.ok(ponds.some((d) => d.stock >= 6))
    climate(s, 'rain', 46)
    assert.ok(ponds.every((d) => d.stock >= 60))
    assert.ok(s.sites.every((d) => d.stock >= 0 && d.stock <= 100))
    assert.ok(s.eco!.basins.every((b) => b.wet >= 0 && b.wet <= 100))
  }
})

test('A wild grazer actually walks to the grass before consuming a finite portion', () => {
  const { s, a } = loneZebra()
  const d = s.sites[1]
  a.x = d.x - 11
  a.z = d.z
  s.t = 30
  forageFor(s, 1)
  assert.equal(a.action, 'walk')
  assert.equal(migrationTarget(s, a)?.id, d.id)
  assert.equal(d.stock, 100)
  forageFor(s, 7)
  assert.ok(dist(a, d) < d.r + 0.2)
  assert.ok(d.stock < 100)
  assert.equal(a.action, 'graze')
  assert.equal(migrationTarget(s, a), undefined)
  assert.ok(basin(s, d)!.pressure > 0)
})

test('A herd in drought bypasses an empty pool and a closed well to drink at an open one', () => {
  const { s, a } = loneZebra()
  s.t = 48
  s.weather = 'drought'
  const well = s.sites[20]
  well.active = true
  well.stock = 75
  a.x = well.x - 10
  a.z = well.z
  for (const d of s.sites) if (d.kind === 'pond') d.stock = 0
  forageFor(s, 0.2)
  assert.equal(migrationTarget(s, a)?.id, well.id)
  const saved = parse(JSON.stringify(s))
  forageFor(s, 7)
  forageFor(saved, 7)
  assert.ok(well.stock < 75 && well.stock > 8)
  assert.equal(a.action, 'drink')
  assert.deepEqual(saved.animals[2], a)
  assert.equal(saved.sites[well.id].stock, well.stock)
})

test('Local overhunting changes a herd’s destination and sends it out of the valley', () => {
  const { s, a } = loneZebra()
  s.t = 31
  Object.assign(a, { x: 3, z: 14 })
  const unpressured = structuredClone(s)
  forageFor(unpressured, 0.2)
  assert.equal(unpressured.animals[2].action, 'graze')
  const here = basin(s, a)!
  for (let i = 0; i < 4; i++) impact(s, a, 'hunt')
  forageFor(s, 0.2)
  assert.equal(a.action, 'walk')
  assert.notEqual(basin(s, migrationTarget(s, a)!)!.pond, here.pond)
  forageFor(s, 28)
  assert.notEqual(basin(s, a)!.pond, here.pond)
})

test('A missing herd member can return only offscreen and once water, grass and pressure recover', () => {
  const s = world()
  const far = s.animals.find((a) => a.kind === 'zebra' && a.x > 60)!
  const b = basin(s, far)!
  s.animals = s.animals.filter((a) => a !== far)
  const size = s.animals.length
  s.t = 84
  b.pressure = 91
  replenish(s)
  assert.equal(s.animals.length, size)
  b.pressure = 0
  s.sites[b.pond].stock = 1
  assert.equal(canRepopulate(s, far), false)
  s.sites[b.pond].stock = 90
  const p = s.animals[0]
  p.x = far.x
  p.z = far.z
  replenish(s)
  assert.equal(s.animals.length, size)
  p.x = 0
  p.z = 26
  replenish(s)
  assert.equal(s.animals.length, size + 1)
  assert.equal(s.animals.at(-1)!.group, far.group)
  replenish(s)
  assert.equal(s.animals.length, size + 1)
})
