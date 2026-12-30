import * as T from 'three'
import { clamp, random } from '../core/math'
import type { Savanna } from './model'
import type { Pool, PoolSet } from '../view/pool'
import { mapSites, path, ramp, type Field } from './terrainField'
import { sampleCell } from './terrainEco'
import { throughGrass, type Paints } from './terrainPaint'
import { roadsideVisibility } from './roadArt'

function stems() {
  const rand = random(6062)
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const point = (x: number, y: number, z: number, l: number, w: number) => {
    pos.push(x, y, z)
    uv.push(l, w)
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996,
      c = Math.cos(a),
      s = Math.sin(a),
      r = Math.sqrt(rand()) * 0.426
    const x = c * r,
      z = s * r,
      h = 0.61 + rand() * 0.45 - r * 0.33
    const bend = 0.12 + rand() * 0.2,
      dx = bend * c,
      dz = bend * s
    const w = 0.033 + rand() * 0.048,
      u = -w * s,
      v = w * c,
      lum = rand(),
      n = pos.length / 3
    point(x - u, -0.193, z - v, lum, 0)
    point(x + u, -0.193, z + v, lum, 0)
    if (i < 9) {
      point(x + dx, h, z + dz, lum, 0)
      idx.push(n, n + 1, n + 2)
    } else {
      point(x - u * 0.48 + dx * 0.3, h * 0.61, z - v * 0.48 + dz * 0.3, lum, 0)
      point(x + u * 0.48 + dx * 0.3, h * 0.61, z + v * 0.48 + dz * 0.3, lum, 0)
      point(x + dx, h, z + dz, lum, 0)
      idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4)
    }
  }
  // Occasional long seed-bearing stems break up the clump silhouette.
  for (let i = 0; i < 2; i++) {
    const n = pos.length / 3,
      x = i ? 0.23 : -0.19,
      z = i ? -0.11 : 0.21,
      h = i ? 1.19 : 1.28
    point(x - 0.016, -0.16, z, 0.68, 0)
    point(x + 0.016, -0.16, z + 0.016, 0.68, 0)
    point(x + 0.136, h - 0.141, z, 0.81, 0)
    point(x + 0.056, h - 0.098, z - 0.036, 0.83, 1)
    point(x + 0.206, h + 0.016, z + 0.026, 1, 1)
    point(x + 0.208, h + 0.134, z + 0.012, 1, 1)
    idx.push(n, n + 1, n + 2, n + 2, n + 3, n + 4, n + 3, n + 5, n + 4)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

function material(p: Paints) {
  return new T.ShaderMaterial({
    uniforms: p,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 clump;
      uniform vec4 tracks[6],weather;
      uniform vec3 sun,fill,mist,tint;
      uniform vec2 horizon;
      uniform float moon,clock;
      uniform mat4 shadowMatrix;
      varying vec3 ink;
      varying vec4 receiver;
      ${throughGrass}
      void main(){
        vec3 place=instanceMatrix[3].xyz;
        vec2 g=place.xz;
        vec3 tip=mat3(instanceMatrix)*position;
        float h=max(.0,position.y),t=clock*weather.w;
        float breeze=sin(.592*g.x+.299*g.y+t*1.76);
        float gust=sin(1.41*g.x-.762*g.y+t*2.82);
        float sway=.092+.12*breeze+.062*gust;
        tip.x+=h*sway*(1.+.66*weather.y)*(.33+instanceMatrix[1][1]);
        tip.z+=h*.061*gust;
        vec2 bend=vec2(0.);
        float flatten=0.;
        for(int i=0;i<6;i++){
          vec2 d=g-tracks[i].xy;
          float need=1.-smoothstep(.04,1.65,dot(d,d));
          flatten=max(flatten,need);
          bend+=need*d;
        }
        tip.xz+=bend*h*.84;
        float screen=parting(place,1.31*instanceMatrix[1][1]);
        tip.y*=1.-max(.79*flatten,.92*screen);
        vec4 point=vec4(place+tip,1.);
        vec4 v=viewMatrix*point;
        receiver=shadowMatrix*point;
        float rank=clamp(clump.x+.083*breeze+.07*gust+.18*(uv.x-.5),0.,1.);
        float fresh=clamp(clump.y+.47*weather.y*(1.-clump.z)-.17*weather.x,0.,1.);
        vec3 root=mix(vec3(.183,.047,.035),vec3(.527,.147,.031),rank);
        vec3 light=mix(vec3(.722,.252,.019),vec3(1.06,.769,.197),rank);
        root=mix(root,vec3(.039,.126,.028)+.047*rank,fresh);
        light=mix(light,mix(vec3(.138,.324,.025),vec3(.574,.772,.106),rank),fresh);
        light=mix(light,vec3(1.,.855,.426),.81*uv.y);
        ink=mix(root,light,clamp(1.31*h,.0,1.));
        vec3 straw=mix(vec3(.194,.081,.039),vec3(.904,.573,.235),clamp(h+.18*uv.x,0.,1.));
        ink=mix(ink,straw,clump.z*.802);
        ink=mix(ink,mix(vec3(.031,.017,.021),vec3(.166,.122,.095),h),clump.w);
        float back=max(.0,dot(normalize(point.xyz-cameraPosition),sun));
        ink*=.64+.44*rank+.21*uv.x-.17*flatten+.18*back*h;
        ink*=mix(vec3(1.),.56*tint+.58*fill,.58);
        ink*=mix(vec3(1.),vec3(.46,.7,.81),weather.y);
        ink=mix(ink,ink*vec3(.16,.35,.82)+vec3(.009,.014,.041),moon);
        ink=mix(ink,mist*(.69+.31*back),smoothstep(horizon.x,horizon.y,-v.z));
        gl_Position=projectionMatrix*v;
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
          if(vis>.0&&q.z<1.) c*=mix(vec3(1.),vec3(.369,.421,.69),
            step(texture2D(occlusion,q.xy).x,q.z-.00121)*vis*castAmount);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
}

type Plot = { x: number; z: number; instances: Float32Array }
export class Grass {
  private plots: Plot[] = []
  private clump: T.InstancedBufferAttribute
  private pool: Pool
  constructor(p: PoolSet, field: Field, paint: Paints) {
    const geometry = stems()
    const count = 12800
    this.clump = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    this.clump.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('clump', this.clump)
    this.pool = p.add('wildGrass', geometry, count, material(paint))
    const rng = random(87260)
    // The same seed is used regardless of camera and quality settings.
    // Store tile data compactly; only nearby, visible clumps get an instance.
    for (let i = -100; i < 100; i += 10)
      for (let j = -100; j < 100; j += 10) {
        const nearby = mapSites.filter(
          (s) => Math.abs(s.x - i - 5) < s.r + 7 && Math.abs(s.z - j - 5) < s.r + 7
        )
        const data: number[] = []
        for (let m = 0; m < 300; m++) {
          const x = i + 10 * rng(),
            z = j + 10 * rng(),
            y = field.height(x, z)
          if (y < 0.052) continue
          const rank = rng()
          const patch = clamp(
            0.5 +
              0.17 * Math.sin(0.78 * x + 0.26 * z) +
              0.18 * Math.cos(0.27 * x - 0.94 * z) +
              0.22 * Math.sin(0.33 * z + 0.16 * x),
            0,
            1
          )
          let height = 0.145 + 0.25 * rng() + patch * 0.334
          let fresh = 0.47 * ramp(y, 0.62, 0.034)
          let crop = -1,
            lane = path(x, z)
          for (const site of nearby) {
            const f = ((site.x - x) ** 2 + (site.z - z) ** 2) / site.r ** 2
            if (f > 1.28) continue
            if (site.kind === 'rock' || site.kind === 'salt' || site.kind === 'den')
              lane = Math.max(lane, ramp(f, 1.28, 0.55))
            if (site.kind === 'grass') {
              const vigor = ramp(f, 1.2, 0.53)
              crop = site.id
              height += vigor * (0.48 + 0.49 * patch)
              fresh = vigor
              lane *= 1 - vigor
            }
          }
          if (rank < lane * 0.86 || rank < 0.34 - 0.56 * patch) continue
          height *= 1 - 0.76 * lane
          if (height < 0.098) continue
          data.push(x, y, z, height, rng() * 6.283, patch * 0.73 + 0.27 * rng(), fresh, crop, rank)
        }
        this.plots.push({ x: i + 5, z: j + 5, instances: Float32Array.from(data) })
      }
  }
  frame(s: Savanna, cam: T.Camera, low: boolean, samples: Uint8Array) {
    const eye = cam.position,
      p = this.pool
    const range = low ? 37 : 46
    const wide = eye.y > 11
    p.mesh.geometry.setDrawRange(0, low || wide ? 27 : Infinity)
    const reach = (range + 8) ** 2
    // Trampled grass makes a nest, a fallen gazelle or the muddy edge of a
    // pool readable in tall meadows. Only affect tiles touching the encounter.
    const event = s.road?.event
    const bend = event ? roadsideVisibility(event) : 0
    for (const plot of this.plots) {
      if ((plot.x - eye.x) ** 2 + (plot.z - eye.z) ** 2 > reach) continue
      const nearby = event && Math.abs(plot.x - event.x) < 10 && Math.abs(plot.z - event.z) < 10
      const a = plot.instances
      for (let i = 0; i < a.length; i += 9) {
        const x = a[i],
          y = a[i + 1],
          z = a[i + 2],
          crop = a[i + 7],
          rank = a[i + 8]
        const d = (eye.x - x) ** 2 + (eye.z - z) ** 2
        const cutoff = (low ? 21 : 19) + (range - (low ? 21 : 19)) * rank
        if (d >= cutoff * cutoff || ((low || wide) && rank < 0.32)) continue
        let h = a[i + 3] * ramp(d, cutoff * cutoff, (cutoff - 6) ** 2)
        if (h < 0.026) continue
        const cell = sampleCell(x, z)
        const wet = samples[cell] / 255,
          pressure = samples[cell + 1] / 255,
          ash = samples[cell + 2] / 255
        const arid = ramp(wet, 0.57, 0.07),
          green = ramp(wet, 0.75, 0.99)
        h *= (1 - 0.32 * arid + 0.095 * green) * (1 - 0.87 * ash) * (1 - 0.33 * pressure)
        let fresh = (a[i + 6] + 0.69 * green) * (1 - 0.73 * arid) * (1 - 0.56 * pressure)
        let withered = arid + 0.51 * pressure
        if (crop >= 0) {
          const food = clamp(s.sites[crop].stock * 0.01, 0, 1)
          if (food < 0.32 && rank < (0.32 - food) * 1.84) continue
          h *= 0.058 + 0.942 * food
          fresh *= food
          withered += ramp(food, 0.43, 0.06)
        } else if (samples[cell + 3]) {
          const flattened = samples[cell + 3] / 255
          h *= 1 - 0.93 * flattened
          fresh *= 1 - flattened
          withered += flattened
        }
        if (nearby) {
          const ground = (x - event.x) ** 2 + (z - event.z) ** 2
          h *= 1 - 0.94 * bend * ramp(ground, 21, 5)
        }
        if (h < 0.026) continue
        const k = p.put(x, y, z, a[i + 4], 0.92, h, 0.92)
        if (k >= 0) this.clump.setXYZW(k, a[i + 5], fresh, Math.min(1, withered), ash)
      }
    }
    if (p.mesh.count) {
      this.clump.clearUpdateRanges()
      this.clump.addUpdateRange(0, 4 * p.mesh.count)
      this.clump.needsUpdate = true
    }
  }
}
