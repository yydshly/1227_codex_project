import { child, climates, dist, type Basin, type Savanna, type Site } from './model'
import { basin, migrationTarget } from './ecology'
import { learned } from './learning'
import { fieldReady, guidePoint, journeyInfo, nextStory } from './generations'
import { weatherDuration } from './simulation'
import { mark, safe, who } from './panelKit'
import { familyHelp, familyPage } from './sagaUi'
import { safeRadius } from './stampede'
import { fieldMarker, fieldRadius } from './taleAction'

import { tacticMarker, tacticRadius } from './tactics'
import { habitat, stopAt } from './territory'

export function dynamicSites(s: Savanna) {
  const e = s.eco
  if (!e?.saga || e.saga.choice === -1) return []
  return e.route.flatMap((_, i) => {
    const place = habitat(s, i) && stopAt(s, i)
    return place ? [place] : []
  })
}
export const routeTarget = (s: Savanna) =>
  s.eco && s.eco.saga?.choice !== -1 && s.eco.target >= 0
    ? s.eco.saga
      ? stopAt(s, s.eco.step)
      : s.sites[s.eco.target]
    : undefined
export const escort = (s: Savanna) =>
  s.eco?.escort && s.eco.step < s.eco.route.length && s.eco.outing < 0
    ? s.animals.find((a) => a.id === s.eco?.escort && a.hp > 0)
    : undefined
export const routeColor = '#baf9d2'
export const activeChallenge = (s: Savanna) => !!s.eco?.saga && s.eco.saga.phase !== 'idle'
export const escortColor = '#eac5ff'
// Keep a timed carry, a crossing or a family member in danger in focus.
// The player can still explicitly scout for prey with R.
export function followingRoute(s: Savanna) {
  const e = s.eco
  if (!e) return false
  if (e.saga)
    return (
      e.saga.choice !== -1 &&
      (e.saga.phase !== 'idle' ||
        e.saga.left > 0 ||
        (e.target >= 0 &&
          !s.pride?.meat &&
          !s.pride?.sneak &&
          !s.pride?.ready &&
          (!s.pride || s.pride.follow) &&
          s.water >= 30 &&
          s.food >= 30))
    )
  if (e.outing >= 0 || e.enemy) return true
  if (e.target < 0 || !e.step) return false
  return e.story !== 'spring' || (e.step === 3 && (e.firePassed || s.weather === 'fire'))
}
export const showHunt = (s: Savanna) =>
  !s.eco?.chase &&
  !s.eco?.saga?.mentor &&
  !activeChallenge(s) &&
  (!followingRoute(s) || !!(s.pride?.scent && !s.eco?.enemy))
export function route(s: Savanna) {
  const site = routeTarget(s),
    point = site && guidePoint(s)
  if (!site || !point) return
  const e = s.eco!,
    escorting = e.escort && point === escort(s)
  const active = e.rush ? 'rush' : e.saga?.phase
  const radius = e.saga?.tactic
    ? tacticRadius(s)
    : e.saga?.field
      ? fieldRadius(s)
      : active === 'rush'
        ? safeRadius
        : active === 'trail'
          ? 2.2
          : escorting
            ? 5
            : point === site || e.saga
              ? site.r + 1.55
              : 1
  const name = e.saga?.tactic
    ? tacticMarker(s)
    : e.saga?.field
      ? fieldMarker(s)
      : active === 'rush'
        ? '青圈'
        : active === 'trail'
          ? '足迹'
          : escorting
            ? escort(s)!.name
            : point === site || e.saga
              ? site.name
              : e.route[2] === 23
                ? '东岸'
                : '西岸'
  const distance = dist(s.animals[0], point)
  return {
    point,
    site,
    name,
    radius,
    distance,
    focused:
      activeChallenge(s) ||
      !!e.saga?.left ||
      !!(e.saga?.arc?.terrain && s.destination && dist(point, s.destination) < 1),
    arrived: distance <= radius,
  }
}

// The HUD and the click handler must resolve the same destination. Keep live
// rescues in front, then respect map pins. Never send a starving herd to ash.
export function wayfinder(s: Savanna, task = route(s)) {
  const p = s.animals[0],
    e = s.eco
  if (task?.focused || e?.enemy || e?.rush || e?.chase || (e?.story === 'elephant' && e.step === 1))
    return task
  const pin = s.waypoint
  if (pin && dist(p, pin) > 3) return { point: pin, name: pin.name, distance: dist(p, pin), arrived: false }
  const grass = !s.pride && s.food < 33 && s.food < s.water
  if (!grass && s.water >= 33) {
    const home = s.sites[s.home]
    if (
      !task &&
      home &&
      (s.pride ? s.pride.meat || (s.pride.trial && fieldReady(s)) : fieldReady(s) && learned(s))
    ) {
      const distance = dist(p, home)
      return { point: home, name: home.name, distance, arrived: distance < home.r + 1 }
    }
    if (!task && !s.pride && !home) {
      const thirsty = !s.drinks && s.meals > 0
      const candidates = s.sites.filter(
        (d) =>
          (thirsty
            ? d.kind === 'pond' && d.stock >= 6
            : s.hay >= 2
              ? d.kind === 'den'
              : d.kind === 'grass' && d.stock >= 22) && !s.fires.some((f) => dist(f, d) < d.r + f.r)
      )
      const d = candidates.sort((a, b) => dist(a, p) - dist(b, p))[0]
      if (d) return { point: d, name: d.name, distance: dist(p, d), arrived: dist(p, d) < d.r + 1 }
    }
    return task
  }
  let pick: Site | undefined,
    cost = Infinity
  for (const d of s.sites) {
    if (
      grass
        ? d.kind !== 'grass' || d.stock < 22
        : d.kind !== 'ford' && !((d.kind === 'pond' || (d.kind === 'well' && d.active)) && d.stock >= 6)
    )
      continue
    if (s.fires.some((f) => f.r > 0 && dist(f, d) < f.r + d.r)) continue
    const distance = dist(p, d)
    const score = distance + (grass && d.stock < 33 && distance > d.r + 1 ? 9 : 0)
    if (score < cost) {
      cost = score
      pick = d
    }
  }
  if (!pick) return task
  const distance = dist(p, pick)
  return { point: pick, name: pick.name, distance, arrived: distance <= pick.r + 0.5 }
}
export function waterStatus(w: Basin) {
  if (w.burn > 0) return { color: '#ff9671', label: '火痕' }
  if (w.pressure >= 50) return { color: '#ffbe88', label: '迁出' }
  if (w.wet < 25) return { color: '#f0cd84', label: '缺水' }
  if (w.pressure >= 38) return { color: '#fbde98', label: '休养' }
  return { color: '#8fe5ea', label: '水足' }
}
// Survey actual moving groups when opening the paused map or journal.
// Group paths by shore so clustered animals leave a single readable arrow.
export function migration(s: Savanna) {
  const waters = (s.eco?.basins ?? []).map((w) => ({
    w,
    site: s.sites[w.pond],
    total: 0,
    incoming: 0,
    outgoing: 0,
  }))
  const paths = new Map<string, { from: Site; to: Site; count: number }>()
  if (!s.eco) return { waters, paths: [] }
  for (const a of s.animals) {
    if (a.role !== 'wild' || a.hp <= 0 || a.kind === 'egret' || a.id === s.eco.escort) continue
    const local = basin(s, a)
    const here = waters.find((v) => v.w === local)
    if (!here) continue
    here.total++
    const d = migrationTarget(s, a)
    if (!d) continue
    const arriving = basin(s, d)
    const there = waters.find((v) => v.w === arriving)
    if (!there || there === here) continue
    here.outgoing++
    there.incoming++
    const key = here.w.pond + '-' + there.w.pond,
      path = paths.get(key)
    if (path) path.count++
    else paths.set(key, { from: here.site, to: there.site, count: 1 })
  }
  return { waters, paths: [...paths.values()].sort((a, b) => b.count - a.count) }
}
function climate(s: Savanna) {
  const e = s.eco
  if (!e) return climates[s.weather]
  return (
    '第 ' +
    e.season +
    ' 季 · ' +
    climates[s.weather] +
    (s.weather === 'rain' ? ' · 雨区 ' + safe(s.sites[e.front].name) : '')
  )
}
function forecast(s: Savanna) {
  const e = s.eco!
  const next = e.basins[(e.basins.findIndex((b) => b.pond === e.front) + 1) % e.basins.length]
  const wait =
    Math.ceil(s.weatherLeft) +
    (s.weather === 'rain' ? weatherDuration(s, 'sun') : 0) +
    (s.weather === 'rain' || s.weather === 'sun' ? weatherDuration(s, 'drought') : 0) +
    (s.weather === 'fire' ? 0 : weatherDuration(s, 'fire'))
  return '下场雨 · ' + safe(s.sites[next.pond].name) + ' · 约 ' + wait + ' 秒后'
}
function guide(s: Savanna) {
  const target = route(s)
  if (!target)
    return s.eco?.saga?.choice === -1
      ? `<button class="f-route" data-free="log">${mark('atlas')}查看家族抉择 ${mark('right')}</button>`
      : ''
  return !target.arrived
    ? `<button class="f-route" data-free="guide">${mark('pin')}前往${safe(target.name)} <small>${Math.round(target.distance)} m</small> ${mark('right')}</button>`
    : `<p class="f-arrived">${mark('check')}已到达${safe(target.name)}</p>`
}
function escortNote(s: Savanna) {
  const a = escort(s)
  if (s.eco?.enemy && s.eco.outing >= 0)
    return `<p class="f-escort">${mark('threat')}守住幼崽 · 等鬣狗进入 14 米内再按 R 驱赶</p>`
  return a
    ? `<p class="f-escort">${mark('herd')}${s.eco?.step === 3 ? '已送回' : s.eco?.step ? '护送' : '寻找'} · ${who(a)}　相距 ${Math.round(dist(s.animals[0], a))} m${s.eco?.enemy ? ' · 鬣狗逼近' : s.eco?.trust === 0 ? ' · 受惊' : ''}</p>`
    : ''
}
export function waterReport(s: Savanna, compact = false) {
  if (!s.eco) return ''
  const { waters, paths } = migration(s),
    here = basin(s, s.animals[0])
  const flow = paths
    .slice(0, compact ? 1 : 3)
    .map((a) => `${safe(a.from.name)} → ${safe(a.to.name)} · ${a.count} 只`)
    .join('　')
  return `<section class="f-waters${compact ? ' compact' : ''}">
    <div class="f-season">${mark(s.weather === 'rain' ? 'rain' : s.weather === 'fire' ? 'campfire' : 'sun')}${climate(s)}</div>
    <p class="f-flow">${mark('rain')}${forecast(s)}</p>
    <div class="f-basins">${waters
      .map(({ w, site, total, incoming, outgoing }) => {
        const status = waterStatus(w)
        return `<button data-free="point:${site.x}:${site.z}" style="--shore:${status.color}" title="标记${safe(site.name)}">
        <b>${mark('pond')}${safe(site.name)}${here?.pond === w.pond ? (compact ? ' •' : ' · 此地') : ''}</b>
        <span>${status.label}${w.burn > 0 ? ' ' + Math.ceil(w.burn) + 's' : ''}</span>
        ${compact ? '' : `<small>水分 ${Math.round(w.wet)}% · 压力 ${Math.round(w.pressure)}</small><small>野群 ${total} 只${incoming ? ' · 迁入 ' + incoming : ''}${outgoing ? ' · 迁出 ' + outgoing : ''}</small>`}
      </button>`
      })
      .join('')}</div>
    <p class="f-flow">${mark('trail')}${flow || '野群仍在各自的水系觅食'}</p>
    ${compact ? '' : `<p class="f-muted">采草和捕猎会增加当地压力。达到 50，野群开始迁出。换片水草地，让旧路上的草甸休养。点水系可在地图标记。</p>`}
    ${!compact && s.eco.refuge.length ? `<p class="f-planned">${mark('grove')}避火林 · ${s.eco.refuge.map((v) => safe(s.sites[v].name)).join('、')}</p>` : ''}
    ${!compact && s.eco.springs.length ? `<p class="f-planned">${mark('well')}守护的泉眼 · ${s.eco.springs.map((v) => safe(s.sites[v].name)).join('、')}</p>` : ''}
    ${!compact && s.eco.nursery.length ? `<p class="f-planned">${mark('grass')}复育草场 · ${s.eco.nursery.map((v) => safe(s.sites[v].name)).join('、')} · 再生快 60%</p>` : ''}
    ${!compact && s.eco.crossings ? `<p class="f-planned">${mark('ford')}记得渡河的路 · 深水中体力消耗降低</p>` : ''}
    ${!compact && s.eco.friends ? `<p class="f-planned">${mark('shield')}象群守护 · ${s.eco.shield ? '本代还能抵挡一次袭击' : s.generation === 2 ? '下一代起可抵挡袭击' : '本代已挡下一击'}</p>` : ''}
    ${compact ? guide(s) + escortNote(s) : ''}
  </section>`
}
export function fieldNotes(s: Savanna) {
  const j = journeyInfo(s),
    e = s.eco,
    k = child(s)
  if (!j || !e) {
    return `<section class="f-journey"><h3>继续原来的旅程</h3><p>本代沿用旧存档的交班条件。下一代将开启「${safe(nextStory(s))}」。</p></section>`
  }
  if (e.saga) return familyPage(s, j, guide(s))
  const entries = e.chronicle
  return `<section class="f-journey">
   <div class="f-journey-top"><h3>第 ${s.generation} 代 · ${safe(j.title)}</h3><span>${k ? who(k) + ' · 成长 ' + Math.floor(j.age) + '%' : '等待幼崽'}</span></div>
   <div class="f-age-bar"><i style="width:${Math.min(100, Math.max(0, j.age))}%"></i></div>
   <div class="f-next-step"><div><h4>${!j.ready && j.done === j.stages.length ? '陪伴幼崽长大' : safe(j.step)}</h4><p>${safe(j.hint)}</p></div>${guide(s)}</div>
   ${e && e.outing >= 0 ? '' : escortNote(s)}
   <ol class="f-chapters">${j.stages.map((stage, i) => `<li class="${i < j.done ? 'complete' : i === j.done ? 'now' : ''}"><i>${i < j.done ? mark('check') : i + 1}</i>${safe(stage)}</li>`).join('')}</ol>
   ${
     e?.route.length
       ? `<p class="f-planned">${mark('pin')}${e.route
           .filter((v, i) => !i || v !== e.route[i - 1])
           .map((v) => safe(s.sites[v].name))
           .join(' → ')}</p>`
       : ''
   }
   ${e.dodge ? `<p class="f-planned">${mark('shield')}追逐练习 · ${e.dodge === 'ready' ? '幼崽可以闪避一次袭击' : '已躲过一次袭击'}</p>` : ''}
   ${e?.trips.length ? `<p class="f-planned">${mark('paw')}已实践 · ${e.trips.map((i) => safe(s.sites[i].name)).join('、')}</p>` : ''}
   ${e && e.outing >= 0 ? `<p class="f-muted">${e.trips.length ? '靠近树荫辨认足迹。守在幼崽身旁，等鬣狗进入 14 米内，按 R 驱赶。' : '让幼崽带路。跟着它去水边，等它靠近后一起饮水。'}</p>` : j.detail && j.detail !== j.hint ? `<p class="f-muted">${safe(j.detail)}</p>` : ''}
   <div class="f-next-life"><p><b>${e.step === e.route.length ? '本代收获' : '完成后'}</b>${safe(j.reward)}</p><p><b>下一代</b>${safe(j.next)}</p></div>
   ${entries.length ? `<details class="f-chronicle"><summary>家族记忆 · ${entries.length} 段</summary>${entries.map((t) => `<p>${safe(t)}</p>`).join('')}</details>` : ''}
  </section>`
}
const earlyHelp = [
  [
    'paw',
    '和幼崽玩追逐 · Q',
    '幼崽领路取水后，挑个安全的时候点“陪幼崽追逐”。金圈出现时，点圈外地面或用方向键跑出去。三回躲开两次，幼崽学会闪避一次袭击。再次按 Q 可结束。',
  ],
  [
    'atlas',
    '本代旅程 · L',
    '任务条上的脚印记录幼崽成长。点任务条看手记，核对本代经历、收获和下一代。点“前往”可直接出发。',
  ],
  [
    'pin',
    '路标与护送',
    '浅绿标志是本代目标，淡紫标志是护送对象。金色路标保留你手动标记的方向。小象遇险时在它身边按 R 驱赶鬣狗，受惊后按 E 安抚。',
  ],
  [
    'paw',
    '野外实践',
    '前四代中，成长达到 35% 和 72% 后，带孩子同行。旅途中它会带你去找水，再一起到林地辨认足迹。留在孩子身边，等鬣狗靠近到 14 米，按 R 驱赶。',
  ],
  [
    'trail',
    '家族抉择 · 第五代起',
    '按 L 或点任务条看手记。前几代留下的变化和水草状况会影响本代的故事。点选一条路，或按 1、2 决定。带着孩子完成这次挑战即可，无须另做两次野外实践。',
  ],
]
export const ecoHelp = (s: Savanna) => [
  ...(s.eco?.saga ? familyHelp : earlyHelp),
  [
    'rain',
    '追随水草',
    '地图的彩圈标出四片水系。高温、山火和过度采集都会影响野群。压力达到 50，野群开始迁出。手记能看到各地的水分、火痕和迁徙方向。',
  ],
]
