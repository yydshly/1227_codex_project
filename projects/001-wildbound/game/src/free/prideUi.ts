import { species } from '../data'
import { type Animal, type Kind, type Savanna, type Site, type Quarry, child, facing } from './model'
import { mark, safe, who } from './panelKit'
import { reserveReason, talents, trialReady } from './pride'
import { away, canPick, workHint, teamHint } from './prideWork'
import { fieldReady, journeyInfo } from './generations'

export const wildLabels: Partial<Record<Kind, string>> = {
  gnu: '猎物 · 2 份',
  zebra: '猎物 · 2 份',
  gazelle: '猎物 · 1 份',
  elephant: '会挖出水源',
  giraffe: '在高处觅食',
  lion: '守护幼狮',
  hyena: '抢夺猎物',
  buffalo: '留心尖角',
  croc: '潜伏在深水',
  egret: '水源附近常见',
}
export const foodKind = (k: Kind): k is Quarry => k === 'gnu' || k === 'zebra' || k === 'gazelle'
const gifts: Record<Quarry, string> = {
  zebra: '潜行时猎物警觉增长减慢 25%',
  gnu: '低吼驱赶范围增加 5 米',
  gazelle: '猛扑距离增加 1.5 米',
}
export const onTrial = (s: Savanna) =>
  !!s.pride &&
  !away(s) &&
  s.pride.shared >= 3 &&
  s.pride.taught &&
  !s.pride.trial &&
  !s.pride.meat &&
  fieldReady(s)
export const huntReady = (s: Savanna) =>
  !!s.pride?.ready && (!away(s) || s.pride.team?.phase === 'flush') && (!onTrial(s) || trialReady(s))
export function preyLabel(s: Savanna, a: Animal) {
  const kind = a.kind
  const prize =
    canPick(s) && foodKind(kind)
      ? talents[kind] + (s.pride!.skills.includes(kind) ? '✓' : '')
      : kind === 'gazelle'
        ? '1份'
        : '2份'
  return a.name + ' · ' + species[kind].name + ' ' + prize
}
export function portrait(s: Savanna, a: Animal) {
  if (!s.pride || a.kind !== 'lion') return a.kind
  return a.role === 'young' && a.age < 1
    ? 'lioness-calf'
    : a.role === 'wild' || a.role === 'hunter'
      ? 'lion'
      : 'lioness'
}
export function homeName(s: Savanna, b: Site) {
  if (s.home !== b.id) return b.name
  return s.pride ? '狮穴' : b.name
}
export function stockHint(s: Savanna, b: Site) {
  if (!b.seen) return ''
  if (b.kind === 'well' && !b.active) return '未开'
  if (b.kind === 'grass' && s.pride) return '隐蔽'
  if ((b.kind === 'well' || b.kind === 'pond') && b.stock < 6) return '干涸'
  if (b.kind === 'grass' || (b.kind === 'salt' && !s.pride)) {
    const n = Math.floor(b.stock / (b.kind === 'grass' ? 22 : 34))
    return n ? n + ' 份' : '恢复中'
  }
  return ''
}
export const returnHome = (s: Savanna) =>
  !!s.pride && !s.pride.atDen && (s.pride.meat > 0 || (!!s.pride.trial && fieldReady(s)))
export const quest = (s: Savanna) => {
  const p = s.pride!
  if (p.atDen && p.meat && p.shared < 3) return '喂养幼狮'
  if (p.raid) return '守住猎物'
  if (s.water < 24) return '寻找饮水'
  if (p.trial)
    return fieldReady(s) ? (p.atDen ? '传下本领' : '回巢交班') : (journeyInfo(s)?.title ?? '陪幼狮长大')
  if (onTrial(s)) return '试猎 · ' + (p.choice ? species[p.choice].name : '选本领')
  if (p.meat > 0) return teamHint(s) === '就地分食' ? '就地分食或回巢' : '带肉回巢'
  if (!p.shared) return '第一顿肉'
  if (!p.taught) return p.follow ? '教幼狮狩猎' : '带幼狮同行'
  if (p.shared >= 3 && !fieldReady(s)) return journeyInfo(s)?.title ?? '陪伴幼狮'
  return '喂饱幼狮'
}
export function tracking(s: Savanna, yaw: number, cubReady: boolean) {
  const p = s.pride!,
    target = s.animals.find((a) => a.id === p.prey)
  const d = target ? facing(s.animals[0], target) - p.wind : 0
  const arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
    ((Math.round((p.wind - yaw) / (Math.PI / 4)) % 8) + 8) % 8
  ]
  const risky = !!target && Math.cos(d) > 0.5
  const wind = '风 ' + arrow + (risky ? ' 暴露' : p.cover ? ' 隐蔽' : '')
  const meter = target ? Math.round(p.alert) : 0
  const title = target ? '距离 ' + p.range.toFixed(1) + ' / ' + p.reach.toFixed(1) + 'm' : '嗅探找猎物'
  const trial = onTrial(s)
  const trialHint = cubReady ? '可发令' : s.hint.includes('障碍') ? '请侧移' : '等幼狮'
  const second = target
    ? p.ready
      ? trial
        ? trialHint
        : '可猛扑'
      : target.action === 'flee'
        ? '逃跑中'
        : '警觉 ' + meter
    : '扑距 ' + p.reach.toFixed(1) + ' 米'
  return { wind, title, second, meter, ready: trial ? cubReady : p.ready, risky }
}
export function prideGoals(s: Savanna) {
  const p = s.pride!,
    k = child(s)
  const j = journeyInfo(s)
  return [
    [p.hunts > 0, '第一次猎获', '嗅探猎物，潜行靠近。等待猛扑提示亮起。'],
    [p.shared >= 1, '幼狮的第一餐', '把肉带回狮穴，在巢内与幼狮分享。'],
    [p.follow || p.taught, '跟上母亲', '第一餐之后，低吼呼唤幼狮跟随。'],
    [
      p.taught,
      '学会狩猎',
      (k ? who(k) : '幼狮') +
        (s.eco ? '可以跟着你看一次捕猎，也可以在独猎中自学。' : '需要跟着你看一次成功的捕猎。'),
    ],
    [p.shared >= 3, '养大幼狮', '本代已喂食 ' + p.shared + ' / 3 份。回巢按 E，分享整份猎物。'],
    ...(j
      ? [
          [
            j.ready,
            '随行长大',
            '成长 ' + j.age + '% · 完成「' + safe(j.title) + '」并陪伴幼狮到成年。',
          ] as const,
        ]
      : []),
    [
      !!p.trial || !!p.team?.passed,
      '独立试猎',
      p.trial
        ? '幼狮独自猎到' + species[p.trial].name + '，学会了「' + talents[p.trial] + '」。'
        : p.team?.proof
          ? '已经带回了' + species[p.team.proof].name + '，喂满 3 份并成长至 80% 即通过。'
          : j
            ? '成长 55% 后按 T 独猎，把猎物带回来。喂满 3 份、成长 80% 即通过。成年后也可靠近猎物按 F 发令。'
            : '喂满 3 份并学会跟猎后，在族群页选择本领。潜行靠近，按 F 发令让它扑猎。',
    ],
    [
      !!p.trial && fieldReady(s) && p.atDen,
      '回巢准备交班',
      j ? '试猎通过、幼狮成年并完成本代旅程后，回巢按 E 交班。' : '试猎成功后，带幼狮回巢，按 E 交班。',
    ],
  ] as const
}
export function prideInventory(s: Savanna) {
  const p = s.pride!,
    d = s.sites[s.home]
  return `<div class="f-inventory"><span>${mark('den')}${d ? safe(d.name) + ' · 狮穴' : '狮穴'}</span><span>${mark('meat')}携肉 ${p.meat} 份${s.eco ? ' · 存粮 ' + s.eco.stock + '/4' : ''}</span><span>${mark('care')}喂食 ${p.shared} / 3</span></div>`
}
export function reserveButton(s: Savanna, journal = false) {
  if (!s.eco || !s.pride) return ''
  const reason = reserveReason(s)
  const hint = journal
    ? `饱食不足，巢里有 ${s.eco.stock} 份存粮。${reason ? safe(reason) + '，可按 B 或点「吃存粮」。' : '补给后就能选路。'}`
    : `饱食 ${Math.floor(s.food)}${reason ? ' · ' + safe(reason) : ''}`
  return `<div class="f-reserve"><button class="f-snack" type="button" data-free="snack" aria-keyshortcuts="B" ${reason ? 'disabled' : ''}>${mark('meat')}吃存粮 · 饱食 +32<kbd>B</kbd></button><span>${hint}</span></div>`
}
function giftOption(s: Savanna, kind: Quarry) {
  const p = s.pride!,
    trial = canPick(s),
    learned = p.skills.includes(kind),
    selected = p.choice === kind
  const tag = trial ? 'button' : 'div'
  const attr = trial ? `type="button" data-free="quarry:${kind}" aria-pressed="${selected}"` : ''
  const state =
    trial && selected
      ? '已选目标'
      : learned
        ? '已传承'
        : p.trial === kind
          ? '待交班'
          : trial
            ? '选择目标'
            : '未习得'
  return `<${tag} ${attr} class="${learned ? 'inherited' : p.trial === kind ? 'pending' : ''}"><b>${species[kind].name} · ${talents[kind]}</b><small>${gifts[kind]}</small><span>${state}</span></${tag}>`
}
export function prideSchool(s: Savanna) {
  const p = s.pride!
  const j = journeyInfo(s)
  const status =
    p.trial || p.team?.passed
      ? '试猎成功'
      : away(s)
        ? '出猎中'
        : p.team?.proof
          ? '已独自猎获'
          : onTrial(s)
            ? '试猎中'
            : p.taught
              ? '已学会跟猎'
              : p.follow
                ? '随母狩猎中'
                : '守在狮穴'
  const tip = away(s)
    ? safe(workHint(s))
    : p.trial
      ? '幼狮猎到了' + species[p.trial].name + '。带它回巢交班，传下「' + talents[p.trial] + '」。'
      : p.team?.passed
        ? '试猎已经通过，陪幼狮长大并完成本代旅程后就能交班。'
        : p.team?.proof
          ? '已经带回了' + species[p.team.proof].name + '。喂满 3 份并成长至 80% 即可通过试猎，无需再次出猎。'
          : onTrial(s)
            ? '幼狮已随行。潜行到猛扑范围，等幼狮靠近猎物至 14 米，按 F 发令。让它亲自拿下猎物。'
            : !p.shared
              ? '幼狮在巢中等第一餐。嗅探并捕猎，再回巢分享。'
              : j
                ? '成长 30% 可赶猎，55% 可独猎并自学。带回猎物、喂满 3 份、成长 80% 即通过试猎。成年并完成本代旅程后回巢交班。'
                : !p.taught
                  ? '低吼呼唤幼狮随行，让它亲眼看到一次成功的捕猎。'
                  : p.shared < 3
                    ? '再带回肉喂饱幼狮。喂满 3 份后，带它完成最后一课。'
                    : '先回巢分享猎物，再与幼狮一起试猎。'
  return `<div class="f-practice"><p>${mark('care')}已喂食 ${p.shared} / 3 份</p><p>${mark('paw')}${status}</p></div>
 <p class="f-muted">${tip}</p>
 <h3 class="f-divider">家族本领 · ${p.skills.length} / 3</h3>
 <p class="f-muted">${canPick(s) ? '点选本领，优先追踪对应猎物。再点一次取消。传承以幼狮首次独自猎获为准。' : '幼狮试猎的猎物决定下一代的本领，交班后永久生效。'}</p>
 <div class="f-gifts">${(Object.keys(gifts) as Quarry[]).map((kind) => giftOption(s, kind)).join('')}</div>`
}
export function legacy(s: Savanna) {
  const p = s.pride!
  return p.skills.length ? '<br>家族本领 · ' + p.skills.map((k) => talents[k]).join('、') : ''
}
export const prideHelp = (s: Savanna) => [
  [
    'scent',
    '嗅探 · R',
    '朝目标方向嗅探，追踪范围扩大到 76 米，持续 6 秒。点猎物标牌可前往它当前的位置。斑马、角马各有 2 份肉，瞪羚有 1 份。',
  ],
  ['paw', '潜行 · 空格', '切换潜行，用高草和树影掩护。按住加速会打破潜行。猎物警觉升高时，先停步或绕行。'],
  ['wind', '留意风向', '风箭头表示气味飘向。让风从猎物方向吹向你，减少被发现的机会。'],
  [
    'charge',
    '猛扑 · J',
    '距离左侧是猎物距离，右侧是猛扑范围。等到“可猛扑”出现再按 J，至少需要 18 体力。也可以扑向抢食的鬣狗。',
  ],
  [
    'den',
    '回巢喂食 · E',
    '带肉回到金色狮穴，按一次分享整份猎物。第一餐后，幼狮随行且靠近时也能在安全处按 T 就地分食，余肉不能存入狮穴。',
  ],
  ['signal', '低吼 · F', '低吼吓退附近的鬣狗。幼狮吃完第一餐后，低吼也能呼唤它随行，或让它回巢。'],
  ...(s.eco
    ? [
        [
          'meat',
          '吃存粮 · B',
          '饱食不高于 55 时，结束当前行动，回巢按 B 或在族群页点「吃存粮」。消耗 1 份，恢复 32 点饱食。',
        ],
        [
          'trail',
          '合作赶猎 · T',
          '喂过第一餐、成长 30% 后，幼狮可以绕到猎物背后。守在原地，等它把猎物赶进范围后按 J 猛扑。',
        ],
        [
          'paw',
          '独立捕猎 · T',
          '成长 55% 后，幼狮在你身边 12 米内时按 T，让它寻找同岸 54 米内的猎物。独猎能自学，带回的第一头猎物决定传承。喂满 3 份、成长 80% 即通过试猎。',
        ],
        [
          'signal',
          '短吼助攻 · R',
          '幼狮独猎时，等猎物靠近母狮 24 米内，「助攻」亮起后按 R。花 12 体力让猎物转身停下 2.2 秒，每次出猎可用一次。',
        ],
        [
          'signal',
          '自主觅食 · G',
          '开启后，成长 55% 的幼狮跟着你停在安全处时，会自行寻找近处猎物。后代沿用该设置，出猎中按 T 召回会关闭。',
        ],
        [
          'care',
          '长辈分工 · G',
          '让长辈在巢里消耗存粮喂养幼狮、随行驱赶鬣狗，或配合幼狮合围。选「留守」让它回巢休养。',
        ],
      ]
    : [
        [
          'care',
          '传授狩猎',
          '幼狮饿久了会失去生命。让它随行见证一次成功猎获，喂满 3 份。最后一课开始时，幼狮会自动跟随。',
        ],
      ]),
  ['herd', '选择本领 · G', '点选想传给下一代的本领，幼狮与母狮优先追踪对应猎物。再点一次取消选择。'],
  [
    'paw',
    '发令 · F',
    '成年并完成旅程后，若还没通过试猎，喂满 3 份并学会跟猎后低吼变为发令。潜行至可猛扑的距离，等幼狮靠近猎物至 14 米且前方没有树石，按 F 让它扑猎。按 J 仍由母狮出手。',
  ],
  [
    'den',
    '回巢交班 · E',
    '幼狮试猎成功、成年并完成本代旅程后，回巢交班，家族永久获得本领。猎到斑马，潜行时警觉增长减慢 25%。猎到角马，低吼范围增加 5 米。猎到瞪羚，扑距增加 1.5 米。',
  ],
  [
    'journal',
    '地图 · M',
    '金色标志是狮穴，粉点是幼狮，白点是猎物，红色箭头代表危险。全图上北下南，小地图跟随镜头旋转。',
  ],
]
