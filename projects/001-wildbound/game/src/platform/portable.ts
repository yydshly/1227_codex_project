import { fields, slots, watch, restoreGroup, type Slot } from './vault'
import { familySave } from '../free/save'
import { parseProfile } from './migration'
import { Journey } from '../core/checkpoint'

export type Entries = Partial<Record<Slot, string>>
export const release = import.meta.env?.WILD_VERSION || '2.7.0'
export function describe(id: Slot, raw: string) {
  if (id === 'profile') {
    const p = parseProfile(raw)
    return p.runs + ' 次旅程 · ' + p.amber + ' 琥珀'
  }
  if (id === 'journey') {
    const j = Journey.resume(raw)
    return '已行进 ' + Math.round(j.r.s) + ' 米'
  }
  const s = familySave(raw, id === 'lion')
  return (
    s.animals[0].name +
    ' · 第 ' +
    s.generation +
    ' 代 · ' +
    (s.delta?.inside ? '河谷湿地' : '非洲草原') +
    (s.status === 'ended' ? ' · 旅程结束' : '')
  )
}
export function activeSaves() {
  const result: Entries = {}
  for (const id of slots) {
    const raw = watch(fields[id])
    if (raw !== null) {
      describe(id, raw)
      result[id] = raw
    }
  }
  return result
}
function invalid(): never {
  throw Error('文件缺失、损坏或版本不兼容，未改动进度')
}
async function digest(payload: string) {
  if (!globalThis.crypto?.subtle) throw Error('请在 HTTPS 或本机页面使用整包迁移')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload))
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
}
// Portable saves contain game-owned records only. No cookies, device id,
// feedback, cached assets or absolute filesystem paths.
export async function pack(entries: Entries) {
  if (!Object.keys(entries).length) throw Error('还没有可导出的进度')
  for (const id of slots) if (entries[id] !== undefined) describe(id, entries[id]!)
  const payload = JSON.stringify({ build: release, created: new Date().toISOString(), entries })
  return JSON.stringify({ format: 'wildbound-family', schema: 1, payload, sha256: await digest(payload) })
}
export async function unpack(raw: string): Promise<Entries> {
  if (raw.length > 12000000) invalid()
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    invalid()
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) invalid()
  if (data.format === undefined) {
    const id: Slot = data.animals ? (data.pride ? 'lion' : 'gnu') : data.config ? 'journey' : 'profile'
    describe(id, raw)
    return { [id]: raw }
  }
  if (
    data.format !== 'wildbound-family' ||
    data.schema !== 1 ||
    typeof data.payload !== 'string' ||
    (await digest(data.payload)) !== data.sha256
  )
    invalid()
  const { entries } = JSON.parse(data.payload)
  if (!entries || typeof entries !== 'object' || !Object.keys(entries).length) invalid()
  for (const k of Object.keys(entries)) {
    if (!slots.includes(k as Slot) || typeof entries[k] !== 'string') invalid()
    describe(k as Slot, entries[k])
  }
  return entries
}
export function install(next: Entries) {
  const clear = !!next.profile && !next.journey && watch(fields.journey) !== null
  restoreGroup(clear ? { ...next, journey: null } : next, describe)
}
