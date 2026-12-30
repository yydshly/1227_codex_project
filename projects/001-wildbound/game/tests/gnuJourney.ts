import assert from 'node:assert/strict'
import { create, tick, STEP } from '../src/free/simulation'
import { order } from '../src/free/life'
import { child, dist, riverX, riverHalf, type Point, type Savanna } from '../src/free/model'
import { guidePoint } from '../src/free/generations'
import { nearest, walkable } from '../src/free/range'
import { learned } from '../src/free/learning'
import { parse } from '../src/free/save'
import { assist, assistance } from '../src/free/saga'
import { tacticMarker } from '../src/free/tactics'

// Headless driver shared with the checks/fieldXX/gnu.ts sessions. All movement and actions
// are player inputs. Stepping uses the normal simulation clock.
export function tenGenerations(onFinish?: (s: Savanna) => void, observe?: (s: Savanna, dt: number) => void) {
  let s = create(42)
  let defended = 0
  function step() {
    tick(s)
    observe?.(s, STEP)
    const e = s.eco!
    if (
      !e.saga &&
      e.enemy &&
      (e.outing < 0 ||
        dist(
          s.animals[0],
          s.animals.find((a) => a.id === e.enemy)!
        ) <= 13)
    ) {
      order(s, 'call')
      if (!e.enemy) defended++
    }
    if (s.status === 'ended' || !child(s)) assert.fail(s.reason || s.feed)
  }
  function wait(seconds: number) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) step()
  }
  function go(id: number | Point, interact = true, trackMarker = false) {
    let d = typeof id === 'number' ? s.sites[id] : id
    s.destination = walkable(s.animals[0], d)
    for (let i = 0; s.destination && i < 55 / STEP; i++) {
      step()
      if (trackMarker && i % 8 === 7) {
        const moving = guidePoint(s)
        if (moving && dist(d, moving) > 0.6) {
          d = moving
          s.destination = walkable(s.animals[0], d)
        }
      }
    }
    const radius = 'r' in d && typeof d.r === 'number' ? d.r : 0
    assert.ok(dist(s.animals[0], d) < radius + 1, 'Could not reach ' + JSON.stringify(d))
    wait(0.5)
    if (interact) order(s, 'use')
  }
  function harvest(id: number, total: number) {
    go(id)
    for (let i = 1; i < total; i++) {
      wait(1)
      order(s, 'use')
    }
  }
  function practice() {
    let e = s.eco!
    const origin = { x: s.animals[0].x, z: s.animals[0].z }
    for (let i = 0; i < 230 / STEP && child(s)!.age < 1; i++) {
      if (s.food < 60 && s.hay > 0 && !s.animals[0].cd) order(s, 'snack')
      if (!s.care && child(s)!.bond < 70) order(s, 'care')
      if (e.outing >= 0) {
        const n = e.trips.length,
          site = e.outing
        go(guidePoint(s)!)
        wait(0.9)
        for (let j = 0; j < 8 / STEP && e.enemy; j++) step()
        if (e.trips.length === n) {
          order(s, 'use')
          wait(1)
        }
        assert.equal(e.trips.length, n + 1, s.feed)
        assert.equal(e.trips[n], site)
        const saved = parse(JSON.stringify(s))
        assert.deepEqual(saved.eco!.trips, e.trips)
        assert.deepEqual(saved.eco!.stops, e.stops)
        assert.deepEqual(child(saved)!.memory, child(s)!.memory)
        s = saved
        e = s.eco!
        go(origin, false)
      }
      step()
    }
    assert.equal(e.trips.length, 2)
    assert.ok(['pond', 'well', 'ford'].includes(s.sites[e.trips[0]].kind))
    assert.equal(s.sites[e.trips[1]].kind, 'grove')
    assert.equal(e.step, e.route.length)
    assert.equal(child(s)!.age, 1)
  }
  function handover(at: number) {
    const gen = s.generation,
      heir = child(s)!.id
    onFinish?.(s)
    go(at)
    assert.equal(s.status, 'victory', s.feed)
    assert.equal(s.animals[0].id, heir)
    assert.equal(s.generation, gen + 1)
    assert.deepEqual(s.eco!.trips, [])
    assert.equal(parse(JSON.stringify(s)).generation, s.generation)
    s.status = 'playing'
    order(s, 'lesson:water')
    order(s, 'care')
  }
  order(s, 'call')
  order(s, 'care')
  harvest(1, 4)
  go(0)
  go(3)
  go(5)
  order(s, 'care')
  harvest(32, 3)
  go(6)
  go(33)
  practice()
  assert.ok(s.eco!.firePassed)
  assert.ok(s.eco!.sheltered)
  go(6)
  go(7)
  handover(3)

  assert.equal(s.eco!.story, 'elephant')
  go(4)
  go(6)
  go(8)
  assert.equal(s.eco!.friends, 1)
  practice()
  go(6)
  go(7)
  handover(3)

  assert.equal(s.eco!.story, 'passage')
  harvest(1, 3)
  go(20)
  go(22)
  go({ x: riverX(24) + riverHalf(24) + 5, z: 24 }, false)
  go(23)
  assert.equal(s.home, 23)
  harvest(24, 4)
  go(23)
  practice()
  go(24)
  go(22)
  handover(23)
  assert.equal(s.generation, 4)
  assert.equal(s.eco!.story, 'seeds')
  assert.equal(s.eco!.crossings, 1)
  assert.equal(s.eco!.friends, 1)
  assert.deepEqual(s.eco!.springs, [6])
  assert.deepEqual(s.eco!.refuge, [33])
  assert.equal(s.family.length, 3)
  assert.ok(defended >= 4)

  // Reclaim a pasture with two trips. Keep the den at the new shore
  // and enter the next dry season with the restored pasture intact.
  const route = [...s.eco!.route]
  for (const site of route) go(site)
  assert.deepEqual(s.eco!.nursery, [route[1]])
  for (let i = 0; i < 2; i++) {
    wait(1)
    order(s, 'use')
  }
  go(23, false)
  practice()
  go(24)
  go(22)
  handover(23)
  const next = parse(JSON.stringify(s))
  assert.equal(next.generation, 5)
  assert.equal(next.home, 23)
  assert.equal(next.family.length, 4)
  assert.deepEqual(next.eco!.nursery, [route[1]])
  assert.ok(next.eco!.chronicle.some((t) => t.includes(next.sites[route[1]].name)))

  s = next
  const fifth = JSON.stringify(next)
  const stories = new Set(['spring', 'elephant', 'passage', 'seeds'])
  // Reload while each challenge is in progress, including the timed delivery.
  // Continuing from the deserialized state also exercises the resumed input path.
  function reload() {
    const loaded = parse(JSON.stringify(s))
    assert.deepEqual(loaded.eco, JSON.parse(JSON.stringify(s.eco)))
    assert.equal(loaded.generation, s.generation)
    s = loaded
  }
  function playStory(choice: 0 | 1, delegate = false) {
    const story = s.eco!.story
    assert.equal(s.eco!.saga!.choice, -1)
    order(s, 'path:' + choice)
    assert.equal(s.eco!.saga!.choice, choice, s.feed)
    const started = s.t
    let resumedStep = -1
    while (s.eco!.step < s.eco!.route.length) {
      assert.ok(s.t - started < 155, story + ' stalled at ' + s.prompt + ' / ' + s.hint)
      const phase = s.eco!.saga!.phase
      if (phase === 'idle') {
        if (delegate && s.eco!.step === 1) {
          const option = assistance(s)
          if (option && !option.blocked) {
            assert.ok(assist(s))
            reload()
            continue
          }
        }
        if (!s.eco!.saga!.left && s.food < 42 && s.hay > 0 && !s.animals[0].cd) {
          order(s, 'snack')
          wait(1)
        }
        const destination = guidePoint(s)
        assert.ok(destination, s.hint)
        go(destination, true, s.generation > 10)
        wait(0.45)
      } else {
        // Use the same moss clue that is shown in the HUD, without reading the
        // hidden wet spot. The other markers may move as a herd changes sides.
        if (phase === 'seep' && tacticMarker(s) !== '青苔') order(s, 'call')
        else if (['rush', 'trail', 'escort', 'drive', 'shelter', 'break', 'circle', 'seep'].includes(phase)) {
          const d = guidePoint(s)
          if (d) s.destination = walkable(s.animals[0], d)
        }
        if (/回应|驱赶|呼唤同伴|扑灭火星|呼引野群/.test(s.prompt)) order(s, 'call')
        wait(0.23)
      }
      const { step, saga } = s.eco!
      if (step !== resumedStep && (saga!.phase !== 'idle' || saga!.left > 0)) {
        reload()
        resumedStep = step
      }
    }
    assert.ok(resumedStep >= 0)
    const newest = s.eco!.saga!.records[0]
    assert.equal(newest.tale, story)
    assert.equal(newest.side, choice)
    assert.equal(newest.gen, s.generation)
    assert.equal(newest.leader, s.animals[0].name)
    assert.equal(newest.kid, child(s)!.name)
    assert.equal(s.eco!.saga!.choice, choice)
    assert.deepEqual(s.eco!.trips, [])
    reload()
  }
  function restock() {
    // Pick a green patch on the home bank, then take the herd to the ford.
    const grass = nearest(
      s.animals[0],
      s.sites,
      (d) => d.kind === 'grass' && d.stock >= 32 && d.x > riverX(d.z)
    )
    if (grass) harvest(grass.id, Math.min(3, Math.floor(grass.stock / 22)))
    go(22)
    wait(1)
    if (!learned(s)) order(s, 'use')
    assert.ok(learned(s), s.feed)
    go(s.home, false)
  }
  function raiseHeir(choice: 0 | 1, team = false) {
    playStory(choice, team && s.generation % 2 === 0)
    restock()
    const start = s.t
    while (child(s)!.age < 1 || child(s)!.bond < 60) {
      assert.ok(s.t - start < 170, s.hint)
      if (s.food < 55 && s.hay && !s.animals[0].cd) order(s, 'snack')
      if (!s.care && child(s)!.bond < 70) order(s, 'care')
      if (s.food < 41 || s.water < 41) restock()
      if (team && s.prompt === '传授经验') {
        order(s, 'use')
        wait(1)
        reload()
      }
      step()
    }
    if (s.food < 53 || s.water < 53) restock()
    handover(s.home)
  }
  for (const choice of [0, 1, 0, 1, 1, 0] as const) {
    const story: string = s.eco!.story
    assert.ok(!stories.has(story), 'Repeated story ' + story)
    if (s.generation === 10) assert.equal(story, 'testament')
    stories.add(story)
    raiseHeir(choice)
  }
  assert.equal(s.generation, 11)
  assert.equal(s.family.length, 10)
  assert.equal(stories.size, 10)
  assert.ok(!stories.has(s.eco!.story))
  assert.ok(s.animals.filter((a) => a.role === 'wild' && a.group === 0 && a.kind === 'gnu').length <= 6)
  reload()
  const records = s.eco!.saga!.records
  assert.deepEqual(
    records.map((r) => r.gen),
    [10, 9, 8, 7, 6, 5]
  )

  return {
    get state() {
      return s
    },
    raiseHeir,
    go,
    wait,
    restock,
    step,
    playStory,
    handover,
    reload,
    testFifthBranch() {
      // Starting from exactly the same save, keeping the spring for the family
      // instead of sharing it changes both the deed and the next generation.
      s = parse(fifth)
      assert.equal(s.eco!.story, 'pool')
      playStory(1)
      restock()
      // This shorter route leaves time to dodge three pounces and pass on
      // the family lesson at home. Resume the chase and lesson from a save.
      const start = s.t
      order(s, 'play')
      assert.ok(s.eco!.chase)
      reload()
      let avoided = -1
      while (s.eco!.chase) {
        assert.ok(s.t - start < 20)
        const q = s.eco!.chase!
        if (q.phase === 'mark' && avoided !== q.round) {
          avoided = q.round
          s.destination = walkable(s.animals[0], { x: q.aim.x + (q.round % 2 ? -6 : 6), z: q.aim.z })
        }
        step()
      }
      assert.equal(s.eco!.dodge, 'ready')
      go(s.home, false)
      assert.ok(child(s)!.age < 1)
      order(s, 'use')
      wait(2)
      assert.ok(s.eco!.saga!.mentor)
      reload()
      wait(4.2)
      assert.equal(s.eco!.saga!.mentor, 0)
      assert.equal(child(s)!.age, 1)
      handover(s.home)
      assert.equal(s.generation, 6)
      assert.equal(s.eco!.saga!.records[0].side, 1)
      assert.notEqual(s.eco!.story, records[4].tale)
    },
  }
}
