import { idle } from '../src/core/model'
import { isDanger, STEP, Run } from '../src/core/run'
import { clamp } from '../src/core/math'
import type { Perk } from '../src/data/perks'
export function pilot(r: Run, kind: 'active' | 'casual' | 'idle' = 'active', call = () => r.call()) {
  const cmd = idle()
  if (kind === 'idle') return cmd
  const act = r.action,
    arena = act?.arena
  if (arena) {
    const range = (p: { x: number; z: number }) => Math.hypot(p.x - arena.x, p.z - arena.z)
    const goal =
      arena.kind === 'gather'
        ? arena.pickups.filter((p) => !p.taken).sort((a, b) => range(a) - range(b))[0]
        : arena.foe && !arena.foe.stun
          ? arena.foe
          : { x: 0, z: 0 }
    if (!goal) return cmd
    const d = range(goal)
    if (d > 0.4) {
      cmd.axis = (goal.x - arena.x) / d
      cmd.vertical = (goal.z - arena.z) / d
      cmd.jump =
        kind === 'active' && !act!.cooldown && d > 4.1 && (arena.kind === 'gather' || goal === arena.foe)
    }
    return cmd
  }
  const near = r.active.filter((it) => !it.used && it.s >= r.s - 1 && it.s < r.s + 22)
  const bad = near.find((it) => isDanger(it) && Math.abs(it.x - r.x) < it.r + 2 && it.s - r.s < 7)
  const goal =
    near.find((it) => it.kind === 'supply' && r.water < 64) ||
    near.find((it) => it.kind === 'ally' || it.kind === 'rare') ||
    near.find((it) => !isDanger(it) && it.kind !== 'flow')
  const river = r.path.rivers.find((it) => it.from - 15 < r.s && it.to > r.s)
  if (r.stray || near.some((it) => it.kind === 'ally' && Math.abs(it.x - r.x) > 9)) call()
  cmd.target = river?.lane ?? goal?.x ?? 0
  cmd.vertical = Math.sign((river?.deep ?? goal?.y ?? 0) - r.vertical)
  if (act?.rush) {
    const q = act.rush
    cmd.target = clamp(q.x + (q.x > 0 ? -6.9 : 6.9), -12, 12)
    return cmd
  }
  if (kind === 'casual') return cmd
  if (act?.barrier) {
    const d = act.barrier.s - r.s
    cmd.jump = d > 0 && d / r.v <= 0.71 && !act.cooldown
  }
  if (bad) {
    if (bad.kind === 'hunter' || bad.kind === 'ambush') cmd.sprint = r.energy > 15
    else if (!goal || Math.abs(goal.x - bad.x) < 4) cmd.target = clamp(bad.x + (bad.x < 0 ? 5 : -5), -12, 12)
    cmd.gather = !cmd.sprint
  }
  return cmd
}
export function play(
  r: Run,
  kind: 'active' | 'casual' | 'idle' = 'active',
  strategy: 'default' | 'supply-forks' | 'conservation' = 'default'
) {
  while (r.state === 'running' && r.elapsed < 1000) {
    const cmd = pilot(r, kind)
    const fork = r.fork
    if (strategy === 'supply-forks' && fork && fork.s - r.s < 23) cmd.target = fork.safe * 4
    for (let j = 0; j < 8; j++) r.step(STEP, cmd)
    if ((r.state as string) === 'choosing') {
      const priority: Perk[] = [
        'shelter',
        'magnet',
        'reserve',
        'bond',
        'kin',
        'spring',
        'grace',
        'speed',
        'second',
      ]
      if (strategy === 'conservation') priority.unshift('reserve', 'second', 'spring')
      r.choose(priority.find((x) => r.choices.includes(x)) ?? r.choices[0])
    }
  }
  return r.result(1)
}
