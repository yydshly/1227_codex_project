import { clamp } from '../../src/core/math'
import type { Run } from '../../src/core/run'
import { lessonNames, type Chronicle, type Legacy, type Story } from '../../src/core/story'
import { species } from '../../src/data'
import type { Paint } from './heirs'

const cream = '#fff3d8',
  gold = '#ffd48a',
  sage = '#b7e5cd'
const earth = '#251b18ed',
  umber = '#583522ed'
const muted = '#e8c7a4'
const width = 390

function lines(ui: Paint, text: string, size: number, max: number) {
  const c = ui.c
  c.font = size + 'px sans-serif'
  const out: string[] = []
  // Prefer a clause break near the middle over leaving one or two isolated
  // characters on the last line. Keep quoted names and skills intact.
  while (text) {
    const total = c.measureText(text).width
    if (total <= max) {
      out.push(text)
      break
    }
    const rows = Math.ceil(total / max)
    const target = total / rows
    let split = 1,
      cost = Infinity
    for (let n = 1; n < text.length; n++) {
      const head = text.slice(0, n),
        w = c.measureText(head).width
      if (w > max) break
      const penalty =
        Math.abs(w - target) -
        (/[，。！？]$/.test(head) ? size * 5 : 0) +
        (head.lastIndexOf('「') > head.lastIndexOf('」') ? max : 0) +
        (total - w > (rows - 1) * max || /[，。！？、；」”…]/.test(text[n]) ? max * 2 : 0)
      if (penalty < cost) {
        cost = penalty
        split = n
      }
    }
    out.push(text.slice(0, split))
    text = text.slice(split)
  }
  return out
}

function gradient(ui: Paint, y: number, end: number) {
  const { c } = ui
  const wash = c.createLinearGradient(0, y, 0, end)
  wash.addColorStop(0, 'rgba(25,15,13,0)')
  wash.addColorStop(0.38, 'rgba(25,15,13,.79)')
  wash.addColorStop(1, 'rgba(25,15,13,.94)')
  c.fillStyle = wash
  c.fillRect(0, y, width, end - y)
}

export function memory(home: Legacy) {
  const { mentor, chapter, marks } = home
  return (
    '第' +
    chapter +
    '程  ·  ' +
    (species[mentor.type]?.name ?? '长辈') +
    '「' +
    mentor.name +
    '」同行' +
    (marks.length ? '  ·  沿途旧迹 ' + marks.length : '')
  )
}

// This overlay leaves the centre of the moving close-up unobstructed.
// Neither decision is preselected. Both consequences are always in view.
export function scene(
  ui: Paint,
  run: Run,
  top: number,
  y: number,
  h: number,
  decide: (index: number) => void
) {
  const { box, label, hit } = ui
  const story = run.story!,
    event = story.pending!
  const compact = y - top < 605
  const bodySize = compact ? 14 : 15,
    step = compact ? 19 : 22
  const body = lines(ui, event.body, bodySize, 334)
  const costs = event.options.map((opt) => lines(ui, opt.cost, 13, 292))
  const card = (compact ? 58 : 69) + 17 * (Math.max(...costs.map((v) => v.length)) - 1)
  const first = y - card * 2 - 20
  const title = first - 24 - step * body.length - (compact ? 10 : 16)
  gradient(ui, title - 98, h)
  box(13, top, 303, 54, earth, 11, '#ffe0ac4d')
  label(
    story.mentor.name + (story.gone ? '  ·  已离去' : '  ·  信任 ' + story.mentor.trust),
    26,
    top + 16,
    14,
    gold,
    true,
    'left'
  )
  label(
    run.foalName + (run.foal ? '  ·  亲密 ' + run.bond : '  ·  走失'),
    302,
    top + 16,
    14,
    cream,
    true,
    'right'
  )
  label(
    run.world.resource +
      ' ' +
      Math.ceil(run.water) +
      '    体力 ' +
      Math.ceil(run.energy) +
      '    护盾 ' +
      run.shield +
      '    族群 ' +
      run.group.length,
    26,
    top + 38,
    12,
    muted,
    false,
    'left'
  )
  label(event.title, 27, title, compact ? 21 : 24, gold, true, 'left')
  label(
    '第' + (story.entries.filter((entry) => entry.choice).length + 1) + '幕  ·  ' + Math.floor(run.s) + ' m',
    363,
    title + 2,
    12,
    cream,
    false,
    'right'
  )
  body.forEach((text, i) =>
    label(text, 28, title + (compact ? 29 : 36) + step * i, bodySize, cream, false, 'left')
  )
  event.options.forEach((opt, i) => {
    const row = first + i * (card + 10)
    const tone = i ? sage : gold
    box(18, row, 354, card, i ? '#193732f5' : umber, 14, tone + '9c')
    box(32, row + 13, 3, card - 26, tone, 1.5)
    label(opt.title, 48, row + (compact ? 18 : 21), 17, tone, true, 'left')
    label('›', 351, row + card / 2 - 1, 24, tone)
    costs[i].forEach((text, n) =>
      label(text, 48, row + (compact ? 40 : 46) + 17 * n, 13, cream, false, 'left')
    )
    hit(18, row, 354, card, () => decide(i))
  })
}

export function subtitle(ui: Paint, story: Story, bottom: number, motion: boolean) {
  if (!story.caption || story.captionTime <= 0) return
  const { label, box, c } = ui
  const captions = lines(ui, story.caption, 14, 320)
  const h = 18 + 20 * captions.length
  c.save()
  if (motion) c.globalAlpha = Math.min(1, story.captionTime * 3)
  box(18, bottom - h, 354, h, '#1d1615e5', 10)
  box(30, bottom - h + 12, 2, h - 24, story.echoTime > 0 ? sage : gold, 1)
  captions.forEach((line, i) => label(line, 43, bottom - h + 19 + i * 20, 14, cream, false, 'left'))
  c.restore()
}

export function status(ui: Paint, run: Run, y: number) {
  const { label, box } = ui
  const { mentor, lesson, gone, ageName } = run.story!
  box(34, y, 322, 27, '#231914d6', 10)
  label(
    mentor.name + (gone ? '  ·  已离去' : '  ·  信任 ' + mentor.trust),
    47,
    y + 14,
    12,
    gold,
    true,
    'left'
  )
  label(
    run.foalName + '  ·  ' + (!run.foal ? '走失' : ageName + '  ·  ' + lessonNames[lesson]),
    343,
    y + 14,
    12,
    cream,
    false,
    'right'
  )
}

export function summary(ui: Paint, story: Chronicle, y: number, h: number, read: () => void) {
  const { box, label, hit } = ui
  box(24, y, 342, h, '#243834eb', 12, '#b5dec16e')
  label(
    story.mentor.name + '  ·  信任 ' + story.mentor.trust + '   /   ' + lessonNames[story.lesson],
    39,
    y + h * 0.32,
    14,
    sage,
    true,
    'left'
  )
  label('回看故事 ›', 351, y + h * 0.32, 13, gold, true, 'right')
  const ending = lines(ui, story.epilogue, 12, 312)
  if (ending.length === 2 && h >= 64) {
    ending.forEach((line, i) => label(line, 39, y + h * 0.56 + i * 16, 12, cream, false, 'left'))
  } else {
    const text = ending.length <= 1 ? story.epilogue : memory(story.next)
    label(text, 39, y + h * 0.72, 12, cream, false, 'left')
  }
  hit(24, y, 342, h, read)
}

// Journal pages are packed by measured line height, so the controls always
// remain clear on a short screen and a long entry is never truncated.
export function journal(
  ui: Paint,
  story: Story | Chronicle,
  top: number,
  y: number,
  page: number,
  change: (page: number) => void
) {
  const { label, box, hit } = ui
  const { mentor, lesson } = story
  const done = 'next' in story
  const history = done ? story.next : story.source
  const note = done ? story.epilogue : story.pending?.body || story.caption
  const text = lines(ui, note, 14, 313)
  const intro = top + 58
  const height = 91 + text.length * 20
  box(22, intro, 346, height, '#493124d9', 13, '#ffe0aa4a')
  label(
    (species[mentor.type]?.name ?? '长辈') + '「' + mentor.name + '」',
    38,
    intro + 24,
    17,
    gold,
    true,
    'left'
  )
  label('第' + mentor.years + '次迁徙  ·  信任 ' + mentor.trust, 350, intro + 24, 13, cream, false, 'right')
  text.forEach((v, i) => label(v, 38, intro + 55 + i * 20, 14, cream, false, 'left'))
  label('成长  ·  ' + lessonNames[lesson], 38, intro + height - 22, 13, sage, true, 'left')
  label(
    (done ? '下一程' : '本程') + '旧迹  ' + history.marks.length + ' 处',
    350,
    intro + height - 22,
    13,
    muted,
    false,
    'right'
  )
  const rows = story.entries.map((e) => ({
    meter: e.at + ' m',
    title: e.title,
    choice: e.choice ?? '',
    body: lines(ui, e.text, 13, 305),
    trace: undefined as number | undefined,
  }))
  for (const mark of history.marks) {
    const memory = { guide: '识途', guard: '护群', farewell: '告别', rest: '停留' }[mark.kind]
    rows.push({
      meter: Math.round(mark.at * 100) + '%',
      title: mark.name + '留下的旧迹',
      choice: memory,
      trace: mark.at,
      body: [
        '第' +
          mark.generation +
          '代  ·  ' +
          (mark.side < 0 ? '左侧' : '右侧') +
          '  ·  ' +
          (done ? '下一程再寻' : '沿途寻找'),
      ],
    })
  }
  const start = intro + height + 13
  const pages: (typeof rows)[] = [[]]
  const step = (row: (typeof rows)[number]) => (row.trace === undefined ? 53 : 68) + row.body.length * 18
  let left = y - 65 - start
  for (const row of rows) {
    if (step(row) > left && pages[pages.length - 1].length) {
      pages.push([])
      left = y - 65 - start
    }
    pages[pages.length - 1].push(row)
    left -= step(row)
  }
  page = clamp(page, 0, pages.length - 1)
  let sy = start
  for (const row of pages[page]) {
    const h = step(row)
    box(22, sy, 346, h - 8, '#281d19e8', 10, '#ffd08026')
    label(row.meter, 38, sy + 20, 12, muted, false, 'left')
    label(row.title, 98, sy + 20, 15, gold, true, 'left')
    if (row.choice) label(row.choice, 350, sy + 20, 13, sage, true, 'right')
    row.body.forEach((line, i) => label(line, 38, sy + 43 + 18 * i, 13, cream, false, 'left'))
    if (row.trace !== undefined) {
      box(38, sy + h - 24, 312, 3, '#fff1de42', 1.5)
      box(38, sy + h - 24, Math.max(3, 312 * row.trace), 3, sage, 1.5)
      box(34 + 312 * row.trace, sy + h - 27, 9, 9, gold, 4.5)
    }
    sy += h
  }
  if (!rows.length) label('旅程刚刚开始', 195, start + 48, 15, muted)
  if (pages.length > 1) {
    for (const n of [-1, 1]) {
      if (!pages[page + n]) continue
      const x = n < 0 ? 23 : 269
      box(x, y - 56, 98, 44, earth, 12, '#ffda9388')
      label(n < 0 ? '上一页' : '下一页', x + 49, y - 34, 14, gold, true)
      hit(x, y - 56, 98, 44, () => change(page + n))
    }
    label(page + 1 + ' / ' + pages.length, 195, y - 34, 14, muted)
  }
}
