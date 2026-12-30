import { worlds, realm, starters } from '../data'
import { modes } from '../data/types'
import { traits, type Perk } from '../data/perks'
import { Run, STEP } from './run'
import { idle, type Expedition, type Command } from './model'
import { isDay } from './challenge'
import { validLegacy } from './story'
import { validFamily } from './family'

export const CHECKPOINT = 'wildbound:checkpoint:1'
type Movement = [tick: number, axis: number, vertical: number, buttons: number, target?: number]
type Decision = [tick: number, event: 'call' | 'care' | 'story0' | 'story1' | Perk]
type Snapshot = {
  version: 1
  config: Expedition
  ticks: number
  metres: number
  size: number
  movement: Movement[]
  decisions: Decision[]
}
function ensure(ok: unknown) {
  if (!ok) throw Error('无法恢复中断的旅程')
}
const limit = (value: number, max: number) => Number.isFinite(value) && Math.abs(value) <= max
const validTick = (t: number) => Number.isInteger(t) && t >= 0 && t <= 80000
const MAX_LENGTH = 850000

// Persist only changed controls and discrete actions. Replaying the fixed steps
// restores the shared item references, random stream, perk offers and herd motion.
export class Journey {
  readonly r: Run
  ticks = 0
  private movement: Movement[] = []
  private decisions: Decision[] = []
  private savedAt = 0
  constructor(config: Expedition) {
    this.r = new Run(config)
  }
  get due() {
    return this.ticks - this.savedAt >= 480
  }
  step(cmd: Command) {
    if (this.r.state !== 'running') return
    const { axis, vertical, target } = cmd
    const buttons =
      Number(cmd.gather) +
      2 * Number(cmd.sprint) +
      4 * Number(cmd.brake) +
      8 * Number(!!cmd.jump && !!this.r.action)
    const previous = this.movement[this.movement.length - 1]
    if (
      !previous ||
      previous[1] !== axis ||
      previous[2] !== vertical ||
      previous[3] !== buttons ||
      previous[4] !== target
    ) {
      const row: Movement = [this.ticks, axis, vertical, buttons]
      if (target !== undefined) row.push(target)
      this.movement.push(row)
    }
    this.r.step(STEP, cmd)
    this.ticks++
  }
  comfort() {
    if (!this.r.comfort()) return false
    this.decisions.push([this.ticks, 'care'])
    return true
  }
  call() {
    if (this.r.state !== 'running' || this.r.cooldown || this.r.action?.arena) return
    this.decisions.push([this.ticks, 'call'])
    this.r.call()
  }
  decide(index: number) {
    if (!this.r.story?.select(this.r, index)) return false
    this.decisions.push([this.ticks, index === 0 ? 'story0' : 'story1'])
    return true
  }
  choose(perk: Perk) {
    if (this.r.state !== 'choosing' || !this.r.choices.includes(perk)) return
    this.decisions.push([this.ticks, perk])
    this.r.choose(perk)
  }
  snapshot() {
    const { r, ticks, movement, decisions } = this
    this.savedAt = ticks
    if (!ticks || r.state === 'won' || r.state === 'lost') return ''
    const state: Snapshot = {
      version: 1,
      config: r.config,
      ticks,
      metres: r.s,
      size: r.group.length,
      movement,
      decisions,
    }
    const raw = JSON.stringify(state)
    ensure(validTick(ticks) && raw.length <= MAX_LENGTH)
    return raw
  }
  static resume(raw: string) {
    ensure(raw.length <= MAX_LENGTH)
    const data: Snapshot = JSON.parse(raw)
    const { config: c, ticks, movement: controls, decisions: events } = data
    ensure(data.version === 1 && validTick(ticks) && ticks > 0)
    ensure(
      Array.isArray(controls) &&
        controls.length > 0 &&
        controls.length <= ticks &&
        Array.isArray(events) &&
        events.length <= 2048
    )
    ensure(worlds.some((w) => w.id === c.world) && modes.some((m) => m.id === c.mode))
    ensure(
      Number.isInteger(c.seed) &&
        c.seed >= 0 &&
        c.seed <= 0xffffffff &&
        Number.isInteger(c.lineage) &&
        c.lineage > 0
    )
    const w = realm(c.world)
    ensure(starters(w).some((a) => a.id === c.starter))
    if (c.action !== undefined) ensure(typeof c.action === 'boolean')
    if (c.history !== undefined)
      ensure(
        c.challenge === undefined &&
          !!c.family &&
          validLegacy(c.history, c.world) &&
          c.family.generation === c.lineage
      )
    if (c.family !== undefined) ensure(!c.challenge && validFamily(c.family, c.world, c.starter))
    if (c.legacy !== undefined)
      ensure(w.animals.some((a) => a.id === c.legacy && !['hunter', 'ambush'].includes(a.role)))
    if (c.trait !== undefined) ensure(w.id === 'ancient' && traits.includes(c.trait))
    if (c.challenge !== undefined) ensure(c.challenge === 'shared' || isDay(c.challenge))
    if (c.memory !== undefined)
      ensure(
        Array.isArray(c.memory) &&
          c.memory.length <= 500 &&
          c.memory.every((t) => limit(t.x, 20) && limit(t.s, 3200) && limit(t.y, 5))
      )
    const journey = new Journey(c),
      r = journey.r
    const cmd = idle()
    let i = 0,
      j = 0
    for (let n = 0; n <= ticks; n++) {
      while (j < events.length && events[j][0] === n) {
        const action = events[j++][1]
        if (action === 'story0' || action === 'story1')
          ensure(r.story?.select(r, action === 'story0' ? 0 : 1))
        else if (action === 'care') ensure(r.comfort())
        else if (action === 'call') {
          ensure(r.state === 'running' && !r.cooldown && !r.action?.arena)
          r.call()
        } else {
          ensure(r.state === 'choosing' && r.choices.includes(action))
          r.choose(action)
        }
      }
      if (n === ticks) break
      ensure(r.state === 'running')
      if (i < controls.length && controls[i][0] === n) {
        const [, axis, vertical, bits, target] = controls[i++]
        ensure(
          limit(axis, 1) &&
            limit(vertical, 1) &&
            Number.isInteger(bits) &&
            bits >= 0 &&
            bits <= (c.action ? 15 : 7)
        )
        ensure(target === undefined || limit(target, 16))
        cmd.axis = axis
        cmd.vertical = vertical
        cmd.target = target
        cmd.gather = !!(bits & 1)
        cmd.sprint = !!(bits & 2)
        cmd.brake = !!(bits & 4)
        cmd.jump = !!(bits & 8)
      }
      r.step(STEP, cmd)
    }
    ensure(i === controls.length && j === events.length && (r.state === 'running' || r.state === 'choosing'))
    ensure(
      Number.isFinite(data.metres) && Math.abs(data.metres - r.s) < 0.002 && data.size === r.group.length
    )
    journey.ticks = journey.savedAt = ticks
    journey.movement = controls
    journey.decisions = events
    return journey
  }
}
