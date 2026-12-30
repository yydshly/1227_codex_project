import { species } from '../data'
import type { Item } from './routes'
import { stalking } from './ecology'
import { isDanger, type Run } from './run'

export function marker(r: Run, i: Item, compact = false) {
  const w = r.world,
    name = species[i.type]?.name
  const a = i.kind === 'ally' && i.pasture ? name + ' · 求援' : name + ' +' + i.count
  const txt = {
    ally: a,
    fire: w.danger,
    hunter: name + (stalking(i) && !compact ? ' · 追猎中' : ''),
    ambush: name,
    supply: w.supply,
    food: w.food + ((i.stock ?? 1) < 0.72 && !compact ? ' · 稀少' : ''),
    rock: '障碍',
    cover: w.shelter,
    rare: '琥珀',
    flow: '加速',
  }[i.kind]
  return txt + (i.y > 0 ? ' ↑' : i.y < 0 ? ' ↓' : r.planes && isDanger(i) ? ' · 中' : '')
}

export function alertText(r: Run) {
  if (r.stray) return r.strayName + '掉队 · 呼唤接回 ' + Math.ceil(r.remaining) + 's'
  if (r.water === 0) return '急需' + r.world.supply + ' · ' + Math.ceil(13 - r.thirst) + 's'
  if (r.heat > 0.3) return '冰层开裂 · 立即松开聚拢'
  if (r.hot > 0.25 && !r.has('basalt')) return '热泉灼伤 · 立即进入冷水带'
  if (r.fork && r.fork.s - r.s < 28)
    return r.fork.safe < 0 ? '← 补给　│　招募与追击 →' : '← 招募与追击　│　补给 →'
  if (r.hunt) return r.huntHint
  if (r.surge > 0.48 && r.river && !r.shallow)
    return '涨水了 · 进入' + (r.river.lane < 0 ? '左侧' : '右侧') + '浅滩'
  if (r.signalTime > 0) return r.signal
  const near = r.path.rivers.find((a) => a.from < r.s + 48 && a.to > r.s)
  if (!near) return ''
  return (
    (near.lane < 0 ? '← 左侧' : '右侧 →') +
    (r.planes ? (near.deep > 0 ? ' · 高层' : ' · 低层') : '') +
    '  安全通道'
  )
}
