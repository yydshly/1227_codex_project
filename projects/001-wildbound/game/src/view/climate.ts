import type { Run } from '../core/run'
import { clamp, ease } from '../core/math'

// Sample distance instead of accumulating a frame timer. Photo mode, low frame
// rates and a replay at the same point on the trail share the same weather.
export function stormStrength(r: Run) {
  for (const [start, end] of r.path.weather) {
    if (r.s < start - 38 || r.s > end + 21) continue
    const approach = (r.s - start + 38) / 50
    const retreat = (end + 21 - r.s) / 29
    return ease(clamp(Math.min(approach, retreat), 0, 1))
  }
  return 0
}

export function rainStrength(r: Run) {
  if (r.world.id === 'sky') return stormStrength(r)
  if (r.world.id !== 'savanna') return 0
  return ease(clamp((r.s - r.path.length * 0.93 + 15) / 35, 0, 1))
}
