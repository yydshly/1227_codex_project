import type { HUD } from './hud'
import { icon } from './icons'
import { clamp } from '../core/math'
import { EDGE } from '../core/routes'

export function actionInstruments() {
  return `
    <div class="encounter-clock">
      <header><b id="trialTitle"></b><span id="trialScore"></span><strong id="trialTime"></strong></header>
      <div aria-hidden="true"><i id="trialBar"></i><b id="trialZone"></b><b id="trialCursor"></b></div>
      <p id="trialTask"></p>
    </div>
    <div id="trialNote" class="encounter-note" role="status"></div>
    <div class="arena-pad" data-joystick aria-hidden="true">
      ${['up', 'right', 'down', 'left'].map((i) => icon(i)).join('')}
      <i id="stickKnob"></i>
    </div>
    <div id="trialHelp" class="encounter-help"></div>`
}

export function jumpControl() {
  return `<button class="skill vault" aria-label="跳跃" aria-keyshortcuts="J" data-hold="jump" id="jumpButton">
    ${icon('leap')}${icon('charge')}<span id="jumpLabel">跳跃</span><kbd>J</kbd>
    <svg class="charge-ring" viewBox="0 0 46 46" aria-hidden="true"><circle id="jumpRefill" cx="23" cy="23" r="21" pathLength="100"/></svg>
  </button>`
}

export class ActionDisplay {
  private touch = matchMedia('(pointer: coarse)').matches
  private mode = ''
  private axis = 0
  private vertical = 0
  private pad: HTMLElement
  constructor(private hud: HUD) {
    this.pad = hud.refs.stickKnob
  }
  aim(x: number, y: number) {
    if (this.axis === x && this.vertical === y) return
    this.axis = x
    this.vertical = y
    const len = Math.max(1, Math.hypot(x, y))
    this.pad.style.transform = 'translate(' + (x * 82) / len + '%,' + (-y * 82) / len + '%)'
  }
  private track(left: number, right: number, player: number) {
    const { trialZone, trialCursor } = this.hud.refs
    const start = clamp(left, 0, 1)
    trialZone.style.left = start * 100 + '%'
    trialZone.style.width = (clamp(right, 0, 1) - start) * 100 + '%'
    trialCursor.style.left = clamp(player, 0, 1) * 100 + '%'
  }
  frame() {
    const { r, refs } = this.hud,
      a = r.action!
    const { rush, barrier, arena } = a
    const mode = arena?.kind ?? (rush ? 'rush' : barrier ? 'barrier' : 'route')
    const text = (id: string, value: string) => this.hud.text(id, value)
    const field = refs.instruments
    if (mode !== this.mode) {
      if (arena || this.mode === 'gather' || this.mode === 'defend') this.aim(0, 0)
      this.mode = field.dataset.actionMode = mode
      field.classList.toggle('in-arena', !!arena)
      refs.jumpButton.ariaLabel = arena ? '冲撞' : '跳跃'
    }

    let progress = 0,
      title = '',
      score = '',
      remaining = '',
      task = '',
      help = '',
      tone = ''
    const ready = a.cooldown <= 0
    if (arena) {
      const defend = arena.kind === 'defend'
      title = a.title
      score = arena.score + ' / ' + arena.goal
      remaining = this.seconds(arena.time)
      progress = arena.time / arena.duration
      task = defend ? '跑出中心圈，迎面撞开猎手' : '靠近发光的补给'
      help = this.touch ? '拖动摇杆移动，松手后点冲撞自动瞄准' : 'WASD 移动 · J 冲撞'
      if (arena.time < 3) tone = 'warning'
    } else if (rush) {
      const distance = r.x - rush.x
      const safe = Math.abs(distance) >= rush.radius
      this.track(
        0.5 + (rush.x - rush.radius) / (2 * EDGE),
        0.5 + (rush.x + rush.radius) / (2 * EDGE),
        0.5 + r.x / (2 * EDGE)
      )
      // Adjacent to a road edge there is just one viable escape direction.
      const right =
        rush.x - rush.radius < -EDGE ||
        (rush.x + rush.radius <= EDGE && (distance > 0.1 || (Math.abs(distance) <= 0.1 && rush.x <= 0)))
      title = a.title
      score = rush.wave + ' / ' + rush.total
      remaining = this.seconds(rush.time)
      progress = rush.time / rush.duration
      tone = safe ? 'safe' : 'warning'
      task =
        rush.time <= 0
          ? a.good
            ? a.combo >= 2
              ? '闪避成功 · ' + a.combo + ' 连击'
              : '闪避成功'
            : '扑击命中'
          : safe
            ? '安全 · 留在红区外'
            : right
              ? this.touch
                ? '向右躲开 →'
                : '向右躲开　D →'
              : this.touch
                ? '← 向左躲开'
                : '← A　向左躲开'
      help = this.touch ? '左右拖动，跳跃躲不开扑击' : '按 A / D 横移，跳跃躲不开扑击'
    } else if (barrier) {
      const d = Math.max(0, barrier.s - r.s)
      const window = r.v * 0.92
      const now = d <= window
      this.track(1 - window / 25, 1, 1 - d / 25)
      title = a.title
      remaining = Math.ceil(d) + ' m'
      progress = d / 25
      tone = a.jump > 0 ? 'safe' : now ? 'leap' : ''
      task =
        d <= 0
          ? a.good
            ? '成功跃过'
            : '未能跃过'
          : a.jump > 0
            ? '腾空中'
            : now
              ? this.touch
                ? '现在跳跃'
                : '现在跳跃 · J'
              : '白点进绿区时跳跃'
      if (d > 0 && a.jump === 0) help = this.touch ? '靠近时点跳跃' : '靠近时按 J 或点跳跃'
    }
    if (mode !== 'route') {
      text('trialTitle', title)
      text('trialScore', score)
      text('trialTime', remaining)
      text('trialTask', task)
      refs.trialBar.style.transform = 'scaleX(' + clamp(progress, 0, 1) + ')'
    }
    text('trialHelp', help)
    if (field.dataset.tone !== tone) field.dataset.tone = tone
    const feedback =
      a.flash > 0 && !rush ? a.feedback + (a.combo >= 2 && a.good ? '　' + a.combo + ' 连击' : '') : ''
    text('trialNote', feedback)
    refs.trialNote.classList.toggle('bad', !a.good)
    field.classList.toggle('has-feedback', !!feedback)
    refs.jumpButton.classList.toggle('recovering', !ready)
    text('jumpLabel', ready ? (arena ? '冲撞' : '跳跃') : this.seconds(a.cooldown))
    refs.jumpRefill.style.strokeDashoffset = String(100 * clamp(a.cooldown / 1.25, 0, 1))
  }
  private seconds(t: number) {
    return (Math.ceil(Math.max(0, t) * 10) / 10).toFixed(1) + ' s'
  }
}
