import type { World } from '../data/types'
import type { Run } from '../core/run'
import type { Item } from '../core/routes'
import { Shape, tone, blend, type V } from './shape'
import { random } from '../core/math'
import type { PoolSet } from './pool'
import { brush } from './airbrush'
import { stormStrength } from './climate'

// A separate visual clock lets the player reduce motion without stopping the
// simulation clock used by the flock, energy, pickups or the advancement timer.
const weatherByScene = new WeakMap<PoolSet, { clock: T.IUniform<number>; storm: T.IUniform<number> }>()
import * as T from 'three'

// Branching sea fans, volcanic tube sponges and blade kelp. The low-detail
// versions keep the colours and the silhouette with fewer terminal branches.
export function coral(seed: number, compact = false) {
  const b = new Shape(compact),
    rng = random(seed)
  const variant = seed % 3
  if (variant === 1) {
    const total = compact ? 5 : 9
    for (let j = 0; j < total; j++) {
      const a = j * 2.4,
        x = Math.sin(a),
        z = Math.cos(a)
      const h = 0.75 + (1 - j / total) * 1.4 + rng() * 0.86
      const spread = 0.55 + (1.07 * j) / total,
        width = 0.23 + rng() * 0.16
      const rim = tone(j % 2 ? '#ff9277' : '#ffb56a', 1.49)
      const bottom: [V, number] = [[x * spread * 0.44, -0.32, z * spread * 0.42], width * 0.76]
      const throat: [V, number] = [[x * spread * 0.55, h * 0.64, z * spread * 0.59], width * 0.93]
      const top: V = [x * spread, h, z * spread * 0.87]
      const rings = [bottom, throat, [top, width], [top, width * 0.67]] as [V, number][]
      if (!compact) rings.push([[top[0], h * 0.91, top[2]], width * 0.51])
      const count = compact ? 4 : 7
      const tube = rings.map(([v, r]) =>
        Array.from({ length: count }, (_, i) => {
          const t = (-Math.PI * 2 * i) / count
          return [v[0] + Math.cos(t) * r, v[1] - 0.18 * Math.cos(t - a) * r, v[2] + Math.sin(t) * r] as V
        })
      )
      b.rings(
        tube,
        (band, idx) =>
          band === 0
            ? tone('#b32d64', 1.8)
            : band === 1
              ? tone(idx % 2 ? '#ed4264' : '#f75469', 2.7)
              : band === 2
                ? rim
                : '#672148',
        false,
        0.62
      )
      const centre: V = [top[0], h * 0.85, top[2]]
      const inner = tube[tube.length - 1]
      for (let i = 0; i < count; i++) b.face(centre, inner[i], inner[(i + 1) % count], '#55143d')
    }
    return b
  }
  if (variant === 2) {
    const total = compact ? 10 : 14
    for (let i = 0; i < total; i++) {
      const a = i * 2.395,
        spread = i / total
      const z = Math.cos(a),
        x = Math.sin(a),
        h = 1.42 + rng() * 2.69 - spread * 0.92
      const tint = i % 3 ? '#2ca69c' : '#9ae8a6'
      const leaves = compact ? 4 : 8
      let mid: V = [x * spread * 0.65, -0.27, z * spread * 0.68]
      let last1: V = [mid[0] + z * 0.065, mid[1], mid[2] - x * 0.065],
        last2: V = [mid[0] - z * 0.065, mid[1], mid[2] + x * 0.065]
      for (let j = 1; j <= leaves; ++j) {
        const k = j / leaves
        const width = j === leaves ? 0.008 : 0.068 + 0.091 * Math.sin(k * 3.14)
        const s = spread * 0.62 + 0.93 * k * k * (0.32 + spread)
        const ridge: V = [
          x * s + 0.29 * Math.sin(k * 6.34 + a * 0.7) * k,
          k * h,
          z * s + 0.106 * Math.cos(a + k * 7.21),
        ]
        const twist = a + 0.72 * Math.sin(3.24 * k + 0.16 * a),
          ux = Math.cos(twist),
          uz = -Math.sin(twist)
        const v1: V = [ridge[0] + ux * width, ridge[1], ridge[2] + uz * width]
        const v2: V = [ridge[0] - ux * width, ridge[1], ridge[2] - uz * width]
        const shade = blend('#084063', tint, k * k * 0.86)
        if (compact) b.quad(last1, last2, v2, v1, shade)
        else {
          ridge[0] += uz * width * 0.32
          ridge[2] -= ux * width * 0.32
          b.quad(last1, mid, ridge, v1, shade)
          b.quad(mid, last2, v2, ridge, tone(shade, 1.25))
        }
        last1 = v1
        last2 = v2
        mid = ridge
      }
    }
    return b
  }
  for (let fan = 0; fan < (compact ? 1 : 2); fan++) {
    const angle = fan * 1.38 + seed * 0.01,
      sx = Math.cos(angle),
      sz = Math.sin(angle)
    const top = fan === 0 ? '#ff6b5a' : '#ffb960'
    const height = fan === 0 ? 1 : 0.71
    const total = compact ? 7 : 11
    for (let j = 0; j < total; j++) {
      const theta = (j / (total - 1) - 0.5) * 2.33 + 0.11 * (rng() - 0.5)
      const len = (2.4 + rng() * 1.49) * height
      let point: V = [0, -0.22, 0]
      const steps = compact ? 3 : 6
      for (let k = 1; k <= steps; k++) {
        const h = k / steps
        const lift = h * len
        const spread = lift * Math.sin(theta) * 0.65
        const d = Math.sin(j * 2.8 + h) * lift * 0.11
        const tip: V = [sx * spread + sz * d, (0.26 + 0.74 * Math.cos(theta)) * lift, sz * spread - sx * d]
        const width = (0.137 - 0.099 * h) * height
        const color = tone(blend('#bd194b', top, h), 1.97 + h * 0.93)
        const joint: V = [point[0] - sx * width, point[1], point[2] - sz * width]
        const tip1: V = [tip[0] - sx * width * 0.62, tip[1], tip[2] - sz * width * 0.62]
        b.quad(
          joint,
          [point[0] + sx * width, point[1], point[2] + sz * width],
          [tip[0] + sx * width * 0.62, tip[1], tip[2] + sz * width * 0.62],
          tip1,
          color
        )
        if (!compact && k > 1) {
          const dir = ((k + j) % 2 ? 1 : -1) * (0.27 + rng() * 0.32)
          const elbow: V = [point[0] + sx * dir * 0.62, point[1] + 0.29 * height, point[2] + sz * dir * 0.62]
          const end: V = [point[0] + sx * dir, point[1] + 0.66 * height, point[2] + sz * dir]
          b.quad(joint, point, [elbow[0] + sx * 0.115, elbow[1], elbow[2] + sz * 0.115], elbow, color)
          b.face(elbow, [elbow[0] + sx * 0.115, elbow[1], elbow[2] + sz * 0.115], end, tone(color, 1.5))
          b.face(
            elbow,
            [elbow[0], elbow[1] - 0.13, elbow[2]],
            [end[0] + sx * 0.23, end[1] - 0.19, end[2] + sz * 0.23],
            color
          )
        }
        point = tip
      }
    }
  }
  return b
}

const bubbles = `
  float r=dot(q,q);
  float inner=smoothstep(.25,.8,r);
  float rim=inner*(1.-smoothstep(.75,.94,r));
  float gleam=1.-smoothstep(.0,.049,dot(q-vec2(.38,.52),q-vec2(.38,.52)));
  opacity=.12*(1.-smoothstep(.12,.89,r))+rim*.83+gleam;
  ink=mix(vec3(.04,.38,.73),vec3(.72,.98,1.),.32+inner*(.4+.34*q.y)+gleam*.84);
`
const waveGate = `
  float theta=atan(q.x,q.y);
  float r=length(q);
  float t=clock*1.44+depth*.12;
  float line=sin(theta*4.+t)*.013+sin(theta*7.-t)*.006;
  float d=abs(r-.779-line);
  float edge=(1.-smoothstep(.005,.019,d));
  float secondary=abs(r-.74+line*1.35);
  float flow=smoothstep(.14,.83,.52+.42*sin(theta*3.-t));
  float arc=smoothstep(.34,.82,.41+.56*sin(theta*6.+t*.71));
  opacity=(1.-smoothstep(.0,.146,d))*.22+edge*(.37+.51*flow)+(1.-smoothstep(.003,.013,secondary))*arc*.74;
`
const slipstream = `
  float side=abs(q.x+.066*sin(q.y*5.7+clock)+.027*sin(.48*clock+q.y*11.));
  float stripe=1.-smoothstep(.0,.055,abs(side-.73));
  float strength=.63+.37*sin(q.y*7.-clock*1.89);
  opacity=(.13*(1.-smoothstep(.55,.98,side))+.48*stripe*strength)*(1.-smoothstep(.68,1.,abs(q.y)));
  ink=vec3(.33,.97,.89);
`
const plume = `
  float f=q.y+.16*sin(q.x*3.9+clock*.79+salt);
  float u=1.-q.x*q.x;
  opacity=max(0.,u)*(.65*(1.-smoothstep(.04,.26,abs(f)))+.22*(1.-smoothstep(.17,.71,abs(f-.33))));
  ink=mix(mist,vec3(1.,.9,.74),.62);
`
const glowFood = `
  float r=dot(q,q);
  opacity=(1.-smoothstep(.03,.19,r))+.33*(1.-smoothstep(.02,.96,r));
  ink=mix(vec3(.14,.79,.31),vec3(.91,1.,.52),1.-r);
`

// Layer the cloud bank as sun-facing lobes over violet undersides. Anisotropic
// noise gives each brush edge a sharper upper crest and a frayed lower edge.
function vapour(storm = false) {
  return `
    vec2 seed=vec2(salt,salt*.73);
    vec2 field=q*vec2(.72,.42)+seed;
    vec4 grain1=texture2D(grain,field*.57+vec2(clock*.004,clock*.008));
    vec4 grain2=texture2D(grain,field*.25-vec2(clock*.007,0.));
    float scatter=dot(grain1,vec4(.48,.29,.16,.07))-.5;
    float n=dot(grain2,vec4(.62,.2,.13,.05))-.5;
    float ceiling=.27+.39*cos(q.x*3.9)+n*.84+scatter*.51;
    float lower=-.43+q.x*q.x*.35+.25*n+.13*scatter;
    float fringe=1.-smoothstep(.67,.99,abs(q.x));
    float edge=ceiling-q.y;
    float density=fringe*smoothstep(-.05,.08,edge)*smoothstep(-.27,.23,q.y-lower);
    float crest=1.-smoothstep(.0,.11,edge);
    float value=clamp(.53+q.y*.57+q.x*.16+.48*scatter+.29*n,0.,1.);
    float brushed=mix(value,floor(value*6.)/6.,.55);
    vec3 shadow=${storm ? 'vec3(.054,.046,.147)' : 'vec3(.19,.19,.44)'};
    vec3 mid=${storm ? 'vec3(.172,.148,.31)' : 'vec3(.82,.46,.54)'};
    vec3 rim=${storm ? 'vec3(.47,.52,.87)' : 'vec3(1.,.87,.59)'};
    ink=mix(shadow,mid,smoothstep(.06,.6,brushed));
    ink=mix(ink,rim,clamp(smoothstep(.63,1.,brushed)+.53*crest,0.,1.));
    ink=mix(ink,ink*vec3(.39,.48,.77),moon*.94);
    ink=mix(ink,mist*(.49+value*.66),storm*${storm ? '.13' : '.84'});
    ink=mix(ink,mist,smoothstep(37.,108.,depth)*.64);
    opacity=density*(1.-smoothstep(.78,1.,q.y));
  `
}
const lightning = `
  float t=clock*3.6+salt;
  float x=q.x+.22*q.y-.24*sin(q.y*5.1+t)*cos(q.y*9.+t)+.1*sin(q.y*17.+t*3.14);
  float fork=abs(x+(.44-q.y)*.52+.17*cos(18.*q.y+t));
  float line=1.-smoothstep(.018,.061,abs(x));
  float halo=1.-smoothstep(.0,.46,abs(x));
  opacity=(line+.54*halo+.66*step(0.,-q.y)*(1.-smoothstep(.01,.058,fork)))*(1.-smoothstep(.72,1.,abs(q.y)));
  ink=mix(vec3(.39,.47,1.),vec3(1.,1.,.81),line);
`

function jellyfish(p: PoolSet) {
  const j = new Shape()
  const steps = [
    [-0.12, 0.8],
    [0.08, 0.83],
    [0.37, 0.69],
    [0.56, 0.51],
    [0.68, 0.24],
    [0.7, 0.05],
  ] as [number, number][]
  j.rings(
    steps.map(([y, width], k) =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (Math.PI * i) / 9
        return [Math.cos(a) * width, y - (k === 0 ? 0.085 * (i % 2) : 0), Math.sin(a) * width] as V
      })
    ),
    (k, i) => (i % 3 === 0 ? '#ffbdcf' : k === 0 ? '#ffb29a' : '#f05294'),
    false
  )
  for (let i = 0; i < 11; i++) {
    const a = (Math.PI * 2 * i) / 11
    const x = Math.sin(a),
      z = Math.cos(a)
    const d = 1.24 + 0.78 * Math.sin(a * 2.5)
    j.chain(
      [
        [x * 0.51, -0.1, z * 0.51, 0.065],
        [x * 0.42, -0.64, z * 0.42, 0.046],
        [x * 0.28, -0.93 - 0.3 * d, z * 0.28, 0.031],
        [x * 0.33, -1.09 - 0.58 * d, z * 0.33, 0.018],
        [x * 0.39, -1.18 - 0.76 * d, z * 0.39, 0.004],
      ],
      i % 3 ? '#ff84a8' : '#ffe9b9',
      3
    )
  }
  const m = new T.ShaderMaterial({
    uniforms: { clock: weatherByScene.get(p)!.clock, mist: p.light.mist, horizon: p.light.horizon },
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
      uniform float clock;
      attribute vec3 color;
      varying vec3 dye;
      varying float rim,d;
      void main(){
        vec3 v=position;
        float time=clock*2.75+.4*instanceMatrix[3].x;
        float trail=clamp(-v.y*.52,0.,1.);
        v.xz*=1.+sin(time)*.131;
        v.xz+=trail*vec2(.26*sin(1.21*time-3.7*v.y),.21*cos(1.36*time-4.84*v.y));
        vec4 point=modelViewMatrix*instanceMatrix*vec4(v,1.);
        d=-point.z;
        vec3 n=normalize(mat3(modelViewMatrix*instanceMatrix)*normal);
        rim=1.-abs(dot(n,normalize(-point.xyz)));
        dye=color*(.8+.3*rim+.21*sin(time-v.y));
        gl_Position=projectionMatrix*point;
      }
    `,
    fragmentShader: `
      uniform vec2 horizon;
      uniform vec3 mist;
      varying float rim,d;
      varying vec3 dye;
      void main(){
        vec3 paint=mix(dye+vec3(.42,.074,.26)*rim,mist,smoothstep(horizon.x,horizon.y,d));
        gl_FragColor=vec4(paint,(.49+rim*.45)*(1.-smoothstep(.71*horizon.y,horizon.y,d)));
        #include <colorspace_fragment>
      }
    `,
  })
  m.forceSinglePass = true
  p.add('jelly', j, 84, m).mesh.renderOrder = 2
}

function silverfish() {
  const b = new Shape()
  const top: V = [0, 0.115, 0.095],
    left: V = [-0.055, 0, 0.095],
    right: V = [0.055, 0, 0.095]
  const belly: V = [0, -0.122, 0.13],
    head: V = [0, 0.041, 0.52],
    tail: V = [0, 0, -0.31]
  for (const [a, c, paint] of [
    [top, left, '#f7ed99'],
    [left, belly, '#89dbd8'],
    [belly, right, '#5997b1'],
    [right, top, '#f8ffce'],
  ] as [V, V, string][]) {
    b.face(a, c, head, paint)
    b.face(a, tail, c, paint, 0.86)
  }
  b.face([0, 0.04, -0.29], [0, 0.115, -0.51], [0, -0.038, -0.29], '#f5f6b6')
  b.face([0, -0.04, -0.29], [0, -0.11, -0.51], [0, 0.04, -0.29], '#b5eee6')
  return b
}

export function currentProps(p: PoolSet, w: World) {
  const weather = { clock: { value: 0 }, storm: { value: 0 } }
  weatherByScene.set(p, weather)
  if (w.id === 'sky') {
    brush(p, 'cloud', 104, vapour(), { weather, layer: 'upright', noise: true, near: 4, far: 115, order: 0 })
    brush(p, 'thunder', 38, vapour(true), {
      weather,
      layer: 'upright',
      noise: true,
      near: 1,
      far: 79,
      order: 2,
    })
    brush(p, 'bolt', 65, lightning, { weather, layer: 'upright', order: 5, additive: true })
    brush(p, 'windstream', 80, plume, { weather, order: 2, near: 3, far: 66 })
  } else {
    brush(p, 'bubble', 280, bubbles, { weather, near: 0.56 })
    p.add('minnow', silverfish(), 352)
    jellyfish(p)
  }
  brush(p, 'draft', 15, slipstream, { weather, layer: 'horizontal', far: 85, order: 1 })
  brush(p, 'portal', 95, waveGate + 'ink=mix(vec3(.059,.89,.91),vec3(.71,1.,.97),flow);', {
    weather,
    layer: 'gate',
    order: 3,
  })
  brush(p, 'exit', 25, waveGate + 'ink=mix(vec3(1.,.66,.21),vec3(1.,1.,.74),flow);', {
    weather,
    layer: 'gate',
    order: 3,
    far: 100,
  })
  brush(p, 'plank', 224, glowFood, { weather, order: 5 })
}

function seaLife(p: PoolSet, r: Run) {
  const t = r.elapsed
  const herds = Math.floor(r.s / 29)
  const fish = p.get('minnow')
  for (let g = herds - 2; g <= herds + 3; g++) {
    const center = 29 * g + 5 * Math.sin(g * 16.49)
    const side = g % 2 ? 1 : -1
    const h = 2 + 4.9 * Math.sin(g * 7.3 + 1.8)
    const count = p.compact ? 26 : 45
    for (let j = 0; j < count; j++) {
      const track = j * 2.397
      const time = t * 0.32 + g * 1.43 + 0.69 * (j / count - 0.5)
      const angle = time + 0.135 * Math.sin(track * 2.5)
      const x = side * ((p.compact ? 10.54 : 12.3) + 7.74 * Math.cos(angle)) + 0.89 * Math.sin(track)
      const y = h + 1.88 * Math.cos(angle * 1.77) + 1.51 * Math.sin(track * 5.41)
      const z = -center + 13.8 * Math.sin(angle) + 0.49 * Math.sin(j * 1.7)
      const yaw = Math.atan2(-side * 7.74 * Math.sin(angle), 13.8 * Math.cos(angle))
      const stroke = 0.113 * Math.sin(5.2 * t + track * 0.71)
      const size = 0.45 + 0.22 * Math.sin(track * 0.079)
      fish.put(x, y, z, yaw + stroke, size, size, size, 0, 0.2 * Math.sin(angle * 1.77))
    }
  }
  const bubbles = p.get('bubble')
  const n = p.compact ? 35 : 64
  for (let i = 0; i < n; i++) {
    const offset = (i * 47.74 - r.s) % 59
    const s = ((offset + 59) % 59) - 16 + r.s
    const y = ((t * 0.68 + i * 2.3) % 17) - 7.6
    const x = Math.sin(i * 23.7) * 17 + 0.51 * Math.sin(t * 0.92 + i)
    const radius = 0.045 + (i % 6) * 0.028
    bubbles.put(x, y, -s, 0, radius, radius * 1.04, 0.76)
  }
}

function cloudSea(p: PoolSet, r: Run, motion: boolean, reverse: boolean) {
  const atmosphere = weatherByScene.get(p)!
  const t = atmosphere.clock.value,
    storm = atmosphere.storm.value
  const first = Math.floor(r.s / 11)
  const m = p.get('cloud')
  const wisps = p.get('windstream')
  // Far-to-near submission avoids ordering bands between transparent lobes.
  // In a reverse close-up, leave a clear foreground between the birds
  // and the camera, even when the portrait lens is well ahead of them.
  for (let layer = 10; layer >= (reverse ? 2 : -5); --layer) {
    const i = first + (reverse ? -layer : layer)
    const z = -11 * i
    const side = i % 2 ? 1 : -1
    for (const k of [-1, 1]) {
      const x =
        k * ((p.compact ? 16 : 19) + 5.7 * Math.sin(i * 1.77 + k) + 1.94 * Math.sin(0.16 * t + i * 0.34))
      const height = (p.compact ? -6.31 : -6.85) + storm * 3.4 + 3.7 * Math.cos(i * 2.81 + k * 3.4)
      const width = 26 + Math.cos(i * 6.85) * 9
      const s = 0.78 + storm * 0.092 + 0.16 * Math.sin(i * 3.34 + k * 1.18)
      m.put(x, height, z, i * 0.79, width, 9.2, s)
      if (!p.compact || i % 2 === 0)
        m.put(x + k * 4, height + 1.3, z + 2.4, i * 1.67, width * 0.66, 8.8, s * 0.72)
    }
    if (i % 3 === 0) {
      m.put(side * 5, -7.45 + Math.sin(i) * 0.83, z + 3.6, i, 37, 8.4, 0.53)
      m.put(-side * 35, 1.8 + Math.sin(i) * 5.5, z + 3.2, -i, 32, 12, 0.73)
    }
    if (!motion) continue
    const streak = (p.compact ? 7.5 : 10.8) + 3.5 * Math.cos(t * 0.307 + 3.21 * i)
    const y = -1.7 + Math.sin(4.44 * i + 0.51 * t) * 4.25
    const drift = Math.sin(1.42 * t + i) * 1.61
    const wind = r.sprint ? 0.73 : 0.48 + 0.14 * storm
    wisps.put(side * streak + drift, y, z, 0.07, r.sprint ? 9.5 : 6.8, 0.42, wind)
    wisps.put(side * (streak + 1) + drift, y + 0.36, z - 0.42, 0.047, 4.8, 0.36, wind + 0.09)
  }
}

export function currents(p: PoolSet, r: Run, motion = true, reverse = false) {
  const weather = weatherByScene.get(p)!
  weather.clock.value = motion ? r.elapsed : 0
  weather.storm.value = stormStrength(r)
  for (const f of r.path.rivers) {
    if (f.from > r.s + 85 || f.to < r.s - 29) continue
    const y = f.deep * 3.4
    p.get('draft').put(f.lane, y - 1.38, -(f.from + f.to) * 0.5, 0, 7.1, f.to - f.from, 0.78)
    for (let j = f.from; j < f.to; j += 7) {
      p.get('portal').put(f.lane, y, -j, 0, 8.63, 6.71, 0.85)
    }
  }
  if (r.world.id === 'sky') cloudSea(p, r, motion, reverse)
  if (motion && r.world.id === 'ocean') seaLife(p, r)
  if (r.s > r.path.length - 69) p.get('exit').put(0, 0, -r.path.length, 0, 41, 23, 1)
}

function plankton(p: PoolSet, it: Item, y: number, count: number) {
  const food = p.get('plank'),
    t = weatherByScene.get(p)!.clock.value
  for (let i = 0; i < count * (it.stock ?? 1); i++) {
    const a = i * 2.4 + t * 0.56
    const d = 0.78 + 0.21 * Math.sin(i * 7.35 + t)
    food.put(it.x + Math.sin(a) * 1.88, y + Math.sin(i * 1.687 + t) * 1.27, -it.s + Math.cos(a), a, d, d, 1)
  }
  p.get('foodGlow').put(it.x, y - 1.22, -it.s, 0, it.r)
}

export function shoal(p: PoolSet, it: Item, _r: Run, y: number) {
  const { kind, x, s } = it,
    z = -s,
    t = weatherByScene.get(p)!.clock.value
  if (kind === 'supply' || kind === 'cover') {
    p.get(kind === 'supply' ? 'portal' : 'exit').put(x, y, z, 0, it.r * 2.56, it.r * 1.98, 1)
    const bubbles = p.get('bubble')
    for (let j = 0; j < 16; j++) {
      const a = 2.4 * j + t * 0.41
      const d = 0.23 + 0.093 * (j % 4)
      const rise = ((t * 1.18 + j * 0.65) % 4) * 0.25
      bubbles.put(
        x + Math.sin(a) * 1.82,
        y + rise * 4 - 2.3,
        z + Math.cos(a) * 1.24,
        0,
        d,
        d * 1.03,
        Math.sin(rise * Math.PI)
      )
    }
  } else if (kind === 'fire') {
    for (let j = 0; j < 4; j++) {
      const a = 2.4 * j + t * 0.15
      p.get('jelly').put(
        x + Math.sin(a) * 1.38,
        y + 0.82 + Math.sin(j + t) * 0.29,
        z + Math.cos(a) * 1.12,
        a,
        0.88,
        1 + 0.11 * Math.sin(t * 3 + j),
        0.88
      )
    }
    p.get('warn').put(x, y - 1.65, z, 0, it.r)
  } else if (kind === 'food') plankton(p, it, y, 22)
  else return false
  return true
}

export function windProps(p: PoolSet, it: Item, _r: Run, y: number) {
  const { kind, x, s } = it,
    z = -s,
    t = weatherByScene.get(p)!.clock.value
  if (kind === 'supply' || kind === 'cover') {
    for (let j = 0; j < 3; j++) {
      const h = it.r - j * 0.28
      p.get(kind === 'supply' ? 'portal' : 'exit').put(
        x,
        y,
        z + 1.65 - j * 1.65,
        0,
        h * 2.56,
        h * 2.04,
        1 - j * 0.125
      )
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.56 + t * 0.69
      p.get('windstream').put(
        x + Math.sin(a) * 1.25,
        y + Math.cos(a),
        z + Math.sin(a * 1.3),
        -0.11,
        1.9,
        0.36,
        0.69
      )
    }
  } else if (kind === 'fire' || kind === 'rock') {
    const thunder = p.get('thunder')
    thunder.put(x, y + 0.46, z, s, it.r * 2.7 + 1.28, 4.4, 1)
    thunder.put(x - 0.43, y - 0.12, z + 0.66, x, it.r * 1.97 + 1.1, 3.55, 0.91)
    if (kind === 'fire') {
      for (let i = 0; i < 3; i++) {
        p.get('bolt').put(
          x + Math.sin(i * 8),
          y - 1.32,
          z + 1,
          i,
          1.18,
          3.1 + 0.31 * Math.sin(t * 5.67 + i * 2.6),
          0.8 + 0.17 * Math.cos(t * 4.11 + i)
        )
      }
    }
    p.get('warn').put(x, y - 1.2, z, 0, it.r)
  } else if (kind === 'food') plankton(p, it, y, 18)
  else return false
  return true
}
