import './road.css'
import { mark } from './panelKit'
import type { Savanna } from './model'
import { roadCard, type RoadEvent } from './road'

const symbols: Record<RoadEvent['kind'], string> = {
  egret: 'drop',
  calf: 'care',
  ambush: 'threat',
  fire: 'campfire',
  herd: 'herd',
  feast: 'meat',
  nest: 'leaf',
  elder: 'paw',
}

export const paceControl = `<button class="f-pace f-glass" data-free="pace" hidden aria-label="长途快行" aria-keyshortcuts="C">
  ${mark('trail')}<span data-label="pace"></span><kbd>C</kbd>
</button>`

export const encounterCard = `<section class="f-incident" aria-label="途中遇见" hidden>
  <div class="f-road-heading">
    <span class="f-road-sign"></span><strong data-label="roadTitle"></strong>
    <button class="f-road-book" data-free="log" aria-label="草原手记" title="草原手记 · L">${mark('atlas')}</button>
    <button data-free="road:pass" aria-label="跳过这次相遇，继续赶路">赶路${mark('right')}</button>
  </div>
  <div class="f-road-line" data-label="roadLine" role="status"></div>
  <div class="f-road-options">
    <button data-free="road:0" aria-keyshortcuts="1"><kbd>1</kbd><span data-label="roadFirst"></span></button>
    <button data-free="road:1" aria-keyshortcuts="2"><kbd>2</kbd><span data-label="roadSecond"></span></button>
  </div>
  <button data-free="road:act" aria-keyshortcuts="E"><kbd>E</kbd><span data-label="roadCue"></span></button>
  <div class="f-road-time"><i></i></div>
</section>`

// Keep the same buttons while the scene changes. Replacing them in an animation
// frame can swallow a touch that began before a new distance or cue appeared.
export class RoadHUD {
  private readonly pace: HTMLButtonElement
  private readonly card: HTMLElement
  private readonly options: HTMLElement
  private readonly skip: HTMLButtonElement
  private readonly action: HTMLButtonElement
  private readonly meter: HTMLElement
  private readonly labels: Record<string, HTMLElement> = {}
  private kind?: RoadEvent['kind']

  constructor(private game: HTMLElement) {
    this.pace = game.querySelector('[data-free="pace"]')!
    this.card = game.querySelector('.f-incident')!
    this.options = this.card.querySelector('.f-road-options')!
    this.skip = this.card.querySelector('[data-free="road:pass"]')!
    this.action = this.card.querySelector('[data-free="road:act"]')!
    this.meter = this.card.querySelector('.f-road-time i')!
    game.querySelectorAll<HTMLElement>('.f-way [data-label], .f-incident [data-label]').forEach((node) => {
      this.labels[node.dataset.label!] = node
    })
  }

  private write(key: string, value: string) {
    const node = this.labels[key]
    if (node.textContent !== value) node.textContent = value
  }

  frame(s: Savanna) {
    const ev = s.road?.event
    const card = ev && roadCard(s)
    this.game.classList.toggle('f-road-focus', !!card && !ev?.result)
    if (this.card.hidden === !!card) {
      this.card.hidden = !card
      this.game.classList.toggle('f-on-road', !!card)
    }
    const hidePace = !!card || s.generation < 2 || !s.eco
    if (this.pace.hidden !== hidePace) this.pace.hidden = hidePace
    if (!this.pace.hidden) {
      const on = s.road?.pace ?? true
      const fast = on && !!s.road?.fast
      this.write('pace', fast ? '快行中' : on ? '快行' : '常速')
      this.pace.classList.toggle('running', fast)
      if (this.pace.ariaPressed !== String(on)) {
        this.pace.ariaPressed = String(on)
        this.pace.title = (on ? '关闭' : '开启') + '长途快行 · C'
      }
    }
    if (!card || !ev) return
    if (this.kind !== ev.kind) {
      this.kind = ev.kind
      this.card.querySelector('.f-road-sign')!.innerHTML = mark(symbols[ev.kind])
    }
    this.write('roadTitle', card.title)
    this.write('roadLine', card.line)
    if (this.options.hidden === !!card.options) this.options.hidden = this.skip.hidden = !card.options
    if (card.options) {
      this.write('roadFirst', card.options[0])
      this.write('roadSecond', card.options[1])
    }
    if (this.action.hidden === !!card.cue) this.action.hidden = !card.cue
    if (card.cue) this.write('roadCue', card.cue)
    this.card.classList.toggle('ready', !!card.ready)
    this.card.classList.toggle('won', card.success === true)
    this.card.classList.toggle('missed', card.success === false)
    this.meter.style.transform = 'scaleX(' + Math.max(0, Math.min(1, card.fraction)) + ')'
    return card
  }
}
