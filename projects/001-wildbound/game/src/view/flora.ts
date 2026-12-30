import { coral, currentProps } from './currents'
import { Shape, tone, blend, type V } from './shape'
import { border, blossom, cycad, spruce, umbrella, grove, forage } from './canopy'
import { ShaderMaterial, DoubleSide, type Texture, type Vector4 } from 'three'
import { springMaterial } from './river'
import { random } from '../core/math'
import type { World } from '../data/types'
import type { PoolSet } from './pool'
export function acacia(w: World, seed: number, compact = false) {
  if (w.id === 'ocean') return coral(seed, compact)
  if (w.id === 'ancient') return cycad(seed, compact)
  if (w.id === 'tundra') return spruce(seed, compact)
  return umbrella(seed, compact)
}

export function boulder(w: World, n: number, compact = false) {
  const b = new Shape(compact),
    rng = random(3767 + n * 234)
  const c = w.palette.rock
  const k = compact ? 6 : 9
  const slope = 0.09 + n * 0.085
  const perimeter = Array.from({ length: k }, (_v, i) => {
    const a = (6.283185 * i) / k
    const rr = 0.93 + 0.28 * rng()
    return { x: Math.cos(a) * rr * 1.16, z: -Math.sin(a) * rr, step: rng() * 0.218, lit: 0.68 + 0.45 * rng() }
  })
  const ring = (height: number, amount: number, dx = 0): V[] =>
    perimeter.map(({ x, z, step }) => [
      x * amount + dx,
      height + (step - 0.096) * amount + z * amount * slope,
      z * amount,
    ])
  const snow = w.id === 'tundra'
  const high = 1.16 + 0.16 * n
  const dark = blend(c, '#351520', 0.39)
  const band = blend(c, snow ? '#d7edff' : w.id === 'ocean' ? '#38b3ae' : '#f7a758', 0.36)
  const upper = snow ? '#edf9ff' : tone(band, 0.97)
  const layers = compact ? [dark, c, upper] : [dark, c, tone(c, 0.77), band, upper]
  const cuts = compact
    ? [ring(-0.67, 0.91), ring(0.42, 1), ring(high, 0.62), ring(high + 0.14, 0.22)]
    : [
        ring(-0.76, 0.94),
        ring(0.16, 1.01),
        ring(0.54, 0.97, 0.07),
        ring(high - 0.33, 0.81, 0.12),
        ring(high, 0.66, 0.061),
        ring(high + 0.14, 0.29, -0.07),
      ]
  b.rings(cuts, (j, i) => tone(layers[j], perimeter[i].lit), true, 0.11)
  if (!compact) {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.284 + n
      const x = Math.cos(a) * 1.02,
        z = Math.sin(a) * 1.08
      const size = 0.29 + rng() * 0.32
      b.orb([x, 0.115, z], [size, 0.48 + rng() * 0.36, size * 0.75], tone(c, 0.71 + rng() * 0.33), 5, 3, 0.22)
      if (snow) b.orb([x, 0.63, z], [size * 0.85, 0.23, size * 0.65], upper, 4, 3)
    }
  }
  return b
}
export function tuft(c: string, seed: number, wide = false) {
  const b = new Shape(),
    rng = random(seed)
  for (let k = 0; k < (wide ? 10 : 5); k++) {
    const f = 2.399 * k,
      x = Math.sin(f),
      z = Math.cos(f),
      h = 0.28 + rng() * 0.52
    const base = wide ? 0.052 : 0.105
    if (wide) b.leaf([x * base, 0, z * base], [x * 0.72, h, z * 0.72], 0.16, tone(c, 0.8 + 0.42 * rng()))
    else
      b.face(
        [x * base - 0.08, 0, z * base],
        [x * 0.28, h, z * 0.28],
        [x * base + 0.08, 0, z * base + 0.034],
        tone(c, 0.74 + 0.51 * rng())
      )
  }
  return b
}
export function setupFlora(p: PoolSet, w: World, paper: Texture, weather: Vector4) {
  if (w.id === 'ocean' || w.id === 'sky') currentProps(p, w)
  if (w.id === 'sky') p.add('grove', grove(), 420)
  for (let i = 0; i < 3; i++) {
    p.add('tree' + i, acacia(w, 54 + i), 72)
    p.add('lod-tree' + i, acacia(w, 54 + i, true), 72)
    p.add('lod-rock' + i, boulder(w, i, true), 760)
    p.add('rock' + i, boulder(w, i), 760)
  }
  p.add('edge', border(w, 83), 580)
  p.add('bloom0', blossom(w, 0), 384)
  p.add('bloom1', blossom(w, 1), 384)
  p.add('food', forage(w), 190)
  const g = new Shape()
  g.orb([0, 0, 0], [1, 0.046, 1], w.id === 'tundra' ? '#55d7be' : w.palette.water, 24, 4)
  p.add('supply', g, 45, springMaterial(p.light, paper, w.id === 'tundra', weather))
  const foam = new Shape()
  foam.orb([0, 0, 0], [1, 0.03, 0.08], '#fff0cf', 6, 2)
  p.add('foam', foam, 240)
  if (w.id === 'tundra') {
    const crack = new Shape()
    for (let j = 0; j < 5; j++) {
      const x = j * 0.67 - 1.66,
        z = j % 2 ? 0.35 : -0.21
      crack.rod([x, 0.05, z], [x + 0.72, 0.045, -z], 0.17, 0.134, '#103b67', 5, 0.44)
      crack.rod([x, 0.07, z], [x - 0.19, 0.47 + (j % 3) * 0.22, z * 2], 0.262, 0.02, '#5692ae', 5)
    }
    p.add('fire', crack, 65)
  } else addFlames(p)
  if (w.id === 'ancient') {
    const cone = new Shape()
    cone.rod([0, -2, 0], [0, 16, 0], 18, 3, w.palette.rock, 12)
    cone.rod([0, 14, 0], [0, 16.14, 0], 4.83, 3.22, '#f25531', 12)
    for (let i = 0; i < 7; i++) {
      const s = Math.sin(1.12 * i),
        c = Math.cos(1.12 * i)
      cone.chain(
        [
          [s * 3.2, 16, c * 3.2, 0.74],
          [s * 8.86, 10, c * 8.86, 0.48],
          [s * 14.64, 3, c * 14.64, 0.22],
        ],
        '#ff6627',
        5
      )
    }
    p.add('volcano', cone, 6)
  }
  addJewel(p)
  const flag = new Shape()
  flag.face([-0.5, 0, 0.36], [0, 0, -0.31], [0.5, 0, 0.36], '#fff3b6')
  p.add('arrow', flag, 80)
  const mark = new Shape()
  mark.orb([0, 0, 0], [1, 0.018, 1], '#fef6c5', 9, 3)
  p.add('trail', mark, 100)
}

function addFlames(p: PoolSet) {
  const fire = new Shape(),
    rng = random(11432)
  const colors = ['#fff09b', '#ffb12c', '#ff711f', '#f4300d']
  for (let i = 0; i < 6; i++) {
    const x = Math.sin(i * 2.4) * 0.31,
      z = Math.cos(i * 2.4) * 0.31
    const h = i === 0 ? 1.13 : 0.56 + 0.37 * rng(),
      r = 0.19 + 0.16 * rng()
    const tip = (v: number, f: number, drift: number) =>
      Array.from({ length: 5 }, (_, j): V => [
        x + Math.cos(j * 1.256) * f * r + drift,
        v * h,
        z - Math.sin(j * 1.256) * f * r + 0.08 * v,
      ])
    fire.rings(
      [
        tip(-0.23, 0.77, 0),
        tip(0.24, 1, 0.03),
        tip(0.52, 0.62, -0.12),
        tip(0.73, 0.31, 0.04),
        tip(1, 0.007, 0.13),
      ],
      (j) => colors[j]
    )
  }
  for (let i = 0; i < 12; i++) {
    const x = (rng() - 0.5) * 1.18,
      z = (rng() - 0.5) * 1.18,
      y = 0.52 + 0.86 * rng()
    fire.face([x - 0.021, y, z], [x + 0.024, y, z], [x + 0.046, y + 0.11, z + 0.05], '#ffc027')
  }
  p.add(
    'fire',
    fire,
    160,
    new ShaderMaterial({
      uniforms: p.light,
      side: DoubleSide,
      vertexShader: `
      attribute vec3 color;
      varying vec3 hot;
      uniform vec3 mist;
      uniform float clock;
      uniform vec2 horizon;
      void main(){
        vec4 a=modelMatrix*instanceMatrix*vec4(position,1.);
        float sway=sin(1.81*a.x+clock*8.3+position.y*4.6)+.67*sin(4.3*a.z-clock*6.);
        a.x+=.17*sway*position.y;
        a.y+=.091*sway*position.y;
        vec4 v=viewMatrix*a;
        hot=mix(color*(1.27+.22*sway),mist,smoothstep(horizon.x,horizon.y,-v.z));
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `
      varying vec3 hot;
      void main(){
        gl_FragColor=vec4(hot,1.);
        #include <colorspace_fragment>
      }`,
    })
  )
}

function addJewel(p: PoolSet) {
  const jewel = new Shape()
  const ring = (h: number, r: number, twist = 0) =>
    Array.from({ length: 8 }, (_, i): V => [
      Math.cos(i * Math.PI * 0.25 + twist) * r,
      h,
      -Math.sin(i * Math.PI * 0.25 + twist) * r,
    ])
  const colors = ['#ed680b', '#ffb130', '#ffe867', '#ffc746', '#ffea96']
  jewel.rings(
    [
      ring(-0.76, 0.026),
      ring(-0.31, 0.34, 0.19),
      ring(-0.07, 0.52),
      ring(0.09, 0.51),
      ring(0.42, 0.34, -0.22),
      ring(0.72, 0.048),
    ],
    (j, i) => tone(colors[j], i % 2 ? 0.81 : 1.2)
  )
  p.add(
    'rare',
    jewel,
    80,
    new ShaderMaterial({
      uniforms: p.light,
      side: DoubleSide,
      vertexShader: `
      attribute vec3 color;
      varying vec3 amber;
      uniform vec3 sun,mist;
      uniform vec2 horizon;
      uniform float clock;
      void main(){
        vec4 a=modelMatrix*instanceMatrix*vec4(position,1.);
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec3 viewRay=normalize(cameraPosition-a.xyz);
        float rim=1.-abs(dot(n,viewRay));
        float glint=max(.0,dot(n,normalize(viewRay+sun)));
        vec4 eye=viewMatrix*a;
        amber=color*(.89+.23*sin(3.1*clock+position.y*2.))
          +vec3(1.,.73,.35)*(pow(rim,3.)*.75+pow(glint,12.)*1.47);
        amber=mix(amber,mist,smoothstep(horizon.x,horizon.y,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying vec3 amber;
      void main(){
        gl_FragColor=vec4(amber,1.);
        #include <colorspace_fragment>
      }`,
    })
  )
}
