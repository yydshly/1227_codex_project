import { durations, type Crossing } from '../free/crossing'
import { asset } from './assets'
import type { Profile } from './save'
import type { Realm } from '../data/types'
import { clamp } from '../core/math'
import type { Cue } from '../core/model'
import type { Savanna } from '../free/model'
import type { Run } from '../core/run'
import { Conductor, mixLevels, type ScoreEvent } from '../core/score'
import { narration, type Line } from '../data/narration'
import { signatures } from '../data/signatures'
const effects: Record<Cue | 'click', [number, number, number, number]> = {
  click: [550, 270, 0.064, 0.09],
  care: [516, 674, 0.32, 0.036],
  dash: [100, 470, 0.33, 0.049],
  warn: [330, 191, 0.36, 0.084],
  safe: [540, 830, 0.28, 0.045],
  evolve: [225, 880, 0.65, 0.052],
  pick: [620, 1140, 0.14, 0.051],
  join: [435, 769, 0.18, 0.064],
  call: [920, 515, 0.39, 0.046],
  rare: [1111, 2160, 0.44, 0.04],
  hurt: [158, 44, 0.32, 0.15],
  rest: [345, 682, 0.73, 0.046],
  end: [310, 457, 0.83, 0.049],
  start: [217, 450, 0.34, 0.041],
}

type Channel = 'music' | 'nature' | 'action'
type Stem = {
  name: string
  level: GainNode
  player?: AudioBufferSourceNode
  started?: number
  gain: number
  speed: number
}
export class Soundscape {
  ctx?: AudioContext
  master?: GainNode
  output?: DynamicsCompressorNode
  private channels?: Record<Channel, GainNode>
  private buffers = new Map<string, Promise<AudioBuffer | undefined>>()
  private stems = new Map<string, Stem>()
  private director = new Conductor()
  private epoch = 0
  private previous?: Run
  private current?: Run
  private chapter: Realm
  private finishTime = 0
  private active = new Set<AudioBufferSourceNode>()
  private lastSample = -1
  private scorePosition = new Map<string, number>()
  constructor(public profile: Profile) {
    this.chapter = profile.world
  }
  private preload(name: string) {
    const c = this.ctx!
    let pending = this.buffers.get(name)
    if (!pending) {
      const path = asset('audio/' + name + '.mp3')
      pending = fetch(path)
        .then((r) => {
          if (!r.ok) throw Error('Audio asset unavailable')
          return r.arrayBuffer()
        })
        .then((data) => c.decodeAudioData(data))
        .catch(() => {
          this.buffers.delete(name)
          return undefined
        })
      this.buffers.set(name, pending)
      // When visiting multiple worlds, release decoded audio from old chapters.
      if (this.buffers.size > 13)
        for (const key of this.buffers.keys()) {
          if (
            [
              'theme',
              'crossing',
              'shallows',
              'narrator',
              'stalk',
              'nest',
              'return',
              'hooves',
              'ford',
              'fieldcalls',
              'starlight',
              this.chapter,
              'walk-' + this.chapter,
            ].includes(key)
          )
            continue
          this.buffers.delete(key)
        }
    }
    return pending
  }
  private set(param: AudioParam, target: number, fade = 0.13) {
    const time = this.ctx!.currentTime
    param.cancelScheduledValues(time)
    param.setTargetAtTime(target, time, fade)
  }
  unlock() {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext())
      const master = (this.master = c.createGain())
      const limiter = (this.output = c.createDynamicsCompressor())
      limiter.threshold.value = -8
      limiter.knee.value = 9
      limiter.ratio.value = 7
      limiter.attack.value = 0.005
      limiter.release.value = 0.24
      master.connect(limiter).connect(c.destination)
      const make = () => {
        const bus = c.createGain()
        bus.connect(master)
        return bus
      }
      this.channels = { music: make(), nature: make(), action: make() }
      this.preload('fieldcalls')
      if (this.profile.narration) this.preload('narrator')
      this.sync()
      if (!this.current) this.menu()
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }
  setWorld(id: Realm) {
    this.chapter = id
    if (!this.ctx) return
    if (this.current) return
    if (this.previous?.world.id !== id || this.ctx.currentTime >= this.finishTime) this.menu()
    this.preload('walk-' + id)
  }
  private stem(slot: string, name: string, bus: Channel, volume: number, speed = 1, fade = 0.35) {
    const c = this.ctx
    if (!c || !this.channels) return
    let track = this.stems.get(slot)
    if (track?.name !== name) {
      if (track) {
        if (
          track.player &&
          track.player.buffer &&
          (track.name === 'starlight' || track.name.startsWith('walk-'))
        ) {
          this.scorePosition.set(
            track.name,
            (c.currentTime - (track.started ?? c.currentTime)) % track.player.buffer.duration
          )
        }
        this.set(track.level.gain, 0, fade)
        track.player?.stop(c.currentTime + fade * 5 + 0.04)
        this.stems.delete(slot)
      }
      if (!name) return
      const level = c.createGain()
      level.gain.value = 0
      level.connect(this.channels[bus])
      const stem: Stem = { name, level, gain: volume, speed }
      track = stem
      this.stems.set(slot, stem)
      this.preload(name).then((buf) => {
        if (!buf || this.stems.get(slot) !== stem) {
          if (this.stems.get(slot) === stem) this.stems.delete(slot)
          level.disconnect()
          return
        }
        const a = (stem.player = c.createBufferSource())
        a.buffer = buf
        a.playbackRate.value = stem.speed
        a.loop = name !== 'return' && name !== 'nest'
        a.connect(level)
        this.set(level.gain, stem.gain, fade)
        a.onended = () => {
          a.disconnect()
          level.disconnect()
          if (this.stems.get(slot) !== stem) return
          if (name === 'return' && !this.current) {
            this.stems.delete(slot)
            this.menu()
          }
        }
        const position = this.scorePosition.get(name) ?? 0
        stem.started = c.currentTime - position
        a.start(0, position)
      })
      return
    }
    if (track && Math.abs(track.gain - volume) > 0.004) {
      track.gain = volume
      if (track.player) this.set(track.level.gain, volume, fade)
    }
    if (track && Math.abs(track.speed - speed) > 0.035) {
      track.speed = speed
      if (track.player) this.set(track.player.playbackRate, speed, 0.12)
    }
  }
  private menu() {
    this.stem('current', '', 'nature', 0)
    this.finishTime = 0
    this.stem('score', 'theme', 'music', 0.7, 1, 0.6)
    this.stem('ambient', this.chapter, 'nature', 0.44)
    this.stem('steps', '', 'action', 0)
  }
  private clearSpots() {
    this.epoch++
    for (const source of this.active) source.stop()
    this.active.clear()
  }
  sync() {
    if (!this.ctx || !this.channels) return
    const p = this.profile
    const mute = p.muted || document.hidden
    if (mute) this.clearSpots()
    this.set(this.master!.gain, mute ? 0 : 1, 0.014)
    this.narrate(this.current)
    this.mix()
  }
  private reading?: { source: AudioBufferSourceNode; level: GainNode }
  private line?: Line | Crossing
  private take = 0
  private mix() {
    if (!this.channels) return
    const p = this.profile,
      soft = !!this.reading,
      fade = soft ? 0.038 : 0.18
    this.set(this.channels.music.gain, (p.music / 100) * (soft ? 0.34 : 1), fade)
    this.set(this.channels.nature.gain, (p.effects / 100) * (soft ? 0.56 : 1), fade)
    this.set(this.channels.action.gain, (p.effects / 100) * (soft ? 0.46 : 1), fade)
  }
  private narrate(r?: Run, free?: Savanna, film?: Crossing) {
    const c = this.ctx
    const line =
      this.profile.narration && !this.profile.muted && !document.hidden
        ? (film ?? free?.voice?.line ?? r?.story?.line)
        : undefined
    if (!c || line === this.line) return
    const take = ++this.take
    this.line = line
    if (this.reading) {
      this.set(this.reading.level.gain, 0, 0.008)
      this.reading.source.stop(c.currentTime + 0.04)
      this.reading = undefined
      this.mix()
    }
    if (!line) return
    this.preload(typeof line === 'string' ? 'narrator' : 'crossing').then((buffer) => {
      if (!buffer || take !== this.take) return
      const [at, duration] =
        typeof line === 'string' ? narration[line] : [line.line * 7, durations[line.line]]
      const elapsed = film
        ? film.elapsed
        : free?.voice
          ? free.t - free.voice.at
          : duration + 0.2 - (r?.story?.captionTime ?? 0)
      const skip = elapsed > 0.22 ? elapsed : 0
      if (skip > duration - 0.25) return
      const source = c.createBufferSource(),
        level = c.createGain(),
        t = c.currentTime
      source.buffer = buffer
      source.connect(level).connect(this.master!)
      level.gain.value = 0
      level.gain.linearRampToValueAtTime(1, t + 0.018)
      level.gain.setValueAtTime(1, t + duration - skip - 0.035)
      level.gain.linearRampToValueAtTime(0, t + duration - skip)
      this.reading = { source, level }
      this.mix()
      source.onended = () => {
        source.disconnect()
        level.disconnect()
        if (this.reading?.source === source) {
          this.reading = undefined
          this.mix()
        }
      }
      source.start(t, at + skip, duration - skip)
    })
  }
  private voice({ voice, rate, level, pan, delay }: ScoreEvent) {
    const c = this.ctx!,
      epoch = this.epoch
    if (document.hidden || this.profile.muted || !this.profile.effects) return
    this.preload('fieldcalls').then((buf) => {
      if (!buf || epoch !== this.epoch || this.active.size >= 12) return
      const a = c.createBufferSource()
      const [at, length] = signatures[voice]
      a.buffer = buf
      a.playbackRate.value = rate
      const gain = c.createGain(),
        panNode = c.createStereoPanner()
      panNode.pan.value = pan
      gain.gain.value = level
      a.connect(gain).connect(panNode).connect(this.channels!.action)
      this.active.add(a)
      a.onended = () => {
        this.active.delete(a)
        a.disconnect()
        gain.disconnect()
        panNode.disconnect()
      }
      a.start(c.currentTime + delay, at, length)
    })
  }
  move(r: Run | undefined) {
    this.activeRange = undefined
    this.current = r
    const c = this.ctx
    if (!c) return
    if (this.previous !== r) this.narrate()
    this.narrate(r)
    if (!r) {
      this.lastSample = -1
      this.clearSpots()
      this.stem('steps', '', 'action', 0, 1, 0.09)
      if (c.currentTime >= this.finishTime) this.menu()
      return
    }
    if (this.previous !== r) {
      this.clearSpots()
      this.finishTime = 0
      this.previous = r
      this.scorePosition.clear()
      this.lastSample = -1
      this.chapter = r.world.id
      for (const clip of ['stalk', 'nest', 'ford', 'starlight', 'return']) this.preload(clip)
    }
    if (r.state === 'running' && r.elapsed - this.lastSample < 0.045) return
    if (r.state !== 'running' && this.lastSample === r.elapsed && this.finishTime) return
    this.lastSample = r.elapsed
    const m = this.director.sample(r)
    for (const hit of m.voices) this.voice(hit)
    if (r.state === 'won') this.finishTime = c.currentTime + 12.95
    const { music: volume, ambient, footsteps: stepMix } = mixLevels(m, r.group.length)
    this.stem('score', m.track, 'music', volume, 1, m.quiet ? 0.075 : m.track === 'stalk' ? 0.24 : 0.41)
    this.stem('ambient', r.world.id, 'nature', ambient)
    const steps = r.planes || r.action?.jump || r.action?.arena || r.state !== 'running' ? '' : 'hooves'
    this.stem('steps', steps, 'action', stepMix, clamp(r.v / 5.6, 0.68, 1.46), 0.14)
  }
  private activeRange?: Savanna
  private previousFrame = -1
  private previousThreat = 0
  private previousSignal?: Savanna['effects'][number]
  prepareCrossing() {
    if (!this.ctx) return
    for (const name of ['crossing', 'shallows', 'ford']) this.preload(name)
  }
  passage(f: Crossing) {
    if (!this.ctx) return
    const t = f.time
    if (f.paused || f.completed) {
      this.narrate()
      this.clearSpots()
      this.stem('current', '', 'nature', 0, 1, 0.065)
      this.stem('steps', '', 'action', 0, 1, 0.065)
      this.stem('score', '', 'music', 0, 1, 0.15)
      this.stem('ambient', '', 'nature', 0, 1, 0.12)
      this.previousFrame = -1
      return
    }
    this.narrate(undefined, undefined, f.caption ? f : undefined)
    const flowing = f.middle ? 0.53 : f.home && t > 7 ? 0.065 : 0.25
    this.stem('current', 'shallows', 'nature', flowing, 1, 0.27)
    this.stem('ambient', 'savanna', 'nature', f.middle ? 0.13 : 0.38, 1, 0.36)
    this.stem('score', 'ford', 'music', f.deciding ? 0.29 : 0.55, 1, 0.4)
    this.stem(
      'steps',
      'hooves',
      'action',
      f.deciding || f.middle ? 0 : f.source.pride ? 0.083 : 0.34,
      1,
      0.13
    )
    const cue = (voice: ScoreEvent['voice'], level: number, pan = 0, rate = 1) =>
      this.voice({ voice, level, pan, rate, delay: 0 })
    const at = (n: number) => f.last < n && t >= n
    if (at(0.04)) {
      cue(f.source.pride ? 'coo' : 'breath', 0.46, -0.3)
      if (f.rain) cue('rain', 0.44, 0.28)
    }
    if (at(1.72)) {
      cue('wings', 0.66, 0.28)
      cue('birds', 0.48, -0.42)
    }
    if (at(2.15)) cue('splash', 0.57, -0.2, 0.91)
    if (at(3.7))
      cue(
        f.event === 'calf'
          ? f.source.pride
            ? 'coo'
            : 'bleat'
          : f.event === 'clan'
            ? 'herd'
            : f.event === 'surge'
              ? 'rain'
              : 'pulse',
        0.66,
        0.31
      )
    if (at(4.43))
      cue(
        f.event === 'calf' ? (f.source.pride ? 'roar' : 'gnu') : f.event === 'clan' ? 'huff' : 'splash',
        0.88,
        -0.28
      )
    if (at(5.63)) cue('splash', 0.53, 0.22, 1.21)
    if (at(7.33)) cue('rush', 0.27, -0.5, 0.78)
    if (at(8.17)) cue(f.night ? 'chirp' : 'birds', 0.59, 0.29)
    f.last = t
  }
  free(s: Savanna, yaw: number, focus: number, paused: boolean) {
    if (!this.ctx) return
    this.stem(
      'current',
      s.delta?.inside ? 'shallows' : '',
      'nature',
      paused ? 0.055 : s.delta?.flood && s.delta.flood > 0.18 ? 0.28 : 0.16,
      1,
      0.33
    )
    if (this.activeRange !== s || s.t < this.previousFrame) {
      this.activeRange = s
      this.previousFrame = -1
      this.previousThreat = 0
      this.clearSpots()
      this.narrate()
      this.chapter = 'savanna'
      this.finishTime = 0
    }
    if (paused) {
      this.clearSpots()
      this.narrate()
      this.stem('steps', '', 'action', 0)
      this.stem('ambient', 'savanna', 'nature', 0.15)
      this.stem('score', 'walk-savanna', 'music', 0.27)
      this.previousFrame = -1
      return
    }
    const t = s.t,
      before = this.previousFrame
    if (t - before < 0.073 && before >= 0) return
    this.previousFrame = t
    const a = s.animals.find((a) => a.id === focus) ?? s.animals[0],
      leader = s.animals[0]
    const threat = s.animals.find((v) => v.id === s.enemy)
    const speak = (
      voice: ScoreEvent['voice'],
      p: { x: number; z: number } = a,
      level = 0.52,
      rate = 1,
      delay = 0
    ) => {
      const x = p.x - a.x,
        z = p.z - a.z,
        d = Math.hypot(x, z)
      this.voice({
        voice,
        rate,
        level: level * clamp(1 - d / 46, 0.08, 1),
        pan: clamp((x * Math.cos(yaw) + z * Math.sin(yaw)) / Math.max(d, 5), -0.94, 0.94),
        delay,
      })
    }
    this.narrate(undefined, s.voice && t - s.voice.at < narration[s.voice.line][1] ? s : undefined)
    const night = s.sun > 0.66,
      rain = s.weather === 'rain'
    const track =
      (s.pride?.sneak && s.pride.prey && s.pride.range < 18) || s.danger > 0.32 || s.weather === 'fire'
        ? 'stalk'
        : night
          ? 'starlight'
          : 'walk-savanna'
    this.stem('score', track, 'music', s.protected ? 0.62 : 0.8, 1, 0.42)
    this.stem('ambient', 'savanna', 'nature', night ? 0.31 : 0.51)
    this.stem(
      'steps',
      'hooves',
      'action',
      a.speed > 0.55 && a.kind !== 'egret'
        ? clamp(0.16 + a.speed * 0.041, 0.22, 0.65) *
            (a.kind === 'lion' ? (a.action === 'stalk' ? 0.055 : 0.23) : 1)
        : 0,
      clamp(a.speed / 5.8, 0.63, 1.36),
      0.08
    )
    if (threat && s.enemy !== this.previousThreat)
      speak(threat.kind === 'lion' ? 'roar' : 'growl', threat, 1.12)
    this.previousThreat = s.enemy
    const each = (n: number) => before >= 0 && Math.floor(t / n) !== Math.floor(before / n)
    if (s.delta?.inside) {
      if (each(2.8) && a.speed > 0 && s.delta.flood > 0.14) speak('splash', a, 0.22, 0.75)
      if (each(7.3) && a.z < -40) speak('rain', a, 0.38, 0.78)
      if (each(7.9) && a.z > 0) speak('birds', a, 0.38, 1.08)
    }
    if (each(3.88) && rain) speak('rain', a, 0.62, 0.95)
    if (each(13.7)) speak(night ? 'chirp' : 'birds', a, 0.28)
    if (each(6.8)) {
      const v = s.animals.find(
        (v) => v.kind === 'elephant' && Math.hypot(v.x - a.x, v.z - a.z) < 18 && v.action === 'dig'
      )
      if (v) speak('trumpet', v, 0.55)
      else if (a.kind === 'gnu') speak('breath', a, 0.18)
    }
    const last = s.effects.at(-1)
    if (last && last !== this.previousSignal) {
      this.previousSignal = last
      if (last.kind === 'splash' && leader.speed < 0.5) speak('splash', last, 0.47, 1.12)
      if (last.kind === 'heart' || last.kind === 'birth')
        speak(s.pride ? 'coo' : 'fawn', last, 0.58, last.kind === 'heart' ? 1 : 1.13)
      if (last.kind === 'grass') this.cue('pick')
      if (last.kind === 'hit' || last.kind === 'shock')
        speak(s.pride && last.kind === 'shock' ? 'roar' : 'crack', last, 0.8)
      if (last.kind === 'warn') speak('pulse', last, 0.49)
      if (last.kind === 'dust' && s.pride) speak('rush', last, 0.46, 1.14)
      if (last.kind === 'dust' && leader.action === 'charge') speak('rush', leader, 0.55, 1.28)
      if (last.kind === 'star') this.cue('rare')
      if (last.kind === 'call') {
        const baby = s.animals.find((v) => v.role === 'young')
        if (s.pride) {
          if (s.pride.alarm > 0) {
            speak('roar', leader, 0.73, 1.04)
            if (baby && s.pride.follow) speak('coo', baby, 0.49, 1.35, 0.85)
          } else speak('breath', leader, 0.56, 1.16)
        } else {
          speak('gnu', leader, 0.68)
          if (baby) speak('bleat', baby, 0.46, 1.08, 0.71)
        }
      }
    }
  }
  cue(id: Cue | 'click') {
    const c = this.ctx
    if (!c || !this.channels || this.profile.muted || !this.profile.effects || document.hidden) return
    // Animal calls and responses are handled by the spatial sound director.
    if (['call', 'join', 'care', 'end'].includes(id)) return
    const [start, end, duration, loud] = effects[id],
      t = c.currentTime
    const g = c.createGain(),
      o = c.createOscillator()
    o.type = ['click', 'hurt', 'dash'].includes(id) ? 'triangle' : 'sine'
    o.frequency.setValueAtTime(start, t)
    o.frequency.exponentialRampToValueAtTime(end, t + duration)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(loud * 0.4, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    o.connect(g).connect(this.channels.action)
    o.start(t)
    o.stop(t + duration + 0.01)
    o.onended = () => {
      g.disconnect()
      o.disconnect()
    }
  }
}
