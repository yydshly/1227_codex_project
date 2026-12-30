import { child, herd, type Savanna } from './model'
import { chart, anchor, stopAt, spotName, validHistory, validTerrain, type Terrain } from './territory'
import { basin } from './ecology'
import { meter, addLog } from './range'
import { kin, traits, paths, lineageEvent, promiseKin, type Trait } from './lineage'
import { consequences as after, scenes, type Outcome } from './incidents'
import type { Job, Plan, Saga, RecordOfPath, Tale, Share } from './sagaBook'

type Steps = Plan['jobs']
export interface Arc {
  scene: number
  source: number
  actorId: number
  actor: string
  pond: number
  terrain?: Terrain
  arms: [Steps, Steps]
  helper?: string
}
export interface History {
  den?: number
  scene?: number
  source?: number
  title?: string
  label?: string
  ending?: string
  outcome?: Outcome
  helper?: string
  plots?: number[]
  places?: string[]
  habitats?: import('./territory').Habitat[]
  stops?: number[]
  steps?: Steps
}
const specialties: Record<Trait, Job[]> = {
  bold: ['guard', 'herd', 'break'],
  gentle: ['escort', 'echo', 'circle'],
  keen: ['trail', 'storm', 'seep'],
  patient: ['quiet', 'drive'],
  swift: ['drive', 'escort'],
  steady: ['shelter', 'guard'],
}
const needs: Record<Job, Outcome> = {
  echo: 'kin',
  herd: 'grass',
  storm: 'spring',
  guard: 'watch',
  escort: 'haven',
  shelter: 'haven',
  drive: 'grass',
  trail: 'trail',
  quiet: 'watch',
  seep: 'spring',
  break: 'watch',
  circle: 'grass',
  relay: 'trail',
  deliver: 'trail',
}
const actions = Object.keys(needs).slice(0, 12) as Job[]
const field = ['drive', 'escort', 'shelter', 'seep', 'break', 'circle']
const grant = (scene: number, i: Share) =>
  scene === 30
    ? i
      ? '此后每代得一份口粮'
      : '此后每代幼崽可闪避一次'
    : scene === 31
      ? i
        ? '此后每代全家出发时恢复生命'
        : '此后每代四处湖泊补水'
      : ''
export function renderArc(a: Arc) {
  const row = scenes[a.scene]
  const option = (i: Share): Plan => {
    const [label, result, , ending] = row[i === 0 ? 3 : 4]
    const gift = after[result]
    return {
      label,
      jobs: a.arms[i],
      ending,
      price: gift.price,
      amount: gift.price === 'stamina' ? 18 : 10,
      effect: [gift.effect, a.actor + '日后' + paths[gift.path], grant(a.scene, i)]
        .filter(Boolean)
        .join(' · '),
    }
  }
  return { title: row[1], question: row[2], plans: [option(0), option(1)] as const }
}
const normals = scenes.slice(0, 30)
function origin(r: RecordOfPath): Outcome {
  if (r.outcome) return r.outcome
  if (r.side)
    return ['pool', 'salt', 'herd'].includes(r.tale) ? 'spring' : r.tale === 'vigil' ? 'watch' : 'haven'
  return ['pool', 'storm'].includes(r.tale) ? 'spring' : ['vigil', 'call'].includes(r.tale) ? 'kin' : 'grass'
}
const rotate = <T>(arr: T[], n: number) => arr.slice(n % arr.length).concat(arr.slice(0, n % arr.length))
// Generate both promises once. Later weather, a reload or a rename may not re-roll them.
export function derive(s: Savanna, id: Tale, records: RecordOfPath[]): Saga {
  const e = s.eco!,
    gen = s.generation,
    p = s.animals[0],
    lead = kin(s, p)
  const family = herd(s).filter((a) => a.hp > 0 && a.role !== 'young' && a !== p)
  const actor = kin(s, family.find((a) => a.role === 'elder') ?? family[0] ?? p)
  const moments = lead.memories.filter(
    (m) => m.gen < gen && m.kind !== 'kin' && m.text.length < 42 && !m.text.includes('走过')
  )
  const echo =
    moments.find((m) => m.kind === 'loss') ??
    moments[(gen + actor.id + records.filter((t) => t.helper).length) % moments.length]
  const formative = echo?.kind ?? lead.lesson
  const sourcePool = records.slice(0, 4).filter((r) => !records.slice(0, 4).some((t) => t.source === r.gen))
  const score = (r: RecordOfPath) => {
    const b = basin(s, s.sites[r.place])!
    return (100 - b.wet + b.pressure + b.burn) * 0.4 + (gen - r.gen) * 12 + (r.helper ? 12 : 0)
  }
  const source =
    records[0]?.gen === 30 ? records[0] : (sourcePool.sort((a, b) => score(b) - score(a))[0] ?? records[0])
  const signal = source ? origin(source) : 'haven'
  const past = source ? basin(s, s.sites[source.place]) : undefined
  const urgency = (b: (typeof e.basins)[number]) =>
    b.burn * 4 + b.pressure + (100 - b.wet) * 0.85 + (b === past ? 24 : 0)
  const land = [...e.basins].sort((a, b) => urgency(b) - urgency(a))[0]
  const stress: Outcome =
    land.burn > 0 || s.weather === 'fire'
      ? 'watch'
      : land.wet < 37 || s.weather === 'drought'
        ? 'spring'
        : land.pressure > 45
          ? 'grass'
          : s.weather === 'rain'
            ? 'kin'
            : s.pride && s.pride.hunts > 0
              ? 'trail'
              : 'haven'
  const personal: Outcome =
    formative === 'loss' || formative === 'guard'
      ? 'watch'
      : formative === 'fire' || formative === 'water'
        ? 'spring'
        : formative === 'hunt'
          ? 'trail'
          : formative === 'care'
            ? 'haven'
            : formative === 'gather'
              ? 'grass'
              : needs[specialties[lead.trait][0]]
  const count = records.slice(0, 9).filter((r) => r.side === 1).length
  const affinity = (i: number) => {
    const [from, , , u, v] = scenes[i]
    const ago = records.findIndex((r) => r.scene === i)
    return (
      // The first heir after the family's lasting vow should see its direct
      // consequence, even when one possible finale shares a recent activity.
      (from === signal ? (source?.gen === 30 && gen === 31 ? 144 : 46) : 0) +
      (from === stress ? 25 : 0) +
      (from === personal ? 14 : 0) +
      ([u, v].some((c) => c[1] === stress) ? 14 : 0) +
      ([u, v].some((c) => specialties[actor.trait].includes(c[2])) ? 8 : 0) -
      [u, v].filter((c) => records[0]?.steps?.includes(c[2])).length * 38 -
      (ago >= 0 && ago < 20 ? 500 - ago * 7 : 0) +
      ((i * 7 + actor.id + count + gen) % 11)
    )
  }
  const scene =
    gen === 20 ? 30 : gen === 30 ? 31 : normals.map((_, i) => i).sort((a, b) => affinity(b) - affinity(a))[0]
  const row = scenes[scene]
  const learned = echo ? lead.name + echo.text : ''
  const who = traits[actor.trait] + '的' + actor.name
  const prev = records[0]
  const chain =
    gen === 30 && e.past?.clan
      ? e.past?.clan === 'trail'
        ? '第十代留下了' + (e.past?.vow === 'land' ? '四片水系' : '归途') + '，第二十代从这里分家。'
        : '当年留下守夜的家人，如今已换过十代。'
      : ''
  const mark = source
    ? '第' +
      source.gen +
      '代' +
      source.leader +
      (source.label ? '选了「' + source.label + '」' : '带家族走过' + s.sites[source.place].name) +
      (source.helper ? '，' + source.helper + '也出过力' : '') +
      '。' +
      after[signal].echo +
      '。'
    : ''
  const river = s.sites[land.pond]
  const news =
    river.name +
    (land.burn > 0
      ? '还有余火'
      : land.wet < 37
        ? '土壤含水只剩' + Math.round(land.wet) + '%'
        : '水草压力' + Math.round(land.pressure) + '，土壤含水' + Math.round(land.wet) + '%')
  const reaction = {
    gentle: '俯身舔了舔幼崽。',
    bold: '独自迎上前去。',
    patient: '伏在草间等了很久。',
    keen: '先听见了异响。',
    swift: '已经跑到了前头。',
    steady: '把幼崽护在身后。',
  }
  const cause = (chain + mark + news + '。' + (chain ? '' : learned) + who + reaction[actor.trait]).slice(
    0,
    200
  )

  const arms: Steps[] = []
  const terrain: Terrain = [[], []]
  const urgent: Job = stress === 'watch' ? 'break' : stress === 'spring' ? 'seep' : 'circle'
  const fromFamily: Job =
    signal === 'spring'
      ? 'seep'
      : signal === 'watch'
        ? 'break'
        : signal === 'grass'
          ? 'circle'
          : signal === 'kin'
            ? 'echo'
            : signal === 'haven'
              ? 'escort'
              : 'trail'
  const recent: Job[] = prev?.steps ?? []
  // Where possible, leave both milestone finales fresh.
  const reunion = gen === 19 || gen === 29 ? scenes[gen === 19 ? 30 : 31] : undefined
  const path = (side: Share) => {
    const [, , finish] = row[side === 0 ? 3 : 4]
    const candidates: { seq: Steps; weight: number }[] = []
    for (const first of rotate(actions, gen + side + actor.id))
      for (const next of rotate(actions, gen + scene + count)) {
        if (new Set([first, next, finish]).size !== 3) continue
        const seq: Steps = [first, next, finish]
        if (!seq.some((j) => field.includes(j))) continue
        if (seq.filter((j) => ['circle', 'break', 'seep'].includes(j)).length > 1) continue
        if (
          [first, next].includes('break') &&
          urgent !== 'break' &&
          signal !== 'watch' &&
          !lead.memories.some((m) => m.kind === 'fire')
        )
          continue
        const last = records.findIndex((r) => r.steps?.join() === seq.join())
        let w =
          (needs[first] === stress ? 5 : 0) +
          (needs[first] === signal ? 4 : 0) +
          (prev?.outcome === needs[next] ? 4 : 0) +
          (needs[next] === personal ? 5 : 0) +
          (specialties[actor.trait].includes(next) ? 4 : 0)
        if (arms[0]?.[0] === first || arms[0]?.[1] === next) w -= 46
        if (last >= 0) w -= 220 - last
        if (reunion && [first, next].some((j) => j === reunion[3][2] || j === reunion[4][2])) w -= 48
        if (recent.includes(first)) w -= 54
        if (recent.includes(next)) w -= 54
        if (side === 0 && first === urgent) w += 25
        if (side === 1 && first === fromFamily) w += 21
        if (side === 1 && next === urgent) w += 12
        if (records.slice(0, 8).some((r) => r.steps?.every((j) => seq.includes(j)))) w -= 32
        if (
          records
            .slice(0, 6)
            .some((r) => r.steps?.some((j, i) => i > 0 && j === next && r.steps![i - 1] === first))
        )
          w -= 19
        for (const r of records.slice(0, 4))
          if (r.steps)
            w -=
              (r.steps.includes(first) ? 1 : 0) +
              (r.steps.includes(next) ? 1 : 0) +
              (r.steps[0] === first ? 3 : 0)
        candidates.push({ seq, weight: w })
      }
    const seq = candidates.sort((a, b) => b.weight - a.weight)[0].seq
    arms.push(seq)
    terrain[side] = chart(s, side, seq, land.pond, records, terrain[0])
    return terrain[side].map(anchor)
  }
  const routes: [number[], number[]] = [path(0), path(1)]
  const arc: Arc = {
    terrain,
    scene,
    actorId: actor.id,
    actor: actor.name,
    source: source?.gen ?? 0,
    pond: land.pond,
    arms: arms as [Steps, Steps],
  }
  return { id, arc, cause, choice: -1, routes, phase: 'idle', left: 0, count: 0, attempts: 0, records }
}

export function offer(s: Savanna) {
  const e = s.eco,
    b = e?.saga,
    a = b?.arc
  if (
    !e ||
    !b ||
    !a ||
    b.choice < 0 ||
    e.step !== 1 ||
    b.phase !== 'idle' ||
    a.helper ||
    s.status !== 'playing' ||
    !child(s)
  )
    return
  const job = a.arms[b.choice === 1 ? 1 : 0][1],
    area = stopAt(s, 1)!
  const adults = herd(s).filter((x) => x !== s.animals[0] && x.role !== 'young' && x.hp > 0)
  const fit = (x: (typeof adults)[number]) =>
    specialties[kin(s, x).trait].includes(job) ? 2 : kin(s, x).path === after[needs[job]].path ? 1 : 0
  const who = adults.sort((u, v) => fit(v) - fit(u) || v.hp - u.hp)[0]
  if (!who) return
  const amount = fit(who) ? 6 : 14
  return {
    who,
    amount,
    job,
    area,
    label: '请' + who.name + '接手第二站',
    detail:
      traits[kin(s, who).trait] +
      (fit(who) ? ' · 擅长此事' : '') +
      ' · 饱食 −' +
      amount +
      '。由它负责' +
      area.name +
      '，你带孩子直奔' +
      stopAt(s, 2)!.name +
      '。孩子会记住它的帮助。',
    blocked:
      who.hp < 45
        ? '亲人体弱，先休息'
        : s.food < amount + 5
          ? '饱食至少 ' + (amount + 5)
          : s.pride?.team && s.pride.team.phase !== 'idle'
            ? '等幼狮回来'
            : '',
  }
}
export function enlist(s: Savanna) {
  const o = offer(s)
  if (!o || o.blocked) return false
  const a = s.eco!.saga!.arc!,
    k = child(s)!
  a.helper = o.who.name
  s.food -= o.amount
  lineageEvent(s, o.who, 'journey', '为' + k.name + '独自赶往' + o.area.name + '。', k, o.area.id)
  lineageEvent(s, k, 'care', o.who.name + '接手了' + o.area.name + '的难事。', o.who, o.area.id)
  return true
}
function provision(s: Savanna, n: number) {
  if (s.pride) s.eco!.stock = Math.min(4, s.eco!.stock + n)
  else s.hay = Math.min(24, s.hay + n)
}
export function inheritArc(s: Savanna, records: RecordOfPath[]) {
  const past = s.eco!.past
  if (!past) return
  const last = records[0]
  if (last?.outcome && last.helper) {
    s.stamina = meter(s.stamina + 12)
    addLog(s, last.helper + '曾分担过路上的重担。新领队少走了弯路，体力 +12。')
  }
  if (past.clan === 'watch') s.eco!.dodge = 'ready'
  if (past.clan === 'trail') provision(s, 1)
  if (past.reunion === 'spring')
    for (const b of s.eco!.basins) {
      b.wet = meter(b.wet + 18)
      const d = s.sites[b.pond]
      d.stock = meter(d.stock + 20)
    }
  if (past.reunion === 'kin') for (const x of herd(s)) if (x.hp > 0) x.hp = meter(x.hp + 20)
}
export function settle(s: Savanna, b: Saga) {
  const a = b.arc!,
    e = s.eco!,
    side = b.choice === 1 ? 1 : 0
  const [label, outcome] = scenes[a.scene][side === 0 ? 3 : 4]
  const area = basin(s, s.sites[a.pond])!
  const p = s.animals[0],
    k = child(s)!
  if (e.past && a.scene === 30) e.past.clan = side ? 'trail' : 'watch'
  if (e.past && a.scene === 31) e.past.reunion = side ? 'kin' : 'spring'
  switch (outcome) {
    case 'spring':
      area.wet = meter(area.wet + 40)
      area.burn = 0
      s.sites[area.pond].stock = meter(s.sites[area.pond].stock + 50)
      s.water = meter(s.water + 20)
      break
    case 'grass':
      area.pressure = meter(area.pressure - 60)
      area.wet = meter(area.wet + 20)
      for (const d of s.sites) if (d.kind === 'grass' && basin(s, d) === area) d.stock = meter(d.stock + 40)
      break
    case 'haven':
      for (const a of herd(s)) if (a.hp > 0) a.hp = meter(a.hp + 28)
      provision(s, 2)
      break
    case 'watch':
      e.dodge = 'ready'
      s.stamina = 100
      break
    case 'trail':
      s.food = 100
      provision(s, 1)
      area.pressure = meter(area.pressure + 16)
      break
    case 'kin':
      e.shield = true
      e.friends++
      s.water = meter(s.water + 30)
      break
  }
  const path = after[outcome].path
  const who = s.animals.find((x) => x.id === a.actorId && x.hp > 0)
  if (who) {
    promiseKin(s, who.id, path)
    lineageEvent(s, who, 'journey', '答应' + k.name + '，日后要' + paths[path] + '。', k, e.route[2])
  }
  lineageEvent(s, p, 'journey', '为了' + k.name + '，决定「' + label + '」。', k, e.route[0])
  lineageEvent(
    s,
    k,
    'journey',
    '跟着' + p.name + '走过' + stopAt(s, 2)!.name + '。' + renderArc(a).plans[side].ending,
    p,
    e.route[2]
  )
}
export function history(a: Arc, side: Share): History {
  const def = renderArc(a),
    plan = def.plans[side]
  return {
    title: def.title,
    plots: a.terrain?.[side].map((q) => q.key),
    habitats: a.terrain?.[side].map((q) => q.cover),
    places: a.terrain?.[side].map(spotName),
    scene: a.scene,
    source: a.source,
    label: plan.label,
    ending: plan.ending,
    outcome: scenes[a.scene][side === 0 ? 3 : 4][1],
    steps: plan.jobs,
    helper: a.helper,
  }
}
const named = (q: string) => typeof q === 'string' && q.length <= 22 && !/[<>&"'\u0000-\u001f]/.test(q)
const sceneAt = (x: number, g: number) =>
  Number.isInteger(x) &&
  x >= 0 &&
  x < scenes.length &&
  g > 10 &&
  (g === 20 ? x === 30 : g === 30 ? x === 31 : x < 30)
const steps = (a: Steps, j: Job) =>
  Array.isArray(a) &&
  a.length === 3 &&
  a.every((v) => actions.includes(v)) &&
  new Set(a).size === 3 &&
  a[2] === j
export function validRecord(r: RecordOfPath) {
  if (!validHistory(r) || (r.den !== undefined && (!r.plots || ![3, 12, 18, 23].includes(r.den))))
    return false
  if (
    r.stops !== undefined &&
    (!Array.isArray(r.stops) ||
      r.stops.length !== 3 ||
      r.stops[0] !== r.place ||
      !r.stops.every((n) => Number.isInteger(n) && n >= 0 && n < 34))
  )
    return false
  if (r.scene === undefined)
    return [r.stops, r.label, r.title, r.ending, r.steps, r.helper, r.source, r.outcome].every(
      (x) => x === undefined
    )
  if (!sceneAt(r.scene, r.gen) || !Number.isInteger(r.source) || r.source! < 0 || r.source! >= r.gen)
    return false
  const row = scenes[r.scene],
    def = row[r.side === 0 ? 3 : 4]
  return (
    r.title === row[1] &&
    r.label === def[0] &&
    r.ending === def[3] &&
    r.outcome === def[1] &&
    steps(r.steps!, def[2]) &&
    (r.helper === undefined || named(r.helper))
  )
}
export function validArc(s: Savanna, b: Saga) {
  const a = b.arc
  if (a === undefined) return b.records[0]?.scene === undefined
  if (
    !a ||
    !sceneAt(a.scene, s.generation) ||
    !validTerrain(a.terrain, b.routes) ||
    !named(a.actor) ||
    !Number.isInteger(a.actorId) ||
    a.actorId <= 0 ||
    a.actorId > s.seq ||
    !Number.isInteger(a.source) ||
    a.source < 0 ||
    a.source >= s.generation ||
    !Number.isInteger(a.pond) ||
    s.sites[a.pond]?.kind !== 'pond'
  )
    return false
  if (a.helper !== undefined && (!named(a.helper) || s.eco!.step < 2)) return false
  if (s.eco!.step === 3) {
    const r = b.records[0]
    if (
      !r ||
      r.scene !== a.scene ||
      r.helper !== a.helper ||
      r.plots?.join() !== a.terrain?.[b.choice === 1 ? 1 : 0].map((r) => r.key).join() ||
      r.habitats?.join() !== a.terrain?.[b.choice === 1 ? 1 : 0].map((r) => r.cover).join() ||
      r.source !== a.source ||
      r.steps?.join() !== a.arms[b.choice === 1 ? 1 : 0].join() ||
      (r.stops && r.stops.join() !== s.eco!.route.join())
    )
      return false
  }
  const row = scenes[a.scene]
  return (
    Array.isArray(a.arms) && a.arms.length === 2 && steps(a.arms[0], row[3][2]) && steps(a.arms[1], row[4][2])
  )
}
