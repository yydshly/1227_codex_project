import * as T from 'three'
import { Shape, blend } from './shape'
import { acacia, boulder, tuft } from './flora'
import { lights, PoolSet } from './pool'
import type { Profile } from '../platform/save'
import type { Species } from '../data/types'
import { realm, species } from '../data'
import { greeting, greetingPose } from './family'
import { random, clamp, ease } from '../core/math'
export class Sanctuary {
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-7.75, 7.75, 4, -4, 0.1, 90)
  sun = lights()
  pools = new PoolSet(this.scene, this.sun)
  world
  residents: Species[]
  private kin?: string
  constructor(
    public p: Profile,
    public renderer: T.WebGLRenderer
  ) {
    const w = (this.world = realm(p.world)),
      pal = w.palette
    const pool = this.pools,
      fill = pal.ground[0]
    this.residents = w.animals.filter((a) => p.family[a.id] > 0).slice(0, 5)
    const heir = p.ancestry.find((a) => a.world === w.id && a.passed)?.starter ?? p.offspring[w.id]
    if (heir && w.animals.some((a) => a.id === heir)) {
      this.kin = heir
      this.residents = this.residents.filter((a) => a.id !== heir).slice(0, 4)
    } else if (!this.residents.length) this.residents = w.animals.slice(0, 1)
    this.camera.position.set(0, 7.6, 16)
    this.camera.lookAt(0, 0.95, 0)
    const floor = new Shape()
    floor.rod([0, -2.2, 0], [0, -0.4, 0], 4.08, 6.54, pal.rock, 19, 0.65)
    floor.rod([0, -0.4, 0], [0, 0, 0], 6.54, 6.64, fill, 19, 0.65)
    pool.add('island', floor, 1)
    pool.add('homeTree', acacia(w, 203), 4)
    pool.add('fountain', boulder(w, 2), 11)
    pool.add('weeds', tuft(pal.plant, 91, true), 100)
    const water = new Shape()
    water.rod([0, 0, 0], [0, 0.066, 0], 1.53, 1.34, pal.water, 13, 0.65)
    pool.add('pond', water, 1)
    const blossom = new Shape()
    blossom.rod([0, 0, 0], [0, 0.45, 0], 0.025, 0.019, pal.plant, 5)
    blossom.orb([0, 0.45, 0], [0.15, 0.11, 0.14], blend('#ff4869', '#ffec94', 0.26), 6, 3)
    pool.add('blossom', blossom, 50)
    this.sun.sun.value.set(-0.7, 0.85, 0.62).normalize()
    this.sun.fill.value.set('#fff0d7')
    this.renderer.setSize(1120, 568, false)
  }
  private family(id: string, t: number) {
    const pool = this.pools
    const world = this.world.id
    const sky = world === 'sky',
      sea = world === 'ocean'
    const grade = this.p.lines[id]?.generation ?? 1
    const size = species[id].size
    const adult = clamp(size * (id === 'sardine' ? 2.241 : 1.31), 0.92, 1.62)
    const small = adult * (sky ? 0.39 : id === 'sardine' ? 0.34 : 0.543)
    const pair = greeting(world, id, adult, small)
    const phase = (t * 2 * Math.PI) / (8.21 + 0.19 * (grade % 4))
    const activity = 0.5 + 0.5 * Math.cos(phase)
    const contact = ease(clamp((activity - 0.48) / 0.41, 0, 1))
    const stride = ease(clamp((activity - 0.17) / 0.46, 0, 1))
    const step = Math.max(0, 1 - Math.abs(stride - 0.5) * 2)
    const stroke = this.p.motion ? contact * Math.sin(t * 4.741) : 0
    const bob = sky || sea ? 0.142 * Math.sin(phase * 2) : 0
    const floor = (sky ? 1.45 : sea ? 1.167 : 0) + bob
    const z = 1.283
    for (const young of [false, true]) {
      const pose = greetingPose(pair, young, -1, contact, stroke)
      const sign = young ? -1 : 1
      const near = young ? stride : contact
      const scale = young ? small : adult
      const x = -sign * pair.separation * 0.5 + (young ? 0.954 : -0.071) * (1 - near)
      const depth = z + (young ? pair.advance + 0.382 * (1 - stride) : 0)
      const h = floor + (young ? pair.lift : 0)
      const angle = sign * (pair.angle - (1 - near) * (young ? 0.27 : 0.442))
      const pace = young ? 0.051 + step * 0.751 : 0.046
      const look = 1 - contact
      pose.turn += look * (young ? -0.19 : 0.37)
      pose.nod += look * (young ? 0.123 : 0.087)
      pool.animal(
        young ? id + '-calf' : id,
        x,
        h,
        depth,
        angle,
        scale,
        t * (young ? 4.32 : 1.85),
        pace,
        young ? 1.266 : 1.124,
        sky ? -sign * 0.176 * look : 0,
        sea || sky ? 0.084 * look : 0,
        0,
        false,
        pose
      )
      pool.shadow.put(x, 0.063, depth, angle, 0.724 * scale, 1, 1.235 * scale)
    }
  }
  frame(t: number) {
    if (!this.p.motion) t = 0
    const pool = this.pools,
      rng = random(370)
    pool.clear()
    pool.get('island').put(0, 0, 0)
    for (let i = 0; i < 34; i++) {
      const a = (6.28 * i) / 34
      const x = Math.sin(a) * (5.4 + 0.8 * rng()),
        z = Math.cos(a) * (3.2 + 0.63 * rng())
      const size = (0.33 + 0.8 * rng()) * (z > 0 ? 0.5 : 1)
      pool.get('weeds').put(x, 0, z, a, size)
      if (i % 4 === 1) pool.get('fountain').put(x, 0.075, z, i, size * 0.596)
    }
    if (this.p.decor.includes('tree')) {
      pool.get('homeTree').put(-3.79, -0.12, -1.79, 0.22, 0.736, 0.721, 0.752)
      pool.shadow.put(-3.2, 0.09, -1.42, 0, 2.6, 1, 1.51)
    }
    if (this.p.decor.includes('spring')) pool.get('pond').put(3.15, 0, 1.76)
    if (this.p.decor.includes('flowers'))
      for (let i = 0; i < 34; i++)
        pool.get('blossom').put(-3 + rng() * 1.5, 0.04, 1.67 + rng() * 1.6, rng(), 0.57 + rng() * 0.73)
    if (this.kin) this.family(this.kin, t)
    const n = this.residents.length
    for (let i = 0; i < n; i++) {
      const a = this.residents[i]
      const x = this.kin ? [-4.27, 4.31, -1.79, 1.646][i] : (i - (n - 1) / 2) * 1.91
      const z = this.kin ? (i < 2 ? -0.327 : -1.92) : i % 2 ? -0.97 : 0.49
      const air =
        ['sky', 'ocean'].includes(this.world.id) || ['egret', 'owl', 'ptarmigan', 'ptera'].includes(a.id)
      const ax = x + Math.sin(i + t * 0.52) * 0.043,
        scale = a.size * (this.kin ? 0.743 : n < 3 ? 1 : 0.75)
      pool.animal(
        a.id,
        ax,
        air ? 1.39 : 0,
        z,
        (x > 0 ? -0.85 : 0.75) + 0.158 * Math.sin(t * 0.633 + i),
        scale,
        t * 1.81 + i,
        0.09,
        1,
        0,
        air ? 0.23 : 0
      )
      pool.shadow.put(ax, 0.047, z, 0, 1.06 * scale, 1, 0.71 * scale)
    }
    pool.frame()
    this.sun.clock.value = t
    this.renderer.render(this.scene, this.camera)
  }
  dispose() {
    this.pools.dispose()
    this.scene.clear()
    this.renderer.setSize(512, 400, false)
  }
}
