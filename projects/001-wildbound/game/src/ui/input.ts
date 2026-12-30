import { idle } from '../core/model'
import { clamp } from '../core/math'
import type { HUD } from './hud'
const bindings: Record<string, string> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'gather',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyE: 'call',
  KeyJ: 'jump',
  KeyW: 'up',
  ArrowUp: 'up',
  KeyX: 'down',
}
export class Controls {
  keys = new Set<string>()
  pressed = new Map<number, string>()
  stick = -1
  private jumpQueued = false
  abort = new AbortController()
  constructor(
    public hud: HUD,
    public allow: () => boolean,
    call: () => void
  ) {
    const opts = { signal: this.abort.signal }
    document.addEventListener(
      'keydown',
      (e) => {
        if (!allow() || e.metaKey || e.ctrlKey || e.altKey) return
        const key = bindings[e.code]
        if (!key || (key === 'jump' && !hud.r.action)) return
        e.preventDefault()
        if (e.repeat) return
        this.keys.add(key)
        if (key === 'call' && !hud.r.action?.arena) call()
        if (key === 'jump') this.jumpQueued = true
        this.refresh()
      },
      opts
    )
    document.addEventListener(
      'keyup',
      (e) => {
        this.keys.delete(bindings[e.code])
        this.refresh()
      },
      opts
    )
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!allow() || e.button > 0) return
        const el = e.target as HTMLElement,
          btn = el.closest<HTMLElement>('[data-hold]')
        if (btn) {
          const key = btn.dataset.hold!
          this.pressed.set(e.pointerId, key)
          if (key === 'call' && !hud.r.action?.arena) call()
          if (key === 'jump') this.jumpQueued = true
          btn.setPointerCapture(e.pointerId)
          e.preventDefault()
          this.refresh()
        } else if (!el.closest('button') && this.stick < 0 && el.closest('.hud')) {
          this.stick = e.pointerId
          const pad = el.closest<HTMLElement>('[data-joystick]')?.getBoundingClientRect()
          hud.touch = {
            x: pad ? pad.left + pad.width / 2 : e.clientX,
            y: pad ? pad.top + pad.height / 2 : e.clientY,
            dx: 0,
            dy: 0,
            radius: pad ? pad.width * 0.36 : 50,
            anchored: !!pad,
          }
          this.drag(e)
          el.setPointerCapture(e.pointerId)
          e.preventDefault()
        }
      },
      opts
    )
    document.addEventListener('pointermove', (e) => this.drag(e), opts)
    const release = (e: PointerEvent) => {
      if (e.pointerId === this.stick) {
        hud.touch = undefined
        this.stick = -1
      }
      this.pressed.delete(e.pointerId)
      this.refresh()
    }
    document.addEventListener('pointerup', release, opts)
    document.addEventListener('pointercancel', release, opts)
    document.addEventListener('lostpointercapture', release, opts)
  }
  private drag(e: PointerEvent) {
    const { touch, r } = this.hud
    if (e.pointerId !== this.stick || !touch) return
    const x = e.clientX - touch.x,
      y = touch.y - e.clientY
    if (r.action?.arena) {
      const distance = Math.max(touch.radius, Math.hypot(x, y))
      touch.dx = x / distance
      touch.dy = y / distance
    } else {
      touch.dx = clamp(x / touch.radius, -1, 1)
      touch.dy = 0
    }
    if (!touch.anchored) {
      touch.x = e.clientX - touch.dx * touch.radius
      if (r.action?.arena) touch.y = e.clientY + touch.dy * touch.radius
    }
  }
  refresh() {
    document
      .querySelectorAll<HTMLElement>('[data-hold]')
      .forEach((e) => e.classList.toggle('held', this.on(e.dataset.hold!)))
  }
  on(k: string) {
    if (this.keys.has(k)) return true
    for (const v of this.pressed.values()) if (v === k) return true
    return false
  }
  sample() {
    const c = idle()
    c.axis = Number(this.on('right')) - Number(this.on('left')) || (this.hud.touch?.dx ?? 0)
    if (this.hud.r.action) {
      c.jump = this.jumpQueued
      this.jumpQueued = false
    }
    if (this.hud.r.action?.arena) {
      c.vertical =
        Number(this.on('up')) - Number(this.on('down') || this.on('brake')) || (this.hud.touch?.dy ?? 0)
      this.hud.aim(c.axis, c.vertical)
      return c
    }
    c.vertical = Number(this.on('up')) - Number(this.on('down'))
    c.sprint = this.on('sprint') || (!this.hud.r.planes && this.on('up'))
    c.gather = this.on('gather')
    c.brake = this.on('brake')
    return c
  }
  reset() {
    this.jumpQueued = false
    this.keys.clear()
    this.pressed.clear()
    this.stick = -1
    this.hud.touch = undefined
    this.refresh()
  }
  dispose() {
    this.abort.abort()
    this.reset()
  }
}
