import type { Species } from '../data/types'
import { type Shape, blend, tone, type V, type Dye } from './shape'
import { bone, loft, sweep, iris, type Section } from './anatomy'

const rust = '#c85d26',
  coal = '#2c2534'
// A vane curves about the central shaft. Trailing edges and outer primaries
// fan apart as the wing extends, leaving clear gaps at the tips.
export function vane(b: Shape, root: V, end: V, width: number, color: Dye, bow: number, fold = 0.025) {
  const dx = end[0] - root[0],
    dz = end[2] - root[2],
    dy = end[1] - root[1]
  const inv = 1 / (Math.hypot(dx, dz) || 1)
  const ox = -dz * inv,
    oz = dx * inv
  const p = (t: number, w: number, ridge = 0): V => {
    const shift = bow * Math.sin(t * Math.PI) + w * width
    return [
      root[0] + dx * t + ox * shift,
      root[1] + dy * t + 0.022 * Math.sin(t * Math.PI) + ridge,
      root[2] + dz * t + oz * shift,
    ]
  }
  if (b.compact) {
    b.quad(root, p(0.5, 1), end, p(0.5, -1), color)
    return
  }
  const a = p(0.29, -1),
    c = p(0.3, 1),
    d = p(0.84, -0.655),
    e = p(0.81, 0.62),
    m = p(0.49, 0, fold)
  b.face(root, c, m, color, 1.12)
  b.face(root, m, a, color, 0.85)
  b.face(m, c, e, color)
  b.face(m, d, a, color, 0.84)
  b.face(m, e, end, color, 1.14)
  b.face(m, end, d, color, 0.98)
}

function flight(b: Shape, a: Species, k: number) {
  const { id, coat, detail } = a
  const short = id === 'owl' || id === 'ptarmigan'
  const pointed = id === 'swallow' || id === 'tern' || id === 'falcon'
  const crane = id === 'crane',
    stork = id === 'stork'
  const tips =
    stork || crane || id === 'goose' || id === 'owl'
      ? coal
      : id === 'swallow'
        ? tone(coat, 0.73)
        : id === 'swan'
          ? blend(coat, detail, 0.23)
          : detail
  const accent = blend(coat, tips, id === 'goose' ? 0.21 : 0.093)
  const span = short ? 0.725 : id === 'swan' || id === 'crane' ? 1.089 : 1
  const v = (x: number, y: number, z: number): V => [k * x * span, y, z]
  b.rig(7, [k * 0.149, 0.081, 0.082])
  const bands = [
    [0.091, 0.073, -0.016, 0.122, 0.42],
    [0.421, 0.135, -0.032, 0.109, 0.426],
    [0.837, 0.234, 0.016, 0.074, 0.441],
    [1.054, 0.234, 0.073, 0.061, 0.406],
    [1.261, 0.206, 0.033, 0.039, 0.293],
    [1.477, 0.17, -0.078, 0.013, 0.102],
  ]
  const n = b.compact ? 4 : 8
  const wing = bands.map(([x, y, z, h, w]) =>
    Array.from({ length: n }, (_, i) => {
      const t = (2 * Math.PI * i) / n
      return v(x, y + Math.sin(t) * h, z - Math.cos(t) * w * k)
    })
  )
  b.rings(wing, (_, i) => (i < n / 2 ? coat : accent), true, 0.72)
  // Primary feathers spread back and out from the wrist.
  const count = pointed ? 7 : 9
  const len = pointed ? 2.148 : 2.062
  for (let i = count - 1; i >= 0; i--) {
    const f = i / (count - 1)
    const sweep = pointed ? 0.97 : 0.57
    const width = pointed ? 0.121 : 0.147
    const hue = i === count - 1 && id !== 'crane' ? accent : tone(tips, 1.18 - 0.32 * f)
    vane(
      b,
      v(1.047 - 0.278 * f, 0.209 - 0.115 * f, 0.36 - 0.566 * f),
      v(
        len - 0.73 * f + 0.094 * Math.sin(3.14 * f),
        0.251 - 0.187 * f + 0.107 * Math.cos(3.42 * f),
        0.355 - 0.87 * f - sweep * (pointed ? 1 - f * 0.52 : 0.317 + 0.78 * Math.sin(f * 1.64))
      ),
      width,
      hue,
      k * (pointed ? -0.075 : 0.039 + f * 0.077)
    )
  }
  // Scalloped secondaries, with overlapping coverts on the upper wing.
  const feathers = b.compact ? 6 : 11
  for (let i = 0; i < feathers; i++) {
    const f = i / (feathers - 1)
    const y = 0.125 + 0.116 * Math.sin(f * 1.764)
    const x = 0.153 + 0.786 * f
    const base = crane && i > 0 ? blend(coal, coat, 0.045) : stork ? bone : accent
    vane(
      b,
      v(x, y - 0.021, 0.174),
      v(
        x + 0.14 + 0.32 * f,
        y - 0.113 - f * 0.061,
        -0.659 - 0.232 * f + 0.036 * Math.sin(f * 5.2) + 0.022 * Math.cos(i * 3.73)
      ),
      b.compact ? 0.16 : 0.098,
      tone(base, 0.79 + 0.22 * Math.cos(i * 3.36)),
      0.027 * k
    )
    if (!b.compact) {
      const shade = tone(accent, 1.017 + 0.082 * Math.cos(i * 3.31))
      vane(
        b,
        v(x, y + 0.036, 0.201),
        v(x + 0.114 + 0.23 * f, y - 0.009, -0.432 - 0.159 * f),
        0.104,
        shade,
        k * 0.042,
        0.039
      )
      vane(
        b,
        v(x, y + 0.053, 0.249),
        v(x + 0.144 + 0.23 * f, y + 0.016, -0.213 - 0.077 * f),
        0.078,
        tone(coat, 1.056),
        k * 0.041,
        0.044
      )
      if (i < 8)
        vane(
          b,
          v(0.916 + 0.051 * f, 0.281 - 0.053 * f, 0.308 - 0.348 * f),
          v(1.679 - 0.293 * f, 0.21 - 0.162 * f, 0.154 - 0.642 * f),
          0.12,
          tone(coat, 0.98 - 0.23 * f),
          -0.04 * k
        )
    }
  }
  b.rig()
}

export function bird(a: Species, b: Shape, calf = false) {
  const { id, detail: d } = a
  const c = calf
    ? id === 'crane'
      ? '#f9d390'
      : id === 'swallow'
        ? '#536089'
        : id === 'swan'
          ? '#cbbcb1'
          : '#d5b383'
    : a.coat
  const long = ['crane', 'swan', 'stork', 'ibis', 'egret'].includes(id)
  const crane = id === 'crane',
    owl = id === 'owl',
    pale = id === 'ptarmigan'
  const forked = id === 'tern' || id === 'swallow'
  const raptor = ['eagle', 'falcon'].includes(id)
  const belly = crane || id === 'stork' || forked ? bone : blend(c, d, 0.2)
  const back = owl || id === 'goose' ? blend(c, d, 0.17) : c
  loft(
    b,
    [
      [-0.807, 0.013, 0.095, 0.069],
      [-0.57, 0.038, 0.171, 0.142],
      [-0.124, 0.019, 0.23, 0.216],
      [0.213, 0.011, 0.234, 0.211],
      [0.416, 0.037, 0.19, 0.168],
      [0.629, 0.11, 0.105, 0.091],
    ],
    (_, t) => (Math.sin(t) < -0.18 ? belly : back),
    10
  )
  const cs = b.compact ? 2 : 4
  for (let i = -cs; i <= cs; i++) {
    const f = i / cs
    const n = forked ? 0.803 + 0.744 * Math.abs(f) : 1.106 + 0.139 * Math.cos(f * 2.1)
    vane(
      b,
      [f * 0.096, 0.083, -0.47],
      [f * (forked ? 0.489 : 0.291), 0.091 - 0.038 * f * f, -n],
      b.compact ? 0.123 : 0.074,
      i % 2 === 0 ? c : back,
      f * 0.047
    )
  }
  for (const side of [-1, 1]) {
    flight(b, calf ? { ...a, coat: c } : a, side)
    if (long && id !== 'swan') {
      const leg = id === 'stork' ? rust : coal
      sweep(
        b,
        [
          [side * 0.083, -0.031, -0.326, 0.043],
          [side * 0.094, -0.169, -0.949, 0.027],
          [side * 0.124, -0.208, -1.479, 0.024],
          [side * 0.137, -0.234, -1.595, 0.017],
        ],
        leg,
        5
      )
      if (!b.compact)
        for (let i = -1; i < 2; i++)
          b.rod(
            [side * 0.137, -0.234, -1.595],
            [side * (0.137 + i * 0.041), -0.197, -1.719 + 0.043 * Math.abs(i)],
            0.016,
            0.006,
            leg,
            4
          )
    }
  }
  const head = long ? (calf ? 1.248 : 1.512) : owl ? 0.666 : forked || raptor ? 0.678 : 0.994
  const y = long ? 0.293 : owl ? 0.249 : raptor ? 0.126 : 0.197
  const face = raptor ? (id === 'eagle' ? '#cf995a' : d) : id === 'tern' ? coal : c
  const width = long ? (calf ? 0.152 : 0.127) : owl ? 0.272 : raptor ? 0.165 : calf ? 0.176 : 0.147
  if (long || id === 'goose' || pale) {
    const neck: Section[] = [
      [0.36, 0.027, 0.153, 0.157],
      [0.578, 0.088, 0.128, 0.091],
      [0.739, 0.133, 0.101, 0.082],
      [head - 0.259, y - 0.092, 0.078, 0.076],
      [head - 0.092, y - 0.022, 0.096, 0.104],
      [head, y - 0.01, 0.103, 0.081],
    ]
    loft(
      b,
      neck.filter((_, i) => long || i !== 2),
      (_, t) => (crane && Math.sin(t) < 0.63 ? (calf ? '#bc804e' : coal) : face),
      9
    )
  }
  b.rig(5, [0, y, head - 0.115])
  b.orb([0, y, head], [width, width * 0.952, width * 1.346], face, 9, 5)
  if (crane && !calf) {
    b.orb([0, y + 0.094, head + 0.005], [0.094, 0.04, 0.125], '#e42825', 9, 4)
    b.orb([0, y - 0.054, head + 0.03], [0.13, 0.077, 0.146], coal, 7, 4)
  }
  if (id === 'goose')
    for (let i = 0; i < 2; i++)
      b.orb([0, y + 0.047, head - 0.025 - i * 0.055], [0.145, 0.115 - i * 0.021, 0.024], coal, 7, 3, -0.105)
  if (raptor || owl) {
    sweep(
      b,
      [
        [0, y - 0.031, head + 0.107, 0.075],
        [0, y - 0.047, head + 0.241, 0.062],
        [0, y - 0.13, head + 0.254, 0.008],
      ],
      owl ? coal : '#ffc75e',
      6
    )
  } else {
    const bill = id === 'stork' || id === 'goose' ? rust : id === 'swallow' || pale ? coal : '#efaa39'
    const far = head + (long ? (id === 'swan' || calf ? 0.337 : 0.648) : forked ? 0.351 : 0.287)
    sweep(
      b,
      [
        [0, y - 0.022, head + 0.086, 0.078],
        [0, y - 0.018, head + 0.204, 0.052],
        [0, y - (id === 'ibis' ? 0.153 : 0.036), far, 0.007],
      ],
      [tone(bill, 0.84), bill],
      6
    )
    if (!b.compact && long) {
      const lip = b.pos.length
      sweep(
        b,
        [
          [0, y - 0.073, head + 0.105, 0.027],
          [0, y - 0.069, head + 0.209, 0.026],
          [0, y - (id === 'ibis' ? 0.163 : 0.047), far - 0.008, 0.006],
        ],
        tone(bill, 0.74),
        5,
        0.739
      )
      b.feature(lip, 'jaw', head + 0.139)
    }
  }
  for (const side of [-1, 1]) {
    if (owl) {
      b.orb([side * 0.118, y + 0.039, head + 0.266], [0.096, 0.096, 0.066], '#d69529')
      iris(b, [side * 0.134, y + 0.047, head + 0.292], 0.048)
    } else {
      iris(b, [side * width * 0.928, y + 0.022, head + 0.057], long ? 0.031 : 0.033)
    }
  }
  b.rig()
}
