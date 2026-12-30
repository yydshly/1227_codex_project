import * as T from 'three'
import { random, clamp } from '../core/math'
import type { Run } from '../core/run'
import type { Light } from './pool'
import { trail, prairie, season } from './earth'

const colors = {
  savanna: ['#451c29', '#ab3f19', '#ffad25', '#ffeb97'],
  ancient: ['#0e2b2a', '#2b642f', '#91bd36', '#fff083'],
  sky: ['#483244', '#774564', '#a65a25', '#ffc14d'],
  ocean: ['#092942', '#0c646a', '#15caac', '#67f8da'],
  tundra: ['#324562', '#607487', '#b3dfff', '#fffafe'],
}
function material(r: Run, l: Light, weather: T.Vector4) {
  const [root, stem, flag, tip] = colors[r.world.id].map((c) => new T.Color(c))
  return new T.ShaderMaterial({
    uniforms: {
      ...l,
      root: { value: root },
      stem: { value: stem },
      flag: { value: flag },
      tip: { value: tip },
      herd: { value: new T.Vector3() },
      weather: { value: weather },
      breeze: { value: 1 },
    },
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 anchor;
      attribute vec4 wind;
      attribute float rank;
      attribute vec3 pressure;
      uniform vec4 weather;
      uniform float clock,moon,breeze;
      uniform vec3 root,stem,flag,tip,mist,sun,tint,fill,herd;
      uniform vec2 horizon;
      varying vec3 ink;
      varying vec4 receiver;
      uniform mat4 shadowMatrix;
      void main(){
        vec2 place=anchor.xz;
        vec2 s=place-herd.xy;
        float gap=abs(s.y);
        float cutoff=19.+(1.-rank)*46.;
        float amount=rank<.46?1.:1.-smoothstep(cutoff-8.,cutoff,gap);
        float fullness=abs(uv.y)>.01?1.-smoothstep(15.,26.,gap):1.;
        float height=1.-.92*pressure.x;
        vec3 p=position;
        float swing=sin(place.x*.79+place.y*.27+clock*1.83);
        float gust=sin(place.x*1.37+place.y*1.73-clock*3.2);
        float windmill=.1+.11*swing+.06*gust;
        p.xz=mat2(wind.x,wind.y,-wind.y,wind.x)*p.xz;
        p.x+=anchor.w*position.y*windmill*breeze;
        p.xz+=pressure.yz*anchor.w*max(0.,position.y)*1.25;
        p.y*=anchor.w*height;
        float fade=amount*fullness*(1.-smoothstep(33.,51.,gap));
        if(herd.z<.0){
          float bank=smoothstep(9.4,11.21,length(s));
          fade*=bank;
          p.xz*=bank;
        }
        ${
          r.world.id === 'ocean'
            ? `
          float shoal=1.-smoothstep(12.,27.,length(cameraPosition-anchor.xyz));
          p.xz*=shoal;
          fade*=shoal;
        `
            : ''
        }
        p.y=mix(-.19,p.y,fade);
        vec4 pos=vec4(p+anchor.xyz,1.);
        vec4 eye=viewMatrix*pos;
        float nearView=1.-smoothstep(5.,43.,-eye.z);
        float k=wind.z+.16*uv.x+(.14*swing+.06*gust)*breeze;
        vec3 base=mix(root,stem,clamp(k,0.,1.));
        vec3 light=mix(stem,flag,clamp(.3+k,0.,1.));
        light=mix(light,tip,clamp(k-.64+max(0.,uv.y)*.71,0.,.97)*(.69+.31*nearView));
        ${
          r.world.id === 'savanna'
            ? `
          base=mix(base,vec3(.052,.18,.063),wind.w);
          light=mix(light,vec3(.27,.56,.084)+.16*k,wind.w);
        `
            : ''
        }
        float lum=.74+.23*k+.2*uv.x;
        ink=mix(base,light,min(1.,position.y*1.53))*lum;
        ink=mix(ink,(base+light)*.51,.37*(1.-nearView));
        ink*=mix(vec3(1.),tint*.72+fill*.51,.28);
        ink*=mix(vec3(1.),vec3(.58,.73,.79),weather.y);
        ink*=1.-.23*pressure.x;
        ${
          r.world.id === 'tundra'
            ? 'ink=mix(ink,vec3(.77,.91,1.),weather.z*.57);'
            : r.world.id === 'ancient'
              ? 'ink=mix(ink,vec3(.118,.093,.101),weather.z*.42);'
              : ''
        }
        ink*=mix(vec3(1.),vec3(.23,.42,.90),moon);
        ink=mix(ink,mist,smoothstep(horizon.x*.94,horizon.y,-eye.z));
        receiver=shadowMatrix*pos;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec3 ink;
      varying vec4 receiver;
      uniform sampler2D occlusion;
      uniform float castAmount;
      void main(){
        vec3 c=ink;
        if(castAmount>.01){
          vec3 q=receiver.xyz*.5+.5;
          float vis=clamp((.5-max(abs(q.x-.5),abs(q.y-.5)))*14.,0.,1.);
          if(vis>.0&&q.z<1.)c*=mix(vec3(1.),vec3(.37,.47,.71),step(texture2D(occlusion,q.xy).x,q.z-.0017)*vis*castAmount);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
}
// An irregular clump of separate upright tapering blades, plus thin seed heads.
// Keep the shortest stems in the first range for compact drawing.
function clump(r: Run) {
  const rng = random(9242),
    ancient = r.world.id === 'ancient',
    ocean = r.world.id === 'ocean'
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const stems = []
  for (let i = 0; i < 13; i++) {
    const a = i * 2.398,
      c = Math.cos(a),
      s = Math.sin(a),
      d = 0.51 * Math.sqrt(rng())
    const x = d * c,
      z = s * d,
      twist = a + 0.4 * rng(),
      length = 0.57 + 0.53 * rng() - 0.21 * d
    const thick = (0.031 + 0.036 * rng()) * (ancient ? 2.21 : ocean ? 1.4 : 1)
    const u = Math.sin(twist) * thick,
      v = -Math.cos(twist) * thick
    const bent = 0.12 + 0.33 * rng(),
      dx = x + bent * c,
      dz = z + bent * s
    const tone = rng()
    const n = positions.length / 3
    if (i < 9 && !ancient && !ocean) {
      positions.push(x - u, -0.136, z - v, x + u, -0.136, z + v, dx, length, dz)
      uv.push(tone, 0, tone, 0, tone, 0)
      indices.push(n, n + 1, n + 2)
    } else {
      const k = ancient ? 1.8 : 0.75
      const hx = x + 0.23 * c * bent,
        hz = z + 0.23 * s * bent
      positions.push(
        x - u,
        -0.16,
        z - v,
        x + u,
        -0.16,
        z + v,
        hx - u * k,
        length * 0.58,
        hz - v * k,
        hx + u * k,
        length * 0.58,
        hz + v * k,
        dx,
        length,
        dz
      )
      const fine = i < 9 ? 0 : -1
      uv.push(tone, fine, tone, fine, tone, fine, tone, fine, tone, fine)
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4)
    }
    if (i === 10 || i === 12) stems.push({ dx, length, dz, c, s })
  }
  if (!ancient && !ocean)
    for (const { dx, length, dz, c, s } of stems) {
      const n = positions.length / 3
      positions.push(
        dx - 0.02 * s,
        length - 0.09,
        dz + 0.02 * c,
        dx + 0.04 * s,
        length - 0.09,
        dz - 0.04 * c,
        dx + 0.09 * c,
        length + 0.149,
        dz + 0.09 * s
      )
      uv.push(0.87, 0.19, 0.95, 0.56, 1, 0.72)
      indices.push(n, n + 1, n + 2)
    }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  return g
}
type Patch = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
export class Meadow {
  readonly blades: T.ShaderMaterial
  readonly tile: T.InstancedBufferGeometry
  constructor(
    private r: Run,
    l: Light,
    private weather: T.Vector4
  ) {
    this.blades = material(r, l, weather)
    this.tile = clump(r)
  }
  create(
    from: number,
    len: number,
    heightAt: (x: number, s: number) => number,
    wet: (x: number, s: number) => number
  ) {
    const r = this.r,
      id = r.world.id
    if (id === 'sky') return
    const frozen = id === 'tundra',
      green = id === 'ancient',
      deep = id === 'ocean'
    const rng = random(from * 33719 + r.config.seed + 127)
    const centers: number[] = [],
      sway: number[] = []
    const count = frozen ? 270 : deep ? 623 : green ? 1080 : 1790
    for (let i = 0; i < count; i++) {
      const s = from + rng() * len
      const x = (rng() - 0.5) * 44
      const bank = wet(x, s)
      if (bank > 0.153) continue
      const density = prairie(x, s)
      const fringe = clamp((Math.abs(x) - 7) * 0.107, 0, 1)
      const path = clamp((Math.abs(x - trail(s)) - 1.5) * 0.23, 0, 1)
      const flat = deep ? 1 : path
      const t = fringe * 0.61 + flat * 0.39
      const windbreak = (0.32 + 0.9 * density) * (0.52 + 0.65 * t)
      if (rng() > (0.21 + 0.96 * t) * (0.64 + 0.69 * density)) continue
      const h =
        (0.26 + 0.87 * t * t + 0.27 * rng()) * windbreak * (frozen ? 0.44 : deep ? 1.45 : green ? 1.22 : 1)
      const w = (0.46 + 0.82 * t + 0.36 * rng()) * (green ? 1.26 : 1)
      const a = 6.28 * rng(),
        tone = density * 0.74 + 0.43 * rng() - 0.03
      const y = heightAt(x, s)
      centers.push(x, y - 0.026, -s, h)
      sway.push(w * Math.cos(a), w * Math.sin(a), tone, season(s, r.path.length))
    }
    const geometry = this.tile.clone()
    geometry.setAttribute('anchor', new T.InstancedBufferAttribute(new Float32Array(centers), 4))
    geometry.setAttribute('wind', new T.InstancedBufferAttribute(new Float32Array(sway), 4))
    geometry.setAttribute(
      'pressure',
      new T.InstancedBufferAttribute(new Float32Array(centers.length * 0.75), 3).setUsage(T.DynamicDrawUsage)
    )
    geometry.setAttribute(
      'rank',
      new T.InstancedBufferAttribute(
        Float32Array.from({ length: centers.length / 4 }, (_, i) => (i * 4) / centers.length),
        1
      )
    )
    geometry.instanceCount = centers.length / 4
    geometry.boundingSphere = new T.Sphere(
      new T.Vector3(0, 0, -from - len * 0.5),
      Math.hypot(25, len * 0.5, 9)
    )
    return new T.Mesh(geometry, this.blades)
  }
  frame(light: boolean, motion: boolean) {
    const { r, blades } = this
    blades.uniforms.herd.value.set(
      r.action?.arena ? 0 : r.x,
      -r.s,
      r.action?.arena ? -1 : 0.55 * Math.sqrt(r.group.length)
    )
    blades.uniforms.breeze.value = motion
      ? (1 + 0.67 * this.weather.x + 0.23 * this.weather.y) * (light ? 0.89 : 1)
      : 0
  }
  level(m: Patch, d: number, low: boolean) {
    const distance = Math.abs(d)
    m.visible = distance < 68
    const g = m.geometry
    if (!m.visible) return
    const count = g.getAttribute('anchor').count
    const t = 1 - 0.54 * clamp((distance - 35) / 25, 0, 1)
    g.instanceCount = Math.floor(count * Math.min(t, low ? 0.56 : 1))
    const curved = this.r.world.id === 'ancient' || this.r.world.id === 'ocean'
    g.setDrawRange(0, low || distance > 43 ? (curved ? (low ? 45 : 81) : 27) : Infinity)
  }
  dispose() {
    this.blades.dispose()
    this.tile.dispose()
  }
}
