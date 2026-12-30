import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fields,
  bootVault,
  lock,
  watch,
  restoreGroup,
  blocked,
  slots,
  stale,
  revisions,
} from '../src/platform/vault'
import { pack, unpack, install, activeSaves } from '../src/platform/portable'
import { load, store, defaultProfile } from '../src/platform/save'
import { create } from '../src/free/simulation'
import { read, storeRange } from '../src/free/save'
import { Journey } from '../src/core/checkpoint'
import { idle } from '../src/core/model'
class Store {
  map = new Map<string, string>()
  fail = ''
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    if (k === this.fail) {
      this.fail = ''
      throw Error('quota')
    }
    this.map.set(k, v)
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
}
function withDB(seed: Record<string, string> = {}) {
  const m = new Store()
  for (const [key, v] of Object.entries(seed)) m.setItem(key, v)
  Object.defineProperty(globalThis, 'localStorage', { value: m, configurable: true })
  assert.ok(bootVault())
  return m
}
const json = JSON.stringify
test('损坏主档不会被新档、自动保存或重开覆盖，可以保留原件并恢复', () => {
  const origin = json(create(42)),
    broken = origin.slice(0, -87)
  const m = withDB({ [fields.gnu]: broken, [fields.gnu + ':previous']: origin })
  assert.equal(read()?.seed, JSON.parse(origin).seed)
  assert.ok(blocked.has(fields.gnu))
  assert.equal(storeRange(create(25)), false)
  assert.equal(storeRange(create(25), true), false)
  assert.equal(watch(fields.gnu), broken)
  install({ gnu: origin })
  assert.ok([...m.map].some(([k, v]) => k.includes(':isolated:') && v === broken))
  assert.equal(read()?.seed, JSON.parse(origin).seed)
  assert.ok(!blocked.has(fields.gnu))
})
test('损坏的迁徙手记也不会被默认设置覆盖', () => {
  withDB({ [fields.profile]: '{' })
  const p = load()
  assert.equal(store(p), false)
  assert.equal(watch(fields.profile), '{')
})
test('另一窗口保存、空间耗尽与损坏断点不会被静默忽略', () => {
  const m = withDB()
  assert.ok(storeRange(create(42)))
  const next = json(create(55))
  m.setItem(fields.gnu, next)
  assert.ok(!storeRange(create(31)))
  assert.ok(stale.has(fields.gnu))
  assert.equal(m.getItem(fields.gnu), next)
  lock(fields.journey)
  assert.throws(() => install({ journey: '{}' }))
  const n = withDB({ [fields.gnu]: next })
  n.fail = fields.gnu + ':timed'
  assert.ok(!storeRange(create(52)))
  assert.equal(n.getItem(fields.gnu), next)
})
test('换代、成员损失、定时备份和导入分别保留旧档', () => {
  withDB()
  const s = create(4)
  assert.ok(storeRange(s))
  s.t = 2
  assert.ok(storeRange(s))
  assert.ok(revisions(fields.gnu).length)
  const original = watch(fields.gnu)
  s.status = 'ended'
  assert.ok(storeRange(s))
  assert.equal(localStorage.getItem(fields.gnu + ':milestone'), original)
  assert.ok(storeRange(create(18), true))
  assert.equal(JSON.parse(localStorage.getItem(fields.gnu + ':previous')!).status, 'ended')
})
test('跨端整包包含双家族、手记和断点，逐项校验和防误改，兼容旧版单档', async () => {
  const j = new Journey({ starter: 'gnu', world: 'savanna', mode: 'journey', seed: 12, lineage: 1 })
  for (let i = 0; i < 45; i++) j.step(idle())
  const m = withDB({ [fields.journey]: j.snapshot() })
  assert.ok(storeRange(create(3)) && storeRange(create(17, 'lion')) && store(defaultProfile()))
  m.setItem('irrelevant', 'skip-me')
  const all = activeSaves()
  const file = await pack(all)
  assert.ok(!file.includes('skip-me'))
  const portable = await unpack(file)
  assert.deepEqual(portable, all)
  const wrong = JSON.parse(file)
  wrong.payload += ' '
  await assert.rejects(unpack(json(wrong)))
  await assert.rejects(unpack(json({ ...wrong, schema: 88 })))
  await assert.rejects(unpack('{"invalid":1}'))
  assert.deepEqual(await unpack(all.lion!), { lion: all.lion })
  withDB()
  install(portable)
  assert.equal(Journey.resume(watch(fields.journey)!).ticks, 45)
  assert.deepEqual(activeSaves(), all)
  assert.equal(Object.keys(all).length, 4)
})
test('多档导入中途失败全量回退，未完成事务在下次加载时恢复', () => {
  const old = json(create(23))
  const m = withDB({ [fields.gnu]: old })
  m.fail = fields.lion
  assert.throws(() => install({ gnu: json(create(24)), lion: json(create(32, 'lion')) }))
  assert.equal(m.getItem(fields.gnu), old)
  assert.equal(m.getItem(fields.lion), null)
  assert.throws(() => install({ gnu: json(create(25)), lion: json(create(88)) }))
  assert.equal(m.getItem(fields.gnu), old)
  const n = withDB({
    'wildbound:restore-in-progress:1': json({ gnu: old, lion: null }),
    [fields.gnu]: json(create(27)),
    [fields.lion]: json(create(32, 'lion')),
  })
  assert.equal(n.getItem(fields.gnu), old)
  assert.equal(n.getItem(fields.lion), null)
  assert.ok(slots.every((id) => !blocked.has(fields[id])))
  assert.throws(() => restoreGroup({}, () => true))
})

test('隔离后重开不会重新载入旧的替换前备份', () => {
  const old = json(create(70))
  const m = withDB({ [fields.gnu]: '{', [fields.gnu + ':previous']: old })
  assert.ok(read())
  restoreGroup({ gnu: null }, (_id, raw) => JSON.parse(raw))
  assert.equal(read(), undefined)
  assert.equal(m.getItem(fields.gnu + ':previous'), old)
  assert.ok([...m.map.keys()].some((k) => k.includes(':isolated:')))
})
test('后续记录与槽位不匹配时，既有的有效备份也不会被轮换', () => {
  const current = json(create(1)),
    prior = json(create(2))
  const m = withDB({ [fields.gnu]: current, [fields.gnu + ':previous']: prior })
  assert.throws(() => install({ gnu: json(create(3)), lion: json(create(4)) }))
  assert.equal(m.getItem(fields.gnu + ':previous'), prior)
  assert.equal(m.getItem(fields.gnu), current)
})
test('损坏的恢复日志不会部分写回，存储保持只读', () => {
  const current = json(create(8))
  const m = withDB({ [fields.gnu]: current })
  m.setItem('wildbound:restore-in-progress:1', json({ gnu: null, lion: 7 }))
  assert.equal(bootVault(), false)
  assert.equal(m.getItem(fields.gnu), current)
  assert.equal(storeRange(create(9)), false)
})
