import { clamp } from '../../src/core/math'
import { EDGE } from '../../src/core/routes'
import type { Run } from '../../src/core/run'
import type { Paint } from './heirs'

const gold = '#ffcf78',
  leaf = '#9ce3c4',
  pearl = '#fff3d9',
  alarm = '#ff9877'
const dark = '#251b18ed',
  tint = '#ebcca2'
const stickX = 75
const stickY = (bottom: number) => bottom - 68
const cooldown = (seconds: number) => (Math.ceil(seconds * 10) / 10).toFixed(1) + 's'

// The lower left pad responds immediately to an off-centre press. A drag
// anywhere else can steer too, without obscuring the player in the arena.
export class Steering {
  id = -1
  x = 0
  z = 0
  private startX = 0
  private startY = 0
  private arena = false
  clear() {
    this.id = -1
    this.x = this.z = 0
  }
  press(id: number, x: number, y: number, bottom: number, arena: boolean) {
    this.id = id
    this.arena = arena
    const pad = arena && Math.hypot(x - stickX, y - stickY(bottom)) < 67
    this.startX = pad ? stickX : x
    this.startY = pad ? stickY(bottom) : y
    this.move(x, y)
  }
  move(x: number, y: number) {
    const dx = x - this.startX
    if (!this.arena) {
      this.x = clamp(dx / 43, -1, 1)
      this.startX = x - this.x * 43
      return
    }
    const dz = this.startY - y
    const d = Math.hypot(dx, dz)
    const strength = clamp((d - 5) / 32, 0, 1) / Math.max(d, 1)
    this.x = Math.round(dx * strength * 100) / 100
    this.z = Math.round(dz * strength * 100) / 100
    if (d > 49) {
      this.startX = x - (49 * dx) / d
      this.startY = y + (49 * dz) / d
    }
  }
}

function ring(ui: Paint, x: number, y: number, radius: number, fill: string, color: string, progress = 1) {
  const c = ui.c
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  c.beginPath()
  c.arc(x, y, radius, -Math.PI / 2, Math.PI * (2 * progress - 0.5))
  c.lineWidth = progress < 1 ? 3 : 1.5
  c.strokeStyle = color
  c.stroke()
}

export function arenaHUD(ui: Paint, r: Run, top: number, bottom: number, input: Steering, jump: () => void) {
  const a = r.action!,
    arena = a.arena!
  const { label, box, hit, c } = ui
  const defend = arena.kind === 'defend'
  const color = defend ? gold : leaf
  const critical = arena.time < 4
  const seconds = Math.max(0, arena.time)
  const title = defend ? (r.foal ? '护崽拦截' : '守护同伴') : '限时采集'
  box(12, top, 306, 63, dark, 14, '#ffebbc40')
  label(title, 25, top + 21, 18, color, true, 'left')
  label(arena.score + ' / ' + arena.goal, 187, top + 21, 17, pearl, true, 'right')
  label(seconds.toFixed(1) + ' 秒', 304, top + 21, 17, critical ? alarm : pearl, true, 'right')
  for (let i = 0; i < arena.goal; i++) {
    const w = 174 / arena.goal
    box(25 + i * w, top + 42, w - 5, 6, i < arena.score ? color : '#ffffff32', 3)
  }
  box(215, top + 42, 89, 6, '#ffffff30', 3)
  box(215, top + 42, Math.max(4, 89 * clamp(seconds / arena.duration, 0, 1)), 6, critical ? alarm : gold, 3)
  const y = stickY(bottom)
  const msg =
    a.flash > 0 && a.feedback
      ? feedback(r)
      : defend
        ? arena.foe
          ? '挡在' + (r.foal ? r.foalName : '同伴') + '前面，冲撞猎手'
          : '注意四周，准备拦截'
        : '倒计时结束前收集 ' + arena.goal + ' 份补给'
  box(42, bottom - 162, 306, 32, dark, 11)
  label(msg, 195, bottom - 146, 14, a.flash > 0 ? (a.good ? leaf : alarm) : pearl, true)
  ring(ui, stickX, y, 50, '#211817b8', '#ffe8bcaa')
  for (let i = 0; i < 4; i++) {
    c.save()
    c.translate(stickX, y)
    c.rotate((i * Math.PI) / 2)
    c.beginPath()
    c.moveTo(-6, -36)
    c.lineTo(0, -42)
    c.lineTo(6, -36)
    c.strokeStyle = '#ffe7b9'
    c.lineWidth = 2
    c.stroke()
    c.restore()
  }
  ring(ui, stickX + input.x * 30, y - input.z * 30, 21, '#ffd58cee', pearl)
  box(138, y - 31, 107, 62, dark, 14)
  label('拖动摇杆', 191, y - 12, 14, pearl, true)
  label('松手自动瞄准', 191, y + 12, 12, tint)
  const ready = a.cooldown <= 0
  ring(
    ui,
    308,
    y,
    45,
    ready ? color : dark,
    ready ? pearl : color,
    ready ? 1 : clamp(1 - a.cooldown / 1.25, 0, 1)
  )
  label(ready ? '冲撞' : cooldown(a.cooldown), 308, y, 20, ready ? '#362319' : pearl, true)
  hit(254, y - 53, 108, 106, jump)
}

function timing(run: Run) {
  const a = run.action!
  return (
    !!a.barrier &&
    a.barrier.s - run.s <= run.v * 0.92 &&
    a.barrier.s - run.s > run.v * 0.1 &&
    !a.jump &&
    a.cooldown <= 0
  )
}

function feedback(run: Run) {
  const a = run.action!
  return a.feedback + (a.good && a.combo > 1 ? '  ·  ' + a.combo + ' 连击' : '')
}

export function jumpKey(ui: Paint, r: Run, y: number, jump: () => void) {
  const { box, label, hit } = ui
  const a = r.action!,
    now = timing(r),
    ready = a.cooldown <= 0
  const bg = now ? leaf : ready ? gold : dark
  box(304, y - 2, 73, 56, bg, 14, now ? '#f5ffde' : '#ffdb9caa')
  label(ready ? '跳跃' : cooldown(a.cooldown), 340.5, y + 25, 18, ready ? '#362319' : tint, true)
  if (!ready) box(312, y + 43, Math.max(3, 57 * (1 - a.cooldown / 1.25)), 3, gold, 1.5)
  hit(300, y - 5, 85, 62, jump)
}

// This panel replaces the ordinary tip only while a timed action is live.
export function chase(ui: Paint, r: Run, y: number) {
  const { box, label } = ui
  const a = r.action!
  const { rush, barrier } = a
  if (!rush && !barrier && (!a.feedback || a.flash <= 0)) return false
  const passed = (rush && rush.time <= 0) || (barrier && barrier.s < r.s)
  if ((!rush && !barrier) || (passed && a.flash > 0)) {
    box(44, y, 302, 34, dark, 11)
    label(feedback(r) + (r.stray ? '  ·  呼唤接回同伴' : ''), 195, y + 17, 14, a.good ? leaf : alarm, true)
    return true
  }
  box(22, y, 346, 68, dark, 13, '#ffebbc44')
  if (rush) {
    const safe = Math.abs(r.x - rush.x) >= rush.radius
    const rightOpen = rush.x + rush.radius < EDGE
    const toward =
      rightOpen && (rush.x - rush.radius < -EDGE || r.x > rush.x || (r.x === rush.x && r.x <= 0))
        ? '向右躲 →'
        : '← 向左躲'
    label('躲避扑击  ' + rush.wave + ' / ' + rush.total, 36, y + 19, 15, gold, true, 'left')
    label(safe ? '已避开' : toward, 216, y + 19, 14, safe ? leaf : alarm, true)
    label(Math.max(0, rush.time).toFixed(1) + ' 秒', 354, y + 19, 14, pearl, true, 'right')
    const position = (x: number) => 195 + clamp(x / EDGE, -1, 1) * 155
    box(40, y + 40, 310, 9, '#fff1d532', 4)
    const left = position(rush.x - rush.radius),
      right = position(rush.x + rush.radius)
    box(left, y + 38, Math.max(5, right - left), 13, '#b74b37', 4)
    box(position(r.x) - 6, y + 35, 12, 19, safe ? leaf : pearl, 6)
    box(40, y + 58, Math.max(3, (310 * rush.time) / rush.duration), 2, alarm, 1)
  } else if (barrier) {
    const d = clamp(barrier.s - r.s, 0, 25)
    const window = clamp((r.v * 0.92) / 25, 0, 1)
    const now = timing(r)
    label(barrier.name + '  ·  ' + Math.ceil(d) + ' m', 36, y + 20, 15, gold, true, 'left')
    label(
      a.jump ? '腾空中' : now ? '现在跳跃！' : '进入绿区时跳跃',
      354,
      y + 20,
      15,
      now ? leaf : pearl,
      true,
      'right'
    )
    box(40, y + 44, 310, 7, '#fff1d533', 3)
    box(350 - 310 * window, y + 44, Math.max(3, 310 * window), 7, '#78c6a4', 3)
    box(344 - (d * 310) / 25, y + 38, 12, 19, pearl, 6)
  }
  return true
}

export function help(ui: Paint, top: number, bottom: number) {
  const { box, label } = ui
  const guide = [
    ['急速奔逃', '左右拖动，移出红色扑击区。', '白点是领队，变绿后保持方向。'],
    ['跳过障碍', '看准进度条，白点进入绿区后点「跳跃」。', '每次按下只跳一次，落地后留意冷却。'],
    ['护崽拦截', '用左侧摇杆移动到幼崽和猎手之间。', '点「冲撞」击退猎手，松开摇杆可自动瞄准。'],
    ['限时采集', '拖动摇杆追向补给，碰到就能收集。', '点「冲撞」加速，倒计时结束前达成目标。'],
    ['同行与救援', '按住聚拢抵御攻击，按住冲刺加速。', '呼唤接回同伴，安抚幼崽恢复体力。'],
  ]
  const row = Math.min(111, (bottom - top - 63) / guide.length)
  guide.forEach(([title, one, two], i) => {
    const y = top + 59 + i * row
    box(20, y, 350, row - 8, dark, 12, '#f7c47644')
    label('0' + (i + 1), 36, y + row * 0.2, 13, leaf, true, 'left')
    label(title, 66, y + row * 0.2, 16, gold, true, 'left')
    label(one, 36, y + row * 0.48, 14, pearl, false, 'left')
    label(two, 36, y + row * 0.72, 13, tint, false, 'left')
  })
}
