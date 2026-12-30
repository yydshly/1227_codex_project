import { daily, dayAt, isDay, routeCode, objective, BONUS, type Trial } from '../../src/core/challenge'
import { marker, alertText } from '../../src/core/signals'
import * as T from 'three'
import { Panorama } from '../../src/view/panorama'
import { idle, type RecordRun } from '../../src/core/model'
import { Journey, CHECKPOINT } from '../../src/core/checkpoint'
import { type Run, STEP, isDanger } from '../../src/core/run'
import { worlds, starters, realm, species } from '../../src/data'
import { modes, roles } from '../../src/data/types'
import { styles, redeem } from '../../src/data/rewards'
import { clamp, clock } from '../../src/core/math'
import { collect } from '../../src/platform/save'
import { household } from '../../src/core/family'
import { inheritance, type Story, type Chronicle } from '../../src/core/story'
import { familyHUD, familyTimeline, keepsake, kinPanel, outcome, pair } from './heirs'
import { scene, status, subtitle, summary, journal, memory } from './chronicle'
import { Steering, arenaHUD, chase, help, jumpKey } from './chase'
import { MiniAudio } from './audio'
import { canvasForRenderer, profile, persist, RewardedOption, type MiniHost } from './host'
declare const __UNIT__: string
declare const __TARGET__: string
declare const wx: MiniHost
declare const tt: MiniHost
type Page =
  | 'title'
  | 'daily'
  | 'leaders'
  | 'game'
  | 'pause'
  | 'help'
  | 'choice'
  | 'story'
  | 'journal'
  | 'arrival'
  | 'end'
  | 'habitat'
  | 'family'
  | 'atlas'
  | 'book'
type Button = { x: number; y: number; w: number; h: number; press: () => void; hold: string }
const ivory = '#fff1ce',
  gold = '#ffce74',
  dark = '#251c1afb',
  ink = '#3c2517',
  glass = 'rgba(36,27,25,0.87)'
const NONE = () => {}
const W = 390
function launch(api: MiniHost) {
  const p = profile(api),
    renderer = new T.WebGLRenderer(canvasForRenderer(api))
  const ui = api.createCanvas(),
    c = ui.getContext('2d')!
  const texture = new T.CanvasTexture(ui)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  texture.magFilter = T.LinearFilter
  texture.colorSpace = T.SRGBColorSpace
  const layer = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  cam.position.z = 1
  const plane = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false })
  )
  layer.add(plane)
  const audio = new MiniAudio(api, p)
  let brush = 'serif'
  try {
    brush = api.loadFont?.('brush.ttf') || brush
  } catch {}
  let width = 390,
    height = 844,
    H = 844,
    top = 48,
    bottom = 18
  let page: Page = 'title',
    idx = worlds.indexOf(realm(p.world))
  let journey: Journey | undefined
  let w = worlds[idx],
    result: RecordRun | undefined,
    view: Panorama | undefined,
    r: Run | undefined
  const covers = new Map<string, HTMLImageElement>(),
    keys = new Map<number, string>(),
    stick = new Steering()
  let panels: Button[] = [],
    paused = false,
    pendingJump = false,
    time = 0,
    acc = 0,
    notified = '',
    endNotice = 0,
    dirty = true,
    bonus = false
  let lastHud = 0,
    arrivalAt = 0,
    storySeconds = 0,
    journalPage = 0,
    returnTo: Page = 'book',
    reading: Story | Chronicle | undefined,
    familyPage = 0,
    atlasPage = 0
  const ad = new RewardedOption(api, __UNIT__, () => info('广告暂不可用'))
  function info(s: string) {
    notified = s
    // Start counting on the first painted frame. Shader compilation during
    // checkpoint restore can take longer than the entire toast lifetime.
    endNotice = 0
    dirty = true
  }
  function save() {
    if (!persist(api, p)) info('存储空间不足，进度未保存')
  }
  function stash(clear = false) {
    try {
      api.setStorageSync(CHECKPOINT, clear ? '' : journey?.snapshot() || '')
    } catch {
      if (!clear) info('未能保存中断进度')
    }
  }
  function resize() {
    const device = api.getWindowInfo?.() || api.getSystemInfoSync()
    width = device.windowWidth
    height = device.windowHeight
    const dpr = clamp(device.pixelRatio || 1, 1, 1.65)
    H = Math.round((W * height) / width)
    let notch = device.safeArea?.top || 0
    try {
      notch = Math.max(notch, api.getMenuButtonBoundingClientRect?.()?.bottom || 0)
    } catch {}
    top = Math.max(42, (notch * W) / width + 9)
    bottom = Math.max(12, ((height - (device.safeArea?.bottom ?? height)) * W) / width + 6)
    const ratio = Math.min(2, Math.max(1, (width * dpr) / W))
    ui.width = W * ratio
    ui.height = H * ratio
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (view) view.resize(W, H, ratio)
    else {
      renderer.setPixelRatio(ratio)
      renderer.setSize(W, H, false)
    }
    texture.needsUpdate = true
    dirty = true
  }
  function label(
    t: string,
    x: number,
    y: number,
    size = 14,
    col = ivory,
    bold = false,
    align: CanvasTextAlign = 'center',
    font = 'sans-serif'
  ) {
    c.fillStyle = col
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = (bold ? 'bold ' : '') + size + 'px ' + font
    c.fillText(t, x, y)
  }
  function box(x: number, y: number, w: number, h: number, fill = glass, rad = 11, stroke = '') {
    c.beginPath()
    c.moveTo(x + rad, y)
    c.arcTo(x + w, y, x + w, y + h, rad)
    c.arcTo(x + w, y + h, x, y + h, rad)
    c.arcTo(x, y + h, x, y, rad)
    c.arcTo(x, y, x + w, y, rad)
    c.closePath()
    c.fillStyle = fill
    c.fill()
    if (stroke) {
      c.lineWidth = 1.2
      c.strokeStyle = stroke
      c.stroke()
    }
  }
  function button(
    t: string,
    x: number,
    y: number,
    w: number,
    h: number,
    press: () => void,
    primary = false,
    hold = ''
  ) {
    const on = primary || [...keys.values()].includes(hold)
    box(x, y, w, h, on ? gold : glass, Math.min(h * 0.35, 12), on ? '#ffe7b6' : '#fff0bd61')
    label(t, x + w * 0.5, y + h * 0.51, h > 50 ? 18 : 14, on ? ink : ivory, true)
    panels.push({ x, y, w, h, press, hold })
  }
  function releaseControls() {
    keys.clear()
    stick.clear()
    pendingJump = false
  }
  function jump() {
    if (page === 'game' && r?.action && !paused) pendingJump = true
  }
  function go(k: Page) {
    releaseControls()
    time = 0
    page = k
    dirty = true
    panels = []
    if (k === 'pause' || k === 'choice' || k === 'story') stash()
    if (k === 'pause' || k === 'choice') audio.suspend()
    if (k === 'title') {
      reading = undefined
      if (journey) stash(true)
      journey = undefined
      r = undefined
      view?.dispose()
      view = undefined
      save()
    }
  }
  function decision(): Page {
    return r?.state === 'choosing' ? (r.story?.pending ? 'story' : 'choice') : 'game'
  }
  function read(story: Story | Chronicle) {
    reading = story
    journalPage = 0
    returnTo = page
    go('journal')
  }
  function decide(index: number) {
    if (page !== 'story' || !journey?.decide(index)) return
    storySeconds = 0
    stash()
    go(decision())
  }
  function world(delta: number) {
    idx = (idx + delta + worlds.length) % worlds.length
    w = worlds[idx]
    p.world = w.id
    atlasPage = 0
    save()
    dirty = true
  }
  function cover() {
    if (!covers.has(w.id)) {
      const picture = api.createImage()
      picture.onload = () => {
        dirty = true
      }
      picture.src = 'art/' + w.id + '.jpg'
      covers.set(w.id, picture)
    }
    const pic = covers.get(w.id)!
    c.fillStyle = ink
    c.fillRect(0, 0, W, H)
    if (pic.width && pic.height) {
      const scale = Math.max(W / pic.width, H / pic.height)
      const sw = W / scale,
        sh = H / scale
      c.drawImage(pic, (pic.width - sw) * 0.56, (pic.height - sh) * 0.5, sw, sh, 0, 0, W, H)
    }
    const shade = c.createLinearGradient(0, 0, 0, H)
    shade.addColorStop(0, 'rgba(19,16,23,.56)')
    shade.addColorStop(0.42, 'rgba(19,16,23,0)')
    shade.addColorStop(1, 'rgba(19,16,23,.97)')
    c.fillStyle = shade
    c.fillRect(0, 0, W, H)
  }
  function navigation(y: number) {
    button('‹', 24, y, 46, 46, () => world(-1))
    label(w.title, 195, y + 22, 21, ivory, true)
    button('›', 320, y, 46, 46, () => world(1))
  }
  const lead = () => p.lead[w.id] || w.animals[0].id
  const familyUI = {
    c,
    label,
    box,
    hit: (x: number, y: number, w: number, h: number, press: () => void) => {
      panels.push({ x, y, w, h, press, hold: '' })
    },
  }
  function comfort() {
    if (!r || !journey || page !== 'game') return
    if (r.careBlock) {
      info(r.careBlock)
      return
    }
    const before = r.energy
    if (!journey.comfort()) return
    const recovered = Math.round(r.energy - before)
    info(r.foalName + '依偎在你身边  ·  ' + (recovered ? '体力 +' + recovered : '亲密 ' + r.bond))
    stash()
  }
  function start(seed?: number, fixed?: Trial) {
    if (fixed) {
      w = realm(fixed.world)
      idx = worlds.indexOf(w)
      p.world = w.id
      p.mode = fixed.mode
      p.lead[w.id] = fixed.starter
    }
    view?.dispose()
    const family = household(p, w.id, lead())
    journey = new Journey(
      fixed
        ? { ...fixed, lineage: 1, action: true }
        : {
            world: w.id,
            action: true,
            starter: lead(),
            mode: p.mode,
            family,
            history: inheritance(p, w.id, lead()),
            lineage: family.generation,
            seed: seed ?? Math.floor(100000 + Math.random() * 900000),
            memory: p.best[w.id]?.mode === p.mode ? p.best[w.id]?.trail : undefined,
            legacy: p.offspring[w.id],
            trait: w.id === 'ancient' ? p.gene : undefined,
          }
    )
    r = journey.r
    view = new Panorama(renderer, r, p)
    resize()
    acc = 0
    lastHud = 0
    result = undefined
    arrivalAt = 0
    storySeconds = 0
    bonus = false
    save()
    go('game')
  }
  function retry(rec: RecordRun) {
    w = realm(rec.world)
    idx = worlds.indexOf(w)
    p.world = w.id
    p.mode = rec.mode
    p.lead[w.id] = rec.starter
    if (rec.challenge)
      start(rec.seed, {
        world: w.id,
        mode: p.mode,
        starter: rec.starter,
        seed: rec.seed,
        challenge: rec.challenge === dayAt() ? rec.challenge : 'shared',
      })
    else start(rec.seed)
  }
  function finish() {
    if (!r || page === 'end') return
    result ??= r.result()
    collect(p, result)
    save()
    stash(true)
    go('end')
  }
  function idlePage() {
    const y = H - bottom,
      content = y - top
    if (page === 'title') {
      label('野渡', 26, top + 78, 104, ivory, false, 'left', brush)
      label('W I L D B O U N D', 43, top + 151, 17, gold, true, 'left', 'serif')
      button(p.muted ? '静音' : '声音', 301, top, 66, 38, () => {
        p.muted = !p.muted
        audio.frame(page, r)
        save()
      })
      button(p.narration ? '旁白开' : '旁白关', 218, top, 74, 38, () => {
        p.narration = !p.narration
        save()
      })
      button('每日同行', 274, top + 50, 93, 38, () => go('daily'))
      navigation(y - 217)
      label(pair(household(p, w.id, lead())), 195, y - 156, 12, gold, true)
      button('开始迁徙', 54, y - 142, 282, 57, () => go('leaders'), true)
      button('万物图鉴', 21, y - 59, 106, 45, () => go('atlas'))
      button('迁徙手记', 142, y - 59, 106, 45, () => go('book'))
      button('栖息地', 263, y - 59, 106, 45, () => go('habitat'))
      return
    }
    c.fillStyle = 'rgba(24,18,19,.84)'
    c.fillRect(0, 0, W, H)
    if (page === 'help') {
      button('返回', 19, top, 58, 38, () => go(r ? 'pause' : 'leaders'))
      label('动作指南', 195, top + 19, 21, ivory, true)
      help(familyUI, top, y)
      return
    }
    if (page === 'journal' && reading) {
      button('返回', 19, top, 58, 38, () => go(returnTo))
      label('沿途故事', 195, top + 15, 20, ivory, true)
      const kin = p.records.find((rec) => rec.story === reading)?.kin || r?.family
      if (kin) label(pair(kin), 195, top + 40, 12, gold)
      journal(familyUI, reading, top, y, journalPage, (next) => {
        journalPage = next
      })
      return
    }
    if (page === 'daily') {
      const run = daily(),
        today = realm(run.world),
        score = p.challenges.find((d) => d.day === run.challenge)
      button('返回', 19, top, 58, 38, () => go('title'))
      label('每日同行', 195, top + 20, 22, gold, true)
      label(run.challenge, 195, top + content * 0.194, 17, gold, true)
      label(today.title, 195, top + content * 0.303, 30, ivory, true)
      label(species[run.starter].name + '领队  ·  短途', 195, top + content * 0.39, 17)
      label(objective(run.seed), 195, top + content * 0.515, 17, gold, true)
      label(score?.earned ? '已领取挑战奖励' : '首次达标奖励 ' + BONUS + ' 琥珀', 195, top + content * 0.582)
      label(
        score ? '本机最高 ' + score.score + ' 分' : '固定领队 · 不带入后代与进化特性',
        195,
        top + content * 0.68
      )
      button('开始今日挑战', 42, y - 104, 306, 54, () => start(run.seed, run), true)
      return
    }
    if (page === 'end' && result) {
      const res = result
      const room = content - (!bonus && ad.available ? 183 : 123)
      const stats = [
        ['抵达', res.survived],
        ['救援', res.rescues],
        ['得分', res.score],
      ]
      label(res.win ? '抵达' + w.home : '旅途止步于此', 195, top + room * 0.092, 27, ivory, true)
      label(
        w.title + ' · ' + Math.floor(res.distance) + ' m · ' + clock(res.duration),
        195,
        top + room * 0.18,
        16,
        gold
      )
      stats.forEach(([k, v], i) => {
        label(String(v), 85 + i * 110, top + room * 0.284, 25, ivory, true)
        label(String(k), 85 + i * 110, top + room * 0.354, 13)
      })
      c.beginPath()
      c.strokeStyle = gold
      c.lineWidth = 2
      const detailed = !!res.story
      for (const pt of res.trail)
        c.lineTo(
          30 + (330 * pt.s) / res.length,
          top + room * (detailed ? 0.444 : 0.481) + pt.x * Math.min(2.62, room * (detailed ? 0.0031 : 0.0052))
        )
      c.stroke()
      if (res.story && res.kin) {
        kinPanel(familyUI, res.kin, top + room * 0.51, room * 0.145)
        summary(familyUI, res.story, top + room * 0.672, room * 0.145, () => read(res.story!))
      } else if (res.kin) kinPanel(familyUI, res.kin, top + room * 0.598, Math.max(55, room * 0.17))
      else {
        label(isDay(res.challenge) ? '每日同行' : '同行挑战', 195, top + room * 0.63, 17, gold, true)
        label(
          isDay(res.challenge) ? objective(res.seed) : '固定路线  ·  不计入家族传承',
          195,
          top + room * 0.713,
          13
        )
      }
      const encounters = '相遇 ' + res.seen.length + ' 种动物'
      label(
        '琥珀 +' +
          res.reward +
          (bonus ? '  ·  额外 +8' : '') +
          '   ' +
          (res.action
            ? '动作成功 ' + res.action.wins + ' 次  ·  最高 ' + res.action.best + ' 连击'
            : encounters),
        195,
        top + room * (detailed ? 0.88 : 0.851),
        res.action ? 13 : 15,
        gold
      )
      label(
        '路线码 ' +
          routeCode(res) +
          (res.bonus ? ' · 每日奖励已计入' : res.action ? '  ·  ' + encounters : ''),
        195,
        top + room * 0.955,
        12
      )
      if (!bonus && ad.available)
        button(
          '观看激励视频  ·  额外获得 8 琥珀',
          37,
          y - 173,
          316,
          45,
          () =>
            void ad.show(() => {
              if (result === res && !bonus) {
                p.amber += 8
                bonus = true
                save()
                dirty = true
              }
            })
        )
      button('重走此路', 32, y - 110, 156, 48, () => retry(res))
      button('返回家园', 201, y - 110, 156, 48, () => go('title'), true)
      return
    }
    const head = {
      leaders: '选择领队',
      habitat: '栖息地',
      family: '家族足迹',
      atlas: '万物图鉴',
      book: '迁徙手记',
    }[page as 'leaders']
    button('返回', 19, top, 58, 38, () => go(page === 'family' ? 'habitat' : 'title'))
    label(head, 195, top + 19, 21, ivory, true)
    if (page === 'leaders') {
      button('动作指南', 291, top, 80, 38, () => go('help'))
      navigation(top + 46)
      const family = household(p, w.id, lead())
      label(memory(inheritance(p, w.id, lead())), 195, top + 109, 14, gold, true)
      if (content > 613) label(keepsake(family), 195, top + 134, 12)
      const gap = Math.min(91, content * 0.125, (content * 0.761 - 146) / 4)
      starters(w).forEach((a, i) => {
        const sy = top + content * 0.239 + i * gap,
          on = lead() === a.id
        const home = household(p, w.id, a.id)
        box(22, sy, 346, gap - 9, on ? '#6a482a' : glass, 12, on ? gold : '#ffffff35')
        label(a.name, 39, sy + gap * 0.29, 18, on ? gold : ivory, true, 'left')
        label(roles[a.role], 133, sy + gap * 0.29, 12, gold, false, 'left')
        label(pair(home), 351, sy + gap * 0.29, 12, on ? gold : ivory, false, 'right')
        label(a.skill, 39, sy + gap * 0.66, 13, ivory, false, 'left')
        panels.push({
          x: 22,
          y: sy,
          w: 346,
          h: gap - 9,
          hold: '',
          press: () => {
            p.lead[w.id] = a.id
            dirty = true
          },
        })
      })
      modes.forEach((m, i) =>
        button(
          m.name,
          24 + i * 118,
          y - 135,
          107,
          39,
          () => {
            p.mode = m.id
            dirty = true
          },
          m.id === p.mode
        )
      )
      button('出发 · ' + modes.find((m) => m.id === p.mode)?.time, 25, y - 76, 340, 55, () => start(), true)
    } else if (page === 'habitat') {
      label(
        '共 ' + p.wins + ' 次抵达   ·   ' + p.born + ' 只幼崽    ·   琥珀 ' + p.amber,
        195,
        top + 77,
        15,
        gold
      )
      styles.forEach((m, i) => {
        const sy = top + 106 + i * 70
        label(m.name + '足迹', 38, sy + 22, 16, m.color, true, 'left')
        button(
          m.id === p.skin ? '已装备' : p.owned.includes(m.id) ? '装备' : m.cost + ' 琥珀',
          244,
          sy,
          111,
          45,
          () => {
            if (redeem(p, m.id)) save()
            else info('琥珀不足，继续迁徙收集吧')
          },
          p.skin === m.id
        )
      })
      const home = household(p, w.id, lead())
      const recent = p.ancestry.find((row) => row.starter === lead())
      const from = top + 382
      if (y - from > 132) {
        box(25, from, 340, Math.min(122, y - from - 75), '#543127bd', 12, '#f5bd6744')
        label(species[lead()].name + '  ·  ' + pair(home), 195, from + 23, 16, gold, true)
        label(keepsake(home), 195, from + 46, 13, ivory)
        if (y - from > 184)
          label(recent ? outcome(recent) : '家族的旅程，从第一次迁徙开始', 195, from + 85, 13, gold)
      }
      button(
        '家族足迹  ·  ' + p.ancestry.length + ' 段旅程',
        34,
        y - 61,
        322,
        46,
        () => {
          familyPage = 0
          go('family')
        },
        true
      )
    } else if (page === 'family') {
      const count = Math.max(1, Math.min(7, Math.floor((content - 126) / 88)))
      const total = Math.max(1, Math.ceil(p.ancestry.length / count))
      familyPage = clamp(familyPage, 0, total - 1)
      const homes = p.ancestry.slice(familyPage * count, (familyPage + 1) * count)
      if (homes.length)
        familyTimeline(familyUI, homes, top + 58, Math.min(102, (content - 126) / count), (id) => {
          const story = p.records.find((rec) => rec.id === id)?.story
          return story && (() => read(story))
        })
      else {
        label('和' + household(p, w.id, lead()).young + '一起出发', 195, top + content * 0.38, 21, gold, true)
        label('每段普通迁徙都会留下家族记录', 195, top + content * 0.466, 14)
        label('平安抵达的幼崽会长成下一代领队', 195, top + content * 0.526, 14)
      }
      if (familyPage > 0)
        button('上一页', 23, y - 56, 94, 44, () => {
          familyPage--
        })
      label(familyPage + 1 + ' / ' + total, 195, y - 34, 14, gold)
      if (familyPage + 1 < total)
        button('下一页', 273, y - 56, 94, 44, () => {
          familyPage++
        })
    } else if (page === 'atlas') {
      navigation(top + 58)
      const gap = Math.min(82, (content - 176) / 5)
      w.animals.slice(atlasPage * 5, atlasPage * 5 + 5).forEach((a, i) => {
        const sy = top + 122 + i * gap
        label(a.name + ' · ' + roles[a.role], 31, sy + 9, 17, ivory, true, 'left')
        label(p.discovered.includes(a.id) ? '已观察' : '待观察', 357, sy + 9, 13, gold, false, 'right')
        label(a.skill, 31, sy + 35, 13, ivory, false, 'left')
      })
      button(atlasPage ? '上一页' : '下一页', 110, y - 52, 170, 42, () => {
        atlasPage = atlasPage ? 0 : 1
        dirty = true
      })
    } else if (page === 'book') {
      if (!p.records.length) label('你的第一段旅程将记录在这里', 195, H * 0.46)
      p.records.slice(0, 7).forEach((rec, i) => {
        const sy = top + 64 + i * clamp((content - 71) / 7, 54, 88)
        box(21, sy, 348, 48, glass, 11, '#fff0bd55')
        label(
          realm(rec.world).title + '  ·  ' + Math.floor(rec.distance) + ' m   ' + rec.score + ' 分',
          36,
          sy + 15,
          14,
          ivory,
          true,
          'left'
        )
        const kind = rec.kin
          ? pair(rec.kin) + '   亲密 ' + rec.kin.bond
          : isDay(rec.challenge)
            ? '每日同行'
            : rec.challenge
              ? '同行挑战'
              : '迁徙记录'
        label(kind, 36, sy + 34, 12, gold, false, 'left')
        label('重走 ›', 352, sy + 24, 14, gold, true, 'right')
        if (rec.story) {
          label('故事', 272, sy + 24, 14, '#b7e5cd', true)
          familyUI.hit(21, sy, 279, 48, () => read(rec.story!))
        }
        familyUI.hit(21, sy, 348, 48, () => retry(rec))
      })
    }
  }
  function field(run: Run, stage: Panorama) {
    const y = H - bottom
    if (run.action?.arena) {
      arenaHUD(familyUI, run, top, y, stick, jump)
      button('暂停', 330, top, 50, 48, () => go('pause'))
      return
    }
    const story = run.story
    const close = stage.encounters?.close
    box(11, top, 161, 67)
    label('族群 ' + run.group.length + '  ·  护盾 ' + run.shield, 23, top + 17, 14, gold, true, 'left')
    label(
      w.resource + ' ' + Math.ceil(run.water) + '   体力 ' + Math.ceil(run.energy),
      23,
      top + 44,
      13,
      run.water < 25 ? '#ffb497' : ivory,
      false,
      'left'
    )
    box(181, top, 140, 67)
    label(w.stages[run.stage], 251, top + 17, 15, ivory, true)
    label(Math.round(run.s) + ' / ' + run.path.length + ' m', 251, top + 44, 14)
    button('暂停', 330, top, 50, 48, () => go('pause'))
    box(14, top + 74, 362, 5, glass, 2)
    box(14, top + 74, Math.max(1, 362 * run.progress), 5, gold, 1)
    const offset = story ? 28 : 0
    const timed = !close && run.action && chase(familyUI, run, top + 86)
    if (story && !timed) status(familyUI, run, top + 86)
    let note = alertText(run)
    if (!note && run.action && run.s < 18) note = species[run.action.hunter].name + '逼近 · 左右拖动躲开红区'
    if (!note && run.s < 72)
      note = run.s < 34 ? '左右拖动转向 · 自动前进' : run.planes ? '左侧升降切换高度' : w.help
    if (!note && run.fork)
      note = run.fork.safe < 0 ? '左侧补给 · 右侧招募与追击' : '左侧招募与追击 · 右侧补给'
    if (!note && run.storm)
      note = run.cover ? '庇护中 · ' + Math.ceil(run.cover) + 's' : w.storm + ' · 寻找' + w.shelter
    if (!note && isDay(run.config.challenge)) note = '每日同行 · ' + objective(run.config.seed)
    if (note && !close && !timed) {
      box(37, top + offset + 92, 316, 34, run.stray ? '#84291f' : glass)
      label(note, 195, top + offset + 109, 13, gold)
    }
    const labels: [number, number, number][] = []
    for (const it of run.active) {
      if (close) break
      const gap = it.s - run.s
      if (it.used || gap < 0 || gap > (isDanger(it) ? run.sight : run.supplySight)) continue
      const pt = stage.project(it.x, stage.itemY(it) + 2.56, it.s)
      if (pt.clip) continue
      const text = marker(run, it, true),
        half = clamp(9 + text.length * 6, 34, 74)
      const xc = clamp(pt.x, half + 5, W - half - 5)
      const floor = y - (story && story.captionTime > 0 ? 216 : 148)
      let yc = clamp(pt.y - 16, top + (timed ? 172 : offset + 146), floor)
      while (labels.some(([x, y, rad]) => Math.abs(x - xc) < half + rad + 4 && Math.abs(y - yc) < 27))
        yc += 29
      if (yc > floor || yc > pt.y + 82) continue
      labels.push([xc, yc, half])
      box(xc - half, yc - 12, 2 * half, 24, isDanger(it) ? '#923f2d' : glass, 7)
      label(text, xc, yc, 12)
    }
    if (run.planes) {
      button('升', 12, H * 0.41, 44, 47, NONE, false, 'up')
      button('降', 12, H * 0.41 + 76, 44, 47, NONE, false, 'down')
      box(12, H * 0.41 + 49, 44, 25, glass, 4)
      label(run.vertical > 0.45 ? '高层' : run.vertical < -0.45 ? '低层' : '中层', 34, H * 0.41 + 61, 12)
    }
    const sy = y - 70
    if (story) subtitle(familyUI, story, sy - 67, p.motion)
    familyHUD(familyUI, run, sy - 58, p.motion, comfort, () => {
      info(
        run.config.challenge
          ? '挑战中可以安抚，结果不计入家族'
          : pair(run.family) + '  ·  安抚 ' + run.care + ' 次'
      )
    })
    button('‹', 12, sy, 42, 52, NONE, false, 'left')
    button('›', 60, sy, 42, 52, NONE, false, 'right')
    button(
      run.cooldown ? Math.ceil(run.cooldown) + 's' : '呼唤',
      run.action ? 109 : 143,
      sy,
      run.action ? 56 : 72,
      52,
      () => journey?.call(),
      !!run.stray || (!!run.hunt && !run.cooldown)
    )
    button('聚拢', run.action ? 172 : 224, sy, run.action ? 57 : 72, 52, NONE, false, 'gather')
    button(
      run.exhausted ? '恢复中' : '冲刺',
      run.action ? 236 : 305,
      sy,
      run.action ? 60 : 72,
      52,
      NONE,
      !run.action,
      'sprint'
    )
    if (run.action) jumpKey(familyUI, run, sy, jump)
  }
  function stop(run: Run) {
    const y = (H - 386) * 0.5
    c.fillStyle = 'rgba(14,15,18,.55)'
    c.fillRect(0, 0, W, H)
    box(22, y, 346, 386, dark, 19, '#fff1ca77')
    if (page === 'pause') {
      label('旅途暂停', 195, y + 46, 22, gold, true)
      if (run.action) button('动作指南', 271, y + 27, 78, 38, () => go('help'))
      label(run.action?.arena ? run.action.title : w.help, 195, y + 97, 14)
      label(run.action?.arena ? run.action.tip : w.special, 195, y + 128, 14)
      label('聚拢抵御攻击 · 冲刺脱身 · 呼唤接回同伴', 195, y + 154, 14)
      label('安抚消耗 4 点' + w.resource + '，恢复 12 体力、增加 12 亲密', 195, y + 181, 12, gold)
      button('继续旅程', 54, y + 210, 282, 54, () => go(decision()), true)
      if (run.story) {
        button('沿途故事', 54, y + 284, 111, 49, () => read(run.story!))
        button('离开本局', 176, y + 284, 160, 49, () => go('title'))
      } else button('离开本局', 54, y + 284, 282, 49, () => go('title'))
    } else {
      label('选择成长', 195, y + 40, 22, gold, true)
      run.choices.forEach((id, i) => {
        const start = y + 79 + i * 95,
          [name, desc] = run.talents[id]
        const pick = () => {
          journey!.choose(id)
          stash()
          go('game')
        }
        box(44, start, 302, 81, '#533a2a', 12, '#e4be7c')
        label(name, 195, start + 23, 17, gold, true)
        label(desc, 195, start + 55, 12)
        panels.push({ x: 44, y: start, w: 302, h: 81, press: pick, hold: '' })
      })
    }
  }
  function paint() {
    c.clearRect(0, 0, W, H)
    panels = []
    if (page === 'game' && r && view) field(r, view)
    else if (page === 'story' && r?.story?.pending) {
      scene(familyUI, r, top, H - bottom, H, decide)
      button('暂停', 330, top, 50, 48, () => go('pause'))
    } else if (page === 'arrival' && r && view) {
      const tint = c.createLinearGradient(0, H * 0.74, 0, H)
      tint.addColorStop(0, 'rgba(39,21,13,0)')
      tint.addColorStop(1, 'rgba(39,21,13,.87)')
      c.fillStyle = tint
      c.fillRect(0, H * 0.74, W, H * 0.26)
      label(w.home, 195, H - bottom - 67, 32, ivory, false, 'center', brush)
      if (r.story?.line) subtitle(familyUI, r.story, H - bottom - 104, p.motion)
      const line = r.foal
        ? r.family.leader + '与' + r.foalName + '一起到家了'
        : r.group.length + ' 只动物平安到家'
      label(line, 195, H - bottom - 31, 15, gold, true)
    } else if ((page === 'pause' || page === 'choice') && r) stop(r)
    else {
      cover()
      idlePage()
    }
    if (notified && !endNotice) endNotice = Date.now() + 1900
    if (notified && Date.now() < endNotice && page !== 'story' && !(page === 'game' && r?.action?.arena)) {
      const ty = page === 'game' && r?.story?.captionTime ? top + 163 : H * 0.72
      box(44, ty, 302, 41, glass)
      label(notified, 195, ty + 20)
    } else notified = ''
    texture.needsUpdate = true
  }
  // Menus only render when changed. A restored device has an empty frame buffer,
  // so repaint even if the player has not touched the screen since the loss.
  const context = renderer.getContext()
  let graphicsLost = false
  function suspendGraphics() {
    if (graphicsLost) return
    graphicsLost = true
    audio.suspend()
    time = 0
    if (page === 'arrival') finish()
    if (page === 'game') go('pause')
    panels = []
  }
  function restoreGraphics() {
    graphicsLost = false
    time = 0
    lastHud = 0
    resize()
  }
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault?.()
    suspendGraphics()
  })
  renderer.domElement.addEventListener('webglcontextrestored', restoreGraphics)
  function frame(ms: number) {
    requestAnimationFrame(frame)
    if (paused) return
    const lost = context.isContextLost?.()
    if (lost) {
      suspendGraphics()
      return
    }
    if (graphicsLost) {
      if (lost !== false) return
      restoreGraphics()
    }
    ms = ms || Date.now()
    if (page === 'game' && r) {
      const cmd = idle()
      for (const val of keys.values()) {
        if (val === 'left') cmd.axis = -1
        if (val === 'right') cmd.axis = 1
        if (val === 'sprint' || val === 'gather') cmd[val] = true
        if (val === 'up') cmd.vertical = 1
        if (val === 'down') cmd.vertical = -1
      }
      cmd.axis = cmd.axis || stick.x
      if (r.action?.arena) cmd.vertical = stick.z
      if (time) acc += clamp((ms - time) * 0.001, 0, 0.2)
      time = ms
      while (acc >= STEP && r.state === 'running') {
        const arena = r.action?.arena
        // TouchStart and TouchEnd can both land between two animation frames.
        // The edge survives until exactly one fixed step has consumed it.
        cmd.jump = pendingJump
        pendingJump = false
        journey!.step(cmd)
        acc -= STEP
        if (arena !== r.action?.arena) {
          releaseControls()
          acc = 0
          dirty = true
          stash()
          break
        }
      }
      if (r.state === 'choosing') {
        storySeconds = 0
        go(decision())
      } else if (r.state === 'won') {
        // Capture the finish time once. Losing the app or the GL surface
        // during the welcome shot must still credit this run exactly once.
        result = r.result()
        arrivalAt = ms
        go('arrival')
      } else if (r.state === 'lost') finish()
      else if (journey!.due) stash()
    } else if (page === 'story') {
      if (time) storySeconds += clamp((ms - time) * 0.001, 0, 0.2)
      time = ms
    } else if (page === 'arrival' && view) {
      view.outro = Math.max(0, (ms - arrivalAt) * 0.001)
      if (view.outro >= 4.8) finish()
    } else if (!dirty && !notified) {
      audio.frame(page, r)
      return
    }
    audio.frame(page, r)
    const play =
      page === 'game' || page === 'pause' || page === 'choice' || page === 'arrival' || page === 'story'
    renderer.autoClear = true
    if (play && view) {
      view.storyCenter = clamp(0.5 - 106 / H, 0.305, 0.412)
      view.arenaTop = Math.max(0.18, (top + 72) / H)
      view.arenaBottom = Math.max(0.25, (bottom + 168) / H)
      view.frame(true, storySeconds)
    } else renderer.clear()
    if (dirty || (page !== 'story' && ms - lastHud >= 49) || notified) {
      paint()
      lastHud = ms
      dirty = false
    }
    renderer.autoClear = false
    renderer.render(layer, cam)
  }
  api.onTouchStart((e) => {
    audio.unlock()
    for (const t of e.changedTouches) {
      const x = (t.clientX * W) / width,
        y = (t.clientY * W) / width
      const hit = panels.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
      if (hit) {
        if (hit.hold) keys.set(t.identifier, hit.hold)
        else hit.press()
        dirty = true
      } else if (page === 'game' && stick.id < 0) {
        stick.press(t.identifier, x, y, H - bottom, !!r?.action?.arena)
        dirty = true
      }
    }
    audio.frame(page, r)
  })
  api.onTouchMove((e) => {
    for (const t of e.changedTouches)
      if (stick.id === t.identifier) {
        const x = (t.clientX * W) / width
        stick.move(x, (t.clientY * W) / width)
      }
  })
  const release: Parameters<MiniHost['onTouchEnd']>[0] = (e) => {
    for (const t of e.changedTouches) {
      if (stick.id === t.identifier) stick.clear()
      keys.delete(t.identifier)
    }
    dirty = true
  }
  api.onTouchEnd(release)
  api.onTouchCancel(release)
  api.onHide(() => {
    if (page === 'arrival') finish()
    if (page === 'game') go('pause')
    paused = true
    audio.suspend()
    save()
  })
  api.onShow(() => {
    paused = false
    dirty = true
    time = 0
    audio.frame(page, r)
  })
  api.onWindowResize?.(resize)
  try {
    const raw = api.getStorageSync(CHECKPOINT)
    if (typeof raw === 'string' && raw) {
      journey = Journey.resume(raw)
      r = journey.r
      w = r.world
      idx = worlds.indexOf(w)
      p.world = w.id
      p.lead[w.id] = r.config.starter
      p.mode = r.config.mode
      view = new Panorama(renderer, r, p)
      go(r.state === 'choosing' ? decision() : 'pause')
      info('已恢复上次中断的旅程')
    }
  } catch {
    info('无法恢复，已保留原有手记')
  }
  resize()
  requestAnimationFrame(frame)
}
const target = __TARGET__ === 'wx' ? wx : tt
try {
  launch(target)
} catch (e) {
  target.showModal?.({
    title: '未能启动野渡',
    content: '需要支持 WebGL 的设备，请检查图形环境。',
    showCancel: false,
  })
  throw e
}
