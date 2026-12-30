import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { Box3, Vector3 } from 'three'
import { worlds } from '../src/data'
import { buildAnimal } from '../src/view/animals'
import { MAX_HERD, arrange, createMember, steer } from '../src/core/flock'
import { EDGE } from '../src/core/routes'
import { STEP } from '../src/core/run'

const youngRigs: Record<string, number[]> = {
  gnu: [1, 2, 3, 4, 5, 6],
  deer: [1, 2, 3, 4, 5, 6],
  sardine: [7, 9],
  crane: [5, 7],
  trike: [1, 2, 3, 4, 5, 9],
}

// Ignore wings, feet and tail tips. A young sardine has a deeper body
// even though the fins give it the same overall span as an adult.
function proportions(g: ReturnType<typeof buildAnimal>) {
  const positions = g.getAttribute('position'),
    joints = g.getAttribute('joint')
  const bounds = new Box3(),
    v = new Vector3()
  for (let i = 0; i < positions.count; i++) {
    const part = joints.getX(i)
    if (part === 0 || part === 5) bounds.expandByPoint(v.fromBufferAttribute(positions, i))
  }
  const dimensions = bounds.getSize(v)
  assert.ok(dimensions.x > 0 && dimensions.y > 0 && dimensions.z > 0)
  return dimensions.normalize()
}

test('adult elephants occupy opposite flanks without reordering the save roster', () => {
  const types = ['gnu', 'gnu', 'zebra', 'gazelle', 'zebra', 'elephant', 'elephant']
  const group = types.map((type, i) => createMember(i, type, 0, 0, 0, i === 1))
  const roster = group.slice()
  arrange(group, 'savanna')
  assert.equal(group.length, roster.length)
  group.forEach((m, i) => assert.equal(m, roster[i]))
  assert.deepEqual(
    group.map((m) => m.type),
    types
  )
  assert.deepEqual(
    group.map((m) => m.id),
    types.map((_, i) => i)
  )
  assert.deepEqual([group[0].ox, group[0].os, group[0].oy], [0, 0, 0])
  const center = group.filter((m) => m.type !== 'elephant').map((m) => m.ox)
  const elephants = group.filter((m) => m.type === 'elephant')
  assert.ok(elephants.some((m) => m.ox < Math.min(...center)))
  assert.ok(elephants.some((m) => m.ox > Math.max(...center)))
})

for (const w of worlds) {
  test(w.title + ' gives the young distinct proportions and working joints at both detail levels', () => {
    const species = w.animals.find((a) => a.role === 'kin')!
    const required = youngRigs[species.id]
    assert.ok(required, species.id)
    let detailed = Infinity
    for (const compact of [false, true]) {
      const young = buildAnimal(species, compact, true)
      const adult = buildAnimal(species, compact)
      try {
        const pos = young.getAttribute('position'),
          normals = young.getAttribute('normal'),
          joints = young.getAttribute('joint')
        assert.ok(pos.count > 50 && pos.count % 3 === 0 && pos.count < detailed)
        detailed = pos.count
        assert.equal(pos.itemSize, 3)
        assert.equal(normals.itemSize, 3)
        assert.equal(joints.itemSize, 4)
        for (const attr of [pos, normals, joints, young.getAttribute('color')]) {
          assert.equal(attr.count, pos.count)
          assert.ok(attr.array.every(Number.isFinite))
        }
        const parts = new Set<number>()
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i)) > 1e-4)
          parts.add(joints.getX(i))
        }
        for (const part of parts) assert.ok(Number.isInteger(part) && part >= 0 && part <= 10)
        for (const part of required) assert.ok(parts.has(part), 'Missing joint ' + part)
        assert.ok(proportions(young).distanceTo(proportions(adult)) > 1e-4, 'Young has adult proportions')
      } finally {
        young.dispose()
        adult.dispose()
      }
    }
  })
  test(w.title + ' keeps single-species formations finite at capacity and at both route edges', () => {
    arrange([], w.id)
    for (const a of w.animals.filter((a) => a.role !== 'hunter' && a.role !== 'ambush')) {
      for (const n of [1, 2, MAX_HERD - 1, MAX_HERD]) {
        // At capacity use all adults, including the case where every elephant is assigned to the flanks.
        const group = Array.from({ length: n }, (_, i) =>
          createMember(i, a.id, 0, 0, 0, n < MAX_HERD && i === 1)
        )
        arrange(group, w.id)
        const slots = new Set(group.map((m) => [m.ox, m.os, m.oy].join(',')))
        assert.equal(slots.size, n, a.id)
        assert.ok(
          group.every((m) => Math.abs(m.ox) < 16 && m.os <= 0 && Number.isFinite(m.oy)),
          a.id
        )
        for (const sign of [-1, 1])
          for (const gather of [0, 1]) {
            const x = EDGE * sign
            const y = w.id === 'sky' || w.id === 'ocean' ? 3.4 * sign : 0
            const p = {
              x,
              y,
              s: 3020,
              vx: sign * 10,
              v: gather ? 0 : 16,
              elapsed: 900,
              gather,
              panic: 1,
              drift: sign * 4,
              active: [],
            }
            steer(group, p, STEP, w.id)
            assert.ok(
              group.every((m) =>
                [m.ox, m.os, m.oy, m.x, m.s, m.y, m.yaw, m.phase, m.pace].every(Number.isFinite)
              ),
              a.id
            )
            assert.deepEqual([group[0].x, group[0].s, group[0].y], [x, p.s, y])
          }
      }
    }
  })
  test(w.title + ' has an illustration, ambience, complete models and compact moving geometry', () => {
    assert.ok(existsSync('public/art/' + w.id + '.webp'))
    assert.ok(existsSync('public/audio/' + w.id + '.mp3'))
    for (const a of w.animals) {
      const full = buildAnimal(a),
        lod = buildAnimal(a, true)
      for (const geo of [full, lod]) {
        const count = geo.getAttribute('position').count
        assert.ok(count > 50 && count % 3 === 0, a.id)
        for (const name of ['position', 'color', 'normal', 'joint']) {
          const attr = geo.getAttribute(name)
          assert.equal(attr.count, count)
          assert.ok(attr.array.every(Number.isFinite))
        }
        assert.ok(geo.boundingSphere!.radius > 0)
        assert.ok(
          geo.getAttribute('joint').array.some((v, i) => !(i % 4) && v > 0),
          a.id
        )
      }
      assert.ok(lod.getAttribute('position').count < full.getAttribute('position').count, a.id)
      full.dispose()
      lod.dispose()
    }
  })
  test(w.title + ' distributes a full migration in distinct finite positions', () => {
    const allies = w.animals.filter((a) => a.role !== 'hunter' && a.role !== 'ambush')
    const group = Array.from({ length: MAX_HERD }, (_, i) =>
      createMember(i, allies[i % allies.length].id, 0, 0, 0)
    )
    arrange(group, w.id)
    const slots = new Set(group.map((a) => [a.ox, a.os, a.oy].map((n) => n.toFixed(2)).join(',')))
    assert.equal(slots.size, MAX_HERD)
    assert.ok(group.every((m) => Math.abs(m.ox) < 16 && m.os <= 0 && Number.isFinite(m.oy)))
  })
}
