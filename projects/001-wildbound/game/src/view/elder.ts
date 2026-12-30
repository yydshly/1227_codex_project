import type { Species } from '../data/types'
import { sweep, tuft } from './anatomy'
import { vane } from './plumage'
import { tone, type Shape, type V } from './shape'

// Each elder keeps the same markings in the travelling herd, during a
// meeting and in a later generation's recollection.
const coats: Record<string, [string, string]> = {
  elephant: ['#746874', '#514354'],
  musk: ['#644434', '#362830'],
  whale: ['#205669', '#c7eee3'],
  swan: ['#fff6d6', '#996b4e'],
  trike: ['#a8452c', '#4f2634'],
}
export function elderCoat(a: Species) {
  const pair = coats[a.id]
  return pair ? { ...a, coat: pair[0], detail: pair[1] } : a
}

export function ageMarks(b: Shape, id: string) {
  if (b.compact) return
  const ivory = '#ffdea3',
    silver = '#d5c5b6'
  for (const k of [-1, 1]) {
    const v = (x: number, y: number, z: number): V => [k * x, y, z]
    if (id === 'elephant') {
      b.rig(5, [0, 1.199, 0.697])
      // Highlights on the turned edge of the pinna and its sun-faded back.
      for (const face of [-1, 1]) {
        const off = face < 0 ? -0.062 : 0.054
        sweep(
          b,
          [
            [...v(0.402, 1.635, 0.881 + off), 0.009],
            [...v(0.567, 1.743, 0.854 + off), 0.026],
            [...v(0.785, 1.755, 0.778 + off), 0.038],
            [...v(0.901, 1.74, 0.719 + off), 0.026],
            [...v(1.021, 1.683, 0.64 + off), 0.005],
          ],
          ['#ae8978', silver, '#d5a976', '#b1806d'],
          5
        )
        for (let i = 0; i < 3; i++) {
          const x = 0.94 - i * 0.038,
            y = 1.575 - 0.092 * i
          tuft(
            b,
            v(x, y, 0.698 + off),
            v(x - 0.211, y - 0.236, 0.851 + off),
            [0.025 * k, -0.042, 0],
            tone('#debda5', 1 - 0.19 * i),
            [0, -0.016, 0.062 * face]
          )
        }
      }
      for (let i = 0; i < 3; i++) {
        const y = 1.365 + 0.041 * i
        sweep(
          b,
          [
            [...v(0.433, y, 1.164), 0.004],
            [...v(0.35, y + 0.02, 1.254), 0.012],
            [...v(0.279, y + 0.007, 1.306), 0.005],
          ],
          i === 0 ? silver : '#52404c',
          4
        )
      }
      // Pale bristles and crow's feet break the broad forehead plane.
      for (let i = 0; i < 8; i++) {
        const x = 0.034 * i
        tuft(
          b,
          v(x, 1.793 - x * x, 1.052),
          v(x + 0.044, 1.861 - x * x + 0.02 * Math.cos(i * 4), 0.866),
          [0.033, 0, 0],
          i % 3 === 0 ? silver : '#b29184',
          [0, 0.047, 0.008]
        )
      }
    } else if (id === 'musk') {
      b.rig()
      for (let i = 0; i < 14; i++) {
        const z = -0.683 + 0.103 * i
        const h = 1.4 + 0.17 * Math.sin((i + 0.5) * 0.239)
        tuft(
          b,
          v(0.162, h, z),
          v(0.524, 0.904 + 0.109 * Math.sin(i * 3.87), z - 0.227),
          [0, 0, 0.107],
          tone(silver, 0.73 + 0.219 * Math.cos(i * 2.339)),
          [k * 0.221, 0.051, 0.024]
        )
      }
      b.rig(5, [0, 1.398, 1.056])
      for (let i = 0; i < 4; i++) {
        const x = i * 0.051
        tuft(
          b,
          v(x, 1.495, 1.203),
          v(x * 1.003, 1.226 + 0.012 * i, 1.471 - 0.039 * i),
          [0.041, 0, 0],
          i === 0 ? ivory : silver,
          [k * 0.018, 0.103, 0.089]
        )
        tuft(
          b,
          v(x, 1.184, 1.274),
          v(x + 0.017, 0.731 + 0.024 * i, 1.119 - 0.022 * i),
          [0.074, 0, 0],
          tone(silver, 0.7 + 0.22 * Math.sin(i * 5)),
          [k * 0.013, -0.089, 0.159]
        )
      }
    } else if (id === 'whale') {
      b.rig()
      // Three old rake lines running from flank to back.
      for (let i = 0; i < 3; i++) {
        const f = i * 0.087
        sweep(
          b,
          [
            [...v(0.448, 0.031, 0.661 + f), 0.004],
            [...v(0.426, 0.207, 0.531 + f), 0.014],
            [...v(0.335, 0.362, 0.349 + f), 0.022],
            [...v(0.211, 0.439, 0.154 + f), 0.018],
            [...v(0.057, 0.472, 0.038 + f), 0.004],
          ],
          i === 1 ? '#ecfaf0' : '#9ad0c9',
          5
        )
      }
      for (let i = 0; i < 7; i++) {
        const h = 0.036 + 0.011 * Math.sin(i * 1.479),
          x = 0.31 - i * 0.034
        b.orb(
          v(x, 0.126 + 0.054 * Math.sin(i * 2.7), 1.29 + 0.02 * i),
          [h, h * 0.66, h],
          i % 3 === 0 ? '#c2947f' : '#e6dab3',
          5,
          3
        )
      }
    } else if (id === 'swan') {
      // Two warm flight feathers foreshadow the loose vane at the old pass.
      b.rig(7, [k * 0.149, 0.081, 0.082])
      for (let j = 0; j < 3; j++) {
        const x = 2.282 - 0.071 * j
        vane(
          b,
          v(1.117, 0.263, 0.273 - 0.082 * j),
          v(x, 0.397 - 0.032 * j, 0.169 - 0.226 * j),
          0.143,
          j === 1 ? '#704034' : j === 0 ? '#e5ab52' : '#ffc870',
          -0.041 * k,
          0.072
        )
      }
    } else if (id === 'trike') {
      // A pale sunburst follows the front and back of the fluted frill.
      b.rig(5, [0, 0.832, 0.483])
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const t = (i + 0.5) * 0.234,
            u = Math.cos(t),
            a = Math.sin(t)
          const point = (r: number, depth: number) =>
            v(
              0.688 * r * a * (1 + 0.141 * u),
              1.189 + 0.626 * r * u,
              0.842 - 0.334 * r * u - 0.156 * r * a * a + depth * side
            )
          tuft(
            b,
            point(0.252, 0.123),
            point(0.926, 0.056),
            [0.067 * u, -k * 0.061 * a, 0],
            i === 1 ? ivory : '#ef9454',
            [0, 0.019, 0.074 * side]
          )
        }
    }
  }
  b.rig()
}
