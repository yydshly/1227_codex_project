import { founding, gifts } from '../core/family'
import { routeCode, isDay, complete, objective } from '../core/challenge'
import { realm, worlds, species } from '../data'
import type { RecordRun } from '../core/model'
import type { Profile } from '../platform/save'
import { fmt, clock, clamp } from '../core/math'
import { title, primary, navLink, back } from './menu'
import { icon } from './icons'
import { modeOf } from '../data/types'
import { art } from '../platform/assets'
export function pathSvg(r: RecordRun) {
  const xy = (x: number, s: number) => [16 + (s / r.length) * 628, 55 + x * 2.5]
  const d = 'M' + r.trail.map((t) => xy(t.x, t.s).join(',')).join(' L')
  const marks = r.events
    .filter((t) => ['power', 'danger', 'rescue', 'ford', 'wildlife'].includes(t.type))
    .map((t) => {
      const [x, y] = xy(t.x, t.s)
      const color = t.type === 'danger' ? '#f68462' : t.type === 'ford' ? '#91dadf' : '#ffcf78'
      return (
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="4" fill="' +
        color +
        '" stroke="#49312a"><title>' +
        t.reason +
        '</title></circle>'
      )
    })
  const end = r.trail.at(-1)!
  const choices =
    r.story?.entries
      .filter((e) => !!e.choice)
      .map((e) => {
        const x = 16 + (e.at / r.length) * 628
        return `<g transform="translate(${x},10)">
      <title>${e.title} · ${e.choice}</title>
      <path d="M0 5V88" stroke="#ffdfa34a" stroke-dasharray="3 4"/>
      <path d="M0 -5 5 0 0 5 -5 0Z" fill="#ffdb91"/>
    </g>`
      })
      .join('') ?? ''
  return `<svg class="route-svg" viewBox="0 0 660 110" aria-label="实际迁徙轨迹">
    ${choices}
    <path d="M16 55H644" stroke="#ffe6b56e" stroke-dasharray="4 8"/>
    <path d="${d}" stroke="#ffe1a0" stroke-width="2.1" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    ${marks.join('')}<circle cx="16" cy="55" r="5" fill="#ffdda4"/>
    <circle cx="${16 + (r.distance / r.length) * 628}" cy="${55 + (end?.x ?? 0) * 2.5}" r="6" fill="${r.win ? '#ccfbc5' : '#f69276'}"/>
    </svg>`
}
export function results(r: RecordRun, p: Profile, fromBook = false) {
  const w = realm(r.world),
    idx = worlds.indexOf(w)
  const stats = [
    ['同行抵达', r.survived],
    ['最大族群', r.peak],
    ['接回同伴', r.rescues],
    ['旅程得分', fmt(r.score)],
  ]
  const reason = r.win
    ? (r.foal
        ? (r.kin?.young ?? (r.challenge ? founding(r.world, r.starter).young : w.foal)) + '也跟上了队伍。'
        : '族群安顿下来了。') +
      '新栖息地诞生了 ' +
      r.born +
      ' 只幼崽。'
    : r.reason + '让队伍停在了第 ' + fmt(r.distance) + ' 米。'
  const alert = r.win ? '' : r.reason.includes('耗尽') ? w.help : '下次试试提前聚拢，或者冲刺躲避伏击。'
  const note = isDay(r.challenge)
    ? '<p class="daily-result">每日同行 · ' +
      objective(r.seed) +
      ' · ' +
      (r.bonus ? '达成，奖励 ' + r.bonus + ' 琥珀已计入' : complete(r) ? '已达成' : '未达成') +
      '</p>'
    : ''
  const kin = r.kin
  const story = r.story && kin ? r.story : undefined
  const memory = kin
    ? `<button class="kin-open history" data-action="family:${r.starter}"><span>${icon('heart')} ${kin.leader} 与 ${kin.young} · 亲密 ${kin.bond}</span><span>${kin.passed ? (kin.nextGift === 'none' ? kin.young + '长大了' : '传下「' + gifts[kin.nextGift][0] + '」 · ' + gifts[kin.nextGift][1]) : !kin.foal ? '记住走失的' + kin.young : '一起歇一歇，再出发'}</span><b>家谱 ›</b></button>`
    : r.challenge
      ? '<p class="flags">固定路线挑战 · 家族进度不变</p>'
      : ''
  const next = r.win && idx + 1 < worlds.length
  return `<section class="page dark report enter${story ? ' filmed' : ''}">${back(fromBook ? 'journal' : 'home', fromBook ? '返回手记' : '返回主页')}
  <div class="report-body">
    ${title(r.win ? 'JOURNEY COMPLETE' : 'END OF THE TRAIL', r.win ? '抵达' + w.home : '旅程止步于此')}
    ${
      story
        ? `<p class="epilogue">${story.epilogue}</p>
    ${r.win ? '' : `<p class="subtitle">${reason}${alert}</p>`}`
        : `<p class="subtitle">${reason}${alert}</p>`
    }${note}${memory}
    <div class="metrics">${stats.map(([label, n]) => '<div><b>' + n + '</b><span>' + label + '</span></div>').join('')}</div>
    <div class="map-sheet">
      <div class="label"><h3>${w.title} · 第 ${r.lineage} 代</h3><span>${fmt(r.distance)} m · ${clock(r.duration)}</span></div>
      ${pathSvg(r)}
      ${r.action ? `<div class="trial-results"><span>${icon('shield')}挑战成功 <b>${r.action.wins}</b></span><span>${icon('charge')}最高连击 <b>${r.action.best}</b></span><span>${icon('amber')}挑战琥珀 <b>${r.action.medals}</b></span></div>` : ''}
      ${story ? `<button class="open-chronicle" data-action="chronicle">${icon('journal')}<span>与${story.mentor.name}同行</span><b>回看章节档案 ${icon('right')}</b></button>` : ''}
      <div class="key"><span>成长与救援</span><span>险境</span><span>损失</span><button class="copy-code" aria-label="复制路线码" title="复制路线码" data-action="copy-route">${routeCode(r)} ${icon('copy')}</button></div>
    </div>
    <p class="award"><span>${icon('amber')} 琥珀 +${r.reward}</span><span>${r.seen.length} 种动物相遇</span>${story && r.born ? '<span>' + r.born + ' 只幼崽出生</span>' : ''}${p.best[r.world]?.id === r.id ? '<span>个人最佳</span>' : ''}</p>
    <div class="result-actions">${navLink('postcard', '保存纪念卡', 'download')}${navLink('replay', '重走此路', 'repeat')}${kin?.passed && !fromBook ? (next ? navLink('next-run', '下一章', 'arrow') : '') + primary('succeed', '让' + kin.young + '领队') : primary(next ? 'next-run' : 'setup', next ? '下一章' : '再出发')}</div>
  </div></section>`
}
export function journal(p: Profile) {
  return `<div class="page dark enter">${back()}${title('FIELD NOTES', '迁徙手记')}
  <div class="log-body"><button class="kin-open" data-action="family">${icon('heart')} 查看家谱 ›</button>
    <div class="metrics">${[
      ['旅程', p.runs],
      ['抵达', p.wins],
      ['接回同伴', p.saved],
      ['幼崽出生', p.born],
    ]
      .map(([label, n]) => '<div><b>' + n + '</b><span>' + label + '</span></div>')
      .join('')}</div>
    <div class="label"><h3>最近旅程</h3>${navLink('challenge', '每日同行与路线码', 'sun')}</div>
    ${
      p.records.length
        ? p.records
            .map(
              (r, i) => `<button class="log-item" data-action="record:${i}">
     <img src="${art(r.world)}" alt=""><span><b>${realm(r.world).title}</b><small>${new Date(r.created).toLocaleDateString()} · ${species[r.starter].name} · ${modeOf(r.mode).name}</small>${r.kin && r.story ? `<small class="log-cast">第 ${r.kin.generation} 代 · ${r.kin.leader}、${r.kin.young}与${r.story.mentor.name}</small>` : ''}</span>
     <span>${r.win ? '抵达' : '止步'} · ${fmt(r.distance)} m<small>${fmt(r.score)} 分</small></span>${icon('right')}
    </button>`
            )
            .join('')
        : `<div class="empty">${icon('journal')}<p>每次旅程结束后，你走过的路线和相遇的动物都会记在这里。</p>${primary('setup', '第一次迁徙')}</div>`
    }
  </div></div>`
}
export function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
export async function postcard(r: RecordRun) {
  const w = realm(r.world)
  const image = new Image()
  image.src = art(r.world)
  await image.decode()
  const el = document.createElement('canvas')
  el.width = 1440
  el.height = 900
  const c = el.getContext('2d')!
  c.drawImage(image, 0, 0, 1440, 810)
  const shade = c.createLinearGradient(0, 190, 0, 900)
  shade.addColorStop(0, '#23121100')
  shade.addColorStop(0.79, '#211514ed')
  shade.addColorStop(1, '#211514')
  c.fillStyle = shade
  c.fillRect(0, 0, 1440, 900)
  const side = c.createLinearGradient(0, 0, 780, 0)
  side.addColorStop(0, '#1d1114b8')
  side.addColorStop(1, '#1d111400')
  c.fillStyle = side
  c.fillRect(0, 0, 800, 900)
  c.fillStyle = '#fff1ca'
  c.font = '148px Brush,KaiTi'
  c.fillText('野渡', 82, 219)
  c.font = '600 34px Cinzel,serif'
  c.fillStyle = '#ffcd7e'
  c.fillText('W I L D B O U N D', 92, 285)
  c.font = 'bold 54px Display,serif'
  c.fillStyle = '#fff1ca'
  c.fillText(w.title + ' · ' + (r.win ? '抵达' + w.home : '迁徙手记'), 88, 611)
  if (r.story && r.kin) {
    c.font = '30px Display,serif'
    c.fillStyle = '#ffda9b'
    c.fillText(r.kin.leader + '与' + r.kin.young + '　·　和长辈' + r.story.mentor.name + '同行', 90, 532)
    c.fillStyle = '#fff1ca'
  }
  c.font = '29px Microsoft YaHei,sans-serif'
  c.fillText(
    '第 ' +
      r.lineage +
      ' 代     ' +
      fmt(r.distance) +
      ' 米     ' +
      clock(r.duration) +
      '     ' +
      r.survived +
      ' 只同行     ' +
      fmt(r.score) +
      ' 分',
    90,
    681
  )
  c.font = '23px Georgia'
  c.fillStyle = '#ffda9b'
  c.textAlign = 'right'
  c.fillText('路线码 ' + routeCode(r), 1344, 680)
  c.beginPath()
  c.lineWidth = 3
  c.strokeStyle = '#ffd17a'
  c.lineJoin = 'round'
  for (const t of r.trail) c.lineTo(99 + (1242 * t.s) / r.length, 784 + clamp(t.x, -13, 13) * 4.4)
  c.stroke()
  for (const e of r.events) {
    c.beginPath()
    c.fillStyle = e.type === 'danger' ? '#ff896d' : e.type === 'ford' ? '#65ced8' : '#ffeecc'
    c.arc(99 + (e.s / r.length) * 1242, 784 + e.x * 4.4, 5, 0, Math.PI * 2)
    c.fill()
  }
  download(el.toDataURL('image/png'), '野渡-' + w.title + '-' + r.seed + '.png')
}
