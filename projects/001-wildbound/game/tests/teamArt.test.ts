import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { child, dist, facing, type Animal, type CameraState } from '../src/free/model'
import { Director } from '../src/free/camera'
import type { Landscape } from '../src/free/terrain'
import { familySample } from '../src/free/tryFamily'
import { teamOrder } from '../src/free/prideWork'
import { tick } from '../src/free/simulation'
import { familyScene } from '../src/free/teamArt'

const land = { height: () => 0 } as unknown as Landscape

function hunt(plan: 'solo' | 'flank', aspect: number) {
  const s = familySample('hunt')
  const k = child(s)!,
    p = s.animals[0],
    old = s.animals.find((a) => a.role === 'elder')!
  teamOrder(s, 'work:' + old.id + ':drive')
  teamOrder(s, 'work:' + k.id + ':' + plan)
  const prey = familyScene(s)!.quarry!
  assert.ok(prey)
  const camera = new Director()
  camera.cam.aspect = aspect
  const c: CameraState = {
    mode: 'follow',
    focus: p.id,
    yaw: facing(p, prey) + 0.48 * Math.min(aspect, 1.56),
    pitch: 0.07,
    zoom: 0,
  }
  const visible = (a: Animal) => {
    const pt = new Vector3(a.x, 1, a.z).project(camera.cam)
    return Math.abs(pt.x) < 0.99 && Math.abs(pt.y) < 0.98 && Math.abs(pt.z) < 1
  }
  return { s, k, p, old, c, camera, visible }
}

test('独猎时跟随潜行、截击、扑击、衔肉归队和分享，横竖屏均可看清幼狮', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const { s, k, p, c, camera, visible } = hunt('solo', aspect)
    const seen = new Set<string>()
    for (let frame = 0; frame < 240; frame++) {
      tick(s)
      const f = familyScene(s)!
      seen.add(f.team.phase)
      if (f.drive) seen.add('drive')
      if (f.carrier) seen.add('cargo')
      const before = JSON.stringify(s)
      camera.frame(s, c, land, true)
      assert.equal(camera.cam.rotation.y, -c.yaw)
      assert.equal(JSON.stringify(s), before)
      if (f.team.phase === 'pounce') {
        assert.ok(visible(k) && f.quarry && visible(f.quarry))
        assert.ok(dist(camera.aim, k) < dist(camera.aim, p))
      }
      if (f.feeder === p) {
        seen.add('share')
        break
      }
    }
    assert.deepEqual([...seen].sort(), ['cargo', 'drive', 'idle', 'pounce', 'return', 'share', 'stalk'])
  }
})

test('围猎需要等母狮扑击，保留母狮和幼狮的视野', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const { s, k, p, c, camera, visible } = hunt('flank', aspect)
    for (let frame = 0; frame < 260; frame++) {
      tick(s)
      camera.frame(s, c, land, true)
      if (s.pride!.team!.phase === 'flush') break
    }
    assert.equal(s.pride!.team!.phase, 'flush')
    assert.ok(visible(k) && visible(p))
    assert.equal(dist(camera.aim, p), 0)
  }
})

test('移动母狮、近距离观察和关闭动态镜头时交回镜头控制权', () => {
  const { s, k, p, old, c, camera } = hunt('solo', 16 / 9)
  for (let i = 0; i < 57; i++) {
    tick(s)
    camera.frame(s, c, land, true)
  }
  p.speed = 5
  for (let i = 0; i < 18; i++) {
    s.t += 1 / 30
    c.yaw += 0.065
    camera.frame(s, c, land, true)
  }
  assert.ok(dist(camera.aim, p) < 0.1)
  assert.equal(camera.cam.rotation.y, -c.yaw)
  p.speed = 0
  camera.frame(s, c, land, false)
  assert.equal(dist(camera.aim, p), 0)
  c.mode = 'observe'
  c.focus = old.id
  assert.equal(camera.frame(s, c, land, true), old)
  c.focus = k.id
  assert.equal(camera.frame(s, c, land, true), k)
  delete s.pride!.team
  assert.equal(familyScene(s), undefined)
})
