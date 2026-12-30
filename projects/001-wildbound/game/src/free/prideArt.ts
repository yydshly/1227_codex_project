import { loft, sweep, tuft, type Section } from '../view/anatomy'
import type { PoolSet } from '../view/pool'
import { Shape, blend, type V } from '../view/shape'

// The playable pride shares its anatomy with the portraits. A lioness has
// a heavy shoulder and a long low skull; the cub retains its spotted coat,
// oversized paws, short muzzle and broad, round ears until adolescence.
const umber = '#47261f',
  cream = '#ffe3ad',
  lip = '#2c1d20'
const neck: V = [0, 0.96, 0.71]

export function ensureLion(p: PoolSet, cub: boolean, marking?: 'elder' | 'apprentice') {
  const elder = marking === 'elder',
    apprentice = marking === 'apprentice'
  const id = marking ? 'lioness-' + marking : cub ? 'lioness-calf' : 'lioness'
  if (!p.all.has(id)) {
    const b = new Shape()
    const coat = elder ? '#b7936f' : cub || apprentice ? '#dea057' : '#c8823f',
      saddle = elder ? '#997354' : cub || apprentice ? '#b57737' : '#aa5e2e'
    const flank = blend(coat, cream, 0.21)
    loft(
      b,
      [
        [-0.895, 0.819, 0.084, 0.124],
        [-0.79, 0.796, 0.211, 0.251],
        [-0.623, 0.8, 0.27, 0.319],
        [-0.384, 0.803, 0.251, 0.296],
        [-0.151, 0.773, 0.234, 0.271],
        [0.113, 0.755, 0.274, 0.315],
        [0.315, 0.758, 0.294, 0.345],
        [0.514, 0.793, 0.294, 0.351],
        [0.661, 0.834, 0.257, 0.313],
        [0.769, 0.898, 0.231, 0.284],
        [0.943, 0.991, 0.183, 0.218],
        [1.04, 1.04, 0.124, 0.155],
      ],
      (row, t) => {
        const h = Math.sin(t)
        return h > 0.82 ? saddle : h < -0.831 ? cream : h < -0.41 || (row > 7 && h < 0) ? flank : coat
      },
      14,
      false,
      0.73,
      cub || apprentice
        ? (row, t) => {
            const h = Math.sin(t)
            if (row > (apprentice ? 6 : 8) || h < -0.68 || h > 0.96 || (row + Math.round(h * 2.67)) % 2 === 0)
              return
            return ['#a35d30', 0.51 + 0.13 * Math.sin(3.55 * row + t)]
          }
        : undefined
    )
    for (const side of [-1, 1]) {
      for (const fore of [true, false]) {
        const x = side * (fore ? 0.173 : 0.18),
          z = fore ? 0.532 : -0.586
        b.rig(fore ? (side > 0 ? 2 : 1) : side > 0 ? 3 : 4, [x, 0.843, z])
        const wrist = fore ? 0.576 : -0.618
        const leg: Section[] = fore
          ? [
              [0.073, wrist, 0.079, 0.109, x],
              [0.172, 0.572, 0.078, 0.088, x],
              [0.37, 0.531, 0.087, 0.103, x],
              [0.51, 0.465, 0.102, 0.137, x],
              [0.68, 0.492, 0.125, 0.172, x],
              [0.867, 0.528, 0.152, 0.203, x],
              [1.011, 0.53, 0.109, 0.161, x],
              [1.085, 0.508, 0.061, 0.092, x],
            ]
          : [
              [0.073, wrist, 0.079, 0.114, x],
              [0.168, -0.654, 0.074, 0.09, x],
              [0.343, -0.714, 0.081, 0.106, x],
              [0.46, -0.597, 0.103, 0.163, x],
              [0.566, -0.515, 0.126, 0.207, x],
              [0.759, -0.584, 0.162, 0.25, x],
              [0.914, -0.605, 0.143, 0.231, x],
              [1.017, -0.617, 0.096, 0.147, x],
              [1.075, -0.598, 0.052, 0.082, x],
            ]
        loft(
          b,
          leg,
          (row, t) => (row === 0 || Math.cos(t) * side < -0.73 ? flank : coat),
          9,
          true,
          0.68,
          cub
            ? (i, t) => (i > 2 && Math.cos(t) * side > 0.31 && i % 2 === 0 ? ['#a86134', 0.48] : undefined)
            : undefined
        )
        const paw = cub ? 1.21 : 1
        b.orb([x, 0.082, wrist + 0.048], [0.107 * paw, 0.087, 0.159 * paw], flank, 8, 4, -0.089)
        for (const toe of [-1, 0, 1])
          b.orb(
            [x + toe * 0.061 * paw, 0.059, wrist + (0.15 - 0.024 * Math.abs(toe)) * paw],
            [0.051 * paw, 0.056, 0.08 * paw],
            blend(flank, cream, 0.19),
            6,
            3
          )
      }
    }
    b.rig(6, [0, 0.904, -0.775])
    const tip = cub ? 0.19 : 0
    sweep(
      b,
      [
        [0, 0.907, -0.769, 0.069],
        [0.01, 0.825, -0.946, 0.054],
        [0.038, 0.633, -1.038, 0.044],
        [0.112, 0.401 + tip * 0.36, -1.137, 0.038],
        [0.225, 0.302 + tip * 0.52, -1.286, 0.036],
        [0.306, 0.297 + tip * 0.71, -1.426, 0.038],
        [0.355, 0.391 + tip, -1.555, 0.041],
        [0.371, 0.468 + tip, -1.62, 0.071],
        [0.381, 0.563 + tip, -1.663, 0.054],
        [0.405, 0.648 + tip, -1.675, 0.004],
      ],
      [saddle, coat, coat, coat, coat, saddle, umber, umber, lip],
      7
    )
    b.rig(5, neck)
    const w = cub ? 1.196 : 1,
      d = cub ? 0.864 : 1
    const P = (x: number, y: number, z: number): V => [x * w, 1.064 + (y - 1.064) * w, 1 + (z - 1) * d]
    const face: Section[] = [
      [0.769, 1.034, 0.17, 0.198],
      [0.897, 1.07, 0.249, 0.253],
      [1.055, 1.064, 0.271, 0.254],
      [1.169, 1.05, 0.244, 0.223],
      [1.26, 1.022, 0.183, 0.164],
      [1.314, 0.988, 0.118, 0.099],
    ]
    loft(
      b,
      face.map(([z, y, a, h]) => [P(0, y, z)[2], P(0, y, z)[1], a * w, h * w]),
      (i, t) => (Math.sin(t) < -0.62 ? flank : i > 2 ? blend(coat, flank, 0.32) : coat),
      14,
      false,
      0.71
    )
    const jaw = b.pos.length
    b.orb(P(0, 0.88, 1.186), [0.142 * w, 0.079 * w, 0.223 * d], cream, 9, 5, -0.148)
    b.orb(P(0, 0.901, 1.256), [0.142 * w, 0.042 * w, 0.149 * d], lip, 8, 4)
    b.orb(P(0, 0.92, 1.206), [0.106 * w, 0.073 * w, 0.11 * d], umber, 7, 4)
    b.feature(jaw, 'jaw', 1.074)
    for (const side of [-1, 1]) {
      const at = (x: number, y: number, z: number) => P(x * side, y, z)
      const ear = b.pos.length,
        r = cub ? 0.124 : 0.099
      const outer = at(0.216, 1.243, 0.945)
      b.orb(outer, [r, r * 1.095, 0.064], umber, 10, 5, 0.29)
      b.orb(at(0.218, 1.243, 0.958), [r * 0.968, r * 1.025, 0.063], flank, 10, 5, 0.29)
      b.orb(at(0.222, 1.252, 0.989), [r * 0.762, r * 0.79, 0.042], '#855145', 9, 4, 0.38)
      b.orb(at(0.214, 1.246, 0.889), [r * 0.53, r * 0.463, 0.017], '#e6b170', 7, 3, 0.28)
      b.feature(ear, 'ear', at(0, 1.17, 0.949)[1])
      if (elder) {
        // A pale fringe around the ears and temples is visible both when
        // following the hunt from behind and when observing the old lioness.
        b.orb(at(0.208, 1.248, 0.888), [0.066, 0.064, 0.019], '#ffe1b9', 8, 4, 0.27)
        tuft(b, at(0.213, 1.113, 1.114), at(0.278, 0.936, 1.067), [side * 0.024, 0.028, 0.038], '#e4c69f', [
          side * 0.028,
          0.012,
          0.025,
        ])
        tuft(b, at(0.236, 1.079, 1.032), at(0.287, 0.901, 0.944), [side * 0.032, 0.016, 0.049], '#d5b58f', [
          side * 0.029,
          0.017,
          0.017,
        ])
      }
      tuft(b, at(0.206, 1.06, 1.14), at(0.271, 0.888, 1.041), [side * 0.028, 0.009, 0.066], flank, [
        side * 0.027,
        0.018,
        0.018,
      ])
      b.orb(at(0.073, 0.957, 1.312), [0.108 * w, 0.088 * w, 0.118 * d], cream, 9, 4)
      b.rod(at(0.096, 0.925, 1.316), at(0.088, 0.855, 1.322), 0.021, 0.003, '#fff3cd', 6)
      for (const [x, y, z] of [
        [0.091, 0.957, 1.428],
        [0.126, 0.947, 1.415],
        [0.11, 0.978, 1.422],
      ])
        b.orb(at(x, y, z), [0.008, 0.007, 0.006], umber, 4, 2)
      const eye = b.pos.length
      const k = cub ? 1.29 : 1
      b.orb(at(0.121, 1.078, 1.258), [0.078 * k, 0.066 * k, 0.033], cream, 8, 4)
      b.orb(at(0.121, 1.096, 1.269), [0.063 * k, 0.049 * k, 0.036], lip, 8, 4)
      b.orb(at(0.118, 1.094, 1.291), [0.046 * k, 0.036 * k, 0.021], '#f8ad42', 8, 4)
      b.orb(at(0.115, 1.096, 1.303), [0.028 * k, 0.033 * k, 0.017], '#1e141b', 7, 4)
      b.orb(at(0.128, 1.114, 1.314), [0.012 * k, 0.012 * k, 0.009], '#fffad5', 5, 3)
      tuft(b, at(0.136, 1.119, 1.292), at(0.212, 1.148, 1.197), [0, 0.017, 0.002], umber, [
        side * 0.014,
        0.001,
        0.009,
      ])
      b.feature(eye, 'eye', at(0, 1.094, 1.25)[1])
      tuft(b, at(0.057, 1.14, 1.259), at(0.194, 1.186, 1.162), [0, 0.025, 0.008], flank, [
        side * 0.016,
        0.012,
        0.018,
      ])
      b.rod(at(0.075, 1.094, 1.289), at(0.079, 1.014, 1.334), 0.014, 0.004, '#75422a', 4)
    }
    b.orb(P(0, 1.042, 1.301), [0.09 * w, 0.081 * w, 0.145 * d], coat, 8, 4, -0.43)
    b.rod(P(0, 0.987, 1.427), P(0, 0.906, 1.405), 0.012, 0.006, lip, 5)
    loft(
      b,
      [
        [P(0, 0, 1.378)[2], P(0, 1.025, 0)[1], 0.082 * w, 0.051 * w],
        [P(0, 0, 1.443)[2], P(0, 1.021, 0)[1], 0.071 * w, 0.043 * w],
      ],
      lip,
      7
    )
    p.add(id, b.geo(), 8, p.animalMat, true)
  }
  return id
}

// Carry the catch on the skull joint, including pitch, roar and pounce.
// A warm, dry ochre palette keeps the presentation bloodless.
export function ensureCatch(p: PoolSet, young = false) {
  const id = young ? 'pride-young-meal' : 'pride-meal'
  if (!p.all.has(id)) {
    const b = new Shape()
    b.rig(5, neck)
    sweep(
      b,
      [
        [-0.241, 0.82, 1.425, 0.031],
        [-0.13, 0.85, 1.424, 0.087],
        [0, 0.882, 1.416, 0.054],
        [0.14, 0.838, 1.425, 0.087],
        [0.243, 0.775, 1.424, 0.128],
        [0.324, 0.703, 1.427, 0.062],
        [0.378, 0.681, 1.423, 0.005],
      ],
      ['#ebcc87', '#97613a', '#92452e', '#753721', '#ad5434', '#efaf69'],
      7,
      0.72
    )
    b.rod([-0.238, 0.819, 1.422], [-0.329, 0.796, 1.412], 0.022, 0.021, cream)
    b.orb([-0.331, 0.794, 1.412], [0.037, 0.045, 0.041], cream, 6, 3)
    if (young) {
      // A small haunch hangs lower than the bite point, clear of the
      // youngster's short muzzle. The bone points out past the cheek.
      b.rod([-0.306, 0.802, 1.412], [-0.51, 0.753, 1.423], 0.026, 0.034, cream)
      for (const y of [0.735, 0.775]) b.orb([-0.52, y, 1.423], [0.046, 0.038, 0.045], cream, 7, 4)
      b.orb([0.346, 0.682, 1.413], [0.172, 0.182, 0.128], '#a74b28', 9, 5, 0.21)
      b.orb([0.402, 0.64, 1.458], [0.114, 0.127, 0.1], '#ce7442', 8, 4, 0.23)
    }
    p.add(id, b.geo(), 4, p.animalMat, true)
  }
  return id
}
