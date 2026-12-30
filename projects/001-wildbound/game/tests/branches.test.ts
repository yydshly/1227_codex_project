import test from 'node:test'
import assert from 'node:assert/strict'
import { familySample } from '../src/free/tryFamily'
import { parse } from '../src/free/save'
import {
  sagaUse,
  tickSaga,
  choosePath,
  assist,
  assistance,
  sagaPoint,
  cancelChallenge,
} from '../src/free/saga'
import { child, type Savanna } from '../src/free/model'
import { taleFor, weave, pathMemory } from '../src/free/sagaBook'
import { history, settle, inheritArc } from '../src/free/branches'

const reload = (s: Savanna) => parse(JSON.stringify(s))
test('第三十代两份承诺的路标与代价在现场和重载后保持一致，分工只扣一次', () => {
  const s = familySample(30),
    p = s.animals[0],
    k = child(s)!,
    b = s.eco!.saga!
  assert.equal(b.choice, -1)
  assert.equal(s.generation, 30)
  assert.equal(taleFor(b).title, '三十代的回声')
  choosePath(s, 0)
  const d = s.sites[s.eco!.target]
  p.x = k.x = d.x
  p.z = k.z = d.z
  assert.equal(sagaUse(s, true), '引斑马归群')
  assert.equal(b.phase, 'drive')
  assert.ok(!assist(s))
  for (let i = 0; i < 350 && s.eco!.step === 0; i++) {
    const point = sagaPoint(s)!
    p.x = point.x
    p.z = point.z
    tickSaga(s, 1 / 30)
    if (i % 17 === 0) reload(s)
  }
  const t = reload(s)
  const cost = assistance(t)!.amount
  assert.equal(t.eco!.step, 1)
  assert.ok(assist(t))
  assert.equal(t.food, s.food - cost)
  assert.equal(t.eco!.step, 2)
  assert.ok(!assist(t))
  assert.ok(reload(t).eco!.saga!.arc!.helper)
  assert.equal(familySample(30).eco!.saga!.choice, -1)
})
test('复原掉队救援与挡风，超时后清空临时场景，允许原地重试', () => {
  for (const side of [0, 1] as const) {
    const s = familySample(30)
    choosePath(s, side)
    s.eco!.step = 1
    s.eco!.target = s.eco!.route[1]
    const d = s.sites[s.eco!.target]
    for (const a of [s.animals[0], child(s)!]) {
      a.x = d.x
      a.z = d.z
    }
    sagaUse(s, true)
    const t = reload(s)
    assert.equal(t.eco!.saga!.phase, side ? 'shelter' : 'escort')
    tickSaga(t, 26)
    assert.equal(t.eco!.saga!.field, undefined)
    assert.equal(t.eco!.step, 1)
    assert.ok(sagaUse(t, true))
    cancelChallenge(t)
    reload(t)
  }
})
test('同一代、同一片草原的两条抉择，留下不同去向、补益与下一代缘由', () => {
  const branches = ([0, 1] as const).map((side) => {
    const s = familySample(30),
      e = s.eco!,
      b = e.saga!
    choosePath(s, side)
    e.step = 3
    e.target = -1
    settle(s, b)
    pathMemory(s)
    const t = reload(s)
    for (const r of t.eco!.basins) r.wet = 40
    t.generation++
    inheritArc(t, b.records)
    const next = weave(t, b.records)
    assert.match(next.cause, new RegExp(b.records[0].label!))
    return [
      t.eco!.past!.reunion,
      t.eco!.basins[0].wet,
      t.lineage!.members.find((a) => a.id === b.arc!.actorId)!.path,
      taleFor(next).title,
    ]
  })
  branches[0].forEach((v, i) => assert.notEqual(v, branches[1][i]))
})
test('衍生剧情会响应生态压力，读档拒绝损坏的成员、场景和历史', () => {
  const s = familySample(30)
  const e = s.eco!,
    b = e.saga!
  const dry = weave(s, b.records)
  e.basins[2].burn = 70
  const burned = weave(s, b.records)
  assert.notEqual(dry.arc!.pond, burned.arc!.pond)
  assert.notDeepEqual(dry.arc!.arms, burned.arc!.arms)
  for (const edit of [
    (t: Savanna) => (t.eco!.saga!.arc!.scene = 99),
    (t: Savanna) => (t.eco!.saga!.arc!.helper = '提前接手'),
    (t: Savanna) => (t.eco!.saga!.records[0].label = '伪造'),
    (t: Savanna) => (t.lineage!.members[0].memories[0].text = '<b>'),
  ]) {
    const t = reload(s)
    edit(t)
    assert.throws(() => reload(t))
  }
})
test('一百代连续编排都有可走的双线，近期不重播同一事件，存档历史有界', () => {
  const s = familySample(30)
  let records = s.eco!.saga!.records.slice()
  for (let i = 30; i < 130; i++) {
    s.generation = i
    const b = weave(s, records),
      a = b.arc!
    assert.ok(!records.slice(0, 20).some((r) => r.scene === a.scene))
    assert.equal(b.routes[0].length, 3)
    assert.ok(b.routes.every((path) => path.every((d) => s.sites[d])))
    const side = i % 2 === 0 ? 0 : 1
    records = [
      {
        gen: i,
        side,
        tale: b.id,
        place: b.routes[side][0],
        leader: '青木',
        kid: '月白',
        ...history(a, side),
        stops: b.routes[side],
      },
      ...records,
    ].slice(0, 36) as typeof records
  }
})
