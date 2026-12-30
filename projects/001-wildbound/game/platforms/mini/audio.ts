import { Conductor, mixLevels, type ScoreEvent } from '../../src/core/score'
import { signatures } from '../../src/data/signatures'
import { narration, type Line } from '../../src/data/narration'
import type { Run } from '../../src/core/run'
import type { Profile } from '../../src/platform/save'
import { clamp } from '../../src/core/math'
import type { Clip, MiniHost } from './host'

const path = (name: string) => 'audio/' + name + '.mp3'
const open = (api: MiniHost) => {
  try {
    return api.createInnerAudioContext?.()
  } catch {
    return undefined
  }
}
function play(clip: Clip, failed: () => void) {
  try {
    clip.play()?.catch(failed)
  } catch {
    failed()
  }
}
function pause(clip?: Clip) {
  if (!clip) return
  try {
    clip.volume = 0
    clip.pause()
  } catch {}
}
function speed(clip: Clip, rate: number) {
  if (typeof clip.playbackRate !== 'number') return 1
  try {
    clip.playbackRate = clamp(rate, 0.5, 2)
    return clip.playbackRate || 1
  } catch {
    return 1
  }
}

class Layer {
  private clip?: Clip
  private level = 0
  private playing = false
  private retryAt = 0
  private rate = 1
  name = ''
  target = 0
  constructor(private api: MiniHost) {}
  set(name: string, level: number, rate = 1) {
    this.target = clamp(level, 0, 1)
    if (!name || !this.target) return
    const clip = (this.clip ??= open(this.api))
    if (!clip) return
    if (this.name !== name) {
      this.pause()
      this.name = name
      this.retryAt = 0
      clip.loop = name !== 'return' && name !== 'nest'
      clip.src = path(name)
      this.rate = speed(clip, rate)
    } else if (Math.abs(this.rate - rate) > 0.055) this.rate = speed(clip, rate)
  }
  fade(dt: number, quick: boolean, gain: number) {
    const clip = this.clip
    if (!clip) return
    this.level += (this.target * gain - this.level) * (1 - Math.exp(-dt * (quick ? 14 : 4.8)))
    if (this.target === 0 && this.level < 0.003) {
      if (this.playing) this.pause()
      return
    }
    clip.volume = this.level
    if (!this.playing && this.target > 0 && Date.now() >= this.retryAt) {
      this.playing = true
      play(clip, () => {
        this.playing = false
        this.retryAt = Date.now() + 1500
      })
    }
  }
  pause() {
    pause(this.clip)
    this.playing = false
    this.level = 0
  }
}

// A fresh native context per call avoids races between a delayed seek and a
// later request. Start silent, verify the sprite offset, and stop on a timer
// independent of rendering so a slow scene can't play the next animal.
class Call {
  private timer?: ReturnType<typeof setTimeout>
  private alive = true
  constructor(
    readonly level: number,
    private clip: Clip,
    private done: (s: Call) => void
  ) {}
  start(source: string, [at, duration]: readonly [number, number], pitch = 1) {
    const c = this.clip
    const end = at + duration
    try {
      c.volume = 0
      c.loop = false
      const native = !!c.seek || 'startTime' in c
      if (native) c.startTime = at
      c.src = path(source)
      if (!native) c.currentTime = at
      const rate = speed(c, pitch)
      const born = Date.now()
      let deadline = 0,
        retried = false
      const monitor = () => {
        if (!this.alive) return
        const now = Date.now(),
          t = c.currentTime ?? -1
        if (now - born > 1400 && !deadline) {
          this.stop()
          return
        }
        if (t >= at - 0.012 && t < end) {
          if (!deadline) deadline = now + (1000 * (end - t)) / rate
          const remain = Math.min(((end - t) * 1000) / rate, deadline - now)
          if (remain < 18) {
            this.stop()
            return
          }
          c.volume = this.level * clamp(remain / 94, 0, 1)
          this.timer = setTimeout(monitor, Math.max(8, Math.min(45, remain - 16)))
          return
        }
        if (deadline || t >= end) {
          this.stop()
          return
        }
        if (!retried && now - born > 130 && c.seek) {
          retried = true
          try {
            c.seek(at)
          } catch {
            this.stop()
            return
          }
        }
        this.timer = setTimeout(monitor, 20)
      }
      play(c, () => this.stop())
      if (this.alive) this.timer = setTimeout(monitor, 16)
    } catch {
      this.stop()
    }
  }
  stop() {
    if (!this.alive) return
    this.alive = false
    if (this.timer !== undefined) clearTimeout(this.timer)
    pause(this.clip)
    try {
      this.clip.destroy?.()
    } catch {}
    this.done(this)
  }
}

// Four long-lived channels: two score layers for crossfades, a natural
// ambience and the herd. No more than three overlapping calls on either host.
export class MiniAudio {
  private readonly director = new Conductor()
  private readonly layers: Layer[]
  private readonly active = new Set<Call>()
  private readonly queue: { at: number; hit: ScoreEvent }[] = []
  private spoken?: Line
  private narrator?: Call
  private score = 0
  private heard?: Run
  private lastState = ''
  private sampled = -1
  private time = 0
  private returnUntil = 0
  private unlocked = false
  private resting = true
  private quiet = false
  constructor(
    private api: MiniHost,
    private p: Profile
  ) {
    this.layers = Array.from({ length: 4 }, () => new Layer(api))
  }
  unlock() {
    this.unlocked = true
  }
  private silence() {
    this.queue.length = 0
    this.narrator?.stop()
    for (const call of this.active) call.stop()
  }
  suspend() {
    if (this.resting) return
    this.resting = true
    this.time = 0
    this.sampled = -1
    this.silence()
    for (const layer of this.layers) layer.pause()
  }
  private scoreTrack(name: string, level: number) {
    if (this.layers[this.score].name !== name && name) this.score = 1 - this.score
    this.layers[1 - this.score].target = 0
    this.layers[this.score].set(name, name ? level * this.p.music * 0.01 : 0)
  }
  private cue(hit: ScoreEvent) {
    const level = clamp(hit.level * this.p.effects * (this.narrator ? 0.0039 : 0.01), 0, 1)
    if (!level) return
    if (this.active.size >= (this.narrator ? 2 : 3)) {
      let soft: Call | undefined
      for (const call of this.active) if (!soft || call.level < soft.level) soft = call
      if (!soft || soft.level >= level) return
      soft.stop()
    }
    const clip = open(this.api)
    if (!clip) return
    const call = new Call(level, clip, (s) => this.active.delete(s))
    this.active.add(call)
    call.start('fieldcalls', signatures[hit.voice], hit.rate)
  }
  private speak(line?: Line) {
    if (line === this.spoken) return
    this.spoken = line
    this.narrator?.stop()
    if (!line || !this.p.narration) return
    // Give the narrator one of the three short clip channels. Retire the
    // quietest effect first on hosts with tight native player limits.
    if (this.active.size >= 3) [...this.active].sort((a, b) => a.level - b.level)[0].stop()
    const clip = open(this.api)
    if (!clip) return
    this.narrator = new Call(0.88, clip, () => {
      this.narrator = undefined
    })
    this.narrator.start('narrator', narration[line])
  }
  private follow(r: Run, now: number) {
    if (r !== this.heard) {
      this.silence()
      this.spoken = undefined
      this.heard = r
      this.returnUntil = 0
      this.sampled = -1
      this.lastState = ''
    }
    if (r.state === this.lastState && r.elapsed - this.sampled < 0.045) return
    const won = r.state === 'won'
    if (won && this.lastState !== r.state) {
      this.silence()
      this.returnUntil = now + 12900
    }
    this.lastState = r.state
    this.sampled = r.elapsed
    const mix = this.director.sample(r)
    this.quiet = mix.quiet
    const { music, ambient, footsteps: foot } = mixLevels(mix, r.group.length)
    const action = this.p.effects * 0.01
    this.scoreTrack(mix.track, music)
    this.layers[2].set(r.world.id, action * ambient)
    const field = r.action?.arena
    const velocity = field ? Math.hypot(field.dx, field.dz) : r.v
    const ground = r.planes || won || r.action?.jump ? 0 : clamp(velocity / 3, 0, 1)
    this.layers[3].set('hooves', ground * foot * action, clamp(velocity / 5.6, 0.68, 1.46))
    for (const hit of mix.voices) this.queue.push({ at: now + hit.delay * 1000, hit })
  }
  frame(page: string, r?: Run) {
    if (
      !this.unlocked ||
      this.p.muted ||
      page === 'pause' ||
      page === 'help' ||
      page === 'choice' ||
      !this.api.createInnerAudioContext
    ) {
      this.suspend()
      return
    }
    const now = Date.now(),
      dt = this.time ? clamp((now - this.time) * 0.001, 0, 0.16) : 0.05
    if (dt < 0.022 && !this.resting) return
    this.resting = false
    this.time = now
    const pending = page === 'story'
    if (
      r &&
      (page === 'game' ||
        pending ||
        page === 'arrival' ||
        (page === 'end' && r.state === 'won' && now < this.returnUntil))
    ) {
      if (pending) {
        this.speak()
        this.queue.length = 0
        this.layers[2].set(r.world.id, this.p.effects * 0.0044)
        this.layers[3].target = 0
        this.sampled = -1
      } else {
        this.follow(r, now)
        this.speak(r.story?.line)
      }
    } else {
      if (this.heard) {
        this.silence()
        this.heard = undefined
        this.quiet = false
      }
      this.scoreTrack('theme', 0.7)
      this.layers[2].set(this.p.world, this.p.effects * 0.0044)
      this.layers[3].target = 0
    }
    for (let i = 0; i < this.layers.length; i++) {
      const gain = this.narrator ? (i < 2 ? 0.34 : 0.5) : pending && i < 2 ? 0.38 : 1
      this.layers[i].fade(dt, this.quiet || !!this.narrator, gain)
    }
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const { at, hit } = this.queue[i]
      if (now < at) continue
      this.queue.splice(i, 1)
      if (now - at < 600) this.cue(hit)
    }
  }
}
