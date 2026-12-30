export type Realm = 'savanna' | 'tundra' | 'ocean' | 'sky' | 'ancient'
export type Role = 'kin' | 'lookout' | 'power' | 'swift' | 'guard' | 'scout' | 'guide' | 'hunter' | 'ambush'
export interface Species {
  id: string
  name: string
  role: Role
  size: number
  coat: string
  detail: string
  skill: string
  trade: string
}
export function animal(
  id: string,
  name: string,
  role: Role,
  size: number,
  coat: string,
  detail: string,
  skill: string,
  trade: string
): Species {
  return { id, name, role, size, coat, detail, skill, trade }
}
export interface World {
  id: Realm
  title: string
  en: string
  home: string
  line: string
  story: string
  foal: string
  palette: {
    ground: string[]
    rock: string
    plant: string
    water: string
    sky: string
    haze: string
    accent: string
  }
  animals: Species[]
  stages: string[]
  resource: string
  supply: string
  food: string
  storm: string
  shelter: string
  danger: string
  crossing: string
  special: string
  help: string
  hazardHelp: string
}
export const roles: Record<Role, string> = {
  kin: '领群',
  lookout: '警戒',
  power: '开路',
  swift: '疾行',
  guard: '护卫',
  scout: '侦察',
  guide: '引路',
  hunter: '追猎',
  ambush: '伏击',
}
export const rolesHelp: Record<Role, string> = {
  kin: '同类更易加入',
  lookout: '预警距离增加',
  power: '可冲破障碍',
  swift: '冲刺消耗降低',
  guard: '抵御更多伤害',
  scout: '发现远处补给',
  guide: '穿越险境更快',
  hunter: '追击落单者',
  ambush: '在险境发起突袭',
}
export const modes = [
  { id: 'journey', name: '远征', length: 1870, time: '5–8 分钟', help: '完整旅程，沿途四次成长', cost: 1 },
  { id: 'quick', name: '短途', length: 1010, time: '约 3 分钟', help: '精简路线，两次成长', cost: 0.9 },
  { id: 'wild', name: '荒野', length: 3020, time: '8–12 分钟', help: '资源稀缺，掠食者更敏锐', cost: 1.3 },
] as const
export type ModeId = (typeof modes)[number]['id']
export const modeOf = (id: ModeId) => modes.find((m) => m.id === id) ?? modes[0]
