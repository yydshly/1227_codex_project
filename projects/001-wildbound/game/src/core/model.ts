import type { ModeId, Realm } from '../data/types'
import type { Perk, Trait } from '../data/perks'
import type { Legacy, Chronicle } from './story'
import type { Family, Ancestor } from './family'
export type State = 'running' | 'choosing' | 'won' | 'lost'
export interface Command {
  jump?: boolean
  axis: number
  target?: number
  vertical: number
  gather: boolean
  sprint: boolean
  brake: boolean
}
export const idle = (): Command => ({ axis: 0, vertical: 0, gather: false, sprint: false, brake: false })
export type Cue =
  | 'pick'
  | 'join'
  | 'hurt'
  | 'warn'
  | 'rare'
  | 'dash'
  | 'call'
  | 'rest'
  | 'end'
  | 'start'
  | 'safe'
  | 'evolve'
  | 'care'
export type Notice = { text: string; cue: Cue; x: number; s: number; time: number }
export type Stop = { x: number; s: number; reason: string; type: string }
export type Trail = { x: number; s: number; y: number }
export type Expedition = {
  action?: boolean
  history?: Legacy
  family?: Family
  world: Realm
  mode: ModeId
  seed: number
  starter: string
  lineage: number
  memory?: Trail[]
  legacy?: string
  trait?: Trait
  challenge?: string
}
export type RecordRun = {
  action?: { wins: number; medals: number; best: number }
  story?: Chronicle
  kin?: Ancestor
  id: string
  created: number
  world: Realm
  starter: string
  mode: ModeId
  seed: number
  lineage: number
  win: boolean
  score: number
  duration: number
  length: number
  distance: number
  survived: number
  peak: number
  loss: number
  rescues: number
  count: Record<string, number>
  seen: string[]
  perks: Perk[]
  trail: Trail[]
  events: Stop[]
  challenge?: string
  bonus?: number
  foal: boolean
  reason: string
  pearls: number
  reward: number
  crossings: number
  born: number
}
