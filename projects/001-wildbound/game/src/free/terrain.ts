import * as T from 'three'
import { clamp, damp } from '../core/math'
import type { PoolSet } from '../view/pool'
import type { Animal, Savanna } from './model'
import { Scenery } from './scenery'
import { Grass } from './sceneryGrass'
import { Fireline } from './sceneryFire'
import { Field, basins } from './terrainField'
import { GroundLife } from './terrainEco'
import { heightOf } from './camera'
import { paints, earth, water } from './terrainPaint'

import { bed, type Delta } from './river'
import { DeltaLand } from './deltaArt'
export class Landscape {
  private valley?: DeltaLand
  private active?: Delta
  sync(s: Savanna) {
    const d = s.delta?.inside ? s.delta : undefined
    if (!!this.active !== !!d) {
      this.terrain.visible = !d
      this.ponds.forEach((a) => (a.visible = !d))
      if (d) this.valley ??= new DeltaLand(this.scene, this.p, this.paint)
      this.valley?.visible(!!d)
    }
    this.active = d
  }
  private field = new Field()
  private life = new GroundLife()
  private paint
  private terrain
  private ponds
  private scenery
  private grass
  private fire
  private last = -1
  private distances = new Float32Array(6)
  constructor(
    private scene: T.Scene,
    private p: PoolSet
  ) {
    this.paint = paints(p.light, this.life.texture)
    this.scenery = new Scenery(p, this.field, this.paint)
    this.grass = new Grass(p, this.field, this.paint)
    this.fire = new Fireline(p, this.field, this.paint)
    this.terrain = new T.Mesh(this.field.ground, earth(this.paint))
    scene.add(this.terrain)
    this.ponds = this.field.water.map(({ id, surface }) => {
      const mesh = new T.Mesh(surface, water(this.paint, id < 0))
      scene.add(mesh)
      return mesh
    })
  }
  height(x: number, z: number) {
    return this.active ? bed(x, z, this.active.reinforced) : this.field.height(x, z)
  }
  water(x: number, z: number): number | undefined {
    const y = this.height(x, z)
    if (this.active) return y < this.active.flood ? this.active.flood : undefined
    if (y >= 0) return
    for (let i = 0; i < basins.length; i++) {
      const b = basins[i]
      if (Math.abs(b.x - x) > b.r + 1 || Math.abs(b.z - z) > b.r + 1) continue
      const level = this.ponds[i + 1].material.uniforms.level.value as number
      return y < level ? level : undefined
    }
    return 0
  }
  frame(s: Savanna, cam: T.PerspectiveCamera, light: boolean, motion: boolean, focus: Animal = s.animals[0]) {
    const dt = this.last < 0 || this.last > s.t || !motion ? 10 : s.t - this.last
    this.last = s.t
    if (!this.active) this.life.frame(s)
    const dx = focus.x - cam.position.x,
      dz = focus.z - cam.position.z
    const length = Math.max(0.01, Math.hypot(dx, dz))
    const sightY = this.height(focus.x, focus.z) + heightOf(focus) * 0.536
    this.paint.sight.value.set(dx / length, dz / length, length, (sightY - cam.position.y) / length)
    const climate = this.paint.weather.value
    climate.set(
      damp(climate.x, s.weather === 'drought' || s.weather === 'fire' ? 1 : 0, 1.12, dt),
      damp(climate.y, s.weather === 'rain' ? 1 : 0, 1.05, dt),
      s.fires.length ? 1 : 0,
      Number(motion)
    )
    this.paint.fires.value.forEach((v, i) => {
      const f = s.fires[i]
      if (f && f.r > 0.1) v.set(f.x, f.z, f.r, 1)
      else v.set(-300, -300, 0, 0)
    })
    if (!this.active)
      for (let i = 0; i < basins.length; i++) {
        const b = s.sites[basins[i].id],
          mesh = this.ponds[i + 1]
        // Stock controls the *level* of the sheet, so beaches grow along
        // the real contours and the location used for splashes follows it.
        mesh.visible = b.stock > 0 && (b.kind !== 'well' || b.active)
        const u = mesh.material.uniforms.level
        const quantity = clamp(b.stock / 100, 0, 1)
        const runoff = b.kind === 'pond' ? 1 - 0.21 * clamp(0.72 - this.life.moistureAt(b.id), 0, 1) : 1
        const to = b.kind === 'pond' ? -0.621 * (1 - quantity * runoff) : -0.42 * (1 - quantity)
        u.value = mesh.visible ? damp(u.value, to, 3.11, dt) : -0.82
      }
    const tracks = this.paint.tracks.value
    this.distances.fill(Infinity)
    for (const v of tracks) v.set(-500, -500, 0, 0)
    for (const animal of s.animals) {
      if ((this.active && ['wild', 'hunter'].includes(animal.role)) || animal.kind === 'egret') continue
      const { x, z } = animal
      const d = (x - cam.position.x) ** 2 + (z - cam.position.z) ** 2
      if (d > 38 * 38) continue
      const swimming = this.water(x, z) !== undefined
      const rank = swimming ? d * 0.21 : d
      let i = tracks.length - 1
      if (rank >= this.distances[i]) continue
      while (i > 0 && rank < this.distances[i - 1]) {
        tracks[i].copy(tracks[i - 1])
        this.distances[i] = this.distances[i - 1]
        i--
      }
      this.distances[i] = rank
      tracks[i].set(
        x,
        z,
        motion ? s.t * 1.35 + animal.id * 0.145 : 0,
        swimming ? 0.14 + Math.min(0.68, animal.speed * 0.19) : 0
      )
    }
    if (this.active) return this.valley!.frame(s, cam, light, motion)
    this.scenery.frame(s, cam, light, focus)
    this.grass.frame(s, cam, light, this.life.samples)
    this.fire.frame(s, light)
  }
  dispose() {
    this.valley?.dispose()
    for (const mesh of [this.terrain, ...this.ponds]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.paint.paper.value.dispose()
    this.life.texture.dispose()
  }
}
