import { gifts, household } from '../core/family'
import { inheritance, lessonNames } from '../core/story'
import { familyTraces } from './story'
import { starters, worlds, species } from '../data'
import { title, type Portrait } from './menu'
import { round, icon } from './icons'
import { panel } from './panels'
import type { Profile } from '../platform/save'
export function familyAlbum(p: Profile, id: string, img: Portrait) {
  const i = worlds.findIndex((w) => starters(w).some((a) => a.id === id))
  const world = worlds[i]
  const adjacent = (offset: number) => {
    const w = worlds[(i + offset + worlds.length) % worlds.length]
    return 'family:' + (p.lead[w.id] ?? w.animals[0].id)
  }
  const f = household(p, world.id, id)
  const gift = gifts[f.gift]
  const { mentor, marks, lesson, haven, sheltered } = inheritance(p, world.id, id)
  const history = p.ancestry.filter((a) => a.starter === id)
  return panel(
    title('FAMILY TREE', '家族谱系') +
      `
  <div class="kin-switch">${round(adjacent(-1), '上一章', 'left')}<strong>${world.title}</strong>${round(adjacent(1), '下一章', 'right')}</div>
  <div class="kin-tabs">${starters(world)
    .map(
      (a) =>
        '<button aria-pressed="' +
        (a.id === id) +
        '" data-action="family:' +
        a.id +
        '">' +
        a.name +
        '</button>'
    )
    .join('')}</div>
  <div class="kin-leaders">
  <figure><img src="${img(id)}" alt="${species[id].name}"><figcaption>${f.leader}<small>第 ${f.generation} 代领队</small></figcaption></figure>
  <i>${icon('heart')}</i>
  <figure><img src="${img(id + '-calf')}" alt=""><figcaption>${f.young}<small>同行的幼崽</small></figcaption></figure></div>
  <div class="kin-inherit">${gift[0]} · ${gift[1]}</div>
  <section class="kin-mentor">
    <img src="${img(mentor.type)}" alt="">
    <div><b>下一程长辈 · ${species[mentor.type].name}${mentor.name}</b>
      <small>第 ${mentor.years} 次迁徙 · 信任 ${mentor.trust}</small>
    </div>
  </section>
  ${lesson !== 'none' ? `<p class="kin-legacy">${f.leader}学会了「${lessonNames[lesson]}」 · ${lesson === 'guard' ? '可挡下一次伤害' : '首次过境补给 +8，减弱漂移'}</p>` : ''}
  ${haven ? `<p class="kin-legacy">上季留了补给 · 出发时${world.resource} +10${sheltered ? '，护盾 +1' : ''}</p>` : ''}
  ${familyTraces(marks)}
  <div class="kin-log">${history
    .map((a) => {
      const i = p.records.findIndex((r) => r.id === a.id && r.starter === id && r.story && r.kin)
      const m = p.records[i]?.story?.mentor
      return `<article><b>第 ${a.generation} 代　${a.leader}与${a.young}</b><strong>${a.passed ? (a.nextGift === 'none' ? '接棒' : '传下「' + gifts[a.nextGift][0] + '」') : a.foal ? '中途止步' : a.young + '走失'}</strong>
  <small>亲密 ${a.bond} · 安抚 ${a.care} 次${a.rescued ? ' · 失而复得' : ''}${a.safeCrossings ? ' · 无损通过 ' + a.safeCrossings + ' 处险境' : ''}</small>
  ${m ? `<button data-action="chronicle:${i}">${icon('journal')} 和${m.name}同行 · 回看档案 ›</button>` : ''}
  </article>`
    })
    .join('')}</div>
  <p class="kin-rules">带幼崽抵达，优先传下满足条件的第一项能力。<br>守望 · 安抚至少两次且亲密达到 75，获得一层护盾。<br>和鸣 · 接回幼崽，呼唤冷却缩短 2 秒。<br>远行 · 无损通过险境，出发资源增加 8 点。<br>每日同行和路线码挑战不传代。</p>`,
    true,
    'kin-book'
  )
}
