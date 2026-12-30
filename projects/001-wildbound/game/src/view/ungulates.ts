import type { Species } from '../data/types'
import { type Shape, tone, blend, type Dye, type V } from './shape'
import { tau, bone, flank, horn, loft, sweep, tuft, iris, ear, type Section } from './anatomy'
import { mix } from '../core/math'

const ink = '#27202b',
  umber = '#42282c',
  soot = '#30222a',
  gold = '#d99054'

// A profile is sampled at the stripe boundaries so stripes follow the changing
// curvature of the haunches and shoulders as the animal turns.
function stripes(
  b: Shape,
  sections: Section[],
  coat: Dye,
  dark: Dye,
  up: boolean,
  count: number,
  wildebeest = false
) {
  const n = b.compact ? 6 : up ? 10 : 14
  const rings: V[][] = []
  const start = sections[0][0],
    end = sections[sections.length - 1][0]
  for (let band = 0; band <= count; band++) {
    const ring: V[] = []
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) * tau) / n,
        side = Math.cos(a),
        height = Math.sin(a)
      const t = band / count
      const arc = up
        ? -0.048 * height + 0.025 * side * side
        : wildebeest
          ? -0.183 * height + 0.062 * side * side - 0.044 * Math.sin(height * 2.13)
          : (0.172 - 0.27 * t) * height * 0.95 +
            0.054 * Math.cos(2 * a) * Math.cos(t * 4) -
            0.072 * Math.sin(t * 6 + height * 1.7)
      const u =
        mix(start, end, t) + Math.sin(Math.PI * t) * (arc + 0.011 * Math.sin(band * 4 + height * 1.55))
      let j = 0
      while (j < sections.length - 2 && u > sections[j + 1][0]) j++
      const from = sections[j],
        to = sections[j + 1]
      const ratio = (u - from[0]) / (to[0] - from[0])
      const x = mix(from[2], to[2], ratio) * side,
        v = mix(from[1], to[1], ratio),
        offset = height * mix(from[3], to[3], ratio)
      ring.push(up ? [x, u, v - offset] : [x, v + offset, u])
    }
    rings.push(ring)
  }
  b.rings(
    rings,
    (j, i) => {
      const h = Math.sin((tau * (i + 1)) / n)
      if (wildebeest) {
        const shoulder = j / count
        const warm = tone(coat, 1 + 0.09 * Math.sin(j * 1.07 + h * 1.91))
        if (h < -0.651) return blend(warm, dark, 0.379)
        if (h > 0.898) return blend(warm, shoulder < 0.414 ? gold : dark, 0.272)
        if (shoulder < 0.392) return warm
        return blend(warm, dark, j % 2 === 1 ? 0.408 : 0.081)
      }
      if (!up && h < -0.82) return coat
      if (!up && j === 0 && h < 0.526) return h < -0.19 ? dark : coat
      return j % 2 === 0 || h > 0.981 ? dark : coat
    },
    true,
    0.67
  )
}

function legs(b: Shape, a: Species, coat: Dye, detail: Dye, H: number, w: number, t: number, calf: boolean) {
  const zebra = a.id === 'zebra',
    deer = a.id === 'deer',
    gaz = a.id === 'gazelle'
  const bull = ['musk', 'buffalo'].includes(a.id)
  const lightLeg = deer || gaz
  const hoof = tone(flank, 0.68)
  for (const side of [-1, 1])
    for (const dir of [-1, 1]) {
      const hind = dir < 0
      const x = side * w * 0.62,
        z = dir * (hind ? 0.551 : 0.527)
      const pin: V = [x, H, z]
      b.rig(hind ? (side > 0 ? 3 : 4) : side < 0 ? 1 : 2, pin)
      const ankle = z + (hind ? -0.012 : -0.057),
        heel = z + (hind ? -0.118 : -0.003)
      const dark = zebra ? ink : lightLeg ? bone : blend(detail, umber, 0.2)
      const shin = bull ? 0.72 : gaz ? 0.51 : 0.437
      if (b.compact) {
        const outline: Section[] = [
          [0.022, ankle + 0.032, t * 0.67, t * 0.79, x * 1.04],
          [0.142, ankle, t * 0.44, t * 0.5, x * 1.04],
          [H * 0.44, heel, t * 0.56, t * 0.69, x * 1.09],
          [H * 0.73, z + (hind ? 0.092 : -0.049), t * 0.98, t * 1.25, x],
          [H * 1.06, z, t * 1.31, t * 1.51, x],
        ]
        loft(b, outline, (j) => (j === 0 ? hoof : j < 2 ? dark : coat), 3, true)
        continue
      }
      const foot = bull ? 0.82 : 0.57
      const leg: Section[] = [
        [0.009, ankle + 0.054, t * foot, t * foot * 1.46, x * 1.048],
        [0.059, ankle + 0.036, t * foot, t * foot * 1.32, x * 1.048],
        [0.115, ankle + 0.011, t * foot * 0.78, t * foot * 0.91, x * 1.048],
        [0.165, ankle - 0.01, t * shin * 1.13, t * shin * 1.15, x * 1.052],
        [H * 0.23, ankle, t * shin * 0.87, t * shin * 0.9, x * 1.053],
        [H * 0.351, mix(ankle, heel, 0.64), t * shin, t * shin * 1.11, x * 1.075],
        [H * 0.433, heel, t * shin * 1.35, t * shin * 1.57, x * 1.095],
        [H * 0.515, heel + (hind ? 0.052 : -0.01), t * shin * 1.22, t * shin * 1.4, x * 1.085],
        [H * 0.65, z + (hind ? 0.063 : -0.039), t * 0.82, t, x * 1.044],
        [H * 0.783, z + (hind ? 0.112 : -0.033), t * 1.14, t * 1.39, x],
        [H * 0.914, z + (hind ? 0.047 : 0.012), t * 1.34, t * (hind ? 1.87 : 1.56), x],
        [H * 1.078, z, t * 1.24, t * (hind ? 1.88 : 1.6), x * 0.92],
        [H * 1.235, z, t * 0.68, t * 0.97, x * 0.75],
      ]
      loft(
        b,
        leg,
        (j, angle) => {
          if (j < 2) return j === 0 ? hoof : tone(hoof, 1.4)
          if (zebra) return j % 2 === 0 ? coat : detail
          if (j < 5) return dark
          if (j === 5 && deer) return detail
          if (j < 8 && !calf) return blend(detail, coat, (j - 5) * 0.23)
          const gleam = (0.5 + 0.5 * Math.cos(angle) * side) * 0.25
          return tone(coat, 0.72 + gleam + Math.sin(angle * 2 + j * 1.5) * 0.16)
        },
        6,
        true
      )
    }
  b.rig()
}

function brush(b: Shape, id: string, H: number, c: Dye, d: Dye, calf: boolean) {
  const giraffe = id === 'giraffe',
    white = id === 'deer' || id === 'gazelle'
  const root: V = [0, H + 0.199, -0.741]
  b.rig(6, root)
  const [x, y, z] = root
  if (white) {
    sweep(
      b,
      [
        [x, y, z, 0.062],
        [0, y + 0.061, -0.909, 0.091],
        [0.021, y + 0.085, -1.061, 0.047],
        [0.058, y + 0.049, -1.157, 0.003],
      ],
      [bone, bone, id === 'deer' ? bone : d]
    )
  } else {
    const len = giraffe ? 1.22 : calf ? 0.674 : 0.883
    const tuftColor = id === 'zebra' ? ink : calf ? '#673627' : tone(d, 0.85)
    const thick = id === 'gnu' || id === 'zebra' ? 0.096 : 0.055
    sweep(
      b,
      [
        [x, y, z, 0.058],
        [0.016, y - len * 0.059, -0.94, 0.058],
        [0.05, y - len * 0.293, -1.165, 0.049],
        [0.086, y - len * 0.512, -1.267, thick],
        [0.094, y - len * 0.76, -1.295, thick * 0.83],
        [0.07, y - len * 0.92, -1.393, 0.009],
      ],
      [c, id === 'gnu' ? tuftColor : c, tuftColor, tuftColor, tone(tuftColor, 0.77)],
      5
    )
    if (!b.compact) {
      for (let i = -3; i <= 3; i++) {
        const n = i / 3
        const base: V = [0.056 + n * 0.015, y - len * (i % 2 === 0 ? 0.34 : 0.255), -1.141]
        const last: V = [
          0.085 + 0.141 * n,
          y - len * (0.96 - 0.127 * n * n + 0.086 * Math.cos(i * 2)),
          -1.423 + n * 0.107,
        ]
        tuft(b, base, last, [0.039, 0, 0.019], tone(tuftColor, 0.9 + Math.sin(i) * 0.3), [
          0.051 * n,
          0.021,
          -0.059,
        ])
      }
    }
  }
  b.rig()
}

function crest(b: Shape, id: string, forehead: V, dark: Dye, calf: boolean) {
  const antler = id === 'deer' || id === 'elk',
    az = id === 'gazelle',
    gnu = id === 'gnu'
  const top = forehead[1],
    z = forehead[2]
  for (const k of [-1, 1]) {
    if (antler && calf) {
      sweep(
        b,
        [
          [k * 0.107, top + 0.117, z, 0.045],
          [k * 0.21, top + 0.296, z - 0.054, 0.037],
          [k * 0.224, top + 0.415, z - 0.049, 0.009],
        ],
        [umber, horn],
        5
      )
    } else if (antler) {
      const main: [number, number, number, number][] = [
        [k * 0.125, top + 0.12, z - 0.05, 0.071],
        [k * 0.293, top + 0.235, z - 0.102, 0.063],
        [k * 0.475, top + 0.332, z - 0.265, 0.054],
        [k * 0.685, top + 0.421, z - 0.423, 0.048],
        [k * 0.783, top + 0.584, z - 0.535, 0.038],
        [k * 0.79, top + 0.736, z - 0.483, 0.027],
        [k * 0.721, top + 0.913, z - 0.365, 0.004],
      ]
      const copper = '#b67945'
      sweep(b, main, [flank, copper, copper, '#d79958', '#efbc7e', bone])
      for (const i of b.compact ? [0, 2] : [0, 1, 2, 3]) {
        const [x, y, v] = main[i + 1]
        const f = i === 0 ? 0.252 : i === 1 ? 0.294 : i === 2 ? 0.387 : 0.333
        const span = i === 0 ? -0.144 : i === 3 ? 0.194 : 0.015
        sweep(
          b,
          [
            [x, y, v, 0.048],
            [x + k * span * 0.7, y + f * 0.38, v + 0.078, 0.035],
            [x + k * span, y + f * 0.85, v + 0.12, 0.019],
            [x + k * (span - 0.068), y + f * 1.17, v + 0.122, 0.002],
          ],
          [copper, '#dca56d', horn],
          5
        )
        if (i === 0 && !b.compact) {
          sweep(
            b,
            [
              [x, y, v, 0.041],
              [k * 0.29, top + 0.243, z + 0.172, 0.032],
              [k * 0.259, top + 0.326, z + 0.286, 0.006],
            ],
            [copper, horn],
            4
          )
        }
      }
      if (id === 'elk')
        b.orb([k * 0.65, top + 0.526, z - 0.303], [0.256, 0.192, 0.095], '#c18a55', 7, 4, 0.49)
    } else if (az && calf)
      sweep(
        b,
        [
          [k * 0.088, top + 0.118, z, 0.038],
          [k * 0.108, top + 0.215, z - 0.032, 0.031],
          [k * 0.12, top + 0.309, z - 0.05, 0.004],
        ],
        dark,
        5
      )
    else if (az)
      sweep(
        b,
        [
          [k * 0.089, top + 0.124, z, 0.038],
          [k * 0.142, top + 0.292, z - 0.099, 0.045],
          [k * 0.151, top + 0.462, z - 0.132, 0.03],
          [k * 0.119, top + 0.665, z - 0.02, 0.002],
        ],
        dark
      )
    else if (id === 'giraffe') {
      b.rod([k * 0.093, top + 0.115, z], [k * 0.124, top + 0.32, z - 0.04], 0.043, 0.035, dark, 6)
      b.orb([k * 0.124, top + 0.32, z - 0.04], [0.055, 0.057, 0.055], dark)
    } else if ((gnu || id === 'musk') && calf) {
      sweep(
        b,
        [
          [k * 0.112, top + 0.124, z, 0.051],
          [k * 0.194, top + 0.217, z + 0.026, 0.037],
          [k * 0.212, top + 0.283, z + 0.037, 0.003],
        ],
        dark,
        5
      )
    } else if (gnu || id === 'musk' || id === 'buffalo') {
      const ox = gnu ? 1 : 1.12
      const kh = k * ox
      const base = gnu ? '#be7843' : '#af8466'
      const drop = gnu ? 0 : -0.11
      const curve: [number, number, number, number][] = [
        [kh * 0.038, top + 0.158, z - 0.002, 0.092],
        [kh * 0.16, top + 0.213, z + 0.052, 0.123],
        [kh * 0.269, top + 0.194, z + 0.092, 0.098],
        [kh * 0.385, top + 0.151 + drop, z + 0.12, 0.077],
        [kh * 0.496, top + 0.137 + drop, z + 0.126, 0.067],
        [kh * 0.571, top + 0.188 + drop, z + 0.117, 0.058],
        [kh * 0.584, top + 0.285 + drop, z + 0.111, 0.049],
        [kh * 0.556, top + 0.364 + drop, z + 0.08, 0.035],
        [kh * 0.465, top + 0.448 + drop, z + 0.017, 0.021],
        [kh * 0.345, top + 0.504 + drop, z - 0.049, 0.002],
      ]
      const palette = [umber, base, tone(base, 1.21), base, '#935d41', '#663f38', '#452934', soot, ink]
      if (b.compact)
        sweep(
          b,
          curve.filter((_, i) => [0, 1, 4, 6, 8, 9].includes(i)),
          [base, base, umber, ink],
          3
        )
      else sweep(b, curve, palette, 8)
    }
  }
}

export function ungulate(a: Species, b: Shape, calf = false) {
  const { id } = a
  const zebra = id === 'zebra',
    gnu = id === 'gnu',
    gaz = id === 'gazelle',
    giraffe = id === 'giraffe',
    deer = id === 'deer'
  const bull = id === 'musk' || id === 'buffalo'
  const coat = gnu
    ? calf
      ? '#c47238'
      : '#885343'
    : calf && deer
      ? '#bb7947'
      : calf && bull
        ? '#76503c'
        : a.coat
  const dark = gnu ? (calf ? '#68362d' : '#30202c') : calf && zebra ? '#614431' : a.detail
  const H = giraffe ? 1.54 : gaz ? 1.125 : 1.055
  const w = bull ? 0.477 : gaz ? 0.262 : giraffe ? 0.348 : zebra ? 0.355 : 0.37
  const h = bull ? 0.514 : gaz ? 0.3 : giraffe ? 0.377 : 0.408
  const swell = gnu || bull ? 0.177 : giraffe ? 0.236 : 0.05
  const profile: Section[] = [
    [-0.889, H - 0.012, w * 0.239, h * 0.364],
    [-0.785, H + 0.028, w * 0.681, h * 0.732],
    [-0.63, H + 0.048, w * 0.89, h * 0.921],
    [-0.449, H + 0.058, w * 0.926, h * 0.915],
    [-0.238, H + 0.04, w * 0.861, h * 0.874],
    [-0.031, H + 0.017, w * 0.94, h * 0.945],
    [0.222, H + 0.018 + swell * 0.23, w, h * 1.063],
    [0.431, H + 0.045 + swell * 0.53, w * 1.058, h * 1.162],
    [0.609, H + 0.029 + swell * 0.73, w * 1.017, h * 1.137],
    [0.765, H + 0.035 + swell * 0.78, w * 0.826, h * 0.907],
    [0.895, H + 0.067 + swell * 0.77, w * 0.57, h * 0.65],
  ]
  if (zebra) stripes(b, profile, coat, dark, false, b.compact ? 12 : 22)
  else if (gnu && !calf && !b.compact) stripes(b, profile, coat, dark, false, 14, true)
  else
    loft(
      b,
      b.compact ? profile.filter((_, i) => [0, 2, 4, 7, 10].includes(i)) : profile,
      (j, t) => {
        const u = Math.sin(t)
        if (gaz && u < -0.31) return bone
        if (gaz && u < 0.04) return ink
        if (u < -0.742) return blend(coat, deer ? bone : dark, deer ? 0.6 : 0.34)
        if (u > 0.96) return blend(coat, gnu ? dark : gold, 0.236)
        if (gnu && !calf && j >= 4) return blend(coat, dark, j === 6 || j === 8 ? 0.587 : 0.266)
        return tone(coat, 1 + Math.cos(t * 4.3 + j * 0.8) * 0.113)
      },
      giraffe ? 10 : 12,
      false,
      0.61,
      giraffe
        ? (j, t) =>
            Math.sin(t) < -0.639 || j === 0
              ? undefined
              : [tone(dark, 1.03 + 0.18 * Math.sin(t * 5 + j)), 0.938]
        : undefined
    )
  legs(b, a, coat, dark, H, w, bull ? 0.168 : gaz ? 0.093 : giraffe ? 0.113 : 0.127, calf)
  brush(b, id, H, coat, dark, calf)
  const top = giraffe ? 3.041 : gnu ? (calf ? 1.581 : 1.54) : bull ? 1.398 : gaz ? 1.865 : 1.812
  const z = gnu || bull ? 1.056 : 0.967
  const hw = gaz ? 0.157 : bull ? 0.292 : calf ? 0.229 : 0.214
  const neck: Section[] = [
    [H - 0.221, 0.57, w * 0.7, 0.248],
    [H + 0.03, 0.57, w * 0.97, 0.368],
    [H + (top - H) * 0.372, 0.625, w * 0.95, 0.411],
    [H + (top - H) * 0.69, 0.746, w * 0.753, 0.327],
    [top - 0.075, z - 0.143, hw * 0.93, 0.275],
    [top + 0.077, z - 0.056, hw * 0.741, 0.149],
  ]
  if (giraffe && !b.compact) {
    neck.splice(4, 0, [2.778, 0.793, 0.18, 0.27])
    neck.splice(3, 0, [2.361, 0.697, 0.282, 0.374])
    neck.splice(2, 0, [1.864, 0.592, 0.339, 0.399])
  }
  if (deer) {
    neck[0] = [H - 0.287, 0.749, 0.138, 0.179]
    neck[1] = [H - 0.094, 0.714, 0.304, 0.354]
    neck[2] = [H + 0.216, 0.682, 0.375, 0.431]
    neck[3] = [H + 0.438, 0.734, 0.328, 0.339]
  }
  const ruff = deer ? '#e7d7ba' : gnu ? blend(coat, dark, 0.59) : coat
  if (zebra) stripes(b, neck, coat, dark, true, b.compact ? 5 : 11)
  else
    loft(
      b,
      b.compact ? [neck[0], neck[2], neck[5]] : neck,
      (j, t) => {
        const side = Math.sin(t)
        if (gnu) return tone(ruff, 0.93 + 0.19 * Math.sin(4 * t + j))
        if (deer && side < 0.178) return '#fcf0da'
        return ruff
      },
      giraffe ? 8 : 10,
      true,
      0.61,
      giraffe
        ? (j, t) => (Math.sin(t) < -0.797 || Math.sin(t) > 0.936 || j === 0 ? undefined : [dark, 0.96])
        : undefined
    )
  if (gnu || zebra || deer || giraffe || bull) {
    const mane = deer ? bone : gnu ? '#2c1b24' : dark
    const tall = giraffe || zebra || deer
    const length = calf ? 0.1 : zebra ? 0.161 : 0.209
    const steps = b.compact ? 6 : 12
    if (!tall && !b.compact)
      loft(
        b,
        [
          [-0.256, H + 0.323, 0.019, 0.043],
          [-0.004, H + 0.386, 0.07, 0.08],
          [0.379, H + 0.513, 0.112, 0.151],
          [0.671, top + 0.045, 0.144, 0.199],
          [z - 0.067, top + 0.087, 0.096, 0.12],
        ],
        mane,
        8
      )
    else if (!b.compact)
      loft(
        b,
        [
          [H + 0.196, 0.291, 0.073, 0.142],
          [H + 0.388, 0.312, 0.084, 0.162],
          [top - 0.124, z - 0.36, 0.104, 0.209],
          [top + 0.019, z - 0.251, 0.104, 0.175],
          [top + 0.131, z - 0.178, 0.072, 0.117],
        ],
        (j, t) => (zebra && Math.sin(t) > 0.34 && j % 2 === 0 ? tone(mane, 1.52) : mane),
        8,
        true
      )
    for (let i = 0; i < steps; i++) {
      const u = i / steps
      const y =
        top +
        0.119 -
        u * (tall ? top - H - 0.302 : top - H - 0.38) +
        Math.sin(Math.PI * u) * (tall ? 0.006 : 0.097)
      const Z = z - 0.063 - u * (tall ? 0.719 : 1.11)
      const size = length * (0.69 + 0.26 * Math.sin(u * 4) + 0.145 * Math.cos(i * 2.3))
      for (const s of [-1, 1]) {
        const x = s * (zebra ? 0.051 : 0.058)
        const dx = s * (zebra ? 0.019 : 0.057)
        const src: V = [x * 0.32, y - 0.147, Z + 0.113]
        const end: V = [
          x + dx * Math.cos(i * 3.35),
          y + size * (zebra ? 0.912 : 0.557),
          Z - size * (tall ? 0.7 : 1.314),
        ]
        const col = tone(mane, 0.75 + 0.151 * Math.sin(i * 4.9) + u * 0.49)
        tuft(b, src, end, [x * 0.79, 0.052, 0.064], col, [x, 0.054, 0.014])
      }
    }
  }
  if (!b.compact && !calf && (gnu || bull || deer)) {
    const chest = deer ? '#f2e6d2' : gnu ? '#463035' : dark
    const hair = deer ? bone : gnu ? blend(ruff, dark, 0.84) : dark
    loft(
      b,
      [
        [H - 0.382, 0.762, 0.048, 0.068],
        [H - 0.167, 0.814, 0.216, 0.207],
        [H + 0.081, 0.779, 0.322, 0.334],
        [H + 0.275, 0.729, 0.359, 0.341],
        [top - 0.077, z - 0.128, 0.204, 0.17],
      ],
      (i, t) => tone(chest, 0.76 + 0.33 * Math.cos(t * 4 + i * 0.421)),
      10,
      true
    )
    for (const s of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const f = i / 10,
          Y = top - 0.07 - f * (top - H + 0.049)
        const x = s * (hw + 0.108 * Math.sin(f * 3.147))
        const Z = z - 0.167 + 0.087 * f + 0.037 * Math.sin(i * 2.62)
        const len = (deer ? 0.289 : 0.245) * (0.86 + 0.27 * Math.sin(i * 3.811))
        tuft(
          b,
          [x * 0.74, Y + 0.027, Z + 0.077],
          [x * 1.213, Y - len, Z - 0.147],
          [0, 0.033, 0.124],
          tone(hair, 0.95 + 0.208 * Math.sin(i * 2.43)),
          [s * 0.104, -0.022, 0.017]
        )
      }
    for (let i = -5; i <= 5; i++) {
      const xx = 0.048 * i
      const endY = H - 0.446 + 0.166 * Math.abs(i / 5) + 0.051 * Math.sin(i * 3.77)
      tuft(
        b,
        [xx, H + 0.29, 0.927],
        [xx * 1.05, endY, 0.677 - 0.083 * Math.sin(i * 2.415)],
        [0.079, 0, 0.025],
        tone(hair, 0.984 + 0.086 * Math.cos(i * 3.15)),
        [0, 0.036, 0.244 - 0.035 * Math.abs(i)]
      )
    }
  }
  if (id === 'musk') {
    for (const s of [-1, 1])
      for (let i = 0; i < 14; i++) {
        const Z = -0.742 + i * 0.104
        tuft(
          b,
          [s * 0.311, 1.32, Z],
          [s * 0.467, 0.26 + 0.074 * Math.sin(i * 3.7), Z - 0.16],
          [0, 0.01, 0.189],
          tone(coat, 0.87 + 0.25 * Math.cos(i * 4.6)),
          [s * 0.171, 0, 0]
        )
      }
  }
  const crown: V = [0, top, z]
  b.rig(5, crown)
  const drop = gnu || zebra ? 0.311 : 0.222
  const nose = z + (calf ? 0.399 : gnu ? 0.502 : zebra ? 0.478 : 0.452)
  const my = top - drop
  const snout: Section[] = [
    [z - 0.238, top - 0.011, hw * 0.596, 0.145],
    [z - 0.072, top + 0.008, hw * 0.995, 0.202],
    [z + 0.061, top + 0.013, hw, 0.205],
    [z + 0.154, top - 0.043, hw * 0.924, 0.19],
    [z + 0.235, top - drop * 0.424, hw * 0.762, 0.144],
    [nose - 0.094, my + 0.052, hw * 0.612, 0.127],
    [nose - 0.029, my + 0.01, hw * 0.612, 0.102],
    [nose + 0.031, my - 0.005, hw * 0.39, 0.062],
  ]
  loft(
    b,
    b.compact ? snout.filter((_, i) => [0, 2, 4, 6].includes(i)) : snout,
    (j, t) => {
      const u = Math.sin(t)
      if ((j > 4 && !b.compact) || (b.compact && j === 2)) return zebra ? dark : umber
      if (zebra) return j % 2 === 0 || u > 0.31 ? (u > 0.97 ? coat : dark) : coat
      if (gnu && u > 0.345) return calf ? blend(coat, gold, 0.51) : dark
      if ((gaz || deer) && u < -0.35) return blend(coat, bone, 0.48)
      if (gaz && u < 0.17 && u > -0.27) return flank
      return blend(coat, gnu ? gold : dark, gnu && j < 4 ? 0.221 : 0.089)
    },
    12
  )
  if (!b.compact) {
    b.orb([0, my + 0.014, nose - 0.037], [hw * 0.67, 0.091, 0.102], tone(umber, 0.87), 8, 4, 0.193)
    const lip = b.pos.length
    b.orb([0, my - 0.063, nose - 0.073], [hw * 0.558, 0.069, 0.101], tone(umber, 1.25), 7, 4)
    b.feature(lip, 'jaw', nose - 0.203)
    for (const k of [-1, 1]) {
      b.orb([k * hw * 0.428, my + 0.043, nose + 0.027], [0.035, 0.027, 0.029], ink, 5, 3, 0.37)
      iris(b, [k * hw * 0.961, top + 0.041, z + 0.101], calf ? 0.053 : bull ? 0.043 : 0.045)
      tuft(
        b,
        [k * hw * 0.85, top + 0.057, z + 0.159],
        [k * hw * 1.095, top + 0.124, z - 0.073],
        [0.022, 0.022, 0],
        tone(dark, 0.82),
        [k * 0.026, 0.037, 0.013]
      )
    }
    if ((gnu || bull) && !calf) {
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.038
        tuft(
          b,
          [x, top - 0.151, z + 0.117],
          [x * 1.236, top - 0.396 + 0.041 * Math.cos(i * 2.34), z - 0.024],
          [0.051, 0, 0],
          tone(dark, 0.923 + Math.sin(i * 1.26) * 0.253),
          [0, 0.02, 0.099]
        )
        tuft(
          b,
          [x, my - 0.046, nose - 0.09],
          [x * 0.91, my - 0.18 + 0.024 * Math.sin(i), nose - 0.14],
          [0.037, 0, 0],
          tone(dark, 0.77),
          [0, 0, 0.022]
        )
      }
    }
  }
  for (const k of [-1, 1]) {
    ear(
      b,
      [k * hw * 0.62, top + 0.084, z - 0.076],
      [
        k * (hw + (calf ? 0.247 : 0.205)),
        top + (zebra ? 0.402 : deer ? 0.306 : calf ? 0.255 : 0.18),
        z - 0.193,
      ],
      zebra ? 0.071 : 0.095,
      coat,
      gnu || deer ? blend(umber, gold, 0.39) : dark
    )
  }
  crest(b, id, crown, dark, calf)
  b.rig()
}
