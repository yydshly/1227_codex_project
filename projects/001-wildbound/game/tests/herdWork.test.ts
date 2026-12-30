import assert from 'node:assert/strict'
import test from 'node:test'
import { create, STEP, tick } from '../src/free/simulation'
import { child, dist, herd, type Animal, type Savanna } from '../src/free/model'
import { order } from '../src/free/life'
import { learnFrom } from '../src/free/learning'
import { parse } from '../src/free/save'
import { spawn } from '../src/free/range'
import { herdOptions, herdPost, validWork } from '../src/free/herdWork'

function prepare() {
  const s = create(42)
  order(s, 'call')
  const friend = herd(s).find((a) => a.role === 'herd')!
  const hunter = s.animals.find((a) => a.kind === 'lion')!
  return { s, friend, hunter, p: s.animals[0], calf: child(s)!, grass: s.sites[1] }
}
const assign = (s: Savanna, a: Animal, job: string) => order(s, 'family:' + a.id + ':' + job)
function wait(s: Savanna, seconds: number) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) tick(s)
}
function until(s: Savanna, done: () => boolean, seconds: number) {
  for (let i = 0; i < seconds / STEP && !done(); i++) tick(s)
  assert.ok(done(), s.feed)
}
const load = (s: Savanna) => parse(JSON.stringify(s))

test('A recruit walks out, cuts a real bundle and must bring it home, even across a save', () => {
  const { s, friend, p, grass } = prepare()
  const food = s.food,
    range = dist(friend, grass)
  assign(s, friend, 'graze')
  assert.match(herdPost(s, friend), /青穗坡/)
  wait(s, 0.5)
  assert.ok(dist(friend, grass) < range)
  assert.equal(grass.stock, 100)
  until(s, () => !!friend.bundle, 5)
  assert.ok(dist(friend, p) > 5)
  assert.ok(s.food < food)
  assert.equal(grass.stock, 88)
  assert.ok(s.eco!.basins[0].pressure > 0)
  assert.match(herdPost(s, friend), /带草/)
  const resumed = load(s)
  wait(s, 1.5)
  wait(resumed, 1.5)
  assert.deepEqual(load(resumed), load(s))
  assert.equal(friend.bundle, undefined)
  assert.ok(s.food > food + 9)
  assert.equal(s.hay, 0)
  assert.ok(friend.cd > 20)
  assert.equal(s.log.filter((entry) => entry.text.includes('带回嫩草')).length, 1)
  assign(s, friend, 'follow')
  assign(s, friend, 'graze')
  wait(s, 6)
  assert.equal(s.log.filter((entry) => entry.text.includes('带回嫩草')).length, 1)
})

test('Recalling a worker or losing its bundle to a hunter gives no free meal', () => {
  const { s, friend, grass, hunter, p, calf } = prepare()
  s.animals = [p, calf, friend, hunter]
  hunter.cd = 100
  assign(s, friend, 'graze')
  wait(s, 1)
  assign(s, friend, 'follow')
  wait(s, 4)
  assert.equal(friend.duty, undefined)
  assert.equal(grass.stock, 100)
  assert.ok(dist(friend, p) < 7)
  assign(s, friend, 'graze')
  until(s, () => !!friend.bundle, 6)
  const food = s.food
  Object.assign(hunter, {
    cd: 0,
    action: 'pounce',
    timer: 1,
    x: friend.x + 0.16,
    z: friend.z,
    aim: { x: friend.x, z: friend.z },
    target: friend.id,
  })
  tick(s)
  assert.equal(friend.hp, 70)
  assert.equal(friend.bundle, undefined)
  assert.match(s.feed, /草束散落/)
  wait(s, 3)
  assert.ok(s.food < food)
})

test('A sentry intercepts a real pounce, buys time and teaches a nearby calf', () => {
  const { s, friend, hunter, p, calf } = prepare()
  s.animals = [p, calf, friend, hunter]
  s.t = 12
  Object.assign(hunter, { cd: 1, x: p.x + 14, z: p.z, origin: { x: p.x + 14, z: p.z }, target: p.id })
  assign(s, friend, 'watch')
  until(s, () => hunter.action === 'warn', 4)
  assert.ok(hunter.timer > 2)
  assert.ok(friend.x > p.x && friend.x < hunter.x)
  assert.equal(friend.action, 'guard')
  assert.equal(calf.memory!.defended, false)
  until(s, () => hunter.action === 'flee', 4)
  assert.equal(p.hp, 100)
  assert.equal(calf.hp, 100)
  assert.equal(friend.hp, 84)
  assert.ok(friend.wound)
  assert.equal(hunter.grudge, friend.id)
  assert.equal(load(s).battle?.rescues, 1)
  assert.ok(friend.cd > 20)
  assert.equal(s.defended, 1)
  assert.equal(calf.memory!.defended, true)
  assert.ok(validWork(load(s)))
})

test('Young workers need maturity and the matching field lesson, and only forage nearby', () => {
  const { s, p, calf, grass } = prepare()
  s.animals = [p, calf]
  const check = (job: string) => herdOptions(s, calf).find((o) => o.id === job)!
  assert.match(check('graze').blocked!, /50%/)
  calf.age = 0.5
  assert.match(check('graze').blocked!, /两处/)
  assign(s, calf, 'graze')
  assert.equal(calf.duty, undefined)
  for (const d of [s.sites[7], grass]) {
    p.x = d.x
    p.z = d.z
    calf.x = d.x + 1.5
    calf.z = d.z
    learnFrom(s, 'graze')
  }
  p.x = 0
  p.z = 26
  calf.x = 1
  calf.z = 26
  assign(s, calf, 'graze')
  assert.equal(load(s).animals[1].duty, 'graze')
  wait(s, 4)
  assert.equal(grass.stock, 100)
  s.destination = { x: 4, z: 23 }
  until(s, () => !!calf.bundle, 7)
  until(s, () => !calf.bundle, 3)
  assert.ok(grass.stock < 94)
  assert.ok(check('watch').blocked)
  learnFrom(s, 'guard')
  assign(s, calf, 'watch')
  assert.equal(calf.duty, 'watch')
})

test('An experienced calf shares a drink or a meal at a stop and leaves a player portion', () => {
  for (const water of [false, true]) {
    const { s, p, calf, grass } = prepare()
    s.animals = [p, calf]
    wait(s, 3.1) // Let the initial recall finish before the family stops to eat.
    calf.age = 0.53
    const d = water ? s.sites[0] : grass
    p.x = d.x
    p.z = d.z
    calf.x = d.x + 1.6
    calf.z = d.z
    if (water) {
      calf.memory!.water = d.id
      s.water = 24
    } else {
      calf.memory!.grass = [d.id, 7]
      s.food = 24
    }
    d.stock = 30
    tick(s)
    assert.equal(calf.action, water ? 'drink' : 'graze')
    assert.ok(d.stock >= 22 && d.stock < 30)
    assert.ok(calf.cd > 20)
    assert.ok((water ? s.water : s.food) > 29)
    assert.equal(s.hay, 0)
    assert.equal(s.meals + s.drinks, 0)
  }
})

test('Group foraging dispatches one companion and individual assignments cannot stack', () => {
  const { s, p, calf, friend, grass } = prepare()
  const elder = spawn(s, 'gnu', 'elder', grass.x, grass.z, '青岚')
  s.animals = [p, calf, friend, elder]
  friend.x = grass.x
  friend.z = grass.z
  friend.mood = 0
  order(s, 'formation')
  order(s, 'formation')
  tick(s)
  assert.equal(grass.stock, 92)
  assign(s, elder, 'graze')
  assign(s, friend, 'graze')
  assert.equal(friend.duty, undefined)
  assert.match(herdOptions(s, friend).find((o) => o.id === 'graze')!.blocked!, /青岚/)
  assign(s, friend, 'watch')
  assert.ok(validWork(load(s)))
  assign(s, elder, 'follow')
  assert.equal(elder.duty, undefined)
})

test('Invalid commands and malformed saved duties cannot create extra workers', () => {
  const { s, p, calf, friend, hunter } = prepare()
  for (const a of [p, hunter, calf]) {
    assign(s, a, 'watch')
    assert.equal(a.duty, undefined)
    assert.throws(() =>
      parse(JSON.stringify({ ...s, animals: s.animals.map((b) => (b === a ? { ...b, duty: 'watch' } : b)) }))
    )
  }
  assign(s, friend, 'graze:watch')
  assert.equal(friend.duty, undefined)
  friend.bundle = true
  assert.throws(() => load(s))
  delete friend.bundle
  friend.duty = 'graze'
  const second = spawn(s, 'gnu', 'elder', 1, 26)
  second.duty = 'graze'
  assert.throws(() => load(s))
  const lion = create(1, 'lion')
  assert.deepEqual(herdOptions(lion, child(lion)!), [])
})
