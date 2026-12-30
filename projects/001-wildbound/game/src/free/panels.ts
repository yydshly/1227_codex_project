import { webPreview } from '../platform/edition'
import { combatReport } from './encounterUi'
import { layers, overview } from './atlas'
import { nestNote } from './nest'
import { species } from '../data'
import { learned, lessonProgress } from './learning'
import { dynamicSites, ecoHelp, fieldNotes, routeTarget, waterReport } from './ecoUi'
import { journeyInfo } from './generations'
import { familyPrelude } from './sagaUi'
import { duty, huntIntro } from './workUi'
import { provisionNote } from './provisions'
import { aidNotes, characterLink, familyAtlas, journalNav } from './lineageUi'
import {
  legacy,
  portrait,
  prideGoals,
  prideHelp,
  prideInventory,
  prideSchool,
  reserveButton,
  stockHint,
  wildLabels,
} from './prideUi'
import {
  child,
  climates,
  dist,
  formations,
  herd,
  lessons,
  type Animal,
  type FreePanel,
  type Kind,
  type Lesson,
  type Savanna,
  type SiteKind,
} from './model'
import {
  behaviors,
  command,
  lore,
  mark,
  pointColors,
  pointNames,
  roundButton,
  safe,
  who,
  type Portrait,
} from './panelKit'

const abilities: Record<Kind, string> = {
  gnu: '跟随领队，结伴迁徙',
  zebra: '提前示警',
  buffalo: '拦截猎手',
  elephant: '能在水井掘水',
  gazelle: '提高奔跑速度',
  giraffe: '看得更远',
  hyena: '留意队伍后方',
  lion: '当心突然扑击',
  croc: '避开深水',
  egret: '在水边活动',
}
const tabs = {
  map: ['journal', '地图', 'M'],
  herd: ['herd', '族群', 'G'],
  log: ['atlas', '手记', 'L'],
  help: ['help', '操作', ''],
}
function nav(active: string) {
  return `<nav class="f-nav">${Object.entries(tabs)
    .map(
      ([id, [i, label, key]]) =>
        `<button data-free="${id}" aria-current="${active === id ? 'page' : 'false'}">${mark(i)}${label}${key ? `<kbd>${key}</kbd>` : ''}</button>`
    )
    .join('')}</nav>`
}
import { deltaPanel, panelNames } from './deltaUi'
const titles = {
  world: ['FAMILY ATLAS', '家族世界地图'],
  river: ['GREAT RIFT', '跨区迁居'],
  pause: ['REST', '旅途暂停'],
  map: ['FIELD MAP', '草原全图'],
  herd: ['FAMILY', '家族分工'],
  help: ['FIELD GUIDE', '如何生存'],
  log: ['JOURNAL', '草原手记'],
  victory: ['LEGACY', '新的领队'],
  ended: ['DUSK', '旅程止步于此'],
  reset: ['NEW LIFE', '重新开始？'],
}
export function goals(s: Savanna) {
  if (s.pride) return prideGoals(s)
  const a = child(s),
    family = herd(s)
  const j = journeyInfo(s)
  return [
    [s.drinks > 0, '在水边饮水', '靠近蓝色水源，选择饮水。'],
    [s.meals > 0, '采集青草', '靠近草甸采食，带回干草。'],
    [s.home >= 0, '建立家园', '收集 2 份干草，前往任意巢址。'],
    [family.length >= 3, '结伴同行', `族群 ${family.length} / 3 · 接近野群后呼唤。`],
    [
      !!a && a.age >= 1,
      a ? who(a) + '长大' : '在家园再育',
      a
        ? '成长 ' + Math.floor(a.age * 100) + '% · 带它活过这一季。'
        : '食水各达 25 点，花费 1 份干草、食水各 15 点。',
    ],
    [!!a && a.bond >= 60, '建立亲密关系', `亲密 ${a ? Math.floor(a.bond) : 0} / 60 · 靠近幼崽安抚它。`],
    [
      learned(s),
      '教会' + lessons[s.lesson],
      a ? lessonProgress(s, s.lesson) + ' · 可在族群页更换传承本领。' : '回家园再育幼崽。',
    ],
    ...(j
      ? [
          [
            s.eco?.saga?.choice !== -1 && j.done === j.stages.length,
            '完成本代旅程',
            safe(j.title) +
              (s.eco?.saga?.choice === -1 ? ' · 在手记里选一条路' : ' · ' + j.done + ' / ' + j.stages.length),
          ] as const,
        ]
      : []),
    [
      s.home >= 0 && s.food >= 35 && s.water >= 35 && s.protected,
      '回家准备交班',
      '食物、水分各至少 35 点，回到家园交班。',
    ],
    ...(s.won
      ? [
          [s.level === 3, '风雨中的家', '带干草与盐回巢，加固到 3 级。'],
          [s.peak >= 12, '草原大队', '最多同行 ' + s.peak + ' 只 · 让 12 只动物一同生活。'],
          [
            s.legacy.length === 3,
            '三代所学',
            '已传下 ' + s.legacy.length + ' / 3 门本领。每一代都能学一门新本领。',
          ],
          [s.seen.length === 10, '草原图鉴', '遇见 ' + s.seen.length + ' / 10 种动物。去深水河道找找鳄鱼。'],
          [
            s.sites.every((d) => d.seen),
            '踏遍草原',
            '发现 ' + s.sites.filter((d) => d.seen).length + ' / ' + s.sites.length + ' 处地标。',
          ],
        ]
      : []),
  ] as const
}
function meters(s: Savanna) {
  const cards = [
    ['生存天数', s.day],
    ['家族代数', s.generation],
    s.pride ? ['狩猎成功', s.pride.hunts] : ['最多同行', s.peak],
    ['探索地点', s.sites.filter((p) => p.seen).length],
  ]
  return `<div class="f-figures">${cards.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>`
}
import { banks } from './river'
function inventory(s: Savanna) {
  if (s.delta?.inside) {
    const d = s.delta
    return `<div class="f-inventory"><span>${banks[d.den]?.name || '尚未安家'}</span><span>控制 ${Math.round(d.strength)}%</span><span>储粮 ${d.stores}</span></div>`
  }
  if (s.pride) return prideInventory(s)
  const h = s.sites.find((a) => a.id === s.home)
  return `<div class="f-inventory"><span>${mark('den')}${h ? safe(h.name) + ' · ' + s.level + ' 级' : '还没有家园'}</span><span>${mark('leaf')}干草 ${s.hay}</span><span>${mark('salt')}盐 ${s.salt}</span></div>`
}
function pause(s: Savanna, sample: boolean) {
  return `<p class="f-sub">第 ${s.day} 天　·　${climates[s.weather]}　·　${who(s.animals[0])}领队</p>
 ${inventory(s)}
 ${!s.delta?.inside && s.nest ? '<p class="f-feather-note">白羽 · ' + safe(nestNote(s)) + '</p>' : ''}
 <div class="f-stack">
 ${command('resume', '继续生存', 'play', 'primary', 'Esc')}
 ${nav('')}
 ${command('home', sample ? '退出试玩' : '保存并返回主页', 'home')}
 <div>${command('export', '导出存档', 'download')}${sample ? '' : command('import', '导入存档', 'upload')}</div>
 ${command('reset', '重新开始', 'repeat', 'quiet')}
 </div>`
}
function map(s: Savanna) {
  const p = s.animals[0],
    checked = s.sites.filter((a) => a.seen).length
  const target = routeTarget(s)
  const places = dynamicSites(s)
  const sites = [...places, ...s.sites].sort(
    (a, b) =>
      Number(b.name === target?.name) - Number(a.name === target?.name) ||
      Number(places.includes(b)) - Number(places.includes(a)) ||
      places.indexOf(a) - places.indexOf(b) ||
      Number(b.id === s.home) - Number(a.id === s.home) ||
      dist(a, p) - dist(b, p)
  )
  return `<section class="f-map-wrap">
   <div class="f-atlas">
    <canvas data-field-map width="1224" height="1224" aria-label="草原地图，点选位置标记"></canvas>
    <div class="f-north">N ↑</div><div class="f-scale">24 m</div>
   </div>
   <div class="f-map-index${s.eco ? ' has-waters' : ''}">
     ${command('river', '≈ 南岸浅滩 · 去湿地', 'herd')}<p class="f-kicker">已踏足 ${checked} / ${s.sites.length} 处　▲ 红色为猎手</p>
     <div class="f-pin-summary">${mark('pin')} ${s.waypoint ? safe(s.waypoint.name) + ' · ' + Math.round(dist(p, s.waypoint)) + ' m' : '点选地图标记方向'}${s.waypoint ? command('clear', '清除', 'close', 'quiet') : ''}</div>
     ${combatReport(s, 'map')}${waterReport(s, true)}
     <div class="f-legend">${(Object.keys(pointNames) as SiteKind[]).map((k) => `<span style="color:${pointColors[k]}">${mark(k)}${pointNames[k]}</span>`).join('')}</div>
     ${s.pride ? '<div class="f-fauna"><span class="f-prey">● 猎物</span><span class="f-cub">● 幼狮</span><span class="f-danger">▲ 危险</span><span>◆ 狮穴</span></div>' : '<p class="f-muted">点地名标记，点前往出发 · 浅色地点尚未到访</p>'}
     <ul class="f-places">${sites.map((b) => `<li><button data-free="point:${b.x}:${b.z}" class="${b.seen ? 'known' : ''}"><i style="color:${pointColors[b.kind]}">${mark(b.kind)}</i>${safe(b.name)}${places.includes(b) ? ' · 旅程' : s.home === b.id ? (s.pride ? ' · 狮穴' : ' · 家园') : ''}<small>${places.includes(b) ? '' : stockHint(s, b)}</small><span>${Math.round(dist(p, b))} m</span></button><button class="f-trip" aria-label="前往${safe(b.name)}" data-free="travel:${b.x}:${b.z}">前往</button></li>`).join('')}</ul>
   </div>
 </section>`
}
function actor(a: Animal, img: Portrait, s: Savanna) {
  const role = {
    leader: '领队',
    young: a.age >= 1 ? '成年' : '幼崽',
    herd: '同伴',
    elder: '长辈',
    hunter: '猎手',
    wild: '野群',
  }[a.role]
  return `<article class="f-member">
   <img alt="" src="${img(portrait(s, a))}"><div><h4>${who(a)} <small>${role}</small></h4>
   <p>${behaviors[a.action]} · 生命 ${Math.ceil(a.hp)}</p>
   <small>${s.pride ? (a.role === 'young' ? (s.pride.follow ? '跟随母亲' : '在巢中等候') : '捕猎育幼') : a.role === 'herd' && a.rescued === true ? '护卫 · 能挡下一扑' : abilities[a.kind]}</small></div>
   <button class="f-watch" data-free="observe:${a.id}">${mark('eye')}跟拍</button>
 </article>${characterLink(s, a)}`
}
function family(s: Savanna, img: Portrait, hunt = false) {
  const young = child(s),
    members = herd(s)
  const workers = members.filter((a) => a.role !== 'leader')
  const roster = young && !hunt ? [young, ...workers.filter((a) => a !== young)] : workers
  const cards = roster.map((a) => duty(s, a, img, abilities[a.kind]))
  const kinds = Object.keys(abilities) as Kind[]
  const found = (k: Kind) => s.seen.includes(k) || members.some((m) => m.kind === k)
  const automatic = s.provisions?.enabled !== false
  return `${hunt ? huntIntro(s) : ''}${inventory(s)}
 ${s.pride ? reserveButton(s) : `<p class="f-sub"><button class="f-snack" data-free="snack" ${!s.hay || s.food >= 94 ? 'disabled' : ''}>${mark('leaf')}${!s.hay ? '还没有干草' : s.food >= 94 ? '已吃饱' : '吃储备 · 1 干草'}<kbd>B</kbd></button></p>`}
 ${s.eco ? `<div class="f-reserve"><button class="f-snack" type="button" data-free="provisions" aria-pressed="${automatic}" aria-label="顺路补给">${mark(automatic ? 'check' : 'drop')}顺路补给 · ${automatic ? '开' : '关'}</button><span>${safe(provisionNote(s))}</span></div>` : ''}
 ${s.nest ? '<p class="f-feather-note">白羽 · ' + safe(nestNote(s)) + '</p>' : ''}
 <p class="f-roster-tip" data-orders role="status">${s.pride ? (hunt ? '' : '点选分工。长辈会继续执行任务，幼狮出猎后可用 T 召回。') : '每次可派一只采草、一只警戒。选「随行」解除分工，R 可临时召回。'}</p>
 ${cards.slice(0, 2).join('')}
 <div class="f-school">${
   young
     ? `<div class="f-young">
  <img alt="" src="${img(portrait(s, young))}"><div><h3>${who(young)}</h3>
  <p>成长 ${Math.floor(100 * young.age)}%　亲密 ${Math.floor(young.bond)} / 100</p></div>
  <label class="f-name"><input data-name maxlength="6" value="${who(young)}" aria-label="幼崽名字" placeholder="1–6 个字" autocomplete="off"><button data-free="rename">改名</button></label>
 </div>
 ${
   s.pride
     ? prideSchool(s)
     : `<p class="f-muted">${young.memory ? '带它一起饮水、去两处不同草地采食，或冲撞猎手、围护挡击。选一门学会的本领交班，切换会保留练习进度。' : '这一代可以直接选择一门本领传下去。'}</p>
 <div class="f-lessons">${(Object.keys(lessons) as Lesson[])
   .map(
     (k) => `
   <button data-free="lesson:${k}" aria-pressed="${k === s.lesson}">
    ${mark(lore[k][0])}<b>${lessons[k]}${s.legacy.includes(k) ? ' · 已传承' : ''}</b><small>${lore[k][1]}</small>
    ${young.memory ? `<small>${lessonProgress(s, k)}</small>` : ''}
   </button>`
   )
   .join('')}</div>`
 }`
     : s.pride
       ? '<p>狮穴里静悄悄的。</p>'
       : '<p>食水各达 25 点可回家园再育，花费 1 份干草、食水各 15 点。</p>'
 }
 </div>
 <h3 class="f-divider">${s.pride ? '狮群一家' : '同行 ' + members.length + ' 只 · ' + formations[s.formation]}</h3>
 ${cards.slice(2).join('')}
 ${actor(s.animals[0], img, s)}
 <h3 class="f-divider">草原图鉴 · 已遇见 ${kinds.filter(found).length} / ${kinds.length}</h3>
 <div class="f-animals">${kinds
   .map((k) => {
     const a = s.animals.find((a) => a.kind === k)
     return found(k)
       ? `<article><img src="${img(a ? portrait(s, a) : k)}" alt=""><b>${species[k].name}</b><p>${s.pride ? wildLabels[k] : abilities[k]}</p>${a ? `<button class="f-watch" data-free="observe:${a.id}">${mark('eye')}跟拍</button>` : ''}</article>`
       : `<article class="unknown">${mark('lock')}<p>尚未遇见</p></article>`
   })
   .join('')}</div>`
}
function history(s: Savanna, img: Portrait, page?: number) {
  if (page !== undefined) return journalNav(s, true) + familyAtlas(s, img, page)
  return `${journalNav(s, false)}${fieldNotes(s)}${aidNotes(s)}${waterReport(s)}${meters(s)}
 <div class="f-cols"><section>
 <h3 class="f-divider">${s.won ? '交班与家族里程碑' : '交班前的准备'}</h3>
 <ol class="f-goals">${goals(s)
   .map(
     ([done, title, sub]) =>
       `<li class="${done ? 'done' : ''}"><i>${done ? mark('check') : ''}</i><div><h4>${title}</h4><p>${sub}</p></div></li>`
   )
   .join('')}</ol>
 </section><section>
 <h3 class="f-divider">第 ${s.generation} 代 · ${who(s.animals[0])}</h3>
 ${s.family.length ? `<details class="f-chronicle"><summary>交班记录 · ${s.family.length} 次</summary>${s.family.map((v) => `<p>${safe(v)}</p>`).join('')}</details>` : ''}
 <p class="f-muted">传承 · ${s.pride ? (s.pride.memory.map(safe).join('、') || '等待第一次交班') + legacy(s) : (s.legacy.map((k) => lessons[k]).join('、') || '等待第一次交班') + (s.nextBirth > 0 ? '　休养 ' + Math.ceil(s.nextBirth) + ' 秒' : '')}</p>
 <h3 class="f-divider">足迹 · ${s.pride ? s.pride.hunts + ' 次猎获，分享 ' + s.pride.total + ' 份肉' : s.defended + ' 次抵御，' + s.recruited + ' 次招募'}</h3>
 <ol class="f-entries">${s.log.map((e) => `<li><small>第 ${e.day} 天</small>${safe(e.text)}</li>`).join('') || '<li>从第一口水开始，写下这段故事。</li>'}</ol>
 </section></div>`
}
function help(s: Savanna) {
  const rows = [
    [
      'move',
      '自由移动',
      '点地面或场景标牌前往，也可用 WASD 和方向键。按住 Shift 加速。触屏拖左下摇杆，按住加速键。拖动画面转向，滚轮拉近或拉远。',
    ],
    ['drop', '靠近后按 E', '水源饮水，草甸采食并带走干草，盐地拾盐。E 键和右下角的交互按钮会随地点改变。'],
    [
      'leaf',
      '干草储备 · B',
      '按 B 或打开族群页吃 1 份储备干草。饱食低于 35 时，野外无互动地点也可按 E 吃储备。',
    ],
    [
      'journal',
      '地图与标记 · M',
      '圆形小地图随镜头转动，N 指北。点开全图，点选地点或空地标记。红色箭头代表附近猎手。',
    ],
    [
      'herd',
      '呼唤 · R',
      '靠近野群招募同伴，食物和水分都要高于 12 点。每次花 4 点食物，招募大象或水牛另需 1 份盐。附近没有招募对象时召回队伍。',
    ],
    ['charge', '迎敌 · J', '锁定近处猎手冲撞，附近没有猎手时向前突进。过河走浅滩，避开深水里的鳄鱼。'],
    ['care', '解救野群', '猎手追赶野群时，冲撞救下它。获救的同伴会入队，替家族挡下一扑。'],
    [
      'shield',
      '切换队形 · 空格',
      '跟随时结伴行动。围护能减轻伤害，分头觅食让伙伴去找草。遇到旱情可在树荫下停步休整。',
    ],
    ['well', '干旱与水井', '带象去井边，或等野象掘水。也能用 2 份盐自己开井。登上岩台远眺，发现更多地点。'],
    ['campfire', '火线与雨季', '山火蔓延时往水中跑，也可穿过火线缺口。雨季会补充水塘，让草甸长出新草。'],
    [
      'den',
      '在巢址建立家园',
      '带 2 份干草到巢址立巢。每次升级再花 2 份干草和 1 份盐，满 3 级后更能抵御灾害。',
    ],
    [
      'care',
      '照料 · F',
      '靠近幼崽，花 3 点食物安抚它。按 G 在族群里为它命名、教它本领。失去幼崽后，可回家再育。',
    ],
    [
      'heart',
      '回家交班',
      (journeyInfo(s) ? '先完成手记里的本代旅程。' : '') +
        '幼崽成年、学会所选本领、亲密达到 60、族群至少 3 只，食物和水分各达到 35 点，再回家交班。交班消耗食物和水分各 15 点。',
    ],
    ['eye', '观察 · V', '切换跟随、广角、跟拍。也可在族群图鉴选择跟拍对象。按 L 打开手记，Esc 暂停。'],
  ]
  rows.push([
    'paw',
    '实地教学',
    '和幼崽饮一次水学识水，去两处不同草地采食学寻草，冲撞猎手或围护抵挡一次扑击学护群。掌握的本领能让幼崽引路或挡下一扑。',
  ])
  if (!s.pride)
    rows.splice(
      1,
      0,
      [
        'herd',
        '家族分工 · G',
        '点左上角「分工」。派同伴采草或警戒，每种分工限一只。选随行撤回，R 可临时召回。受伤时它们会暂停工作。',
      ],
      [
        'leaf',
        '采草与警戒',
        '成年同伴会去同岸草地取草，送到后增加饱食。围护中会暂停采草。警戒的同伴会在附近为家人挡下伤害。',
      ],
      [
        'paw',
        '带幼崽一起帮忙',
        '成长到 50% 后，在两处草地学会采食就能跟在身边采草。学会护群能提早示警，幼崽无需替大人迎战。',
      ]
    )
  const guides = s.pride ? [rows[0], ...prideHelp(s), rows.at(-2)!] : rows
  guides.splice(
    1,
    0,
    [
      'herd',
      '家族志 · G 与 L',
      '点族群页的性格，查看这位家人的本领、亲历和志向。点亲友的名字，翻到它的故事。手记中也能找到家族志，查看历代领队的选择和去向。',
    ],
    [
      'pin',
      '前辈的帮助',
      '有些家人离队后会为后辈留下帮助。翻看手记，找到补给点和期限。满足条件时，走到那里就能用上一次。',
    ],
    ...(s.eco
      ? [
          [
            'drop',
            '顺路补给 · G',
            '第二代起，和家人路过有水的湖、井或浅滩时，水分不高于 52 会自动饮水。用过的水草需要时间恢复。' +
              (s.pride
                ? '饱食不高于 28 时回巢可吃一份富余存粮，留出最后一份。幼狮独猎带回多余的肉时，也会多分给饥饿的母亲。'
                : '路过草场时，饱食不高于 46 可以采食。饿急时吃一份干草，至少保留两份。') +
              '在分工页可随时关闭。',
          ],
        ]
      : []),
    ...ecoHelp(s)
  )
  return `<div class="f-guides">${guides.map(([k, t, d]) => `<section>${mark(k)}<div><h4>${t}</h4><p>${d}</p></div></section>`).join('')}</div>`
}
function ending(s: Savanna, win: boolean, img: Portrait, sample: boolean) {
  const born = win && !!s.eco?.saga
  return `<img class="f-final-portrait" src="${img(portrait(s, s.animals[0]))}" alt="">
 <p class="f-final-text">${win ? (s.pride ? safe(s.reason) : `${who(s.animals[0])}接过了领队的位置。第 ${s.generation} 代已经出发。`) : safe(s.reason || '这支队伍的旅程在草原上结束了。')}</p>
 ${meters(s)}
 ${born ? familyPrelude(s) : `<p class="f-sub">${s.family.map(safe).join(' › ')}${s.pride ? legacy(s) : s.legacy.length ? '<br>传下的本领 · ' + s.legacy.map((k) => lessons[k]).join('、') : ''}</p>`}
 <div class="f-stack">${born ? command('log', '查看家族抉择', 'atlas', 'primary', 'L') : ''}
 ${win ? command('resume', '继续自由生存', 'play', born ? '' : 'primary') : command('reset', '重新开始', 'repeat', 'primary')}
 ${sample ? command('export', '导出存档', 'download') : win ? '' : command('import', '从存档恢复', 'upload')}
 ${command('home', sample ? '退出试玩' : win ? '保存并返回主页' : '返回主页', 'home')}</div>`
}
export function panel(
  panel: Exclude<FreePanel, ''>,
  s: Savanna,
  img: Portrait,
  sample: boolean | 'hunt' = false,
  page?: number
) {
  if (webPreview && s.generation > 1)
    return `<div class="f-shade"><section class="f-panel p-victory" role="dialog" aria-modal="true" aria-label="家族交班"><header><div><small>WILDBOUND　/　网页版</small><h2>下一代，接过了领队的位置</h2></div></header><div class="f-scroll"><p class="f-final-text">${safe(s.family[0] || s.animals[0].name)} · 第 ${s.generation} 代</p><p class="f-sub">网页试玩到首次交班结束。请导出家族存档，在兼容的完整版中接着玩。也可以回到主菜单尝试另一支家族。</p><div class="f-stack">${command('export', '导出家族存档', 'download', 'primary')}${command('home', '返回主菜单', 'home')}${command('preview-new', '重新开始这支家族', 'repeat')}</div><p class="f-sub"><a style="color:#ffda94" href="../#feedback">向我们分享这段经历　↗</a></p></div></section></div>`
  const broad = panel in tabs || panel === 'world',
    lock = panel === 'ended' || panel === 'victory'
  const [eyebrow, original] = titles[panel]
  const title = (s.delta?.inside && panelNames[panel]) || original
  const content =
    panel === 'world'
      ? overview(s)
      : (deltaPanel(panel, s) ??
        (panel === 'pause'
          ? pause(s, !!sample)
          : panel === 'map'
            ? map(s)
            : panel === 'herd'
              ? family(s, img, sample === 'hunt')
              : panel === 'log'
                ? history(s, img, page)
                : panel === 'help'
                  ? help(s)
                  : panel === 'reset'
                    ? `<p class="f-sub">${sample ? '回到独立试玩开头？本次试玩进度将丢失，原有存档不受影响。' : '重新开始会覆盖这支家族在两岸的现有进度。若想保留，请先在暂停菜单导出存档。'}</p><div class="f-stack">${command('restart', '确认重新开始', 'repeat', 'primary')}${command('pause', '取消', 'back')}</div>`
                    : ending(s, panel === 'victory', img, !!sample)))
  return `<div class="f-shade"><section class="f-panel p-${panel} ${broad ? 'broad' : ''}" role="dialog" aria-modal="true" aria-labelledby="fPanelTitle" tabindex="-1">
 <header><div><small>${eyebrow}</small><h2 id="fPanelTitle">${title}</h2></div>${broad ? nav(panel) : ''}
 ${lock ? '' : roundButton(panel === 'reset' ? 'pause' : 'resume', panel === 'reset' ? '取消' : '继续游戏', 'close')}</header>
 <div class="f-scroll">${sample ? '<p class="f-planned">独立试玩 · 不自动保存，可导出</p>' : ''}${panel === 'map' || panel === 'world' ? layers(s, panel === 'world') : ''}${panel !== 'world' && panel !== 'map' && page === undefined ? combatReport(s, panel) : ''}${content}${panel === 'world' ? combatReport(s, panel) : ''}</div>
 </section></div>`
}
