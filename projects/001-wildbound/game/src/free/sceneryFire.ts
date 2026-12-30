import * as T from 'three'
import { random } from '../core/math'
import { Shape, type V } from '../view/shape'
import type { PoolSet } from '../view/pool'
import type { Savanna } from './model'
import { refuge } from './generations'
import type { Field } from './terrainField'
import type { Paints } from './terrainPaint'

function tongue() {
  const shape = new Shape(),
    rng = random(6154)
  for (let j = 0; j < 4; j++) {
    const a = j * 2.4
    const x = j ? 0.341 * cos(a) : 0,
      z = j ? 0.381 * sin(a) : 0
    const h = j ? 0.69 + rng() * 0.56 : 1.67
    const ring = (scale: number, y: number, shift: number): V[] =>
      Array.from({ length: 5 }, (_, k) => [
        x + scale * cos(k * 1.25664 + a) + shift,
        y * h,
        z - scale * sin(k * 1.25664 + a),
      ])
    const palette = ['#ffd934', '#fff497', '#ff8c13', '#ff4419']
    shape.rings(
      [
        ring(0.28, -0.29, 0),
        ring(0.398, 0.16, 0.04),
        ring(0.313, 0.41, -0.08),
        ring(0.179, 0.64, 0.033),
        ring(0.008, 1, 0.123),
      ],
      (k) => palette[k],
      false
    )
  }
  for (let i = 0; i < 15; i++) {
    const x = 1.82 * rng() - 0.91,
      z = 1.62 * rng() - 0.81,
      h = 1.41 + 1.84 * rng()
    shape.face(
      [x - 0.025, h, z - 0.017],
      [x + 0.026, h, z + 0.017],
      [x + 0.071, h + 0.13, z + 0.034],
      '#ffab22'
    )
  }
  return shape
}

const { cos, sin } = Math
export class Fireline {
  constructor(
    private p: PoolSet,
    private ground: Field,
    paint: Paints
  ) {
    p.add(
      'flame',
      tongue(),
      384,
      new T.ShaderMaterial({
        uniforms: paint,
        side: T.DoubleSide,
        vertexShader: `
        attribute vec3 color;
        uniform float clock;
        uniform vec4 weather;
        uniform vec3 mist;
        uniform vec2 horizon;
        varying vec3 glow;
        void main(){
          vec4 pos=instanceMatrix*vec4(position,1.);
          vec3 pivot=instanceMatrix[3].xyz;
          float t=clock*weather.w;
          float h=max(.0,position.y);
          float phase=1.17*pos.x+.69*pos.z;
          float wind=sin(t*5.1+phase+1.4*h)+.54*cos(9.3*t+2.11*phase-h);
          pos.x+=(.176*wind+.139)*h;
          pos.z+=.145*sin(3.287*t+3.44*h+phase)*h;
          pos.y+=.176*wind*h;
          vec4 view=viewMatrix*pos;
          float f=smoothstep(horizon.x,horizon.y,-view.z);
          glow=color*(1.068+.13*wind)+vec3(.16,.042,.014);
          glow=mix(glow,mist,f);
          gl_Position=projectionMatrix*view;
        }`,
        fragmentShader: `
        varying vec3 glow;
        void main(){
          gl_FragColor=vec4(glow,1.);
          #include <colorspace_fragment>
        }`,
      })
    )
    p.add(
      'ashColumn',
      new T.PlaneGeometry(1, 1),
      160,
      new T.ShaderMaterial({
        uniforms: paint,
        transparent: true,
        depthWrite: false,
        vertexShader: `
        uniform vec4 weather;
        uniform float clock;
        varying vec2 vUv;
        varying float alpha,age,seed;
        void main(){
          vec4 center=instanceMatrix[3];
          float t=clock*weather.w;
          seed=fract(.678*center.x+.329*center.z);
          age=fract(seed+.171*t);
          center.x+=4.24*age*age+age*cos(t+seed*11.);
          center.y+=.83+age*7.87;
          center.z+=age*sin(2.13*age+seed*13.);
          vec4 v=viewMatrix*center;
          v.xy+=position.xy*(1.77+4.13*age);
          vUv=uv;
          alpha=.429*smoothstep(.0,.26,age)*(1.-smoothstep(.38,1.,age))*smoothstep(.2,3.,-v.z);
          gl_Position=projectionMatrix*v;
        }`,
        fragmentShader: `
        uniform sampler2D paper;
        uniform vec3 mist;
        varying vec2 vUv;
        varying float alpha,age,seed;
        void main(){
          vec2 p=vUv-.5;
          vec4 smoke=texture2D(paper,.235*p+vec2(seed,seed-.077*age));
          float density=1.-smoothstep(.101,.46,length(p)+.137*(smoke.g-.5));
          vec3 col=mix(vec3(.683,.154,.041),vec3(.068,.039,.054),smoothstep(.02,.48,age));
          col=mix(col,mist,.28*smoke.r);
          gl_FragColor=vec4(col,density*alpha);
          #include <colorspace_fragment>
        }`,
      })
    )
  }
  frame(s: Savanna, low: boolean) {
    if (!s.fires.length) return
    const flame = this.p.get('flame'),
      smoke = this.p.get('ashColumn')
    for (const f of s.fires) {
      if (f.r < 0.1) continue
      const count = low ? 10 : 17
      for (let j = 0; j < count; j++) {
        const a = j * 2.399 + f.x * 0.428
        const d = f.r * 0.937 * Math.sqrt(j / count)
        const x = f.x + d * cos(a),
          z = f.z + d * sin(a),
          y = this.ground.height(x, z)
        if (s.eco?.refuge.length && refuge(s, { x, z })) continue
        const width = 0.92 + 0.47 * Math.cos(a * 4.3) ** 2
        const height = 1.37 - (0.39 * d) / f.r + 0.39 * sin(13 * a)
        flame.put(x, y, z, a, width, height, width)
        if (j % 3 === 0) smoke.put(x, y, z, 0, 2)
      }
    }
  }
}
