import assert from 'node:assert/strict'
import test from 'node:test'
import { basin } from '../src/free/ecology'
import { kin } from '../src/free/lineage'
import { child, dist, LIMIT, type Savanna } from '../src/free/model'
import { choosePath } from '../src/free/saga'
import { parse } from '../src/free/save'
import { familySample } from '../src/free/tryFamily'
import {
  fireWindow,
  flockTime,
  startTactic,
  tacticCall,
  tacticGoal,
  tacticMarker,
  tacticPrompt,
  tickTactic,
  validTactic,
} from '../src/free/tactics'

function scene() {
  const s = familySample(30)
  choosePath(s, 0)
  const p = s.animals[0],
    home = s.sites[s.eco!.target]
  p.x = home.x
  p.z = home.z
  return s
}
const stepInto = (s: Savanna) => Object.assign(s.animals[0], tacticGoal(s))
const resume = (s: Savanna) => JSON.parse(JSON.stringify(s)) as Savanna
test('辨泉：在旱季选错无水，找到青苔后持守，补充当地水源并让幼崽记住水路', () => {
  const s = scene()
  s.weather = 'drought'
  const area = basin(s, s.animals[0])!
  area.wet = 20
  s.water = 51
  s.legacy = []
  delete kin(s, s.animals[0]).lesson
  startTactic(s, 'seep')
  assert.ok(validTactic(s))
  assert.notEqual(tacticMarker(s), '青苔')
  stepInto(s)
  assert.equal(tickTactic(s, 0.9), undefined)
  assert.equal(s.water, 51)
  for (let i = 0; i < 3 && tacticMarker(s) !== '青苔'; i++) tacticCall(s)
  assert.equal(tacticMarker(s), '青苔')
  stepInto(s)
  assert.equal(tickTactic(s, 1.7), undefined)
  const t = resume(s)
  assert.ok(validTactic(t))
  assert.equal(tickTactic(t, 0.55), 'win')
  assert.equal(t.water, 81)
  assert.equal(basin(t, t.animals[0])!.wet, 32)
  assert.equal(kin(t, child(t)!).memories[0].kind, 'water')
})
test('开火道：过早扑击无效，记住山火的领队能获得更长窗口；守住两处再清除余火', () => {
  const s = scene(),
    area = basin(s, s.animals[0])!
  area.burn = 12
  const b = s.eco!.saga!
  const member = kin(s, s.animals[0])
  member.memories = []
  delete member.lesson
  startTactic(s, 'break')
  const old = fireWindow(b.tactic!)
  member.lesson = 'guard'
  startTactic(s, 'break')
  assert.ok(fireWindow(b.tactic!) > old)
  assert.ok(validTactic(s))
  for (let i = 0; i < 2; i++) {
    stepInto(s)
    tacticCall(s)
    assert.equal(b.tactic!.called, false)
    assert.equal(tickTactic(s, 1.9), undefined)
    assert.equal(tacticPrompt(s), '扑灭火星')
    tacticCall(s)
    assert.ok(validTactic(resume(s)))
    assert.equal(tickTactic(s, 1 / 30), i ? 'win' : undefined)
    assert.equal(area.burn, i ? 0 : 12)
  }
})
test('分流：两侧都能先走，领队离开时兽群停下，重新靠近后才继续', () => {
  const s = scene(),
    p = s.animals[0],
    area = basin(s, p)!
  area.pressure = 74
  startTactic(s, 'circle')
  const a = s.eco!.saga!.tactic!
  const other = a.sites[1 - a.pick]
  Object.assign(p, other)
  tickTactic(s, 0.1)
  assert.equal(tacticGoal(s), other)
  assert.equal(tacticPrompt(s), '呼引野群')
  tacticCall(s)
  Object.assign(p, a.origin)
  tickTactic(s, 4)
  assert.equal(a.clock, 0)
  stepInto(s)
  tickTactic(s, flockTime(a) + 0.1)
  assert.ok(validTactic(s))
  assert.equal(s.eco!.saga!.count, 1)
  stepInto(s)
  tacticCall(s)
  assert.equal(tickTactic(s, flockTime(a) + 0.1), 'win')
  assert.equal(area.pressure, 50)
})
test('生态挑战使用地图内可达目标，超时及篡改坐标不会记作成功', () => {
  const s = scene(),
    p = s.animals[0]
  for (const kind of ['seep', 'break', 'circle'] as const) {
    for (const spot of [...s.sites, { x: LIMIT, z: -LIMIT }, { x: -LIMIT, z: LIMIT }]) {
      p.x = spot.x
      p.z = spot.z
      startTactic(s, kind)
      assert.ok(validTactic(s))
      assert.ok(dist(p, tacticGoal(s)) > 6)
      const t = resume(s)
      t.eco!.saga!.tactic!.sites[0].x += 100
      assert.equal(validTactic(t), false)
      assert.equal(tickTactic(s, 45), 'lose')
    }
  }
})

test('同一草场的两条岔路可以自由选择，先保护的一支决定湿地或草场恢复', () => {
  const results = [0, 1].map((first) => {
    const s = scene(),
      p = s.animals[0]
    const land = basin(s, p)!
    const water = s.sites[land.pond]
    const grass = s.sites.find((d) => d.kind === 'grass' && basin(s, d) === land)!
    water.stock = grass.stock = 10
    startTactic(s, 'circle')
    const a = s.eco!.saga!.tactic!
    Object.assign(p, a.sites[first])
    tickTactic(s, 0.1)
    tacticCall(s)
    tickTactic(s, flockTime(a) + 0.1)
    stepInto(s)
    tacticCall(s)
    assert.equal(tickTactic(s, flockTime(a) + 0.1), 'win')
    return [water.stock, grass.stock]
  })
  assert.deepEqual(results, [
    [38, 10],
    [10, 42],
  ])
})

test('实机分叉样本的一站可存档再继续，损坏的岔口和火势参数被拒绝', () => {
  for (const kind of ['seep', 'break', 'circle'] as const) {
    const s = scene(),
      b = s.eco!.saga!
    b.arc!.arms[0][0] = kind
    startTactic(s, kind)
    const r = parse(JSON.stringify(s))
    assert.deepEqual(r.eco!.saga!.tactic, b.tactic)
    r.eco!.saga!.tactic!.clock = -1
    assert.throws(() => parse(JSON.stringify(r)))
  }
})
