import type { Run } from '../core/run'
import type { RecordRun } from '../core/model'
import { lessonNames, type Trace } from '../core/story'
import { species, realm } from '../data'
import { fmt } from '../core/math'
import { art } from '../platform/assets'
import type { Profile } from '../platform/save'
import { icon, round } from './icons'
import { digits } from './menu'
import { panel } from './panels'

export function storyScene(r: Run, p: Profile) {
  const s = r.story!,
    scene = s.pending!,
    mentor = s.mentor
  const number = s.entries.filter((e) => e.choice).length + 1
  const names = new Set([mentor.name, r.foalName, r.family.leader, s.trace?.name])
  let words = scene.body
  for (const name of names) if (name) words = words.replaceAll(name, '<span>' + name + '</span>')
  return `<section class="story-scene${p.motion ? ' moving' : ''}" data-kind="${scene.kind}" role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="scene-title" aria-describedby="scene-words">
    <header>
      <div><small>第 ${digits(number)} 幕　${r.world.stages[r.stage]}　·　${fmt(r.s)} m</small>
      <h2 id="scene-title">${scene.title}</h2></div>
      <nav>${round('sound', p.muted ? '开启声音' : '关闭声音', p.muted ? 'mute' : 'volume')}${round('pause', '暂停')}</nav>
    </header>
    <div class="scene-stats">
      <span>${r.energyName} <strong>${Math.round(r.water)}</strong></span>
      <span>体力 <strong>${Math.round(r.energy)}</strong></span>
      ${!s.gone ? `<span>${mentor.name} · 信任 <strong>${mentor.trust}</strong></span>` : ''}
      ${r.foal ? `<span>${r.foalName}<i> · ${s.ageName}</i> · 亲密 <strong>${r.bond}</strong></span>` : ''}
    </div>
    <footer>
      <p class="story-body" id="scene-words">${words}</p>
      <div class="story-options">${scene.options
        .map(
          (opt, i) => `
        <button data-action="decide:${i}" aria-keyshortcuts="${i + 1}">
          <kbd>${i + 1}</kbd><b>${opt.title}</b><small>${opt.cost
            .split(' · ')
            .map((v) => '<span>' + v + '</span>')
            .join(' · ')}</small>
        </button>`
        )
        .join('')}
      </div>
    </footer>
  </section>`
}

const imprint = { farewell: '告别', guide: '识途', guard: '护群', rest: '停留' }
export function familyTraces(marks: Trace[]) {
  if (!marks.length) return ''
  const point = (m: Trace) => `<div>
      <span>第 ${m.generation} 代 · ${m.name} · ${imprint[m.kind]}</span>
      <i aria-hidden="true"><em style="left:${100 * m.at}%"></em></i>
      <small>${Math.round(100 * m.at)}%</small>
    </div>`
  return `<section class="family-traces">
    <h4>${icon('journal')} 来时的足迹</h4>
    ${point(marks[0])}
    ${marks.length > 1 ? `<details><summary>更早的 ${marks.length - 1} 处印记</summary>${marks.slice(1).map(point).join('')}</details>` : ''}
  </section>`
}

export function chronicle(r: RecordRun, fromFamily: boolean) {
  const k = r.kin!,
    s = r.story!,
    m = s.mentor
  const w = realm(r.world)
  return panel(
    `<header class="archive-head" style="background-image:linear-gradient(12deg,#281c1bed, #24171a91 55%,#20131635),url('${art(r.world)}')">
    <small>${w.title}　·　第 ${k.generation} 代　·　${fmt(r.distance)} m</small>
    <h2>${k.leader}与${k.young}</h2>
    <p>${s.epilogue}</p>
  </header>
  <div class="archive-cast">
    <div><small>同行长辈 · ${species[m.type].name}</small><b>${m.name}</b><span>第 ${m.years} 次迁徙 · 信任 ${m.trust}</span></div>
    <div><small>幼崽 · ${species[r.starter].name}</small><b>${k.young}</b><span>${k.foal ? '亲密 ' + k.bond : '走失'}${s.lesson === 'none' ? '' : ' · 学过' + lessonNames[s.lesson]}</span></div>
  </div>
  <ol class="chronicle-entries">
  ${s.entries
    .map(
      (e) => `<li class="chronicle-entry${e.choice ? ' decided' : ''}">
      <small>${fmt(e.at)} m</small>
      <section><h3>${e.title}</h3>${e.choice ? `<strong>${e.choice}</strong>` : ''}<p>${e.text}</p></section>
    </li>`
    )
    .join('')}
  </ol>
  ${familyTraces(s.next.marks)}
  <button class="link" data-action="dismiss">${icon('back')}${fromFamily ? '返回家谱' : '返回旅程'}</button>`,
    true,
    'chronicle'
  )
}
