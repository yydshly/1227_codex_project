import type { ModeId, World } from '../data/types'
import { modeOf } from '../data/types'
import { random, shuffle } from './math'
export const EDGE = 13
export type Kind =
  'supply' | 'food' | 'ally' | 'rock' | 'fire' | 'cover' | 'hunter' | 'ambush' | 'rare' | 'flow'
export type Item = {
  i: number
  kind: Kind
  pasture?: Item
  prey?: Item
  stock?: number
  vx?: number
  x: number
  s: number
  y: number
  w: number
  r: number
  type: string
  count: number
  used: boolean
  wind: number
  active: number
  originX: number
  originS: number
}
export interface Crossing {
  from: number
  to: number
  lane: number
  wind: number
  deep: number
}
export interface Fork {
  s: number
  safe: number
  type: string
  chosen?: 'risk' | 'safe'
}
export interface Route {
  forks: Fork[]
  length: number
  items: Item[]
  rivers: Crossing[]
  rest: number[]
  weather: [number, number][]
}
export function route(w: World, mode: ModeId, seed: number): Route {
  const length = modeOf(mode).length,
    quick = mode === 'quick',
    wild = mode === 'wild'
  const rand = random(seed),
    picks = <T>(a: T[]) => a[Math.floor(rand() * a.length)]
  const side = () => (rand() > 0.5 ? 1 : -1)
  const lanes = [-10, -5, 0, 5, 10],
    items: Item[] = [],
    rivers: Crossing[] = []
  const allies = w.animals.filter((a) => a.role !== 'ambush' && a.role !== 'hunter')
  const foes = w.animals.filter((a) => a.role === 'hunter'),
    ambush = w.animals.find((a) => a.role === 'ambush')!
  const add = (kind: Kind, s: number, x: number, r: number, type = '', count = 0, y = 0, wind = 0) => {
    const it: Item = {
      i: items.length,
      kind,
      x,
      s,
      y,
      w: r,
      r,
      type,
      count,
      used: false,
      wind,
      active: 0,
      originX: x,
      originS: s,
    }
    items.push(it)
    return it
  }
  const rest = (quick ? [0.32, 0.64] : [0.2, 0.4, 0.6, 0.8]).map((t) => t * length)
  const weather: [number, number][] = (
    quick ? [0.37, 0.71] : wild ? [0.125, 0.34, 0.49, 0.74, 0.85] : [0.125, 0.34, 0.74]
  ).map((t) => [t * length, t * length + (quick ? 57 : 89)])
  const airborne = w.id === 'sky' || w.id === 'ocean'
  for (const f of quick ? [0.23, 0.84] : wild ? [0.07, 0.26, 0.43, 0.65, 0.9] : [0.265, 0.48, 0.69, 0.9]) {
    const from = length * f,
      len = quick ? 35 : 48,
      lane = side() * (5 + Math.floor(rand() * 4))
    const deep = airborne ? side() : 0
    rivers.push({ from, to: from + len, lane, wind: side(), deep })
    for (let j = 0; j < (wild ? 5 : 3); j++) {
      const x = ((j % 3) - 1) * 8 + rand() * 3 - 1.5
      add(
        'ambush',
        from + len * (0.22 + j * (wild ? 0.15 : 0.26)),
        Math.abs(x - lane) < 5 ? -lane : x,
        2.45,
        ambush.id,
        0,
        airborne ? -deep : 0
      )
    }
    add('rare', from + len * 0.43, -lane, 2.4, '', 0, -deep)
    add('supply', from + len + 9, lane, 3.1, '', 0, deep)
  }
  const forks: Fork[] = (quick ? [0.55] : wild ? [0.18, 0.385, 0.56, 0.79] : [0.17, 0.378, 0.57, 0.79])
    .map((t) => ({
      s: length * t,
      safe: side(),
      type: picks(allies).id,
    }))
    .filter((f) => !rivers.some((r) => f.s >= r.from - 15 && f.s <= r.to + 19))
  // Every run starts with readable affordances before procedural encounters.
  add('ally', 18, 0, 3.6, allies[1].id, 4)
  add('food', 37, 3.5, 3.2)
  add('supply', 55, -3.5, 3.4)
  add('rock', 72, -6, 2.6)
  add('ally', 74, 5, 3.3, allies[2].id, 3)
  add('hunter', 97, -10, 2.1, foes[0].id)
  // These groups feed before the player's arrival. A call can save them, drawing the predator.
  const hunts = (quick ? [0.46] : wild ? [0.225, 0.462, 0.696] : [0.093, 0.636]).map((t) => t * length)
  for (const s of hunts) {
    const dir = side(),
      y = airborne ? side() : 0
    const pasture = add('food', s, dir * 4, 3.5, '', 0, y)
    const prey = add('ally', s + 1, dir * 12, 3.45, picks(allies).id, 5, y)
    const hunter = add('hunter', s + 8, dir * -5, 2.3, picks(foes).id, 0, y)
    prey.pasture = pasture
    hunter.prey = prey
  }
  let lastSupply = 55,
    lastAlly = 74,
    lastFood = 37,
    lastAttack = 97,
    lastRare = 0
  for (let s = 114; s < length - 25; s += Math.floor(rand() * 8) + 17) {
    if (
      hunts.some((h) => Math.abs(h - s) < 21) ||
      forks.some((f) => Math.abs(f.s - s) < 27) ||
      rivers.some((r) => s > r.from - 16 && s < r.to + 20) ||
      rest.some((x) => Math.abs(s - x) < 10)
    )
      continue
    const [a, b, c, d, e] = shuffle(rand, lanes)
    const climate = weather.some(([start, end]) => s > start - 8 && s < end)
    const level = airborne && rand() < 0.38 ? side() : 0
    if (s - lastSupply > (wild ? 94 : 70) || rand() < 0.12) {
      add('supply', s, a, 3.45, '', 0, level)
      lastSupply = s
    } else if (s - lastAlly > 49 || rand() < 0.34) {
      add('ally', s, a, 3.35, picks(allies).id, 3 + Math.floor(rand() * 5), level)
      lastAlly = s
    } else if (s - lastFood > 55 || rand() < 0.45) {
      add('food', s, a, 3.15, '', 0, level)
      lastFood = s
    } else {
      add('flow', s, a, 3.7, '', 0, level, side())
    }
    if (climate) add('cover', s, b, 3.9)
    else if (s - lastRare > 120 && rand() < 0.47) {
      add('rare', s, b, 2.6, '', 0, level)
      lastRare = s
    } else if (rand() < 0.33) {
      add('ally', s, b, 3.3, picks(allies).id, 2 + Math.floor(rand() * 6))
      lastAlly = s
    }
    if (rand() < (wild ? 0.82 : 0.62))
      add('rock', s + 1, c, 1.75 + rand() * 0.92, '', 0, airborne ? side() : 0)
    if (s - lastAttack > (wild ? 48 : 68) && rand() < 0.72) {
      add('hunter', s + 2, e, 2, picks(foes).id, 0, level)
      lastAttack = s
    } else if (rand() < 0.49) {
      add('fire', s + 1, d, 2.25, '', 0, level)
      if (rand() < 0.46) add('fire', s + 1, e, 2.25, '', 0, level)
    }
  }
  items.sort((a, b) => a.s - b.s)
  return { length, items, rivers, rest, weather, forks }
}
