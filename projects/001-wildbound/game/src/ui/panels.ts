import { stateNames } from '../core/family'
import { isDay, objective } from '../core/challenge'
import { title, primary, navLink } from './menu'
import { round, icon, action } from './icons'
import type { Run } from '../core/run'
import type { World } from '../data/types'
import { species } from '../data'
import type { Profile } from '../platform/save'
import { fmt, clock } from '../core/math'
export function panel(body: string, dismiss = true, cl = '') {
  return (
    '<div class="scrim enter"><div class="dialog ' +
    cl +
    '" role="dialog" aria-modal="true">' +
    (dismiss ? round('dismiss', '关闭', 'close') : '') +
    body +
    '</div></div>'
  )
}
export function options(p: Profile, inRun = false) {
  const slider = (id: 'music' | 'effects', label: string) =>
    `<label class="range">${label}<input aria-label="${label}" type="range" data-value="${id}" min="0" max="100" value="${p[id]}"><output>${p[id]}</output></label>`
  const toggle = (id: 'muted' | 'labels' | 'motion' | 'tutorial' | 'narration', label: string) =>
    `<label class="range">${label}<input type="checkbox" data-value="${id}" ${p[id] ? 'checked' : ''}></label>`
  return panel(
    title('OPTIONS', '设置') +
      `<div class="settings">${toggle('muted', '静音')}${slider('music', '音乐')}${slider('effects', '环境与音效')}${toggle('narration', '中文旁白')}
  <div class="range">画质<div class="tabs">${['auto', 'light', 'high'].map((v, i) => action('quality:' + v, ['自动', '流畅', '精细'][i], ['自动', '流畅', '精细'][i], p.quality === v ? 'selected' : '')).join('')}</div></div>
  ${toggle('labels', '标记补给与同伴')}${toggle('motion', '动态镜头与粒子')}${toggle('tutorial', '旅途提示')}${inRun ? '' : '<div class="range"><span>家族备份</span><button class="link" data-vault>存档与迁移</button></div><div class="range saves">迁徙手记<div class="tabs">' + action('export', '导出存档', '导出', '') + action('import', '导入存档', '导入', '') + '</div></div>'}</div>` +
      primary('dismiss', '完成', 'check')
  )
}
export function guide(w: World, action = true) {
  const help = (symbol: string, name: string, desc: string) =>
    '<div class="guide-line">' + icon(symbol) + '<div><b>' + name + '</b><p>' + desc + '</p></div></div>'
  return panel(
    title('FIELD GUIDE', '如何游玩') +
      '<div class="guide">' +
      help(
        'wind',
        '带领族群',
        '奔跑时左右拖动或按 A / D 转向，按 S 减速。保持至少一名成员抵达' + w.home + '。'
      ) +
      (action
        ? help(
            'wind',
            '闪避扑击 · A / D',
            '猎手锁定后，向左或向右离开红区，直到扑击结束。跳跃躲不开猎手。每次扑击都会重新锁定你的位置。'
          ) +
          help(
            'leap',
            '跃过障碍 · J',
            '看准距离，看到「现在跳跃」时点跳跃或按 J。连续避开危险、采到补给和挡下猎手可以累积连击。'
          ) +
          help(
            'charge',
            '猎场 · 自由移动与冲撞',
            '切换到俯视后，拖动摇杆、按 WASD 或方向键移动。点冲撞或按 J，沿移动方向突进。松开方向再冲撞，就会瞄准最近的目标。'
          ) +
          help(
            'leaf',
            '抢收补给与守护',
            '采集时在倒计时内拿到 5 份补给。防守时迎面撞开猎手，守住中心的同伴。猎场结束后，队伍会继续赶路。'
          )
        : '') +
      help('leaf', '寻找补给', w.help + '  靠近白圈中的新同伴，让它们加入。') +
      help(
        'journal',
        '旅途抉择 · 1 / 2',
        '普通迁徙中，长辈会和你一起照看幼崽。遇到两难选择时，队伍会停下来等你。点选一项或按 1、2，日后可在迁徙手记中回看。'
      ) +
      help(
        'herd',
        '觅食与追猎',
        '野群会消耗食物，引开捕食者。呼唤救下它们可获得 2 枚琥珀，随后要躲避追击。'
      ) +
      help(
        'shield',
        '防御与冲刺',
        '按住空格聚拢，消耗体力抵挡常规伤害。按住 Shift 冲刺，可避开追击和伏击。'
      ) +
      help('eye', '切换视角 · V', '按 V 或点右上角的眼睛，在跟随、全景和近景之间切换。') +
      help(
        'heart',
        '安抚 · F',
        '点左上角爱心或按 F，消耗 4 点生存资源，恢复 12 点体力，安定幼崽。普通旅程带它抵达后，下一代由它领队。'
      ) +
      help('signal', '呼唤 · E', '接回掉队的幼崽，或招募前方的同伴。琥珀可提供一次护盾。') +
      (w.id === 'ocean' || w.id === 'sky'
        ? help('up', '切换高度', '按住 W 上升，X 下降。箭头标记高低层目标。')
        : '') +
      help('mountain', w.title, w.hazardHelp + w.special) +
      '</div>' +
      primary('dismiss', '知道了', 'check'),
    true,
    'guide-box'
  )
}
export function pause(r: Run) {
  const team = Object.entries(r.counts)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => species[k].name + ' × ' + n)
  const talents = [...r.taken].map((k) => r.talents[k][0])
  return panel(
    title('PAUSED', '旅途暂停') +
      `<p class="subtitle">${r.world.stages[r.stage]} · ${fmt(r.s)} m · ${clock(r.elapsed)}</p>
    ${isDay(r.config.challenge) ? '<p class="flags gold">每日同行 · ' + objective(r.config.seed) + '</p>' : ''}
    ${r.action?.locked ? `<p class="flags gold">${r.action.title} · ${r.action.tip}<br>${r.action.arena ? '拖动或按 WASD 移动 · J 冲撞' : r.action.rush ? '左右拖动或按 A / D' : '点跳跃或按 J'}</p>` : ''}
    ${r.action?.best ? `<p class="flags">挑战成功 ${r.action.wins} 次 · 最高 ${r.action.best} 连击 · 挑战琥珀 ${r.action.medals}</p>` : ''}
    <p class="flags gold">${r.family.leader} 与 ${r.foalName} · ${stateNames[r.bondState]} · 亲密 ${r.bond}${r.config.challenge ? ' · 本局不传代' : ''}</p>
    ${r.story ? `<p class="flags">长辈${r.story.mentor.name} · ${r.story.gone ? '已离队' : '第 ' + r.story.mentor.years + ' 次迁徙'} · 信任 ${r.story.mentor.trust}${r.foal ? '<br>' + r.foalName + ' · ' + r.story.ageName : ''}</p>` : ''}
    <p class="flags">${team.join('　')}</p>
    ${talents.length ? '<p class="flags gold">' + talents.join(' · ') + '</p>' : ''}
    <div class="stack">${primary('resume', '继续旅程', 'play')}
    ${navLink('savanna', '暂存迁徙，去自由草原', 'herd')}
    <div class="spanrow">${navLink('help', '操作', 'help')}${navLink('options', '设置', 'gear')}${navLink('quit', '离开', 'home')}</div></div>`,
    false
  )
}
export function confirmQuit() {
  return panel(
    title('LEAVE', '离开旅程？') +
      '<p class="subtitle">本局进度将不会记录。已有的图鉴和手记会保留。</p><div class="spanrow">' +
      navLink('home', '离开', 'home') +
      primary('resume', '继续旅程', 'play') +
      '</div>'
  )
}
export function choose(r: Run) {
  const evo = r.world.id === 'ancient' && !r.restIndex
  return panel(
    title(
      'ADAPTATION · ' + (r.restIndex + 1) + ' / ' + r.path.rest.length,
      evo ? '进化与遗传' : '选择一项成长'
    ) +
      `
  <p class="subtitle">${evo ? '抵达后，新进化的特性会传给下一代' : r.world.stages[r.stage]} · 休憩后恢复 18 点${r.energyName}和全部体力</p>
  <div class="talents">${r.choices
    .map((k, i) => {
      const [name, desc, g] = r.talents[k]
      return `<button class="talent" data-action="pick:${k}">
    <span class="medal">${icon(g)}</span><div><b>${name}</b><p>${desc}</p></div><kbd>${i + 1}</kbd></button>`
    })
    .join('')}</div>`,
    false,
    'choice'
  )
}
