import { hasReturned } from '../free/nest'
import { perks } from '../data/perks'
import { icon, round, action } from './icons'
import { gifts, household } from '../core/family'
import { inheritance, Story } from '../core/story'
import { starters, worlds, realm, species } from '../data'
import { modes, roles } from '../data/types'
import type { Profile } from '../platform/save'
import { art } from '../platform/assets'
export type Portrait = (id: string) => string
const stamp = `<svg viewBox="0 0 90 44" fill="currentColor" class="wings" aria-hidden="true"><path d="M12 19q13-2 22 6Q45 12 60 13 44 17 35 31 24 22 12 19M49 7q7 0 13 3Q71 1 83 1 72 5 63 15 57 10 49 7M50 29q9-1 13 3 8-6 16-5-10 2-16 9-6-5-13-7"/></svg>`
export const wordmark = `<h1 aria-label="野渡 Wildbound"><span class="han">野渡</span>${stamp}<span class="latin"><i></i>WILDBOUND<i></i></span></h1>`
export function utilities(p: Profile) {
  return (
    '<nav class="tools">' +
    round('sound', p.muted ? '开启声音' : '关闭声音', p.muted ? 'mute' : 'volume') +
    round('options', '设置', 'gear') +
    round(
      'fullscreen',
      document.fullscreenElement ? '退出全屏' : '全屏',
      document.fullscreenElement ? 'shrink' : 'expand'
    ) +
    '</nav>'
  )
}
export const title = (en: string, cn: string) =>
  '<div class="section-title"><small>' + en + '</small><h2>' + cn + '</h2></div>'
export const back = (name = 'home', label = '返回') =>
  action(name, label, icon('back') + '<span>' + label + '</span>', 'back')
export const primary = (a: string, label: string, sign = 'arrow') =>
  action(a, label, '<span>' + label + '</span>' + icon(sign), 'primary')
export const digits = (n: number) => String(n).padStart(2, '0')
export const navLink = (a: string, label: string, ic = a) => action(a, label, icon(ic) + label, 'link')
import { riverBadge } from '../free/crossHud'
function wildLabel(s: import('../free/model').Savanna) {
  if (s.status === 'ended') return '家族回顾'
  if (s.delta?.inside) return '河谷湿地 · 第 ' + s.generation + ' 代'
  if (hasReturned(s)) return '第 ' + s.generation + ' 代 · 白鹭归来'
  return '第 ' + s.day + ' 天 · 第 ' + s.generation + ' 代'
}
export function home(
  p: Profile,
  range?: import('../free/model').Savanna,
  lion?: import('../free/model').Savanna
) {
  const w = realm(p.world),
    starter = p.lead[w.id] ?? w.animals[0].id,
    family = household(p, w.id, starter),
    { mentor } = inheritance(p, w.id, starter),
    idx = worlds.indexOf(w)
  return `<section class="home enter">
  ${utilities(p)}
  <div class="brand">${wordmark}
    <div class="journey-doors">
    <button class="river-launch" data-action="wetland" aria-expanded="false">${riverBadge}<span class="river-off">草原 ⇄ 湿地</span><small class="river-off">跨区迁居　›</small><span class="river-on">选择下方家族出发</span><small class="river-on">取消 ×</small></button>
    <div class="plain-pair">
    ${action('savanna', '角马 · 自由生存', '<span>角马安家<small>' + (range ? wildLabel(range) : '草原 · 河谷湿地') + '</small></span>', 'primary free-door')}
    ${action('lion', '母狮 · 自由生存', '<span>母狮狩猎<small>' + (lion ? wildLabel(lion) : '草原 · 河谷湿地') + '</small></span>', 'primary lion-door')}
    </div>
    ${action('setup', '开始迁徙', icon('play') + '<span>开始迁徙</span>', 'primary embark')}
    </div>
  </div>
  <nav class="library">${navLink('atlas', '万物图鉴')}${navLink('journal', '迁徙手记')}${navLink('camp', '栖息地')}</nav>
  <div class="chapter">${round('prev', '上一章', 'left')}
    <button class="chaptext" data-action="chapters" aria-label="选择世界">
      <span class="ch-no">CHAPTER <strong>${digits(idx + 1)}</strong></span>
      <b>${w.title}</b>
      <small class="chapter-line">和长辈${mentor.name}一起，陪${family.young}长大</small>
      <span class="ch-dots">${worlds.map((_, i) => '<i class="' + (idx === i ? 'active' : '') + '"></i>').join('')}</span>
    </button>
  ${round('next', '下一章', 'right')}</div></section>`
}
export function chapters(p: Profile) {
  return `<div class="page dark enter">${back()}${title('CHAPTERS', '选择世界')}
  <div class="chapter-list">${worlds
    .map(
      (w, i) => `
    <button class="world-card ${w.id === p.world ? 'selected' : ''}" data-action="world:${w.id}" style="background-image:linear-gradient(0deg, #120f0de8, transparent 72%),url('${art(w.id)}')">
      <small>${digits(i + 1)}${p.best[w.id] ? ' · 已抵达' : ''}</small><b>${w.title}</b><span>${w.home}</span>
    </button>`
    )
    .join('')}</div></div>`
}
export function setup(p: Profile, img: Portrait) {
  const w = realm(p.world),
    selected = p.lead[p.world] ?? w.animals[0].id,
    { mentor, trace } = new Story(inheritance(p, w.id, selected)),
    line = household(p, w.id, selected)
  return `<div class="page dark enter prepare">${back()}${title(w.en, w.title)}
  <div class="pre-content">
  <p class="intro">${w.story.replaceAll(w.foal, line.young)}${w.id === 'ancient' && p.gene ? '  已继承「' + perks(w)[p.gene][0] + '」。' : ''}
    <span class="escort"><b>${species[mentor.type].name}长辈 · ${mentor.name}</b> 第 ${mentor.years} 次迁徙　${trace ? '沿途留有' + trace.name + '的印记' : '你的选择会改变它和' + line.young + '的故事'}</span>
  </p>
  <div class="label"><h3>选择领队</h3><button class="kin-open" data-action="family:${selected}">${icon('heart')} 第 ${line.generation} 代 · ${line.leader}与${line.young}${line.gift === 'none' ? '' : ' · ' + gifts[line.gift][0]}　家谱 ›</button></div>
  <div class="leaders">${starters(w)
    .map(
      (
        a
      ) => `<button class="lead ${a.id === selected ? 'selected' : ''}" data-action="lead:${a.id}" aria-pressed="${a.id === selected}">
    <span class="tag">${roles[a.role]}</span>
    <img src="${img(a.id)}" alt=""><b>${a.name}</b><p>${a.skill}</p></button>`
    )
    .join('')}</div>
  <div class="label"><h3>选择旅程</h3><span>${modes.find((m) => m.id === p.mode)?.help}</span></div>
  <div class="modes">${modes.map((m) => `<button data-action="mode:${m.id}" class="${p.mode === m.id ? 'selected' : ''}" aria-pressed="${p.mode === m.id}"><b>${m.name}</b><span>${m.time}</span></button>`).join('')}</div>
  <div class="action-brief"><span>${icon('wind')}左右闪避</span><span>${icon('leap')}跃过障碍</span><span>${icon('leaf')}限时采集</span><span>${icon('charge')}冲撞猎手</span></div>
  <div class="go">${navLink('guide', '如何游玩', 'help')}${navLink('challenge', '每日同行', 'sun')}${primary('go', '踏上旅途')}</div>
  </div></div>`
}
