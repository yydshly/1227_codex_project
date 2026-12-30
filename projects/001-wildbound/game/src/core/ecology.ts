import type { Item } from './routes'
import { clamp } from './math'

// Food is shared. A large herd needs more per stop, and a wild group can eat first.
export function share(food: Item, herdSize: number) {
  return (food.stock ?? 1) * (1 - clamp(herdSize - 32, 0, 148) * 0.00225)
}
export function grazing(animal: Item, distance: number, dt: number) {
  const food = animal.pasture
  if (animal.used || !food || distance > 46 || distance < -6) return
  const leaving = distance < 10 || food.used
  const side = animal.originX < 0 ? -1 : 1
  const target = leaving ? side * 16 : food.x + side * 1.9
  const dx = target - animal.x
  const speed = leaving ? 4.7 : 1.85
  animal.vx = clamp(dx * 2.2, -speed, speed)
  animal.x += animal.vx * dt
  if (!leaving && Math.abs(dx) < 0.65) {
    food.stock = Math.max(0.27, (food.stock ?? 1) - dt * animal.count * 0.024)
  }
}
export function stalking(i: Item) {
  return i.prey && !i.prey.used ? i.prey : undefined
}
