import { household } from '../core/family'
import { back, title, primary } from './menu'
import { round, icon, action } from './icons'
import { worlds, species, realm } from '../data'
import { roles } from '../data/types'
import { shop, styles, badges } from '../data/rewards'
import type { Profile } from '../platform/save'
import { panel } from './panels'
import type { Studio } from '../view/portrait'
import { Sanctuary } from '../view/sanctuary'
export class Collection {
  id = 'gnu'
  index = 0
  frame = 0
  last = 0
  camp?: Sanctuary
  angle = -0.84
  hold = false
  constructor(
    public p: Profile,
    public root: HTMLElement,
    public studio: Studio
  ) {}
  leave() {
    cancelAnimationFrame(this.frame)
    this.camp?.dispose()
    this.camp = undefined
    this.studio.canvas.remove()
  }
  change(offset: number, isCamp: boolean) {
    const i = (this.index + offset + worlds.length) % worlds.length
    this.index = i
    this.id = worlds[i].animals[0].id
    if (isCamp) {
      this.p.world = worlds[i].id
      this.habitat()
    } else this.atlas()
  }
  tabs(name: string) {
    return (
      '<div class="slider-bar">' +
      round('arch-prev', '上个区域', 'left') +
      '<b>' +
      name +
      '</b>' +
      round('arch-next', '下个区域', 'right') +
      '</div>'
    )
  }
  anim(t: number) {
    this.frame = requestAnimationFrame((ms) => this.anim(ms))
    if (t - this.last < (this.camp ? 72 : 45)) return
    this.last = t
    if (this.camp) this.camp.frame(this.p.motion ? t * 0.001 : 0)
    else this.studio.render(this.id, this.angle, 0.17, this.p.motion ? t * 0.0018 : 0)
    if (!this.p.motion) cancelAnimationFrame(this.frame)
  }
  atlas() {
    this.leave()
    const { p, index } = this,
      w = worlds[index],
      a = species[this.id]
    const known = p.discovered.includes(this.id)
    const entry = (i: string, txt: string) => '<p class="attribute">' + icon(i) + txt + '</p>'
    this.root.innerHTML = `<div class="page dark album">${back()}${title('SPECIES', '万物图鉴')}
      <div class="catalog"><div class="label">${this.tabs(w.title)}
        <span>已观察 ${w.animals.filter((a) => p.discovered.includes(a.id)).length} / ${w.animals.length}</span></div>
        <div class="grid-book"><div class="animal-list">${w.animals
          .map(
            (m) => `<button class="spec ${m.id === a.id ? 'selected' : ''}" data-action="see:${m.id}">
          <img src="${this.studio.img(m.id)}" alt=""><span>${m.name}</span>${p.discovered.includes(m.id) ? icon('check') : ''}</button>`
          )
          .join('')}</div>
          <div class="specimen"><div id="turn" title="拖动旋转模型"></div>
          <div class="spec-desc"><small>${roles[a.role]} · ${known ? '已观察' : '待观察'}</small><h2>${a.name}</h2>
            ${entry('feather', a.skill)}${entry('eye', a.trade)}
            <div class="tip">拖动旋转模型 · 共 ${p.family[a.id] ?? 0} 只抵达</div>
          </div>
        </div></div>
      </div></div>`
    const el = document.getElementById('turn')!
    el.append(this.studio.canvas)
    el.onpointerdown = (e) => {
      this.hold = true
      el.setPointerCapture(e.pointerId)
    }
    el.onpointermove = (e) => {
      if (this.hold) {
        this.angle += e.movementX * 0.014
        this.studio.render(a.id, this.angle)
      }
    }
    el.onlostpointercapture = () => (this.hold = false)
    this.angle = -0.84
    this.last = -100
    this.anim(performance.now())
  }
  habitat(refresh = false) {
    this.leave()
    const p = this.p,
      w = realm(p.world)
    this.index = worlds.indexOf(w)
    const starter =
      p.ancestry.find((row) => row.world === w.id && row.passed)?.starter ?? p.lead[w.id] ?? w.animals[0].id
    const line = household(p, w.id, starter)
    const y = refresh ? (this.root.firstElementChild?.scrollTop ?? 0) : 0
    this.root.innerHTML = `<div class="page dark habitat">${back()}${title('SANCTUARY', '栖息地')}
    <div class="sanct">
      <div class="camp-view">
        ${this.tabs(w.home)}
        <div id="island"></div>
        <button class="kin-open" data-action="family:${starter}">${icon('heart')} ${species[starter].name}家谱 · 第 ${line.generation} 代 · ${line.leader}与${line.young} ›</button>
        <div class="badges">${badges.map(([id, name, desc, i]) => `<button data-action="badge:${id}" class="${p.achievements.includes(id) ? 'earned' : ''}" title="${desc}">${icon(i)}${name}</button>`).join('')}</div>
      </div>
      <div class="store"><div class="label"><h3>远行外观与家园</h3><b class="token gold">${icon('amber')}${p.amber}</b></div>
        ${shop
          .map((item) => {
            const active = p.skin === item.id || p.decor.includes(item.id),
              owned = p.owned.includes(item.id)
            return `<button class="goods" data-action="inspect:${item.id}"><i style="color:${item.color}">${icon(styles.includes(item) ? 'wind' : 'leaf')}</i>
          <span><b>${item.name}</b><small>${item.desc}</small></span>
          <span class="price">${active ? icon('check') + '已用' : owned ? '使用' : icon('amber') + item.cost}</span></button>`
          })
          .join('')}
        <p class="tip">琥珀来自迁徙和救援，装饰不影响战力。</p>
      </div>
    </div></div>`
    this.root.firstElementChild?.scrollTo(0, y)
    this.camp = new Sanctuary(p, this.studio.renderer)
    document.getElementById('island')!.append(this.studio.canvas)
    this.last = -100
    this.anim(performance.now())
  }
  inspect(id: string) {
    const m = shop.find((i) => i.id === id)!,
      p = this.p
    const owned = p.owned.includes(id),
      enough = p.amber >= m.cost
    const txt = p.decor.includes(id) ? '收起' : owned ? '使用' : '兑换并使用'
    const button = owned || enough ? primary('buy:' + id, txt, 'check') : primary('setup', '出发收集琥珀')
    return panel(
      title('SANCTUARY', m.name) +
        '<p>' +
        m.desc +
        '</p><p class="award">' +
        icon('amber') +
        (owned ? '已拥有' : '需要 ' + m.cost + ' · 现有 ' + p.amber) +
        '</p>' +
        button
    )
  }
  badge(id: string) {
    const b = badges.find((b) => b[0] === id)!
    return panel(
      title(this.p.achievements.includes(id) ? 'ACHIEVED' : 'ACHIEVEMENT', b[1]) +
        '<p class="subtitle">' +
        b[2] +
        '</p><p class="award">' +
        icon(b[3]) +
        (this.p.achievements.includes(id) ? '已点亮' : '未达成') +
        '</p>' +
        action('dismiss', '关闭', '知道了', 'primary')
    )
  }
}
