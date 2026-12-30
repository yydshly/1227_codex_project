import { child, dist, riverX, riverHalf, type Point, type Site, type Savanna } from './model'
import { meter, fx } from './range'
import { basin } from './ecology'
import { sites } from './sites'
import { obstacles } from './sceneryObstacles'
import type { Job, RecordOfPath, Share } from './sagaBook'

const cover = ['reed', 'ash', 'salt', 'trail', 'grove'] as const
export type Habitat = (typeof cover)[number]
export type Spur = { key: number; cover: Habitat }
export type Terrain = [Spur[], Spur[]]
const ends: Record<Habitat, string[]> = {
  reed: ['芦汀', '水洼', '苇湾', '浅荡'],
  ash: ['炭坡', '灰谷', '焦林', '烬地'],
  salt: ['碱滩', '盐坡', '白洼', '盐谷'],
  trail: ['兽径', '蹄谷', '象道', '旧辙'],
  grove: ['荫坡', '树丛', '刺林', '木谷'],
}
type Parcel = Point & { id: number; key: number; bank: boolean; river: number; shade: number; root: string }
// Stable integer keys are world coordinates, not indices into a shuffled list.
// Never move a saved objective just because rain or fire has moved on.
const parcels = new Map<number, Parcel>()
const anchors = sites()
for (let layer = 0; layer < 2; layer++)
  for (let i = 0; i <= 18; i++)
    for (let j = 0; j <= 18; j++) {
      const key = layer * 400 + i * 20 + j,
        x = i * 9 - 81 + ((key * 23) % 7) - 3 + layer * 4,
        z = j * 9 - 81 + ((key * 13) % 5) - 2 + layer * 4
      if (Math.max(Math.abs(x), Math.abs(z)) > 84) continue
      const river = Math.abs(riverX(z) - x) - riverHalf(z)
      if (river < 7) continue
      const p = { x, z }
      const nearest = anchors.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b))
      if (dist(nearest, p) < Math.max(8, nearest.r + 3)) continue
      const shade = obstacles.reduce((d, o) => Math.min(d, dist(p, o) - o.r), 100)
      if (shade < 2.4 || (layer && Array.from(parcels.values()).some((t) => dist(t, p) < 5.4))) continue
      const stem = nearest.name.slice(0, 2)
      parcels.set(key, { key, x, z, river, shade, id: nearest.id, bank: x > riverX(z), root: stem })
    }
export const anchor = (r: Spur) => parcels.get(r.key)!.id
export function spotName(r: Spur) {
  const p = parcels.get(r.key)!,
    d = anchors[p.id]
  const sector = Math.abs(p.x - d.x) > Math.abs(p.z - d.z) ? (p.x > d.x ? 0 : 1) : p.z > d.z ? 2 : 3
  return p.root + '·' + ends[r.cover][sector]
}
const known = new WeakMap<Spur, Site>()
function asSite(s: Savanna, r: Spur) {
  const v = known.get(r)
  if (v) return v
  const q = parcels.get(r.key)!
  const d = { ...s.sites[q.id], name: spotName(r), r: 4.25, x: q.x, z: q.z }
  known.set(r, d)
  return d
}
function leg(s: Savanna, index: number, side?: Share) {
  const b = s.eco?.saga,
    i = side ?? b?.choice
  return i === 0 || i === 1 ? b?.arc?.terrain?.[i]?.[index] : undefined
}
export const habitat = (s: Savanna, index: number, side?: Share) => leg(s, index, side)?.cover
export function stopAt(s: Savanna, index: number, side?: Share): Site | undefined {
  const r = leg(s, index, side)
  if (r) return asSite(s, r)
  const ids = side === undefined ? s.eco?.route : s.eco?.saga?.routes[side]
  return ids ? s.sites[ids[index]] : undefined
}
function habitatFor(s: Savanna, q: Parcel, job: Job): Habitat {
  const local = basin(s, q)!
  if (job === 'seep') return local.wet < 35 ? 'salt' : 'reed'
  if (job === 'break' || local.burn > 1) return 'ash'
  if (job === 'circle' || job === 'drive') return 'trail'
  if (job === 'shelter' || job === 'quiet') return 'grove'
  if (job === 'storm' || (local.wet > 64 && (q.river < 19 || anchors[q.id].kind === 'pond'))) return 'reed'
  if (local.wet < 32 || anchors[q.id].kind === 'salt') return 'salt'
  if (local.pressure > 32 || job === 'herd' || job === 'trail') return 'trail'
  return q.shade < 8 ? 'grove' : 'reed'
}

export function validTerrain(t: Terrain | undefined, routes: number[][]) {
  return (
    t === undefined ||
    (Array.isArray(t) &&
      t.length === 2 &&
      t.every(
        (side, i) =>
          Array.isArray(side) &&
          side.length === 3 &&
          side.every(
            (q, j) => q && parcels.has(q.key) && cover.includes(q.cover) && anchor(q) === routes[i][j]
          ) &&
          new Set(side.map((q) => q.key)).size === 3
      ))
  )
}
export function validHistory(r: RecordOfPath) {
  if (!r.plots) return r.plots === undefined && r.places === undefined && r.habitats === undefined
  return (
    r.scene !== undefined &&
    Array.isArray(r.plots) &&
    r.plots.length === 3 &&
    new Set(r.plots).size === 3 &&
    Array.isArray(r.places) &&
    r.places.length === 3 &&
    Array.isArray(r.habitats) &&
    r.habitats.length === 3 &&
    r.plots.every((key, i) => {
      const h = r.habitats![i]
      return (
        parcels.has(key) &&
        cover.includes(h) &&
        r.stops?.[i] === parcels.get(key)!.id &&
        r.places![i] === spotName({ key, cover: h })
      )
    })
  )
}
// Score complete outings on a bank, never zig-zag across the channel.
// Pressure, rain and an earlier family's trail pull the outward route toward
// the affected watershed. The second route stays closer to the nursery.
export function chart(
  s: Savanna,
  side: Share,
  jobs: Job[],
  pond: number,
  old: RecordOfPath[],
  other?: Spur[]
): Spur[] {
  const home = s.sites[s.home] ?? s.animals[0],
    target = s.sites[pond]
  const bank = home.x > riverX(home.z)
  const crossings = old.slice(0, 2).some((r) => r.plots?.some((key) => parcels.get(key)?.bank !== bank))
  const stressed = basin(s, target)!
  // After sustained use of a bank, a family with an open route may move
  // further afield. Never force the crossing onto both choices.
  const settled = old
    .slice(0, 4)
    .filter((r) => r.plots?.every((key) => parcels.get(key)?.bank === bank)).length
  const move = settled >= 3 && s.water >= 42 && s.food >= 38
  const followsKin = old[0]?.outcome === 'trail' || old[0]?.outcome === 'kin'
  const venture =
    bank !== target.x > riverX(target.z) &&
    (stressed.wet < 56 || stressed.burn > 0 || stressed.pressure > 30 || followsKin)
  const travel = !crossings && (venture ? side === 0 : move && side === (followsKin ? 0 : 1))
  const points = [...parcels.values()].filter((q) => q.bank === (travel ? !bank : bank))
  const past = old.slice(0, 20)
  const prev = past.map((r) => (r.plots ?? []).map((key) => parcels.get(key)!))
  const selected: Spur[] = []
  for (const [i, job] of jobs.entries()) {
    const from = selected.length ? parcels.get(selected[i - 1].key)! : home
    let winner: Spur | undefined,
      best = Infinity
    for (const q of points) {
      if (selected.some((t) => t.key === q.key)) continue
      const h = habitatFor(s, q, job)
      const name = spotName({ key: q.key, cover: h })
      const d = dist(q, from)
      const local = basin(s, q)!
      let cost =
        Math.abs(d - (side ? 23 : 33)) * 0.75 +
        Math.max(d - 58, 0) * 0.55 +
        dist(q, home) * (i === 2 ? 0.55 : 0.08) +
        dist(q, target) * (side ? 0.05 : 0.27)
      if (i === 0 && travel) cost += Math.min(dist(q, s.sites[21]), dist(q, s.sites[22])) * 0.58
      if (d < 17) cost += 45
      if (selected.some((t) => dist(q, parcels.get(t.key)!) < 16 || anchor(t) === q.id)) cost += 55
      if (other?.some((t) => dist(q, parcels.get(t.key)!) < 16 || anchor(t) === q.id)) cost += 48
      if (selected.some((t) => t.cover === h)) cost += 22
      if (selected.some((t) => spotName(t) === name)) continue
      if (q.shade < 4.5) cost += 7
      if (job === 'seep') cost += local.wet * 0.24 + Math.min(q.river, 26) * 0.47
      if (job === 'break') cost -= Math.min(26, local.burn)
      if (job === 'circle' || job === 'drive') cost -= local.pressure * 0.25
      if (job === 'shelter') cost += Math.min(q.shade, 12)
      for (const [n, r] of past.entries()) {
        const at = prev[n]
        if (r.plots?.includes(q.key)) cost += 540 - n * 14
        if (r.places?.includes(name)) cost += 620 - n * 11
        else if (n < 3 && at.some((a) => dist(q, a) < 14)) cost += 42 - n * 8
        if (r.stops?.includes(q.id)) cost += n < 3 ? 26 - n * 6 : 3
        if (r.steps?.some((j, k) => j === job && r.stops?.[k] === q.id)) cost += 95
        if (r.steps?.some((j, k) => j === job && r.places?.[k] === name)) cost += 750
      }
      cost += (s.generation * 23 + q.key * 31 + i * 13 + side * 17) % 17
      if (cost < best) {
        best = cost
        winner = { key: q.key, cover: h }
      }
    }
    selected.push(winner!)
  }
  return selected
}

const benefits: Record<Habitat, string> = {
  reed: '水分 +10',
  ash: '扑灭余火',
  salt: '体力 +20',
  trail: '饱食 +8',
  grove: '幼崽生命 +12',
}
export function groundGift(s: Savanna, i: number, collect = false) {
  const ground = habitat(s, i)
  if (!ground || (i === 1 && s.eco?.saga?.arc?.helper)) return ''
  if (collect) {
    const player = s.animals[0],
      k = child(s)!,
      area = basin(s, stopAt(s, i)!)!
    if (ground === 'reed') s.water = meter(s.water + 10)
    if (ground === 'salt') s.stamina = meter(s.stamina + 20)
    if (ground === 'trail') s.food = meter(s.food + 8)
    if (ground === 'grove') k.hp = meter(k.hp + 12)
    if (ground === 'ash') {
      area.burn = 0
      s.fires = s.fires.filter((f) => dist(f, player) > 14)
    }
    fx(
      s,
      player,
      ground === 'reed' ? 'splash' : ground === 'grove' ? 'heart' : ground === 'ash' ? 'shield' : 'star'
    )
  }
  return ' · ' + benefits[ground]
}
