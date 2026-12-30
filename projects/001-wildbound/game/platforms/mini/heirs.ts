import { gifts, stateNames, type Ancestor, type Family } from '../../src/core/family'
import type { Run } from '../../src/core/run'
import { species } from '../../src/data'
import { clamp } from '../../src/core/math'

export type Paint = {
  c: CanvasRenderingContext2D
  box: (x: number, y: number, w: number, h: number, fill?: string, r?: number, stroke?: string) => void
  label: (
    t: string,
    x: number,
    y: number,
    size?: number,
    col?: string,
    bold?: boolean,
    align?: CanvasTextAlign
  ) => void
  hit: (x: number, y: number, w: number, h: number, press: () => void) => void
}

const pearl = '#fff1ce',
  gold = '#ffce74',
  petal = '#ffac94',
  dark = '#251a18e6',
  pine = '#a4eed4'

export function pair(f: Family) {
  return '第' + f.generation + '代  ·  ' + f.leader + '与' + f.young
}
export function keepsake(f: Family) {
  const [title, desc] = gifts[f.gift]
  return f.gift === 'none' ? '带幼崽平安抵达，下一程由它领队' : title + '  ·  ' + desc
}
export function outcome(row: Ancestor) {
  if (!row.foal) return '没能带回' + row.young + '，下次仍由' + row.leader + '领队'
  if (!row.passed) return row.leader + '和' + row.young + '会一起再出发'
  const base = row.young + '将带领第' + (row.generation + 1) + '代'
  return base + (row.nextGift === 'none' ? '' : '  ·  传承「' + gifts[row.nextGift][0] + '」')
}

function heart(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath()
  c.moveTo(x, y + r * 0.82)
  for (const k of [-1, 1]) {
    if (k === 1) c.moveTo(x, y + r * 0.82)
    c.bezierCurveTo(x + k * r * 0.39, y + r * 0.48, x + k * r, y + r * 0.11, x + k * r, y - r * 0.32)
    c.bezierCurveTo(x + k * r, y - r * 0.91, x + k * r * 0.34, y - r * 1.12, x, y - r * 0.52)
    c.lineTo(x, y + r * 0.82)
  }
  c.fillStyle = fill
  c.fill()
}

export function familyHUD(
  ui: Paint,
  run: Run,
  y: number,
  motion: boolean,
  comfort: () => void,
  detail: () => void
) {
  const { c, label, box, hit } = ui
  const state = run.bondState
  const active = state === 'close' || state === 'reunion',
    alarm = state === 'lost' || state === 'alarm'
  const color = alarm ? '#ff946a' : active ? pine : run.foal ? petal : '#d2b8a7'
  const pulsing = motion && active ? 1 + Math.sin(run.elapsed * 6.4) * 0.09 : 1
  box(12, y, 203, 48, dark, 12, active ? '#a4eed486' : '#fff0bd55')
  heart(c, 33, y + 20, pulsing * 10, color)
  label(run.foalName, 54, y + 17, 15, pearl, true, 'left')
  label(stateNames[state], 94, y + 17, 12, color, true, 'left')
  label('亲密 ' + run.bond, 199, y + 17, 12, pearl, false, 'right')
  box(28, y + 33, 171, 4, '#fff1ce33', 2)
  box(28, y + 33, Math.max(3, 171 * clamp(run.bond * 0.01, 0, 1)), 4, color, 1.5)
  hit(12, y, 203, 48, detail)
  const ready = !run.careBlock
  box(224, y, 153, 48, ready ? (alarm ? '#ffcb82' : '#623830ed') : dark, 12, ready ? gold : '#fff0bd50')
  const ink = ready ? (alarm ? '#45291d' : pearl) : '#d2b9aa'
  label('安抚', 244, y + 24, 16, ink, true, 'left')
  const status = ready
    ? run.energyName + ' −4'
    : state === 'lost'
      ? '先接回'
      : !run.foal
        ? '已走失'
        : run.careCooldown > 0
          ? Math.ceil(run.careCooldown) + ' 秒'
          : '需补给'
  label(status, 360, y + 24, 13, ink, false, 'right')
  if (run.careCooldown > 0 && run.foal)
    box(239, y + 39, Math.max(1, 122 * clamp(1 - run.careCooldown / 24, 0, 1)), 2, petal, 1)
  hit(224, y, 153, 48, comfort)
}

export function kinPanel(ui: Paint, row: Ancestor, y: number, h: number) {
  const { box, label, c } = ui
  const color = row.passed ? gold : petal
  box(24, y, 342, h, '#5b392cbd', 12, '#f5bd6744')
  heart(c, 48, y + h * 0.35, 8, color)
  label(pair(row), 66, y + h * 0.33, 14, pearl, true, 'left')
  label('亲密 ' + row.bond, 349, y + h * 0.33, 13, color, true, 'right')
  label(outcome(row), 195, y + h * 0.71, 13, color)
}

export function familyTimeline(
  ui: Paint,
  records: Ancestor[],
  y: number,
  step: number,
  find: (id: string) => (() => void) | undefined
) {
  const { label, c, box } = ui
  if (records.length > 1) {
    c.beginPath()
    c.moveTo(41, y + step * 0.4)
    c.lineTo(41, y + step * (records.length - 0.6))
    c.strokeStyle = '#e8ac6e99'
    c.lineWidth = 1.4
    c.stroke()
  }
  records.forEach((row, i) => {
    const sy = y + i * step,
      color = row.passed ? gold : petal
    box(58, sy, 311, step - 8, '#422b24da', 11, '#fac89332')
    box(36, sy + step * 0.4 - 5, 10, 10, color, 5)
    label(species[row.starter].name + '  ·  ' + pair(row), 72, sy + step * 0.2, 14, pearl, true, 'left')
    const read = find(row.id)
    if (read) {
      label('故事 ›', 352, sy + step * 0.2, 12, pine, true, 'right')
      ui.hit(58, sy, 311, step - 8, read)
    }
    label(outcome(row), 72, sy + step * 0.46, 13, color, false, 'left')
    label(
      '亲密 ' +
        row.bond +
        '   安抚 ' +
        row.care +
        ' 次   安全穿越 ' +
        row.safeCrossings +
        ' 次' +
        (row.rescued ? '   曾接回' : ''),
      72,
      sy + step * 0.73,
      11,
      '#e7c796',
      false,
      'left'
    )
  })
}
