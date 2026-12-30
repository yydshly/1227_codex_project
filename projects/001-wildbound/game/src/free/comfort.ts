import { child, dist, facing, type Animal, type Savanna } from './model'
import { approach, radial, walk } from './range'

// The tired parent is the actual former leader. Only take over follow
// movement at rest. A call, an attack, a chase or a new step breaks the pose.
export function restTogether(s: Savanna, a: Animal, dt: number) {
  const p = s.animals[0],
    e = s.eco,
    b = e?.saga
  if (
    !e ||
    !b ||
    b.id !== 'elder' ||
    b.arc ||
    a.hp <= 0 ||
    a.timer > 0 ||
    a.duty ||
    a.bundle ||
    s.danger > 0.5 ||
    s.destination ||
    p.speed > 0.12 ||
    e.chase ||
    s.road?.event ||
    s.fires.some((f) => dist(p, f) < f.r + 7) ||
    s.food < 14 ||
    s.water < 14 ||
    dist(a, p) > 12
  )
    return false
  const quiet = b.phase === 'quiet' && b.choice === 0
  const done = e.step === 3 && s.t - e.started < 9
  if (!quiet && !done) return false
  const parent = s.lineage?.members.find((k) => k.leader === s.generation - 1 && !k.left)
  const elder = parent && s.animals.find((x) => x.id === parent.id && x.hp > 0 && x.role === 'elder')
  if (!elder || dist(p, elder) > 12 || elder.duty) return false
  const baby = child(s)
  if (a !== elder && a !== baby) return false
  const watching = b.choice === 1 && a === baby
  const near = radial(p, p.yaw + (a === elder ? -1.65 : watching ? 0.27 : -0.55), watching ? 3.4 : 1.81)
  if (dist(near, a) > 0.62) {
    a.action = 'walk'
    approach(a, near, a === elder ? 2.25 : 3.4, dt, 0.32)
  } else {
    a.speed = 0
    a.action = watching ? 'guard' : a === elder && done && s.t - e.started > 4 ? 'rest' : 'nuzzle'
    walk(a, watching ? p.yaw + Math.sin(s.t * 1.86) * 0.8 : facing(a, a === elder ? p : elder), 0, dt)
  }
  return true
}
