import { combatReport } from './encounterUi'
import { stalker } from './combat'
import { fordIcon } from './atlas'
import { child, dist, herd, type Savanna, type FreePanel, type Point } from './model'
import { eddy, banks, bed, depth, gauge, pantry, gate, names, shore } from './river'
import { blocked, ford, objective, storyBlurb, flooded } from './delta'
import { command, safe } from './panelKit'

export const panelNames: Record<string, string> = {
  map: '河谷与湿地',
  herd: '河岸家族',
  log: '沿河手记',
  help: '渡水与守巢',
}
export const deltaCard = `<button class="d-school f-glass" data-free="play" data-label="swim" hidden></button><section class="d-decision" hidden><button data-free="path:0" data-label="left"></button><button data-free="path:1" data-label="right"></button></section>`
import { riverBadge } from './crossHud'
export const channel = `<button class="d-channel" data-free="river" title="跨区迁居 · Y" aria-keyshortcuts="Y">${riverBadge}<span data-label="channel">迁居湿地</span><b>›</b></button>`
export function deltaPanel(key: FreePanel, s: Savanna) {
  const d = s.delta,
    p = s.animals[0]
  if (key === 'river') {
    const home = !!d?.inside,
      at = home ? banks[gate] : s.sites[ford],
      n = dist(p, at),
      near = n <= (home ? 6 : 10)
    const reason = home
      ? d.companion
        ? '先把同行者送到目的地'
        : d.strike
          ? '先脱离鳄鱼伏击'
          : d.raid
            ? '先结束领地争夺'
            : ''
      : blocked(s)
    return `<div class="d-story">
 <div class="d-cross-route"><span>${home ? '千羽湿地' : '非洲草原'}</span>${riverBadge}<span>${home ? '非洲草原' : '千羽湿地'}</span></div>
 <small>${near ? '第二步 · 确认举家渡河' : '第一步 · 带队前往渡口'}</small>
 <h3>${home ? '沿着旧蹄印，回到南岸' : '带家族去追一场洪水'}</h3>
 <p>${near ? '水面不总是平静。过河时，用按钮或数字 1、2 替家人做决定。' + (d?.visits ? '可跳过镜头，保留抉择。' : '第一趟请跟着家人走完全程。') : '点下方的「前往' + (home ? '回风渡' : '南岸浅滩') + '」。到岸后会自动提醒你确认，沿途可随时改道。'}</p>
 <p>${home ? '草原的家园还在。再次回来，湿地的水位、巢址和故事都会接着走。' : '西边高岛能避洪，东边低洲食物多。靠近巢址，决定是结盟还是驱逐旧群。'}</p>
 <p>同一家族 · 第 ${s.generation} 代 · ${herd(s).length} 位成员<br>${home ? '河谷暂时静止' : '草原暂时静止'}，保留成长和记忆。</p>
 <b>${reason || (home ? '回风渡' : '南岸浅滩') + ' · ' + (near ? '已抵达' : Math.ceil(n) + ' 米')}</b>
 </div><div class="f-stack">${reason ? command('resume', '继续照看家人', 'back') : near ? command('cross', home ? '举家返回草原' : '举家迁入湿地', 'herd', 'primary') : command(home ? 'bank:3' : 'ford', home ? '前往回风渡' : '前往南岸浅滩', 'pin', 'primary')}
 ${command('map', '查看地图', 'journal')}</div>`
  }
  if (!d?.inside) return
  const b = d.den < 0 ? '尚未落脚' : banks[d.den].name,
    t = gauge(d),
    q = objective(s)
  const line = `${b} · ${d.den < 0 ? '地图选址' : flooded(d) ? '巢口进水' : d.shared ? '共栖' : '独守'} · 控制 ${Math.ceil(d.strength)}% · 储粮 ${d.stores}`
  if (key === 'map')
    return `<section class="f-map-wrap"><div class="f-atlas"><canvas data-field-map width="1080" height="1080" aria-label="沿河全图，点选位置标记"></canvas><div class="f-north">N ↑</div><div class="f-scale">18 m</div></div>
 <div class="f-map-index has-waters d-index"><p class="f-kicker">${shore(p)} · ${t[0]} ${Math.ceil(t[1])} 秒</p>
 <p>${line}</p><p>≈ 回风渡 · 返乡　红色 · 威胁</p>${combatReport(s, 'map')}
 ${banks.map((a, i) => `<div class="at-row"><button data-free="bankpin:${i}" class="${q.id === i ? 'd-next' : ''}"><b>${i + 1}　${a.name}</b> <span>${i === d.den ? '家园 · ' : ''}${Math.round(dist(p, a))} m</span><small>${pantry.includes(i) && d.harvest[i] > d.clock ? '食场休养 ' + Math.ceil(d.harvest[i] - d.clock) + ' 秒' : depth(d, a) > 0.27 ? '水深 ' + depth(d, a).toFixed(1) + ' 米 · ' + a.note : a.note}</small></button><button data-free="bank:${i}" aria-label="前往${a.name}">前往</button></div>`).join('')}
 </div></section>`
  if (key === 'log')
    return `<div class="d-story"><small>第 ${s.generation} 代 · ${b} · ${d.cycles} 次汛期</small><h3>${names[d.story]}　${d.step}/3</h3><p>${storyBlurb[d.story]}</p><b>${s.hint} · ${banks[q.id].name}</b><p>${[d.drained ? '分洪道已开' : d.reinforced ? '低洲有护堤' : '', d.safe ? '浅滩可安全通行' : '', d.rescued ? '水牛帮助防守' : '', d.crest ? '食场加速恢复' : ''].filter(Boolean).join(' · ')}</p>
 ${command('guide', '跟随线索', 'pin', 'primary')} ${command('river', '跨区迁居', 'herd')}
 ${d.notes.map((l) => '<p>' + safe(l) + '</p>').join('')}</div>`
  if (key === 'herd')
    return `<div class="d-story"><small>${line}</small><h3>渡水的家人</h3><p>每一代完成沿河故事并觅食一次。孩子成年后，一起回巢按 E 交班。草原原有分工会在归乡后恢复。</p>
 ${command('snack', '分食储粮 · ' + d.stores, 'leaf')} ${command('river', '跨区迁居', 'journal')}
 ${herd(s)
   .map(
     (a) =>
       `<p><b>${safe(a.name)} · ${a === p ? '领队' : a === child(s) ? '幼崽 · 成长 ' + Math.floor(a.age * 100) + '%' : a.role === 'elder' ? '长辈' : '同伴'}</b>　生命 ${Math.ceil(a.hp)}　亲密 ${Math.ceil(a.bond)}　${Math.round(dist(a, p))} 米　${command('observe:' + a.id, '跟拍', 'eye')}</p>`
   )
   .join('')}</div>`
  if (key === 'help')
    return `<div class="d-story"><small>裂石河谷 · 千羽湿地</small><h3>读水，躲鳄，守住巢口</h3>
 <p>按 M 看实时水位和食场，点图标记，再点「前往」出发。WASD 或点地面改道。空格收紧队列能减小漂移和水花，R 召回掉队的家人。急流中体力耗尽会受伤。</p>
 <p>水下的鳄鱼会预判行进方向。气泡会变成红色咬合线。移出红线或按 J 侧闪。遇到敌群，等它压低身子，出现金圈时再按 J。按 R 可让家人一起守巢。</p>
 <p>三个巢址任选一个。近岸点选分食或迎战，也能按 1 / 2。分食换来更早的示警，驱赶则能多留储粮。控制归零需要重新占领。睡莲汀进水后尽快去榕根岛按 E 避难。</p>
 <p>${s.pride ? '食场按 E 潜行寻猎，再按 E 靠近，6 米内按 J 扑击。' : '食场按 E 和幼崽拔莲根。'} B 分食储粮，F 安抚，E 饮水或休整。完成本代故事并觅食，幼崽成年后回巢按 E 交班。</p>
 <p>完成故事和觅食后，按 Q 陪孩子穿浪。追上三道金色水纹，每次等孩子跟上按 E。成功后孩子接班时逆流漂移减半。</p><p>V 切换视角，拖动转向，L 看手记。点小地图下方的迁居按钮或按 Y 跨区。</p></div>`
  if (key === 'victory' || key === 'ended')
    return `<div class="d-story"><small>第 ${s.generation} 代 · ${b}</small><h3>${safe(s.reason)}</h3>
 <p>${safe(s.family[0] || line)}</p>${key === 'victory' ? '<b>下一章 · ' + names[d.story] + '</b><p>' + storyBlurb[d.story] + '</p>' : ''}</div><div class="f-stack">${key === 'victory' ? command('resume', '接过家族，继续生存', 'play', 'primary') : command('reset', '重新开始', 'repeat', 'primary') + command('import', '恢复存档', 'upload')}${command('export', '导出存档', 'download')}${command('home', '返回主页', 'home')}</div>`
}
let atlas: HTMLCanvasElement | undefined,
  heights: Float32Array | undefined,
  tide = -99,
  levee = false
function chart(h: number, reinforced: boolean) {
  const n = 216
  if (!atlas || !heights || levee !== reinforced) {
    levee = reinforced
    tide = -99
    atlas = document.createElement('canvas')
    atlas.width = atlas.height = n
    heights = Float32Array.from({ length: n * n }, (_, i) =>
      bed((i % n) / 1.5 - 72, Math.floor(i / n) / 1.5 - 72, reinforced)
    )
  }
  if (Math.abs(tide - h) > 0.054) {
    tide = h
    const pen = atlas.getContext('2d')!,
      pixels = pen.createImageData(n, n)
    for (let i = 0; i < heights.length; i++) {
      const y = heights[i]
      const color =
        y < h - 0.8
          ? [21, 65, 79]
          : y < h - 0.26
            ? [35, 106, 119]
            : y < h
              ? [94, 163, 155]
              : y < h + 0.13
                ? [215, 184, 112]
                : y > 3
                  ? [119, 74, 49]
                  : y > 1.6
                    ? [176, 140, 78]
                    : [117, 136, 76]
      for (let j = 0; j < 3; j++) pixels.data[4 * i + j] = color[j] + (Math.round(y * 11) % 11)
      pixels.data[i * 4 + 3] = 255
    }
    pen.putImageData(pixels, 0, 0)
  }
  return atlas
}
export function drawDelta(canvas: HTMLCanvasElement, s: Savanna, yaw = 0, large = false) {
  const ctx = canvas.getContext('2d')!,
    d = s.delta!,
    p = s.animals[0],
    q = objective(s)
  ctx.save()
  ctx.scale(canvas.width / 144, canvas.height / 144)
  ctx.translate(72, 72)
  if (!large) {
    ctx.fillStyle = '#54472d'
    ctx.fillRect(-72, -72, 144, 144)
    ctx.scale(72 / 42, 72 / 42)
    ctx.rotate(-yaw)
    ctx.translate(-p.x, -p.z)
  }
  ctx.drawImage(chart(d.flood, d.reinforced), -72, -72, 144, 144)
  const dot = (a: Point, r: number, c: string) => {
    ctx.beginPath()
    ctx.arc(a.x, a.z, r, 0, Math.PI * 2)
    ctx.fillStyle = c
    ctx.fill()
    ctx.strokeStyle = '#16261b'
    ctx.lineWidth = 0.51
    ctx.stroke()
  }
  const path = (a: Point, c: string) => {
    ctx.beginPath()
    ctx.moveTo(p.x, p.z)
    ctx.lineTo(a.x, a.z)
    ctx.lineWidth = 0.91
    ctx.strokeStyle = c
    ctx.stroke()
  }
  if (d.swim) dot(eddy(d), 3.6, '#ffc240')
  path(d.swim ? eddy(d) : s.destination || s.waypoint || banks[q.id], '#ffe69b')
  if (s.waypoint) dot(s.waypoint, 2, '#ffbd44')
  ctx.font = 'bold 3.7px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  banks.forEach((b, i) => {
    if (q.id === i) dot(b, large ? 4.68 : 6, '#f8c366')
    if (i === gate) {
      ctx.save()
      ctx.translate(b.x, b.z)
      ctx.scale(large ? 0.32 : 0.245, large ? 0.32 : 0.245)
      if (!large) ctx.rotate(yaw)
      fordIcon(ctx, 0, 0, large)
      ctx.restore()
      return
    }
    dot(
      b,
      large ? 3.45 : 2.78,
      i === d.den ? '#ffd875' : i < 3 ? '#d9663c' : pantry.includes(i) ? '#337755' : '#20362f'
    )
    if (large) {
      ctx.fillStyle = i === d.den ? '#382416' : '#fff9cb'
      ctx.fillText(String(i + 1), b.x, b.z + 0.26)
    }
  })
  for (let i = 0; i < 5; i++) {
    const c = stalker(d, i)
    if (c && (depth(d, c) > 0.25 || d.jaws?.[i]?.stun)) dot(c, 1.56, '#fc6242')
  }
  for (const m of s.battle?.tracks || [])
    if (m.wet && (m.loss || m.remaining)) {
      ctx.save()
      ctx.translate(m.x, m.z)
      if (!large) ctx.rotate(yaw)
      ctx.font = 'bold 6px sans-serif'
      ctx.fillStyle = '#ffe196'
      ctx.strokeStyle = '#302017'
      ctx.lineWidth = 0.8
      ctx.strokeText(m.loss ? '✧' : '×', 0, 0)
      ctx.fillText(m.loss ? '✧' : '×', 0, 0)
      ctx.restore()
    }
  if (d.raid) dot(d.raid, 2.54, '#ff552f')
  if (d.companion) dot(d.companion, 2, '#aefdd9')
  if (d.prey) dot(d.prey, 2, '#ffc650')
  for (const m of herd(s).slice(1))
    dot(m, m === child(s) ? 1.8 : 1.25, m === child(s) ? '#ffc3be' : '#fffbe4')
  ctx.translate(p.x, p.z)
  if (!large) {
    ctx.save()
    ctx.translate(0, -33)
    ctx.rotate(yaw)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 7px sans-serif'
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#281706'
    ctx.strokeText('N', 0, 0)
    ctx.fillStyle = '#fffbe4'
    ctx.fillText('N', 0, 0)
    ctx.restore()
  }
  ctx.rotate(p.yaw)
  ctx.scale(large ? 0.79 : 0.96, large ? 0.79 : 0.96)
  ctx.beginPath()
  ctx.moveTo(0, -6)
  ctx.lineTo(-3.73, 4)
  ctx.lineTo(0, 2.6)
  ctx.lineTo(3.73, 4)
  ctx.closePath()
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.strokeStyle = '#16261b'
  ctx.lineWidth = 0.81
  ctx.stroke()
  ctx.restore()
}
