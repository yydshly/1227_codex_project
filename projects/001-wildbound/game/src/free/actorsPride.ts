import { Color, type PerspectiveCamera, type ShaderMaterial } from 'three'
import { clamp } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import { dist, facing, type Savanna, type Animal, type Point } from './model'
import type { Landscape } from './terrain'
import type { Paths } from './actorsFx'
import { heightOf, sizeOf } from './camera'
import { trialReady } from './pride'
import { familyScene, TeamTracks } from './teamArt'

const gold = new Color('#ffca54')
const honey = new Color('#ffefa9')
const jade = new Color('#83ffe3')
const amber = new Color('#ff7845')
const shadow = new Color('#461e15')

// Hints live in the world, so orbiting and zooming do not detach a marker
// from the animal. The two pointers straddle its flanks, leaving the space
// above the head clear for the HUD nameplate in both camera modes.
export class PrideHints {
  private teamTracks?: TeamTracks
  private eye
  private hoof
  private trail
  private light
  private status = { value: 0 }
  private detection = { value: 0 }
  constructor(
    private p: PoolSet,
    private land: Landscape,
    private paths: Paths
  ) {
    this.eye = brush(
      p,
      'quarry',
      2,
      `
      vec2 s=vec2(q.x,abs(q.y));
      float outer=max(s.y-.91,abs(s.x+.34-s.y*.72)-.296);
      vec3 dark=vec3(.068,.028,.017);
      vec3 bright=lockOn>.5?vec3(.25,1.,.789):mix(vec3(1.,.741,.248),vec3(1.,.191,.057),warning);
      float band=1.-smoothstep(-.172,-.063,outer);
      ink=mix(dark,bright,band);
      opacity=1.-smoothstep(-.016,.094,outer);
    `,
      { order: 12, far: 88, near: 0.5 }
    )
    const material = this.eye.mesh.material as ShaderMaterial
    material.fragmentShader = 'uniform float lockOn, warning;\n' + material.fragmentShader
    material.uniforms.lockOn = this.status
    material.uniforms.warning = this.detection
    material.depthTest = false
    this.hoof = brush(
      p,
      'pride-track',
      32,
      `
      vec2 a=vec2(abs(q.x)-.269,q.y);
      float mark=length(vec2((a.x-.102*a.y)*2.74,a.y));
      ink=mix(vec3(1.,.841,.322),vec3(.177,.052,.008),smoothstep(.55,.799,mark));
      opacity=1.-smoothstep(.796,.938,mark);
    `,
      { layer: 'horizontal', order: 8, far: 61 }
    )
    this.trail = brush(
      p,
      'pride-wind',
      18,
      `
      float edge=abs(q.y-.416*q.x*q.x+.228);
      float tip=smoothstep(-.967,.719,q.x)*(1.-smoothstep(.715,.961,q.x));
      float streak=(1.-smoothstep(.061,.181,edge))*tip;
      ink=vec3(.951,1.,.837);
      opacity=streak+.381*(1.-smoothstep(.053,.418,edge))*tip;
    `,
      { layer: 'horizontal', order: 7, far: 36 }
    )
    this.light = brush(
      p,
      'pride-den',
      1,
      `
      float r=abs(q.x);
      ink=mix(vec3(1.,.47,.098),vec3(1.,.88,.491),1.-r);
      opacity=(1.-smoothstep(.069,.88,r))*(1.-smoothstep(-.81,.91,q.y));
    `,
      { layer: 'upright', additive: true, order: 4, far: 83 }
    )
  }
  private floor(x: number, z: number) {
    return this.land.water(x, z) ?? this.land.height(x, z)
  }
  private den(s: Savanna, t: number) {
    const den = s.sites[s.home],
      pride = s.pride!
    if (!den || dist(den, s.animals[0]) > 68) return
    const warm = pride.meat > 0 || !!pride.trial
    const d = den.r + 1.8
    if (warm) {
      this.paths.ring(den, d, 0.09, gold, 0.86)
      this.paths.ring(den, d - 0.17, 0.044, honey, 0.61)
      if (!pride.atDen) this.light.put(den.x, this.floor(den.x, den.z) + 2.56, den.z, 0, 4.68, 6.9, 0.39)
    }
    const sharing = pride.atDen && s.animals[0].action === 'nuzzle'
    if (!warm && !sharing) return
    const spark = this.p.get('callSpark')
    for (let i = 0; i < (sharing ? 22 : 10); i++) {
      const k = (t * 0.511 + i * 0.637) % 1
      const a = i * 2.399 + k * 0.143
      const anchor = sharing ? s.animals[0] : den
      const rad = sharing ? 0.61 + k * 1.749 : d
      const x = anchor.x + Math.sin(a) * rad,
        z = anchor.z + Math.cos(a) * rad
      const w = (sharing ? 0.462 : 0.331) * Math.sin(k * Math.PI)
      spark.put(x, this.floor(x, z) + 0.266 + k * (sharing ? 1.94 : 1.082), z, a, w, w * 1.18, 0.87)
    }
  }
  private breeze(origin: Point, wind: number, t: number) {
    const dx = Math.sin(wind),
      dz = -Math.cos(wind)
    for (let i = 0; i < (this.p.compact ? 7 : 13); i++) {
      const u = (i * 0.756 + t * 0.533) % 1
      const h = 0.56 + 0.239 * Math.sin(i * 0.721 + t * 1.319)
      const along = ((i % 3) - 1) * 3.577 + 5.42 * (u - 0.5)
      const across = (i % 2 ? -1 : 1) * (1.27 + Math.abs(Math.cos(i * 1.341)) * 3.827)
      const x = origin.x + dx * along - dz * across
      const z = origin.z + dz * along + dx * across
      this.trail.put(
        x,
        this.floor(x, z) + h,
        z,
        Math.PI * 0.5 - wind,
        2.41,
        0.631,
        0.75 * Math.sin(u * Math.PI)
      )
    }
  }
  private scent(start: Point, end: Point, t: number) {
    const length = dist(start, end),
      yaw = facing(start, end)
    const dx = Math.sin(yaw),
      dz = -Math.cos(yaw)
    for (let i = 0; i < 32; i++) {
      const along = 2.12 + i * 0.97
      if (along > length - 1.094) break
      const side = (i % 2 === 0 ? 0.227 : -0.227) + Math.sin(i * 0.527) * 0.097
      const x = start.x + dx * along - dz * side
      const z = start.z + dz * along + dx * side
      this.hoof.put(
        x,
        this.floor(x, z) + 0.124,
        z,
        Math.PI - yaw + 0.291 * side,
        0.574,
        0.737,
        0.861 + 0.132 * Math.cos(t * 3.752 - i * 0.811)
      )
    }
  }
  private lock(
    s: Savanna,
    target: Animal,
    cam: PerspectiveCamera,
    t: number,
    ready: boolean,
    cubHunt = false
  ) {
    const leader = s.animals[0],
      pride = s.pride!
    const flare = 0.858 + 0.139 * Math.cos(t * 7.23)
    const { x, z } = target,
      ground = this.floor(x, z)
    const width = clamp(dist(target, cam.position) * 0.043, 0.557, 2.921)
    const h = heightOf(target) * 0.848
    this.status.value = Number(ready)
    this.detection.value = cubHunt ? 0 : clamp((pride.alert - 32) / 57, 0, 1)
    const ray = cam.matrixWorld.elements
    const flank = Math.abs(ray[0] * Math.sin(target.yaw) - ray[2] * Math.cos(target.yaw))
    const separation =
      (0.527 + 0.842 * flank) * sizeOf(target) + width * (0.417 + 0.086 * Math.sin(t * 5.613))
    for (const side of [-1, 1]) {
      this.eye.put(
        x + side * ray[0] * separation,
        ground + h,
        z + side * ray[2] * separation,
        side > 0 ? 0 : Math.PI,
        width * 0.759,
        width,
        pride.scent > 0 || ready ? 1 : 0.874
      )
    }
    const ink = ready ? jade : !cubHunt && pride.alert > 68 ? amber : gold
    const radius = sizeOf(target) * 1.097
    this.paths.ring(target, radius, 0.136, ink, flare)
    this.paths.ring(target, radius + 0.135, 0.044, shadow, 0.863)
    if (cubHunt) return
    if (!ready) {
      if (pride.scent > 0) this.scent(leader, target, t)
      return
    }
    // Trace the projected jump using the same parabolic rise as the pose.
    // Two rails leave the player's back and the prey's feet unobstructed.
    const jumper =
      pride.taught && pride.shared >= 3 ? (s.animals.find((a) => a.role === 'young') ?? leader) : leader
    const cub = jumper !== leader
    const size = dist(jumper, target)
    if (size < 1.91) return
    const dx = (x - jumper.x) / size,
      dz = (z - jumper.z) / size
    for (const side of [-1, 1]) {
      this.paths.strip(jumper, target, side * 0.521, side * 0.598, jade, 0.861)
      for (let i = 0; i < 10; i++) {
        const u = (i / 10 + t * 0.425) % 1
        if (u * size < 1.384 || (1 - u) * size < 0.911) continue
        const px = jumper.x + dx * u * size + dz * 0.569 * side,
          pz = jumper.z + dz * u * size - dx * 0.569 * side
        const lift = 0.183 + (cub ? 0.788 : 0.916) * 4 * u * (1 - u)
        const w = 0.233 + 0.059 * Math.cos(i)
        this.p.get('callSpark').put(px, this.floor(px, pz) + lift, pz, 0, w, w, 0.848)
      }
    }
  }
  frame(s: Savanna, cam: PerspectiveCamera, t: number) {
    const pride = s.pride!,
      leader = s.animals[0]
    this.den(s, t)
    const family = familyScene(s)
    if (family && (family.quarry || family.carrier || family.drive)) {
      this.teamTracks ??= new TeamTracks(this.p, this.land, this.paths)
      this.teamTracks.frame(s, family, t)
      // One pair of flank markers per hunt. In the last part of a drive
      // the mother can make the strike herself, so retain her range cues.
      if (family.quarry && family.team.phase !== 'flush') {
        this.lock(s, family.quarry, cam, t, family.team.phase === 'pounce', true)
        return
      }
      if (family.quarry && family.quarry.id !== pride.prey) {
        this.lock(s, family.quarry, cam, t, false, true)
        return
      }
    }
    if (leader.action === 'pounce' || s.animals.some((a) => a.role === 'young' && a.action === 'pounce'))
      return
    const tracking = pride.sneak || pride.scent > 0 || pride.ready
    const ready = pride.taught && pride.shared >= 3 ? trialReady(s) : pride.ready
    if (tracking && !pride.meat) {
      const color = ready ? jade : honey
      this.paths.ring(leader, pride.reach, 0.081, color, 0.79)
      this.paths.ring(leader, pride.reach + 0.082, 0.051, shadow, 0.64)
      this.breeze(leader, pride.wind, t)
    }
    const target = pride.prey && !pride.meat ? s.animals.find((a) => a.id === pride.prey) : undefined
    if (target) this.lock(s, target, cam, t, ready)
  }
}
