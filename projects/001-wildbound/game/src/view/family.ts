import { reunionApproach, type Member } from '../core/flock'
import { clamp, mix, ease } from '../core/math'
import type { Run } from '../core/run'
import { Body, type Gesture } from './pool'
import { species } from '../data'
import type { Realm } from '../data/types'

export function memberScale(m: Member, world: Realm, leader = false, r?: Run) {
  const a = species[m.type]
  const growth = m.young && m.id === 1 && r?.story ? 0.842 + 0.171 * r.story.stage : 1
  return (
    a.size *
    (leader ? (a.id === 'sardine' ? 2.03 : 1.27) : m.young ? 0.69 * growth : 0.91 + m.variant * 0.16) *
    (world === 'sky' && !leader ? 0.72 : 1)
  )
}

const curve = (time: number, from: number, to: number) => ease(clamp((time - from) / (to - from), 0, 1))
function pulse(t: number, a: number, b: number, c: number, d: number) {
  return curve(t, a, b) * (1 - curve(t, c, d))
}

export interface Pose {
  x: number
  s: number
  y: number
  yaw: number
  phase: number
  pace: number
  bank: number
  pitch: number
  lift: number
  gesture?: Gesture
}

export function body(world: Realm, id: string) {
  if (world === 'sky') return Body.Bird
  if (world === 'ocean') return Body.Fish
  if (world === 'ancient') return Body.Reptile
  return id === 'elephant' ? Body.Elephant : id === 'hare' || id === 'fox' ? Body.Small : Body.Hoof
}

// Nose heights and reach vary a great deal even among the four starters
// of one world. Values are in local mesh units, before instance scaling.
const reach: Record<string, [adultRadius: number, youngRadius: number, bow: number]> = {
  gnu: [1.537, 1.383, 0.433],
  zebra: [1.545, 1.266, 0.603],
  gazelle: [1.6, 1.245, 0.654],
  elephant: [1.792, 1.911, 0.178],
  deer: [1.562, 1.254, 0.641],
  musk: [1.466, 1.403, 0.456],
  fox: [1.361, 1.236, 0.312],
  hare: [0.984, 0.846, 0.427],
  trike: [1.528, 1.568, 0.215],
  para: [1.758, 1.442, 0.48],
  anky: [1.531, 1.609, 0.108],
  galli: [1.758, 1.442, 0.48],
  crane: [2.134, 1.495, 0.045],
  goose: [1.265, 1.228, 0.043],
  swan: [1.836, 1.494, 0.053],
  swallow: [1.018, 0.984, 0.087],
  sardine: [1.22, 1.208, 0.012],
  dolphin: [1.573, 1.57, 0.016],
  whale: [1.478, 1.471, 0.012],
  sail: [2.106, 1.798, 0.011],
}

export function greeting(world: Realm, id: string, adult: number, small: number) {
  const [a, b, bow] = reach[id] ?? [1.42, 1.369, 0.279]
  const kind = body(world, id)
  const sea = kind === Body.Fish,
    sky = kind === Body.Bird
  const separation = a * adult + b * small
  return {
    kind,
    separation,
    bow,
    advance: (adult - small) * (sky ? 0.135 : sea ? 0.009 : kind === Body.Reptile ? 0.151 : 0.31),
    angle: sea ? 1.376 : sky ? 1.309 : 1.192,
    turn: sea ? 0.168 : sky ? 0.349 : 0.396,
    lift: sea ? -0.063 * adult : 0,
  }
}

export function greetingPose(
  pair: ReturnType<typeof greeting>,
  young: boolean,
  side: number,
  amount: number,
  stroke: number
): Gesture {
  const { kind, bow, turn } = pair
  return {
    body: kind,
    turn: (young ? side : -side) * (turn * amount + stroke * 0.028),
    nod: young
      ? (kind === Body.Fish ? 0.011 : kind === Body.Elephant ? 0.056 : 0.17) * amount + 0.017 * stroke
      : -(bow * amount + stroke * 0.017),
    fold: amount * 0.86,
  }
}

function rest(m: Member): Pose {
  return { x: m.x, s: m.s, y: m.y, yaw: m.yaw, pace: m.pace, phase: m.phase, bank: 0, pitch: 0, lift: 0 }
}

// Motion is sampled on the simulation clock. Pausing for a photograph does
// not advance a reply, a greeting or the last few steps of a homecoming.
export function travellingPose(r: Run, m: Member, motion: boolean, stray: boolean) {
  const p = rest(m)
  const leader = m === r.group[0],
    young = m.id === 1 && m.young
  const calf = r.group[1]?.id === 1 ? r.group[1] : r.stray?.id === 1 ? r.stray : undefined
  const sky = r.world.id === 'sky',
    sea = r.world.id === 'ocean'
  const gentle = motion ? 1 : 0.47
  const t = r.elapsed
  if (r.planes) {
    p.bank = -m.yaw * (sky ? 0.291 : 0.195)
    p.pitch = -r.flight * (sky ? 0.28 : 0.209)
    p.lift = (sky ? 0.16 : 0.11) * gentle
  }
  const alarm = Math.max(r.panic, r.bondState === 'alarm' ? 1 : 0)
  if (!leader && !young) {
    if (!stray && alarm > 0.04 && m.os > -5.6 && Math.abs(m.ox) > 0.86) {
      p.gesture = {
        body: body(r.world.id, m.type),
        turn: Math.sign(m.ox) * alarm * 0.31,
        nod: 0.116 * alarm,
        fold: 0.21 * alarm,
      }
    }
    return p
  }
  const c = 3.5 - r.callTime
  const cry = pulse(c, 0, 0.234, 0.44, 0.793) + 0.61 * pulse(c, 0.58, 0.817, 0.89, 1.184)
  const answer = pulse(c, 0.54, 0.821, 0.983, 1.392)
  const reunion = Math.max(r.reunionTime, r.careTime)
  const touch = calf && !stray ? reunionApproach(reunion) : 0
  const stroke = Math.sin((4 - reunion) * 6.34) * touch
  const trust = clamp(r.bond * 0.01, 0, 1)
  const locked = r.bondState === 'close' ? 1 : r.gather
  const glance = pulse((t + 1.4) % 6.9, 2.64, 3.17, 3.61, 4.309) * (0.21 + trust * 0.28)
  const sign = calf ? Math.sign(calf === r.stray ? calf.x - r.x : calf.ox) || -1 : -1
  const back = Math.max(
    calf ? glance : 0,
    cry * 0.87,
    locked * 0.34,
    alarm * 0.57,
    r.bondState === 'lost' ? 0.77 : 0
  )
  const kind = body(r.world.id, m.type)
  const bend = sea ? 0.272 : sky ? 0.91 : kind === Body.Hoof ? 1.244 : 0.692
  const sharp = motion ? 1 : 0.73
  const move = young ? answer : cry
  let turn = leader ? -sign * back * bend : sign * (answer * 0.677 + glance * 0.54 + 0.223 * locked)
  let nod = leader ? 0.283 * cry + 0.152 * alarm - 0.134 * locked : 0.29 * answer + locked * 0.16
  let fold = sky ? Math.max(0.19, move * 0.45) : move * 0.62
  if (touch > 0) {
    const bow = reach[m.type]?.[2] ?? 0.279
    turn = mix(turn, sign * (leader ? -0.794 : 0.616) + sign * 0.059 * stroke, touch)
    nod = mix(nod, leader ? -bow * 0.78 : 0.227, touch) + stroke * 0.04
    if (sky) fold = Math.max(fold, 0.787 * touch)
  }
  if (young && stray) {
    const seeking = Math.atan2(r.x - m.x, Math.max(0.754, r.s - m.s))
    p.yaw = seeking
    p.pace = 0.28
    turn = 0.085 * Math.sin(t * 5.68)
    nod = 0.164 + 0.13 * Math.sin(t * 5.64)
    fold = 0.35
  }
  if (r.planes) {
    const wave = leader ? cry : answer
    p.bank += sign * (leader ? 1 : -1) * (wave * 0.285 + touch * 0.243) * gentle
    p.pitch -= (move * 0.193 + (young ? 0.088 : -0.095) * touch) * gentle
    p.lift *= 1 - 0.74 * touch
    if (young) p.y += (answer * 0.34 + stroke * 0.072) * gentle
    if (sea) p.yaw += sign * (leader ? 1 : -1) * (touch * 0.326 + wave * 0.415) * gentle
  } else if (young) {
    const spring = pulse(4 - reunion, 0.16, 0.399, 0.414, 0.673)
    p.y += gentle * (answer * 0.128 + spring * 0.291)
  }
  // A negative fold is the call envelope. This leaves the four gesture
  // channels available on lower-capability devices without a second instance buffer.
  if (move > 0 && touch < 0.45 && !stray) fold = -move * sharp
  if (young && r.story && !stray) {
    const lesson = r.story.lesson
    const agency = curve(r.s / r.path.length, 0.28, 0.4) * (1 - touch)
    const watch = pulse((r.elapsed + 0.4) % 4.66, 0.12, 0.64, 1.35, 2.08) * agency
    const walk =
      lesson === 'guide'
        ? 0.93 * agency
        : lesson === 'guard'
          ? Math.max(watch, 0.94 * alarm, 0.8 * r.gather) * agency
          : 0
    // The pathfinder stretches forward and scans the horizon. A protector
    // angles outwards, rolls its shoulders and lowers its head to brace.
    const lead = r.group[0]
    const lateral = lesson === 'guard' ? 0.369 * walk : 0
    const front = lesson === 'guide' && (r.story.stage === 2 || r.story.navigating)
    const advance = walk * (front ? 2.53 * species[m.type].size : 1)
    p.x += sign * lateral * Math.cos(lead.yaw) + Math.sin(lead.yaw) * advance
    p.s += Math.cos(lead.yaw) * advance - sign * lateral * Math.sin(lead.yaw)
    if (lesson === 'guide') {
      p.y += r.planes ? 0.533 * walk : 0.104 * watch * gentle
      turn -= sign * watch * (sea ? 0.27 : 0.64)
      nod += 0.203 * watch
      fold -= 0.48 * watch
      if (r.planes) p.bank += 0.234 * sign * watch
    } else if (lesson === 'guard') {
      turn -= sign * 0.414 * walk
      nod -= 0.248 * walk
      p.yaw += 0.18 * walk * sign
      if (sky || sea) p.bank -= sign * walk * 0.362
      fold += 0.25 * walk
    }
  }
  if (leader && r.story) {
    if (r.story.source.lesson === 'guide' && r.story.navigating) {
      const route = r.path.rivers.find((f) => f.to > r.s)
      if (route) turn += clamp((r.x - route.lane) * 0.047, -0.51, 0.51)
      nod += 0.118
    }
    if (r.story.source.lesson === 'guard') nod -= 0.179 * Math.max(r.gather, alarm)
  }
  p.gesture = {
    body: kind,
    turn: turn * sharp,
    nod: nod * sharp,
    fold,
    stage: young ? r.story?.stage : undefined,
  }
  return p
}

export function homePose(r: Run, m: Member, time: number, motion: boolean) {
  const p = rest(m)
  const young = m.young && m.id === 1,
    leader = m === r.group[0]
  const child = r.group[1]?.id === 1 ? r.group[1] : undefined
  const world = r.world.id
  const sky = world === 'sky'
  const advance = curve(time, 0, 1.46)
  const slow = curve(time, 0.26, 1.636)
  p.phase += Math.min(time, 1.51) * 5.21 + time * 0.74
  p.pace = mix(m.pace, 0.052, slow)
  p.s += advance * 1.436
  p.yaw *= 1 - slow
  p.lift = r.planes && motion ? 0.125 : 0
  if (!young && !leader) {
    const side = Math.sign(m.ox) || 1
    // Keep the herd in the shot behind the pair, with a clear central lane.
    const room = curve(time, 0.1, 2.06) * curve(-m.os, 13, 2.3)
    const angle = clamp((r.x - m.x) * 0.071, -0.33, 0.33)
    p.x += side * room * (Math.abs(m.ox) < 1.5 ? 2.94 : 2.209) + angle * room
    p.s -= room * (Math.abs(m.ox) < 1.5 ? 3.318 : 2.174)
    p.yaw -= side * 0.343 * room
    return p
  }
  if (!child) {
    p.yaw = 0.835 * curve(time, 0.59, 2.9)
    p.gesture = {
      body: body(world, m.type),
      turn: 0.465 * curve(time, 1, 3),
      nod: 0.18 * curve(time, 1.9, 3.54),
      fold: 0.23,
    }
    return p
  }
  const side = Math.sign(child.x - r.x) || Math.sign(child.ox) || -1
  const pair = greeting(
    world,
    m.type,
    memberScale(r.group[0], world, true),
    memberScale(child, world, false, r)
  )
  if (r.story) {
    pair.bow *= 1.156 - 0.205 * r.story.stage
    if (world === 'ocean') pair.separation += 0.121 * r.story.stage * memberScale(child, world, false, r)
  }
  const meet = curve(time, 1.659, 3.221)
  const turn = curve(time, young ? 1.66 : 0.46, young ? 2.948 : 2.258)
  const approach = young ? curve(time, 0.361, 2.787) : advance
  const brush = motion ? Math.sin((time - 3.22) * 5.632) * meet : 0
  const space = pair.separation + (1 - meet) * 0.346 + 0.009 * brush
  const center = clamp(r.x, -10.73, 10.73)
  const anchor = r.s + 1.427
  const sign = young ? side : -side
  p.x = mix(m.x, center + sign * space * 0.5, approach)
  p.s = mix(m.s, anchor + (young ? pair.advance : 0), approach)
  p.y = mix(m.y, r.y + (young ? pair.lift : 0), approach)
  if (young) {
    const run = pulse(time, 0.176, 0.69, 1.772, 2.713)
    p.s -= 0.831 * run * (1 - turn)
    p.x += side * 0.696 * (1 - meet) * run
    p.phase = m.phase + Math.min(time, 2.66) * 7.716 + time * 0.765
    p.pace = mix(m.pace, 0.054, curve(time, 1.738, 2.681)) + 0.284 * run
    if (motion && !r.planes) p.y += 0.168 * pulse(time, 1.526, 1.827, 1.871, 2.148)
  }
  p.yaw = mix(m.yaw, -sign * pair.angle, turn)
  p.gesture = greetingPose(pair, young, side, meet, brush)
  if (young) p.gesture.stage = r.story?.stage
  p.gesture.turn += sign * 0.236 * turn * (1 - meet)
  if (r.planes) {
    p.bank = sign * (sky ? 0.293 : 0.411) * (1 - meet) * turn
    p.lift *= 1 - meet
    p.pitch = sign * 0.144 * turn * (1 - meet)
    if (motion) p.y += 0.107 * Math.sin(time * 2.152) * meet
  }
  return p
}
