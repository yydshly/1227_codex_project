// The old primary keys deliberately stay readable by earlier desktop builds.
// Each tab writes only if its starting revision is still current.
export const fields = {
  gnu: 'wildbound:savanna:1',
  lion: 'wildbound:pride:1',
  profile: 'wildbound:fieldbook:1',
  journey: 'wildbound:checkpoint:1',
} as const
export type Slot = keyof typeof fields
export const slots = Object.keys(fields) as Slot[]
export const titles = {
  gnu: '角马家族',
  lion: '母狮家族',
  profile: '迁徙手记与设置',
  journey: '迁徙中途进度',
}
const pending = 'wildbound:restore-in-progress:1'
export type Revision = { key: string; raw: string; at: number; reason: string }
const watched = new Map<string, string | null>()
const lastSnapshot = new Map<string, number>()
export const blocked = new Set<string>()
export const stale = new Set<string>()
let owner: Storage | undefined
let frozen = false
function bind() {
  if (owner !== localStorage) {
    owner = localStorage
    watched.clear()
    lastSnapshot.clear()
    blocked.clear()
    stale.clear()
    frozen = false
  }
  return owner
}
const emit = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('wildbound-storage'))
}
export function watch(key: string) {
  const storage = bind()
  const raw = storage.getItem(key)
  if (!watched.has(key)) watched.set(key, raw)
  return raw
}
export function lock(key: string) {
  blocked.add(key)
  emit()
}
export function conflict(key: string) {
  try {
    const raw = watch(key)
    if (
      stale.has('*') ||
      stale.has(key) ||
      raw !== watched.get(key) ||
      frozen ||
      localStorage.getItem(pending) !== null
    ) {
      if (!stale.has(key)) {
        stale.add(key)
        emit()
      }
      return true
    }
    return false
  } catch {
    return true
  }
}
const put = (key: string, raw: string | null) => {
  if (raw === null) localStorage.removeItem(key)
  else localStorage.setItem(key, raw)
  if (localStorage.getItem(key) !== raw) throw Error('未能写入')
}
export function revisions(key: string): Revision[] {
  const result: Revision[] = []
  for (const [id, reason] of [
    ['previous', '替换前'],
    ['prior', '导入前'],
    ['auto', '最近一次'],
    ['milestone', '重要节点'],
    ['older', '较早节点'],
    ['timed', '定时备份'],
    ['oldtime', '更早备份'],
  ]) {
    const k = key + ':' + id
    const raw = localStorage.getItem(k)
    if (raw === null || result.some((x) => x.raw === raw)) continue
    result.push({ key: k, raw, reason, at: Number(localStorage.getItem(k + ':time') || 0) })
  }
  return result.sort((a, b) => b.at - a.at)
}
function snapshot(key: string, id: string, raw: string, prev?: string) {
  const k = key + ':' + id,
    old = localStorage.getItem(k)
  if (raw === old) return
  if (prev && old) {
    const prior = key + ':' + prev
    put(prior, old)
    put(prior + ':time', localStorage.getItem(k + ':time') || '0')
  }
  put(k, raw)
  put(k + ':time', String(Date.now()))
}
export function writeSafe(
  key: string,
  raw: string | null,
  valid: (text: string) => unknown,
  replace = false,
  important = false
) {
  try {
    const old = watch(key)
    if (blocked.has(key) || conflict(key)) return false
    if (old === raw) return true
    if (old !== null) {
      try {
        valid(old)
      } catch {
        lock(key)
        return false
      }
      if (replace) snapshot(key, 'previous', old)
      if (important) snapshot(key, 'milestone', old, 'older')
      if (raw !== null && !replace && key !== fields.journey) {
        const now = Date.now()
        if (now - (lastSnapshot.get(key) || 0) > 90000) {
          snapshot(key, 'timed', old, 'oldtime')
          lastSnapshot.set(key, now)
        }
        snapshot(key, 'auto', old)
      }
      if (raw !== null && key === fields.journey) snapshot(key, 'auto', old)
    }
    if (conflict(key)) return false
    put(key, raw)
    watched.set(key, raw)
    return true
  } catch {
    return false
  }
}
type Images = Partial<Record<Slot, string | null>>
function rollback(before: Images) {
  if (!before || typeof before !== 'object' || Array.isArray(before) || !Object.keys(before).length)
    throw Error('恢复记录异常')
  const writes = Object.keys(before).map((id) => {
    if (!Object.hasOwn(fields, id)) throw Error('恢复记录异常')
    const key = fields[id as Slot],
      old = before[id as Slot]
    if (typeof old !== 'string' && old !== null) throw Error('恢复记录异常')
    return { key, old, delta: (old?.length ?? 0) - (localStorage.getItem(key)?.length ?? 0) }
  })
  // Restore the shorter values first to recover quota after a partial import.
  for (const { key, old } of writes.sort((a, b) => a.delta - b.delta)) put(key, old)
  put(pending, null)
}
// A journal is committed before replacing any slot. A crash before the
// final remove rolls back the entire import on the next launch.
export function bootVault() {
  try {
    bind()
    const journal = localStorage.getItem(pending)
    if (journal !== null) {
      rollback(JSON.parse(journal))
      watched.clear()
    }
    for (const id of slots) watch(fields[id])
    return true
  } catch {
    frozen = true
    return false
  }
}
export function restoreGroup(next: Images, validate: (id: Slot, text: string) => unknown) {
  const before: Images = {}
  const ids = slots.filter((id) => Object.hasOwn(next, id))
  if (!ids.length) throw Error('没有可恢复的进度')
  for (const id of ids) {
    const key = fields[id]
    if (conflict(key)) throw Error('其他窗口已更改进度，请刷新后重试')
    if (next[id] !== null) validate(id, next[id]!)
    before[id] = watch(key)
  }
  // Reject the entire set before rotating any of the player's backups.
  for (const id of ids) {
    const key = fields[id],
      old = before[id]!
    if (old !== null && old !== next[id]) {
      let damaged = false
      try {
        validate(id, old)
      } catch {
        damaged = true
      }
      if (damaged) {
        if (!isolated(key).some((k) => localStorage.getItem(k) === old))
          put(key + ':isolated:' + Date.now(), old)
      } else snapshot(key, 'previous', old)
    }
  }
  if (ids.some((id) => conflict(fields[id]))) throw Error('进度已更改，请刷新')
  put(pending, JSON.stringify(before))
  try {
    for (const id of ids) put(fields[id], next[id]!)
    put(pending, null)
  } catch (e) {
    try {
      rollback(before)
    } catch {
      frozen = true
    }
    throw e
  }
  for (const id of ids) {
    watched.set(fields[id], next[id]!)
    blocked.delete(fields[id])
    stale.delete(fields[id])
  }
}
export function isolated(key: string) {
  const files: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k?.startsWith(key + ':isolated:')) files.push(k)
  }
  return files
}
