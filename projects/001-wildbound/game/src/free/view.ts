import type { CrossingShot } from './crossArt'
import * as T from 'three'
import { clamp } from '../core/math'
import type { Profile } from '../platform/save'
import { lights, PoolSet } from '../view/pool'
import { SunShadows } from '../view/shadows'
import { LIMIT, type CameraState, type Savanna } from './model'
import { Director } from './camera'
import { SavannaSky } from './cameraSky'
import { PlainsAir } from './cameraWeather'
import { Landscape } from './terrain'
import { Actors } from './actors'
import { MotionMarks } from './actorsFx'

// Reuse the animated depth material, but track whichever subject the player
// is looking at rather than a single forward-scrolling strip of terrain.
class PlainsSun extends SunShadows {
  draw(p: PoolSet, renderer: T.WebGLRenderer, director: Director, low: boolean) {
    const { camera: cam, offset, l } = this
    if (!renderer.capabilities.isWebGL2 || low) {
      l.castAmount.value = 0
      return
    }
    const rt = this.fine
    const size = clamp(director.cam.position.distanceTo(director.aim) * 0.94 + 11, 17, 42)
    const texel = (size * 2) / rt.width
    const target = director.aim
    offset.set(Math.round(target.x / texel) * texel, 0, Math.round(target.z / texel) * texel)
    cam.left = cam.bottom = -size
    cam.right = cam.top = size
    cam.updateProjectionMatrix()
    cam.position.copy(l.sun.value).multiplyScalar(73).add(offset)
    cam.lookAt(offset)
    cam.updateMatrixWorld()
    l.shadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    for (const [key, pool] of p.all) {
      if (!pool.mesh.visible) continue
      if (pool.cycles) pool.mesh.layers.enable(3)
      else if (/^(lod-)?(tree|rock)/.test(key)) pool.mesh.layers.enable(2)
    }
    const saved = renderer.getRenderTarget(),
      clear = renderer.autoClear
    const old = p.scene.overrideMaterial
    try {
      renderer.setRenderTarget(rt)
      renderer.autoClear = false
      renderer.clear()
      cam.layers.set(2)
      p.scene.overrideMaterial = this.mat
      renderer.render(p.scene, cam)
      cam.layers.set(3)
      p.scene.overrideMaterial = this.legs
      renderer.render(p.scene, cam)
    } finally {
      p.scene.overrideMaterial = old
      renderer.setRenderTarget(saved)
      renderer.autoClear = clear
    }
    l.castAmount.value = 1 - l.moon.value * 0.47
    l.castTexel.value.set(1 / rt.width, 1 / rt.height)
    l.occlusion.value = rt.depthTexture
  }
}

export class FreeView {
  readonly scene = new T.Scene()
  private director = new Director()
  readonly cam = this.director.cam
  private lights = lights()
  readonly pools = new PoolSet(this.scene, this.lights)
  readonly land = new Landscape(this.scene, this.pools)
  private sky = new SavannaSky(this.scene, this.lights)
  private sun = new PlainsSun(this.lights)
  private actors = new Actors(this.pools, this.land, this.sun.legs)
  private fx = new MotionMarks(this.pools, this.land)
  private air = new PlainsAir(this.pools, this.land)
  private width = 1
  private height = 1
  private v = new T.Vector3()
  constructor(
    private renderer: T.WebGLRenderer,
    private profile: Profile
  ) {}
  resize(w: number, h: number, ratio: number) {
    this.width = Math.max(1, w)
    this.height = Math.max(1, h)
    this.cam.aspect = this.width / this.height
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(this.width, this.height, false)
    this.cam.updateProjectionMatrix()
  }
  private floor(x: number, z: number) {
    return this.land.water(x, z) ?? this.land.height(x, z)
  }
  project(x: number, z: number, height = 0) {
    const p = this.v.set(x, this.floor(x, z) + height, z).project(this.cam)
    return {
      x: (1 + p.x) * this.width * 0.5,
      y: (1 - p.y) * this.height * 0.5,
      clip: p.z > 1 || p.z < 0 || !Number.isFinite(p.z),
    }
  }
  ground(px: number, py: number) {
    if (!Number.isFinite(px + py) || px < 0 || py < 0 || px > this.width || py > this.height) return
    const eye = this.cam.position
    const d = this.v
      .set((px * 2) / this.width - 1, 1 - (py * 2) / this.height, 0.5)
      .unproject(this.cam)
      .sub(eye)
      .normalize()
    // March the same triangular surface used for hoof placement and refine
    // the first intersection. This also handles islands behind a low ridge.
    const above = (distance: number) =>
      eye.y + d.y * distance - this.floor(eye.x + d.x * distance, eye.z + d.z * distance)
    let lo = this.cam.near
    const span = Math.min(this.cam.far, 315)
    const step = 0.462
    for (let hi = lo + step; hi <= span; hi += step) {
      if (above(hi) > 0) {
        lo = hi
        continue
      }
      for (let i = 0; i < 11; i++) {
        const mid = (lo + hi) * 0.5
        if (above(mid) > 0) lo = mid
        else hi = mid
      }
      const x = eye.x + d.x * hi,
        z = eye.z + d.z * hi
      if (Math.abs(x) <= LIMIT && Math.abs(z) <= LIMIT) return { x, z }
      return
    }
  }
  frame(s: Savanna, c: CameraState, light: boolean, shot?: CrossingShot) {
    const {
      pools: p,
      cam,
      profile: { motion },
    } = this
    this.land.sync(s)
    const focus = this.director.frame(s, c, this.land, motion)
    shot?.camera(cam, this.land)
    p.limitView(cam, light)
    p.clear()
    this.sky.frame(s, cam, motion)
    this.lights.homeLight.value = c.mode === 'observe' ? 0.71 : 0
    this.land.frame(s, cam, light, motion, focus)
    const tracing = c.mode !== 'observe' && s.pride && s.pride.scent > 0 ? s.pride.prey : 0
    this.actors.frame(s, cam, focus, motion, tracing, shot)
    this.fx.frame(s, cam, c, focus, motion, shot)
    this.air.frame(s, cam, focus, motion, this.sky.wet, this.sky.ash)
    p.frame()
    this.sun.draw(p, this.renderer, this.director, light)
    this.renderer.render(this.scene, cam)
  }
  dispose() {
    this.fx.dispose()
    this.land.dispose()
    this.sky.dispose()
    this.sun.dispose()
    this.pools.dispose()
    this.scene.clear()
  }
}
