import type { Profile } from '../platform/save'
export const styles = [
  { id: 'dawn', name: '晨光', color: '#ffdf70', cost: 0, desc: '领队的金色足迹' },
  { id: 'aqua', name: '潮汐', color: '#55f2ff', cost: 18, desc: '青蓝色光环与足迹' },
  { id: 'rose', name: '晚霞', color: '#fa83ac', cost: 26, desc: '玫瑰色光环与足迹' },
  { id: 'mist', name: '月华', color: '#dac6ff', cost: 32, desc: '淡紫色光环与足迹' },
]
export const objects = [
  { id: 'flowers', name: '野花丛', color: '#f19d71', cost: 10, desc: '家园的岩石旁开满野花' },
  { id: 'spring', name: '小水塘', color: '#4cbdcb', cost: 16, desc: '给栖息地添一片水景' },
  { id: 'tree', name: '守望树', color: '#99b967', cost: 24, desc: '在家园种下高大的树' },
]
export const shop = [...styles, ...objects]
export function redeem(p: Profile, id: string) {
  const item = shop.find((i) => i.id === id)
  if (!item) return false
  if (!p.owned.includes(id)) {
    if (p.amber < item.cost) return false
    p.amber -= item.cost
    p.owned.push(id)
  }
  if (styles.includes(item)) p.skin = id
  else if (p.decor.includes(id)) p.decor = p.decor.filter((k) => k !== id)
  else p.decor.push(id)
  return true
}
export const badges = [
  ['first', '初见雨季', '首次抵达栖息地', 'sun'],
  ['family', '不离不弃', '接回幼崽并带它抵达', 'heart'],
  ['hundred', '百兽同行', '让 100 只以上的动物抵达', 'herd'],
  ['wild', '荒野足迹', '完成荒野难度', 'wind'],
  ['world', '五境行者', '完成五个世界的迁徙', 'mountain'],
  ['all', '自然观察家', '在途中遇见全部物种', 'eye'],
]
