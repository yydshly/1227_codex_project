import test from 'node:test'
import assert from 'node:assert/strict'
import { create, tick, STEP } from '../src/free/simulation'
import { order } from '../src/free/life'
import { child, herd, dist, type Savanna } from '../src/free/model'
import { spawn } from '../src/free/range'
import {
  battleTick,
  book,
  injury,
  jaw,
  opponent,
  screen,
  stalker,
  impactEnemy,
  hurtFactor,
} from '../src/free/combat'
import { parse } from '../src/free/save'
import { enterDelta, ford, leaveDelta } from '../src/free/delta'
import { banks, gate, patrol } from '../src/free/river'
import { basin } from '../src/free/ecology'
import { canChase } from '../src/free/chase'
import { overview } from '../src/free/atlas'

const reload = (s: Savanna) => parse(JSON.stringify(s))
function run(s: Savanna, seconds: number) {
  for (let i = 0; i < seconds / STEP; i++) tick(s)
}
function field(mode: 'gnu' | 'lion' = 'gnu') {
  const s = create(42, mode),
    p = s.animals[0]
  const h = s.animals.find((a) => a.kind === (s.pride ? 'hyena' : 'lion') && a.role === 'hunter')!
  Object.assign(h, {
    x: p.x,
    z: p.z - 3,
    cd: 0,
    timer: 1.5,
    action: 'warn',
    target: p.id,
    aim: { x: p.x, z: p.z },
  })
  if (s.pride) {
    s.pride.raid = h.id
    s.pride.meat = 1
  }
  return { s, p, h }
}
test('冲撞和护食反扑能伤敌，放弃追击不记击杀，继续追击才会移除敌人', () => {
  for (const mode of ['gnu', 'lion'] as const) {
    const { s, h } = field(mode)
    order(s, 'charge')
    run(s, 0.57)
    assert.ok(h.hp > 0 && h.hp < 100)
    assert.equal(h.action, 'stun')
    assert.ok(!s.battle?.wins)
    const copy = reload(s)
    order(copy, 'fight')
    run(copy, 0.17)
    const mid = reload(copy)
    assert.ok(mid.battle?.swing)
    run(mid, 0.6)
    assert.equal(mid.battle?.wins, 1)
    assert.ok(!mid.animals.some((a) => a.id === h.id))
    assert.equal(reload(mid).battle?.tracks[0].kind, h.kind)
    if (mid.pride) assert.equal(mid.pride.raid, 0)
  }
})
test('正面硬拼有受伤风险，消耗食水治疗，伤势和疤痕分别存续', () => {
  const { s, p, h } = field()
  order(s, 'fight')
  run(s, 0.55)
  assert.ok(p.hp < 100 && p.wound && h.hp < 100)
  assert.ok(hurtFactor(p) < 1)
  const r = reload(s)
  assert.equal(r.animals[0].wound, p.wound)
  r.danger = 0
  const { food, water } = r
  order(r, 'tend')
  order(r, 'tend')
  assert.equal(r.food, food - 8)
  assert.equal(r.water, water - 7)
  assert.equal(r.animals[0].scar, 1)
  r.protected = true
  for (let i = 0; i < 1200; i++) battleTick(r, STEP)
  assert.equal(hurtFactor(reload(r).animals[0]), 1)
})
test('护幼分担伤害，重伤者不替人挡伤；切换夹击会提高合力伤害', () => {
  const { s, p, h } = field()
  const k = child(s)!
  for (const a of [p, k]) Object.assign(a, { x: p.x, z: p.z })
  const ally = spawn(s, 'buffalo', 'herd', p.x + 2, p.z, '黑角')
  assert.equal(screen(s, k, 30), 15)
  assert.ok(ally.wound)
  assert.equal(screen(s, k, 30), 30)
  ally.wound = 0
  order(s, 'stance')
  assert.equal(screen(s, k, 30), 30)
  order(s, 'fight')
  run(s, 0.6)
  assert.ok(h.hp <= 25)
  assert.equal(reload(s).battle?.mode, 'flank')
  assert.equal(s.battle?.rescues, 1)
})
test('没有体力不能硬拼，拉开距离能躲开确认目标的近身扑击', () => {
  const { s, h } = field()
  s.stamina = 12
  order(s, 'fight')
  assert.ok(!s.battle?.swing)
  s.stamina = 100
  order(s, 'fight')
  run(s, 0.23)
  h.x = 50
  run(s, 0.4)
  assert.equal(h.hp, 100)
  assert.equal(s.battle?.wins, 0)
})
test('幼崽目击反击能学会侧击，家人遭袭会记住同一猎手', () => {
  const { s, p, h } = field()
  const k = child(s)!
  k.age = 0.8
  k.bond = 70
  Object.assign(k, { x: p.x + 2, z: p.z })
  injury(s, k, 21, h)
  assert.equal(opponent(s)?.victim, k.id)
  assert.equal(reload(s).animals.find((a) => a.id === h.id)?.grudge, k.id)
  impactEnemy(s, h, 100)
  assert.ok(k.veteran)
  assert.ok(s.lineage?.members.find((a) => a.id === k.id)?.memories.some((m) => m.text.includes('侧击')))
})
test('草原猎手死亡后的休养期、猎场压力和异地补位遵循本区域时钟', () => {
  const { s, h, p } = field()
  h.x = s.sites[0].x
  h.z = s.sites[0].z
  const b = basin(s, h)!
  b.pressure = 22
  s.t = 90
  impactEnemy(s, h, 100)
  assert.ok(b.pressure < 22)
  run(s, 0.1)
  const t = book(s).tracks[0]
  const prior = t.remaining
  Object.assign(p, { x: s.sites[ford].x, z: s.sites[ford].z })
  assert.ok(enterDelta(s))
  run(s, 1)
  assert.equal(t.remaining, prior)
  assert.ok(leaveDelta(s))
  Object.assign(p, { x: 82, z: 45 })
  b.wet = 94
  b.pressure = 0
  b.burn = 0
  s.weather = 'sun'
  t.remaining = 0.01
  battleTick(s, 0.04)
  const replacement = s.animals.find((a) => a.name === '灰鬃')
  assert.ok(replacement && replacement.id !== h.id)
  assert.equal(reload(s).battle?.tracks[0].remaining, 0)
})
test('一条鳄鱼只有一份伤势；击杀后全图和水道同步移除，远离才会补位', () => {
  const s = create(49)
  Object.assign(s.animals[0], { x: s.sites[ford].x, z: s.sites[ford].z })
  enterDelta(s)
  const d = s.delta!,
    a = patrol(d, 1)
  for (const m of herd(s)) {
    m.x = a.x + 2
    m.z = a.z
  }
  const c = jaw(d, 1)
  c.stun = 4
  c.at = { ...a }
  d.cooldown = 14
  order(s, 'fight')
  run(s, 0.61)
  assert.equal(c.hp, 42)
  const r = reload(s)
  run(r, 1.15)
  order(r, 'fight')
  run(r, 0.65)
  assert.equal(r.battle!.wins, 1)
  assert.equal(stalker(r.delta!, 1), undefined)
  assert.equal(reload(r).delta?.jaws?.[1].hp, 0)
  assert.ok(!r.delta!.strike)
  const dead = r.delta!.jaws![1]
  dead.gone = 0.01
  const q = patrol(r.delta!, 1)
  Object.assign(r.animals[0], q)
  battleTick(r, STEP)
  assert.equal(stalker(r.delta!, 1), undefined)
  Object.assign(r.animals[0], { x: banks[gate].x, z: banks[gate].z })
  battleTick(r, STEP)
  assert.equal(r.delta!.jaws![1].hp, 100)
  assert.ok(dist(stalker(r.delta!, 1)!, q) < 1)
})
test('世界图标记区域和迁居次数，不更改玩家坐标，拒绝非法伤势、搏斗与领地数据', () => {
  const { s, p, h } = field()
  const pos = [p.x, p.z]
  assert.match(overview(s), /渡河 0 次/)
  assert.deepEqual([p.x, p.z], pos)
  p.x = s.sites[ford].x
  p.z = s.sites[ford].z
  assert.ok(enterDelta(s))
  assert.match(overview(s), /渡河 1 次/)
  assert.ok(leaveDelta(s))
  assert.match(overview(s), /渡河 2 次/)
  impactEnemy(s, h, 100)
  const clean = reload(s)
  for (const damage of [
    (x: Savanna) => {
      x.battle!.tracks[0].name = '<svg>'
    },
    (x: Savanna) => {
      x.animals[0].wound = -10
    },
    (x: Savanna) => {
      jaw(x.delta!, 0).gone = 110
    },
    (x: Savanna) => {
      x.battle!.cooldown = -1
    },
    (x: Savanna) => {
      x.battle!.swing = { wet: false, id: 99999, to: { x: 0, z: 0 }, left: 0.03 }
    },
  ]) {
    const s = structuredClone(clean)
    damage(s)
    assert.throws(() => reload(s))
  }
})

test('未照料的伤口会发热耗水，回到安全地或主动清创都能退热', () => {
  const { s, p, h } = field()
  p.hp = 70
  s.protected = false
  s.danger = 0
  injury(s, p, 30, h)
  const water = s.water
  for (let i = 0; i < 190; i++) battleTick(s, 0.1)
  assert.ok(s.water < water)
  assert.equal(hurtFactor(p), 0.64)
  const quiet = reload(s)
  quiet.protected = true
  for (let i = 0; i < 20; i++) battleTick(quiet, 0.1)
  assert.equal(hurtFactor(quiet.animals[0]), 0.86)
  order(s, 'tend')
  assert.ok(!reload(s).animals[0].exposure)
})
test('体弱的领队贸然冲向狮子会死，家族档案保留死因，不获得击杀', () => {
  const { s, p } = field()
  p.hp = 2
  order(s, 'fight')
  run(s, 0.6)
  assert.equal(s.status, 'ended')
  assert.equal(p.hp, 0)
  assert.equal(s.battle?.wins, 0)
  assert.equal(s.battle?.tracks[0].loss, true)
  assert.equal(s.battle?.tracks[0].kind, 'lion')
})

test('远离家人的野群捕猎不打断陪练，穿越陪练路线或扑向孩子时必须中止', () => {
  const { s, p, h } = field()
  const k = child(s)!
  s.eco!.trips = [0]
  const w = spawn(s, 'zebra', 'wild', p.x + 14, p.z)
  h.target = w.id
  h.x = p.x + 8
  h.z = p.z
  h.aim = { x: w.x, z: w.z }
  assert.ok(canChase(s))
  h.aim = { x: p.x - 1, z: p.z }
  assert.ok(!canChase(s))
  h.aim = { x: w.x, z: w.z }
  h.target = k.id
  assert.ok(!canChase(s))
})
