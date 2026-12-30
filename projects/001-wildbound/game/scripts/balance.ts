import { Run } from '../src/core/run'
import { worlds } from '../src/data'
import { modes } from '../src/data/types'
import { play } from '../tests/driver'
for (const w of worlds.filter((w) => !process.argv[3] || w.id === process.argv[3])) {
  const rows = []
  for (const mode of modes)
    for (const style of ['idle', 'casual', 'active'] as const) {
      let wins = 0,
        time = 0,
        sum = 0,
        peak = 0,
        loss = 0
      const samples = Number(process.argv[2]) || 6
      for (let seed = 1; seed <= samples; seed++) {
        const r = new Run({
          world: w.id,
          mode: mode.id,
          starter: w.animals[(seed - 1) % 4].id,
          lineage: 1,
          seed,
        })
        const result = play(r, style)
        wins += Number(result.win)
        time += result.duration
        sum += result.survived
        loss += result.loss
        peak = Math.max(peak, result.peak)
      }
      rows.push({
        world: w.id,
        mode: mode.id,
        style,
        wins: wins + '/' + samples,
        seconds: Math.round(time / samples),
        survivors: Math.round(sum / samples),
        peak,
        loss: Math.round(loss / samples),
      })
    }
  console.table(rows)
}
