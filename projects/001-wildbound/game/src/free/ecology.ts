import { dist, riverX, type Animal, type Point, type Savanna, type Site } from './model'
import { addLog, approach, meter, nearest, onSite, radial } from './range'

const ponds = [0, 9, 15, 29]
const initialMoisture = [72, 80, 60, 87]
const leaveAt = 50

// A missing ecology is an intact 1.6 game. Do not change its wildlife clock
// or retrofit the population of a world the player has already explored.
export function seedEcology(s: Savanna) {
  const e = s.eco
  if (!e) return
  e.season = 1
  e.front = ponds[0]
  e.basins = ponds.map((pond, i) => ({ pond, wet: initialMoisture[i], pressure: 0, burn: 0 }))
}

export function basin(s: Savanna, p: Point) {
  const e = s.eco
  if (!e) return
  let best = e.basins[0],
    distance = Infinity
  for (const b of e.basins) {
    const q = s.sites[b.pond]
    const delta = (q.x - p.x) ** 2 + (q.z - p.z) ** 2
    if (delta < distance) {
      distance = delta
      best = b
    }
  }
  return best
}

export function impact(s: Savanna, at: Point, type: 'hunt' | 'graze' | 'drink') {
  const b = basin(s, at)
  if (!b) return
  const previous = b.pressure
  b.pressure = meter(previous + (type === 'hunt' ? 24 : type === 'graze' ? 8 : 3))
  if (previous < leaveAt && b.pressure >= leaveAt)
    addLog(s, s.sites[b.pond].name + '附近的野群开始迁出。让这里休养一阵，等水草恢复。')
}

const dry = (s: Savanna) => s.weather === 'drought' || s.weather === 'fire'

export function ecology(s: Savanna, dt: number) {
  const e = s.eco
  if (!e) return
  const rain = s.weather === 'rain',
    drought = dry(s)
  // A save halfway through a storm keeps its centre and season.
  if (rain && e.weather !== 'rain') {
    e.season++
    e.front = ponds[(ponds.indexOf(e.front) + 1) % ponds.length]
    addLog(s, '第 ' + e.season + ' 个雨季，雨云在' + s.sites[e.front].name + '上空聚拢。')
  }
  for (const b of e.basins) {
    const central = e.front === b.pond
    const soil = rain ? (central ? 2.35 : 1.28) : drought ? (s.weather === 'fire' ? -0.78 : -0.57) : -0.054
    b.wet = meter(b.wet + soil * dt)
    b.pressure = meter(b.pressure - dt * (rain ? 0.59 : 0.23) * (e.past?.vow === 'land' ? 1.35 : 1))
    b.burn = Math.max(0, b.burn - dt * (rain ? 1.5 : 1))
    const pond = s.sites[b.pond]
    // Bigger, deeper pools retain some water even if two adjoining ones dry up.
    const evaporation = 1.53 - (pond.r - 8) * 0.114 - (central ? 0.18 : 0)
    const seepage = pond.id === 29 && pond.stock < 18
    const runoff = rain
      ? central
        ? 3.5
        : 1.61 + b.wet * 0.006
      : drought
        ? seepage
          ? (10 - pond.stock) * 0.14
          : -evaporation
        : 0.08 + b.wet * 0.003
    pond.stock = meter(pond.stock + runoff * dt)
  }
  for (const d of s.sites) {
    if (d.kind !== 'grass') continue
    const b = basin(s, d)!
    if (s.fires.some((f) => f.r > 0.1 && onSite(f, d))) {
      if (!b.burn) b.wet = meter(b.wet - 7)
      b.burn = 45
      d.stock = 0
      continue
    }
    const growth = rain
      ? (b.pond === e.front ? 3.35 : 1.62) + b.wet * 0.006
      : drought
        ? (b.wet - 47) * 0.009
        : 0.24 + b.wet * 0.008
    const recovery = (1 - b.pressure * 0.007) * (b.burn > 0 ? 0.32 : 1) * (e.nursery.includes(d.id) ? 1.6 : 1)
    d.stock = meter(d.stock + dt * (growth > 0 ? growth * recovery : growth))
  }
}

const source = (d: Site) => d.kind === 'pond' || (d.kind === 'well' && d.active)
// Leave roughly one portion for a passing family. A few tenths of regrowth
// must not make an entire herd return for another meal.
const forage = (d: Site) => (d.kind === 'grass' ? d.stock >= 28 : source(d) && d.stock >= 12)

export function canRepopulate(s: Savanna, at: Point) {
  const b = basin(s, at)
  if (!b) return true
  if (s.t < 30 || s.weather === 'fire' || b.pressure >= 38 || b.burn > 0 || b.wet < 25) return false
  let grass = false,
    water = false
  for (const d of s.sites) {
    if (basin(s, d) !== b) continue
    if (d.kind === 'grass' && d.stock >= 32) grass = true
    if (source(d) && d.stock >= 16) water = true
  }
  return grass && water
}

// The map reads the actual waypoints of walking herds. Animals being chased,
// waiting at a spring, or accompanying the player are not counted as arrivals.
export function migrationTarget(s: Savanna, a: Animal): Site | undefined {
  if (
    !s.eco ||
    s.t < 30 ||
    a.role !== 'wild' ||
    a.id === s.eco.escort ||
    a.id === s.eco.mother ||
    a.kind === 'egret' ||
    a.action !== 'walk'
  )
    return
  return nearest(
    a.aim,
    s.sites,
    (d) => (source(d) || d.kind === 'grass' || d.kind === 'ford') && onSite(a.aim, d)
  )
}

function pasture(s: Savanna, a: Animal) {
  // Members of one herd seek water on the same schedule. A dry spell lengthens
  // the part of the journey spent looking for water. Never chase an empty pool.
  const drought = dry(s)
  const thirsty = (s.t + a.group * 13) % 58 < (drought ? 34 : 19)
  const side = a.x > riverX(a.z)
  const e = s.eco!
  const home = basin(s, a.origin)!
  const returnHome = home.pressure < 30 && !home.burn && !drought
  let best: Site | undefined,
    score = -Infinity
  for (const d of s.sites) {
    if (!forage(d) || s.fires.some((f) => f.r > 0.1 && dist(f, d) < d.r + f.r)) continue
    const b = basin(s, d)!,
      water = source(d)
    const preference = water === thirsty ? 38 : 0
    const protectedSite = e.nursery.includes(d.id) || e.springs.includes(d.id)
    const spring = d.kind === 'well' && drought ? 15 : 0
    const quality = Math.min(70, d.stock) * 0.38 + b.wet * 0.15 + (protectedSite ? 12 : 0)
    const risk = b.pressure * 0.42 + (b.pressure >= leaveAt ? 75 : 0) + (b.burn > 0 ? 14 : 0)
    const haven =
      d.kind === 'grass' &&
      s.battle?.tracks.some((t) => !t.wet && t.remaining > 15 && t.kind !== 'croc' && dist(d, t) < 28)
    const familiar = (returnHome && b === home ? 16 : 0) + (haven ? 32 : 0)
    const east = d.x > riverX(d.z)
    const crossing = east !== side ? (familiar ? 8 : 39) : 0
    let crowd = 0
    for (const other of s.animals) {
      if (
        other.role === 'wild' &&
        other.kind !== 'egret' &&
        other.group !== a.group &&
        (other.x - d.x) ** 2 + (other.z - d.z) ** 2 < (d.r + 3) ** 2
      )
        crowd++
    }
    const competition = Math.max(0, crowd - 3) * 2.8
    const rank =
      preference +
      spring +
      quality +
      familiar -
      risk -
      crossing -
      competition -
      dist(a, d) * 0.62 -
      dist(a.origin, d) * (returnHome ? 0.61 : 0.14)
    if (rank > score) {
      best = d
      score = rank
    }
  }
  return best
}

function nextStop(s: Savanna, a: Animal, d: Site) {
  const east = d.x > riverX(d.z)
  const fromEast = a.x > riverX(a.z)
  if (fromEast !== east) {
    const ford = nearest(a, s.sites, (q) => q.kind === 'ford')
    if (ford) {
      if (!onSite(a, ford)) return { x: ford.x, z: ford.z }
      return { x: ford.x + (east ? 7 : -7), z: ford.z }
    }
  }
  const phase = a.id * 2.39996 + Math.floor(s.t / 8) * 0.41
  return radial(d, phase, d.r * (0.36 + 0.11 * (a.id % 5)))
}

// Select an itinerary only at a decision point. Keep the waypoint and bout
// timer on the animal so a reloaded herd continues along the same route.
export function migrate(s: Savanna, a: Animal, dt: number) {
  if (a.timer <= 0) {
    const d = pasture(s, a)
    if (!d) {
      a.action = 'watch'
      a.timer = 2
    } else if (onSite(a, d, 0.2)) {
      const grass = d.kind === 'grass'
      a.action = grass ? 'graze' : 'drink'
      a.timer = 3.8 + (a.id % 5) * 0.6
      const bulk = a.kind === 'elephant' || a.kind === 'buffalo' ? 1.5 : 1
      const take = Math.min(d.stock - (grass ? 24 : 8), (grass ? 2.4 : 2) * bulk)
      d.stock -= take
      const b = basin(s, d)!
      b.pressure = meter(b.pressure + take * 0.095)
    } else {
      a.action = 'walk'
      a.aim = nextStop(s, a, d)
      a.timer = 5 + (a.group % 3)
    }
  }
  if (a.action === 'walk') {
    approach(a, a.aim, a.kind === 'gazelle' ? 2.15 : a.kind === 'elephant' ? 1.55 : 1.87, dt)
    if (dist(a, a.aim) < 0.48) a.timer = 0
  } else a.speed = 0
}
