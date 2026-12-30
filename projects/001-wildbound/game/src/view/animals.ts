import { bone, loft, ear, sweep, iris, tuft, tau, type Section } from './anatomy'
import { bird } from './plumage'
import { ungulate } from './ungulates'
import { ancientKinds, dinosaur } from './prehistoric'
import { pelagic, marine } from './marine'
import { Shape, blend, tone, type Dye, type V } from './shape'
import { elderCoat, ageMarks } from './elder'
import type { Species } from '../data/types'

export { bird }
const black = '#251d21',
  ivory = '#fff1ca'
export function eye(b: Shape, p: V, size = 0.044) {
  iris(b, p, size)
}

// Give paws, ankles and shoulders a continuous outline through the walk cycle.
function legs(b: Shape, c: Dye, d: Dye, w: number, h: number, t: number, heavy = false) {
  for (const side of [-1, 1])
    for (const dir of [-1, 1]) {
      const fore = dir > 0,
        x = w * side,
        z = 0.553 * dir
      const foot = heavy ? 0.984 : 0.724,
        shin = heavy ? 0.91 : 0.493
      const heel = z - (fore ? 0.009 : heavy ? 0.064 : 0.109)
      const knee = z + (fore ? -0.059 : 0.117)
      b.rig(fore ? (side > 0 ? 2 : 1) : side > 0 ? 3 : 4, [x, h, z])
      const profile: Section[] = [
        [0.013, z + 0.06, t * foot, t * foot * 1.411, x * 1.118],
        [0.083, z + 0.048, t * foot, t * foot * 1.329, x * 1.118],
        [h * 0.166, z + 0.004, t * shin, t * shin * 1.163, x * 1.121],
        [h * 0.28, heel, t * shin, t * shin * 1.084, x * 1.127],
        [h * 0.39, heel, t * shin * 1.14, t * shin * 1.308, x * 1.16],
        [h * 0.585, knee, t * 0.937, t * 1.12, x * 1.126],
        [h * 0.804, z + (knee - z) * 0.59, t * 1.249, t * 1.531, x * 1.063],
        [h * 0.998, z, t * 1.224, t * 1.646, x * 0.989],
        [h * 1.219, z, t * 0.774, t * 1.086, x * 0.802],
      ]
      loft(
        b,
        b.compact ? profile.filter((_, i) => i % 2 === 0) : profile,
        (j, t) => {
          if (j === 0) return d
          if (!b.compact && j < 4) return blend(d, c, 0.128 * j)
          return tone(c, 0.94 + 0.129 * Math.cos(t) * side)
        },
        7,
        true
      )
      if (!b.compact)
        for (let i = -1; i < 2; i++)
          b.orb(
            [x * 1.114 + t * foot * 0.51 * i, 0.056, z + 0.051 + t * foot * (1.14 - 0.183 * Math.abs(i))],
            [t * foot * 0.387, heavy ? 0.061 : 0.037, t * foot * 0.463],
            heavy ? blend(c, ivory, 0.135) : d,
            5,
            3
          )
    }
  b.rig()
}

function elephant(a: Species, b: Shape, calf = false, elder = false) {
  const { coat: c, detail: d } = a
  const shade = blend(c, d, 0.606)
  loft(
    b,
    [
      [-1.019, 0.947, 0.136, 0.184],
      [-0.946, 1, 0.374, 0.432],
      [-0.725, 1.064, 0.519, 0.586],
      [-0.455, 1.083, 0.612, 0.614],
      [-0.107, 1.074, 0.659, 0.633],
      [0.327, 1.102, 0.643, 0.635],
      [0.597, 1.103, 0.569, 0.574],
      [0.864, 1.103, 0.462, 0.45],
    ],
    (_, t) => (Math.sin(t) < -0.665 ? shade : tone(c, 1 + 0.073 * Math.cos(t * 6))),
    14
  )
  legs(b, c, tone(c, 0.819), 0.342, 0.932, 0.228, true)
  b.rig(6, [0, 1.28, -0.919])
  sweep(
    b,
    [
      [0, 1.28, -0.919, 0.063],
      [0.041, 1.131, -1.076, 0.043],
      [0.074, 0.754, -1.179, 0.029],
      [0.124, 0.451, -1.134, 0.062],
      [0.107, 0.311, -1.115, 0.006],
    ],
    [c, shade, d, d],
    6
  )
  b.rig(5, [0, 1.199, 0.697])
  loft(
    b,
    [
      [0.535, 1.308, 0.292, 0.298],
      [0.815, 1.337, 0.506, 0.487],
      [1.052, 1.369, 0.476, 0.474],
      [1.219, 1.306, 0.389, 0.395],
      [1.338, 1.267, 0.259, 0.261],
      [1.407, 1.154, 0.166, 0.156],
    ],
    (_, t) => (Math.sin(t) < -0.683 ? shade : c),
    14
  )
  for (const k of [-1, 1]) {
    const v = (x: number, y: number, z: number): V => [x * k, y, z]
    // The ear folds back at the outer margin. Narrow contrasting folds
    // define the silhouette even at chase camera distance.
    const perimeter = [
      v(0.289, 1.582, 0.893),
      v(0.531, 1.769, 0.85),
      v(0.862, 1.782, 0.754),
      v(1.044, 1.72, 0.65),
      v(1.084, 1.584, 0.583),
      elder && k === 1 ? v(0.886, 1.473, 0.69) : v(1.031, 1.455, 0.582),
      v(1.045, 1.332, 0.587),
      v(0.908, 1.128, 0.622),
      v(0.857, 0.949, 0.694),
      v(0.738, 0.869, 0.74),
      v(0.716, 0.716, 0.804),
      v(0.597, 0.669, 0.821),
      v(0.49, 0.774, 0.905),
      v(0.442, 1.021, 0.982),
      v(0.369, 1.253, 1.022),
    ]
    const center = v(0.656, 1.318, 0.84)
    if (k < 0) perimeter.reverse()
    const layers = [0.071, 0.729, 0.908, 1, 0.913, 0.538, 0.042]
    const outline = b.compact ? perimeter.filter((_, i) => i % 2 === 0) : perimeter
    const rings = layers.map((f, j) =>
      outline.map(([x, y, z], i): V => [
        center[0] * (1 - f) + x * f,
        center[1] * (1 - f) + y * f,
        center[2] * (1 - f) +
          z * f +
          [0.056, 0.048, 0.033, 0, -0.049, -0.069, -0.057][j] +
          0.026 * Math.sin(i * 3.74) * f,
      ])
    )
    b.rings(
      b.compact ? [rings[0], rings[3], rings[6]] : rings,
      (j, i) => {
        if (j === 0) return blend(c, '#c08178', 0.415 + 0.167 * Math.sin(i * 3.439))
        if (j === 1 || j === 4) return shade
        if (j === 2) return tone(c, 1.149)
        return tone(c, 0.914 + 0.096 * Math.sin(i * 2.87))
      },
      true,
      0.483
    )
    iris(b, v(0.352, 1.304, 1.239), calf ? 0.068 : 0.053)
    if (!b.compact)
      tuft(b, v(0.426, 1.319, 1.144), v(0.272, 1.33, 1.346), [0, 0.056, 0], shade, [k * 0.027, 0.017, 0.041])
    if (calf) {
      sweep(
        b,
        [
          [k * 0.228, 1.119, 1.19, 0.067],
          [k * 0.255, 0.981, 1.327, 0.036],
          [k * 0.271, 0.921, 1.385, 0.006],
        ],
        [shade, ivory],
        6
      )
      continue
    }
    if (elder) {
      // One old break, one long curved tusk. Neither is mirrored.
      const broken = k === 1
      sweep(
        b,
        [
          [k * 0.243, 1.096, 1.192, 0.106],
          [k * 0.291, 0.959, 1.349, 0.091],
          [k * 0.352, 0.828, 1.568, 0.076],
          [k * 0.41, 0.784, 1.782, 0.064],
          ...(broken
            ? [[k * 0.423, 0.798, 1.816, 0.056] as [...V, number]]
            : ([
                [k * 0.446, 0.841, 1.999, 0.046],
                [k * 0.427, 0.953, 2.15, 0.026],
                [k * 0.367, 1.153, 2.21, 0.005],
              ] as [...V, number][])),
        ],
        [shade, '#c69162', '#f3ca87', ivory, bone],
        9
      )
      continue
    }
    sweep(
      b,
      [
        [k * 0.243, 1.098, 1.192, 0.088],
        [k * 0.291, 0.961, 1.349, 0.074],
        [k * 0.339, 0.858, 1.526, 0.051],
        [k * 0.372, 0.846, 1.718, 0.03],
        [k * 0.352, 0.898, 1.852, 0.014],
        [k * 0.333, 0.996, 1.933, 0.004],
      ],
      [shade, '#e4be86', ivory, bone],
      8
    )
  }
  b.rig(8, [0, 1.313, 1.224])
  const trunk: [number, number, number, number][] = [
    [0, 1.489, 1.254, 0.185],
    [0, 1.318, 1.394, 0.218],
    [0, 1.101, 1.457, 0.174],
    [0, 0.883, 1.487, 0.143],
    [0.022, 0.661, 1.536, 0.117],
    [0.039, 0.47, 1.635, 0.091],
    [0.033, 0.413, 1.768, 0.077],
    [0.04, 0.461, 1.89, 0.071],
    [0.069, 0.571, 1.914, 0.069],
  ]
  sweep(b, trunk, [c, c, tone(c, 0.904), c, tone(c, 0.861), shade, c], 10)
  if (!b.compact)
    for (let i = 1; i < 5; i++) {
      const [x, y, z, r] = trunk[i]
      sweep(
        b,
        [
          [x - r * 0.814, y + 0.018, z + r * 0.52, 0.009],
          [x - r * 0.479, y - 0.016, z + r * 0.871, 0.013],
          [x, y - 0.028, z + r, 0.014],
          [x + r * 0.511, y - 0.016, z + r * 0.838, 0.012],
          [x + r * 0.82, y + 0.018, z + r * 0.52, 0.008],
        ],
        shade,
        4
      )
    }
  b.rig()
}

export function predator(a: Species, b: Shape, calf = false) {
  const { id, coat: c, detail: d } = a
  const hyena = id === 'hyena',
    fox = id === 'fox',
    wolf = id === 'wolf',
    lion = id === 'lion',
    bear = id === 'bear'
  const pale = bear || fox
  const h = bear ? 0.911 : fox ? 0.763 : 0.828,
    w = bear ? 0.49 : fox ? 0.285 : 0.303
  const highlight = pale ? c : hyena ? blend(c, ivory, 0.348) : blend(c, ivory, 0.713)
  const mantle = blend(c, d, pale ? 0.137 : 0.466)
  const profile: Section[] = [
    [-0.946, h - 0.06, w * 0.476, w * 0.503],
    [-0.808, h - 0.018, w * 0.788, w * 0.817],
    [-0.612, h, w * 0.942, w],
    [-0.418, h, w * 0.937, w * 0.989],
    [-0.189, h, w * 0.902, w * 0.914],
    [0.026, h + 0.011, w * 0.937, w * 0.957],
    [0.282, h + 0.033, w, w * 1.031],
    [0.528, h + 0.069, w * 1.098, w * 1.162],
    [0.7, h + 0.103, w * 0.97, w * 1.043],
    [0.868, h + 0.127, w * 0.61, w * 0.697],
  ]
  loft(
    b,
    b.compact ? profile.filter((_, i) => i % 2 === 0 || i === 9) : profile,
    (_, t) => {
      const y = Math.sin(t)
      if (y < -0.547) return highlight
      if (y > 0.575) return mantle
      return c
    },
    12,
    false,
    0.668,
    hyena
      ? (j, t) => (Math.abs(Math.sin(t)) > 0.739 ? undefined : [d, 0.431 + 0.21 * Math.sin(j * 3.89 + t)])
      : undefined
  )
  legs(
    b,
    c,
    bear ? mantle : fox ? blend(c, d, 0.467) : wolf ? highlight : lion ? c : d,
    w * 0.579,
    h,
    bear ? 0.207 : 0.127,
    bear
  )
  b.rig(6, [0, h + 0.066, -0.837])
  if (fox || wolf) {
    sweep(
      b,
      [
        [0, h + 0.066, -0.809, 0.091],
        [0.019, h - 0.049, -1.097, 0.143],
        [0.068, h - 0.186, -1.291, 0.184],
        [0.114, h - 0.256, -1.514, 0.152],
        [0.141, h - 0.288, -1.729, 0.076],
        [0.088, h - 0.211, -1.956, 0.006],
      ],
      [mantle, c, c, highlight, highlight],
      9
    )
    if (!b.compact)
      for (let i = 0; i < 10; i++) {
        const t = (tau * i) / 10,
          x = Math.sin(t),
          y = Math.cos(t)
        tuft(
          b,
          [0.028 + x * 0.093, h - 0.071 + y * 0.1, -1.031],
          [0.145 + x * 0.16, h - 0.307 + y * 0.17, -1.591 - 0.079 * Math.sin(i * 4.099)],
          [0.101 * y, -0.101 * x, 0],
          tone(c, 0.838 + 0.178 * Math.sin(5 * i)),
          [x * 0.082, y * 0.078, 0]
        )
      }
  } else if (lion) {
    sweep(
      b,
      [
        [0, h + 0.052, -0.818, 0.051],
        [0.081, h - 0.123, -1.192, 0.041],
        [0.172, h - 0.377, -1.377, 0.039],
        [0.237, h - 0.382, -1.598, 0.037],
        [0.217, h - 0.291, -1.772, 0.034],
        [0.149, h - 0.191, -1.903, 0.076],
        [0.081, h - 0.114, -2.026, 0.005],
      ],
      [c, c, c, c, d, d],
      6
    )
  } else if (hyena) {
    sweep(
      b,
      [
        [0, h + 0.053, -0.791, 0.072],
        [0, h - 0.166, -1.088, 0.081],
        [0, h - 0.322, -1.175, 0.091],
        [0, h - 0.493, -1.216, 0.011],
      ],
      [c, d, d],
      6
    )
  } else b.orb([0, h, -0.93], [0.113, 0.125, 0.096], c, 7, 3)
  b.rig(5, [0, h + 0.089, 0.613])
  const y = h + (bear ? 0.193 : 0.267),
    z = bear ? 1.064 : 0.951
  const width = bear ? 0.281 : fox ? (calf ? 0.311 : 0.263) : 0.249
  if (lion) {
    b.orb([0, y - 0.073, 0.747], [0.436, 0.48, 0.421], d, 11, 6)
    if (!b.compact)
      for (let i = 0; i < 27; i++) {
        const angle = (tau * i) / 27,
          x = Math.sin(angle),
          v = Math.cos(angle)
        const r = 0.503 + 0.063 * Math.sin(i * 4.419)
        tuft(
          b,
          [x * 0.17, y + v * 0.181, 1.094],
          [x * r, y + v * r - 0.172, 0.523 + 0.088 * Math.sin(i * 3.97)],
          [v * 0.13, -x * 0.13, 0],
          tone(d, 0.954 + 0.211 * Math.cos(i * 2.741)),
          [x * 0.13, v * 0.131, 0.074]
        )
      }
  } else {
    loft(
      b,
      [
        [0.557, h + 0.067, w * 0.773, w * 0.79],
        [0.782, y - 0.103, w * 0.857, w * 0.922],
        [z, y - 0.052, width * 0.893, width * 0.793],
      ],
      (_, t) => (Math.sin(t) > 0.317 ? mantle : highlight)
    )
    if (!b.compact)
      for (const k of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const u = i * 0.165
          tuft(
            b,
            [k * 0.16, y + 0.073 - u * 0.16, z + 0.047],
            [k * (0.364 - u * 0.103), y - 0.119 - 0.21 * u, z - 0.254],
            [0, 0.066, 0.031],
            i % 3 === 0 ? mantle : c,
            [k * 0.056, 0.061, 0]
          )
        }
  }
  const muzzle = z + (bear ? 0.535 : lion ? 0.32 : fox ? (calf ? 0.327 : 0.383) : 0.457)
  const snout: Section[] = [
    [z - 0.229, y - 0.047, width * 0.637, width * 0.773],
    [z - 0.08, y, width * 0.95, width * 1.008],
    [z + 0.084, y, width, width * 0.958],
    [z + 0.179, y - 0.038, width * 0.814, width * 0.78],
    [muzzle - 0.038, y - 0.089, width * 0.413, 0.093],
    [muzzle + 0.011, y - 0.074, width * 0.27, 0.048],
  ]
  loft(b, snout, (j, t) => (Math.sin(t) < -0.247 ? highlight : hyena && j >= 3 ? d : c), 12)
  b.orb([0, y - 0.044, muzzle], [lion ? 0.093 : 0.076, 0.053, 0.056], black, 7, 4)
  for (const k of [-1, 1]) {
    iris(b, [k * width * 0.691, y + 0.032, z + 0.191], fox ? (calf ? 0.074 : 0.056) : 0.043)
    if (!b.compact) {
      tuft(
        b,
        [k * width * 0.439, y + 0.064, z + 0.241],
        [k * width * 0.979, y + 0.124, z + 0.051],
        [0.02, 0.028, 0],
        mantle,
        [k * 0.034, 0.027, 0.021]
      )
      b.rod(
        [k * width * 0.497, y - 0.137, muzzle - 0.087],
        [k * width * 0.283, y - 0.124, muzzle + 0.015],
        0.013,
        0.007,
        black,
        4
      )
    }
    if (fox || wolf)
      ear(
        b,
        [k * 0.116, y + 0.112, z - 0.076],
        [k * 0.244, y + (fox ? 0.423 : 0.471), z - 0.117],
        0.111,
        mantle,
        fox ? '#bf8d7a' : d
      )
    else {
      b.orb([k * 0.197, y + 0.2, z - 0.052], [0.104, 0.137, 0.064], c)
      b.orb([k * 0.205, y + 0.227, z - 0.009], [0.071, 0.08, 0.046], d)
    }
  }
  b.rig()
}

function croc(a: Species, b: Shape) {
  const { coat: c, detail: d } = a
  const belly = blend(c, ivory, 0.392)
  loft(
    b,
    [
      [-0.853, 0.209, 0.174, 0.153],
      [-0.613, 0.234, 0.294, 0.188],
      [-0.246, 0.24, 0.378, 0.221],
      [0.156, 0.248, 0.379, 0.224],
      [0.371, 0.259, 0.348, 0.217],
      [0.652, 0.25, 0.271, 0.163],
      [0.782, 0.267, 0.233, 0.142],
    ],
    (_, t) => (Math.sin(t) < -0.356 ? belly : c),
    12
  )
  for (const k of [-1, 1]) {
    for (let i = 0; i < (b.compact ? 5 : 9); i++) {
      const z = -0.708 + i * (b.compact ? 0.286 : 0.149)
      const y = 0.453 - 0.162 * z * z
      b.rod([k * 0.128, y - 0.048, z], [k * 0.107, y + 0.098, z - 0.06], 0.109, 0.016, d, 5, 0.791)
    }
    for (const j of [-1, 1]) {
      const root: V = [k * 0.238, 0.25, j * 0.434]
      b.rig(j > 0 ? (k > 0 ? 2 : 1) : k > 0 ? 3 : 4, root)
      sweep(
        b,
        [
          [...root, 0.123],
          [k * 0.478, 0.182, j * 0.456, 0.079],
          [k * 0.539, 0.064, j * 0.376, 0.059],
        ],
        c
      )
      if (!b.compact)
        for (let i = -1; i < 2; i++)
          b.rod(
            [k * 0.526, 0.069, j * 0.381],
            [k * (0.609 + 0.064 * i), 0.027, j * 0.391 + 0.115],
            0.038,
            0.003,
            belly,
            4
          )
    }
    b.rig()
  }
  b.rig(5, [0, 0.241, 0.625])
  loft(
    b,
    [
      [0.624, 0.271, 0.228, 0.129],
      [0.847, 0.291, 0.258, 0.163],
      [0.962, 0.262, 0.209, 0.131],
      [1.296, 0.222, 0.149, 0.097],
      [1.542, 0.247, 0.162, 0.107],
      [1.619, 0.229, 0.111, 0.072],
    ],
    (_, t) => (Math.sin(t) < -0.17 ? belly : c),
    10
  )
  for (const k of [-1, 1]) {
    b.orb([k * 0.167, 0.397, 0.873], [0.091, 0.096, 0.115], d, 7, 4)
    iris(b, [k * 0.222, 0.419, 0.909], 0.047)
    if (!b.compact) {
      b.orb([k * 0.084, 0.322, 1.523], [0.041, 0.034, 0.057], d, 5, 3)
      sweep(
        b,
        [
          [k * 0.214, 0.239, 0.942, 0.018],
          [k * 0.149, 0.203, 1.31, 0.013],
          [k * 0.155, 0.221, 1.531, 0.009],
        ],
        d,
        4
      )
      for (let i = 0; i < 8; i++) {
        const x = k * (0.155 + 0.028 * Math.max(0, 2 - i)),
          z = 1.003 + 0.071 * i,
          dir = i % 2 ? -1 : 1
        b.rod([x, 0.215 + dir * 0.023, z], [x * 1.02, 0.215 - dir * 0.061, z], 0.026, 0.003, bone, 4)
      }
    }
  }
  b.rig(9, [0, 0.22, -0.585])
  loft(
    b,
    [
      [-2.168, 0.178, 0.012, 0.029, -0.123],
      [-1.936, 0.145, 0.059, 0.073, -0.066],
      [-1.501, 0.179, 0.109, 0.125, 0.077],
      [-1.193, 0.194, 0.144, 0.149, 0.1],
      [-0.87, 0.206, 0.206, 0.171, 0.029],
      [-0.611, 0.228, 0.257, 0.179],
    ],
    (_, t) => (Math.sin(t) > 0.628 ? d : c),
    8
  )
  b.rig()
}

function hare(a: Species, b: Shape, calf = false) {
  const { coat: c, detail: d } = a
  const shade = blend(c, d, 0.414)
  loft(
    b,
    [
      [-0.68, 0.528, 0.173, 0.218],
      [-0.453, 0.516, 0.354, 0.372],
      [-0.129, 0.517, 0.395, 0.41],
      [0.188, 0.521, 0.373, 0.382],
      [0.458, 0.641, 0.248, 0.314],
      [0.616, 0.736, 0.185, 0.191],
    ],
    (_, t) => (Math.sin(t) > 0.49 ? shade : c),
    12
  )
  b.rig(6, [0, 0.579, -0.559])
  b.orb([0, 0.602, -0.65], [0.161, 0.152, 0.169], ivory, 7, 4)
  b.rig(5, [0, 0.794, 0.46])
  loft(
    b,
    [
      [0.286, 0.819, 0.151, 0.163],
      [0.454, 0.921, 0.281, 0.263],
      [0.609, 0.891, 0.306, 0.292],
      [0.758, 0.85, 0.258, 0.221],
      [0.879, 0.796, 0.106, 0.11],
    ],
    c,
    10
  )
  b.orb([0, 0.819, 0.904], [0.071, 0.044, 0.049], d, 6, 3)
  for (const k of [-1, 1]) {
    b.rig(5, [0, 0.794, 0.46])
    const x = k * 0.147
    loft(
      b,
      [
        [1.043, 0.509, 0.054, 0.066, x],
        [1.208, 0.462, 0.086, 0.104, x * 1.01],
        [1.466, 0.391, 0.112, 0.121, x * 1.317],
        [calf ? 1.627 : 1.731, 0.302, 0.084, 0.072, x * 1.683],
        [calf ? 1.759 : 1.882, 0.276, 0.025, 0.025, x * 1.98],
      ],
      (j, t) => (j === 3 ? d : Math.sin(t) < -0.443 ? '#df9f91' : shade),
      9,
      true
    )
    iris(b, [k * 0.249, 0.929, 0.726], calf ? 0.081 : 0.068)
    b.orb([k * 0.076, 0.771, 0.855], [0.107, 0.086, 0.083], c, 7, 4)
    b.rig(k === 1 ? 2 : 1, [k * 0.159, 0.448, 0.315])
    sweep(
      b,
      [
        [k * 0.149, 0.45, 0.299, 0.123],
        [k * 0.161, 0.208, 0.281, 0.089],
        [k * 0.173, 0.087, 0.372, 0.071],
      ],
      c
    )
    b.orb([k * 0.179, 0.079, 0.439], [0.083, 0.094, 0.141], shade)
    b.rig(k === 1 ? 3 : 4, [k * 0.218, 0.587, -0.298])
    b.orb([k * 0.216, 0.425, -0.288], [0.237, 0.363, 0.343], c, 9, 5, -0.201)
    b.orb([k * 0.224, 0.104, -0.2], [0.139, 0.104, 0.342], shade, 8, 4)
  }
  b.rig()
}
export function buildAnimal(a: Species, compact = false, calf = false, elder = false) {
  if (elder) a = elderCoat(a)
  const b = new Shape(compact)
  if (ancientKinds.has(a.id)) dinosaur(a, b, calf)
  else if (
    [
      'crane',
      'goose',
      'swan',
      'ibis',
      'stork',
      'swallow',
      'tern',
      'falcon',
      'eagle',
      'egret',
      'ptarmigan',
      'owl',
    ].includes(a.id)
  )
    bird(a, b, calf)
  else if (pelagic.has(a.id)) marine(a, b, calf)
  else if (a.id === 'elephant') elephant(a, b, calf, elder)
  else if (a.id === 'croc') croc(a, b)
  else if (a.role === 'hunter' || a.id === 'fox' || a.id === 'bear') predator(a, b, calf)
  else if (a.id === 'hare') hare(a, b, calf)
  else ungulate(a, b, calf)
  if (elder) ageMarks(b, a.id)
  return b.geo()
}
