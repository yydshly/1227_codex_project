import assert from 'node:assert/strict'
import test from 'node:test'
import { create } from '../src/free/simulation'
import { parse } from '../src/free/save'
import { familySample } from '../src/free/tryFamily'
import { child, type Savanna } from '../src/free/model'
import { fallen, inherit, order } from '../src/free/life'
import { kin, kinAid, kinPerk, lineageEvent, promiseKin, tickFamily, validLineage } from '../src/free/lineage'

const restore = (s: Savanna) => parse(JSON.stringify(s))
test('The 1.9 snapshots recover their actual succession lines without inventing old outcomes', () => {
  for (const slot of [5, 10, 'hunt'] as const) {
    const s = familySample(slot)
    delete s.lineage
    const r = restore(s)
    assert.deepEqual(r.eco, s.eco)
    let leader = kin(r, r.animals[0])
    assert.equal(kin(r, child(r)!).parent, leader.id)
    for (let gen = r.generation - 1; gen > 0; --gen) {
      leader = r.lineage!.members.find((k) => k.id === leader.parent)!
      assert.equal(leader.leader, gen)
      if (leader.id < 0) {
        assert.ok(!leader.aid)
        assert.match(leader.fate, /未记载/)
      }
    }
    assert.deepEqual(restore(r).lineage, r.lineage)
  }
})

test('A recruit, a renamed calf and a sibling with the same name remain different individuals', () => {
  const s = create(42)
  order(s, 'call')
  const friend = s.animals.find((a) => a.role === 'herd')!,
    k = child(s)!,
    p = s.animals[0]
  const original = kin(s, k),
    trait = original.trait
  assert.equal(kin(s, friend).memories[0].peer, p.id)
  k.name = friend.name
  order(s, 'care')
  assert.equal(original.name, friend.name)
  assert.equal(original.trait, trait)
  assert.notEqual(original.id, friend.id)
  assert.equal(original.memories[0].peer, p.id)
  k.hp = 0
  fallen(s)
  assert.equal(original.left, 1)
  assert.ok(!original.aid)
  assert.equal(kin(s, p).memories[0].kind, 'loss')
  assert.equal(kin(s, p).memories[0].peer, k.id)
  assert.deepEqual(restore(s).lineage, s.lineage)
})

test('Care and temperament change the next leader’s real responses, without a personality reroll', () => {
  const s = create(82)
  const k = child(s)!
  const trait = kin(s, k).trait
  order(s, 'care')
  inherit(s, k)
  assert.equal(kin(s, k).trait, trait)
  assert.equal(kin(s, k).lesson, 'care')
  assert.match(kinPerk(s, k), /疗伤 6/)
  const r = restore(s)
  r.status = 'playing'
  r.care = 0
  child(r)!.hp = 50
  kin(r, r.animals[0]).trait = 'gentle'
  const t = restore(r)
  kin(t, t.animals[0]).trait = 'patient'
  order(r, 'care')
  order(t, 'care')
  assert.equal(child(r)!.hp, 84)
  assert.equal(child(t)!.hp, 76)
  assert.equal(r.care - t.care, 4)
})

function thirdHandover(s: Savanna) {
  for (let i = 0; i < 3; i++) {
    s.water = s.food = 100
    inherit(s, child(s)!)
    s.status = 'playing'
  }
  return restore(s)
}
test('A promise changes the elder’s destination and one-use aid. It survives a save and expires', () => {
  const s = create(42)
  const old = s.animals[0].id
  const t = restore(s)
  promiseKin(s, old, 'water')
  promiseKin(t, old, 'trail')
  const a = thirdHandover(s),
    b = thirdHandover(t)
  const departed = (q: Savanna) => q.lineage!.members.find((k) => k.id === old)!
  const elder = departed(a),
    other = departed(b)
  assert.ok(elder.left && other.left)
  assert.notEqual(elder.aid!.site, other.aid!.site)
  assert.match(kinAid(a, elder), /水分/)
  assert.match(kinAid(b, other), /饱食/)
  a.water = 30
  const d = a.sites[elder.aid!.site]
  a.animals[0].x = d.x
  a.animals[0].z = d.z
  a.t += 1
  tickFamily(a, 1)
  assert.equal(a.water, 55)
  assert.equal(kinAid(a, elder), '')
  assert.ok(kin(a, a.animals[0]).memories.some((m) => m.peer === old))
  const resumed = restore(a)
  resumed.t += 1
  tickFamily(resumed, 1)
  assert.equal(resumed.water, 55)
  const c = thirdHandover(b)
  assert.equal(kinAid(c, departed(c)), '')
})

test('A journal stays bounded under repeated actions. Invalid relatives and unsafe memory text are rejected', () => {
  const s = create(9, 'lion'),
    k = child(s)!
  for (let i = 0; i < 70; i++) lineageEvent(s, k, 'journey', '看到了' + i + '群斑马。')
  assert.equal(kin(s, k).memories.length, 7)
  assert.ok(validLineage(restore(s)))
  const bad = restore(s)
  bad.lineage!.members.push(bad.lineage!.members[0])
  assert.throws(() => restore(bad))
  kin(s, k).memories[0].text = '<img>'
  assert.throws(() => restore(s))
})
