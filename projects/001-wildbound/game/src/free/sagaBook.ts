import { derive, history, renderArc, type Arc, type History } from './branches'
import { child, type Point, type Savanna, type Site } from './model'
import { basin } from './ecology'
import { nearest } from './range'

export type Job =
  | 'echo'
  | 'guard'
  | 'herd'
  | 'storm'
  | 'trail'
  | 'quiet'
  | 'relay'
  | 'deliver'
  | 'escort'
  | 'drive'
  | 'shelter'
  | 'seep'
  | 'break'
  | 'circle'
export type Share = 0 | 1
export type Plan = {
  label: string
  jobs: [Job, Job, Job]
  price: 'food' | 'water' | 'stamina'
  amount: number
  effect: string
  ending: string
}
const plan = (
  label: string,
  jobs: Plan['jobs'],
  price: Plan['price'],
  amount: number,
  effect: string,
  ending: string
): Plan => ({ label, jobs, price, amount, effect, ending })
const tale = (title: string, question: string, open: Plan, kin: Plan) => ({
  title,
  question,
  plans: [open, kin] as const,
})
export const book = {
  pool: tale(
    '最后一汪水',
    '泥里全是蹄印。把井口让出来，幼崽就得跟着你去更远的水边。',
    plan(
      '让野群先喝',
      ['quiet', 'echo', 'herd'],
      'water',
      14,
      '为流域蓄水，吸引野群回流',
      '小家伙退了一步，最瘦的斑马低头喝到了水。'
    ),
    plan(
      '留一处暗泉',
      ['trail', 'relay', 'deliver'],
      'stamina',
      18,
      '为家族留水，后代用水更省',
      '孩子用鼻尖拱开湿泥，下面还有一口凉水。'
    )
  ),
  cinders: tale(
    '余烬里的巢',
    '树下有一圈压平的草，细碎的脚印在黑土上断了。',
    plan(
      '循迹守住巢区',
      ['trail', 'guard', 'quiet'],
      'food',
      12,
      '扑灭余火，恢复附近的草甸',
      '焦黑的巢边，又响起了细小的叫声。'
    ),
    plan(
      '抢回过冬的粮',
      ['storm', 'relay', 'deliver'],
      'stamina',
      22,
      '带回家族存粮，烧痕自然消退',
      '回到家时，孩子的嘴角还沾着黑灰。'
    )
  ),
  silence: tale(
    '消失的蹄声',
    '这里曾经挤满了野群。幼崽从没见过长辈记忆里的景象。',
    plan(
      '给野群留出通道',
      ['quiet', 'trail', 'herd'],
      'food',
      15,
      '降低本地压力，打开野群回流通道',
      '第一只斑马敢走近时，孩子安静地伏了下来。'
    ),
    plan(
      '循蹄印抢先找食',
      ['trail', 'herd', 'guard'],
      'water',
      10,
      '先吃饱并留下余粮，野群继续外迁',
      '一家人吃饱了，远处的蹄声也渐渐散了。'
    )
  ),
  call: tale(
    '豆芽的长鸣',
    '曾经被护送回家的小象已经长大。河谷里响起三声试探的低鸣。',
    plan(
      '回应老朋友',
      ['echo', 'guard', 'echo'],
      'water',
      10,
      '与象群共用水道，恢复一次庇护',
      '豆芽认出了熟悉的应答，把自己的孩子推到前面。'
    ),
    plan(
      '请它为幼崽开道',
      ['echo', 'herd', 'trail'],
      'food',
      10,
      '孩子学会躲避，本代可多躲一扑',
      '豆芽让出一条小路，孩子独自跑过了最后一段。'
    )
  ),
  elder: tale(
    '慢下来的脚步',
    '上代领队跟不上了。它每走几步，都会回头看看孩子。',
    plan(
      '停在它的身旁',
      ['quiet', 'relay', 'deliver'],
      'food',
      14,
      '给长辈带回补给，家人恢复生命',
      '它靠在孩子肩上睡着了。日出时，三代又走到了一起。'
    ),
    plan(
      '接过它的哨位',
      ['echo', 'guard', 'storm'],
      'stamina',
      24,
      '幼崽学会闪避，长辈可以安心休息',
      '天亮前，孩子第一次代替长辈守完了夜。'
    )
  ),
  herd: tale(
    '奔涌的兽道',
    '远方的尘土越来越高。两支野群即将在同一条窄路相遇。',
    plan(
      '穿过兽群示警',
      ['herd', 'echo', 'herd'],
      'stamina',
      20,
      '分散拥挤的野群，减轻水草压力',
      '后面的野群改了方向，挤在路边的幼崽站了起来。'
    ),
    plan(
      '找一条背风小径',
      ['trail', 'quiet', 'storm'],
      'water',
      10,
      '留下安全小径，家族消耗更少',
      '孩子把这条安静的小路记在了心里。'
    )
  ),
  storm: tale(
    '雷雨之前',
    '鸟群突然飞低，风从两个方向吹来。高地已经没有位置容下所有动物。',
    plan(
      '为低地发出警报',
      ['storm', 'trail', 'echo'],
      'stamina',
      20,
      '把雨水引回低地，改善土壤湿度',
      '雨水漫过刚才的脚印，低地的野群已经撤离。'
    ),
    plan(
      '照看失温的孩子',
      ['storm', 'relay', 'deliver'],
      'food',
      12,
      '暖和的窝能让全家疗伤，补充余粮',
      '孩子终于不再发抖，紧紧贴住了你。'
    )
  ),
  vigil: tale(
    '围在夜色里的眼睛',
    '鬣狗发现了家族常走的路。在这个季节，藏起来的食物也会留下气味。',
    plan(
      '把猎手引离群落',
      ['trail', 'guard', 'guard'],
      'stamina',
      18,
      '替邻近野群守夜，赢得一次救援',
      '天快亮了，最后一双发光的眼睛从草间消失了。'
    ),
    plan(
      '分开藏好食物',
      ['guard', 'relay', 'deliver'],
      'water',
      12,
      '巢内留下两份食物，附近压力增加',
      '孩子跑了两趟，终于把口粮藏到了两个地方。'
    )
  ),
  salt: tale(
    '白色的足印',
    '盐地的蹄印很新。年迈的同伴舔了一口盐，却把最干净的一块推给孩子。',
    plan(
      '把盐留给远来的群落',
      ['quiet', 'echo', 'guard'],
      'food',
      10,
      '野群沿着盐路回归，附近重新有了生机',
      '盐地上又有了细小的蹄印。'
    ),
    plan(
      '把盐带给家里人',
      ['trail', 'relay', 'deliver'],
      'stamina',
      18,
      '恢复生命，后代更耐长途跋涉',
      '年迈的同伴最后一个低下头，慢慢舔干净了盐粒。'
    )
  ),
  testament: tale(
    '第十代的约定',
    '孩子站在你曾经站过的地方。等它领队，家族要把怎样的草原留给后来者？',
    plan(
      '把故地留给万兽',
      ['echo', 'herd', 'storm'],
      'food',
      18,
      '四片水系蓄水，后代的水草压力消退更快',
      '孩子让开了路。足迹在水边交叠，再也分不出哪一道属于谁。'
    ),
    plan(
      '把归途留给孩子',
      ['storm', 'guard', 'echo'],
      'water',
      16,
      '后代接班时获得水和存粮，象群护佑家族',
      '那声回应从很远的地方传来。孩子走到了最前面，仍记得等你。'
    )
  ),
}
export type Tale = keyof typeof book
export const jobs: Record<Job, string> = {
  seep: '辨认暗泉',
  break: '截住火线',
  circle: '分流野群',
  escort: '接回同伴',
  drive: '引斑马归群',
  shelter: '为幼崽挡风',
  echo: '听声回应',
  guard: '守住退路',
  herd: '躲开奔涌的兽群',
  storm: '避开落雷',
  trail: '追寻三段足迹',
  quiet: '静候野群',
  relay: '衔起补给',
  deliver: '及时送达',
}
export type RecordOfPath = History & {
  gen: number
  tale: Tale
  side: Share
  place: number
  leader: string
  kid: string
}
export interface Saga {
  moving?: number
  resettled?: true
  arc?: Arc
  tactic?: import('./tactics').TacticState
  field?: import('./taleAction').FieldState
  id: Tale
  cause: string
  choice: -1 | Share
  routes: [number[], number[]]
  phase:
    | 'idle'
    | 'rush'
    | 'trail'
    | 'echo'
    | 'guard'
    | 'quiet'
    | 'escort'
    | 'drive'
    | 'shelter'
    | 'seep'
    | 'break'
    | 'circle'
  left: number
  count: number
  attempts: number
  mentor?: number
  sparred?: boolean
  target?: Point
  records: RecordOfPath[]
}
const weight = (b: { pressure: number; burn: number; wet: number }) =>
  b.pressure + Math.max(0, 50 - b.wet) + b.burn
export const taleFor = (a: Saga) => (a.arc ? renderArc(a.arc) : book[a.id])
export const currentPlan = (a: Saga) => taleFor(a).plans[a.choice === 1 ? 1 : 0]
export const cost = (a: Plan) => ({ food: '饱食', water: '水分', stamina: '体力' })[a.price] + ' −' + a.amount
export const pastNames = (s: Savanna) => s.animals.filter((a) => a.role === 'elder').at(-1)?.name ?? '长辈'
// Evaluate only at handover. Rain, movement and saving cannot roll a different
// dilemma after the player has already seen the alternatives.
export function weave(s: Savanna, records: RecordOfPath[]): Saga {
  const e = s.eco!,
    sites = s.sites,
    home = sites[s.home] ?? s.animals[0]
  const east = home.x > 38,
    zone = (d: Site) => east === d.x > 38
  const best = (kind: Site['kind'], from: Point = home) =>
    nearest(from, sites, (d) => d.kind === kind && zone(d))!.id
  const affected = [...e.basins].sort((x, y) => weight(y) - weight(x))[0]
  const densest = [...e.basins].sort((x, y) => y.pressure - x.pressure)[0]
  const dry = [...e.basins].sort((x, y) => x.wet - y.wet)[0]
  const charred = [...e.basins].sort((x, y) => y.burn - x.burn)[0]
  const grass = e.nursery.at(-1) ?? best('grass'),
    spring = e.springs.at(-1) ?? (east ? 20 : 6)
  const grove = e.refuge.at(-1) ?? best('grove')
  const wild = s.animals.filter((a) => a.role === 'wild' && a.kind !== 'egret' && a.hp > 0)
  const present = wild.filter((a) => basin(s, a)?.pond === basin(s, sites[grass])?.pond).length
  const family = records
    .slice(0, 5)
    .map((t) => t.side)
    .reduce<number>((n, v) => n + v, 0)
  const scars = e.past?.calmed,
    forage = s.legacy.includes('grass') || s.pride?.skills[0] === 'zebra'
  const rain = e.front
  const pressure = Math.round(densest.pressure)
  const ranks: Record<Tale, number> = {
    pool:
      (e.springs.length ? 52 : 20) +
      Math.max(0, 65 - dry.wet) * 1.45 +
      (s.weather === 'drought' ? 38 : 0) +
      (s.legacy[0] === 'water' ? 22 : 0),
    cinders: (s.weather === 'fire' ? 86 : 16) + charred.burn * 2.8 + (grove !== 33 ? 33 : 0),
    silence: pressure * 1.97 + (present < 5 ? 66 : 18) + (e.nursery.length ? 12 : 0),
    call: e.friends ? (scars ? 123 : 49) + Math.min(15, e.rescued * 3) : -1,
    elder: 27 + family * 10 + (s.animals.some((a) => a.role === 'elder' && a.hp < 70) ? 66 : 0),
    herd: (forage ? 79 : 18) + Math.min(27, present * 1.5) + (grass === 27 ? 19 : 0),
    storm: (s.weather === 'rain' ? 53 : 13) + (rain === 29 ? 18 : 0) + (e.past?.ford === 21 ? 21 : 0),
    vigil: 21 + Math.min(55, (s.pride?.hunts ?? s.defended) * 1.25) + (s.pride?.skills[0] === 'gnu' ? 35 : 0),
    salt:
      20 +
      (s.salt > 0 ? 22 : 0) +
      (s.pride?.skills[0] === 'gazelle' ? 38 : 0) +
      (e.nursery.length && grass !== 24 ? 23 : 0),
    testament: -100,
  }
  const last = records[0]
  // Recent choices change both the land and the next conflict. Favor a
  // follow-up that has not just been played by this line.
  if (last) {
    const sequel: Record<Tale, [Tale, Tale]> = {
      pool: ['herd', 'vigil'],
      cinders: ['salt', 'elder'],
      silence: ['herd', 'pool'],
      call: ['storm', 'elder'],
      elder: ['salt', 'vigil'],
      herd: ['storm', 'pool'],
      storm: ['herd', 'vigil'],
      vigil: ['call', 'silence'],
      salt: ['herd', 'pool'],
      testament: ['salt', 'elder'],
    }
    const id = sequel[last.tale][last.side]
    if (ranks[id] >= 0) ranks[id] += 65
  }
  const blocked = records.slice(0, 6).map((t) => t.tale)
  const options = (Object.keys(book) as Tale[]).filter(
    (id) => id !== 'testament' && ranks[id] >= 0 && !blocked.includes(id)
  )
  const id = s.generation === 10 ? 'testament' : options.sort((a, b) => ranks[b] - ranks[a])[0]
  if (s.generation > 10) return derive(s, id, records)
  const siteName = (i: number) => sites[i].name
  const reason: Record<Tale, string> = {
    pool:
      (s.legacy[0] === 'water' ? '祖辈传下了识水的本领。' : '') +
      (e.springs.length ? '祖辈守过的' + siteName(spring) + '还在。' : '') +
      siteName(dry.pond) +
      '的土壤水分只剩 ' +
      Math.round(dry.wet) +
      '%。',
    cinders:
      (e.refuge.length ? '家族曾在' + siteName(grove) + '避火。' : '') +
      (charred.burn ? siteName(charred.pond) + '周围还有火痕。' : '风把灰烬吹回了旧林地。'),
    silence:
      siteName(densest.pond) +
      '的水草压力为 ' +
      pressure +
      '，' +
      siteName(grass) +
      '所在流域还有 ' +
      present +
      ' 只野兽。',
    call: scars
      ? '祖辈曾停下来安抚受惊的豆芽。'
      : '从前家族帮豆芽回到象群，它们已出手相助 ' + e.rescued + ' 次。',
    elder: pastNames(s) + '曾带你穿过草原，如今换你照看它了。',
    herd:
      (forage ? '前代熟悉草场。' : '') +
      (e.nursery.length ? '你们养护的' + siteName(grass) : siteName(grass)) +
      '所在流域聚着 ' +
      present +
      ' 只野兽。',
    storm: '上一场雨带停在' + siteName(rain) + '。家族记得' + siteName(e.past?.ford ?? 22) + '的水声。',
    vigil:
      '家族已抵挡过 ' +
      s.defended +
      ' 次危险。' +
      (s.pride ? '过去 ' + s.pride.hunts + ' 次捕猎也引来了追踪者。' : '幼崽渐渐敢独自走远。'),
    salt:
      '上一代留下了' + (s.salt ? ' ' + s.salt + ' 份盐。' : '一条前往' + siteName(best('salt')) + '的旧路。'),
    testament:
      (last
        ? '从' +
          records[Math.min(records.length - 1, 4)].leader +
          '到' +
          last.leader +
          '，最近 ' +
          Math.min(5, records.length) +
          ' 次抉择里，有 ' +
          family +
          ' 次先顾家人。'
        : '家族在草原上走过了九代。') +
      siteName(affected.pond) +
      '的水草压力为 ' +
      Math.round(affected.pressure) +
      '，土壤水分 ' +
      Math.round(affected.wet) +
      '%。',
  }
  const cause =
    (last && id !== 'testament'
      ? '上代' + last.leader + '选择「' + book[last.tale].plans[last.side].label + '」。'
      : '') + reason[id]
  const rock = best('rock'),
    salt = best('salt'),
    wood = best('grove'),
    prairie = best('grass')
  const open = nearest(sites[grass], sites, (d) => zone(d) && d.kind === 'grass' && d.id !== grass)!.id
  const shore = east ? 22 : 21
  const at = (id: number) => nearest(sites[id], sites, (d) => d.kind === 'grass' && d.id !== id)!.id
  const shelter = s.home >= 0 ? s.home : wood
  const source = e.springs.length ? spring : dry.pond
  const ash = charred.burn ? charred.pond : grove
  const routes: Record<Tale, [number[], number[]]> = {
    pool: [
      [source, at(source), at(at(source))],
      [shore, grass, shelter],
    ],
    cinders: [
      [ash, at(ash), grove],
      [open, wood, shelter],
    ],
    silence: [
      [densest.pond, at(densest.pond), at(at(densest.pond))],
      [grass, open, salt],
    ],
    call: [
      [shore, salt, grass],
      [shore, grass, rock],
    ],
    elder: [
      [shelter, wood, shelter],
      [rock, wood, prairie],
    ],
    herd: [
      [grass, rock, open],
      [wood, salt, open],
    ],
    storm: [
      [open, best('pond'), wood],
      [open, salt, shelter],
    ],
    vigil: [
      [wood, grass, rock],
      [prairie, wood, shelter],
    ],
    salt: [
      [salt, rock, grass],
      [salt, rock, shelter],
    ],
    testament: [
      [shelter, family >= 3 ? open : grass, at(affected.pond)],
      [family >= 3 ? grass : open, grove, shelter],
    ],
  }
  // On a later visit, vary a middle stop while staying on the original bank.
  // Keep timed transports and elder homecomings intact.
  if (records.some((r) => r.tale === id)) {
    for (const [side, road] of routes[id].entries()) {
      if (book[id].plans[side].jobs[1] === 'relay') continue
      const middle = sites[road[1]]
      const nearby = sites.filter(
        (q) =>
          zone(q) === zone(middle) &&
          Math.hypot(q.x - middle.x, q.z - middle.z) < 65 &&
          !road.includes(q.id) &&
          ['grass', 'rock', 'grove', 'salt'].includes(q.kind)
      )
      nearby.sort((a, b) => weight(basin(s, b)!) - weight(basin(s, a)!) || a.id - b.id)
      if (nearby.length) road[1] = nearby[records.filter((r) => r.tale === id).length % nearby.length].id
    }
  }
  return { id, cause, routes: routes[id], records, choice: -1, phase: 'idle', left: 0, count: 0, attempts: 0 }
}
export function pathMemory(s: Savanna) {
  const e = s.eco!,
    b = e.saga!,
    leader = s.animals[0].name,
    kid = child(s)!.name
  const entry: RecordOfPath = {
    gen: s.generation,
    tale: b.id,
    side: b.choice === 1 ? 1 : 0,
    place: e.route[0],
    leader,
    kid,
  }
  if (b.arc) Object.assign(entry, history(b.arc, entry.side), { stops: e.route.slice() })
  b.records.unshift(entry)
  b.records.length = Math.min(b.records.length, 36)
  return (
    '第 ' +
    entry.gen +
    ' 代 · ' +
    leader +
    '与' +
    kid +
    '在' +
    (entry.places?.[0] ?? s.sites[entry.place].name) +
    '选择「' +
    currentPlan(b).label +
    '」。' +
    currentPlan(b).ending
  )
}
