import test from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/core/checkpoint'
import { household } from '../src/core/family'
import { MAX_HERD } from '../src/core/flock'
import { idle } from '../src/core/model'
import { STEP } from '../src/core/run'
import { habitats, inheritance, type Chapter } from '../src/core/story'
import { worlds } from '../src/data'
import { script } from '../src/data/narration'
import type { Perk } from '../src/data/perks'
import type { ModeId } from '../src/data/types'
import { collect, defaultProfile } from '../src/platform/save'
import { parseProfile } from '../src/platform/migration'
import { pilot } from './driver'

const save = (data: unknown) => parseProfile(JSON.stringify(data))
const perks: Perk[] = ['shelter', 'magnet', 'reserve', 'grace', 'speed']

function journey(p = defaultProfile(), w = worlds[0], mode: ModeId = 'quick') {
  const starter = w.animals[0].id,
    family = household(p, w.id, starter)
  return new Journey({
    world: w.id,
    mode,
    starter,
    seed: 352110,
    lineage: family.generation,
    family,
    history: inheritance(p, w.id, starter),
    legacy: p.offspring[w.id],
    trait: w.id === 'ancient' ? p.gene : undefined,
  })
}

// Drive a real route through Journey so the saved tape contains every input,
// including the ordinary growth screens interleaved with the encounters.
function advance(j: Journey, ignoreChild = false) {
  const { r } = j
  while (r.state === 'running' || r.state === 'choosing') {
    assert.ok(j.ticks < 38000, 'journey did not finish')
    if (r.state === 'choosing') {
      if (r.story?.pending) return r.story.pending.kind
      assert.equal(r.choices.length, 3)
      j.choose(perks.find((k) => r.choices.includes(k)) ?? r.choices[0])
      continue
    }
    const cmd =
      ignoreChild && r.stray?.id === 1
        ? { ...idle(), brake: true, target: r.x }
        : pilot(r, 'active', () => j.call())
    for (let i = 0; i < 6; i++) j.step(cmd)
  }
  return r.state
}

function select(j: Journey, kind: Chapter, index = 0) {
  const story = j.r.story!,
    scene = story.pending!
  assert.equal(scene?.kind, kind)
  assert.equal(j.r.state, 'choosing')
  assert.deepEqual(j.r.choices, [])
  assert.ok(scene.options.every((option) => option.title && option.cost))
  assert.ok(j.decide(index))
  assert.equal(j.decide(1 - index), false)
  assert.equal(j.r.state, 'running')
  assert.equal(story.pending, undefined)
  assert.equal(story.entries.at(-1)?.choice, scene.options[index].title)
  assert.ok(story.captionTime > 0 && story.caption)
}

function finish(j: Journey, now = 1) {
  for (let k = 0; k < 6; k++) {
    const scene = advance(j)
    if (scene === 'won' || scene === 'lost') break
    select(j, scene)
  }
  assert.equal(j.r.state, 'won')
  return j.r.result(now)
}

for (const world of worlds) {
  test(world.title + ' records a shared crossing and carries the lesson into a new generation', () => {
    const p = defaultProfile(),
      j = journey(p, world),
      { r } = j,
      s = r.story!
    const visitor = habitats[world.id]
    assert.equal(s.mentor.type, visitor.type)
    assert.equal(s.mentor.name, visitor.names[0])
    assert.ok(r.seen.has(s.mentor.type))
    assert.equal(advance(j), 'share')
    const initial = r.water
    select(j, 'share')
    assert.equal(r.water, initial - 8)
    assert.equal(s.mentor.trust, 52)
    assert.equal(s.line, 'share')
    assert.equal(advance(j), 'learn')
    assert.equal(s.stage, 0)
    select(j, 'learn')
    assert.equal(s.stage, 1)
    assert.equal(s.lesson, 'guide')
    assert.equal(advance(j), 'danger')
    assert.equal(s.stage, 2)
    const before = r.water
    select(j, 'danger')
    assert.equal(r.water, before - 6)
    assert.equal(s.line, 'stay')
    assert.equal(advance(j), 'home')
    const energy = r.energy
    select(j, 'home')
    assert.equal(r.energy, Math.max(0, energy - 12))
    const record = finish(j)
    assert.equal(s.caption, script.home)
    assert.ok(record.kin?.passed)
    assert.deepEqual(
      record.story?.entries.filter((e) => e.choice).map((e) => e.kind),
      ['share', 'learn', 'danger', 'home']
    )
    assert.equal(record.story?.ending, 'together')
    assert.ok(record.story?.epilogue.includes(r.foalName))
    assert.ok(record.story?.epilogue.includes(s.mentor.name))
    collect(p, record)
    const next = journey(save(p), world).r
    assert.equal(next.family.leader, r.foalName)
    assert.equal(next.story?.source.lesson, 'guide')
    assert.equal(next.story?.mentor.years, 2)
    assert.equal(next.story?.trace?.generation, 1)
    assert.equal(next.story?.trace?.kind, 'guide')
    assert.equal(inheritance(p, world.id, world.animals[1].id).chapter, 1)
  })
}

test('pending decisions freeze simulation, reject invalid input and replay on either side of the choice', () => {
  const j = journey()
  assert.ok(j.comfort())
  assert.equal(advance(j), 'share')
  const t = j.ticks,
    before = j.snapshot()
  for (let i = 0; i < 40; i++) j.step(idle())
  j.call()
  j.choose('reserve')
  assert.equal(j.comfort(), false)
  for (const i of [-1, 0.5, 2, NaN]) assert.equal(j.decide(i), false)
  assert.equal(j.ticks, t)
  assert.equal(j.snapshot(), before)
  const a = Journey.resume(before),
    b = Journey.resume(before)
  assert.deepEqual(a.r.story?.pending, j.r.story?.pending)
  const water = b.r.water,
    trust = b.r.story!.mentor.trust
  select(a, 'share')
  select(b, 'share', 1)
  assert.equal(b.r.water, water)
  assert.equal(b.r.shield, 1)
  assert.equal(b.r.story?.mentor.trust, trust - 6)
  assert.notDeepEqual(a.r.story?.entries, b.r.story?.entries)
  for (const fork of [a, b]) {
    const resumed = Journey.resume(fork.snapshot())
    assert.deepEqual(resumed.r.story, fork.r.story)
    assert.deepEqual(finish(resumed), finish(fork))
  }
})

test('an elder left behind creates a remembered site on a longer route with two playable responses', () => {
  const book = defaultProfile(),
    j = journey(book)
  advance(j)
  select(j, 'share')
  advance(j)
  select(j, 'learn', 1)
  assert.ok(j.r.story?.protect(j.r))
  assert.equal(j.r.story?.protect(j.r), false)
  advance(j)
  select(j, 'danger', 1)
  assert.ok(j.r.story?.gone)
  assert.equal(j.r.story?.line, 'farewell')
  assert.ok(j.r.grace >= j.r.story!.farewellTime)
  assert.equal(j.r.energy, 100)
  advance(j)
  select(j, 'home', 1)
  const record = finish(j)
  assert.equal(record.story?.ending, 'farewell')
  collect(book, record)
  const next = journey(save(book), worlds[0], 'journey')
  const { r } = next
  assert.equal(r.water, 96)
  assert.equal(r.story?.source.lesson, 'none')
  assert.equal(r.story?.trace?.kind, 'farewell')
  assert.equal(r.story?.trace?.name, j.r.story?.mentor.name)
  assert.notEqual(r.story?.mentor.name, j.r.story?.mentor.name)
  advance(next)
  select(next, 'share')
  advance(next)
  select(next, 'learn', 1)
  assert.equal(advance(next), 'memory')
  assert.ok(Math.abs(r.progress - r.story!.trace!.at) < 0.001)
  assert.ok(r.story?.pending?.body.includes(j.r.story!.mentor.name))
  const tape = next.snapshot(),
    a = Journey.resume(tape),
    b = Journey.resume(tape)
  select(a, 'memory')
  assert.equal(a.r.water, Math.min(100, r.water + 14))
  assert.ok(a.r.cover >= 8)
  select(b, 'memory', 1)
  assert.equal(b.r.energy, Math.max(0, r.energy - 20))
  assert.equal(b.r.story?.line, 'echo')
  assert.ok(b.r.story?.echoTime)
  const replay = Journey.resume(b.snapshot())
  assert.deepEqual(replay.r.story, b.r.story)
  assert.equal(advance(replay), 'danger')
  assert.equal(advance(b), 'danger')
  select(replay, 'danger')
  select(b, 'danger')
  assert.equal(advance(b), 'home')
  const shelter = Journey.resume(b.snapshot())
  assert.ok(shelter.r.story!.pending!.options[1].cost.includes('护盾'))
  select(shelter, 'home', 1)
  const alternate = save(book)
  collect(alternate, finish(shelter, 2))
  assert.equal(alternate.stories.gnu.sheltered, true)
  assert.equal(alternate.stories.gnu.lesson, 'none')
  assert.equal(journey(save(alternate)).r.shield, 1)
  const result = finish(replay, 2)
  assert.deepEqual(result, finish(b, 2))
  assert.equal(result.story?.next.haven, true)
  assert.equal(result.story?.next.marks[1].kind, 'farewell')
  assert.equal(result.story?.next.lesson, 'guard')
  collect(book, result)
  const third = journey(save(book)).r
  assert.equal(third.story?.trace?.kind, 'farewell')
  assert.ok(third.story?.protect(third))
  assert.equal(third.story?.protect(third), false)
})

test('living mentors retire after their third arrival and leave the next family a trail', () => {
  const p = defaultProfile()
  for (let season = 1; season <= 3; season++) {
    const run = journey(save(p))
    assert.equal(run.r.story?.mentor.years, season)
    const record = finish(run, season)
    assert.equal(record.story?.ending, season < 3 ? 'together' : 'rest')
    collect(p, record)
    collect(p, record)
    collect(p, run.r.result(100 + season))
    assert.equal(p.runs, season)
    assert.equal(p.stories.gnu.chapter, season + 1)
  }
  const next = journey(save(p)).r.story!
  assert.equal(next.mentor.years, 1)
  assert.equal(next.mentor.name, habitats.savanna.names[1])
  assert.equal(next.source.marks[0].kind, 'rest')
  assert.equal(next.source.marks.length, 3)
})

test('after a timed-out separation the detour costs real supplies and restores the exact child', () => {
  const j = journey()
  advance(j)
  select(j, 'share')
  const child = j.r.group[1]
  assert.equal(advance(j, true), 'learn')
  assert.equal(j.r.foal, false)
  const other = Journey.resume(j.snapshot())
  const { water, energy, loss, rescues } = j.r
  select(j, 'learn')
  assert.equal(j.r.water, Math.max(0, water - 22))
  assert.equal(j.r.energy, Math.max(0, energy - 30))
  assert.equal(j.r.group[1], child)
  assert.equal(j.r.loss, loss - 1)
  assert.equal(j.r.rescues, rescues + 1)
  assert.equal(j.r.story?.lesson, 'guard')
  assert.deepEqual(Journey.resume(j.snapshot()).r.group, j.r.group)
  select(other, 'learn', 1)
  assert.equal(other.r.water, water)
  assert.equal(other.r.foal, false)
  assert.equal(other.r.capacity, MAX_HERD)
  const result = finish(other)
  assert.equal(result.kin?.passed, false)
  assert.equal(other.r.story?.line, undefined)
  const profile = defaultProfile()
  collect(profile, result)
  const retry = journey(save(profile))
  assert.equal(retry.r.story?.source.missing, j.r.foalName)
  assert.notEqual(retry.r.foalName, j.r.foalName)
  assert.equal(advance(retry), 'share')
  assert.ok(retry.r.story?.pending?.body.includes(j.r.foalName))
  profile.stories.gnu.missing = 'unknown'
  assert.throws(() => save(profile))
  assert.equal(finish(j).kin?.passed, true)
})

test('a new guard and its parent can each protect the herd once', () => {
  const p = defaultProfile()
  p.stories.gnu = { ...inheritance(p, 'savanna', 'gnu'), lesson: 'guard' }
  const j = journey(p),
    { r } = j,
    s = r.story!
  r.elapsed = 10
  r.s = r.path.length * 0.06
  s.update(r, STEP)
  select(j, 'share')
  r.s = r.path.length * 0.3
  s.update(r, STEP)
  select(j, 'learn', 1)
  assert.ok(s.protect(r))
  assert.ok(s.entries.at(-1)?.text.includes(r.family.leader))
  assert.ok(s.protect(r))
  assert.ok(s.entries.at(-1)?.text.includes(r.foalName))
  assert.equal(s.protect(r), false)
})

test('failure keeps the leader and its previous skill without aging the mentor', () => {
  const p = defaultProfile()
  collect(p, finish(journey(p)))
  const j = journey(p),
    { r } = j
  advance(j)
  select(j, 'share', 1)
  r.water = 0
  r.thirst = 13 - STEP / 2
  j.step(idle())
  assert.equal(r.state, 'lost')
  assert.equal(r.story?.line, undefined)
  const lost = r.result(2)
  assert.equal(lost.story?.ending, 'lost')
  assert.equal(lost.kin?.passed, false)
  collect(p, lost)
  const next = journey(save(p)).r
  assert.equal(next.family.leader, r.family.leader)
  assert.equal(next.family.generation, r.family.generation)
  assert.equal(next.story?.mentor.years, r.story?.mentor.years)
  assert.equal(next.story?.source.lesson, 'guide')
})

test('trusted helpers and the previous fork affect the rescue toll and pursuit', () => {
  // Keep the distance and weather identical while varying only the previous choice.
  for (const [safe, helped, toll, pursuit] of [
    [true, false, 12, true],
    [false, false, 18, true],
    [true, true, 6, false],
    [false, true, 6, true],
  ] as const) {
    const j = journey(),
      { r } = j,
      s = r.story!
    r.elapsed = 10
    r.s = r.path.length * 0.06
    s.update(r, STEP)
    select(j, 'share', 1)
    r.s = r.path.length * 0.3
    s.update(r, STEP)
    select(j, 'learn')
    s.fork(r, safe)
    if (helped) s.helpedWild(r, '斑马')
    r.s = r.path.length * 0.68
    s.update(r, STEP)
    const before = r.water,
      threats = r.active.filter((i) => i.kind === 'hunter').length
    assert.ok(s.pending?.options[0].cost.includes(String(toll)))
    select(j, 'danger')
    assert.equal(r.water, before - toll)
    assert.equal(r.active.filter((i) => i.kind === 'hunter').length, threats + Number(pursuit))
  }
})

test('daily and shared routes never inherit or overwrite a previous expedition', () => {
  const p = defaultProfile()
  collect(p, finish(journey(p)))
  const previous = save(p).stories
  const { config } = journey(p).r
  for (const challenge of ['2026-12-26', 'shared']) {
    const forced = new Journey({ ...config, challenge })
    assert.equal(forced.r.story, undefined)
    const trial = new Journey({ ...config, challenge, family: undefined, history: undefined, lineage: 1 })
    for (let i = 0; i < 60; i++) trial.step(idle())
    const resumed = Journey.resume(trial.snapshot())
    assert.equal(resumed.r.story, undefined)
    const record = finish(resumed, p.runs + 1)
    assert.equal(record.story, undefined)
    assert.equal(record.kin, undefined)
    collect(p, record)
    assert.deepEqual(save(p).stories, previous)
  }
})

test('old profiles and checkpoints remain playable without inserting new pauses', () => {
  const { stories, narration, ...old } = defaultProfile()
  const p = save(old)
  assert.deepEqual(p.stories, {})
  assert.equal(p.narration, true)
  assert.equal(save({ ...old, narration: false }).narration, false)
  const { history, ...config } = journey(p).r.config
  const oldTrip = new Journey(config)
  for (let i = 0; i < 1200 && oldTrip.r.s < 60; i++) oldTrip.step(idle())
  assert.ok(oldTrip.r.s >= 60)
  const resumed = Journey.resume(oldTrip.snapshot())
  assert.equal(resumed.r.story, undefined)
  const record = finish(resumed)
  assert.equal(record.story, undefined)
  collect(p, record)
  const migrated = save(p)
  assert.deepEqual(migrated.stories, {})
  assert.equal(migrated.records[0].kin?.passed, true)
  assert.equal(journey(migrated).r.story?.source.chapter, 1)
})

test('replay rejects invented encounters, malformed memories and repeated answers', () => {
  const j = journey()
  assert.equal(advance(j), 'share')
  const raw = JSON.parse(j.snapshot())
  const { history } = raw.config
  for (const edit of [
    { family: undefined },
    { lineage: 2 },
    { challenge: 'shared' },
    { history: { ...history, chapter: 0 } },
    { history: { ...history, mentor: { ...history.mentor, trust: -1 } } },
    {
      history: { ...history, marks: [{ ...history.mentor, at: 0.7, kind: 'rest', generation: 1, side: 1 }] },
    },
  ])
    assert.throws(() => Journey.resume(JSON.stringify({ ...raw, config: { ...raw.config, ...edit } })))
  for (const extra of [
    [[j.ticks - 1, 'story0']],
    [[j.ticks, 'story2']],
    [
      [j.ticks, 'story0'],
      [j.ticks, 'story1'],
    ],
    [[j.ticks + 1, 'story0']],
  ])
    assert.throws(() => Journey.resume(JSON.stringify({ ...raw, decisions: [...raw.decisions, ...extra] })))
})

test('profile imports reject invalid archive text, timing, species and inherited landmarks', () => {
  const p = defaultProfile()
  collect(p, finish(journey(p)))
  const reject = (mutate: (v: typeof p) => void) => {
    const v = save(p)
    mutate(v)
    assert.throws(() => save(v))
  }
  reject((v) => {
    v.stories.gnu.mentor.type = habitats.ocean.type
  })
  reject((v) => {
    v.stories.gnu.mentor.name = '未知长辈'
  })
  reject((v) => {
    v.stories.gnu.mentor.years = 4
  })
  reject((v) => {
    v.stories.gnu.mentor.trust = 101
  })
  reject((v) => {
    v.stories.gnu.sheltered = true
  })
  reject((v) => {
    v.stories.gnu.marks[0].at = 0.5
  })
  reject((v) => {
    v.stories.gnu.marks[0].side = 0
  })
  reject((v) => {
    v.stories.gnu.marks = Array(11).fill(v.stories.gnu.marks[0])
  })
  reject((v) => {
    v.records[0].story!.entries.at(-1)!.at = v.records[0].distance + 1
  })
  reject((v) => {
    v.records[0].story!.entries.at(-1)!.at = 0
  })
  reject((v) => {
    v.records[0].story!.entries[0].text = '<img>'
  })
  reject((v) => {
    v.records[0].story!.entries[0].choice = '\n'
  })
  reject((v) => {
    v.records[0].story!.next.chapter = -1
  })
  reject((v) => {
    v.records[0].story!.epilogue = '星'.repeat(181)
  })
  reject((v) => {
    v.records[0].kin = undefined
  })
  reject((v) => {
    v.records[0].challenge = 'shared'
  })
  assert.throws(() => save({ ...p, narration: 'true' }))
})
