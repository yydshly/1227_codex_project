import { visitor } from './sagaArt'
import { dist, facing, type Savanna, type Animal } from './model'
import { radial } from './range'
import { birdPoint, nestGoal } from './nest'
import { clamp } from '../core/math'

// Use the live egret rigs without making them prey or counting them in the herd.
export class Fledgling {
  private flock = [0, 1, 2].map((i) => visitor(-411 - i, 1, '白鹭', 'egret'))
  frame(s: Savanna, draw: (a: Animal, opacity: number) => void) {
    const n = s.nest!
    const p = s.animals[0],
      t = s.t
    const returning = n.phase === 'follow' || n.phase === 'done'
    const leaving = n.phase === 'wait' || n.phase === 'done'
    if (n.phase === 'invited' || n.phase === 'return' || (leaving && n.progress >= 7)) return
    const nest = returning ? nestGoal(s) : birdPoint(s)
    const direction = facing(p, nest)
    const near = dist(p, nest)
    if (!returning && near > 54) return
    const origin = returning && near > 8 ? radial(p, direction, 7 + Math.sin(t * 0.85)) : nest
    const soar = leaving ? clamp(n.progress / 4, 0, 1) : 0
    const alpha = leaving ? clamp((7 - n.progress) * 0.53, 0, 1) : 1
    const count = returning ? (n.chosen === 'fly' ? 3 : 2) : 2
    for (let i = 0; i < count; i++) {
      const a = this.flock[i]
      const adult = returning || i === 1
      const angle = t * (adult ? 0.94 : 1.29) + i * 2.4
      const r = (adult ? 2.9 : 0.55) + 0.33 * Math.sin(t + i)
      const pos = radial(origin, angle, r)
      a.x = pos.x + soar * soar * 10
      a.z = pos.z - soar * soar * 7
      a.yaw = angle + 1.57
      a.speed = adult ? 3.5 : 1.2

      a.phase = (t * 7 + i * 2) % (Math.PI * 2)
      a.age = returning ? (i ? 0.79 : 1.12) : adult ? 1.12 : 0.75
      a.mood = (adult ? 2.25 + 0.48 * i : n.phase === 'fly' ? 1.12 : 0.54) + soar * 3.8
      if (soar > 0) a.yaw += Math.atan2(Math.sin(0.96 - a.yaw), Math.cos(0.96 - a.yaw)) * soar
      draw(a, alpha)
    }
  }
}
