import { stateNames } from '../core/family'
import { isDay, objective } from '../core/challenge'
import { marker, alertText } from '../core/signals'
import { round, icon } from './icons'
import { actionInstruments, jumpControl, ActionDisplay } from './action'
import type { Run } from '../core/run'
import { clamp, clock, fmt } from '../core/math'
import { species } from '../data'
import type { Panorama } from '../view/panorama'
import { isDanger } from '../core/run'
import type { Profile } from '../platform/save'
import type { Item } from '../core/routes'
const meter = (id: string, name: string, i: string) =>
  `<div class="meter ${id}">${icon(i)}<span>${name}</span><em><i id="${id}"></i></em><strong id="${id}Text"></strong></div>`
const control = (id: string, i: string, name: string, key: string) =>
  `<button class="skill" aria-label="${name}" data-hold="${id}">${icon(i)}<span>${name}</span><kbd>${key}</kbd></button>`
export function hud(r: Run, p: Profile) {
  return `<section class="hud opening" id="instruments">
    <div class="runstats glass">
      <div class="amount">${icon('herd')}<b id="herd">3</b><span>族群</span>
      <span class="token">${icon('shield')}<strong id="guard">0</strong></span>
      <span class="token gold">${icon('amber')}<strong id="amber">0</strong></span></div>
      ${meter('water', r.energyName, 'drop')}${meter('energy', '体力', 'bolt')}
    </div>
    <button id="kin" class="kin-contact glass" data-action="comfort" aria-label="安抚${r.foalName}" title="安抚 · ${r.energyName} −4，体力 +12">${icon('heart')}<span><b>${r.foalName} <strong id="bond"></strong></b><small id="feeling"></small></span><em id="careLabel"></em></button>
    <div id="welcome" class="welcome"></div>
    ${r.story ? '<div id="caption" class="film-caption" aria-live="polite"></div>' : ''}
    <div class="journey glass"><div><b id="stage"></b><span id="metres"></span></div>
      <div class="distance"><i id="advance"></i>${r.path.rest.map((a) => '<em style="left:' + (a / r.path.length) * 100 + '%"></em>').join('')}</div>
      <div class="small"><span id="weather"></span><span id="time"></span></div></div>
    <div class="runtools">${round('framing', '切换视角 V', 'eye')}${round('photo', '摄影模式')}${round('sound', p.muted ? '开启声音' : '关闭声音', p.muted ? 'mute' : 'volume')}${round('pause', '暂停')}</div>
    <span class="signal" id="signal" role="status"></span>
    <div class="move">${round('help', '操作说明', 'help')}
      <div class="dpad">${control('left', 'left', '向左', 'A')}${control('brake', 'down', '减速', 'S')}${control('right', 'right', '向右', 'D')}</div></div>
    ${r.planes ? `<div class="climb">${control('up', 'up', '上升', 'W')}<span id="level"></span>${control('down', 'down', '下降', 'X')}</div>` : ''}
    <div class="skills">${control('call', 'signal', '呼唤', 'E')}${control('gather', 'shield', '聚拢', '空格')}${r.action ? jumpControl() : ''}${control('sprint', 'wind', '冲刺', 'Shift')}</div>
    ${r.action ? actionInstruments() : ''}
    <div id="hint" class="hint"></div>
  </section>`
}
type Label = [number, number, number, number]
export class HUD {
  ctx: CanvasRenderingContext2D
  canvas: HTMLCanvasElement
  refs: Record<string, HTMLElement> = {}
  texts: Record<string, string> = {}
  boxes: Label[] = []
  fixed: Label[] = []
  signalRect?: Label
  private actions?: ActionDisplay
  touch?: { x: number; y: number; dx: number; dy: number; radius: number; anchored: boolean }
  w = 0
  h = 0
  constructor(
    public r: Run,
    public v: Panorama,
    public profile: Profile,
    root: HTMLElement
  ) {
    root.innerHTML = hud(r, profile)
    this.canvas = document.getElementById('overlay') as HTMLCanvasElement
    this.ctx = this.canvas.getContext('2d')!
    root.querySelectorAll<HTMLElement>('[id]').forEach((el) => (this.refs[el.id] = el))
    this.refs.call = root.querySelector('[data-hold="call"]')!
    this.refs.dash = root.querySelector('[data-hold="sprint"] span')!
    this.refs.cool = root.querySelector('[data-hold="call"] span')!
    if (r.action) this.actions = new ActionDisplay(this)
  }
  aim(x: number, y: number) {
    this.actions?.aim(x, y)
  }
  text(id: string, s: string | number) {
    const value = String(s)
    if (value !== this.texts[id]) {
      this.refs[id].textContent = value
      this.texts[id] = value
    }
  }
  resize(w: number, h: number) {
    this.w = w
    this.h = h
    this.signalRect = undefined
    this.refs.kin.style.top = this.refs.kin.previousElementSibling!.getBoundingClientRect().bottom + 6 + 'px'
    this.fixed = [
      ...document.querySelectorAll<HTMLElement>(
        '.hud .glass,.hud .runtools,.hud .move,.hud .skills,.hud .climb'
      ),
    ].map((el) => this.bounds(el))
    const d = Math.min(2, devicePixelRatio || 1)
    this.canvas.width = w * d
    this.canvas.height = h * d
    this.ctx.setTransform(d, 0, 0, d, 0, 0)
  }
  bounds(el: HTMLElement): Label {
    const { left, top, right, bottom } = el.getBoundingClientRect()
    return [left, top, right, bottom]
  }
  status() {
    const { r, refs } = this
    this.text('herd', r.group.length)
    const feeling = r.bondState,
      lost = feeling === 'lost'
    const mood = feeling === 'calm' && r.story ? r.story.ageName : stateNames[feeling]
    if (this.texts.feeling !== mood) {
      refs.kin.dataset.mood = feeling
      refs.kin.ariaLabel = (lost ? '呼唤' : '安抚') + r.foalName
      refs.kin.title = lost ? '呼唤或靠近' + r.foalName : '安抚 · ' + r.energyName + ' −4，体力 +12'
    }
    this.text('bond', r.bond)
    this.text('feeling', mood)
    this.text(
      'careLabel',
      lost
        ? r.cooldown > 0
          ? '靠近'
          : 'E 呼唤'
        : !r.foal
          ? '—'
          : r.careCooldown > 0
            ? Math.ceil(r.careCooldown) + 's'
            : 'F 安抚'
    )
    this.text('guard', r.shield)
    this.text('amber', r.pearls + (r.action?.medals ?? 0))
    for (const k of ['water', 'energy'] as const) {
      const value = Math.round(r[k])
      this.text(k + 'Text', value)
      refs[k].style.transform = 'scaleX(' + value / 100 + ')'
      refs[k].classList.toggle('low', value < 24)
    }
    this.text('stage', r.world.stages[r.stage])
    this.text('metres', fmt(r.s) + ' / ' + fmt(r.path.length) + ' m')
    this.text(
      'weather',
      r.world.id === 'sky' ? r.weather + ' · 编队 ' + Math.round(r.formation * 100) + '%' : r.weather
    )
    this.text('time', clock(r.elapsed))
    refs.advance.style.width = 100 * r.progress + '%'
    const near = r.path.rivers.find((a) => a.from < r.s + 48 && a.to > r.s)
    const message = alertText(r)
    if (message !== this.texts.signal) this.signalRect = undefined
    this.text('signal', message)
    if (message && !this.signalRect) this.signalRect = this.bounds(refs.signal)
    this.text('dash', r.exhausted ? '恢复中' : '冲刺')
    refs.signal.classList.toggle('show', !!message)
    refs.signal.classList.toggle('alarm', !!r.stray || r.hurt > 0)
    refs.call.classList.toggle('ready', !!r.stray || (!!r.hunt && !r.cooldown))
    refs.call.classList.toggle('waiting', r.cooldown > 0)
    this.text('cool', r.cooldown > 0 ? Math.ceil(r.cooldown) + 's' : '呼唤')
    if (r.planes) this.text('level', r.vertical > 0.45 ? '高层' : r.vertical < -0.45 ? '低层' : '中层')
    let hint = ''
    if (this.profile.tutorial && r.s < 130) {
      hint =
        r.s < 22
          ? r.action
            ? '准备闪避 · 左右拖动或按 A / D'
            : '自动前进 · 左右拖动或按 A / D'
          : r.s < 48
            ? r.planes
              ? '按 W / X 或左侧按钮升降'
              : '靠近同伴招募 · 绿色补给恢复体力'
            : r.s < 70
              ? r.world.help
              : r.s < 87
                ? '避开障碍或按住聚拢抵御碰撞'
                : '遇到追击按住冲刺'
    } else if (r.hunt) hint = '救下野群可得 2 枚琥珀 · 冲刺能摆脱追击'
    else if (r.fork) hint = '按所在半边选择路线 · 招募可额外获得琥珀'
    else if (r.storm) hint = r.cover > 0 ? '庇护中 · ' + Math.ceil(r.cover) + 's' : r.world.hazardHelp
    else if (near) hint = r.world.special
    if (this.profile.tutorial && r.s >= 69 && r.s < 95 && !r.care && r.foal)
      hint = '按 F 安抚' + r.foalName + ' · ' + r.energyName + ' −4，体力 +12'
    if (isDay(r.config.challenge) && !hint) hint = '每日同行 · ' + objective(r.config.seed)
    const caption = r.story && r.story.captionTime > 0 ? r.story.caption : ''
    if (r.story) this.text('caption', caption)
    this.text('hint', hint)
    refs.hint.hidden = !!caption || !hint
  }
  tag(x: number, y: number, txt: string, bg: string, fg: string, priority = false) {
    const { ctx: c, w, h } = this
    const font = w < 660 ? 12 : 13
    c.font = '600 ' + font + 'px "Microsoft YaHei", sans-serif'
    if (x < 0 || x > w) txt = (x < 0 ? '‹ ' : '') + txt + (x > w ? ' ›' : '')
    const width = c.measureText(txt).width + 19,
      hh = font + 12
    x = clamp(x, width / 2 + 5, w - width / 2 - 5)
    y = clamp(y, 12, h - 68)
    const left = x - width * 0.5
    // Place labels around actual controls, including mobile safe-area offsets.
    const floor = y
    for (let pass = 0; pass < 5; pass++) {
      const block = this.boxes.find(
        ([l, t, r, b]) => left + width >= l - 4 && left <= r + 4 && y + hh >= t - 4 && y <= b + 4
      )
      if (!block) break
      const next = block[3] + 6
      if (block[1] > h * 0.62) y = block[1] - hh - 6
      else if (priority || next - floor < Math.max(86, h * 0.22)) y = next
      else return
      if (pass === 4 && !priority) return
    }
    this.boxes.push([left, y, left + width, y + hh])
    c.fillStyle = bg
    c.strokeStyle = fg
    c.lineWidth = 1
    c.beginPath()
    c.roundRect(left, y, width, hh, hh * 0.5)
    c.fill()
    c.globalAlpha = 0.46
    c.stroke()
    c.globalAlpha = 1
    c.fillStyle = bg
    c.beginPath()
    c.moveTo(x - 3.5, y + hh - 0.5)
    c.lineTo(x, y + hh + 4)
    c.lineTo(x + 3.5, y + hh - 0.5)
    c.fill()
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(txt, x, y + hh * 0.51)
  }
  label(i: Item) {
    const { r, v, w } = this,
      d = i.s - r.s
    const danger = isDanger(i)
    if (i.used || d < -0.55 || d > (danger ? r.sight : r.supplySight)) return
    if (!this.profile.labels && !danger) return
    const at = v.project(i.x, v.itemY(i) + (i.kind === 'ally' || i.kind === 'cover' ? 3.24 : 2.24), i.s)
    if (at.clip) return
    const txt = marker(r, i)
    const color = danger
      ? '#ffdfc2'
      : i.kind === 'ally' || i.kind === 'rare'
        ? '#ffe3a6'
        : i.kind === 'food'
          ? '#d3ffad'
          : '#baf6ff'
    const limit = w < 660 ? 19 : 25
    if (d > limit && i.kind !== 'ally' && i.kind !== 'rare' && i.kind !== 'hunter') {
      if (
        at.x < 0 ||
        at.x > w ||
        this.boxes.some(([l, t, r, b]) => at.x >= l - 6 && at.x <= r + 6 && at.y >= t - 6 && at.y <= b + 6)
      )
        return
      const c = this.ctx
      c.beginPath()
      c.moveTo(at.x, at.y - 8)
      c.lineTo(at.x + 5, at.y - 2)
      c.lineTo(at.x, at.y + 4)
      c.lineTo(at.x - 5, at.y - 2)
      c.closePath()
      c.strokeStyle = '#2b171bc4'
      c.lineWidth = 2.4
      c.stroke()
      c.fillStyle = danger ? '#ff8760' : color
      c.fill()
      return
    }
    this.tag(at.x, at.y - 30, txt, danger ? '#74291ed9' : '#171620cc', color)
  }
  frame() {
    const { ctx: c, w, h, r, v } = this
    const pending = !!r.story?.pending
    this.refs.instruments.classList.toggle('in-scene', pending)
    c.clearRect(0, 0, w, h)
    if (pending) return
    const recalling = !!v.encounters?.close
    this.refs.instruments.classList.toggle('recalling', recalling)
    if (r.state === 'won') {
      this.refs.instruments.classList.add('arrived')
      if (v.outro > 0.65 && !this.texts.welcome) {
        this.text(
          'welcome',
          r.story?.line === 'home'
            ? r.family.leader + '与' + r.foalName + '抵达' + r.world.home
            : r.foal && !r.config.challenge
              ? r.family.leader + '带着' + r.foalName + '回家了。下一程，由' + r.foalName + '领队'
              : '抵达' + r.world.home + '　·　' + r.group.length + ' 位同伴安然归来'
        )
        if (r.story?.line === 'home') {
          const caption = document.createElement('small')
          caption.textContent = r.story.caption
          this.refs.welcome.append(caption)
        }
        this.refs.welcome.classList.add('show')
      }
      return
    }
    this.actions?.frame()
    if (r.action?.arena) {
      const { x, z } = r.action.arena
      const pt = v.arenaPoint(x, z)
      if (!pt.clip) this.leader(pt.x, pt.y - Math.min(w, h) * 0.032)
      this.stick()
      return
    }
    this.status()
    this.refs.instruments.classList.toggle('opening', v.opening)
    this.boxes.length = 0
    this.boxes.push(...this.fixed)
    if (this.signalRect) this.boxes.push(this.signalRect)
    if (v.opening || recalling) return
    if (r.hurt > 0.8 && this.profile.motion) {
      const grad = c.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, w * 0.63)
      grad.addColorStop(0, '#e8481800')
      grad.addColorStop(1, '#f3340c91')
      c.fillStyle = grad
      c.globalAlpha = (r.hurt - 0.8) * 0.82
      c.fillRect(0, 0, w, h)
      c.globalAlpha = 1
    }
    if (r.fork && r.fork.s > r.s + 2)
      for (const side of [-1, 1]) {
        const f = r.fork,
          pt = v.project(side * 7, r.y + 2.4, f.s)
        const safe = f.safe === side
        this.tag(
          pt.x,
          pt.y - 30,
          safe ? '补给 · 恢复' : '招募 · ' + species[f.type].name + ' +6',
          safe ? '#27574c' : '#7b4222',
          '#fff3ce'
        )
      }
    for (const i of r.active) this.label(i)
    const l = r.group[0]
    if (l) {
      const a = species[l.type]
      const pt = v.project(
        l.x,
        v.land.height(l.x, l.s) +
          l.y +
          (r.planes ? 1.1 : (a.id === 'elephant' ? 2.53 : a.id === 'deer' ? 3.67 : 2.99) * a.size),
        l.s
      )
      this.leader(pt.x, pt.y)
    }
    if (r.stray) {
      const pt = v.project(r.stray.x, r.stray.y + 2.4, r.stray.s)
      this.tag(pt.x, pt.y - 32, r.strayName, '#903821', '#ffecd1', true)
    }
    let previous = -5,
      offset = 0
    for (const n of r.notices) {
      const age = r.elapsed - n.time
      if (r.action?.flash && n.text === r.action.feedback) continue
      if (age > 1.7 || !['pick', 'join', 'rare', 'call'].includes(n.cue)) continue
      const pt = v.project(n.x, r.y + 1.2, r.s)
      offset = n.time - previous < 0.44 ? offset + 25 : 0
      previous = n.time
      const x = clamp(pt.x, 76, w - 76),
        y = pt.y - 24 - age * 52 + offset
      c.globalAlpha = clamp(2 - age * 1.22, 0, 1)
      c.font = 'bold ' + (w < 680 ? 16 : 21) + 'px "Microsoft YaHei", sans-serif'
      c.fillStyle = '#fff5c6'
      c.strokeStyle = '#532f21cc'
      c.lineWidth = 4
      c.textAlign = 'center'
      c.strokeText(n.text, x, y)
      c.fillText(n.text, x, y)
      c.globalAlpha = 1
    }
    this.stick()
  }
  private leader(x: number, y: number) {
    const c = this.ctx
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 11, y - 10)
    c.lineTo(x, y - 7)
    c.lineTo(x - 11, y - 10)
    c.closePath()
    c.fillStyle = '#ffe378'
    c.strokeStyle = '#532716e3'
    c.lineWidth = 2
    c.stroke()
    c.fill()
  }
  private stick() {
    if (this.touch && !this.touch.anchored) {
      const { x, y, dx, dy } = this.touch,
        c = this.ctx
      c.lineWidth = 2
      c.strokeStyle = '#fff5d5bb'
      c.fillStyle = '#39251d42'
      c.beginPath()
      c.arc(x, y, 39, 0, Math.PI * 2)
      c.fill()
      c.stroke()
      c.beginPath()
      c.arc(x + dx * 32, y - dy * 32, 14, 0, Math.PI * 2)
      c.fillStyle = '#ffda91ea'
      c.fill()
    }
  }
}
