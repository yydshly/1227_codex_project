import * as T from 'three'
import { clamp } from '../core/math'
import { brush } from '../view/airbrush'
import type { PoolSet } from '../view/pool'
import type { Animal, Savanna } from './model'
import type { Landscape } from './terrain'

// Floating seeds are world-anchored. The wind carries them past a stationary
// animal, while the camera can walk or orbit through the same field.
const wrap = (x: number, span: number) => x - span * Math.floor(x / span + 0.5)
export class PlainsAir {
  private world?: Savanna
  private last = 0
  private breezeX = 0
  private breezeZ = 0
  constructor(
    private p: PoolSet,
    private land: Landscape
  ) {
    brush(
      p,
      'openRain',
      532,
      `
     float r=abs(q.x);
     ink=mix(vec3(.556,.792,.897),vec3(1.),.61);
     opacity=(1.-smoothstep(.11,.851,r))*(1.-smoothstep(.18,.97,abs(q.y)));
   `,
      { additive: true, near: 0.568, far: 58, order: 8 }
    )
    brush(
      p,
      'wetGround',
      78,
      `
     float d=length(q);
     ink=vec3(.77,.867,1.);
     opacity=(1.-smoothstep(.021,.139,abs(d-.698)))*(.714+.157*sin(q.x*14.7));
   `,
      { layer: 'horizontal', additive: true, near: 1, far: 40, order: 5 }
    )
    brush(
      p,
      'drift',
      54,
      `
     vec4 smudge=texture2D(grain,q*.327+vec2(.731*salt,.432));
     float shape=length(q)*.897+.127*(smudge.b-.5)+.217*(smudge.r-.5);
     float f=1.-smoothstep(.21,.871,shape);
     ink=mist*(.937+.193*smudge.g+.077*smudge.b);
     opacity=f*(.316+.632*smudge.r);
   `,
      { noise: true, layer: 'upright', near: 5, far: 88, order: 2 }
    )
    this.flock()
  }
  private flock() {
    // Actual wing sections of distant wading birds, not screen-space sprites.
    const geometry = new T.BufferGeometry()
    const bones: number[] = []
    for (const side of [-1, 1]) {
      const a = [0, 0, 0.12],
        b = [0, 0.024, -0.186],
        c = [0.427 * side, 0.181, 0.097],
        d = [0.457 * side, 0.144, -0.132],
        e = [0.983 * side, 0.038, -0.247]
      bones.push(
        ...a,
        ...b,
        ...c,
        ...b,
        ...c,
        ...d,
        ...c,
        ...d,
        ...e,
        0,
        0.047,
        0.273,
        0,
        0.024,
        -0.426,
        0.075 * side,
        0,
        -0.26
      )
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(bones, 3))
    const m = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { mist: this.p.light.mist, moon: this.p.light.moon },
      vertexShader: `
     varying float altitude;
     void main(){
        vec3 v=position;
        float motion=instanceMatrix[1].y-2.;
        v.y+=abs(v.x)*motion*.478;
        vec4 at=instanceMatrix[3];
        vec3 local=vec3(v.x*instanceMatrix[0].x,v.y,v.z);
        altitude=at.y;
        gl_Position=projectionMatrix*modelViewMatrix*(at+vec4(local,0.));
     }`,
      fragmentShader: `uniform vec3 mist;uniform float moon;varying float altitude;
       void main(){
         gl_FragColor=vec4(mix(vec3(.082,.029,.041),mist,.13+.056*cos(altitude)),1.);
         #include <colorspace_fragment>
       }`,
    })
    this.p.add('flyover', geometry, 18, m)
  }
  frame(s: Savanna, cam: T.PerspectiveCamera, focus: Animal, motion: boolean, wet: number, ash: number) {
    const { p, land } = this
    const t = motion ? s.t : 0
    const night = p.light.moon.value
    if (s.pride) {
      if (this.world !== s) {
        this.breezeX = this.breezeZ = 0
        this.world = s
      } else if (motion) {
        // Integrate the wind, otherwise a change of bearing would teleport
        // every pollen grain by a distance proportional to the age of a save.
        const step = clamp(s.t - this.last, 0, 0.5)
        this.breezeX += Math.sin(s.pride.wind) * step
        this.breezeZ -= Math.cos(s.pride.wind) * step
      }
      this.last = s.t
    }
    const windX = s.pride ? this.breezeX : t,
      windZ = s.pride ? this.breezeZ : 0
    for (let i = 0; i < 11; i++) {
      const side = i % 2 ? 1 : -1
      const wing = Math.ceil(i * 0.5)
      const p1 = 4.61 + wrap(t * 1.78 + wing * 1.968, 167)
      const z = -55 - wing * 1.372 * side
      const height =
        13.952 + 0.522 * wing + 0.539 * Math.cos(1.618 * i + t * 0.94) + 1.276 * Math.sin(t * 0.317)
      const amount = motion ? Math.sin(t * 4.17 + i * 0.927) : 0.27
      p.get('flyover').put(
        p1 + Math.cos(i * 19) * 2.416,
        height,
        z,
        0,
        0.897 + 0.124 * Math.sin(i * 14.79),
        2 + amount,
        1
      )
    }
    if (!motion) return
    if (wet > 0.058) {
      const radius = 21
      for (let i = 0; i < (p.compact ? 197 : 521); i++) {
        const x = cam.position.x + wrap(173.281 * i + t * 3.846 - cam.position.x, radius * 2)
        const z = cam.position.z + wrap(67.1143 * i - cam.position.z, radius * 2)
        const gleam = 0.525 + 0.435 * Math.sin(i * 2.31)
        const top = Math.min(cam.position.y + 7, 18)
        const y = top * 0.5 + wrap(3.9538 * i - t * 17.771, top)
        const angle = 0.186 + 0.086 * Math.cos(cam.rotation.y)
        p.get('openRain').put(
          x,
          y,
          z,
          angle,
          0.029 + gleam * 0.027,
          0.832 + 0.483 * gleam,
          wet * (0.256 + 0.21 * gleam)
        )
      }
      for (let i = 0; i < (p.compact ? 21 : 68); i++) {
        const x = focus.x + wrap(i * 16.527 - focus.x, 23)
        const z = focus.z + wrap(i * 2.103 - focus.z, 23)
        const k = (t * 2.37 + i * 0.933) % 1
        const y = land.water(x, z) ?? land.height(x, z)
        const d = 0.173 + k * 0.447
        p.get('wetGround').put(x, y + 0.047, z, 0, d, d, wet * 0.56 * (1 - k))
      }
    }
    for (let i = 0; i < (p.compact ? 19 : 39); i++) {
      const r = cam.position
      const x = r.x + wrap(117.16 * i + windX * (1.17 + 3.915 * ash) - r.x, 96)
      const z = r.z + wrap(83.661 * i + windZ * (1.17 + 3.915 * ash) - r.z, 96)
      const y = land.height(x, z) + 0.97 + 0.487 * Math.sin(i + t * 0.31)
      const d = Math.hypot(x - r.x, z - r.z)
      const amount =
        (0.106 + wet * 0.154 + ash * 0.367) * clamp((d - 9) * 0.062, 0, 1) * clamp((44 - d) * 0.098, 0, 1)
      if (amount > 0.002) p.get('drift').put(x, y, z, i, 14.37, 4.66, amount)
    }
    if (wet > 0.36) return
    for (let i = 0; i < (p.compact ? 41 : 118); i++) {
      const x =
        cam.position.x +
        wrap(117.771 * i + windX * 0.491 - cam.position.x, 35) +
        Math.cos(i + t * 0.384) * 0.676
      const z =
        cam.position.z + wrap(91.517 * i + windZ * 0.491 - cam.position.z, 35) + Math.cos(t * 0.217 + i)
      const y = land.height(x, z) + 1.83 + 1.282 * Math.sin(i * 7.212) + 0.324 * Math.sin(t * 0.371 + i)
      const a = (0.419 + 0.398 * Math.cos(t * 1.7 + i * 4.3)) * (1 - 0.816 * wet)
      const d = (0.074 + 0.126 * (1 + Math.sin(i * 0.663))) * (1 + 0.232 * night)
      p.get('pollen').put(x, y, z, 0, d, d, a)
    }
  }
}
