import { facing, herd, dist, type Savanna } from './model'
import { casualty, opponent, siteOf, readyAlly, fever } from './combat'
import { safe } from './panelKit'
import { species } from '../data'

export const duelPanel = `<aside class="duel" hidden aria-label="防御与照护">
<div class="duel-foe"><span data-label="quarry"></span><i><em></em></i><small data-label="opening"></small></div>
<div class="duel-orders"><button data-free="stance" title="切换护幼或夹击 · Z"><span data-label="stance"></span><kbd>Z</kbd></button><button data-free="fight" title="近身反击 · 消耗 19 体力"><span data-label="fight"></span><kbd>K</kbd></button></div>
<button data-free="tend"><span data-label="tend"></span><kbd>I</kbd></button></aside>`

export function renderDuel(
  s: Savanna,
  yaw: number,
  root: HTMLElement,
  label: (k: string, v: string) => void
) {
  const r = opponent(s),
    b = s.battle,
    w = casualty(s),
    foe = root.firstElementChild as HTMLElement,
    actions = foe.nextElementSibling as HTMLElement,
    tend = actions.nextElementSibling as HTMLButtonElement
  root.hidden = !(r || w)
  if (root.hidden) return
  actions.hidden = foe.hidden = !r
  tend.hidden = !w || !!r
  if (r) {
    const helper = readyAlly(s, r)
    const team = helper && b?.mode === 'flank'
    const chance = r.open
      ? '失衡 · 趁现在'
      : r.kind === 'croc' && s.delta?.inside
        ? '先侧闪 J'
        : s.pride && r.kind === 'hyena' && s.pride.raid
          ? '低吼 F 或反扑 J'
          : s.pride
            ? '抢先攻击会受伤'
            : '先冲撞 J'
    const distance = r.distance > 8.5
    const state =
      s.stamina < 19 ? '体力不足' : distance ? '靠近至 8 米' : r.open ? '追击' : team ? '合击' : '搏斗'
    const timer = b?.cooldown || 0
    const arrow = '↑↗→↘↓↙←↖'[((Math.round(((facing(s.animals[0], r) - yaw) * 4) / Math.PI) % 8) + 8) % 8]
    label('quarry', arrow + ' ' + r.name + ' ' + Math.ceil(r.distance) + 'm　♥ ' + Math.ceil(r.hp))
    const victim = r.victim ? s.lineage?.members.find((v) => v.id === r.victim)?.name : undefined
    label(
      'opening',
      (r.victim ? '伤过' + (victim || '家人') + ' · ' : '') + chance + (w && !r.victim ? ' · 负伤' : '')
    )
    const bar = foe.querySelector('em')!
    bar.style.width = r.hp + '%'
    root.classList.toggle('duel-open', r.open)
    label('fight', timer ? timer.toFixed(1) + 's' : state)
    const strike = actions.lastElementChild as HTMLButtonElement
    strike.disabled = !!timer || distance || s.stamina < 19
    label('stance', team ? helper.name.slice(0, 3) + '夹击' : b?.mode === 'flank' ? '夹击待援' : '护幼')
  }
  if (w && !r)
    label(
      'tend',
      w.name +
        ' · ' +
        (fever(w) ? '发热' : w.wound! > 43 ? '重伤' : '负伤') +
        '　' +
        (b?.rest ? Math.ceil(b.rest) + 's' : dist(w, s.animals[0]) > 8 ? '靠近照料' : '疗伤 −8 食 −7 水')
    )
}
export function combatReport(s: Savanna, key: string) {
  const b = s.battle
  const mode = b?.mode === 'flank' ? '夹击' : '护幼'
  if (key === 'herd') {
    const wounds = herd(s).filter((a) => a.scar || a.wound || a.veteran)
    return `<div class="duel-report"><button data-free="stance">队形 · ${mode} ⇄</button><b>家族协防</b>
 <p>${mode === '护幼' ? '成年家人在近处替同伴分担伤害，幼崽退到身后。' : '健壮同伴侧翼接应。成长 70%、亲密 55 的幼崽也能夹击。'}</p>
 ${wounds.map((a) => `<small>${safe(a.name)}　生命 ${Math.ceil(a.hp)} · ${a.wound ? (fever(a) ? '发热 · 减速 36% · 耗水加快' : a.wound > 43 ? '重伤 · 减速 29%' : '负伤 · 减速 14%') : a.scar ? '已痊愈' : '健康'}${a.scar ? '　·　受伤 ' + a.scar + ' 次' : ''}${a.veteran ? ' · 侧击 +7' : ''}</small>`).join('')}
 ${casualty(s) ? '<button data-free="tend">优先疗伤 · 8 食 7 水</button>' : ''}</div>`
  }
  if (key === 'help')
    return `<div class="duel-report"><b>接敌与脱险</b><p>M 区域地图 · N 世界地图 · Y 迁居。点图只标记，点「前往」才带队出发。</p>
 <p>先看红色预警。角马按 J 冲撞。母狮护食时 F 低吼驱离，J 反扑。湿地见红线先按 J 侧闪，等鳄鱼冲过头。</p>
 <p>8 米内按 K 扑向猎手，每次消耗 19 体力。对手失衡时追击最安全。硬拼会遭反咬，后撤也能保住家人。Z 切换护幼和夹击，专职任务中的家人优先履行任务。</p>
 <p>伤势会拖慢脚步。伤口久拖易发热，涉水时发作更快。远离危险，靠近家人按 I 疗伤。巢内安全、食水充足时痊愈更快。猎手死后，附近的野群会来吃草，日后新猎手可能占据空地。</p></div>`
  if (key === 'log' || key === 'world' || key === 'map') {
    const notes = (b?.tracks || []).filter((t) => key !== 'map' || t.wet === !!s.delta?.inside)
    if (!notes.length) return ''
    return `<div class="duel-report"><b>猎场足迹 · 击杀 ${b?.wins}　接应 ${b?.rescues}</b>${notes
      .slice(0, key === 'map' ? 2 : 6)
      .map(
        (t) =>
          `<p>第 ${t.generation} 代 · ${siteOf(s, t)}　${safe(t.name)}${t.loss ? '遭' + species[t.kind].name + '袭击身亡' : t.remaining ? '倒下 · 暂无替代者' : '倒下 · 领地已更替'}</p>`
      )
      .join('')}</div>`
  }
  return ''
}
