import * as T from 'three'
import { random } from '../core/math'
import { savanna } from '../data/savanna'
import { umbrella, border, blossom, forage } from '../view/canopy'
import { boulder } from '../view/flora'
import type { PoolSet } from '../view/pool'
import type { Animal, Savanna } from './model'
import { obstacles, type Obstacle } from './sceneryObstacles'
import { mapSites, type Field } from './terrainField'
import { ecologyShader } from './terrainEco'
import { throughGrass, type Paints } from './terrainPaint'
import { Landmarks } from './scenerySites'

// Leaves use the same receiver as the animal meshes. Only the fine tips
// move independently; the principal boughs stay in register with the cast.
export function foliage(p: PoolSet, paint: Paints, trees: boolean) {
  return new T.ShaderMaterial({
    uniforms: paint,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 color;
      uniform vec3 sun,fill,tint,mist,bounce;
      uniform vec2 horizon;
      uniform float moon,clock;
      uniform vec4 weather;
      uniform mat4 shadowMatrix;
      varying vec3 paint;
      varying vec4 shadowPos;
      ${ecologyShader}
      ${trees ? '' : throughGrass}
      void main(){
        vec4 a=instanceMatrix*vec4(position,1.);
        vec4 life=valley(instanceMatrix[3].xz);
        float dry=1.-smoothstep(.06,.58,life.r);
        float newLeaves=smoothstep(.74,.98,life.r);
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        float tip=smoothstep(${trees ? '2.7,4.28' : '.03,.85'},position.y);
        float t=clock*weather.w;
        float gust=sin(.54*a.x+.48*a.z+t*1.8)+.51*cos(1.18*a.z-a.x-t*2.48);
        a.x+=tip*gust*(.066+.063*weather.y);
        a.y+=tip*.023*gust;
        vec3 c=color;
        ${
          trees
            ? `
          float crown=smoothstep(2.76,3.35,position.y)*smoothstep(.095,.196,color.r);
          vec3 olive=vec3(.044,.087,.019)+vec3(.48,.51,.065)*color.r;
          c=mix(c,olive,crown*(.71-.39*weather.x+.24*weather.y));
          c=mix(c,c*vec3(.48,1.24,.68),newLeaves*crown*.91);
          c=mix(c,c*vec3(1.82,.71,.51),dry*crown*.87);
          c=mix(c,c*vec3(.35,.28,.29),life.b);
        `
            : `
          float loss=clamp(.73*life.a+.35*dry+.28*life.g,0.,1.);
          c=mix(c,c*vec3(.63,1.31,.94),newLeaves*(1.-loss));
          c=mix(c,vec3(.34,.148,.056)+.41*color.r,loss);
          c=mix(c,vec3(.036,.024,.022)+.052*color.r,life.b);
          float screen=parting(instanceMatrix[3].xyz,1.32*instanceMatrix[1][1]);
          a.y=mix(a.y,instanceMatrix[3].y,clamp(.86*life.b+.32*dry+.921*screen,.0,.921));
        `
        }
        vec3 viewDir=normalize(cameraPosition-a.xyz);
        float through=pow(max(.0,dot(-viewDir,sun)),6.);
        float key=max(.0,dot(n,sun));
        float sky=.5+.5*n.y;
        float lip=pow(1.-min(1.,abs(dot(n,viewDir))),3.);
        vec3 soft=fill*(.39+.62*sky)+bounce*(.23-.17*sky);
        paint=c*(soft+tint*(.74*key+.19*sky))+.014*sky*fill;
        paint+=tip*tint*through*(.23*key+.16*lip);
        paint*=mix(vec3(1.),vec3(.39,.57,.86),moon);
        vec4 v=viewMatrix*a;
        float fog=smoothstep(horizon.x,horizon.y,-v.z);
        paint=mix(paint,mist*(.71+.29*through),fog);
        paint+=mist*.079*smoothstep(10.,51.,-v.z)*(1.-fog);
        shadowPos=shadowMatrix*a;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: (p.matte as T.ShaderMaterial).fragmentShader,
  })
}

type Prop = { x: number; y: number; z: number; key: string; size: number; angle: number }
type BoulderOrTree = Obstacle & { y: number }
export class Scenery {
  private marks: Landmarks
  private props: Prop[] = []
  private trees: BoulderOrTree[] = []
  constructor(
    private p: PoolSet,
    private floor: Field,
    paint: Paints
  ) {
    const field = this.floor
    const crown = foliage(p, paint, true),
      growth = foliage(p, paint, false)
    for (let i = 0; i < 3; i++) {
      p.add('tree' + i, umbrella(54 + i, false), 80, crown)
      p.add('lod-tree' + i, umbrella(54 + i, true), 185, crown)
      p.add('rock' + i, boulder(savanna, i), 180)
      p.add('lod-rock' + i, boulder(savanna, i, true), 320)
    }
    p.add('brush', border(savanna, 83), 550, growth)
    p.add('bloom', blossom(savanna, 0), 410, growth)
    p.add('gold', blossom(savanna, 1), 410, growth)
    p.add('sprig', forage(savanna), 480, growth)
    this.marks = new Landmarks(p, field, growth)
    const rng = random(72486)
    const add = (key: string, x: number, z: number, size: number) => {
      const y = field.height(x, z)
      if (y > 0.043) this.props.push({ x, y, z, key, size, angle: rng() * 6.283 })
    }
    for (const o of obstacles) {
      this.trees.push({ ...o, y: field.height(o.x, o.z) })
      const count = o.shape === 'rock' ? 8 : 5
      for (let j = 0; j < count; j++) {
        const a = rng() * 6.283,
          d = o.r * (1 + rng())
        add(
          j % 3 === 0 ? 'lod-rock1' : 'brush',
          o.x + Math.sin(a) * d,
          o.z + Math.cos(a) * d,
          j % 3 === 0 ? 0.16 + 0.21 * rng() : 0.72 + 0.7 * rng()
        )
      }
    }
    // Broken silhouettes on the rim, with low saddles between the tors.
    for (let i = 0; i < 4; i++)
      for (let n = 0; n < 90; n++) {
        const edge = (i < 2 ? 1 : -1) * (99.85 + rng() * 8)
        const along = 2.38 * n - 105
        const x = i % 2 ? edge : along,
          z = i % 2 ? along : edge
        if (field.height(x, z) < 0.65) continue
        const size = 1.15 + rng() * 2.75,
          tree = n % 5 === 1
        this.trees.push({
          x,
          z,
          shape: tree ? 'tree' : 'rock',
          size: tree ? 1.59 : size,
          angle: rng() * 6.283,
          variant: n % 3,
          y: field.height(x, z),
          r: size,
        })
      }
    for (let n = 0; n < 410; n++) {
      const x = (rng() - 0.5) * 188,
        z = (rng() - 0.5) * 188
      if (field.height(x, z) < 0.1 || mapSites.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < s.r * s.r))
        continue
      for (let j = 0; j < 7; j++) {
        const a = rng() * 6.28,
          d = rng() * 2
        add(
          n % 3 === 0 ? (n % 2 ? 'bloom' : 'gold') : j % 2 ? 'brush' : 'lod-rock0',
          x + d * Math.sin(a),
          z + d * Math.cos(a),
          n % 3 === 0 ? 0.46 + 0.57 * rng() : j % 2 ? 0.66 + rng() * 0.69 : 0.09 + 0.19 * rng()
        )
      }
    }
  }
  frame(s: Savanna, cam: T.Camera, low: boolean, focus: Animal) {
    this.marks.frame(s, cam, low)
    const eye = cam.position
    const sight = (a: Animal) => {
      const u = a.x - eye.x,
        v = a.z - eye.z
      const len = u * u + v * v + 0.0001
      return { u, v, len, range: (Math.sqrt(len) + 15) ** 2, aim: 1.08 + this.floor.height(a.x, a.z) }
    }
    const rays = [sight(focus)]
    // The action can unfold beyond the mother. An acacia between the
    // family and prey should not hide the whole chase from this camera.
    const team = s.pride?.team
    if (team && team.phase !== 'idle' && focus === s.animals[0]) {
      for (const a of s.animals) if (a.role === 'young' || a.id === team.target) rays.push(sight(a))
    }
    const urgent = s.danger > 0.08 || s.animals.some((a) => a.action === 'warn' || a.action === 'pounce')
    objects: for (const o of this.trees) {
      const dx = o.x - eye.x,
        dz = o.z - eye.z,
        d2 = dx * dx + dz * dz
      if (d2 > (low ? 95 : 121) ** 2) continue
      const tree = o.shape === 'tree',
        size = o.size
      for (const { u, v, len, aim, range } of rays) {
        if (d2 >= range) continue
        const t = Math.min(1, Math.max(0, (dx * u + dz * v) / len))
        const dy = eye.y + (aim - eye.y) * t - o.y
        const gap = (dx - u * t) ** 2 + (dz - v * t) ** 2
        const width = tree ? (dy > 1.55 * size ? 1.72 * size : o.r) : o.r
        if (
          dy < (tree ? 4.64 : 1.76) * size &&
          gap < (width + 0.46 + (urgent ? 3.1 * t : 0)) ** 2 &&
          t < 0.99
        )
          continue objects
        // A wide crown can cut across the camera even though its trunk
        // is nowhere near the player. Test the sightline at canopy height.
        if (tree) {
          const base = o.y + 2.92 * size - 0.87,
            top = o.y + 4.81 * size + 0.87
          const at = eye.y + (aim - eye.y) * t
          const edge = Math.max(base, Math.min(top, at))
          const cut =
            Math.abs(aim - eye.y) < 0.05 ? t : Math.min(1, Math.max(0, (edge - eye.y) / (aim - eye.y)))
          const y = eye.y + (aim - eye.y) * cut
          if (
            y >= base - 0.01 &&
            y <= top + 0.01 &&
            (dx - u * cut) ** 2 + (dz - v * cut) ** 2 < (4.84 * size + 1.06 + (urgent ? 5.5 * cut : 0)) ** 2
          )
            continue objects
        }
      }
      const lod = d2 > (low ? 21 : 39) ** 2 ? 'lod-' : ''
      this.p.get(lod + o.shape + o.variant).put(o.x, o.y, o.z, o.angle, size)
    }
    for (const a of this.props) {
      if ((eye.x - a.x) ** 2 + (eye.z - a.z) ** 2 > (low ? 24 : 38) ** 2) continue
      this.p.get(a.key).put(a.x, a.y, a.z, a.angle, a.size)
    }
  }
}
