import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { idle } from '../src/core/model'
import { Run, STEP } from '../src/core/run'
import { callOf, Conductor, mixLevels, type ScoreState } from '../src/core/score'
import { realm, worlds } from '../src/data'
import type { Realm } from '../src/data/types'
import { signatures, type Voice } from '../src/data/signatures'
import { play } from './driver'

function journey(world: Realm = 'savanna') {
  const run = new Run({ world, starter: realm(world).animals[0].id, mode: 'quick', lineage: 1, seed: 352110 })
  // Keep manual distance changes independent of the first random encounter.
  run.active.length = 0
  return run
}

function cue(state: ScoreState, name: Voice) {
  const matches = state.voices.filter((event) => event.voice === name)
  assert.equal(matches.length, 1, `Expected one ${name} in ${JSON.stringify(state.voices)}`)
  return matches[0]
}

// A soft contact response may use a different recording or rate from a distress call.
function response(state: ScoreState, from: number, until: number) {
  const sounds = state.voices.filter((event) => event.delay > from && event.delay < until)
  assert.equal(sounds.length, 1, JSON.stringify(state.voices))
  const reply = sounds[0]
  assert.ok(Object.hasOwn(signatures, reply.voice))
  assert.ok(reply.level > 0 && reply.level <= 1)
  assert.ok(reply.rate >= 0.5 && reply.rate <= 2)
  assert.ok(Math.abs(reply.pan) <= 1)
  return reply
}

test('the indexed calls fit the shipped field recording and have a silent guard interval', () => {
  // Read the MPEG-1 Layer III Xing frame count directly. Leave a conservative
  // margin for encoder delay and padding instead of relying on a local decoder.
  const mp3 = readFileSync('public/audio/fieldcalls.mp3')
  const xing = mp3.indexOf('Xing')
  assert.ok(xing > 0 && xing < 4096 && mp3.readUInt32BE(xing + 4) & 1)
  const header = mp3.indexOf(Buffer.from([0xff, 0xfb]))
  assert.ok(header >= 0 && header < xing)
  const hz = [44100, 48000, 32000][(mp3[header + 2] >> 2) & 3]
  const duration = (mp3.readUInt32BE(xing + 8) * 1152) / hz
  const clips = Object.entries(signatures).sort((a, b) => a[1][0] - b[1][0])
  assert.equal(clips.length, 25)
  assert.equal(clips[0][1][0], 0)
  let previous = -1
  for (const [name, [start, length]] of clips) {
    assert.ok(Number.isFinite(start) && Number.isFinite(length) && length > 0, name)
    assert.ok(start - previous >= 0.18, `Missing gap before ${name}`)
    previous = start + length
    assert.ok(previous <= duration - 0.1, `${name} overflows the recording`)
  }
  for (const w of worlds)
    for (const species of w.animals)
      for (const young of [false, true]) {
        const [voice, speed] = callOf(species.id, w.id, young)
        assert.ok(Object.hasOwn(signatures, voice), species.id)
        assert.ok(speed >= 0.5 && speed <= 2, species.id)
      }
  for (const track of [
    'theme',
    'stalk',
    'starlight',
    'nest',
    'ford',
    'return',
    'hooves',
    ...worlds.map((w) => 'walk-' + w.id),
  ])
    assert.ok(existsSync('public/audio/' + track + '.mp3'), track)
})

const crossings: Record<Realm, Voice> = {
  savanna: 'splash',
  tundra: 'crack',
  ancient: 'crack',
  sky: 'wings',
  ocean: 'rush',
}
for (const w of worlds) {
  test(w.title + ' alternates travel, night, crossing and danger without repeating the entry cue', () => {
    const r = journey(w.id),
      score = new Conductor()
    const start = score.sample(r)
    assert.equal(start.track, 'walk-' + w.id)
    assert.equal(start.voices.length, 2)
    assert.equal(start.voices[0].voice, callOf(r.config.starter, w.id)[0])
    response(start, start.voices[0].delay, 3)
    assert.deepEqual(score.sample(r).voices, [])
    r.elapsed = 1
    r.s = r.path.length * 0.52
    assert.equal(score.sample(r).track, 'starlight')
    r.elapsed = 2
    r.river = r.path.rivers[1]
    r.s = r.river.from
    r.water = 10
    const enter = score.sample(r)
    assert.equal(enter.track, 'ford')
    assert.ok(enter.crossing)
    assert.equal(enter.urgency, 1)
    const arrival = cue(enter, crossings[w.id])
    assert.equal(Math.sign(arrival.pan), Math.sign(r.river.lane))
    assert.ok(Math.abs(arrival.pan) <= 1)
    assert.deepEqual(score.sample(r).voices, [])
    r.river = undefined
    assert.equal(score.sample(r).track, 'stalk')
    r.water = 72
    r.elapsed += 0.6
    assert.equal(score.sample(r).track, 'stalk')
    r.elapsed += 1
    assert.equal(score.sample(r).track, 'walk-' + w.id)
  })
}

test('only the nearest live threat is heard, with directional warning and separate heartbeat cooldown', () => {
  const r = journey(),
    score = new Conductor()
  r.elapsed = 4
  r.x = 2
  const source = r.path.items.find((i) => i.kind === 'hunter')
  assert.ok(source)
  const lion = { ...source, type: 'lion', x: r.x - 3.5, y: 0, s: 10 }
  const hyena = { ...source, type: 'hyena', x: r.x + 8, y: 0, s: 12 }
  r.active.push(
    { ...lion, s: 0, used: true },
    { ...lion, s: -3 },
    { ...lion, s: 35 },
    { ...lion, s: 0, kind: 'rock' }
  )
  assert.equal(score.sample(r).danger, 0)
  r.active.push(hyena, lion)
  const alarm = score.sample(r)
  assert.equal(alarm.track, 'stalk')
  assert.equal(alarm.danger, 1)
  assert.equal(cue(alarm, 'wings').pan, -0.5)
  assert.equal(cue(alarm, 'roar').pan, -0.5)
  assert.ok(cue(alarm, 'roar').delay > 0)
  assert.equal(cue(alarm, 'pulse').pan, 0)
  assert.deepEqual(score.sample(r).voices, [])
  lion.used = true
  r.elapsed += 2.31
  assert.deepEqual(score.sample(r).voices, [])
  r.elapsed += 0.02
  assert.deepEqual(
    score.sample(r).voices.map((v) => v.voice),
    ['pulse']
  )
  r.elapsed += 1.28
  assert.equal(cue(score.sample(r), 'growl').pan, 0.94)
  r.elapsed += 5
  assert.deepEqual(
    score.sample(r).voices.map((v) => v.voice),
    ['pulse']
  )
  hyena.used = true
  assert.equal(score.sample(r).danger, 0)
})

test('new notices are consumed once, including calls, recruits, hits and stale checkpoint messages', () => {
  const r = journey(),
    score = new Conductor()
  r.call()
  r.elapsed = 2
  assert.deepEqual(score.sample(r).voices, [])
  r.recruit('elephant', 1, -12)
  assert.equal(cue(score.sample(r), 'trumpet').pan, -0.94)
  r.recruit('zebra', 1, 4)
  assert.deepEqual(score.sample(r).voices, [])
  r.elapsed += 4.7
  assert.deepEqual(score.sample(r).voices, [])
  r.recruit('zebra', 1, 3.5)
  assert.equal(cue(score.sample(r), 'bleat').pan, 0.5)
  r.emit('失足', 'hurt')
  assert.equal(score.sample(r).track, 'stalk')
  r.elapsed += 2.61
  assert.equal(score.sample(r).track, 'walk-savanna')
  r.cooldown = 0
  r.call()
  const answer = score.sample(r)
  assert.equal(cue(answer, 'gnu').delay, 0)
  response(answer, 0, 2)
  assert.deepEqual(score.sample(r).voices, [])
})

test('care ducks the music once per gesture, and a cooled-down gesture can be heard again', () => {
  const r = journey(),
    score = new Conductor()
  score.sample(r)
  assert.ok(r.comfort())
  const close = score.sample(r)
  assert.equal(close.track, '')
  assert.equal(close.quiet, true)
  const first = response(close, 0, 1)
  assert.equal(r.comfort(), false)
  assert.deepEqual(score.sample(r).voices, [])
  for (let i = 0; i < Math.ceil(2 / STEP); i++) r.step(STEP, idle())
  const travel = score.sample(r)
  assert.equal(travel.track, 'walk-savanna')
  assert.deepEqual(travel.voices, [])
  for (let i = 0; i < Math.ceil(23 / STEP); i++) {
    r.step(STEP, idle())
    if (i % 4 === 0) assert.ok(!score.sample(r).quiet)
  }
  assert.ok(r.comfort())
  const again = score.sample(r)
  assert.ok(again.quiet)
  const second = response(again, 0, 1)
  assert.ok(second.voice !== first.voice || second.rate !== first.rate)
})

test('a separated calf calls from its side, repeats only after a delay and answers a rescue exactly once', () => {
  const r = journey(),
    score = new Conductor()
  score.sample(r)
  r.separate(true)
  assert.ok(r.stray)
  const plea = score.sample(r)
  assert.ok(plea.quiet)
  assert.equal(plea.track, '')
  const [distress] = callOf(r.stray.type, r.world.id, true)
  assert.equal(cue(plea, distress).pan, (r.stray.x - r.x) / 7)
  r.elapsed = 1
  assert.deepEqual(score.sample(r).voices, [])
  r.elapsed = 3.2
  assert.ok(cue(score.sample(r), distress))
  r.call()
  const reunited = score.sample(r)
  assert.ok(reunited.quiet)
  assert.ok(cue(reunited, 'gnu'))
  response(reunited, 0, 2)
  assert.deepEqual(score.sample(r).voices, [])
  r.elapsed += 1.5
  assert.equal(score.sample(r).track, 'nest')
  r.elapsed += 5.1
  assert.equal(score.sample(r).track, 'walk-savanna')
})

test('storm onset, sustained wind, clearing and final rains follow the route rather than render frequency', () => {
  const r = journey(),
    score = new Conductor()
  const [begin, end] = r.path.weather[0]
  r.s = begin - 38
  assert.equal(score.sample(r).storm, 0)
  r.elapsed = 2
  r.s = begin - 13
  const front = score.sample(r)
  assert.equal(front.storm, 0.5)
  assert.equal(front.weather, 0)
  assert.ok(cue(front, 'crack'))
  assert.ok(cue(front, 'wings'))
  assert.deepEqual(score.sample(r).voices, [])
  r.s = begin + 12
  const storm = score.sample(r)
  assert.equal(storm.storm, 1)
  assert.equal(storm.track, 'stalk')
  assert.deepEqual(
    storm.voices.map((v) => v.voice),
    ['pulse']
  )
  r.elapsed += 4.5
  assert.ok(cue(score.sample(r), 'wings'))
  r.s = end + 21
  assert.equal(score.sample(r).storm, 0)
  r.elapsed += 5
  r.s = r.path.length * 0.98
  const rain = score.sample(r)
  assert.equal(rain.weather, 1)
  assert.ok(cue(rain, 'rain'))
  assert.deepEqual(score.sample(r).voices, [])
})

test('coincident wingbeats and storm rushes merge, but a delayed predator cue still plays', () => {
  const score = new Conductor()
  const sky = journey('sky')
  score.sample(sky)
  sky.elapsed = 8
  sky.river = sky.path.rivers[0]
  sky.s = sky.river.from
  const crossing = score.sample(sky)
  assert.equal(cue(crossing, 'wings').delay, 0)
  assert.deepEqual(score.sample(sky).voices, [])

  const ocean = journey('ocean')
  score.sample(ocean)
  ocean.elapsed = 8
  ocean.s = ocean.path.weather[0][0] + 12
  const surge = score.sample(ocean)
  assert.equal(surge.storm, 1)
  assert.equal(cue(surge, 'rush').delay, 0)
  assert.deepEqual(score.sample(ocean).voices, [])
  const shark = ocean.path.items.find((it) => it.kind === 'hunter' && it.type === 'shark')
  assert.ok(shark)
  ocean.active.push({ ...shark, s: ocean.s + 7, x: 0, y: 0 })
  const warning = score.sample(ocean).voices.filter((v) => v.voice === 'rush')
  assert.equal(warning.length, 2)
  assert.equal(warning[0].delay, 0)
  assert.ok(warning[1].delay > 0)
})

test('the mix grows with the herd, leaves room for care and softens hoofbeats in water', () => {
  const r = journey()
  const score = new Conductor()
  const walk = score.sample(r)
  const small = mixLevels(walk, 2)
  const large = mixLevels(walk, 75)
  assert.ok(large.footsteps > small.footsteps && large.music > small.music)
  assert.deepEqual(mixLevels(walk, 750), large)
  r.river = r.path.rivers[0]
  assert.ok(mixLevels(score.sample(r), 2).footsteps < small.footsteps)
  r.river = undefined
  assert.ok(r.comfort())
  const close = mixLevels(score.sample(r), 2)
  assert.ok(close.footsteps < small.footsteps && close.ambient < small.ambient)
})

test('a new run at the same timestamp gets independent alarm, notice and call cooldowns', () => {
  const score = new Conductor()
  const first = journey()
  const hunter = first.path.items.find((it) => it.kind === 'hunter')
  assert.ok(hunter)
  const lion = { ...hunter, type: 'lion', x: -3, y: 0, s: 7 }
  for (const r of [first, journey()]) {
    r.elapsed = 3
    r.active.push(lion)
    r.recruit('elephant', 1, 4)
    const warning = score.sample(r)
    for (const voice of ['roar', 'wings', 'pulse', 'trumpet'] as const) assert.ok(cue(warning, voice))
    assert.deepEqual(score.sample(r).voices, [])
  }
})

test('arrival plays once per run, and the next loss stays silent', () => {
  const score = new Conductor()
  const r = new Run({ world: 'savanna', starter: 'gnu', mode: 'quick', seed: 352110, lineage: 1 })
  score.sample(r)
  assert.ok(play(r).win)
  const home = score.sample(r)
  assert.equal(home.track, 'return')
  assert.equal(home.voices.length, 3)
  response(home, cue(home, 'gnu').delay, cue(home, 'breath').delay)
  assert.deepEqual(score.sample(r).voices, [])
  const next = journey('ocean')
  const fresh = score.sample(next)
  assert.equal(fresh.track, 'walk-ocean')
  response(fresh, fresh.voices[0].delay, 3)
  next.elapsed = 2
  next.state = 'won'
  const diving = score.sample(next)
  assert.equal(diving.track, 'return')
  response(diving, diving.voices[0].delay, 3)
  assert.ok(!diving.voices.some((v) => v.voice === 'breath'))
  assert.deepEqual(score.sample(next).voices, [])
  const last = journey()
  last.elapsed = 2
  last.water = 0
  last.thirst = 13 - STEP / 2
  last.step(STEP, idle())
  assert.equal(last.state, 'lost')
  const lost = score.sample(last)
  assert.equal(lost.track, '')
  assert.deepEqual(lost.voices, [])
})
