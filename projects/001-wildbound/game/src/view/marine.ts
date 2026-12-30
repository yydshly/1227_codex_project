import { Shape, tone, blend, type Dye, type V } from './shape'
import type { Species } from '../data/types'
import { loft, sweep, iris, tau, type Section } from './anatomy'
export const pelagic = new Set([
  'sardine',
  'dolphin',
  'whale',
  'sail',
  'turtle',
  'ray',
  'marlin',
  'shark',
  'orca',
])

type Fin = [number, number, number, number, number][]
// Chord and pitch vary from root to tip. Use the same sections for flukes,
// turtle paddles and the ray's flexible pectoral fins.
function fin(b: Shape, k: number, profile: Fin, top: Dye, underside: Dye, edge: Dye = top) {
  const n = b.compact ? 4 : 8
  const rings = profile.map(([x, y, z, h, w]) =>
    Array.from({ length: n }, (_, i): V => {
      const angle = (tau * i) / n
      return [k * x, y + Math.sin(angle) * h, z - k * Math.cos(angle) * w]
    })
  )
  b.rings(
    rings,
    (row, i) =>
      i >= n / 2 ? underside : row === profile.length - 2 || i === (k > 0 ? 0 : n / 2 - 1) ? edge : top,
    true,
    0.69
  )
}

function turtle(a: Species, b: Shape) {
  const { coat: c, detail: d } = a
  const ridge = blend(c, d, 0.19),
    deep = blend(c, '#142842', 0.6)
  // The scutes lie on a shared domed shell so their edges never float.
  const n = b.compact ? 10 : 16
  const rings = [
    [-0.091, 0.49],
    [-0.057, 0.84],
    [0.109, 1],
    [0.165, 1],
    [0.321, 0.87],
    [0.452, 0.67],
    [0.544, 0.407],
    [0.571, 0.161],
  ]
  const shell = rings.map(([y, r], j) =>
    Array.from({ length: n }, (_, i): V => {
      const t = ((i + 0.26 * (j % 2)) * tau) / n
      const z = Math.cos(t)
      return [0.705 * r * Math.sin(t) * (1 + 0.129 * z), y, 0.93 * r * z]
    })
  )
  b.rings(
    shell,
    (row, i) => {
      if (row < 2) return d
      if (row === 2) return ridge
      if (row === 3) return i % 2 ? c : deep
      return tone((i + row) % 3 === 1 ? deep : c, 1 - 0.16 * (i % 3))
    },
    true,
    0.54
  )
  if (!b.compact)
    for (let j = 3; j < 7; j++) {
      for (let i = 0; i < n; i++) {
        const p = shell[j][i]
        if (j === 5 || j === 6) b.rod(p, shell[j][(i + 1) % n], 0.009, 0.008, ridge, 3)
        if (i % 2 === (j === 6 ? 1 : 0)) b.rod(p, shell[j + 1][i], 0.012, 0.008, ridge, 3)
      }
    }
  b.rig(5, [0, 0.166, 0.739])
  loft(
    b,
    [
      [0.68, 0.155, 0.158, 0.115],
      [0.942, 0.172, 0.181, 0.178],
      [1.111, 0.185, 0.227, 0.199],
      [1.251, 0.165, 0.182, 0.134],
      [1.33, 0.141, 0.095, 0.077],
    ],
    (j, t) => (Math.sin(t) < -0.26 ? d : j === 3 ? ridge : c)
  )
  for (const k of [-1, 1]) {
    iris(b, [k * 0.207, 0.233, 1.132], 0.049)
    b.rig(7, [k * 0.411, 0.125, 0.442])
    fin(
      b,
      k,
      [
        [0.32, 0.102, 0.39, 0.091, 0.159],
        [0.602, 0.151, 0.509, 0.092, 0.179],
        [0.857, 0.138, 0.489, 0.078, 0.214],
        [1.109, 0.055, 0.364, 0.054, 0.17],
        [1.319, -0.047, 0.186, 0.028, 0.115],
        [1.37, -0.108, 0.04, 0.009, 0.033],
      ],
      c,
      ridge,
      deep
    )
    if (!b.compact)
      for (let i = 0; i < 5; i++) {
        const x = 0.621 + i * 0.128
        b.orb([k * x, 0.235 - i * i * 0.008, 0.598 - i * 0.035], [0.047, 0.017, 0.059], ridge, 5, 3)
      }
    b.rig(7, [k * 0.278, 0.119, -0.481])
    fin(
      b,
      k,
      [
        [0.21, 0.121, -0.534, 0.062, 0.15],
        [0.439, 0.064, -0.638, 0.063, 0.222],
        [0.658, 0.023, -0.792, 0.036, 0.128],
        [0.727, 0.02, -0.91, 0.015, 0.032],
      ],
      c,
      ridge,
      deep
    )
    b.rig(5, [0, 0.166, 0.739])
  }
}

function manta(a: Species, b: Shape) {
  const { coat: c, detail: d } = a
  const blue = blend(c, '#4773ac', 0.45)
  loft(
    b,
    [
      [-0.93, 0.035, 0.078, 0.06],
      [-0.598, 0.047, 0.39, 0.12],
      [-0.216, 0.06, 0.646, 0.203],
      [0.323, 0.086, 0.656, 0.191],
      [0.574, 0.092, 0.603, 0.134],
      [0.718, 0.042, 0.397, 0.092],
    ],
    (row, t) => (Math.sin(t) < -0.08 ? d : row >= 3 ? blue : c),
    12
  )
  for (const k of [-1, 1]) {
    iris(b, [k * 0.508, 0.164, 0.54], 0.048)
    sweep(
      b,
      [
        [k * 0.397, 0.078, 0.519, 0.137],
        [k * 0.486, 0.114, 0.746, 0.126],
        [k * 0.446, 0.113, 0.968, 0.068],
        [k * 0.387, 0.134, 1.094, 0.023],
      ],
      [blue, c, d],
      8,
      0.4
    )
    b.rig(7, [k * 0.44, 0.095, 0])
    fin(
      b,
      k,
      [
        [0.296, 0.07, 0.022, 0.149, 0.63],
        [0.587, 0.096, -0.015, 0.126, 0.626],
        [0.93, 0.145, -0.058, 0.081, 0.464],
        [1.32, 0.145, -0.118, 0.054, 0.318],
        [1.608, 0.055, -0.25, 0.044, 0.182],
        [1.902, -0.103, -0.477, 0.012, 0.021],
      ],
      c,
      d,
      blue
    )
    if (!b.compact)
      for (let i = 0; i < 4; i++)
        b.orb(
          [k * (0.544 + i * 0.091), 0.225 - i * 0.003, 0.324 - i * 0.073],
          [0.113 - i * 0.021, 0.026, 0.061],
          i === 0 ? d : blue,
          5,
          3
        )
    b.rig()
  }
  b.rig(9, [0, 0, -0.703])
  sweep(
    b,
    [
      [0, 0.042, -0.694, 0.092],
      [0, 0.021, -0.967, 0.051],
      [0, -0.036, -1.63, 0.027],
      [0, -0.007, -2.211, 0.007],
    ],
    c,
    5
  )
}

function sail(b: Shape, c: Dye, d: Dye) {
  const n = b.compact ? 6 : 15
  const spine = (i: number, h: number): V => {
    const t = i / n
    return [
      0.015 * Math.sin(4 * t),
      0.187 + 0.065 * t + h * (0.35 + 0.567 * Math.sin(t * 2.87) + 0.112 * t),
      -0.837 + t * 1.324 - h * (0.195 + 0.12 * t),
    ]
  }
  for (let i = 0; i < n; i++) {
    b.quad(
      spine(i, 0),
      spine(i, 0.91),
      spine(i + 1, 0.91),
      spine(i + 1, 0),
      tone(c, 0.78 + 0.24 * Math.cos(i * 3.08))
    )
    b.quad(spine(i, 0.91), spine(i, 1), spine(i + 1, 1), spine(i + 1, 0.91), d)
    if (!b.compact) b.rod(spine(i, 0), spine(i, 1), 0.018, 0.011, '#448dc2', 4)
  }
}

export function marine(a: Species, b: Shape, calf = false) {
  const { id, detail: d } = a
  const c = calf ? (id === 'sardine' ? '#49dad5' : blend(a.coat, d, 0.082)) : a.coat
  if (id === 'turtle') return turtle(a, b)
  if (id === 'ray') return manta(a, b)
  const hump = id === 'whale',
    orca = id === 'orca',
    dolphin = id === 'dolphin'
  const mammal = hump || orca || dolphin
  const shark = id === 'shark',
    fish = id === 'sardine',
    sword = id === 'marlin' || id === 'sail'
  const w = hump ? 0.485 : orca ? 0.429 : fish ? (calf ? 0.218 : 0.173) : sword ? 0.214 : 0.31
  const h = (hump ? 0.45 : orca ? 0.427 : fish ? 0.252 : sword ? 0.285 : 0.334) * (calf ? 1.128 : 1)
  const snout = hump ? 1.469 : orca ? 1.345 : 1.217
  const back = blend(c, '#031329', fish ? 0.67 : 0.34),
    ridge = blend(c, '#46a5ca', hump ? 0.165 : 0.26)
  const flank = blend(c, d, hump ? 0.128 : 0.41)
  const body: Section[] = [
    [-0.717, 0, w * 0.61, h * 0.658],
    [-0.468, 0.012, w * 0.83, h * 0.86],
    [-0.182, 0.02, w * 0.952, h * 0.972],
    [0.218, 0.035, w, h],
    [0.578, 0.037, w * 0.97, h * 0.954],
    [0.786, 0.032, w * 0.902, h * (hump ? 0.86 : 0.859)],
    [snout - 0.232, 0.01, w * (hump ? 0.783 : 0.69), h * (hump ? 0.63 : 0.659)],
    [snout - 0.103, -0.008, w * (hump ? 0.589 : 0.454), h * (hump ? 0.43 : 0.382)],
    [snout, -0.046, w * (hump ? 0.279 : 0.145), h * 0.136],
  ]
  const sections = b.compact ? body.filter((_, i) => i % 2 === 0) : body
  const count = fish ? 10 : 16
  const skin = (j: number, angle: number): Dye => {
    const y = Math.sin(angle)
    if (y < -0.42) return d
    if (orca) return c
    if (y < 0) return flank
    if (y < 0.43) return sword && j % 2 === 0 ? '#429ed4' : ridge
    return y > 0.76 ? back : c
  }
  loft(b, sections, skin, count, false, 0.83)
  if (sword || dolphin) {
    loft(
      b,
      [
        [0.996, -0.061, 0.137, 0.105],
        [1.19, -0.079, 0.107, 0.08],
        [1.413, -0.077, 0.069, 0.059],
        [sword ? (calf ? 1.786 : 2.103) : 1.57, -0.044, sword ? 0.005 : 0.04, sword ? 0.006 : 0.036],
      ],
      (_, t) => (Math.sin(t) < 0 ? d : c),
      8
    )
  }
  if (id === 'sail') sail(b, c, ridge)
  else {
    const tip = hump ? 0.146 : orca ? 0.763 : fish ? 0.188 : 0.43
    const offset = hump ? -0.344 : 0
    const y = hump ? h * 0.874 : h
    loft(
      b,
      [
        [y * 0.61, offset, 0.066, 0.371],
        [y * 0.998, offset - 0.069, 0.062, 0.256],
        [y + tip * 0.394, offset - 0.155, 0.036, 0.137],
        [y + tip * 0.761, offset - 0.22, 0.018, 0.064],
        [y + tip, offset - 0.327, 0.005, 0.014],
      ],
      (j) => (j === 3 ? ridge : back),
      7,
      true
    )
  }
  for (const k of [-1, 1]) {
    const e = hump ? 0.787 : 0.866
    iris(
      b,
      [k * w * (hump ? 0.902 : 0.787), hump ? 0 : 0.057, e],
      (hump ? 0.047 : fish ? 0.043 : 0.038) * (calf ? 1.36 : 1),
      back
    )
    if (orca) {
      b.orb([k * w * 0.907, 0.169, 0.521], [0.067, 0.096, 0.209], d, 7, 4, -0.104)
      b.orb([k * w * 0.68, -0.136, -0.393], [0.089, 0.062, 0.304], d, 7, 3, -0.344)
    }
    if (hump && !b.compact) {
      // Tubercles, lower lip and throat grooves follow the curved mandible.
      for (let i = 3; i < 8; i++) {
        const [z, y, width, height] = body[i]
        b.orb([k * width * 0.719, y + height * 0.686, z], [0.028, 0.026, 0.028], flank, 5, 3)
      }
      for (let i = 0; i < 5; i++) {
        const angle = i === 0 ? 0.241 : 0.545 + i * 0.184
        const path = body
          .slice(i === 0 ? 5 : 2)
          .map(([z, y, width, height], j): [number, number, number, number] => [
            k * (width + 0.005) * Math.cos(angle),
            y - (height + 0.007) * Math.sin(angle),
            z,
            0.012 - j * 0.0008,
          ])
        sweep(b, path, i === 0 ? back : blend(flank, d, 0.26), 4)
      }
    }
    if (!b.compact && shark)
      for (let i = 0; i < 4; i++) {
        const z = 0.47 + i * 0.061
        const x = k * w * (0.972 - 0.015 * i)
        sweep(
          b,
          [
            [x * 0.931, 0.144, z, 0.009],
            [x, 0.038, z + 0.022, 0.015],
            [x * 0.926, -0.061, z + 0.045, 0.006],
          ],
          back,
          4
        )
      }
    if (!b.compact && fish)
      for (let i = 0; i < 5; i++)
        b.orb(
          [k * w * (0.943 - 0.019 * Math.abs(i - 2)), 0.08, 0.548 - 0.162 * i],
          [0.013, 0.021, 0.026],
          back,
          4,
          2
        )
    b.rig(7, [k * w * 0.759, -0.037, 0.282])
    const length = hump ? 1.569 : fish ? 0.408 : shark ? 1.047 : 0.791
    const chord = hump ? 0.205 : fish ? 0.087 : 0.163
    const z = fish ? 0.464 : 0.86
    fin(
      b,
      k,
      [
        [w * 0.535, -0.045, 0.287, chord * 0.56, chord * 0.798],
        [length * 0.494, -0.083, 0.267 - z * 0.24, chord * 0.416, chord * 1.19],
        [length * 0.733, -0.168, 0.273 - z * 0.553, chord * 0.257, chord],
        [length * 0.93, -0.194, 0.264 - z * 0.864, chord * 0.161, chord * 0.549],
        [length, -0.188, 0.295 - z, chord * 0.04, chord * 0.163],
      ],
      hump ? flank : c,
      orca ? c : d,
      hump ? d : back
    )
    if (!b.compact && hump)
      for (let i = 0; i < 8; i++) {
        const t = i / 7
        b.orb([k * (0.77 + 0.622 * t), -0.063 - 0.12 * t, 0.302 - t * 0.618], [0.044, 0.042, 0.053], d, 5, 3)
      }
    b.rig()
  }
  b.rig(mammal ? 10 : 9, [0, 0, -0.717])
  loft(
    b,
    [
      [-1.509, 0.019, w * 0.198, h * 0.164],
      [-1.302, 0.018, w * 0.224, h * 0.247],
      [-1.11, 0.01, w * 0.314, h * 0.376],
      [-0.926, 0, w * 0.455, h * 0.519],
      body[0],
    ],
    skin,
    count
  )
  for (const k of [-1, 1]) {
    if (mammal) {
      const radius = hump ? 0.934 : 0.664
      fin(
        b,
        k,
        [
          [0.012, 0.022, -1.474, 0.057, 0.164],
          [0.184 * radius, 0.019, -1.508, 0.07, 0.221],
          [0.529 * radius, 0.034, -1.562, 0.044, 0.188],
          [0.838 * radius, 0.082, -1.671, 0.034, 0.124],
          [radius, 0.127, -1.809, 0.008, 0.017],
        ],
        c,
        orca ? c : d,
        back
      )
    } else {
      const reach = shark && k > 0 ? 0.817 : 0.497
      const blade: Section[] = [
        [0, -1.375, 0.047, 0.146],
        [k * reach * 0.275, -1.473, 0.043, 0.133],
        [k * reach * 0.696, -1.608, 0.026, 0.098],
        [k * reach, -1.79, 0.003, 0.013],
      ]
      loft(b, k > 0 ? blade : blade.reverse(), (_, t) => (Math.sin(t) < 0 ? back : c), 6, true)
    }
  }
}
