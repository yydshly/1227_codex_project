import type { Species } from '../data/types'
import { Shape, tone, blend, type V, type Dye } from './shape'
import { loft, iris, sweep, tuft, tau, type Section } from './anatomy'
export const ancientKinds = new Set([
  'trike',
  'para',
  'anky',
  'galli',
  'stego',
  'brachio',
  'ptera',
  'raptor',
  'rex',
])
const horn = '#ffeac2'

function frill(b: Shape, y: number, c: Dye, d: Dye, calf: boolean) {
  const n = b.compact ? 12 : 40
  const gold = '#f3af59',
    rust = blend(c, '#9d3228', 0.55)
  // A dish-shaped shield with convex flutes and a scalloped lip. Both faces
  // carry the pattern, since the player usually sees the back of the herd.
  const point = (angle: number, r: number, z: number): V => {
    const t = Math.sin(angle),
      u = Math.cos(angle)
    const scallop = r * (1 + 0.058 * r * Math.cos(angle * 14)) * (calf ? 0.852 : 1)
    return [
      0.688 * scallop * t * (1 + 0.141 * u),
      y + 0.248 + 0.626 * scallop * u,
      0.842 - 0.334 * r * u - 0.156 * r * t * t + z,
    ]
  }
  const rings = b.compact
    ? [
        [0.08, 0.103],
        [1, 0],
        [0.075, -0.09],
      ]
    : [
        [0.05, 0.113],
        [0.526, 0.113],
        [0.792, 0.082],
        [0.957, 0.042],
        [1, 0],
        [0.913, -0.052],
        [0.773, -0.071],
        [0.411, -0.094],
        [0.05, -0.09],
      ]
  b.rings(
    rings.map(([r, z]) => Array.from({ length: n }, (_, i) => point((i * tau) / n, r, z))),
    (j, i) => {
      if (b.compact) return j === 0 ? c : rust
      const t = Math.cos(((i + 0.5) * tau) / n)
      if (j === 3 || j === 4) return t < -0.34 ? d : gold
      if (j === 2 || j === 5) return rust
      if (t < -0.36) return d
      return tone(i % 3 === 1 ? d : c, 0.79 + 0.29 * Math.sin(i * 0.43))
    },
    true,
    0.53
  )
  if (!b.compact)
    for (let i = -5; i <= 5; i++) {
      const t = (i * tau) / 14
      const base = point(t, 0.951, 0),
        tip = point(t, calf ? 1.133 : 1.212, -0.038)
      b.rod(base, tip, 0.074, 0.008, horn, 6, 0.648)
      const u = point(t, 0.301, -0.101),
        v = point(t, 0.925, -0.069)
      tuft(
        b,
        u,
        v,
        [0.048 * Math.cos(t), -0.043 * Math.sin(t), 0.015 * Math.sin(t)],
        blend(c, gold, 0.269),
        [0, 0.001, -0.038]
      )
    }
}

function pterosaur(b: Shape, c: Dye, d: Dye) {
  loft(
    b,
    [
      [-0.637, 0.067, 0.053, 0.047],
      [-0.381, 0.051, 0.137, 0.149],
      [0.112, 0.057, 0.209, 0.183],
      [0.413, 0.076, 0.159, 0.168],
      [0.598, 0.14, 0.111, 0.107],
    ],
    (_, t) => (Math.sin(t) < -0.315 ? horn : c)
  )
  b.rig(5, [0, 0.137, 0.452])
  sweep(
    b,
    [
      [0, 0.1, 0.38, 0.151],
      [0, 0.276, 0.713, 0.122],
      [0, 0.401, 0.919, 0.129],
    ],
    c
  )
  loft(
    b,
    [
      [0.807, 0.391, 0.076, 0.086],
      [0.959, 0.409, 0.146, 0.128],
      [1.117, 0.376, 0.134, 0.096],
      [1.681, 0.307, 0.008, 0.009],
    ],
    (_, t) => (Math.sin(t) < -0.021 ? '#914030' : '#eea058'),
    8
  )
  sweep(
    b,
    [
      [0, 0.407, 0.916, 0.136],
      [0, 0.549, 0.713, 0.129],
      [0, 0.73, 0.395, 0.009],
    ],
    [d, c],
    6,
    0.762
  )
  for (const k of [-1, 1]) {
    b.rig(5, [0, 0.137, 0.452])
    iris(b, [k * 0.126, 0.45, 0.971], 0.04)
    b.rig()
    sweep(
      b,
      [
        [k * 0.103, 0.003, -0.246, 0.054],
        [k * 0.178, -0.076, -0.543, 0.029],
        [k * 0.232, -0.084, -0.786, 0.014],
      ],
      d,
      4
    )
    b.rig(7, [k * 0.127, 0.128, 0.157])
    const v = (x: number, y: number, z: number): V => [k * x, y, z]
    const joints: V[] = [
      v(0.058, 0.076, 0.299),
      v(0.533, 0.169, 0.218),
      v(1.044, 0.33, 0.455),
      v(1.524, 0.305, 0.081),
      v(1.999, 0.221, -0.415),
      v(2.274, 0.115, -0.794),
    ]
    const hand = joints[2]
    const hem = [
      v(0.13, -0.044, -0.565),
      v(0.513, 0.102, -0.269),
      v(0.983, 0.185, -0.184),
      v(1.518, 0.171, -0.302),
      v(1.955, 0.119, -0.554),
      joints[5],
    ]
    for (let i = 0; i < 5; i++) {
      const a = joints[i],
        e = joints[i + 1],
        u = hem[i],
        h = hem[i + 1]
      b.face(a, e, u, tone(c, 1.046 - i * 0.035))
      if (i < 4) b.face(e, h, u, blend(c, d, 0.16))
      b.rod(a, e, 0.071 - 0.013 * i, 0.057 - 0.013 * i, d, 5)
      if (!b.compact && i > 0) b.rod(hand, h, 0.024, 0.005, d, 4)
    }
    b.rod(hand, v(1.094, 0.457, 0.517), 0.046, 0.009, horn, 4)
  }
}

function haunches(b: Shape, a: Species, H: number, girth: number, biped: boolean) {
  const { id, coat: c, detail: d } = a
  const rex = id === 'rex'
  const shade = blend(c, d, 0.618)
  const width = biped ? (rex ? 0.178 : 0.124) : id === 'brachio' ? 0.173 : id === 'anky' ? 0.128 : 0.146
  for (const k of [-1, 1])
    for (const sign of [-1, 1]) {
      const fore = sign > 0
      const x = k * girth * 0.627,
        z = sign * (biped ? 0.269 : 0.537)
      b.rig(fore ? (k > 0 ? 2 : 1) : k > 0 ? 3 : 4, [x, H, z])
      if (biped && fore) {
        const t = rex ? 0.592 : 1
        sweep(
          b,
          [
            [x, H, 0.419, 0.106],
            [1.22 * x, H - 0.289 * t, 0.427, 0.072],
            [1.28 * x, H - 0.381 * t, 0.679, 0.04],
            [1.37 * x, H - 0.462 * t, 0.717, 0.024],
          ],
          [c, shade, d],
          6
        )
        if (!b.compact)
          for (let j = -1; j < 2; j++)
            b.rod(
              [1.37 * x, H - 0.438 * t, 0.717],
              [1.37 * x + j * 0.033, H - 0.55 * t, 0.769],
              0.02,
              0.005,
              horn,
              4
            )
        continue
      }
      const foot = x * (biped ? 1.307 : 1.108)
      const r = width
      const heel = z + (biped ? -0.13 : fore ? 0.015 : -0.083)
      const knee = z + (biped ? 0.205 : fore ? -0.075 : 0.117)
      const profile: Section[] = [
        [0.015, z + 0.065, r * 1.107, r * 1.298, foot],
        [H * 0.094, z + 0.045, r * 1.106, r * 1.219, foot],
        [H * 0.197, z, r * 0.853, r * 0.97, foot],
        [H * 0.326, heel, r * (biped ? 0.684 : 0.957), r * 0.988, foot],
        [H * 0.475, (heel + knee) * 0.5, r * 0.98, r * 1.037, x * 1.2],
        [H * 0.632, knee, r * 1.189, r * 1.417, x * 1.14],
        [H * 0.823, (knee + z) * 0.5, r * 1.288, r * 1.84, x * 1.194],
        [H * 1.04, z, r * 1.306, r * 1.88, x],
        [H * 1.218, z, r * 0.749, r * 1.23, x * 0.761],
      ]
      loft(
        b,
        b.compact ? profile.filter((_, i) => i % 2 === 0) : profile,
        (i, t) =>
          i === 0
            ? shade
            : i < 3 && !b.compact
              ? blend(c, d, 0.384)
              : tone(c, 0.821 + 0.197 * Math.cos(t) * k),
        8,
        true
      )
      if (!b.compact)
        for (let j = -1; j < 2; j++) {
          const toe = foot + j * r * 0.61
          b.rod(
            [toe, H * 0.079, z + r],
            [toe + j * 0.027, 0.039, z + r * (biped ? 2.712 : 1.863) - Math.abs(j) * 0.038],
            r * 0.396,
            biped ? 0.002 : r * 0.221,
            blend(horn, d, 0.529),
            5,
            0.89
          )
        }
    }
  b.rig()
}

export function dinosaur(a: Species, b: Shape, calf = false) {
  const { id, detail: d } = a
  const c = calf ? blend(a.coat, id === 'anky' ? '#9cbc85' : '#ffac4d', 0.394) : a.coat
  if (id === 'ptera') return pterosaur(b, c, d)
  const biped = ['galli', 'raptor', 'rex', 'para'].includes(id)
  const long = id === 'brachio',
    trike = id === 'trike',
    anky = id === 'anky',
    stego = id === 'stego',
    rex = id === 'rex'
  const H = biped ? 1.06 : long ? 1.18 : anky ? 0.579 : 0.832
  const w = anky ? 0.564 : trike ? 0.493 : biped ? (rex ? 0.364 : 0.265) : 0.44
  const h = anky ? 0.374 : trike ? 0.466 : biped ? 0.344 : 0.492
  const color = blend(c, d, 0.47)
  const belly = blend(c, horn, 0.389)
  const trunk: Section[] = [
    [-0.943, H, 0.204, h * 0.533],
    [-0.727, H + 0.023, w * 0.812, h * 0.871],
    [-0.569, H + 0.04, w * 0.947, h * 0.97],
    [-0.363, H + 0.026, w * 0.996, h],
    [0, H, w, h * 1.026],
    [0.24, H, w * 0.982, h],
    [0.429, H + 0.021, w * 0.928, h * 0.978],
    [0.587, H + 0.024, w * 0.82, h * 0.869],
    [0.782, H + 0.043, w * 0.571, h * 0.694],
  ]
  loft(
    b,
    b.compact ? trunk.filter((_, i) => i % 2 === 0) : trunk,
    (j, t) => {
      const s = Math.sin(t)
      if (s < -0.536) return belly
      if (s > 0.918) return d
      if (s > 0.15) return j % 2 === 0 ? color : tone(c, 0.971)
      return c
    },
    14
  )
  haunches(b, a, H, w, biped)
  b.rig(9, [0, H, -0.686])
  const tail = long ? -2.435 : trike ? -1.896 : -2.107
  const y = H + (biped ? 0.118 : -0.142)
  loft(
    b,
    [
      [tail, y, anky ? 0.084 : 0.019, anky ? 0.09 : 0.023],
      [tail * 0.835 - 0.148, y - 0.031, 0.072, 0.1],
      [-1.387, H - 0.058, 0.122, 0.156],
      [-1.142, H - 0.039, 0.185, 0.189],
      [-0.937, H, 0.226, 0.236],
      [-0.729, H, 0.266, 0.283],
    ],
    (j, t) => (Math.sin(t) < -0.443 ? belly : Math.sin(t) > 0.61 ? (j % 2 ? d : color) : c),
    10
  )
  if (anky) b.orb([0, y, tail], [0.268, 0.179, 0.277], d, 8, 5)
  if (stego)
    for (const k of [-1, 1]) {
      b.rod([0, H - 0.102, -1.479], [k * 0.404, H + 0.163, -1.73], 0.077, 0.005, horn)
      b.rod([0, H - 0.139, -1.791], [k * 0.323, H + 0.064, -2.017], 0.061, 0.005, horn)
    }
  b.rig()
  if (stego || anky) {
    for (let j = 0; j < 10; j++) {
      const z = -1.171 + j * 0.201,
        y = H + Math.max(0.056, h - z * z * 0.304)
      if (stego) {
        const x = j % 2 ? 0.089 : -0.089,
          rad = 0.262 + 0.347 * Math.sin(j * 0.346)
        if (b.compact) {
          tuft(b, [x, y - 0.12, z], [x * 1.74, y + rad, z - 0.07], [0, 0.015, 0.19], d, [
            Math.sign(x) * 0.055,
            0.009,
            0,
          ])
          continue
        }
        loft(
          b,
          [
            [y - 0.147, z, 0.059, 0.132, x],
            [y + rad * 0.433, z - 0.047, 0.065, 0.181, x * 1.401],
            [y + rad * 0.781, z - 0.062, 0.041, 0.12, x * 1.6],
            [y + rad, z - 0.064, 0.012, 0.013, x * 1.741],
          ],
          (j) => (j === 2 ? '#f4aa51' : d),
          5,
          true
        )
      } else if (j > 1)
        for (const k of [-1, 0, 1]) {
          if (b.compact && k === 0) continue
          const x = k * 0.314,
            center = y - 0.078 * Math.abs(k)
          if (!b.compact) b.orb([x, center, z], [0.191, 0.13, 0.154], tone(d, 1.29 - 0.272 * (j % 2)), 6, 3)
          b.rod([x, center - 0.042, z], [x * 1.423, center + 0.216, z - 0.064], 0.145, 0.014, d, 5)
        }
    }
  }
  const neck = long ? 2.861 : biped ? (rex ? 1.506 : 1.711) : H + 0.109
  b.rig(5, [0, H, 0.483])
  const f = trike ? 0.341 : rex ? 0.269 : long ? 0.146 : 0.163
  if (biped || long) {
    const L = neck - H
    loft(
      b,
      [
        [H - 0.166, 0.47, w * 0.73, h * 0.8],
        [H + 0.11, 0.633, w * 0.69, h * 0.73],
        [H + 0.56 * L, 0.782, f * 0.851, f * 0.969],
        [neck - 0.102, 0.865, f * 0.842, f * 0.953],
        [neck + 0.046, 0.951, f * 0.572, f * 0.6],
      ],
      (_, t) => (Math.sin(t) > 0.62 ? d : Math.sin(t) < -0.61 ? belly : c),
      10,
      true
    )
  } else
    sweep(
      b,
      [
        [0, H, 0.498, 0.34],
        [0, H + 0.044, 0.726, 0.279],
        [0, neck, 1.062, f * 0.924],
      ],
      c,
      9
    )
  const face: Section[] = [
    [0.789, neck, f * 0.492, f * 0.792],
    [0.968, neck + 0.014, f * 0.927, f],
    [1.108, neck + 0.006, f, f],
    [1.232, neck - 0.038, f * 0.872, f * 0.804],
    [1.357, neck - 0.091, f * 0.793, f * 0.658],
    [1.52, neck - 0.129, f * 0.623, f * 0.539],
    [1.608, neck - 0.177, f * 0.437, f * 0.353],
  ]
  loft(
    b,
    face,
    (j, t) => (j === 5 && trike ? '#482b2e' : Math.sin(t) < -0.379 ? belly : j === 4 ? color : c),
    12
  )
  for (const k of [-1, 1]) {
    iris(b, [k * f * 0.968, neck + 0.052, 1.149], trike ? (calf ? 0.072 : 0.059) : 0.04)
    if (!b.compact) {
      b.orb([k * f * 0.512, neck - 0.062, 1.483], [0.029, 0.023, 0.041], d, 5, 3)
      b.rod([k * f * 0.73, neck - 0.151, 1.286], [k * f * 0.553, neck - 0.184, 1.577], 0.02, 0.009, d, 4)
      tuft(
        b,
        [k * f * 0.935, neck + 0.073, 1.029],
        [k * f * 0.835, neck + 0.072, 1.299],
        [0, 0.037, 0],
        color,
        [k * 0.04, 0.018, 0]
      )
    }
  }
  if (trike) {
    frill(b, neck, c, d, calf)
    for (const k of [-1, 1]) {
      const size = calf ? 0.484 : 1
      sweep(
        b,
        [
          [k * 0.178, neck + 0.166, 1.05, 0.131],
          [k * 0.232, neck + 0.255, 1.238, 0.112],
          [k * 0.293, neck + 0.358 * size + 0.078, 1.249 + 0.266 * size, 0.064],
          [k * 0.341, neck + 0.445 * size + 0.075, 1.277 + 0.548 * size, 0.01],
        ],
        [color, '#e8ba7f', horn],
        8
      )
    }
    sweep(
      b,
      [
        [0, neck - 0.011, 1.406, 0.089],
        [0, neck + 0.14, 1.493, 0.064],
        [0, neck + (calf ? 0.177 : 0.274), 1.602, 0.006],
      ],
      ['#edbc83', horn],
      7
    )
  } else if (id === 'para') {
    sweep(
      b,
      [
        [0, neck + 0.057, 1.188, 0.116],
        [0, neck + 0.194, 0.947, 0.119],
        [0, neck + 0.318, 0.63, 0.09],
        [0, neck + 0.361, 0.395, 0.041],
      ],
      [c, d, '#e47e3d'],
      8
    )
  } else if ((rex || id === 'raptor') && !b.compact) {
    for (let i = 0; i < 6; i++)
      for (const k of [-1, 1]) {
        const x = k * f * (0.837 - 0.049 * i),
          y = neck - 0.137 - 0.006 * i,
          z = 1.24 + 0.053 * i
        b.rod([x, y, z], [x * 1.022, y - 0.082, z + 0.014], 0.021, 0.003, horn, 4)
      }
  }
}
