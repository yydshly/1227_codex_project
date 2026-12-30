import * as T from 'three'
import type { Realm } from '../data/types'
import { Shape, tone, type V } from './shape'
import { loft, sweep, tau } from './anatomy'
import { brush } from './airbrush'
import type { PoolSet } from './pool'

// Six adjoining sections make a continuous obstacle across the route.
// Break the silhouette near the ends, keeping the centre clear for a jump.
function timber(b: Shape) {
  const ring = (x: number, y: number, r: number) =>
    Array.from({ length: 13 }, (_, j): V => {
      const a = (j * tau) / 13
      const radius = r * (1 + 0.066 * Math.cos(a * 4 + 0.044 * x))
      return [x + 0.051 * Math.sin(j * 2.26), y + radius * Math.sin(a), radius * Math.cos(a)]
    })
  const bark = ['#864521', '#73381e', '#b56327', '#63321e', '#98512a']
  b.rings(
    [
      ring(-2.76, 0.364, 0.405),
      ring(-1.72, 0.371, 0.368),
      ring(0.06, 0.406, 0.418),
      ring(1.71, 0.367, 0.411),
      ring(2.76, 0.364, 0.405),
    ],
    (row, col) => tone(bark[col % 5], 0.87 + 0.133 * Math.cos(col * 2.14 + row * 0.56))
  )
  for (const side of [-1, 1]) {
    const tip: V = [side * 1.74, 0.964, 0.154]
    b.rod([side * 1.102, 0.514, 0.081], tip, 0.178, 0.078, '#643328', 7)
    b.rod(tip, [tip[0] + side * 0.073, 1.016, 0.16], 0.081, 0.07, '#ffd690', 7)
    b.rod([side * 1.36, 0.671, 0.11], [side * 1.59, 0.726, 0.504], 0.086, 0.01, '#cd8940', 5)
    for (let j = 0; j < 6; j++) {
      const x = side * (0.21 + j * 0.422)
      b.rod([x, 0.785, -0.104], [x - 0.34, 0.612, 0.334], 0.043, 0.006, j % 2 ? '#bd692a' : '#61311d', 4)
    }
  }
}

function ice(b: Shape) {
  for (let j = 0; j < 11; j++) {
    const x = (j - 5) * 0.531
    const h = 0.57 + 0.529 * Math.abs(Math.sin(3.75 * j))
    const z = 0.186 * Math.cos(2.2 * j)
    loft(
      b,
      [
        [-0.064, z, 0.448, 0.389, x],
        [h * 0.377, z, 0.391, 0.294, x + 0.116],
        [h * 0.838, z, 0.188, 0.159, x + 0.195],
        [h, z, 0.031, 0.014, x + 0.271],
      ],
      (r, _t, i) => (r === 2 ? '#def5fd' : i % 3 === 0 ? '#6bcfe5' : r === 1 ? '#88dde8' : '#426aa0'),
      5,
      true,
      0.04
    )
  }
}

function reef(b: Shape) {
  for (let j = 0; j < 10; j++) {
    const x = (j - 4.5) * 0.53
    const h = 0.64 + 0.36 * Math.sin(4.63 * j)
    const pink = ['#732c58', '#c34857', '#ff8660', '#ffbc7d']
    b.orb([x, 0.057, 0], [0.591, 0.231, 0.416], j % 2 ? '#693559' : '#683143', 6, 3)
    sweep(
      b,
      [
        [x, 0.047, 0, 0.166],
        [x - 0.08, 0.171, 0.02, 0.13],
        [x + 0.068, h * 0.65, 0, 0.111],
        [x + 0.034, h, 0.05, 0.058],
      ],
      pink,
      5
    )
    for (const k of [-1, 1]) {
      const a = x + 0.195 * k
      sweep(
        b,
        [
          [x, h * 0.36, 0, 0.107],
          [a, h * 0.62, 0.092, 0.087],
          [a + 0.09 * k, h * 0.931, -0.03, 0.047],
        ],
        [pink[1], pink[2]],
        5
      )
      b.orb([a + 0.09 * k, h * 0.931, -0.03], [0.062, 0.078, 0.058], pink[3], 5, 3)
    }
  }
}

function lava(b: Shape) {
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 0.603
    const h = 0.46 + 0.344 * Math.cos(j * 4.578)
    for (const k of [-1, 1])
      b.orb([x, 0.08, 0.44 * k], [0.369, h * 0.47, 0.232], k === 1 ? '#401c23' : '#6b2824', 6, 3)
    loft(
      b,
      [
        [0.031, 0, 0.523, 0.488, x],
        [0.201, 0, 0.424, 0.471, x - 0.071],
        [h * 0.824, 0, 0.267, 0.186, x + 0.113],
        [h + 0.25, 0, 0.027, 0.023, x],
      ],
      (i) => ['#f14910', '#ff8e13', '#ffe477'][i],
      6,
      true,
      0.067
    )
  }
}

function turbulence(b: Shape) {
  for (let i = 0; i < 4; i++) {
    const at = (j: number, h: number): V => {
      const x = (j / 18 - 0.5) * 5.42
      return [
        x,
        h + 0.224 * i + 0.191 * Math.cos(2.13 * x + i * 1.589),
        0.31 * Math.sin(i * 2.139 + 1.168 * x),
      ]
    }
    for (let j = 0; j < 18; j++) {
      const width = 0.082 + 0.081 * Math.sin((Math.PI * j) / 18)
      b.quad(
        at(j, 0),
        at(j + 1, 0),
        at(j + 1, width),
        at(j, width),
        j % 4 === 0 ? '#ffffd0' : i % 2 ? '#feb37e' : '#f89551'
      )
    }
  }
}

export function obstacle(world: Realm) {
  const b = new Shape()
  const build = { savanna: timber, tundra: ice, ocean: reef, sky: turbulence, ancient: lava }
  build[world](b)
  return b
}

function fruit(world: Realm) {
  const b = new Shape()
  const water = world === 'ocean'
  const ice = world === 'tundra'
  for (let j = 0; j < 5; j++) {
    const k = (tau * j) / 5
    const x = Math.sin(k),
      z = Math.cos(k)
    const base: V = [0.053 * x, -0.206, 0.053 * z]
    if (water) {
      b.rod(base, [0.552 * x, 0.074, 0.552 * z], 0.077, 0.146, '#d88264', 6, 0.58)
      b.rod(base, [0.511 * x, 0.101, 0.511 * z], 0.042, 0.061, '#ffdb8e', 5)
    } else {
      b.leaf(
        base,
        [0.77 * x, 0.233 + 0.142 * Math.sin(7 * k), 0.77 * z],
        0.192,
        j % 2 ? '#589753' : '#adc64a'
      )
      b.leaf(base, [0.711 * x, -0.079, 0.711 * z], 0.18, ice ? '#246843' : '#428357')
    }
  }
  const n = water ? 1 : 3
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / 3
    const x = water ? 0 : Math.cos(a) * 0.248,
      z = water ? 0 : Math.sin(a) * 0.238
    const y = i === 2 ? 0.36 : 0.132
    const r = water ? 0.48 : 0.324
    b.orb([x, y, z], [r, r * 0.968, r], i === 1 ? '#f57b09' : '#ffab11', 10, 6)
    b.orb([x - 0.074, y + r * 0.629, z + r * 0.676], [0.096, 0.097, 0.043], '#fff3a9', 6, 3, -0.61)
    if (!water) {
      b.rod([x, y + r * 0.82, z], [x + 0.056, y + r + 0.118, z], 0.04, 0.024, '#593520', 5)
      b.leaf([x, y + r, z], [x + 0.278, y + r + 0.179, z + 0.164], 0.121, '#7ab934')
    }
  }
  return b
}

const glow = `
  float d=dot(q,q);
  opacity=pow(max(.0,1.-d),3.);
  ink=vec3(1.,.517,.048);
`
const ring = `
  float d=length(q);
  float line=1.-smoothstep(.012,.053,abs(d-.914));
  float wash=.31*(1.-smoothstep(.711,.93,d));
  opacity=max(line,wash);
`
const tint = { fire: 'vec3(1.,.052,.016)', mint: 'vec3(.136,1.,.729)', gold: 'vec3(1.,.64,.086)' }

export function chaseProps(p: PoolSet, world: Realm) {
  p.add('barricade', obstacle(world), 9)
  brush(
    p,
    'alert-band',
    12,
    `
    float u=abs(q.x);
    float v=abs(q.y);
    float inner=1.-smoothstep(.81,.999,max(u,v));
    float stripes=1.-smoothstep(.21,.3,abs(fract(3.*q.x+1.6*q.y)-.5));
    float border=1.-smoothstep(.023,.061,abs(max(u,v)-.917));
    opacity=inner*(.317+.217*stripes)+border*.831;
    ink=mix(vec3(.95,.021,.009),vec3(1.,.39,.09),border*.74);
  `,
    { layer: 'horizontal', order: 1 }
  )
  brush(
    p,
    'jump-indicator',
    14,
    `
    float arrow=abs(1.26*q.y-.17-.77*abs(q.x));
    opacity=(1.-smoothstep(.114,.217,arrow))*(1.-smoothstep(.73,.989,abs(q.x)));
    ink=vec3(1.,.766,.21);
  `,
    { layer: 'horizontal', order: 3 }
  )
  brush(
    p,
    'scuff',
    160,
    `
    float cloud=texture2D(grain,q*.27+vec2(.421,salt)).g;
    opacity=(1.-smoothstep(.18,.96,length(q)+.33*(cloud-.5)))*(.44+.56*cloud);
    ink=mix(${world === 'tundra' || world === 'sky' ? 'vec3(.772,.869,1.)' : world === 'ocean' ? 'vec3(.172,.782,.896)' : 'vec3(.826,.429,.156)'},mist,.26);
  `,
    { noise: true, order: 5 }
  )
  brush(p, 'gold-bloom', 60, glow, { additive: true, order: 5 })
  brush(
    p,
    'flight',
    58,
    `
    float across=abs(q.x),end=abs(q.y);
    opacity=(1.-smoothstep(.02,.673,across))*(1.-smoothstep(.29,.989,end));
    ink=mix(mist,vec3(1.,.92,.701),.68);
  `,
    { layer: 'horizontal', order: 3, additive: true, near: 0.04 }
  )
  brush(
    p,
    'rush-edge',
    6,
    `
    float u=abs(q.x);
    float v=abs(q.y);
    float flash=1.-smoothstep(.084,.294,u);
    opacity=(1.-smoothstep(.65,.99,v))*(.49*(1.-smoothstep(.05,.875,u))+.62*flash);
    ink=mix(vec3(1.,.033,.007),vec3(1.,.369,.069),flash);
  `,
    { layer: 'horizontal', order: 3, near: 0.03 }
  )
  brush(
    p,
    'danger-point',
    6,
    `
    float y=q.y*.5+.5;
    float edge=abs(q.x)-(.119+.728*y);
    opacity=(1.-smoothstep(-.039,.042,edge))*(1.-smoothstep(.73,.78,y));
    ink=mix(vec3(1.,.047,.011),vec3(1.,.774,.319),smoothstep(-.18,-.121,edge));
  `,
    { order: 6 }
  )
  for (const [name, rgb] of Object.entries(tint))
    brush(p, 'pulse-' + name, 30, ring + 'ink=' + rgb + ';', { layer: 'horizontal', order: 2 })
  p.add('action-shard', new T.OctahedronGeometry(), 140, new T.MeshBasicMaterial({ color: '#fff49a' }))
}

export function arenaProps(p: PoolSet, world: Realm) {
  p.add('fruit', fruit(world), 16, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  brush(
    p,
    'arena-path',
    2,
    `
    float u=abs(q.x);
    float v=abs(q.y);
    float mask=(1.-smoothstep(.823,.986,u))*(1.-smoothstep(.86,1.,v));
    float head=abs(fract(q.y*2.+abs(q.x)*.48-.5)-.5);
    float arrow=1.-smoothstep(.108,.186,head);
    opacity=mask*(.219+.671*arrow);
    ink=mix(vec3(.96,.023,.009),vec3(1.,.221,.086),arrow);
  `,
    { layer: 'horizontal', order: 3 }
  )
  brush(
    p,
    'arena-edge',
    1,
    `
    float d=length(q);
    float a=atan(q.x,q.y);
    float wash=smoothstep(.752,.901,d)*(1.-smoothstep(.901,.981,d));
    float bright=1.-smoothstep(.002,.013,abs(d-.9));
    float strokes=step(.61,cos(40.*a))*(1.-smoothstep(.002,.009,abs(d-.871)));
    opacity=.245*wash+.911*bright+.678*strokes;
    ink=mix(vec3(.883,.439,.129),vec3(1.,.922,.522),bright);
  `,
    { layer: 'horizontal', order: 1 }
  )
  brush(
    p,
    'arena-speed',
    12,
    `
    float mask=(1.-smoothstep(.2,.86,abs(q.x)))*(1.-q.y*q.y);
    opacity=mask*.83;ink=vec3(.216,.984,.916);
  `,
    { layer: 'horizontal', order: 4, additive: true }
  )
}
