import { Crossing, landing, reeds, junction } from './crossing'
import { safe } from './panelKit'
import { child } from './model'
import { smooth } from './river'
const wetland = `<svg viewBox="0 0 30 30" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 20Q6 18 9 20T15 20T21 20T27 20M4 25Q7 23 10 25T16 25T22 25M10 17L9 9M16 17L17 6M18 17Q21 10 25 10M8 17Q7 13 4 12"/><path stroke-width="3.1" d="M9 9L8.5 5M17 7L17.6 3"/></svg>`
export const riverBadge = wetland
export class CrossHud {
  private el = document.createElement('section')
  private veil: HTMLElement
  private choice: HTMLElement
  private top: HTMLElement
  private outcome: HTMLElement
  private skip: HTMLButtonElement
  private sub: HTMLElement
  private pause: HTMLButtonElement
  private banner: HTMLElement
  private audio: HTMLButtonElement
  private resume: HTMLButtonElement
  constructor(
    private root: HTMLElement,
    private f: Crossing
  ) {
    const b = f.incident
    this.el.className =
      'x-cross ' +
      (f.night ? 'x-night' : f.rain || f.event === 'surge' ? 'x-storm' : f.dry ? 'x-dry' : 'x-day')
    this.el.innerHTML = `<div class="x-haze"></div>
 <div class="x-mist"><i></i><i></i><i></i><i></i></div>
 <div class="x-band"><strong>${wetland}${f.route}</strong><nav>
 <button data-free="x-voice"></button><button data-free="x-skip">跳过镜头 ›</button><button data-free="x-pause" aria-label="暂停渡河">Ⅱ</button></nav></div>
 <div class="x-screen-title"><small>第 ${f.source.generation} 代　·　${safe(f.source.animals[0].name)}一家</small><b>${f.title}</b><em>${f.home ? '南 岸 浅 滩' : '回 风 渡'}</em></div>
 <div class="x-choice" role="group" aria-label="选择渡河方式"><div class="x-story"><small>渡河途中　 /　${safe(child(f.source)!.name)}的记忆</small><h2>${safe(b.title)}</h2><p>${safe(b.detail)}</p></div>
 <div class="x-options">${b.options.map((o, i) => `<button data-free="x-${i}"><kbd>${i + 1}</kbd><span>${o.name}<small>${o.cost}</small></span></button>`).join('')}</div></div>
 <strong class="x-after"></strong><span class="x-sub"></span>
 <button class="x-resume" data-free="x-resume">渡河已暂停　▶　继续</button>`
    this.veil = this.el.querySelector('.x-mist')!
    this.choice = this.el.querySelector('.x-choice')!
    this.top = this.el.querySelector('.x-band')!
    this.outcome = this.el.querySelector('.x-after')!
    this.skip = this.el.querySelector('[data-free=x-skip]')!
    this.sub = this.el.querySelector('.x-sub')!
    this.pause = this.el.querySelector('[data-free=x-pause]')!
    this.resume = this.el.querySelector('.x-resume')!
    this.audio = this.el.querySelector('[data-free=x-voice]')!
    this.banner = this.el.querySelector('.x-screen-title')!
    this.root.classList.add('x-filming')
    this.root.append(this.el)
  }
  draw(voice: boolean) {
    const f = this.f
    this.el.classList.toggle('x-wait', f.deciding)
    this.el.classList.toggle('x-still', f.paused || !f.motion)
    this.el.classList.toggle('x-stopped', f.paused)
    this.el.classList.toggle('x-late', f.time >= landing)
    this.top.hidden = f.paused
    this.choice.hidden = !f.deciding || f.paused
    this.skip.hidden = !f.canSkip
    this.pause.hidden = f.paused
    this.resume.hidden = !f.paused
    this.audio.textContent = voice ? '旁白开' : '旁白关'
    this.audio.setAttribute('aria-pressed', String(voice))
    this.sub.textContent = f.caption
    this.sub.hidden = !f.caption || f.paused
    this.outcome.hidden = !f.result || f.time > landing - 0.32 || !!f.caption
    if (f.result) this.outcome.textContent = f.result.line
    this.veil.style.opacity = String(f.veil)
    this.veil.style.setProperty(
      '--pass',
      String(f.motion ? f.time - (f.time < junction ? reeds : landing) : 0)
    )
    this.banner.style.opacity = String(
      smooth((f.time - landing - 0.17) / 0.64) * smooth((10.36 - f.time) / 0.55)
    )
  }
  dispose() {
    this.root.classList.remove('x-filming')
    this.el.remove()
  }
}
