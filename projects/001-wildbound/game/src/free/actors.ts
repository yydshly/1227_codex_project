import type { PerspectiveCamera, ShaderMaterial } from 'three'
import { clamp, damp, ease } from '../core/math'
import { animate, Body, type PoolSet } from '../view/pool'
import { dist, facing, member, type Animal, type Kind, type Savanna } from './model'
import { sizeOf } from './camera'
import { ensureCatch, ensureLion } from './prideArt'
import { Sightline } from './actorsSight'
import { Runners } from './stampedeArt'
import { FamilyVisit } from './sagaArt'
import { CrossingHerd } from './tacticsArt'
import { Fledgling } from './nestArt'
import { RoadCast } from './roadArt'
import { FieldCast } from './taleArt'
import { visitor as fallenBody } from './sagaArt'
import { DeltaCast } from './deltaArt'
import { ensureForage, familyScene, type FamilyScene } from './teamArt'
import type { Landscape } from './terrain'

// Local shader extension: both the animal and its shadow breathe, kneel
// and shift their weight in the same pose. Existing journey rigs stay intact.
const posture =
  animate
    .replace('shut+.515*settle', 'shut+(shape==7.?.5*smoothstep(1.83,2.,settle):.515*settle)')
    .replace('vec3 root=shape==6.?', 'vec3 root=shape==7.?vec3(0.,.864,.54):shape==6.?')
    .replace('flex=shape==6.?', 'flex=shape==7.?smoothstep(.53,.932,p.z):shape==6.?')
    .replace(
      'if(flex>0.){',
      `
  float browse=smoothstep(.48,1.22,-gesture.y);
  if(part==0.&&browse>.0){
    // Lift the crest of a bent neck progressively, from shoulder to ears.
    float arch=smoothstep(.91,1.65,p.y)*smoothstep(.27,.85,p.z);
    flex=mix(flex,max(arch,flex),browse);
  }
  if(flex>0.){`
    ) +
  `
  float rest=smoothstep(1.,2.,gesture.z);
  float breath=sin(2.11*clock+phase*.73)*(.014+.016*rest);
  if(part==0.){
    float chest=(1.-smoothstep(.1,.79,abs(position.z)))*smoothstep(.45,.97,p.y);
    p.x+=breath*chest*p.x;
    p.y+=breath*chest*.54;
  }
  if(shape==7.){
    // A cat stalks on bent elbows with its eyes open and head level.
    // On take-off, the forepaws reach forward before the hind legs extend.
    float crouch=smoothstep(.34,1.65,gesture.z);
    float lying=smoothstep(1.73,2.,gesture.z);
    float fore=step(part,2.5);
    bool leg=part>.5&&part<4.5;
    float weight=leg?smoothstep(.06,.77,position.y):1.;
    if(leg){
      float knee=sin(3.14159*smoothstep(.081,.844,position.y));
      p.z+=crouch*knee*mix(.222,-.184,fore);
      p.z+=(1.-weight)*(fore-.5)*(.44*lying+1.123*air+.477*fore*air);
      p.x+=sign(p.x)*(.087*air+.039*crouch)*(1.-weight);
    }
    float arch=(1.-smoothstep(0.,.77,abs(position.z)));
    p.y-=weight*crouch*(.219+.118*smoothstep(-.51,.78,position.z)+.118*lying);
    p.y+=weight*arch*.058*sin(phase+.61)*running;
    if(part==6.){
      float curl=smoothstep(.11,1.18,length(position-pin));
      p.y+=curl*(.142*crouch+.302*air+.23*running);
      p.z+=curl*.191*lying;
    }
  }else if(rest>0.){
    float knee=part>.5&&part<4.5?1.-smoothstep(.18,.94,position.y):0.;
    if(knee>0.){
      float shank=smoothstep(.06,.39,position.y)*(1.-smoothstep(.41,.651,position.y));
      p.z+=rest*shank*mix(.38,-.39,step(2.5,part));
      p.x+=rest*shank*.059*sign(p.x);
      p.z+=knee*rest*mix(-.39,.39,step(2.5,part));
    }
    float bend=min(max(0.,p.y*.84),shape==2.?.39:shape==6.?.312:.57);
    p.y-=rest*bend;
  }
  if(part==6.)p.x+=.122*sin(clock*2.579+phase)*length(position-pin)*(1.-force);
  if(part==8.){
    float reach=smoothstep(.19,1.21,length(position-pin));
    p.y+=reach*(.12+.17*sin(phase+clock*.833)+voice*.78);
    p.z+=reach*(.089+.216*cos(phase+clock*1.27)+.19*voice);
  }
  if(part==5.){
    float ear=smoothstep(.14,.27,abs(position.x-pin.x))*smoothstep(-.1,.196,position.y-pin.y);
    float twitch=sin(clock*13.+phase)*smoothstep(.78,.983,sin(clock*2.41+phase+sign(p.x)));
    p.z+=ear*(.055*twitch+.031*sin(clock*2.+phase));
  }`
const browse: Record<Kind, number> = {
  gnu: 0.98,
  zebra: 1.22,
  buffalo: 0.918,
  gazelle: 1.24,
  giraffe: 0.282,
  elephant: 0.079,
  lion: 0.701,
  hyena: 0.716,
  croc: 0.074,
  egret: 0.447,
}
const strength = (x: number) => ease(clamp(x, 0, 1))
const delta = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

class Motion {
  time = -1
  bow = 0
  glance = 0
  fold = 0
  air = 0
  bank = 0
  pitch = 0
  previousPhase = 0
  stride = 0
  pace = 0
  yaw = 0
  lock = 0
  action: Animal['action'] = 'idle'
  actionTime = 0
  lod = false
  covered = 0
}

export class Actors {
  private motions = new WeakMap<Animal, Motion>()
  private delta = new DeltaCast()
  private bodies = new WeakMap<import('./combat').Fallen, Animal>()
  private family?: FamilyScene
  private runners?: Runners
  private visit?: FamilyVisit
  private visitors?: FieldCast
  private crossing?: CrossingHerd
  private birds = new Fledgling()
  private roadside?: RoadCast
  private sight: Sightline
  constructor(
    private p: PoolSet,
    private land: Landscape,
    shadow: ShaderMaterial
  ) {
    this.sight = new Sightline(p)
    for (const m of [p.animalMat as ShaderMaterial, shadow]) {
      m.vertexShader = m.vertexShader.replace(animate, posture)
    }
    // A negative tint marks a scent trace. The warm rim preserves the
    // markings of the selected animal in moonlight and in long grass.
    const material = p.animalMat as ShaderMaterial
    material.vertexShader = material.vertexShader.replace(
      'paint*=cycle.z*mix(under,1.,sea);',
      `paint*=abs(cycle.z)*mix(under,1.,sea);
      if(cycle.z<0.)paint+=vec3(1.,.54,.119)*(.112+1.614*rim);
      if(shape==7.&&elder>0.){
        float pale=smoothstep(.82,1.353,position.z)*.64+smoothstep(.78,1.13,position.y)*.154;
        paint=mix(paint,vec3(.57,.497,.449)*(.33+lam),elder*pale);
      }`
    )
  }
  private draw(
    a: Animal,
    s: Savanna,
    cam: PerspectiveCamera,
    focus: Animal,
    motion: boolean,
    tracing: number,
    answer = false,
    opacity = 1
  ) {
    const { x, z, kind, role, action } = a
    const { p, land } = this
    const dx = x - cam.position.x,
      dz = z - cam.position.z
    const d2 = dx * dx + dz * dz
    const escort = kind === 'elephant' && !!s.eco?.escort && a.id === s.eco.escort
    const core = role === 'leader' || role === 'young' || a === focus || escort
    if (!core && d2 > (p.compact ? 5476 : 14400)) return
    const shadow = d2 < 2025
    const pride = kind === 'lion' && member(a) ? s.pride : undefined
    const huntress = pride && role === 'leader'
    const hunter = role === 'hunter',
      bird = kind === 'egret',
      croc = kind === 'croc',
      cat = hunter && !croc
    const chick = bird && a.id <= -411 && a.id >= -413
    const size = sizeOf(a) * (chick ? a.age : 1)
    const h = land.height(x, z)
    const height =
      ((a as import('./crossArt').Guest).lift ?? 0) +
      (s.delta?.inside
        ? Math.max(h, s.delta.flood - (croc ? 0.15 : bird ? 0 : size * 0.59))
        : h + (croc && land.water(x, z) !== undefined ? Math.max(0.012, -h - 0.138) : 0))
    const camHeight = cam.position.y - height
    if (!core && !bird && d2 < 2.8 * size * size && camHeight < 2.42 * size) return
    let v = this.motions.get(a)
    if (!v) {
      v = new Motion()
      this.motions.set(a, v)
    }
    const elapsed = s.t - v.time
    const cut = v.time < 0 || elapsed < 0 || elapsed > 0.68
    const dt = cut ? 6 : elapsed
    v.time = s.t
    if (cut || action !== v.action) {
      v.action = action
      v.actionTime = s.t
    }
    const age = s.t - v.actionTime
    const t = motion ? s.t : 0,
      seed = a.id * 1.629
    const phase = t * 1.46 + seed
    const speed = clamp(a.speed / size, 0, 13)
    const pace = bird ? 0.695 : Math.min(1.477, 0.193 * speed + 0.152 * strength(speed / 0.5))
    v.pace = damp(v.pace, pace, 15, dt)
    // Unwrap the simulation's 2π gait. Tails and ears use slower harmonics
    // and would otherwise jump on every step cycle.
    if (cut) v.stride = a.phase
    else if (motion || speed > 0.1) {
      const step = (a.phase - v.previousPhase + Math.PI * 2) % (Math.PI * 2)
      v.stride += step + dt * (bird ? 5.56 : -0.58) * (1 - strength(speed / 0.82))
    }
    v.previousPhase = a.phase
    const stride = v.stride
    const tired = action === 'rest' || action === 'stun'
    const eat = action === 'graze' || action === 'drink'
    const stalk = action === 'stalk',
      warn = action === 'warn',
      jump = action === 'pounce'
    const child = role === 'young'
    const family = pride && a.id > 0 ? this.family : undefined
    const senior = family?.elder === a
    const bringsMeal = child && family?.carrier
    const quarry = child ? family?.quarry : senior ? family?.drive : undefined
    const feeds = family?.feeder === a
    const eating = eat && !(pride && child && speed > 0.42)
    const grazing = eating || action === 'dig'
    const reunion = s.eco?.story === 'elephant' && s.eco.step >= 3 && kind === 'elephant'
    const companion =
      reunion && (escort || a.id === s.eco?.mother)
        ? s.animals.find((b) => b.id === (escort ? s.eco?.mother : s.eco?.escort))
        : undefined
    const restingParent =
      s.eco?.story === 'elder' && child && action === 'nuzzle'
        ? s.animals.find(
            (b) => b.role === 'elder' && (b.action === 'rest' || b.action === 'nuzzle') && dist(a, b) < 3.4
          )
        : undefined
    const nearby =
      restingParent ??
      (role === 'elder' && action === 'nuzzle' ? s.animals[0] : undefined) ??
      companion ??
      (child ? family?.feeder : feeds ? family?.cub : undefined) ??
      (child || escort
        ? s.animals[0]
        : s.animals.find((b) => b.role === 'young' && (huntress || dist(a, b) < 4)))
    const affection =
      action === 'nuzzle' || (nearby?.action === 'nuzzle' && dist(nearby, a) < 3.25 && !(pride && eat))
    const alert = action === 'watch' || action === 'guard'
    const guarding = action === 'guard'
    const resting = tired || a.hp <= 0
    const dash = action === 'charge'
    const running = action === 'run' || action === 'flee' || dash
    // Value seven is reserved by this scene's shader; values 1–6 are
    // shared Body poses. Instance age remains in the higher bits.
    const gesture = pride
      ? (7 as Body)
      : bird
        ? Body.Bird
        : kind === 'elephant'
          ? Body.Elephant
          : croc
            ? Body.Reptile
            : cat
              ? Body.Small
              : Body.Hoof
    const call =
      answer ||
      (member(a) &&
        s.effects.some(
          (f) =>
            f.kind === 'call' &&
            s.t - f.start > dist(a, f) * 0.053 &&
            s.t - f.start < 0.74 + dist(a, f) * 0.053
        ))
    const aimAt =
      quarry ??
      (affection || (pride && child && eat)
        ? nearby
        : alert
          ? s.animals.find((b) => b.id === s.enemy)
          : huntress && stalk
            ? s.animals.find((b) => b.id === pride.prey)
            : undefined)
    const turn = aimAt ? delta(facing(a, aimAt) - a.yaw) : 0
    const attentive = motion ? strength(0.59 + 0.748 * Math.sin(phase * 0.397)) : 0
    const scan = motion ? 0.394 * attentive * Math.sin(phase * 0.793) : 0
    const lookAt = nearby && dist(a, nearby) < 3.7 && !running && !hunter
    const brief = lookAt ? clamp(delta(facing(a, nearby) - a.yaw), -1, 1) * attentive * 0.706 : 0
    let glance = lookAt ? brief : scan
    let tilt = 0,
      bank = 0,
      air = 0,
      voice = 0
    let yaw = 0,
      fold = 0.017
    let nod = 0.035 * Math.sin(phase) + 0.026 * Math.cos(phase * 0.784)
    if (bird) {
      air = 0.041 * Math.sin(phase * 2.272)
      fold = 0.327 + 0.292 * Math.sin(phase * 0.319)
      bank = 0.147 * Math.cos(phase * 0.453)
      glance = scan * 0.32
    } else if (resting) {
      fold = 2
      nod = action === 'stun' ? -0.381 : -0.24
      glance = action === 'stun' ? 0.33 * Math.sin(age * 14) : 0.446 * Math.sin(phase * 0.58)
      bank = action === 'stun' ? 0.082 * Math.sin(13 * age) : 0
    } else if (affection) {
      const lean = child || escort ? 0.331 : -0.527
      glance = clamp(turn * 0.67, -0.913, 0.913) + 0.042 * Math.cos(phase * 2.74)
      yaw = clamp(turn * 0.52, -0.68, 0.68)
      nod = lean + 0.063 * Math.sin(phase * 2.177)
      fold = 0.654 + 0.207 * Math.cos(phase * 2.1)
      if (pride && nearby) {
        yaw = clamp(turn * 0.832, -2.45, 2.45)
        glance = turn - yaw
        nod = child ? 0.174 : -0.497 + 0.12 * Math.cos(age * 4.31)
        fold = child ? 0.29 : 1.06
      } else if (companion) {
        yaw = clamp(turn * 0.93, -2.88, 2.88)
        glance = turn - yaw
        nod = (escort ? 0.249 : -0.264) + 0.074 * Math.cos(age * 3.82)
      }
    } else if (grazing) {
      const dip = Math.sin(phase * 2.52)
      nod = -browse[kind] * (0.953 + 0.044 * dip)
      if (child) nod *= 0.894
      if (kind === 'giraffe' && action === 'drink') nod = -1.73
      glance = (action === 'drink' ? 0.081 : 0.187) * Math.sin(phase * 0.799)
      fold = 0.187
      if (pride) {
        nod = (child ? -0.73 : -0.784) + 0.064 * dip
        fold = 1.429
        if (child && nearby) yaw = turn
      }
      if (action === 'dig') {
        nod *= 0.548 + 0.46 * Math.cos(phase * 4.127)
        tilt = 0.061 * Math.sin(phase * 4.127)
      }
    } else if (warn || stalk || jump) {
      if (warn || !v.lock) v.lock = dist(a, a.aim)
      const reach = Math.max(1, v.lock)
      const u = clamp(pride && jump ? 1 - a.timer / (child ? 0.56 : 0.42) : 1 - dist(a, a.aim) / reach, 0, 1)
      const leap = 4 * u * (1 - u)
      nod = warn ? -0.179 + 0.047 * Math.cos(phase * 6) : jump ? 0.151 : -0.121
      fold = warn ? 1.63 : jump ? 0.015 : 1.368
      voice = jump ? 0.97 : 0
      glance = clamp(delta(facing(a, a.aim) - a.yaw), -0.59, 0.59)
      if (stalk) glance *= 0.17
      if (huntress && stalk) {
        glance = clamp(turn, -0.625, 0.625) + (pride.ready ? 0 : brief * 0.221)
        nod = -0.05 + 0.018 * Math.sin(phase * 1.285)
        fold = pride.ready ? 1.67 : 1.463
      }
      if (jump) {
        air = leap
        tilt = (u - 0.5) * leap * 0.89
      }
    } else if (alert) {
      glance = aimAt ? clamp(turn * 0.726, -0.87, 0.87) : 0.423 * Math.sin(phase * 0.951)
      yaw = clamp(turn * 0.329, -0.341, 0.341)
      nod = guarding ? -0.291 : 0.213 + 0.052 * Math.sin(phase * 2.842)
      if (pride && guarding) {
        voice = 0.976
        nod = 0.274 + 0.088 * Math.sin(age * 12)
      }
    } else if (running) {
      nod = dash ? -0.368 : -0.043
      tilt = dash ? 0.061 : 0
      voice = dash ? 0.783 : 0
      glance = scan * 0.104
    } else if (speed > 0.18) glance *= 0.39
    // In a coordinated hunt the lionesses do not keep their eyes locked
    // on their own path. A flanker runs across the herd's line of travel.
    if (quarry && !resting) {
      const flank = senior || family?.team.plan === 'flank'
      const closing = strength(1 - dist(a, quarry) / 10)
      glance = clamp(turn, -0.631, 0.631) * (flank ? 0.89 : 0.67)
      if (stalk) {
        nod = -0.077 - 0.046 * closing + 0.016 * Math.cos(phase * 2)
        fold = 1.43 + 0.223 * closing
      } else if (running) {
        bank = clamp(turn * 0.117, -0.107, 0.107) * strength(speed / 5)
        tilt = 0.041 * strength(speed / 6)
        nod = -0.08 + 0.039 * Math.cos(phase * 2.77)
      } else if (guarding) {
        voice = 0.61
        nod = 0.164 + 0.08 * Math.sin(age * 11)
      } else if (jump) {
        glance *= 0.21
        nod = 0.073 + 0.083 * air
      }
    }
    if (bringsMeal && !resting) {
      nod = 0.096 + 0.027 * Math.cos(phase * 2.23)
      glance *= 0.29
      voice = 0
    }
    if (senior && family.team.role === 'guard' && alert && !quarry && !aimAt) {
      glance = 0.582 * Math.sin(phase * 0.727)
      nod = 0.194 + 0.034 * Math.cos(phase)
      voice = 0
    }
    if (!pride && a.duty === 'watch' && guarding) {
      nod = 0.221 + 0.047 * Math.cos(phase * 3.31)
      glance *= 0.34
      fold = 0.084
    }
    if (feeds && affection && nearby && dist(a, nearby) < 3.3) {
      // If a nearly grown cub is standing chest to chest, the adult
      // turns aside to nuzzle its cheek, leaving room for the cub to eat.
      const close = strength((1.28 * (size + sizeOf(nearby)) - dist(a, nearby)) / 0.94)
      yaw += 0.81 * close
      nod += 0.187 * close - 0.109 * strength(0.5 + 0.5 * Math.sin(age * 5.2))
      glance += 0.052 * Math.cos(phase * 2.11)
    }
    if (child && family?.feeder && eating) {
      const close = strength((1.28 * (size + sizeOf(family.feeder)) - dist(a, family.feeder)) / 0.94)
      yaw += 0.449 * close
      nod += 0.051 * Math.sin(age * 12.72)
      tilt += 0.014 * Math.sin(age * 6.36)
    }
    if (pride && action === 'idle' && lookAt) {
      yaw = brief * 0.367
      nod += attentive * (child ? 0.176 : -0.175)
    }
    if (companion && (affection || grazing)) {
      // A calf already alongside its mother turns cheek to cheek. Leave
      // enough space between their trunks if they met on a narrow path.
      const gap = dist(a, companion)
      yaw += 1.242 * strength((3.94 - gap) / 2.33)
      if (grazing) yaw += 0.344
    }
    if (call && !resting && pride && pride.scent > 0 && !guarding) {
      nod += 0.124 + 0.054 * Math.cos(age * 11.2)
      glance *= 0.49
    } else if (call && !resting && !(pride && guarding) && !bringsMeal && !quarry) {
      voice = 1
      nod += child ? 0.229 : 0.356
      glance *= 0.641
      fold = 0
    }
    if (!a.hp && hunter) {
      const drop = strength(a.mood * 1.9)
      fold = drop * 1.92
      nod = -drop * 0.44
      bank = drop * 0.69
      air = -0.21 * drop
      glance = drop * 0.45
    }
    if (a.wound && !resting && !jump) {
      const limp = Math.min(1, a.wound / 43)
      bank += 0.085 * limp * Math.sin(phase)
      nod -= limp * (0.14 + 0.12 * Math.max(0, Math.sin(phase)))
      fold += 0.16 * limp
    }
    const rate = jump || dash || warn || call ? 18.7 : affection || alert ? 7.9 : 5.42
    v.bow = damp(v.bow, nod, rate, dt)
    v.fold = damp(v.fold, fold - voice, rate, dt)
    v.glance = damp(v.glance, glance, rate, dt)
    v.yaw = damp(v.yaw, yaw, rate, dt)
    v.bank = damp(v.bank, bank, rate, dt)
    v.pitch = damp(v.pitch, tilt, rate, dt)
    v.air = jump ? air : damp(v.air, air, 21.47, dt)
    const angle = Math.PI - a.yaw - v.yaw
    const axis = Math.sin(angle) * 0.716 * size,
      across = Math.cos(angle) * 0.716 * size
    const fall =
      bird || d2 > 1936
        ? 0
        : clamp(
            (land.height(x - axis, z - across) - land.height(x + axis, z + across)) / (1.437 * size),
            -0.31,
            0.31
          )
    const shoulder =
      bird || d2 > 784
        ? 0
        : clamp(
            (land.height(x + across, z - axis) - land.height(x - across, z + axis)) / (1.437 * size),
            -0.22,
            0.22
          )
    const loft = chick
      ? a.mood + 0.135 * Math.sin(phase * 1.78)
      : bird
        ? 1.429 + 0.516 * Math.sin(phase * 0.756) + 0.696 * strength(speed / 3)
        : v.air * (croc ? 0.342 : pride && child ? 0.788 : 0.916)
    const color = role === 'leader' ? 1.274 : child ? 1.247 : hunter ? 1.196 : 1.098 + 0.104 * Math.cos(seed)
    const calf = child || (kind === 'elephant' && role === 'wild' && a.age < 1)
    const ageKey = calf && a.age < 0.881 ? '-calf' : role === 'elder' ? '-elder' : ''
    const limit = (p.compact ? 13 : 24) * clamp(size, 0.936, 1.513)
    const distance = d2 + camHeight * camHeight
    v.lod = !core && distance > limit * limit * (v.lod ? 0.91 : 1.12)
    const carrier = pride && a.id > 0 && (pride.trial ? child : huntress)
    const carrying = bringsMeal || (carrier && pride.meat > 0 && !eat && !guarding && !jump && !affection)
    const marking =
      senior || (a.id < 0 && role === 'elder')
        ? 'elder'
        : family && child && a.age >= 0.82
          ? 'apprentice'
          : undefined
    const id = pride ? ensureLion(p, child && a.age < 1 && !marking, marking) : kind + ageKey
    const meal = carrying
      ? ensureCatch(p, !!bringsMeal)
      : a.bundle
        ? ensureForage(p, kind, ageKey === '-calf')
        : ''
    const fade =
      !core &&
      !bird &&
      !hunter &&
      !pride &&
      !v.lod &&
      a.id !== s.pride?.prey &&
      a !== this.family?.quarry &&
      size > 0.886
    const cover = fade ? this.sight.cover(a, dx, dz, camHeight, size) : 0
    v.covered = damp(v.covered, cover, cover > v.covered ? 23 : 11, !motion || !dt ? 4 : dt)
    const hidden = 1 - opacity * (fade ? 1 - v.covered : 1)
    const softenedId = !pride && v.lod ? 'lod-' + id : id
    const before = hidden > 0.021 ? (p.get(softenedId)?.mesh.count ?? 0) : 0
    for (let i = 0; i < (meal ? 2 : 1); i++)
      p.animal(
        i ? meal : id,
        x,
        height + 0.013 + loft,
        z,
        angle,
        size,
        stride,
        v.pace,
        tracing === a.id ? -color : color,
        v.bank + shoulder,
        -v.air,
        v.pitch + fall,
        !i && !pride && v.lod,
        {
          // World yaw is clockwise. Positive rig rotation points toward
          // local +X, which faces left when the animal is looking north.
          turn: pride ? -v.glance : v.glance,
          nod: v.bow,
          fold: v.fold,
          body: gesture,
          years: role === 'elder' ? 2 : 0,
        }
      )
    if (hidden > 0.021) this.sight.soften(softenedId, before, hidden)
    if (pride && eating && action === 'graze') {
      const shared = child && !!family?.feeder
      const reach = size * (shared ? 1.457 : 1.207)
      const px = x + Math.sin(angle) * reach,
        pz = z + Math.cos(angle) * reach
      const portion = size * (shared ? 1.12 : child ? 0.859 : 0.942) * strength(a.timer / 0.49)
      if (portion > 0.013) {
        p.animal(
          ensureCatch(p, shared),
          px - Math.sin(angle) * 1.411 * portion,
          land.height(px, pz) + (shared ? 0.038 - 0.514 * portion : 0.124 - 0.76 * portion),
          pz - Math.cos(angle) * 1.411 * portion,
          angle,
          portion,
          0,
          0,
          1.213
        )
      }
    }
    if (shadow) {
      const scale = (bird ? 0.476 : 1) * size * Math.sqrt(opacity)
      p.shadow.put(x, h + 0.038, z, angle, 0.764 * scale, 1, 1.326 * scale, shoulder, fall)
      if (p.compact && !bird) {
        const light = p.light.sun.value
        p.shadow.put(
          x - light.x * 0.86 * size,
          h + 0.052,
          z - light.z * 0.86 * size,
          angle,
          0.759 * scale,
          1,
          1.55 * scale,
          shoulder,
          fall
        )
      }
    }
  }
  frame(
    s: Savanna,
    cam: PerspectiveCamera,
    focus: Animal,
    motion: boolean,
    tracing = 0,
    shot?: import('./crossArt').CrossingShot
  ) {
    this.sight.aim(cam, focus, this.land)
    if (shot) {
      this.family = undefined
      shot.cast((a) => this.draw(a, s, cam, focus, motion, 0))
      return
    }
    for (const m of s.battle?.tracks || []) {
      if (m.wet !== !!s.delta?.inside || m.loss || s.t - m.at > 6) continue
      let body = this.bodies.get(m)
      if (!body) {
        body = fallenBody(-913, 1, m.name, m.kind, 'hunter')
        Object.assign(body, { x: m.x, z: m.z, yaw: m.yaw, action: 'rest', hp: 0 })
        this.bodies.set(m, body)
      }
      body.mood = s.t - m.at
      this.draw(body, s, cam, focus, motion, 0, false, Math.min(1, (6 - body.mood) / 1.8))
    }
    if (s.delta?.inside) {
      this.family = undefined
      this.delta.frame(s, (a) => this.draw(a, s, cam, focus, motion, 0))
      return
    }
    this.family = familyScene(s)
    for (const a of s.animals) this.draw(a, s, cam, focus, motion, tracing)
    if (s.nest) this.birds.frame(s, (a, alpha) => this.draw(a, s, cam, focus, motion, 0, false, alpha))
    if (s.road?.event) {
      this.roadside ??= new RoadCast()
      this.roadside.frame(s, s.road.event, (a, call, opacity) =>
        this.draw(a, s, cam, focus, motion, 0, call, opacity)
      )
    }
    const q = s.eco?.rush
    if (q && !q.storm) {
      this.runners ??= new Runners()
      this.runners.frame(q, this.p.compact, (a) => this.draw(a, s, cam, focus, motion, 0))
    }
    if (s.eco?.saga?.tactic?.kind === 'circle') {
      this.crossing ??= new CrossingHerd()
      this.crossing.frame(s, (a) => this.draw(a, s, cam, focus, motion, 0))
    }
    if (s.eco?.saga?.field) this.visitors ??= new FieldCast()
    this.visitors?.frame(s, (a, call) => this.draw(a, s, cam, focus, motion, 0, call))
    if (s.eco?.story === 'call' && s.eco.saga && !s.eco.saga.arc && s.eco.saga.choice >= 0) {
      this.visit ??= new FamilyVisit(this.p, this.land)
      this.visit.frame(s, cam, motion, (a, call) => this.draw(a, s, cam, focus, motion, 0, call))
    }
  }
}
