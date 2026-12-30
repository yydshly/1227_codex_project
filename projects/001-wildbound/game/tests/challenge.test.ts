import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/core/run'
import {
  routeCode,
  parseRoute,
  dayAt,
  daily,
  settleDaily,
  complete,
  BONUS,
  type DayScore,
} from '../src/core/challenge'
import { worlds, starters } from '../src/data'
import { modes } from '../src/data/types'
import { defaultProfile, collect } from '../src/platform/save'
import { parseProfile } from '../src/platform/migration'
import { play } from './driver'

test('all sixty combinations of world, mode and leader can be shared and decoded', () => {
  const values = new Set<string>()
  for (const w of worlds)
    for (const m of modes)
      for (const lead of starters(w)) {
        const key = { world: w.id, mode: m.id, starter: lead.id, seed: 156702 }
        const text = routeCode(key)
        values.add(text)
        assert.deepEqual(parseRoute(' ' + text.toLowerCase() + ' '), { ...key, challenge: 'shared' })
      }
  assert.equal(values.size, 60)
  for (const invalid of [
    '',
    '1',
    'WD1-QQ1-000000',
    'WD1-AQ5-100000',
    'WD1-SS1-100000',
    'WD1-OJ1-0000000',
    'WD1-IJ3-0x0000',
  ]) {
    assert.equal(parseRoute(invalid), undefined)
  }
})
test('shared codes reproduce the same route without disclosing local saves', () => {
  const key = daily('2026-12-26')
  const a = new Run({ ...key, lineage: 1 })
  const b = new Run({ ...parseRoute(routeCode(key))!, lineage: 1 })
  assert.deepEqual(a.path, b.path)
  assert.deepEqual(a.group, b.group)
  assert.equal('legacy' in b.config, false)
  assert.equal('memory' in b.config, false)
  const first = play(a),
    second = play(b)
  assert.equal(first.score, second.score)
  assert.deepEqual(first.trail, second.trail)
})
test('Beijing midnight changes the daily challenge for all devices', () => {
  const midnight = Date.parse('2026-12-26T16:00:00Z')
  assert.equal(dayAt(midnight - 1), '2026-12-26')
  assert.equal(dayAt(midnight), '2026-12-27')
  assert.deepEqual(daily(dayAt(midnight)), daily('2026-12-27'))
  assert.notEqual(routeCode(daily('2026-12-27')), routeCode(daily('2026-12-26')))
})
test('daily payout only happens on a matching successful route, and only once', () => {
  const dates = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']
  const record = dates.map((day) => play(new Run({ ...daily(day), lineage: 1 }))).find(complete)!
  assert.ok(record)
  const p = defaultProfile()
  const noScore: DayScore[] = []
  assert.equal(settleDaily(noScore, { ...record, challenge: 'shared' }), 0)
  assert.equal(settleDaily(noScore, { ...record, seed: record.seed + 1 }), 0)
  assert.equal(noScore.length, 0)
  assert.equal(settleDaily(noScore, { ...record, win: false }), 0)
  const current = record.reward
  const again = { ...record, id: '2-' + record.seed, created: 2, score: record.score + 123 }
  collect(p, record)
  collect(p, again)
  assert.equal(p.amber, current * 2 + BONUS)
  assert.equal(record.bonus, BONUS)
  assert.equal(again.bonus, undefined)
  assert.equal(p.challenges[0].score, again.score)
  assert.deepEqual(parseProfile(JSON.stringify(p)), p)
})
test('existing offline saves without a daily tracker are upgraded intact', () => {
  const data = defaultProfile()
  const plain = JSON.parse(JSON.stringify(data))
  delete plain.challenges
  assert.deepEqual(parseProfile(JSON.stringify(plain)), data)
})

test('on the same grazing route, supply forks or resource perks independently save a large herd', () => {
  const config = { ...parseRoute('WD1-AW4-000008')!, lineage: 1 }
  const exposed = play(new Run(config))
  const supplied = play(new Run(config), 'active', 'supply-forks')
  const reserve = play(new Run(config), 'active', 'conservation')
  assert.equal(exposed.peak, 180)
  assert.equal(exposed.win, false)
  assert.equal(exposed.reason, '水分持续耗尽')
  assert.equal(Math.round(exposed.distance), 1991)
  assert.deepEqual(supplied.perks.slice(0, 3), exposed.perks.slice(0, 3))
  assert.equal(supplied.events.filter((e) => e.reason === '补给路线').length, 4)
  assert.ok(reserve.perks.includes('second') && reserve.perks.includes('spring'))
  for (const record of [supplied, reserve]) {
    assert.equal(record.win, true)
    assert.equal(record.survived, 180)
  }
})
