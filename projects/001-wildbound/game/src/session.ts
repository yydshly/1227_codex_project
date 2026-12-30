import { writeSafe } from './platform/vault'
import { WebGLRenderer } from 'three'
import type { Profile } from './platform/save'
import type { Soundscape } from './platform/audio'
import { Journey, CHECKPOINT } from './core/checkpoint'
import { type Run, STEP } from './core/run'
import { Panorama } from './view/panorama'
import { HUD } from './ui/hud'
import { Controls } from './ui/input'
import type { RecordRun } from './core/model'
import type { Perk } from './data/perks'
import { clamp } from './core/math'
import { download } from './ui/record'

let renderer: WebGLRenderer
export function gameRenderer() {
  const canvas = document.getElementById('world') as HTMLCanvasElement
  return (renderer ??= new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  }))
}
export class Session {
  r: Run
  view: Panorama
  hud: HUD
  input: Controls
  paused = false
  photo = false
  closed = false
  raf = 0
  last = 0
  acc = 0
  lastCue?: object
  endDelay = 0
  settled = false
  measure = 0
  frames = 0
  auto = 1.32
  private storySeconds?: number
  get deciding() {
    return this.r.state === 'choosing' && !!this.r.story?.pending
  }
  constructor(
    public journey: Journey,
    public p: Profile,
    public music: Soundscape,
    root: HTMLElement,
    public choice: (kind: 'choice' | 'story') => void,
    public secure: (r: RecordRun) => void,
    public done: () => void
  ) {
    this.r = journey.r
    this.view = new Panorama(gameRenderer(), this.r, p)
    this.hud = new HUD(this.r, this.view, p, root)
    this.input = new Controls(
      this.hud,
      () => !this.paused && this.r.state === 'running' && !this.closed,
      () => journey.call()
    )
    this.resize()
    this.request()
  }
  resize() {
    if (this.closed) return
    const ratio =
      this.photo || this.p.quality === 'high'
        ? clamp(devicePixelRatio, 1.58, 2)
        : this.p.quality === 'light'
          ? 0.76
          : this.auto
    this.view.resize(
      innerWidth,
      innerHeight,
      Math.min(
        ratio,
        Math.sqrt((ratio < 0.74 ? 450000 : ratio < 0.96 ? 950000 : 3900000) / (innerWidth * innerHeight))
      )
    )
    this.hud.resize(innerWidth, innerHeight)
    this.paint()
  }
  paint() {
    this.view.frame(
      !this.photo && (this.p.quality === 'light' || (this.p.quality === 'auto' && this.auto < 0.96)),
      this.storySeconds ?? 0
    )
    if (!this.photo) this.hud.frame()
  }
  request() {
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame((t) => this.step(t))
  }
  step(now: number) {
    if (this.closed || this.paused) return
    const dt = this.last ? Math.min(0.25, (now - this.last) * 0.001) : 0
    this.last = now
    const { r } = this
    this.measure += dt
    this.frames++
    const field = r.action?.arena
    if (r.state === 'running') {
      this.acc += dt
      while (this.acc >= STEP && r.state === 'running') {
        // A tap can start and end between simulation ticks. Sample one-shot
        // actions only when a tick will actually consume them.
        this.journey.step(this.input.sample())
        this.acc -= STEP
      }
    }
    // The film clock is visual only. Waiting for a decision must never spend a
    // simulation tick, carry held controls forward or shorten a rescue timer.
    if (this.deciding) {
      if (this.storySeconds === undefined) {
        this.storySeconds = this.acc = 0
        this.input.reset()
        this.stash()
        this.choice('story')
      } else this.storySeconds += dt
    }
    if (field !== r.action?.arena || this.journey.due) this.stash()
    if (r.notices.length && this.lastCue !== r.notices.at(-1)) {
      this.music.cue(r.notices.at(-1)!.cue)
      this.lastCue = r.notices.at(-1)
    }
    this.music.move(r)
    if (this.measure > 2.5 && this.p.quality === 'auto') {
      const fps = this.frames / this.measure
      // A small final step is reserved for software rendering. The HUD stays at native resolution.
      const next = clamp(
        this.auto + (fps < 23 ? -0.28 : fps < 36 && this.auto > 0.77 ? -0.14 : fps > 56 ? 0.06 : 0),
        0.64,
        1.32
      )
      this.measure = 0
      this.frames = 0
      if (next !== this.auto) {
        this.auto = next
        this.resize()
      }
    }
    this.paint()
    if (r.state === 'choosing' && !this.deciding) {
      this.choice('choice')
      return
    }
    if (r.state === 'won' || r.state === 'lost') {
      if (!this.settled) {
        this.settled = true
        this.secure(r.result())
      }
      this.endDelay += dt
      this.view.outro = this.endDelay
      const spokenHome = r.story?.line === 'home' && this.p.narration && !this.p.muted
      const outro = Math.max(this.p.motion ? 4.8 : 2.6, spokenHome ? r.story!.captionTime + 0.8 : 0)
      if (this.endDelay > (r.state === 'won' ? outro : 0.88)) {
        this.done()
        return
      }
    }
    this.request()
  }
  stash() {
    if (this.closed || this.r.state === 'lost' || this.r.state === 'won') return
    try {
      const raw = this.journey.snapshot()
      if (raw && !writeSafe(CHECKPOINT, raw, JSON.parse)) throw Error('中途存档失败')
    } catch {
      window.dispatchEvent(new Event('wildbound-no-stash'))
    }
  }
  pause() {
    this.stash()
    this.input.reset()
    this.paused = true
    this.storySeconds = undefined
    this.music.move(undefined)
    this.last = 0
    cancelAnimationFrame(this.raf)
  }
  resume() {
    if (this.closed || (this.r.state === 'choosing' && !this.deciding)) return
    this.input.reset()
    this.paused = false
    this.last = 0
    this.request()
  }
  select(k: Perk) {
    this.journey.choose(k)
    this.stash()
    if (this.r.state === 'running') this.resume()
  }
  decide(index: number) {
    if (this.closed || this.paused || !this.deciding || !this.journey.decide(index)) return false
    this.storySeconds = undefined
    this.input.reset()
    this.acc = this.last = 0
    this.stash()
    return true
  }
  photograph() {
    this.paint()
    download(
      renderer.domElement.toDataURL('image/png'),
      '野渡-' + this.r.world.title + '-' + Math.floor(this.r.s) + 'm.png'
    )
  }
  close() {
    this.closed = true
    this.pause()
    this.input.dispose()
    this.view.dispose()
    renderer.renderLists.dispose()
    this.hud.canvas.style.display = ''
    document.body.classList.remove('playing', 'photo')
  }
}
