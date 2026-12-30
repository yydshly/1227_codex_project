import { watch, lock, writeSafe, fields } from '../platform/vault'
import { validDelta } from './river'
import { validRoad } from './road'
import { validProvisions } from './provisions'
import { ensureLineage, validLineage } from './lineage'
import { validTactic } from './tactics'
import { validField } from './taleAction'
import { validArc, validRecord } from './branches'
import { validWork } from './herdWork'
import { validTeam } from './prideWork'
import { previousChapter, upgradeRotation } from './generations'
import { book, currentPlan } from './sagaBook'
import { validRush } from './stampede'
import { validLearning } from './learning'
import { narration } from '../data/narration'
import { savanna } from '../data/savanna'
import { sites } from './sites'
import { type Savanna, type Animal, type Point, lessons, formations, climates, LIMIT } from './model'
export const RANGE = fields.gnu
const limit = 240000
function ok(test: boolean) {
  if (!test) throw Error('无效的草原进度')
}
const number = (n: number, lo = 0, hi = 1e10) =>
  typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi
const whole = (n: number, lo = 0, hi = 1e8) => Number.isInteger(n) && number(n, lo, hi)
const point = (p: Point, r = LIMIT) => p && number(p.x, -r, r) && number(p.z, -r, r)
const text = (t: string, n = 126) => typeof t === 'string' && t.length <= n && !/[<>&"'\u0000-\u001f]/.test(t)
const list = (a: unknown[], n: number) => Array.isArray(a) && a.length <= n
const animals = savanna.animals.map((a) => a.id)
const actions =
  'idle walk run graze drink rest nuzzle watch flee stalk warn pounce stun guard dig charge'.split(' ')
const roles = 'leader young herd wild hunter elder'.split(' ')
function check(a: Animal, idx: number, lion: boolean) {
  ok(validLearning(a))
  ok(a.rescued === undefined || typeof a.rescued === 'boolean')
  ok(point(a, LIMIT + 0.1) && point(a.origin, 130) && point(a.aim, 200) && whole(a.id, 1))
  ok(animals.includes(a.kind) && roles.includes(a.role) && actions.includes(a.action) && text(a.name, 22))
  ok(number(a.yaw, -1e8, 1e8) && number(a.speed, 0, 100) && number(a.phase, 0, 15))
  ok(number(a.hp, 0, 100) && number(a.age, 0, 1) && number(a.bond, 0, 100))
  ok(
    [a.target, a.group].every((v) => whole(v)) &&
      [a.timer, a.cd, a.mood, a.trust].every((v) => number(v, 0, 150))
  )
  ok((idx === 0) === (a.role === 'leader'))
  if (a.role === 'leader' || a.role === 'young' || a.role === 'elder') ok(a.kind === (lion ? 'lion' : 'gnu'))
  else ok((a.role === 'hunter') === ['lion', 'hyena', 'croc'].includes(a.kind))
}
export function parse(textValue: string): Savanna {
  ok(textValue.length <= limit)
  const s = JSON.parse(textValue) as Savanna
  ok(s.version === 1 && list(s.animals, 128) && s.animals.length > 0)
  ok(
    whole(s.seed, 0, 2 ** 32 - 1) && whole(s.seq, 2) && number(s.t) && whole(s.day, 1) && number(s.sun, 0, 1)
  )
  ok(
    Object.hasOwn(climates, s.weather) &&
      Object.hasOwn(formations, s.formation) &&
      Object.hasOwn(lessons, s.lesson)
  )
  ok(['victory', 'playing', 'ended'].includes(s.status) && text(s.reason))
  ok([s.protected, s.hidden, s.dug, s.won].every((v) => typeof v === 'boolean'))
  ok(
    [s.water, s.food, s.stamina, s.charge, s.call, s.care, s.nextBirth, s.danger, s.weatherLeft].every((v) =>
      number(v, 0, 100)
    )
  )
  ok(
    [
      s.peak,
      s.hay,
      s.salt,
      s.generation,
      s.births,
      s.defended,
      s.meals,
      s.drinks,
      s.recruited,
      s.enemy,
    ].every((v) => whole(v))
  )
  ok(s.generation > 0)
  ok(whole(s.crown, -1, 1) && whole(s.level, 0, 3) && whole(s.home, -1, s.sites.length - 1))
  ok(list(s.legacy, 3) && s.legacy.every((v) => Object.hasOwn(lessons, v)))
  ok(list(s.log, 72) && s.log.every((e) => whole(e.day) && text(e.text)))
  ok(
    list(s.family, 36) &&
      s.family.every((t) => text(t)) &&
      list(s.seen, 11) &&
      s.seen.every((v) => animals.includes(v))
  )
  s.animals.forEach((a, i) => check(a, i, !!s.pride))
  ok(new Set(s.animals.map((a) => a.id)).size === s.animals.length && s.animals.every((a) => a.id <= s.seq))
  ok(s.animals.filter((a) => a.role === 'young').length <= 1)
  const map = sites()
  ok(list(s.sites, map.length) && s.sites.length === map.length)
  for (const d of map) {
    const q = s.sites[d.id]
    ok(
      q.kind === d.kind &&
        q.id === d.id &&
        number(q.stock, 0, 100) &&
        typeof q.seen === 'boolean' &&
        typeof q.active === 'boolean'
    )
    d.stock = q.stock
    d.seen = q.seen
    d.active = q.active
  }
  s.sites = map
  ok(s.home === -1 || map[s.home].kind === 'den')
  if (s.eco !== undefined) {
    const e = s.eco
    ok(!!e && Object.hasOwn(climates, e.weather))
    if (e.past !== undefined)
      ok(
        !!e.past &&
          typeof e.past.calmed === 'boolean' &&
          [21, 22].includes(e.past.ford) &&
          (e.past.clan === undefined || (s.generation >= 20 && ['watch', 'trail'].includes(e.past.clan))) &&
          (e.past.reunion === undefined ||
            (s.generation >= 30 && ['spring', 'kin'].includes(e.past.reunion))) &&
          (e.past.vow === undefined || (s.generation >= 10 && ['kin', 'land'].includes(e.past.vow)))
      )
    if (e.saga === undefined) ok(e.story === previousChapter(s.generation) && e.rush === undefined)
    else ok(s.generation >= 5 && e.saga && e.saga.id === e.story && Object.hasOwn(book, e.story))
    ok(e.dodge === undefined || e.dodge === 'ready' || e.dodge === 'spent')
    if (e.chase !== undefined) {
      const q = e.chase
      ok(!e.dodge && q && whole(q.round, 0, 2) && whole(q.score, 0, q.round) && number(q.left, 0, 3))
      ok(point(q.aim, 97) && number(q.yaw, -1e8, 1e8) && ['circle', 'mark', 'rush'].includes(q.phase))
      ok(
        (e.saga ? e.step === 3 : e.trips.length === 1) &&
          e.outing === -1 &&
          s.animals.some((a) => a.role === 'young')
      )
    }
    ok(list(e.chronicle, 36) && e.chronicle.every((row) => text(row, 160)))
    ok([e.firePassed, e.shield, e.sheltered, e.warned].every((v) => typeof v === 'boolean'))
    ok(
      [
        e.season,
        e.front,
        e.escort,
        e.enemy,
        e.mother,
        e.friends,
        e.crossings,
        e.rescued,
        e.stock,
        e.threat,
      ].every((v) => whole(v))
    )
    ok([e.born, e.work, e.timer, e.trust, e.walked, e.started].every((v) => number(v)))
    ok(e.born <= s.t && e.started <= s.t && e.trust <= 100 && e.stock <= 4 && e.timer <= 36)
    const valid = (id: number) => whole(id, 0, map.length - 1)
    ok(e.last === undefined || point(e.last, 97))
    for (const [ids, kind] of [
      [e.springs, 'well'],
      [e.nursery, 'grass'],
      [e.refuge, 'grove'],
      [e.stops, ''],
    ] as const) {
      ok(
        list(ids, map.length) &&
          new Set(ids).size === ids.length &&
          ids.every((id) => valid(id) && (!kind || map[id].kind === kind))
      )
    }
    if (e.saga) {
      const b = e.saga
      ok(list(b.records, 36) && text(b.cause, 200) && [-1, 0, 1].includes(b.choice))
      ok(
        b.records.every(
          (r, i) =>
            r &&
            whole(r.gen, 5, s.generation) &&
            (!i || r.gen < b.records[i - 1].gen) &&
            Object.hasOwn(book, r.tale) &&
            [0, 1].includes(r.side) &&
            valid(r.place) &&
            text(r.leader, 22) &&
            text(r.kid, 22) &&
            validRecord(r)
        )
      )
      ok(
        list(b.routes, 2) &&
          b.routes.length === 2 &&
          b.routes.every((a) => list(a, 3) && a.length === 3 && a.every(valid))
      )
      ok(e.outing === -1 && list(e.trips, 0) && whole(e.step, 0, 3))
      ok(
        list(e.route, 3) &&
          e.route.length === (b.choice === -1 ? 0 : 3) &&
          e.route.every((v, i) => v === b.routes[b.choice === 1 ? 1 : 0][i])
      )
      ok((b.id === 'testament') === (s.generation === 10))
      ok(whole(b.count, 0, 2) && whole(b.attempts) && number(b.left, 0, 100))
      ok(validArc(s, b))
      if (b.moving !== undefined)
        ok(
          !!b.arc?.terrain &&
            e.step === 3 &&
            b.resettled === undefined &&
            valid(b.moving) &&
            map[b.moving].kind === 'den' &&
            b.moving !== s.home
        )
      if (b.resettled !== undefined)
        ok(b.resettled === true && !!b.arc?.terrain && e.step === 3 && b.records[0]?.den !== undefined)
      const job = currentPlan(b).jobs[e.step]
      if (b.mentor !== undefined) ok(e.step === 3 && number(b.mentor, 0, 6) && (!b.mentor || !e.chase))
      if (b.sparred !== undefined) ok(e.step === 3 && typeof b.sparred === 'boolean')
      ok(
        b.phase === 'idle' ||
          (b.choice !== -1 &&
            !!job &&
            job !== 'deliver' &&
            job !== 'relay' &&
            b.phase === (job === 'herd' || job === 'storm' ? 'rush' : job))
      )
      ok(b.phase === 'rush' ? validRush(e.rush) && e.rush.storm === (job === 'storm') : e.rush === undefined)
      ok(b.phase === 'trail' ? !!b.target && point(b.target) : b.target === undefined)
      ok(validField(s) && validTactic(s))
      ok((b.phase === 'guard') === !!e.enemy)
      if (b.phase === 'idle') ok(b.count === 0 && b.left > 0 === (job === 'deliver'))
      if (e.past?.vow && s.generation === 10)
        ok(e.step === 3 && e.past.vow === (b.choice === 1 ? 'kin' : 'land'))
      if (e.step === 3)
        ok(b.records[0]?.gen === s.generation && b.records[0].side === b.choice && b.records[0].tale === b.id)
      else ok(b.records[0]?.gen !== s.generation)
    } else {
      const expected = {
        spring: ['rock', 'well', 'grove', 'grove'],
        elephant: ['salt rock', 'well ford', 'well grove'],
        passage: ['ford', 'ford', 'den'],
        seeds: ['pond well ford', 'grass', 'pond well ford', 'grass'],
      }[e.story as ReturnType<typeof previousChapter>]
      ok(
        list(e.route, 4) &&
          e.route.length === expected.length &&
          e.route.every((id, i) => valid(id) && expected[i].split(' ').includes(map[id].kind))
      )
    }
    const training = (id: number, stage: number) =>
      valid(id) && (stage === 0 ? ['well', 'pond', 'ford'].includes(map[id].kind) : map[id].kind === 'grove')
    ok(
      list(e.trips, 2) &&
        e.trips.every(training) &&
        (e.outing === -1 || (e.trips.length < 2 && training(e.outing, e.trips.length)))
    )
    ok(e.threat <= 2 && whole(e.stock, 0, 4))
    if (e.story === 'passage') ok(e.route[0] === e.route[1])
    if (e.story === 'seeds') ok(e.route[1] === e.route[3])
    ok(
      whole(e.step, 0, e.route.length) &&
        (e.target === -1 || e.target === (e.outing >= 0 ? e.outing : e.route[e.step]))
    )
    ok(
      list(e.basins, 4) &&
        e.basins.length === 4 &&
        e.basins.every(
          (b, i) =>
            b.pond === [0, 9, 15, 29][i] && [b.pressure, b.wet, b.burn].every((n) => number(n, 0, 100))
        )
    )
    ok(e.season > 0 && e.basins.some((b) => b.pond === e.front))
    if (e.story === 'elephant') {
      ok(
        e.mother !== e.escort &&
          [e.escort, e.mother].every((id) =>
            s.animals.some((a) => a.id === id && a.role === 'wild' && a.kind === 'elephant')
          )
      )
      ok(!e.enemy || s.animals.some((a) => a.id === e.enemy && a.role === 'hunter' && a.kind === 'hyena'))
    } else ok(!e.escort && !e.mother)
    if (e.enemy)
      ok(
        (e.outing >= 0 || e.story === 'elephant' || e.saga?.phase === 'guard') &&
          s.animals.some((a) => a.id === e.enemy && a.role === 'hunter' && a.kind === 'hyena')
      )
  }
  if (s.pride !== undefined) {
    const l = s.pride
    ok(!!l && s.home >= 0 && map[s.home].active && s.level === 1)
    ok(
      s.animals.filter((a) => a.role === 'young').length === 1 &&
        s.animals.every((a) => a.role !== 'herd' && !(a.role === 'hunter' && a.kind === 'lion'))
    )
    ok([l.sneak, l.cover, l.ready, l.follow, l.taught, l.atDen].every((v) => typeof v === 'boolean'))
    ok(
      [l.prey, l.raid, l.hunts, l.total].every((v) => whole(v)) &&
        whole(l.meat, 0, 2) &&
        whole(l.shared, 0, 3)
    )
    ok(!l.taught || l.shared >= 1)
    ok(number(l.wind, -8, 8) && number(l.range, 0, 300) && number(l.reach, 0, 14) && number(l.alert, 0, 100))
    ok([l.scent, l.respite, l.chase, l.alarm].every((v) => number(v, 0, 10)))
    const prey = ['zebra', 'gnu', 'gazelle']
    ok(
      list(l.skills, 3) &&
        l.skills.every((v) => prey.includes(v)) &&
        new Set(l.skills).size === l.skills.length
    )
    ok(l.choice === '' || (prey.includes(l.choice) && l.shared >= 1 && !l.trial))
    ok(l.trial === '' || (prey.includes(l.trial) && l.taught && l.shared === 3))
    ok(list(l.memory, 20) && l.memory.every((t) => text(t)))
    ok(!l.raid || s.animals.some((a) => a.id === l.raid && a.kind === 'hyena'))
  }
  if (s.nest !== undefined) {
    const n = s.nest
    ok(
      !!n &&
        whole(n.witness, 1, s.seq) &&
        whole(n.gen, 1, s.generation) &&
        text(n.name, 22) &&
        whole(n.site, 0, s.sites.length - 1) &&
        number(n.progress, 0, 8)
    )
    ok(['invited', 'seek', 'fly', 'watch', 'wait', 'return', 'follow', 'done'].includes(n.phase))
    const past = ['wait', 'return', 'follow', 'done'].includes(n.phase)
    ok(
      past
        ? (n.chosen === 'watch' || n.chosen === 'fly') && whole(n.date!, 19000101, 99991231)
        : n.chosen === undefined && n.date === undefined
    )
    ok(
      n.phase === 'follow' || n.phase === 'done'
        ? whole(n.gift!, 0, s.sites.length - 1) &&
            s.sites[n.gift!].kind === (n.chosen === 'fly' ? 'grass' : 'pond')
        : n.gift === undefined
    )
    ok(n.phase === 'done' ? whole(n.finished!, n.gen, s.generation) : n.finished === undefined)
  }
  ok(validDelta(s))
  for (const a of s.animals) {
    ok(a.veteran === undefined || a.veteran === true)
    ok(a.exposure === undefined || (number(a.exposure, 0, 25) && (!a.exposure || !!a.wound)))
    ok(a.wound === undefined || number(a.wound, 0, 95))
    ok(a.scar === undefined || whole(a.scar, 0, 99))
    ok(a.grudge === undefined || whole(a.grudge, 1, s.seq))
  }
  const battle = s.battle
  if (battle !== undefined) {
    ok(battle && ['cover', 'flank'].includes(battle.mode) && whole(battle.wins) && whole(battle.rescues))
    ok(number(battle.rest, 0, 12) && number(battle.cooldown, 0, 2))
    ok(list(battle.tracks, 28))
    for (const t of battle.tracks)
      if (t.at === undefined && t.yaw === undefined) {
        t.at = 0
        t.yaw = 0
      }
    ok(
      battle.tracks.every(
        (t) =>
          point(t, 98) &&
          number(t.at, 0, s.t) &&
          number(t.yaw, -4, 4) &&
          ['lion', 'hyena', 'croc'].includes(t.kind) &&
          typeof t.wet === 'boolean' &&
          typeof t.loss === 'boolean' &&
          whole(t.generation, 1, s.generation) &&
          text(t.name, 40) &&
          (t.lane === undefined || (t.wet && !t.loss && whole(t.lane, 0, 4))) &&
          whole(t.site, 0, t.wet ? 11 : s.sites.length - 1) &&
          number(t.remaining, 0, 190)
      )
    )
    const w = battle.swing
    ok(
      w === undefined ||
        (w &&
          point(w.to, 99) &&
          number(w.left, 0, 0.43) &&
          w.wet === !!s.delta?.inside &&
          (w.wet ? whole(w.id, 0, 4) : s.animals.some((a) => a.id === w.id && a.role === 'hunter')))
    )
  }
  const jaws = s.delta?.jaws
  if (jaws !== undefined)
    ok(
      list(jaws, 5) &&
        jaws.length === 5 &&
        jaws.every(
          (j, i) =>
            point(j.at, 75) &&
            number(j.hp, 0, 100) &&
            number(j.gone, 0, 165) &&
            number(j.stun, 0, 5) &&
            (!j.gone || s.delta?.strike?.id !== i) &&
            (j.hp === 0) === j.gone > 0 &&
            (j.succession === undefined || whole(j.succession)) &&
            (j.victim === undefined || whole(j.victim, 1, s.seq))
        )
    )
  ok(validWork(s) && validTeam(s))
  ok(list(s.fires, 32) && s.fires.every((f) => point(f, 190) && number(f.r, 0, 5)))
  ok(s.waypoint === undefined || (point(s.waypoint) && text(s.waypoint.name)))
  ok(s.destination === undefined || point(s.destination))
  ok(s.voice === undefined || (Object.hasOwn(narration, s.voice.line) && number(s.voice.at)))
  ok(number(s.until) && [s.alert, s.prompt, s.feed, s.hint].every((t) => text(t)))
  ok(validLineage(s) && validRoad(s) && validProvisions(s))
  ensureLineage(s)
  s.effects = []
  if (s.eco && !s.eco.saga && s.generation >= 5) upgradeRotation(s)
  return s
}
export const PRIDE = fields.lion
export function familySave(raw: string, lion: boolean) {
  const s = parse(raw)
  ok(!!s.pride === lion)
  return s
}
export function read(mode: 'gnu' | 'lion' = 'gnu'): Savanna | undefined {
  const slot = fields[mode]
  try {
    const raw = watch(slot)
    if (raw !== null) {
      try {
        return familySave(raw, mode === 'lion')
      } catch {
        lock(slot)
      }
    }
    if (raw === null) return
    const prior = localStorage.getItem(slot + ':previous')
    if (prior !== null) return familySave(prior, mode === 'lion')
  } catch {}
}
export function storeRange(s: Savanna, replace = false) {
  try {
    const lion = !!s.pride,
      slot = lion ? PRIDE : RANGE
    const raw = JSON.stringify(s)
    familySave(raw, lion)
    const last = watch(slot)
    let mark = false
    if (last !== null) {
      try {
        const prev = JSON.parse(last)
        mark =
          prev.generation !== s.generation ||
          !!prev.delta?.inside !== !!s.delta?.inside ||
          (prev.status === 'playing' && s.status === 'ended') ||
          prev.animals?.filter((a: Animal) => a.role === 'young' || a.role === 'elder' || a.role === 'herd')
            .length >
            s.animals.filter((a) => a.role === 'young' || a.role === 'elder' || a.role === 'herd').length
      } catch {
        lock(slot)
        return false
      }
    }
    return writeSafe(slot, raw, (text) => familySave(text, lion), replace, mark)
  } catch {
    return false
  }
}
