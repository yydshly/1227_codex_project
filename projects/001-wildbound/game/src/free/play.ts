import { webPreview } from '../platform/edition'
import { stale, fields } from '../platform/vault'
import { region } from './atlas'
import { Crossing, nearFord } from './crossing'
import { CrossingShot } from './crossArt'
import { CrossHud } from './crossHud'
import { blocked, ford, deltaOrder, objective, deltaHints } from './delta'
import { eddy, banks, nearby, bound } from './river'
import { awaken, nestOrder } from './nest'
import { roadOrder, travelRate } from './road'
import { toggleProvisions } from './provisions'
import { clamp } from '../core/math'
import type { Profile } from '../platform/save'
import type { Soundscape } from '../platform/audio'
import { gameRenderer } from '../session'
import { download } from '../ui/record'
import { child, dist, LIMIT, member, facing, type CameraState, type FreePanel, type Savanna } from './model'
import { guidePoint } from './generations'
import { order } from './life'
import { create, STEP, tick, updateHints } from './simulation'
import { nearest, say, walkable } from './range'
import { FreeHUD } from './hud'
import { FreeView } from './view'
import { read, storeRange, parse } from './save'
import { familySample } from './tryFamily'
import { away, teamHint } from './prideWork'
import { assist, assistance } from './saga'
import { setHomeward } from './settlement'
import { dynamicSites, wayfinder } from './ecoUi'
import { kin, kinAid } from './lineage'

const layout: Record<string, string> = {
  KeyE: 'use',
  KeyY: 'river',
  KeyC: 'pace',
  KeyB: 'snack',
  KeyQ: 'play',
  KeyT: 'team',
  Digit1: 'path:0',
  Digit2: 'path:1',
  Numpad1: 'path:0',
  Numpad2: 'path:1',
  KeyJ: 'charge',
  KeyK: 'fight',
  KeyI: 'tend',
  KeyZ: 'stance',
  KeyR: 'call',
  KeyF: 'care',
  Space: 'formation',
  KeyM: 'map',
  KeyN: 'world',
  KeyG: 'herd',
  KeyL: 'log',
  KeyV: 'camera',
  Escape: 'pause',
  KeyP: 'pause',
  F1: 'help',
  KeyH: 'hide',
}
const movement = [
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]
const camera = (): CameraState => ({ mode: 'follow', yaw: 0, pitch: 0, zoom: 0, focus: 0 })
const fresh = (mode: 'gnu' | 'lion') => create((Math.random() * 0xffffffff) >>> 0, mode)
export class ExpeditionFree {
  s: Savanna
  c = camera()
  private original = camera()
  private supply?: { site: Savanna['sites'][number]; target: { x: number; z: number } }
  private panTo?: number
  private movie?: { film: Crossing; shot: CrossingShot; hud: CrossHud }
  private toward = false
  private panel: FreePanel = ''
  private bookOrigin?: { key: 'herd' | 'log'; scroll: number }
  private ctrl = new AbortController()
  private held = new Set<string>()
  private stick?: { id: number; x: number; z: number }
  private turn?: { id: number; x: number; y: number; yaw: number; pitch: number; drag: boolean }
  private sprint = -1
  private closed = false
  private fail = false
  private concealed = false
  private view: FreeView
  private hud: FreeHUD
  private auto = 1.12
  private raf = 0
  private last = 0
  private elapsed = 0
  private measure = 0
  private frames = 0
  private readOnly = false
  private saved = 0
  private lost = false
  private root = document.getElementById('screen')!
  private modal = document.getElementById('modal')!
  constructor(
    private p: Profile,
    private music: Soundscape,
    img: (kind: string) => string,
    private home: () => void,
    private settings: () => void,
    private toast: (message: string) => void,
    direct = false,
    private mode: 'gnu' | 'lion' = 'gnu',
    private readonly sample?: 5 | 10 | 30 | 31 | 'hunt'
  ) {
    this.s = sample ? familySample(sample) : (read(mode) ?? fresh(mode))
    this.readOnly = webPreview && this.s.generation > 1
    if (!sample && !this.readOnly) awaken(this.s)
    if (this.s.pride) this.c.yaw = this.s.animals[0].yaw
    this.view = new FreeView(gameRenderer(), p)
    this.hud = new FreeHUD(this.root, this.modal, img, sample === 'hunt' ? 'hunt' : !!sample)
    const signal = this.ctrl.signal
    document.addEventListener('keydown', this.down, { signal })
    document.addEventListener('keyup', (e) => this.held.delete(e.code), { signal })
    document.addEventListener('click', this.click, { signal })
    this.root.addEventListener('pointerdown', this.pointer, { signal })
    window.addEventListener('pointermove', this.move, { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      window.addEventListener(type, this.release, { signal })
    this.root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    this.root.addEventListener(
      'wheel',
      (e) => {
        if (this.panel || this.movie) return
        e.preventDefault()
        this.c.zoom = clamp(this.c.zoom - e.deltaY * 0.0015, -1, 1)
      },
      { passive: false, signal }
    )
    window.addEventListener('resize', this.resize, { signal })
    window.addEventListener('blur', this.suspend, { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.suspend()
      },
      { signal }
    )
    window.addEventListener('pagehide', () => this.save(), { signal })
    const surface = document.getElementById('world')!
    surface.addEventListener(
      'webglcontextlost',
      () => {
        this.lost = true
        this.suspend()
        toast('画面恢复中，草原已暂停')
      },
      { signal }
    )
    surface.addEventListener(
      'webglcontextrestored',
      () => {
        this.lost = false
        requestAnimationFrame(this.resize)
      },
      { signal }
    )
    this.resize()
    if (this.readOnly) this.show('victory')
    else if (this.s.status !== 'playing') this.show(this.s.status)
    else if (sample) this.show(sample === 'hunt' ? 'herd' : 'log')
    else if (direct || document.hidden) this.show('pause')
    else this.start()
  }
  private save(replace = false) {
    if (this.closed || this.sample || this.readOnly) return
    if (!storeRange(this.s, replace)) {
      if (!this.fail)
        this.toast(
          stale.has(fields[this.mode])
            ? '其他窗口已保存，当前进度请从暂停菜单导出'
            : '自动保存不可用，请从暂停菜单导出家族存档'
        )
      this.fail = true
    } else this.fail = false
    this.saved = this.s.t
  }
  private get low() {
    return this.p.quality === 'light' || (this.p.quality === 'auto' && this.auto < 0.95)
  }
  private resize = () => {
    if (this.closed || this.lost) return
    const ratio =
      this.p.quality === 'high'
        ? Math.max(1.4, devicePixelRatio)
        : this.low
          ? Math.min(0.78, this.auto)
          : this.auto
    this.view.resize(
      innerWidth,
      innerHeight,
      Math.min(ratio, 2, Math.sqrt((this.low ? 940000 : 3400000) / (innerWidth * innerHeight)))
    )
    this.paint()
  }
  river() {
    if (this.s.status === 'playing') this.show('river')
  }
  private cross() {
    const s = this.s,
      d = s.delta
    if (s.battle?.swing) {
      this.toast('先结束搏斗')
      return
    }
    if (!nearFord(s) || (d?.inside ? !!(d.companion || d.raid || d.strike) : !!blocked(s))) {
      this.show('river')
      return
    }
    this.toward = false
    this.leaveObservation()
    this.save()
    const film = new Crossing(s, this.p.motion)
    this.show('')
    this.movie = { film, shot: new CrossingShot(film, this.view.cam), hud: new CrossHud(this.root, film) }
    this.panTo = undefined
    this.supply = undefined
    this.paint()
  }
  private movieOrder(key: string) {
    if (!this.movie) return
    const { film: f } = this.movie
    if (key === 'x-resume' || key === 'x-pause' || key === 'pause') {
      if (f.paused && this.lost) return
      f.paused = !f.paused
      if (f.paused) cancelAnimationFrame(this.raf)
      else this.start()
    } else if (!f.paused) {
      if (key === 'x-voice') {
        this.p.narration = this.p.muted || !this.p.narration
        if (this.p.narration) this.p.muted = false
        this.music.sync()
        if (!this.sample) this.settings()
      } else if (key === 'x-skip') f.skipShot()
      else if (key === 'x-0' || key === 'x-1') {
        if (f.choose(Number(key.slice(-1)))) {
          this.s = f.after
          this.c = camera()
          updateHints(this.s)
          this.save()
        }
      }
    }
    this.music.passage(f)
    this.movie.hud.draw(this.p.narration && !this.p.muted)
  }
  private paint() {
    if (this.movie) {
      const { shot, film, hud } = this.movie
      shot.prepare()
      this.view.frame(film.scene, this.c, this.low, shot)
      hud.draw(this.p.narration && !this.p.muted)
      return
    }
    this.view.frame(this.s, this.c, this.low)
    this.hud.frame(this.s, this.view, this.c, this.p.muted)
  }
  private reset() {
    this.held.clear()
    this.turn = undefined
    this.stick = undefined
    this.sprint = -1
    const knob = this.root.querySelector<HTMLElement>('[data-knob]')
    if (knob) knob.style.transform = ''
    this.root.querySelector('.sprinting')?.classList.remove('sprinting')
    this.hide(false)
  }
  private start() {
    if (this.closed || this.lost) return
    this.last = 0
    this.elapsed = 0
    this.measure = 0
    this.frames = 0
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(this.advance)
  }
  private advance = (now: number) => {
    if (this.panel || this.closed || this.lost) return
    const time = this.last ? clamp((now - this.last) * 0.001, 0, 0.2) : 0
    this.last = now
    if (this.movie) {
      const { film, hud } = this.movie
      if (film.paused) return
      film.step(time)
      this.music.passage(film)
      if (film.completed) {
        hud.dispose()
        this.movie = undefined
        this.last = 0
        this.elapsed = 0
        this.music.free(this.s, this.c.yaw, this.c.focus, false)
      }
      this.paint()
      this.raf = requestAnimationFrame(this.advance)
      return
    }
    this.measure += time
    this.frames++
    const held = (k: string) => Number(this.held.has(k))
    const x = (this.stick?.x ?? 0) + held('KeyD') + held('ArrowRight') - held('KeyA') - held('ArrowLeft')
    const z = (this.stick?.z ?? 0) + held('KeyS') + held('ArrowDown') - held('KeyW') - held('ArrowUp')
    const { s, c } = this
    if (x || z) this.toward = false
    if (c.mode === 'observe' && (x || z || !s.animals.some((a) => a.id === c.focus))) this.leaveObservation()
    if (x || z || this.turn?.drag || c.mode === 'observe') this.panTo = undefined
    if (this.panTo !== undefined) {
      const delta = this.panTo - c.yaw
      const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
      const change = angle * (1 - Math.exp(-time * 5.3))
      c.yaw += clamp(change, -time * 3.6, time * 3.6)
      if (Math.abs(angle) < 0.015) this.panTo = undefined
    }
    const cos = Math.cos(this.c.yaw),
      sin = Math.sin(this.c.yaw)
    const motion = {
      x: x * cos - z * sin,
      z: x * sin + z * cos,
      sprint: this.sprint !== -1 || !!(held('ShiftLeft') || held('ShiftRight')),
    }
    // Use simulation steps, not a speed boost that separates the family.
    // Re-check the world between steps so the first warning cuts fast travel.
    this.elapsed += time
    while (s.status === 'playing') {
      const step =
        STEP / (s.delta?.inside ? 1 : travelRate(s, !!(x || z || motion.sprint), c.mode === 'observe'))
      if (this.elapsed < step) break
      const prior = s.road?.event
      tick(s, motion)
      if (webPreview && s.generation > 1 && s.status === 'playing') s.status = 'victory'
      this.elapsed -= step
      if (!prior && s.road?.event && this.p.motion && !x && !z && !this.turn && s.destination)
        this.panTo = facing(s.animals[0], s.road.event)
      if (prior && !prior.onward && prior.time === 0 && prior.result && s.destination && this.p.motion)
        this.panTo = facing(s.animals[0], s.destination)
    }
    if (
      c.mode === 'observe' &&
      (s.water < 14 ||
        s.food < 14 ||
        s.animals.some((a) => {
          if (a.role !== 'hunter' || a.action !== 'warn') return false
          const x = a.aim.x - a.x,
            z = a.aim.z - a.z
          return s.animals.some((b) => {
            if (!member(b)) return false
            if (a.target === b.id) return true
            const t = clamp(((b.x - a.x) * x + (b.z - a.z) * z) / Math.max(0.01, x * x + z * z), 0, 1)
            return Math.hypot(b.x - a.x - x * t, b.z - a.z - z * t) < 2.5
          })
        }) ||
        s.fires.some((f) => dist(s.animals[0], f) < 9))
    ) {
      this.leaveObservation()
      say(s, '领队需要照看 · 已结束跟拍')
    }
    if (s.status !== 'playing') {
      this.leaveObservation()
      this.paint()
      this.show(s.status)
      return
    }
    if (
      this.toward &&
      nearFord(s) &&
      !s.road?.event &&
      !(s.delta?.inside ? s.delta.strike || s.delta.raid || s.delta.companion : blocked(s))
    ) {
      this.toward = false
      s.destination = undefined
      if (s.waypoint?.name === '河谷渡口') s.waypoint = undefined
      if (s.delta?.inside) s.delta.stop = -1
      updateHints(s)
      this.paint()
      this.show('river')
      return
    }
    if (this.supply) {
      const { site, target } = this.supply
      if (s.destination !== target || dist(site, s.animals[0]) < site.r + 1) this.supply = undefined
      else if (
        site.stock < (site.kind === 'grass' ? 22 : 6) ||
        s.fires.some((f) => f.r > 0 && dist(f, site) < f.r + site.r)
      ) {
        s.destination = undefined
        this.supply = undefined
        say(s, site.name + '已不适合补给 · 点左侧路线改道')
      }
    }
    if (!this.sample && s.t - this.saved > 6.5) this.save()
    this.music.free(s, this.c.yaw, this.c.focus, false)
    if (this.measure > 3) {
      const fps = this.frames / this.measure
      this.frames = 0
      this.measure = 0
      if (this.p.quality === 'auto') {
        const next =
          fps < 30 && !this.low
            ? 0.78
            : fps < 21 && this.auto > 0.7
              ? 0.64
              : fps > 46 && this.auto < 0.7
                ? 0.78
                : this.auto
        if (next !== this.auto) {
          this.auto = next
          this.resize()
        }
      }
    }
    this.paint()
    this.raf = requestAnimationFrame(this.advance)
  }
  private show(key: FreePanel, page?: number) {
    if (this.closed) return
    if (key === 'river') this.music.prepareCrossing()
    if (key === 'pause' && this.s.status !== 'playing') key = this.s.status
    if (!key && this.lost) {
      this.toast('画面正在恢复')
      return
    }
    this.reset()
    const previous = this.bookOrigin
    if (page !== undefined) {
      this.bookOrigin ??= {
        key: this.panel === 'herd' ? 'herd' : 'log',
        scroll: this.modal.querySelector('.f-scroll')?.scrollTop ?? 0,
      }
    } else this.bookOrigin = undefined
    this.panel = key
    if (key) {
      cancelAnimationFrame(this.raf)
      this.save()
      this.music.free(this.s, this.c.yaw, this.c.focus, true)
    } else this.start()
    this.hud.show(key, this.s, page)
    if (!this.bookOrigin && previous && key) {
      const el = this.modal.querySelector('.f-scroll')
      if (el) el.scrollTop = key === previous.key ? previous.scroll : 0
    }
  }
  private suspend = () => {
    if (this.movie) {
      if (!this.movie.film.paused) this.movieOrder('x-pause')
      return
    }
    if (!this.panel && !this.closed) this.show('pause')
  }
  private hide(on: boolean) {
    this.concealed = on
    this.root.style.opacity = on ? '0' : ''
  }
  private down = (e: KeyboardEvent) => {
    if (this.closed || e.ctrlKey || e.metaKey || e.altKey) return
    if (this.movie) {
      const keys: Record<string, string> = {
        Digit1: 'x-0',
        Numpad1: 'x-0',
        Digit2: 'x-1',
        Numpad2: 'x-1',
        Escape: 'pause',
        KeyP: 'pause',
        Space: 'x-skip',
      }
      if (
        (e.code === 'Space' || e.code === 'Enter') &&
        e.target instanceof HTMLButtonElement &&
        e.target.closest('.x-cross')
      )
        return
      if (keys[e.code]) {
        e.preventDefault()
        if (!e.repeat) this.movieOrder(keys[e.code])
      }
      return
    }
    if (e.target instanceof HTMLInputElement && e.code !== 'Escape') {
      if (e.key === 'Enter' && !e.isComposing) this.go('rename')
      return
    }
    if (this.concealed) {
      e.preventDefault()
      this.hide(false)
      return
    }
    if (!this.panel && movement.includes(e.code)) {
      e.preventDefault()
      this.held.add(e.code)
      return
    }
    const key = layout[e.code]
    if (!key) return
    const branch = key.startsWith('path:')
    const visit = this.s.road?.event
    if (branch && !this.panel && visit && !visit.result) {
      e.preventDefault()
      if (!e.repeat) this.go('road:' + key.slice(-1))
      return
    }
    if (
      branch &&
      !this.s.delta?.inside &&
      (this.bookOrigin || this.s.eco?.saga?.choice !== -1 || this.s.status !== 'playing')
    )
      return
    if (
      this.panel &&
      !(
        this.panel === 'log' &&
        (branch || (key === 'snack' && this.modal.querySelector('[data-free="snack"]')))
      ) &&
      !(this.panel === 'herd' && (key === 'snack' || key === 'team')) &&
      !['pause', 'map', 'world', 'herd', 'log', 'help'].includes(key)
    )
      return
    e.preventDefault()
    if (!e.repeat) this.go(key)
  }
  private click = (e: MouseEvent) => {
    const el = e.target as HTMLElement
    if (this.closed || this.concealed || (this.panel && !this.modal.contains(el))) return
    const key = el.closest<HTMLElement>('[data-free]')?.dataset.free
    if (key) this.go(key)
    else if (el.matches('[data-field-map]')) {
      const b = el.getBoundingClientRect()
      this.mark(((e.clientX - b.left) * 192) / b.width - 96, ((e.clientY - b.top) * 192) / b.height - 96)
    } else if (el.classList.contains('f-shade')) this.go('resume')
  }
  private pointer = (e: PointerEvent) => {
    if (this.panel || this.movie) return
    this.music.unlock()
    if (this.concealed) {
      this.hide(false)
      e.preventDefault()
      e.stopPropagation()
      this.root.setPointerCapture(e.pointerId)
      return
    }
    const el = e.target as HTMLElement,
      stick = el.closest('[data-stick]')
    if (stick) {
      if (this.stick) return
      this.stick = { id: e.pointerId, x: 0, z: 0 }
      this.move(e)
    } else if (el.closest('[data-free="sprint"]')) {
      this.sprint = e.pointerId
      el.closest('button')?.classList.add('sprinting')
    } else if (el.closest('button,input') || this.turn) return
    else
      this.turn = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        yaw: this.c.yaw,
        pitch: this.c.pitch,
        drag: e.button !== 0,
      }
    e.preventDefault()
    this.root.setPointerCapture(e.pointerId)
  }
  private move = (e: PointerEvent) => {
    if (this.panel) return
    if (this.stick?.id === e.pointerId) {
      const rect = this.root.querySelector('[data-stick]')!.getBoundingClientRect(),
        r = Math.max(12, rect.width * 0.31)
      const x = (e.clientX - rect.x - rect.width / 2) / r,
        z = (e.clientY - rect.y - rect.height / 2) / r,
        d = Math.max(1, Math.hypot(x, z))
      this.stick.x = x / d
      this.stick.z = z / d
      this.root.querySelector<HTMLElement>('[data-knob]')!.style.transform =
        'translate(' + (x * r) / d + 'px,' + (z * r) / d + 'px)'
    }
    const cur = this.turn
    if (cur?.id === e.pointerId) {
      const dx = e.clientX - cur.x,
        dy = e.clientY - cur.y
      if (Math.hypot(dx, dy) > 6) cur.drag = true
      if (cur.drag) {
        this.c.yaw = cur.yaw - (dx * 4.4) / Math.max(540, innerWidth)
        this.c.pitch = clamp(cur.pitch + (dy * 2.5) / innerHeight, -0.42, 1)
      }
    }
  }
  private release = (e: PointerEvent) => {
    if (this.stick?.id === e.pointerId) {
      this.stick = undefined
      this.root.querySelector<HTMLElement>('[data-knob]')!.style.transform = ''
    }
    if (this.sprint === e.pointerId) {
      this.sprint = -1
      this.root.querySelector('.sprinting')?.classList.remove('sprinting')
    }
    if (this.turn?.id !== e.pointerId) return
    const tap = !this.turn.drag && e.type === 'pointerup'
    this.turn = undefined
    if (!tap || this.c.mode === 'observe' || this.panel) return
    const label = this.s.delta?.inside ? undefined : this.hud.landmark(e.clientX, e.clientY)
    const dest = label ?? this.view.ground(e.clientX, e.clientY)
    this.panTo =
      this.p.motion && label && dist(this.s.animals[0], label) > 5
        ? facing(this.s.animals[0], label)
        : undefined
    if (dest) {
      this.toward = false
      if (this.s.delta?.inside) {
        this.s.delta.stop = -1
        this.s.destination = bound({ x: dest.x, z: dest.z })
      } else this.s.destination = walkable(this.s.animals[0], dest)
    }
  }
  private mark(x: number, z: number) {
    if (!Number.isFinite(x + z)) return
    if (this.s.delta?.inside) {
      const q = bound({ x: x * 0.75, z: z * 0.75 }),
        i = nearby(q)
      this.s.delta.stop = -1
      const b = banks[i] || q
      this.s.waypoint = { x: b.x, z: b.z, name: banks[i]?.name || '标记地点' }
      this.toward = false
      this.s.destination = undefined
      this.leaveObservation()
      this.show('')
      say(this.s, '已标记' + this.s.waypoint.name + ' · 点前往出发')
      return
    }
    const p = { x: clamp(x, -LIMIT, LIMIT), z: clamp(z, -LIMIT, LIMIT) }
    const dest = nearest(p, [...dynamicSites(this.s), ...this.s.sites], () => true, 8.5)
    this.toward = false
    this.s.destination = undefined
    this.s.waypoint = dest ? { x: dest.x, z: dest.z, name: dest.name } : { ...p, name: '标记地点' }
    this.leaveObservation()
    this.show('')
    say(
      this.s,
      '已标记' + this.s.waypoint.name + ' · ' + Math.round(dist(this.s.animals[0], this.s.waypoint)) + ' 米'
    )
  }
  private leaveObservation() {
    if (this.c.mode === 'observe') this.c = { ...this.original, mode: 'follow', focus: 0 }
    this.hide(false)
  }
  private observe(id: number) {
    if (this.c.mode !== 'observe') this.original = this.c
    const a = this.s.animals.find((a) => a.id === id) ?? this.s.animals[0]
    this.c = { mode: 'observe', focus: a.id, yaw: a.yaw + 2.34, pitch: 0.02, zoom: 0 }
    this.s.destination = undefined
    this.show('')
  }
  private go(key: string): void {
    const { s, c, p } = this
    this.music.unlock()
    if (webPreview && s.generation > 1) {
      if (key === 'preview-new') {
        if (!window.confirm('重新建立这个家族？当前进度会留一份本机备份，建议先导出。')) return
        if (this.replace(fresh(this.mode))) this.show('')
        return
      }
      if (!['export', 'home'].includes(key)) return
    }
    if (this.movie) {
      this.movieOrder(key)
      return
    }
    if (
      s.status === 'ended' &&
      !['reset', 'restart', 'home', 'pause', 'export', 'import', 'resume'].includes(key)
    )
      return
    if (s.status === 'victory' && key === 'log' && s.eco?.saga) {
      s.status = 'playing'
      this.show('log')
      return
    }
    if (s.status === 'victory' && !['resume', 'home', 'pause', 'export'].includes(key)) return
    if (this.bookOrigin && (key === 'pause' || key === 'log' || key === 'current')) {
      this.show(key === 'pause' ? this.bookOrigin.key : 'log')
      return
    }
    if (key.startsWith('bio:') && (this.panel === 'herd' || this.panel === 'log')) {
      this.show('log', Number(key.slice(4)))
      return
    }
    if (key === 'pause') key = this.panel ? (this.panel === 'reset' ? 'back' : 'resume') : 'back'
    if (key === 'back') {
      this.show('pause')
      return
    }
    if (key === 'resume' || key === this.panel) {
      if (!this.sample && !s.delta?.inside) awaken(s)
      if (s.status === 'ended') {
        this.show('ended')
        return
      }
      if (s.status === 'victory') s.status = 'playing'
      this.show('')
      this.save()
      return
    }
    if (s.status === 'playing') {
      const d = s.delta,
        a = s.animals[0]
      if (['fight', 'stance', 'tend'].includes(key)) {
        if (this.panel && this.panel !== 'herd') return
        if (this.panel === 'herd' && key === 'fight') return
        if (!this.panel) this.leaveObservation()
        order(s, key)
        if (key === 'fight' && p.motion && s.battle?.swing && this.c.mode !== 'wide') {
          // Prefer the open side opposite a flanking relative. Manual
          // steering cancels the orbit in the next frame.
          const diff = this.c.yaw - a.yaw
          const side = Math.atan2(Math.sin(diff), Math.cos(diff)) < -0.52 ? -1 : 1
          this.panTo = a.yaw + side * (innerWidth < innerHeight ? 0.8 : 1.16)
        }
        if (this.panel) {
          this.show('herd')
          this.toast(s.feed)
        }
        return
      }
      if (key === 'followpin' && s.waypoint) {
        const w = s.waypoint
        s.waypoint = undefined
        if (d?.inside) {
          const i = nearby(w)
          if (i >= 0) return this.go('bank:' + i)
          s.destination = { x: w.x, z: w.z }
        } else {
          if (dist(w, s.sites[ford]) < 1) return this.go('ford')
          s.destination = walkable(a, w)
        }
        if (p.motion) this.panTo = facing(a, w)
        say(s, '正前往' + w.name + ' · 移动可中止')
        return
      }
      if (key.startsWith('bankpin:') && d?.inside) {
        const b = banks[Number(key.slice(8))]
        if (b) this.mark(b.x / 0.75, b.z / 0.75)
        return
      }
      if (key === 'use' && d?.inside && s.prompt === '打开地图选巢') {
        this.show('map')
        return
      }
      if (key === 'river' || (key === 'use' && d?.inside && s.prompt === '返回草原')) {
        this.show('river')
        return
      }
      if (key === 'ford' && !d?.inside) {
        this.toward = true
        const b = s.sites[ford]
        this.leaveObservation()
        this.show('')
        s.waypoint = { x: b.x, z: b.z, name: '河谷渡口' }
        s.destination = walkable(a, s.waypoint)
        if (p.motion) this.panTo = facing(a, b)
        say(s, '正前往南岸浅滩 · 到岸确认迁居，移动可中止', true)
        return
      }
      if (key === 'cross') {
        this.cross()
        return
      }
      if (d?.inside) {
        if (key === 'guide' || key.startsWith('bank:')) {
          const id = key === 'guide' ? objective(s).id : Number(key.slice(5)),
            b = banks[id]
          if (!b) return
          if (key !== 'guide') {
            this.toward = id === 3
            d.stop = id
            d.swim = undefined
          }
          s.waypoint = undefined
          const target = d.swim ? eddy(d) : key === 'guide' && d.prey && !d.raid ? d.prey : b
          this.leaveObservation()
          if (this.panel) this.show('')
          s.destination = { x: target.x, z: target.z }
          if (p.motion && dist(a, target) > 3) this.panTo = facing(a, target)
          deltaHints(s)
          return
        }
        if (
          ['play', 'care', 'call', 'use', 'formation', 'snack', 'charge', 'path:0', 'path:1'].includes(key)
        ) {
          if (this.panel && key !== 'snack') return
          if (this.panel) this.show('')
          if (this.c.mode === 'observe') this.leaveObservation()
          deltaOrder(s, key)
          if (d.swim && key === 'play' && p.motion) this.panTo = facing(a, eddy(d))
          if ((s.status as string) === 'victory') {
            this.paint()
            this.show('victory')
          }
          this.save()
          return
        }
        if (['pace', 'play', 'team'].includes(key)) return
      }
    }
    if (['help', 'log', 'map', 'world', 'herd', 'reset'].includes(key)) {
      this.show(key as FreePanel)
      return
    }
    if (key === 'provisions' && this.panel === 'herd') {
      toggleProvisions(s)
      updateHints(s)
      this.show('herd')
      this.toast(s.feed)
      return
    }
    if (key === 'road:quiet' && this.panel === 'log') {
      roadOrder(s, key)
      this.show('log')
      return
    }
    if (!this.panel && (key.startsWith('road:') || key === 'pace' || key === 'use') && roadOrder(s, key)) {
      if (
        this.p.motion &&
        s.road?.event?.choice !== undefined &&
        s.destination &&
        dist(s.animals[0], s.destination) > s.road.event.radius
      )
        this.panTo = facing(s.animals[0], s.destination)
      this.paint()
      this.save()
      return
    }
    if (key === 'assist') {
      if (this.lost || s.status !== 'playing' || this.panel !== 'log' || this.bookOrigin) return
      const offer = assistance(s)
      if (!offer || offer.blocked || !assist(s)) return
      this.leaveObservation()
      updateHints(s)
      this.show('')
      this.save()
      return
    }
    if (key === 'settle:home' || key === 'settle:new') {
      if (this.lost || s.status !== 'playing' || this.panel !== 'log' || this.bookOrigin) return
      const site = setHomeward(s, key === 'settle:new')
      if (!site) return
      this.leaveObservation()
      this.show('')
      if (this.p.motion) this.panTo = facing(s.animals[0], site)
      s.destination = walkable(s.animals[0], site)
      this.save()
      return
    }
    if (key.startsWith('visit:') && this.panel === 'log') {
      if (this.lost || s.status !== 'playing') return
      const relative = s.lineage?.members.find((k) => k.id === Number(key.slice(6)))
      if (!relative?.aid || !kinAid(s, relative)) return
      const site = s.sites[relative.aid.site]
      this.leaveObservation()
      this.show('')
      if (this.p.motion) this.panTo = facing(s.animals[0], site)
      s.destination = walkable(s.animals[0], site)
      return
    }
    if (key === 'path:0' || key === 'path:1') {
      if (
        this.lost ||
        s.status !== 'playing' ||
        s.eco?.saga?.choice !== -1 ||
        (this.panel && this.panel !== 'log')
      )
        return
      this.leaveObservation()
      order(s, key)
      updateHints(s)
      if (s.eco.saga.choice === -1) {
        this.toast(s.feed)
        return
      }
      if (this.panel) this.show('')
      this.save()
      return
    }
    if (key.startsWith('nest:')) {
      const target = nestOrder(s, key.slice(5))
      if (target) {
        this.leaveObservation()
        if (this.panel) this.show('')
        if (this.p.motion) this.panTo = facing(s.animals[0], target)
      }
      this.save()
      return
    }
    if (key === 'guide') {
      if (s.waypoint && dist(s.waypoint, s.sites[ford]) < 1) return this.go('ford')
      const target = wayfinder(s)?.point
      if (!target) return
      this.leaveObservation()
      if (this.panel) this.show('')
      if (this.p.motion) this.panTo = facing(s.animals[0], target)
      s.destination = walkable(s.animals[0], target)
      const site = s.sites.find((d) => d === target)
      if (site && ['grass', 'well', 'pond'].includes(site.kind) && !s.waypoint && target !== guidePoint(s))
        this.supply = { site, target: s.destination }
      return
    }
    if (key === 'home') {
      this.close()
      this.home()
      return
    }
    if (key === 'restart') {
      if (this.panel !== 'reset') return
      if (!this.replace(this.sample ? familySample(this.sample) : fresh(this.mode))) return
      this.show(this.sample === 'hunt' ? 'herd' : this.sample ? 'log' : '')
      return
    }
    if (key === 'export') {
      const url = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }))
      download(
        url,
        (this.sample ? '野渡-独立试玩-第' : s.pride ? '野渡-母狮狩猎-第' : '野渡-角马安家-第') +
          s.generation +
          '代.json'
      )
      setTimeout(() => URL.revokeObjectURL(url), 6000)
      return
    }
    if (key === 'import') {
      if (!this.sample) this.upload()
      return
    }
    if (key === 'sound') {
      p.muted = !p.muted
      this.music.sync()
      if (!this.sample) this.settings()
      return
    }
    if (key === 'hide') {
      this.hide(true)
      return
    }
    if (key === 'photo') {
      this.paint()
      download(gameRenderer().domElement.toDataURL('image/png'), '野渡-草原-' + Math.floor(s.t) + '秒.png')
      this.toast('已保存无界面的草原照片')
      return
    }
    if (key === 'camera') {
      if (c.mode === 'follow') {
        c.mode = 'wide'
        c.zoom = 0
        c.pitch = 0
      } else if (c.mode === 'wide') this.observe(s.animals[0].id)
      else this.leaveObservation()
      return
    }
    if (key.startsWith('observe:')) {
      this.observe(Number(key.split(':')[1]))
      return
    }
    if (key === 'clear') {
      s.waypoint = undefined
      this.show('')
      return
    }
    if (key.startsWith('travel:') || key.startsWith('point:')) {
      const [, x, z] = key.split(':')
      this.mark(Number(x), Number(z))
      if (key.startsWith('travel:') && s.waypoint) {
        if (dist(s.waypoint, s.sites[ford]) < 1) return this.go('ford')
        s.destination = walkable(s.animals[0], s.waypoint)
        if (this.p.motion) this.panTo = facing(s.animals[0], s.waypoint)
        say(s, '正前往' + s.waypoint.name + ' · 移动可中止')
      }
      return
    }
    if (key === 'rename') {
      const v = this.modal.querySelector<HTMLInputElement>('[data-name]')?.value.trim(),
        k = child(s)
      if (!k || !v || !/^[\u3400-\u9fffA-Za-z0-9]{1,6}$/.test(v)) {
        this.toast('请用 1–6 个汉字、字母或数字')
        return
      }
      if (v !== k.name) {
        say(s, k.name + ' 有了新名字 · ' + v, true)
        k.name = v
        kin(s, k)
      }
      this.show('herd')
      this.toast('它叫' + v + '了')
      return
    }
    if (key.startsWith('family:') || key === 'team') {
      const shortcut = key === 'team'
      if (
        this.lost ||
        s.status !== 'playing' ||
        (this.panel && this.panel !== 'herd') ||
        (!shortcut && this.panel !== 'herd')
      )
        return
      if (shortcut && (!s.pride || !teamHint(s))) return
      const hunting = away(s)
      order(s, key)
      updateHints(s)
      if (shortcut || hunting !== away(s)) {
        this.leaveObservation()
        if (this.panel) this.show('')
        if (!hunting && away(s) && this.p.motion) {
          const prey = s.animals.find((a) => a.id === s.pride?.team?.target)
          // Frame the run from the side, leaving the player free to move or turn.
          if (prey) this.panTo = facing(s.animals[0], prey) + 0.48 * Math.min(innerWidth / innerHeight, 1.56)
        }
        this.save()
      } else {
        // Keep the roster open for consecutive assignments. show() saves and restores the scroll position.
        this.show('herd')
        const message = this.modal.querySelector<HTMLElement>('[data-orders]')
        if (message && s.feed) message.textContent = s.feed
      }
      return
    }
    if (key === 'snack' && (this.panel === 'herd' || this.panel === 'log')) {
      if (this.bookOrigin || this.lost || !this.modal.querySelector('[data-free="snack"]')) return
      order(s, key)
      updateHints(s)
      this.show(this.panel)
      this.toast(s.feed)
      return
    }
    if (key.startsWith('quarry:') && this.panel === 'herd' && s.pride) {
      order(s, key)
      this.show('herd')
      this.toast(s.feed)
      return
    }
    if (key.startsWith('lesson:')) {
      order(s, key)
      this.show('herd')
      return
    }
    if (this.panel || key === 'sprint') return
    this.leaveObservation()
    const previous = s.eco?.saga?.tactic && guidePoint(s)
    order(s, key)
    if (
      (key === 'use' || key === 'call') &&
      s.eco?.saga?.tactic &&
      this.p.motion &&
      !this.held.size &&
      !this.stick &&
      !this.turn &&
      !s.destination
    ) {
      const aim = guidePoint(s)
      if (aim && aim !== previous && dist(s.animals[0], aim) > 1) {
        const delta = facing(s.animals[0], aim) - this.c.yaw
        const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
        if (Math.abs(angle) > 0.24) this.panTo = this.c.yaw + 0.88 * angle
      }
    }
    updateHints(s)
    if (s.status === 'victory') {
      this.paint()
      this.show('victory')
    }
    if (['use', 'call', 'care', 'snack', 'play'].includes(key)) this.save()
  }
  private upload() {
    const field = document.createElement('input')
    field.type = 'file'
    field.accept = '.json,application/json'
    field.onchange = async () => {
      const f = field.files?.[0]
      if (!f) return
      try {
        if (f.size > 360000) throw Error()
        const s = parse(await f.text())
        if (!!s.pride !== (this.mode === 'lion')) {
          this.toast('请从' + (s.pride ? '母狮狩猎' : '角马安家') + '导入这份进度')
          return
        }
        if (this.closed || !['pause', 'ended'].includes(this.panel)) return
        if (
          !window.confirm(
            '载入' +
              region(s) +
              '第 ' +
              s.generation +
              ' 代的家族存档？将替换' +
              (s.pride ? '母狮' : '角马') +
              '家族的当前进度。'
          )
        )
          return
        if (webPreview && s.generation > 1) {
          this.toast('高代存档请从主菜单的「存档与迁移」导入')
          return
        }
        if (!this.replace(s)) return
        this.show('pause')
        this.toast(region(s) + ' · ' + s.animals[0].name + '一家已归来')
      } catch {
        this.toast('无法识别这份家族存档，原进度已保留')
      }
    }
    field.click()
  }
  private replace(s: Savanna) {
    if (!this.sample && !storeRange(s, true)) {
      this.toast('旧档已保留。请检查其他窗口或本机存储空间')
      return false
    }
    this.toward = false
    this.s = s
    this.readOnly = false
    if (!this.sample) awaken(s)
    this.panTo = undefined
    this.c = camera()
    if (s.pride) this.c.yaw = s.animals[0].yaw
    this.original = camera()
    this.saved = s.t
    this.paint()
    return true
  }
  close() {
    if (this.closed) return
    this.save()
    this.movie?.hud.dispose()
    this.movie = undefined
    this.closed = true
    this.ctrl.abort()
    this.reset()
    cancelAnimationFrame(this.raf)
    this.music.move(undefined)
    this.view.dispose()
    gameRenderer().renderLists.dispose()
    this.hud.dispose()
  }
}
