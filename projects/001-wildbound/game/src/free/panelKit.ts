import { icon } from '../ui/icons'
import type { SiteKind, Behavior, Lesson, Animal } from './model'
import { species } from '../data'

export const pointNames: Record<SiteKind, string> = {
  pond: '水潭',
  grass: '草甸',
  grove: '树荫',
  den: '巢址',
  salt: '盐地',
  rock: '岩台',
  well: '水井',
  ford: '浅滩',
}
export const pointColors: Record<SiteKind, string> = {
  pond: '#8adeec',
  well: '#9beaf4',
  grass: '#c1ea8d',
  grove: '#7cd9ae',
  den: '#ffcd82',
  salt: '#f2ddff',
  rock: '#ffbd93',
  ford: '#fff3c5',
}
export const pointSigns: Record<SiteKind, string> = {
  pond: 'M12 2Q9 7 6 11C2 17 7 22 12 22S22 17 18 11Q15 7 12 2ZM8 15q.1 3 3 3',
  grass: 'M4 18Q2 5 21 3Q20 20 8 20M3 22 15 10',
  grove: 'M12 21V12M8 21h8M9 12l3 3 4-5M8 15Q1 16 2 10Q2 6 6 6Q9 0 14 4Q19 3 19 8Q26 15 16 15',
  den: 'M2 18Q3 7 12 5Q21 6 22 18H2M8 18Q8 11 12 11T16 18',
  salt: 'M3 16 7 8 12 3 17 8 21 16 12 21ZM7 8h10M7 8l5 13 5-13',
  rock: 'M2 19 9 5 15 14 18 9 23 19ZM6 11l3 1 2-2',
  well: 'M4 11v8q8 5 16 0v-8M4 11q8-5 16 0-8 5-16 0M6 8V3h12v5M12 3v5',
  ford: 'M2 17Q5 14 8 17T14 17T21 17M3 11Q12 3 21 11M6 9v5M18 9v5',
}
const shapes: Record<string, string> = {
  ...pointSigns,
  meat: 'M7.4 13.8c-1.5-3.4 1.2-8 4.1-10 4.5-3 11.6 1.6 9.1 7.7-1.9 4.1-7.2 6.2-10.2 4.5L7 19q.6 3-2 3-2 0-2-2-3-.5-1-3 1-1 2.8-.4zM13 7q2-2 4 0',
  paw: 'M7.8 13.7c2.6-4.6 6.1-4.6 8.5 0 6 4.2 2.6 9.2-2.4 7.1q-2-1-4 0c-5.8 2-8.1-3-2.1-7.1ZM9 2a2 3 0 1 1-.1 0ZM15 2a2 3 0 1 1-.1 0ZM4 7a1.6 2.4 0 1 1-.1 0ZM20 7a1.6 2.4 0 1 1-.1 0Z',
  scent: 'M3 5q2 2 4 0m3 0q2 2 4 0m3 0q2 2 4 0M6 11q6-4 12 0l-6 6ZM12 17v2m-5 1q3 2 5-1 2 3 5 1',
  pin: 'M12 22 5.5 13.5A8 8 0 1 1 18.5 13.5ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  focus:
    'm8 3-4 0q-1 0-1 1v4M16 3h4q1 0 1 1v4M3 16v4q0 1 1 1h4M16 21h4q1 0 1-1v-4M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
  threat: 'M12 2 1 21H23ZM12 9v5M12 17v.2',
  campfire: 'M7 9q-4 6-1 10c4 5 12 3 14-3q1-4-3-8l-1 4q-3-8-7-10 3 6-2 11z',
  rain: 'M5 13q-5-2-2-6l4-1q3-6 9-1 6-1 6 5-1 4-5 3M8 12l-3 7m8-7-3 9m8-4-1 3',
  care: 'M3 16l4 4q2 2 6 0l9-5q-1-3-7 0l-6 1M3 13h5l5 1M12 11Q1 5 8 2q2-1 4 2 2-3 4-2 7 3-4 9Z',
  move: 'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
  trail: 'M3 9l9-6 9 6M5 14l7-5 7 5M7 19l5-4 5 4',
  forage: 'M4 20 20 4M12 4h8v8M4 12v8h8',
  observe: 'M1 12Q12-3 23 12 12 27 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  upload: 'M3 16v5h18v-5M12 16V3M6 9l6-6 6 6',
}
export function mark(key: string) {
  if (!shapes[key]) return icon(key === 'guard' ? 'shield' : key)
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${shapes[key]}"/></svg>`
}
export const behaviors: Record<Behavior, string> = {
  idle: '驻足',
  walk: '漫步',
  run: '奔跑',
  graze: '采食',
  drink: '饮水',
  rest: '休息',
  nuzzle: '依偎',
  watch: '警戒',
  flee: '逃离',
  stalk: '潜伏',
  warn: '示警',
  pounce: '扑击',
  stun: '眩晕',
  guard: '护卫',
  dig: '掘井',
  charge: '冲撞',
}
export const lore: Record<Lesson, [string, string]> = {
  water: ['drop', '减缓水分消耗'],
  courage: ['shield', '增强冲撞'],
  grass: ['leaf', '采食收获更多'],
}
export const safe = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const who = (a: Animal) => safe(a.name || species[a.kind].name)
export const command = (id: string, label: string, sign: string, cl = '', key = '') =>
  `<button class="f-button ${cl}" data-free="${id}">${mark(sign)}<span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`
export const roundButton = (id: string, label: string, sign: string, key = '') =>
  `<button class="f-circle" data-free="${id}" aria-label="${label}" title="${label + (key ? ' · ' + key : '')}">${mark(sign)}${key ? `<kbd>${key}</kbd>` : ''}</button>`
export type Portrait = (id: string) => string
