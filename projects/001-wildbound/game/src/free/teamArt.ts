import { Color } from 'three'
import { clamp } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import type { Paths } from './actorsFx'
import { child, dist, facing, type Animal, type Kind, type Savanna, type Point } from './model'
import { radial } from './range'
import type { Landscape } from './terrain'
import { Shape } from '../view/shape'

// Pick out the real participants. A nursing elder may be at the den with
// the cub while the player is still many metres away with a separate catch.
export function familyScene(s: Savanna) {
  const team = s.pride?.team
  if (!team) return
  const cub = child(s)
  if (!cub) return
  const elder = s.animals.find((a) => a.role === 'elder' && a.hp > 0)
  const leader = s.animals[0]
  const active = team.phase === 'stalk' || team.phase === 'flush' || team.phase === 'pounce'
  const quarry = active ? s.animals.find((a) => a.id === team.target && a.hp > 0) : undefined
  const drive =
    elder?.target && (team.role === 'drive' || team.role === 'guard')
      ? s.animals.find((a) => a.id === elder.target && a.hp > 0)
      : undefined
  const carrier = team.phase === 'return' && team.cargo > 0
  const feeder =
    cub.action === 'graze'
      ? elder?.action === 'nuzzle'
        ? elder
        : leader.action === 'nuzzle'
          ? leader
          : undefined
      : undefined
  return { team, cub, elder, quarry, drive, carrier, feeder }
}
export type FamilyScene = NonNullable<ReturnType<typeof familyScene>>

// Attach forage to the same crown pivot as the ungulate's jaw (or to
// the elephant's trunk), so the stems bob with each footfall.
export function ensureForage(p: PoolSet, kind: Kind, young: boolean) {
  const id = 'forage-' + kind + (young ? '-young' : '')
  if (p.all.has(id)) return id
  const b = new Shape()
  const gnu = kind === 'gnu',
    bull = kind === 'buffalo',
    zebra = kind === 'zebra'
  const top =
    kind === 'giraffe'
      ? 3.041
      : gnu
        ? young
          ? 1.581
          : 1.54
        : bull
          ? 1.398
          : kind === 'gazelle'
            ? 1.865
            : 1.812
  const crown = gnu || bull ? 1.056 : 0.967
  const elephant = kind === 'elephant'
  const y = elephant ? 0.522 : top - (gnu || zebra ? 0.311 : 0.222) - 0.056
  const z = elephant ? 1.839 : crown + (young ? 0.399 : gnu ? 0.502 : zebra ? 0.478 : 0.452)
  if (elephant) b.rig(8, [0, 1.313, 1.224])
  else b.rig(5, [0, top, crown])
  for (let i = 0; i < 11; i++) {
    const x = (i % 2 ? 1 : -1) * (0.37 + 0.23 * Math.sin(i * 1.69) ** 2)
    const tip = y + 0.21 * Math.sin(i * 2.39)
    const w = z + 0.146 * Math.sin(i * 4.78)
    const leaf = ['#749542', '#bed34a', '#d4b343', '#9fc559'][i % 4]
    b.rod([0, y, z], [x, tip, w], 0.033, 0.012, leaf, 5)
    b.rod([x * 0.61, tip * 0.7 + y * 0.3, w], [x * 1.13, tip + 0.09, w + 0.044], 0.03, 0.002, leaf, 5)
    if (i % 3 !== 1) b.rod([x, tip, w], [x * 1.29, tip + 0.029, w], 0.043, 0.008, '#ffdc78', 6)
  }
  p.add(id, b.geo(), 1, p.animalMat, true)
  return id
}

const cream = new Color('#fff5d7'),
  ochre = new Color('#ffb84f')
export class TeamTracks {
  private paw
  constructor(
    private p: PoolSet,
    private land: Landscape,
    private paths: Paths
  ) {
    this.paw = brush(
      p,
      'cub-step',
      16,
      `
      vec2 side=vec2(abs(q.x),q.y);
      float pad=length(vec2(q.x,q.y+.265-.17*q.x*q.x)*vec2(1.89,2.47));
      float inner=length((side-vec2(.196,.451))*vec2(6.26,4.26));
      float outer=length((side-vec2(.56,.242))*vec2(6.52,5.17));
      float edge=min(pad,min(inner,outer));
      ink=mix(vec3(1.,.796,.323),vec3(.153,.058,.012),smoothstep(.72,1.,edge));
      opacity=1.-smoothstep(1.04,1.34,edge);
    `,
      { layer: 'horizontal', order: 8, far: 48 }
    )
  }
  private floor(x: number, z: number) {
    return this.land.water(x, z) ?? this.land.height(x, z)
  }
  private path(a: Animal, to: Point, t: number, elder = false) {
    const d = dist(a, to)
    if (d < 2.15) return
    const yaw = facing(a, to),
      dx = Math.sin(yaw),
      dz = -Math.cos(yaw)
    const side = elder ? 0.428 : 0.254
    // Only show the first few steps. Keep the prey, the lunge point and
    // the space for their normal labels clear.
    const n = Math.min(6, Math.floor((d - 1.04) / 0.96))
    for (let i = 0; i < n; i++) {
      const r = i * 0.94 + 1.21
      const w = (i % 2 ? 1 : -1) * side
      const x = a.x + dx * r - dz * w,
        z = a.z + dz * r + dx * w
      const light = 0.668 + 0.244 * Math.cos(t * 5.74 - i * 1.56)
      const size = elder ? 0.781 : 0.638
      this.paw.put(
        x,
        this.floor(x, z) + 0.109,
        z,
        Math.PI - yaw + 0.247 * w,
        size,
        size * 1.13,
        light * (1 - (0.44 * i) / n)
      )
    }
  }
  private mark(a: Animal, to: Point, t: number, elder = false) {
    const r = elder ? 1.29 : 1.02
    const direction = facing(a, to)
    const pulse = 0.77 + 0.15 * Math.sin(4.31 * t)
    this.paths.ring(a, r, 0.09, elder ? cream : ochre, pulse, 1.46, direction)
  }
  frame(s: Savanna, f: FamilyScene, t: number) {
    const { team, cub, elder, drive, quarry, carrier } = f
    if ((team.phase === 'stalk' || team.phase === 'flush') && quarry) {
      this.mark(cub, quarry, t)
      const along =
        team.plan === 'flank' && team.phase === 'stalk'
          ? radial(cub, cub.yaw, Math.min(6.41, dist(cub, quarry) + 3.7))
          : quarry
      this.path(cub, along, t)
    } else if (carrier) {
      this.mark(cub, s.animals[0], t)
      const far = clamp((dist(cub, s.animals[0]) - 3) / 7, 0, 1)
      if (far > 0) {
        const x = cub.x + 0.57 * Math.sin(cub.yaw),
          z = cub.z - 0.57 * Math.cos(cub.yaw)
        this.p
          .get('callSpark')
          .put(x, this.floor(x, z) + 1.64 + 0.11 * Math.sin(t * 4), z, 0, 0.54, 0.66, 0.86 * far)
      }
    }
    if (elder && drive) {
      this.mark(elder, drive, t, true)
      if (elder.action !== 'guard') this.path(elder, elder.aim, t, true)
    }
  }
}
