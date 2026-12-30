import type { World } from './types'
export const perks = (w: World) => ({
  reserve: ['远行储备', w.resource + '消耗减少 28%', 'drop'],
  bond: ['守望相助', '聚拢时抵御伤害更有效，恢复体力更快', 'heart'],
  speed: ['长风相伴', '常态行进速度提高 14%', 'wind'],
  swift: ['轻盈步伐', '冲刺时的体力消耗减少 35%', 'bolt'],
  magnet: ['远方的呼唤', '招募与拾取范围扩大 60%', 'signal'],
  kin: ['四方来客', '每次新同伴加入时多 3 只', 'herd'],
  spring: ['丰饶之地', '补给的恢复量增加 65%', 'leaf'],
  sight: ['敏锐感官', '更早标记补给和威胁', 'eye'],
  grace: ['不离不弃', '失散同伴等待时间加倍，呼唤冷却减半', 'feather'],
  shelter: ['天生护甲', '每隔 24 秒获得一层护盾', 'shield'],
  ford: ['熟悉水土', '穿越险境时免受减速并减轻气候影响', 'mountain'],
  second: ['最后的希望', '资源耗尽时恢复 75 点，触发一次', 'sun'],
  basalt: ['耐热鳞片', '免受热泉灼伤，落灰伤害间隔加倍', 'shield'],
  clutch: ['护巢本能', '每次休憩带来 4 只与领队同种的幼崽', 'herd'],
  crest: ['威吓角冠', '追猎者接近速度减半，聚拢可抵御伏击', 'signal'],
})
export const traits = ['basalt', 'clutch', 'crest'] as const
export type Trait = (typeof traits)[number]
export type Perk = keyof ReturnType<typeof perks>
