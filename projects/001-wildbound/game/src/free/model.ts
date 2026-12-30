// World units are metres. North is negative Z. All clocks are simulation seconds.
export type Point = { x: number; z: number }
export type Kind =
  'gnu' | 'zebra' | 'elephant' | 'buffalo' | 'gazelle' | 'giraffe' | 'lion' | 'hyena' | 'croc' | 'egret'
export type Role = 'leader' | 'young' | 'herd' | 'wild' | 'hunter' | 'elder'
export type Behavior =
  | 'idle'
  | 'walk'
  | 'run'
  | 'graze'
  | 'drink'
  | 'rest'
  | 'nuzzle'
  | 'watch'
  | 'flee'
  | 'stalk'
  | 'warn'
  | 'pounce'
  | 'stun'
  | 'guard'
  | 'dig'
  | 'charge'
export interface Animal extends Point {
  veteran?: true
  wound?: number
  exposure?: number
  scar?: number
  grudge?: number
  id: number
  // Absent on calves already alive when a 1.5 family is resumed.
  memory?: {
    water: number
    grass: number[]
    defended: boolean
    spent: boolean
    visits: number[]
    last?: Point
    path: number
    lead: number
    quiet: number
  }
  duty?: 'graze' | 'watch'
  bundle?: true
  rescued?: boolean
  kind: Kind
  name: string
  role: Role
  yaw: number
  speed: number
  phase: number
  action: Behavior
  hp: number
  age: number
  bond: number
  target: number
  timer: number
  mood: number
  // yaw 0 faces north. age 0..1 adult at 1, hp and bond 0..100, timer counts down.
  aim: Point
  origin: Point
  cd: number
  trust: number
  group: number
}
export type SiteKind = 'pond' | 'grass' | 'grove' | 'den' | 'salt' | 'rock' | 'well' | 'ford'
export interface Site extends Point {
  id: number
  name: string
  kind: SiteKind
  r: number
  stock: number
  seen: boolean
  active: boolean
  // stock 0..100. active for developed den / excavated well / claimed salt or lookout.
}
export type EventKind =
  | 'splash'
  | 'heart'
  | 'dust'
  | 'hit'
  | 'call'
  | 'star'
  | 'shield'
  | 'birth'
  | 'grass'
  | 'shock'
  | 'warn'
  | 'down'
export interface Effect extends Point {
  kind: EventKind
  start: number
  life: number
}
export interface CameraState {
  mode: 'follow' | 'wide' | 'observe'
  yaw: number
  pitch: number
  zoom: number
  focus: number
}
export type Weather = 'sun' | 'drought' | 'rain' | 'fire'
export type Formation = 'trail' | 'guard' | 'forage'
export type Lesson = 'water' | 'courage' | 'grass'
export type Quarry = 'zebra' | 'gnu' | 'gazelle'
export interface PrideTeam {
  resumeWalk?: true
  auto?: boolean
  passed?: true
  helped?: boolean
  turn?: number
  combined?: boolean
  role: 'rest' | 'nurse' | 'guard' | 'drive'
  phase: 'idle' | 'stalk' | 'flush' | 'pounce' | 'return'
  target: number
  cargo: number
  prize: Quarry | ''
  // A successful independent hunt is credited only after rejoining the family.
  proof: Quarry | ''
  plan: 'flank' | 'solo'
  left: number
  cooldown: number
  support: number
  effort: number
  catches: number
  assists: number
}
export interface Pride {
  team?: PrideTeam
  serving?: true
  trial: Quarry | ''
  choice: Quarry | ''
  skills: Quarry[]
  sneak: boolean
  wind: number // yaw in radians, direction scent travels
  cover: boolean
  scent: number // pulse left (s.call = cooldown)
  prey: number // selected animal id, 0 if none
  alert: number // prey detection 0-100
  range: number // distance to selected animal, 0 when none
  reach: number // current pounce reach
  ready: boolean // pounce can catch the selected prey
  meat: number // portions carried
  hunts: number // successful hunts
  shared: number // meals shared this generation. 3 to grow up
  total: number // lifetime portions shared
  follow: boolean // cub comes hunting after first meal when summoned
  taught: boolean // accompanied a hunt
  atDen: boolean
  raid: number // lone hyena thief id, 0 when none
  respite: number
  chase: number
  alarm: number // nearby predators after using F
  memory: string[] // outcomes
}
export interface Basin {
  pond: number
  pressure: number
  burn: number
  wet: number
}
export interface Ecology {
  basins: Basin[]
  season: number
  front: number
  // Unlike the day log these entries survive several seasons and a change of leader.
  chronicle: string[]
  chase?: {
    round: number
    score: number
    phase: 'circle' | 'mark' | 'rush'
    left: number
    aim: Point
    yaw: number
  }
  dodge?: 'ready' | 'spent'
  born: number
  story: 'spring' | 'elephant' | 'passage' | 'seeds' | import('./sagaBook').Tale
  past?: {
    calmed: boolean
    ford: number
    vow?: 'land' | 'kin'
    clan?: 'watch' | 'trail'
    reunion?: 'spring' | 'kin'
  }
  saga?: import('./sagaBook').Saga
  rush?: import('./stampede').Rush
  step: number
  target: number
  route: number[]
  trips: number[]
  outing: number
  escort: number
  mother: number
  work: number
  stock: number
  shield: boolean
  warned: boolean
  enemy: number
  threat: number
  trust: number
  timer: number
  sheltered: boolean
  firePassed: boolean
  walked: number
  last?: Point
  stops: number[]
  springs: number[]
  nursery: number[]
  refuge: number[]
  friends: number
  crossings: number
  rescued: number
  started: number
  weather: Weather
}
export interface Savanna {
  battle?: import('./combat').Battle
  road?: import('./road').Road
  provisions?: import('./provisions').Provisions
  lineage?: import('./lineage').Lineage
  eco?: Ecology
  pride?: Pride
  version: 1
  seed: number
  seq: number
  t: number
  day: number
  sun: number
  weather: Weather
  weatherLeft: number
  // sun: 0..1, 0 sunrise, .28 noon, .68 sunset, .85 night; weatherLeft seconds.
  animals: Animal[]
  sites: Site[]
  effects: Effect[]
  fires: (Point & { r: number })[]
  // animals[0] always player, role leader; id is stable. No forced forward movement.
  water: number
  food: number
  stamina: number
  formation: Formation
  charge: number
  call: number
  care: number
  // meters 0..100; charge/call/care are remaining cooldown seconds
  home: number
  level: number
  hay: number
  salt: number
  generation: number
  births: number
  crown: number
  peak: number
  // home: site id or -1. hay and salt are inventory counts.
  lesson: Lesson
  legacy: Lesson[]
  defended: number
  recruited: number
  drinks: number
  meals: number
  dug: boolean
  status: 'playing' | 'victory' | 'ended'
  reason: string
  won: boolean
  log: { day: number; text: string }[]
  destination?: Point
  voice?: { line: import('../data/narration').Line; at: number }
  delta?: import('./river').Delta
  nest?: import('./nest').Nest
  waypoint?: Point & { name: string }
  feed: string
  until: number
  hint: string
  prompt: string
  alert: string
  // prompt for E, alert overrides hint, feed is transient
  enemy: number
  protected: boolean
  hidden: boolean
  family: string[]
  danger: number
  nextBirth: number
  seen: string[]
}
export type FreePanel =
  'world' | 'river' | '' | 'pause' | 'map' | 'herd' | 'help' | 'log' | 'victory' | 'ended' | 'reset'
export const LIMIT = 96
export const DAY = 150
export const riverX = (z: number) => 38 + 6 * Math.sin(z * 0.051) + 3 * Math.sin(z * 0.093)
export const riverHalf = (z: number) => 5.8 + 1.2 * Math.cos(z * 0.12)
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
export const member = (a: Animal) =>
  a.role === 'leader' || a.role === 'young' || a.role === 'herd' || a.role === 'elder'
export const herd = (s: Savanna) => s.animals.filter(member)
export const child = (s: Savanna) => s.animals.find((a) => a.role === 'young')
export const lessons = { water: '识水', courage: '护群', grass: '寻草' }
export const formations = { trail: '跟随', guard: '围护', forage: '分头觅食' }
export const climates = { sun: '晴朗', rain: '长雨', drought: '干旱', fire: '山火' }
