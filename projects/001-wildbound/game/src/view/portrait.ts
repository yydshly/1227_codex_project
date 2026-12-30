import * as T from 'three'
import { species } from '../data'
import { ensureLion } from '../free/prideArt'
import { lights, PoolSet } from './pool'
// All cards, catalogue pages and reward screens share the in-game meshes.
export class Studio {
  canvas = document.createElement('canvas')
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-2, 2, 1.7, -1.7, 0.1, 40)
  lights = lights()
  renderer: T.WebGLRenderer
  pools = new PoolSet(this.scene, this.lights)
  cache = new Map<string, string>()
  constructor() {
    this.renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    this.renderer.setSize(512, 400, false)
    this.lights.sun.value.set(-0.75, 0.98, 0.57).normalize()
    this.lights.fill.value.set('#ffe5d4')
    this.lights.tint.value.set('#fff1e3')
    this.camera.position.set(0, 2.34, 10)
    this.camera.lookAt(0, 0, 0)
  }
  render(id: string, angle = -0.88, pace = 0, t = 0) {
    this.pools.clear()
    const pride = id === 'lioness' || id === 'lioness-calf'
    if (pride) ensureLion(this.pools, id === 'lioness-calf')
    const size = pride ? 1 : species[id.endsWith('-calf') ? id.slice(0, -5) : id].size
    this.pools.animal(id, 0, 0, 0, angle, size, t, pace)
    const pool = this.pools.get(id)
    const geo = pool.mesh.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    const bbox = geo.boundingBox!,
      height = bbox.max.y - bbox.min.y
    const wide = Math.max(bbox.max.x - bbox.min.x, bbox.max.z - bbox.min.z)
    const scale = Math.min(2.88 / (height + 0.33), 3.7 / wide)
    const mid = (bbox.min.y + bbox.max.y) * 0.5
    const z = (bbox.min.z + bbox.max.z) * 0.5
    this.pools.clear()
    this.pools.animal(
      id,
      -Math.sin(angle) * z * scale,
      -mid * scale,
      -Math.cos(angle) * z * scale,
      angle,
      scale,
      t,
      pace,
      1.13
    )
    this.pools.shadow.put(
      0,
      -mid * scale + bbox.min.y * scale + 0.021,
      0,
      angle,
      0.8 * scale,
      1,
      wide * 0.55 * scale
    )
    this.pools.frame()
    this.lights.clock.value = t
    this.renderer.render(this.scene, this.camera)
  }
  img(id: string) {
    if (!this.cache.has(id)) {
      this.render(id)
      this.cache.set(id, this.canvas.toDataURL('image/png'))
    }
    return this.cache.get(id)!
  }
  close() {
    this.pools.dispose()
    this.renderer.dispose()
  }
}
