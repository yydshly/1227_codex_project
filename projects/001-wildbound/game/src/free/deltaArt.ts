import { stalker } from './combat'
import * as T from 'three'
import { random } from '../core/math'
import type { PoolSet } from '../view/pool'
import { Shape, type V } from '../view/shape'
import { visitor } from './sagaArt'
import { earth, water, type Paints } from './terrainPaint'
import { foliage } from './scenery'
import { herd, facing, dist, type Animal, type Savanna, type Point, type Kind } from './model'
import { eddy, banks, bed, river, depth, gate } from './river'
import { objective } from './delta'
import type { Paths } from './actorsFx'
const { sin, cos } = Math
function reeds(fan: boolean) {
  const a = new Shape()
  for (let i = 0; i < 7; i++) {
    const v = i * 2.4,
      x = sin(v) * 0.092 * i,
      z = cos(v) * 0.092 * i,
      h = 1.45 + 0.41 * cos(i * 6.93)
    const b: V = [x, -0.24, z],
      q: V = [1.3 * x, h, 1.3 * z]
    if (i < 3) {
      a.rod(b, q, 0.034, 0.019, '#859840', 4)
      if (fan)
        for (let j = 0; j < 9; j++)
          a.leaf(
            q,
            [q[0] + 0.48 * sin(j * 0.698), h + 0.13 + 0.17 * cos(j * 4), q[2] + 0.48 * cos(j * 0.698)],
            0.093,
            j % 2 ? '#acc754' : '#659346'
          )
      else a.rod(q, [q[0] + x * 0.08, h + 0.31, q[2] + z * 0.08], 0.068, 0.047, '#ad612b', 5)
    }
    for (let j = 0; j < 3; j++)
      a.leaf(
        b,
        [
          x * 1.3 + 0.49 * sin(v + j * 2.2),
          0.77 + 0.32 * sin(j * 3 + i * 4),
          z * 1.3 + 0.46 * cos(v + j * 2.2),
        ],
        0.065,
        j === 1 ? '#909f39' : i % 2 ? '#638044' : '#467342'
      )
  }
  return a
}
function lilies() {
  const a = new Shape()
  for (let i = 0; i < 5; i++) {
    const v = 2.4 * i,
      x = 0.326 * i * sin(v),
      z = 0.326 * i * cos(v)
    a.rod([x, -0.03, z], [x, 0.01, z], 0.39, 0.4, i % 2 ? '#548750' : '#659844', 8, 0.88)
    if (i % 3) continue
    for (let n = 0; n < 9; n++)
      a.leaf(
        [x, 0.01, z],
        [x + 0.231 * sin(n * 0.698), 0.136 + (n % 3) * 0.074, z + 0.231 * cos(n * 0.698)],
        0.094,
        n % 2 ? '#f997aa' : '#ffe5d9'
      )
    a.rod([x, 0.02, z], [x, 0.22, z], 0.083, 0.046, '#ffbc38', 5)
  }
  return a
}
function outcrop() {
  const a = new Shape()
  const colors = ['#754638', '#b06546', '#91543c', '#d58754', '#e1aa66']
  for (let i = 0; i < 5; i++)
    a.rod(
      [0.03 * i, i * 0.7, 0],
      [0.03 * (i + 1), 0.71 + i * 0.7, 0],
      1.81 - 0.157 * i,
      1.65 - 0.137 * i,
      colors[i],
      7,
      0.67
    )
  return a
}
function log() {
  const a = new Shape()
  a.rod([-2.6, 0.05, 0], [1.9, 0.29, 0.04], 0.26, 0.12, '#8d5d3a', 7)
  a.rod([1, 0.25, 0.01], [1.53, 1.09, 0.25], 0.11, 0.04, '#a8885a')
  a.rod([-1, 0.16, 0.01], [-1.38, 0.48, -1.21], 0.15, 0.06, '#74533a')
  return a
}
type Patch = Point & { y: number; angle: number; size: number; key: string }
// Accelerating rivulets sheet over the ledge, throwing up a veil of spray at the foot.
function cascade(p: Paints) {
  const panel = new T.PlaneGeometry(1, 1, 36, 20)
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { paper: p.paper, clock: p.clock, weather: p.weather },
    vertexShader: `
 varying vec2 coord;
 void main(){
 coord=uv;
 float t=1.-uv.y;
 float dx=(uv.x-.5)*(9.8+t*2.);
 vec3 q=vec3(dx,13.4-t*14.6+.68*cos(dx*1.7),-71.+4.83*sqrt(max(.0,t))+.34*cos(3.*dx)+.46*sin(1.04*dx));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
 }`,
    fragmentShader: `
 varying vec2 coord;
 uniform sampler2D paper;
 uniform float clock;
 uniform vec4 weather;
 void main(){
 float time=clock*weather.w,fall=sqrt(1.01-coord.y);
 vec2 w=vec2(coord.x,fall-.47*time);
 vec3 a=texture2D(paper,w*vec2(1.7,.16)).rgb;
 vec3 b=texture2D(paper,vec2(3.47*coord.x,w.y*.86+.08*time)).rgb;
 float glint=smoothstep(.44,.67,.48*b.r+.52*a.g);
 float curtain=smoothstep(.25,.55,.68*a.r+.32*b.b);
 float spray=smoothstep(.67,.96,fall+.11*b.r);
 float end=smoothstep(.0,.12,min(coord.x,1.-coord.x));
 vec3 tint=mix(vec3(.25,.56,.63),vec3(.84,.96,.89),glint*.81+spray*.42+.08);
 gl_FragColor=vec4(tint,end*(.57+.34*curtain+.09*spray));
 #include <colorspace_fragment>
 }`,
  })
  const mesh = new T.Mesh(panel, mat)
  mesh.frustumCulled = false
  return mesh
}
export class DeltaLand {
  private levee = false
  private falls
  private ground
  private pool
  private patches: Patch[] = []
  constructor(
    scene: T.Scene,
    private p: PoolSet,
    paint: Paints
  ) {
    const g = new T.PlaneGeometry(172, 172, 206, 206).rotateX(-Math.PI / 2)
    const q = g.getAttribute('position'),
      mask = [],
      cover = []
    for (let i = 0; i < q.count; i++) {
      const h = bed(q.getX(i), q.getZ(i))
      q.setY(i, h)
      mask.push(0.97, h > 2.4 ? 1 : 0)
      cover.push(0, Math.max(0, 1 - Math.abs(h) * 0.79), 0, Math.min(1, Math.max(0, h - 1.5)))
    }
    g.setAttribute('cover', new T.Float32BufferAttribute(cover, 4))
    g.setAttribute('mask', new T.Float32BufferAttribute(mask, 2))
    g.computeVertexNormals()
    const soil = earth(paint)
    soil.vertexShader = soil.vertexShader.replace('life=valley(position.xz);', 'life=vec4(.76,.0,.0,.0);')
    soil.fragmentShader = soil.fragmentShader.replace('float green=clamp(.12+', 'float green=clamp(.66+')
    soil.fragmentShader = soil.fragmentShader.replace(
      'soil=mix(soil,soot,ash);',
      `
 float ridge=pos.y+.65*sin(.151*pos.x+.083*pos.z)+.17*wash.g;
 vec3 sandstone=mix(vec3(.179,.049,.031),vec3(.656,.237,.098),smoothstep(-.8,.4,sin(ridge*2.8)+.44*stroke.r));
 sandstone+=vec3(.18,.134,.077)*smoothstep(.6,.95,sin(ridge*7.)+.24*grain.r);
 soil=mix(soil,sandstone*(.56+.8*stroke.r),smoothstep(2.32,3.5,pos.y));
 `
    )
    this.ground = new T.Mesh(g, soil)
    this.pool = new T.Mesh(g, water(paint, true))
    this.falls = cascade(paint)
    scene.add(this.ground, this.pool, this.falls)
    const leaves = foliage(p, paint, false)
    leaves.vertexShader = leaves.vertexShader.replace(
      'life=valley(instanceMatrix[3].xz);',
      'life=vec4(.77,.0,.0,.0);'
    )
    p.add('drush', reeds(false), 480, leaves)
    p.add('dfan', reeds(true), 360, leaves)
    p.add('dlily', lilies(), 300)
    p.add('dwall', outcrop(), 210)
    p.add('dlog', log(), 64)
    const foam = new Shape()
    foam.rod([0, 0, 0], [0, 0.42, 0], 0.42, 0.17, '#d8f8f2', 6, 0.86)
    p.add('dfoam', foam, 420)
    const rng = random(72854)
    for (let i = 0; i < 3150; i++) {
      const x = rng() * 132 - 66,
        z = rng() * 144 - 72,
        y = bed(x, z),
        angle = rng() * 6.28
      const size = 0.51 + rng() * 0.71
      let key = 'brush'
      if (y > 2.5) continue
      else if (y < 0.07 && z > -15 && y > -0.82 && i % 2) key = 'dlily'
      else if (y < -0.55) continue
      else if (y > 0.4 && i % 11 === 0) key = 'lod-tree' + (i % 3)
      else if (y < 0.34) key = i % 3 ? 'drush' : 'dfan'
      else if (i % 4 === 1) key = 'sprig'
      else if (i % 5 === 0) key = 'bloom'
      else if (i % 2 === 1) key = 'lod-rock' + (i % 3)
      if (dist(banks[gate], { x, z }) < 10.1 && key.startsWith('lod-')) continue
      if (banks.some((b) => dist(b, { x, z }) < 3.7) && key !== 'dlily') continue
      this.patches.push({ x, z, y, key, size, angle })
    }
    // Keep the family lane open and edge the two inlets with water plants.
    for (let i = 0; i < 280; i++) {
      const x = banks[gate].x - 14 + 29 * rng(),
        z = banks[gate].z - 16 + 24 * rng()
      const y = bed(x, z)
      if (y > 0.46 || (y < -0.65 && i % 3)) continue
      const key = y < -0.29 ? 'dlily' : i % 3 ? 'drush' : 'dfan'
      this.patches.push({ x, z, y, key, size: 0.63 + rng() * 0.59, angle: rng() * 6.28 })
    }
    for (let i = 0; i < 76; i++) {
      const z = -71 + i * 0.99,
        x = (i % 2 ? -1 : 1) * (37 + Math.max(0, z + 40) * 0.56 + rng() * 4)
      this.patches.push({ x, z, y: bed(x, z) - 3, key: 'dwall', size: 2 + rng() * 2, angle: rng() * 5 })
    }
  }
  visible(on: boolean) {
    this.falls.visible = this.pool.visible = this.ground.visible = on
  }
  frame(s: Savanna, cam: T.PerspectiveCamera, light: boolean, motion: boolean) {
    const p = this.p,
      d = s.delta!,
      t = motion ? s.t : 0
    if (this.levee !== d.reinforced) {
      this.levee = d.reinforced
      const g = this.ground.geometry,
        position = g.getAttribute('position'),
        site = banks[1]
      for (let n = 0; n < position.count; n++) {
        const x = position.getX(n),
          z = position.getZ(n)
        if (Math.abs(x - site.x) <= 8 && Math.abs(z - site.z) <= 8) position.setY(n, bed(x, z, this.levee))
      }
      position.needsUpdate = true
      g.computeVertexNormals()
      for (const a of this.patches) if (dist(site, a) < 8) a.y = bed(a.x, a.z, this.levee)
    }
    this.pool.material.uniforms.level.value = d.flood
    // Preserve a clear corridor between camera and subject, even on a wooded island.
    const lead = s.animals[0],
      vx = cam.position.x - lead.x,
      vz = cam.position.z - lead.z
    const visible = (x: number, z: number, w: number) => {
      const f = ((x - lead.x) * vx + (z - lead.z) * vz) / Math.max(0.1, vx * vx + vz * vz)
      if (f < -0.09 || f > 1.6) return true
      return (x - lead.x - vx * f) ** 2 + (z - lead.z - vz * f) ** 2 > w * w
    }
    for (const a of this.patches) {
      const { key, x, y, z, angle, size } = a
      const r = (x - cam.position.x) ** 2 + (z - cam.position.z) ** 2
      const tall = key === 'dwall' || key.startsWith('lod-tree')
      if (!tall && r > (light ? 1156 : 2809)) continue
      if (key === 'dlily' && (y > d.flood - 0.06 || d.flood - y > 1.5)) continue
      if (!tall && r < 7) continue
      if (tall && !visible(x, z, key === 'dwall' ? 4 : 5.2 * size)) continue
      if (!tall && r < 230 && key !== 'dlily' && !visible(x, z, 1.56 * size)) continue
      p.get(key).put(x, key === 'dlily' ? d.flood + 0.026 : y, z, angle, size)
    }
    for (let i = 0; i < 3; i++) {
      const b = banks[i]
      for (let n = 0; n < 5; n++) {
        const a = n * 1.257,
          x = b.x + sin(a) * 5,
          z = b.z + cos(a) * 5
        if (i === d.den || (d.reinforced && i === 1)) p.get('dlog').put(x, bed(x, z, d.reinforced), z, a, 0.8)
        if ((i === 0 || i === 2) && visible(x, z, 6.2))
          p.get('tree' + (n % 3)).put(x, bed(x, z) - 0.1, z, a, 1.37)
      }
    }
    if (!d.drained)
      for (let i = 0; i < 6; i++)
        p.get('dlog').put(i - 2, Math.max(d.flood, -0.15) + i * 0.04, -21 + sin(i), i * 0.69, 1.22)
    for (let i = 0; i < 18; i++) {
      const x = i * 0.53 - 4.13,
        z = -69 + sin(i * 13) * 0.29
      for (let j = 0; j < 5; j++) {
        const u = (t * 1.24 + j / 5 + i * 0.281) % 1
        p.get('dfoam').put(
          x + 0.41 * cos(i * 3 + j),
          d.flood + sin(u * 3.14) * (0.08 + 0.32 * cos(i)) + 0.06,
          z + 1.6 + u * (3.8 + 0.67 * cos(i)),
          i,
          1.3 - u,
          0.62,
          1.79 - u
        )
      }
    }
  }
  dispose() {
    this.ground.geometry.dispose()
    this.falls.removeFromParent()
    this.falls.geometry.dispose()
    this.falls.material.dispose()
    for (const m of [this.ground, this.pool]) {
      m.removeFromParent()
      m.material.dispose()
    }
  }
}
export class DeltaCast {
  private cast = new Map<number, Animal>()
  frame(s: Savanna, draw: (a: Animal) => void) {
    const d = s.delta!,
      t = d.clock
    for (const a of herd(s)) draw(a)
    const show = (
      id: number,
      kind: Kind,
      q: Point,
      yaw: number,
      action: Animal['action'] = 'walk',
      age = 1,
      speed = 1.8
    ) => {
      let a = this.cast.get(id)
      if (!a || a.kind !== kind) {
        a = visitor(-501 - id, age, '', kind, kind === 'croc' || kind === 'hyena' ? 'hunter' : 'wild')
        this.cast.set(id, a)
      }
      Object.assign(a, {
        x: q.x,
        z: q.z,
        yaw,
        action,
        speed,
        age,
        phase: (t * 4 + id) % 6.283,
        aim: { x: q.x, z: q.z },
      })
      draw(a)
    }
    for (let i = 0; i < 5; i++) {
      const q = stalker(d, i),
        c = d.strike
      if (!q) continue
      if (d.jaws?.[i]?.stun) show(i, 'croc', q, 1.5, 'stun')
      else if (c?.id === i) show(i, 'croc', c, facing(c.from, c.to), c.t > 2 ? 'pounce' : 'warn')
      else if (depth(d, q) > 0.2) show(i, 'croc', q, 0.2 * sin(t), 'walk', 1, 0.4)
    }
    const r = d.raid
    if (r)
      show(7, s.pride ? 'hyena' : 'buffalo', r, facing(r, banks[r.target]), r.phase > 1 ? 'warn' : 'charge')
    if (d.companion)
      show(
        8,
        d.story === 1 ? 'buffalo' : s.pride && d.story === 6 ? 'lion' : 'gnu',
        d.companion,
        facing(d.companion, s.animals[0]),
        'walk',
        d.story === 1 ? 0.19 : 1
      )
    if (d.prey) show(9, 'gazelle', d.prey, facing(s.animals[0], d.prey), d.prey.bolt ? 'run' : 'graze')
    for (let i = 0; i < 16; i++) {
      const b = banks[[6, 10, 11, 4, 9, 8, 0, 1][i % 8]],
        a = i * 3.8 + t * 0.13
      show(
        i + 10,
        i % 8 < 4 ? 'egret' : i % 8 === 5 ? 'elephant' : i % 8 === 4 ? 'buffalo' : 'zebra',
        { x: b.x + 7 * sin(a), z: b.z + 6 * cos(a) },
        a + Math.PI / 2
      )
    }
  }
}
const mint = new T.Color('#a1fce2'),
  red = new T.Color('#ff5426'),
  gold = new T.Color('#ffdf70'),
  white = new T.Color('#fff6d7')
export function deltaMarks(s: Savanna, paths: Paths, t: number) {
  const d = s.delta!,
    p = s.animals[0],
    r = d.raid,
    c = d.strike
  const b = banks[objective(s).id]
  if (d.swim) {
    const a = eddy(d)
    paths.ring(a, 3.2, 0.21, gold, 1)
    paths.ring(a, 0.56 + ((t * 0.9) % 2.55), 0.09, white, 0.95)
    paths.strip(p, a, -0.056, 0.056, gold, 0.54)
  } else paths.ring(b, 4.2, 0.118, mint, 0.84)
  if (s.destination) paths.ring(s.destination, 0.72, 0.085, white, 0.88)
  if (d.prey) paths.ring(d.prey, 1.74, 0.12, gold, 0.94)
  if (d.companion) paths.ring(d.companion, 1.64, 0.082, mint, 0.85)
  if (r) paths.ring(r, 1.91, r.phase > 1.1 ? 0.26 : 0.11, r.phase > 1.1 ? gold : red, 0.94)
  if (c) {
    paths.strip(c.from, c.to, -1.7, 1.7, red, 0.31)
    for (const dir of [-1, 1]) paths.strip(c.from, c.to, dir * 1.64, dir * 1.74, red, 0.94)
    for (let j = 0; j < 3; j++) paths.ring(c, 0.53 + ((t * 2 + j * 0.79) % 2.3), 0.09, white, 0.86)
  }
  for (let i = 0; i < 23; i++) {
    const z = -65 + ((i * 5.6 + t * zRate(i)) % 128),
      x = river(z) + sin(i * 42) * 2.66
    if (dist(p, { x, z }) > 43 || depth(d, { x, z }) < 0.3) continue
    for (const dir of [-1, 1])
      paths.strip({ x: x + dir * 0.43, z: z - 0.91 }, { x, z }, -0.036, 0.036, mint, 0.54)
  }
  for (const a of herd(s))
    if (depth(d, a) > 0.13) paths.ring(a, 0.63 + ((t + a.id * 0.49) % 1.2), 0.054, white, 0.42)
}
function zRate(i: number) {
  return 2.1 + 0.49 * Math.sin(i)
}
