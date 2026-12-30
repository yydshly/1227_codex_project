import type { Run } from './run'
import type { Item } from './routes'
import type { Voice } from '../data/signatures'
import { clamp } from './math'
import { stormStrength, rainStrength } from '../view/climate'
import { species } from '../data'
import type { Notice } from './model'

export type ScoreEvent = { voice: Voice; rate: number; level: number; pan: number; delay: number }
export type ScoreState = {
  track: string
  danger: number
  storm: number
  weather: number
  voices: ScoreEvent[]
  quiet: boolean
  crossing: boolean
  urgency: number
}

export function mixLevels(m: ScoreState, size: number) {
  const herd = clamp(size / 75, 0, 1)
  const music =
    m.track === 'stalk'
      ? 0.78
      : m.track === 'return'
        ? 0.99
        : m.track === 'nest'
          ? 1.12
          : m.track === 'ford'
            ? 0.94
            : 0.83 + 0.16 * herd
  const ambient = (m.quiet ? 0.17 : m.danger > 0.42 ? 0.25 : 0.42) + 0.26 * Math.max(m.storm, m.weather)
  const footsteps = (0.41 + 0.45 * herd) * (m.quiet ? 0.2 : m.crossing ? 0.28 : 1)
  return { music, ambient, footsteps }
}
const adult: Record<string, [Voice, number]> = {
  gnu: ['gnu', 0.98],
  elephant: ['trumpet', 0.64],
  zebra: ['bleat', 0.72],
  gazelle: ['fawn', 0.87],
  buffalo: ['herd', 0.76],
  giraffe: ['breath', 0.7],
  deer: ['herd', 1.26],
  musk: ['herd', 0.82],
  fox: ['howl', 1.54],
  hare: ['huff', 1.6],
  elk: ['herd', 0.96],
  owl: ['coo', 1.08],
  whale: ['echo', 0.71],
  dolphin: ['whistle', 1.13],
  sail: ['splash', 0.88],
  sardine: ['trill', 1.4],
  orca: ['echo', 1.05],
  crane: ['trumpet', 1.38],
  goose: ['trumpet', 1.77],
  swan: ['trumpet', 1.13],
  swallow: ['chirp', 1.27],
  trike: ['growl', 0.62],
  anky: ['gnu', 0.64],
  galli: ['hawk', 0.76],
  para: ['whale', 1.31],
  brachio: ['whale', 0.78],
  lion: ['roar', 0.93],
  hyena: ['growl', 1.31],
  croc: ['splash', 0.81],
  bear: ['growl', 0.82],
  wolf: ['howl', 1],
  shark: ['rush', 0.89],
  eagle: ['hawk', 0.87],
  falcon: ['hawk', 1.07],
  raptor: ['rex', 1.25],
  rex: ['rex', 0.82],
}
const young: Record<string, [Voice, number]> = {
  elephant: ['trumpet', 1.29],
  fox: ['howl', 1.89],
  zebra: ['bleat', 1.21],
  gazelle: ['fawn', 1.32],
  whale: ['echo', 1.31],
  sardine: ['trill', 1.72],
  para: ['whistle', 0.88],
  savanna: ['bleat', 1.07],
  tundra: ['fawn', 1.16],
  ocean: ['whistle', 1.2],
  sky: ['chirp', 1.14],
  ancient: ['coo', 1.29],
}
export const callOf = (type: string, world: string, calf = false): [Voice, number] => {
  if (calf) return young[type] ?? young[world]
  return (
    adult[type] ??
    (world === 'sky' || type === 'egret' || type === 'ptarmigan'
      ? ['chirp', 0.85]
      : world === 'ocean'
        ? ['rush', 1.1]
        : ['huff', 0.96])
  )
}

// A soft contact call differs from the projected call used to locate a lost calf.
const contact: Record<string, [Voice, number]> = {
  gnu: ['herd', 1.64],
  zebra: ['huff', 1.49],
  elephant: ['gnu', 1.42],
  gazelle: ['herd', 1.87],
  deer: ['herd', 1.68],
  musk: ['gnu', 1.34],
  fox: ['coo', 1.6],
  hare: ['breath', 1.91],
  whale: ['whale', 1.31],
  dolphin: ['trill', 1.67],
  sardine: ['splash', 1.64],
  sail: ['rush', 1.89],
  crane: ['coo', 1.29],
  goose: ['coo', 1.53],
  swan: ['coo', 1.22],
  swallow: ['chirp', 0.89],
  trike: ['gnu', 1.08],
  para: ['echo', 1.52],
  anky: ['herd', 1.15],
  galli: ['chirp', 0.89],
}
// All timings use the simulation clock. Changing device frame rate does not
// change the warning distance, or repeat a call when a pause is dismissed.
export class Conductor {
  private previous?: Run
  private heard = new WeakSet<Item>()
  private messages = new WeakSet<Notice>()
  private nextFlurry = 0
  private nextAmbient = 5
  private nextAlarm = 0
  private nextReply = 0
  private nextStep = 0
  private nextHeart = 0
  private nextJoin = 0
  private nextWind = 0
  private lastCross = false
  private finished = false
  private waiting = false
  private lastCare = false
  private rescued = false
  private lastStorm = 0
  private relief = 0
  private lastHit = 0
  private attack?: object
  private takeoff = false
  private stunned = false
  private encounter?: object
  private turn = 0
  private quietUntil = 0
  private pursuitUntil = 0
  sample(r: Run): ScoreState {
    const t = r.elapsed,
      w = r.world.id,
      run = r.state === 'running'
    const hits: ScoreEvent[] = []
    const pan = (x: number) => clamp((x - r.x) / 7, -0.94, 0.94)
    function add(voice: Voice, level: number, where = 0, rate = 1, delay = 0) {
      const event = { voice, rate, level, pan: clamp(where, -1, 1), delay }
      const same = hits.findIndex((hit) => hit.voice === voice && Math.abs(hit.delay - delay) < 0.08)
      if (same === -1) hits.push(event)
      else if (hits[same].level < level) hits[same] = event
    }
    function animal(id: string, level: number, where: number, child = false, delay = 0) {
      const [voice, rate] = callOf(id, w, child)
      add(voice, level, where, rate, delay)
    }
    const reply = (level: number, delay = 0, tone = 1) => {
      const id = r.config.starter
      const [voice, rate] = contact[id] ?? callOf(id, w, true)
      add(voice, level, pan(r.group.find((a) => a.id === 1)?.x ?? r.x), clamp(rate * tone, 0.5, 2), delay)
    }
    const weather = rainStrength(r),
      storm = stormStrength(r)
    if (this.previous !== r) {
      Object.assign(this, new Conductor())
      this.previous = r
      this.messages = new WeakSet(r.notices.filter((a) => t - a.time > 0.45))
      this.nextAmbient = t + 6
      this.lastStorm = storm
      if (t < 1 && r.foal) {
        animal(r.config.starter, 0.32, -0.12, false, 0.28)
        reply(0.29, 1.63, 1.08)
      }
    }
    const scene = r.story?.pending
    if (scene && r.story && scene !== this.encounter) {
      this.encounter = scene
      if (scene.kind === 'danger') {
        animal(r.world.animals.find((a) => a.role === 'hunter')!.id, 0.37, 0.67)
        animal(r.story.mentor.type, 0.31, -0.58, false, 1.15)
      } else if (scene.kind === 'memory') {
        animal(r.story.mentor.type, 0.17, (r.story.trace?.side ?? 1) * 0.75)
        if (r.foal) reply(0.2, 1.65, 0.8)
      } else if (scene.kind === 'share' || scene.kind === 'learn') {
        animal(r.story.mentor.type, 0.31, -0.52)
        if (r.foal) reply(0.24, 1.24)
      } else if (r.foal) reply(0.29, 0.42, 0.82)
    }
    const won = r.state === 'won'
    if (!run) {
      if (!this.finished && won) {
        this.finished = true
        if (r.foal) {
          animal(r.config.starter, 0.28, -0.3, false, 0.75)
          reply(0.33, 2.15, 0.92)
          if (!r.planes) add('breath', 0.16, 0, 1.12, 3.21)
        }
      }
      return {
        track: won
          ? 'return'
          : scene?.kind === 'danger'
            ? 'stalk'
            : scene?.kind === 'home' || scene?.kind === 'memory'
              ? 'starlight'
              : '',
        weather,
        storm,
        danger: 0,
        voices: hits,
        quiet: false,
        crossing: false,
        urgency: 0,
      }
    }
    const action = r.action,
      field = action?.arena,
      attack = action?.rush ?? field?.foe
    const launching = !!action?.jump || !!field?.dash
    if (launching !== this.takeoff) {
      if (launching) add(r.planes ? 'rush' : 'wings', 0.22, 0, 1.8)
      else if (!field) add(r.river ? 'splash' : 'huff', 0.23, 0, 0.94)
      this.takeoff = launching
    }
    if (attack !== this.attack && attack && action) {
      const direction = 'side' in attack ? attack.side * 0.77 : clamp(attack.x / 9, -0.86, 0.86)
      animal(action.hunter, 0.45, direction)
      add('pulse', 0.34, 0, 1.3)
    }
    this.attack = attack
    if (field) {
      const stopped = !!field.foe?.stun
      if (!this.stunned && stopped) {
        add(r.planes ? 'rush' : 'crack', 0.42, 0, 1.6)
        reply(0.27, 0.25)
      }
      this.stunned = stopped
      const chase = field.kind === 'defend' || field.time < 3
      return {
        track: chase ? 'stalk' : 'ford',
        weather: 0,
        storm: 0,
        danger: chase ? 0.95 : 0,
        voices: hits,
        quiet: false,
        crossing: false,
        urgency: chase ? 1 : 0,
      }
    }
    const lost = !!r.stray,
      crossing = !!r.river
    let threat: Item | undefined,
      dist = 100,
      danger = 0
    for (const a of r.active) {
      if (a.used || (a.kind !== 'hunter' && a.kind !== 'ambush')) continue
      const forward = a.s - r.s
      if (forward < -2 || forward > 34) continue
      const distance = Math.hypot(forward, (a.x - r.x) * 1.44, (a.y * 3.4 - r.y) * 1.8)
      if (distance < dist) {
        dist = distance
        threat = a
      }
    }
    if (threat) {
      danger = clamp((32 - dist) * 0.051, 0, 1)
      if (!lost && t >= this.nextFlurry && dist < 32 && !this.heard.has(threat)) {
        this.heard.add(threat)
        this.nextFlurry = t + 3.6
        add(w === 'ocean' ? 'rush' : 'wings', 0.24, pan(threat.x), w === 'ocean' ? 1.12 : 1.38)
        animal(threat.type, 0.24 + danger * 0.17, pan(threat.x), false, 0.24)
      }
    }
    const urgent = lost || r.water < 20 || r.hot > 0.25 || r.heat > 0.29
    if (lost) {
      if (!this.waiting || t > this.nextReply) {
        const m = r.stray!
        const [voice, rate] = callOf(m.type, w, m.id === 1)
        add(voice, 0.47, pan(m.x), rate * (this.waiting ? 1 + 0.07 * Math.cos(t * 1.7) : 1))
        this.nextReply = t + clamp(r.remaining * 0.32, 1.56, 3.17)
      }
    }
    this.waiting = lost
    if (!this.rescued && r.reunionTime > 0) {
      this.relief = t + 6.5
      this.quietUntil = t + 1.48
      reply(0.37, 1.12, 1.05)
      if (!r.planes) add('breath', 0.13, 0.13, 0.98, 2.12)
    }
    this.rescued = r.reunionTime > 0
    if (!this.lastCare && r.careTime > 0) {
      reply(0.26, 0.28, r.care % 2 ? 0.93 : 1.11)
      if (!r.planes) add('huff', 0.13, -0.13, 1.22, 1.3)
      this.quietUntil = t + 1.42
    }
    this.lastCare = r.careTime > 0
    for (const n of r.notices) {
      if (this.messages.has(n)) continue
      this.messages.add(n)
      if (t - n.time > 0.55) continue
      if (n.cue === 'call') {
        animal(r.config.starter, 0.46, 0)
        if (!lost && r.foal && !this.rescued) reply(0.31, 1.08)
      }
      if (n.cue === 'join' && t >= this.nextJoin && !urgent) {
        const id = r.world.animals.find((a) => n.text.startsWith(a.name))?.id
        if (id && species[id]) {
          animal(id, 0.24, pan(n.x))
          this.nextJoin = t + 4.65
        }
      }
      if (n.cue === 'hurt') this.lastHit = t + 2.6
    }
    const urgency = Math.max(
      action?.rush ? 1 : 0,
      danger,
      urgent ? 1 : 0,
      this.lastHit > t ? 0.74 : 0,
      storm * 0.64
    )
    if (urgency > 0.55 && t >= this.nextHeart) {
      add('pulse', 0.3 + urgency * 0.11, 0, 0.87 + urgency * 0.37)
      this.nextHeart = t + 2.32
    }
    if (crossing && !this.lastCross) {
      add(
        ({ savanna: 'splash', ancient: 'crack', ocean: 'rush', tundra: 'crack', sky: 'wings' } as const)[w],
        0.32,
        pan(r.river!.lane)
      )
    }
    this.lastCross = crossing
    if (t > this.nextStep) {
      if (crossing && !r.planes && w !== 'tundra') add('rush', 0.22, pan(r.river!.lane), 1.18)
      else if (w === 'sky') add('wings', 0.14 + r.group.length * 0.0007, 0.19, 1.16)
      else if (w === 'ocean' && r.sprint) add('rush', 0.19, -0.18, 1.24)
      this.nextStep = t + (crossing ? 2.6 : w === 'sky' ? 4.5 : 1.6)
    }
    if (w === 'tundra' && r.heat > 0.27 && t > this.nextAlarm) {
      add('crack', 0.41, 0, 1.48)
      this.nextAlarm = t + 3.4
    }
    if (storm > 0.38 && this.lastStorm <= 0.38) add(w === 'ocean' ? 'rush' : 'crack', 0.3, -0.46, 0.7)
    this.lastStorm = storm
    if (t > this.nextWind && Math.max(storm, weather) > 0.27 && !lost) {
      add(weather > 0.13 ? 'rain' : w === 'ocean' ? 'rush' : 'wings', 0.27 * Math.max(storm, weather), 0, 0.8)
      this.nextWind = t + 4.4
    }
    if (
      !r.story?.farewellTime &&
      !r.story?.echoTime &&
      t >= this.nextAmbient &&
      urgency < 0.16 &&
      !crossing &&
      r.reunionTime <= 0
    ) {
      this.turn++
      const cue: Voice =
        w === 'ocean'
          ? 'echo'
          : r.night > 0.44
            ? w === 'tundra'
              ? 'howl'
              : 'coo'
            : w === 'ancient'
              ? 'herd'
              : 'birds'
      add(cue, 0.15, this.turn % 2 ? 0.72 : -0.56, 0.89 + 0.045 * (this.turn % 5))
      this.nextAmbient = t + 12 + 3 * (this.turn % 4)
    }
    if (!crossing && !lost && urgency > 0.47) this.pursuitUntil = t + 1.24
    const quiet = lost || this.quietUntil > t || !!r.story?.farewellTime || !!r.story?.echoTime
    const track = quiet
      ? ''
      : this.relief > t
        ? 'nest'
        : crossing
          ? 'ford'
          : t < this.pursuitUntil
            ? 'stalk'
            : r.night > 0.51
              ? 'starlight'
              : 'walk-' + w
    return { track, storm, weather, danger, voices: hits, quiet, crossing, urgency }
  }
}
