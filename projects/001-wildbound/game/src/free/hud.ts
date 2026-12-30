import './hud.css'
import { duelPanel, renderDuel } from './encounterUi'
import { region } from './atlas'
import { nestPrompt } from './nest'
import { clamp } from '../core/math'
import { species } from '../data'
import { script, narration } from '../data/narration'
import {
  child,
  climates,
  dist,
  type Animal,
  type Point,
  formations,
  herd,
  type CameraState,
  type FreePanel,
  type Savanna,
} from './model'
import { MAX, recruit, visit } from './life'
import { learned } from './learning'
import type { FreeView } from './view'
import { FieldMap } from './panelMap'
import { behaviors, mark, roundButton, type Portrait } from './panelKit'
import { panel } from './panels'
import { Landmarks } from './panelMarkers'
import { onTrial, portrait, quest, tracking, homeName } from './prideUi'
import { trialReady } from './pride'
import { canChase, chaseHint } from './chase'
import { fieldReady, journeyInfo } from './generations'
import { familyActions } from './sagaUi'
import { away, canAssist, teamHint, workHint } from './prideWork'
import { wayfinder, route, followingRoute, showHunt, activeChallenge } from './ecoUi'
import { nearFord, fordPoint } from './crossing'
import { deltaCard, channel, drawDelta } from './deltaUi'
import { canSwim, choiceAt, choices, objective } from './delta'
import { eddy, banks, shore, gauge, names, nearby } from './river'
import { paceControl, encounterCard, RoadHUD } from './roadHud'
import { onSite } from './range'

// A nurse can feed from the den's stores even while the leader is choosing a
// new route. Never replace an actual danger or an active hunt with this hint.
function denCare(s: Savanna, cub?: Animal) {
  const l = s.pride,
    e = s.eco,
    p = s.animals[0]
  if (
    !e ||
    !cub ||
    !l?.atDen ||
    l.team?.role !== 'nurse' ||
    l.team.phase !== 'idle' ||
    l.trial ||
    l.raid ||
    l.meat ||
    l.sneak ||
    l.scent ||
    s.destination ||
    p.speed > 0 ||
    p.action === 'pounce' ||
    cub.action === 'pounce' ||
    s.road?.event ||
    e.rush ||
    e.enemy ||
    s.enemy ||
    e.chase ||
    e.outing >= 0 ||
    (e.saga && (e.saga.phase !== 'idle' || e.saga.mentor || e.saga.left)) ||
    s.water < 30 ||
    (s.alert && !s.alert.startsWith('猎物警觉')) ||
    !onSite(cub, s.sites[s.home], 1.8) ||
    (l.follow && dist(cub, p) > 8)
  )
    return
  const feeding = e.stock > 0 && l.shared < 3
  if (!feeding && (!l.shared || l.follow)) return
  const elder = s.animals.find((a) => a.role === 'elder' && a.hp > 0)
  if (!elder) return
  const ready = !!l.shared && !l.follow && !s.care
  const cue = l.follow
    ? cub.name + '已跟随'
    : !l.shared
      ? '第一餐后按 F 同行'
      : ready
        ? '按 F 带' + cub.name + '同行'
        : Math.ceil(s.care) + ' 秒后按 F 同行'
  return {
    title: feeding ? elder.name + '在照料' : cub.name + (l.shared === 3 ? '吃饱了' : '吃过了'),
    hint: '余粮 ' + e.stock + ' 份 · ' + cue,
    ready,
  }
}

const gauges = [
  ['hp', 'heart', '生命'],
  ['water', 'drop', '水分'],
  ['food', 'leaf', '饱食'],
  ['stamina', 'bolt', '体力'],
] as const
function expeditionLabel(prompt: string) {
  if (prompt.endsWith('登高')) return '登高'
  if (prompt.includes('防火带')) return '防火'
  if (prompt.includes('挖泉')) return '挖泉'
  if (prompt.includes('安抚')) return '安抚'
  if (prompt.includes('小象')) return prompt.startsWith('等') ? '等待' : '接近'
  if (prompt.includes('象群')) return '送回'
  if (prompt.includes('饮水')) return '饮水'
  if (prompt.includes('足迹')) return '辨认'
  return prompt.match(/^(集结|迁居|装水|埋下|灌溉)/)?.[0]
}
const act = (
  id: string,
  i: string,
  label: string,
  key: string
) => `<button type="button" data-free="${id}" class="f-action" title="${label} · ${key}" aria-label="${label}">
 ${mark(i)}<span data-label="${id}">${label}</span><kbd>${key}</kbd></button>`
function layout() {
  return `<div class="f-game">
 <canvas class="f-markers" aria-hidden="true"></canvas>
 <button class="f-health f-glass" data-free="herd" title="家族分工 · G" aria-label="家族分工">
   <span class="f-lead"><img alt=""><span><b data-label="leader"></b><small data-label="generation"></small></span>
   <span class="f-count">${mark('herd')}<strong data-label="count"></strong><em>分工<kbd>G</kbd></em></span></span>
   <span class="f-gauges">${gauges.map(([id, i, t]) => `<span class="f-value f-${id}">${mark(i)}<span>${t}</span><em><i data-gauge="${id}"></i></em><strong data-label="${id}"></strong></span>`).join('')}</span>
   <span class="f-reserves">${mark('leaf')}<i>干草</i><strong data-label="hay"></strong>${mark('salt')}<i>盐</i><strong data-label="salt"></strong><span data-label="shelter"></span></span>
 </button>
 <div class="f-itinerary">
  <button class="f-task" data-free="log" title="草原手记 · L"><span>${mark('atlas')}<b data-label="quest"></b><small class="f-age" title="幼崽成长">${mark('paw')}<strong data-label="age"></strong></small>${mark('right')}</span><span data-label="hint"></span></button>
  <div class="f-way">
   <button class="f-route" data-free="guide" hidden>${mark('pin')}<span data-label="guide"></span><small data-label="walk"></small>${mark('right')}</button>
   ${paceControl}
  </div>
 <div class="f-feather" hidden>
 <span data-label="feather"></span>
 <button data-free="nest:seek" data-label="flap"></button>
 <button data-free="nest:watch">退开等候</button>
 <button data-free="nest:fly">陪它飞</button>
 </div>
  ${deltaCard}
  ${encounterCard}
 </div>
 <div class="f-sky">
   <span data-label="sun"></span><b data-label="day"></b><span data-label="weather"></span>
 </div>
 <div class="f-navigation">
   <nav>${roundButton('pause', '暂停', 'pause')}${roundButton('camera', '切换视角', 'eye', 'V')}${roundButton('sound', '声音', 'volume')}</nav>
   <button class="f-mini" data-free="map" title="草原全图 · M" aria-label="草原全图"><canvas width="352" height="352"></canvas>
    <small class="at-location" data-label="region"></small><span>${mark('journal')}<b data-label="place"></b><kbd>M</kbd></span></button>
 ${channel}</div><div class="at-pin" hidden><button data-free="followpin" data-label="followpin"></button><button data-free="clear" aria-label="取消标记">×</button></div>
 <div class="f-alert" role="alert"><span>${mark('threat')}</span><strong data-label="alert"></strong></div>
 <div class="f-tracking f-glass">
   <span data-label="wind"></span><strong data-label="prey"></strong><span data-label="scout"></span>
   <i></i>
 </div>
 <div class="f-play-tools">
   <div class="f-tactics"><button data-free="formation" class="f-formation f-glass" title="切换队形 · 空格">${mark('herd')}<span data-label="formation"></span><kbd>空格</kbd></button>
   <button class="f-team" data-free="team" aria-keyshortcuts="T" hidden>${mark('paw')}<span data-label="team"></span><kbd>T</kbd></button></div>
   <div class="f-quick">${roundButton('herd', '家族分工', 'herd', 'G')}${roundButton('log', '手记', 'atlas', 'L')}${roundButton('help', '操作指南', 'help')}</div>
   <div class="f-stick" data-stick>${['up', 'right', 'down', 'left'].map(mark).join('')}<i data-knob></i></div>
   <div class="f-walk">${mark('move')} 点击地面或 WASD 移动 <em>·</em> 拖动转向</div>
 </div>
 <div class="f-center">
   <span class="f-toast" data-label="feed" role="status"></span>
   <button class="f-prompt" data-free="use"><kbd>E</kbd><span data-label="prompt"></span></button>
 </div>
 ${duelPanel}<div class="f-controls">
   ${act('care', 'care', '安抚', 'F')}${act('call', 'signal', '呼唤', 'R')}${act('sprint', 'wind', '加速', 'Shift')}${act('charge', 'charge', '冲撞', 'J')}${act('use', 'leaf', '互动', 'E')}
 </div>
 <div class="f-observe">
  <div><small>跟拍中</small><b data-label="subject"></b><p data-label="behavior"></p></div>
  <nav>${roundButton('hide', '隐藏界面', 'eye')}${roundButton('photo', '保存照片', 'photo')}${roundButton('camera', '结束跟拍', 'close', 'V')}</nav>
 </div>
 </div>`
}
export class FreeHUD {
  private game: HTMLElement
  private road: RoadHUD
  private map = new FieldMap()
  private markers: Landmarks
  private mini: HTMLCanvasElement
  private refs: Record<string, HTMLElement> = {}
  private bars: Record<string, HTMLElement> = {}
  private controls: Record<string, HTMLElement> = {}
  private sky = ''
  private leader = ''
  private sound?: boolean
  private panel: FreePanel = ''
  private lion?: boolean
  private hunting: HTMLElement
  private task: HTMLButtonElement
  private feather: HTMLElement
  private guide: HTMLButtonElement
  private prompt: HTMLButtonElement
  private toast = document.getElementById('live')
  constructor(
    private root: HTMLElement,
    private modal: HTMLElement,
    private img: Portrait,
    private readonly sample: boolean | 'hunt' = false
  ) {
    root.innerHTML = layout()
    this.game = root.querySelector('.f-game')!
    this.road = new RoadHUD(this.game)
    this.hunting = root.querySelector('.f-tracking')!
    this.task = root.querySelector('.f-task')!
    this.feather = root.querySelector('.f-feather')!
    this.guide = root.querySelector('.f-route')!
    this.prompt = this.game.querySelector('.f-prompt')!
    this.mini = root.querySelector('.f-mini canvas')!
    this.markers = new Landmarks(root.querySelector('.f-markers')!, this.game)
    this.game
      .querySelectorAll<HTMLElement>('[data-label]')
      .forEach((el) => (this.refs[el.dataset.label!] = el))
    this.game
      .querySelectorAll<HTMLElement>('[data-gauge]')
      .forEach((el) => (this.bars[el.dataset.gauge!] = el))
    this.game
      .querySelectorAll<HTMLElement>('[data-free]')
      .forEach((el) => (this.controls[el.dataset.free!] = el))
  }
  private label(key: string, val: string | number) {
    const el = this.refs[key],
      str = String(val)
    if (el.textContent !== str) el.textContent = str
  }
  private cooldown(key: string, n: number, title: string, description = title) {
    const node = this.controls[key]
    node.classList.toggle('cooling', n > 0)
    this.describe(key, description)
    this.label(key, n > 0 ? (n < 1 ? n.toFixed(1) : Math.ceil(n)) + 's' : title)
  }
  landmark(x: number, y: number): Point | undefined {
    return this.game.matches('.f-observing,.f-road-focus') ? undefined : this.markers.hit(x, y)
  }
  private describe(key: string, name: string) {
    const b = this.controls[key]
    if (b.ariaLabel === name) return
    b.ariaLabel = name
    b.title = name + ' · ' + b.querySelector('kbd')?.textContent
  }
  private mode(lion: boolean) {
    if (this.lion === lion) return
    this.lion = lion
    this.game.classList.toggle('f-lion', lion)
    this.game.querySelector('.f-reserves')!.innerHTML = lion
      ? `${mark('meat')}<i>携肉</i><strong data-label="hay"></strong>${mark('care')}<i>喂食</i><strong data-label="salt"></strong><span data-label="shelter"></span>`
      : `${mark('leaf')}<i>干草</i><strong data-label="hay"></strong>${mark('salt')}<i>盐</i><strong data-label="salt"></strong><span data-label="shelter"></span>`
    for (const k of ['hay', 'salt', 'shelter']) this.refs[k] = this.game.querySelector(`[data-label="${k}"]`)!
    for (const [k, icon] of Object.entries(
      lion
        ? { formation: 'paw', care: 'signal', call: 'scent', use: 'meat' }
        : { formation: 'herd', care: 'care', call: 'signal', use: 'leaf' }
    )) {
      this.controls[k].querySelector('.ico')!.outerHTML = mark(icon)
    }
    this.describe('formation', lion ? '切换潜行' : '切换队形')
  }
  frame(s: Savanna, view: FreeView, c: CameraState, muted: boolean) {
    const captain = s.animals[0],
      baby = child(s)
    const observing = c.mode === 'observe',
      pride = s.pride
    this.mode(!!pride)
    renderDuel(s, c.yaw, this.controls.tend.parentElement!, (k, v) => this.label(k, v))
    const d = s.delta
    this.game.classList.toggle('f-delta', !!d?.inside)
    const area = region(s)
    this.label('region', area)
    if (this.controls.map.ariaLabel !== area + '地图') {
      this.controls.map.ariaLabel = area + '地图'
      this.controls.map.title = area + '地图 · M'
    }
    this.controls.followpin.parentElement!.hidden =
      !s.waypoint || !s.delta?.inside || !!s.destination || observing || !!s.alert || !!s.road?.event
    if (s.waypoint)
      this.label(
        'followpin',
        '前往' + s.waypoint.name + ' · ' + Math.ceil(dist(captain, s.waypoint)) + ' m　›'
      )
    const sailing = s.destination && dist(s.destination, fordPoint(s)) < 3
    this.label(
      'channel',
      nearFord(s)
        ? d?.inside
          ? '渡回草原'
          : '迁入湿地'
        : sailing
          ? '渡口 ' + Math.ceil(dist(captain, fordPoint(s))) + ' m'
          : d?.inside
            ? '迁回草原'
            : '迁居湿地'
    )
    this.controls.river.classList.toggle('d-arrive', nearFord(s) && (!d?.inside || d.stop === 3))
    this.game.classList.toggle('f-observing', observing)
    if (observing) {
      const a = s.animals.find((a) => a.id === c.focus) ?? captain
      this.label('subject', a.name)
      this.label(
        'behavior',
        (pride && a.kind === 'lion' ? (a.role === 'young' ? '幼狮' : '母狮') : species[a.kind].name) +
          ' · ' +
          behaviors[a.action]
      )
      return
    }
    if (this.sound !== muted) {
      this.controls.sound.innerHTML = mark(muted ? 'mute' : 'volume')
      this.controls.sound.title = this.controls.sound.ariaLabel = muted ? '打开声音' : '静音'
      this.sound = muted
    }
    const incident = this.road.frame(s)
    const nurse = denCare(s, baby)
    const count = herd(s).length
    const face = portrait(s, captain)
    if (face !== this.leader) {
      const thumb = this.game.querySelector<HTMLImageElement>('.f-lead img')!
      thumb.src = this.img(face)
      this.leader = face
    }
    this.label('leader', captain.name)
    this.label('generation', '第 ' + s.generation + ' 代 · ' + (pride ? '母狮' : species[captain.kind].name))
    this.label('count', count)
    for (const [key] of gauges) {
      const val = clamp(Math.ceil(key === 'hp' ? captain.hp : s[key]), 0, 100)
      const bar = this.bars[key]
      if (this.refs[key].textContent !== String(val)) {
        this.label(key, val)
        bar.style.transform = 'scaleX(' + val / 100 + ')'
        bar.parentElement!.parentElement!.classList.toggle('low', val < 23)
      }
    }
    if (d?.inside && baby) {
      const age = Math.floor(baby.age * 100),
        at = nearby(captain),
        t = gauge(d)
      const q = objective(s),
        b = banks[q.id],
        n = dist(captain, b),
        choice = choiceAt(s)
      this.label('age', age + '%')
      this.task.style.setProperty('--grown', age + '%')
      this.task.classList.add('f-growing')
      this.task.dataset.free = 'log'
      this.task.title = '沿河手记 · L'
      this.label('quest', names[d.story] + ' · ' + d.step + '/3')
      this.label('hint', s.hint)
      this.label('day', t[0])
      this.label('weather', Math.ceil(t[1]) + ' 秒 · ' + (d.flood + 0.22).toFixed(1) + ' m')
      this.label('sun', '')
      this.label('place', banks[at]?.name || shore(captain))
      this.label(
        'shelter',
        (banks[d.den]?.name || '未安家') +
          (d.den < 0 ? '' : ' ' + Math.ceil(d.strength) + '%') +
          ' · 储粮 ' +
          d.stores
      )
      const swim = this.game.querySelector<HTMLElement>('.d-school')!
      swim.hidden = !d.swim && !canSwim(s)
      this.label('swim', d.swim ? 'Q · 结束穿浪' : 'Q · 陪孩子穿浪')
      this.guide.hidden = !!choice || (n < 4.5 && !d.prey)
      this.guide.dataset.free = 'guide'
      this.guide.classList.remove('invited', 'decide')
      this.guide.classList.toggle('enroute', !!s.destination)
      this.label(
        'guide',
        d.prey && !d.raid
          ? '靠近猎物'
          : (s.destination && dist(s.destination, b) < 1 ? '正前往' : '前往') + b.name
      )
      this.label('walk', Math.round(dist(captain, d.prey && !d.raid ? d.prey : b)) + ' m')
      if (d.swim) {
        const distance = dist(eddy(d), captain)
        this.guide.hidden = distance < 3.2
        this.label('guide', '追上下一道浪')
        this.label('walk', Math.ceil(distance) + ' m')
      }
      this.game.querySelector<HTMLElement>('.d-decision')!.hidden = !choice
      if (choice) {
        this.label('left', '1 · ' + choices[choice][0])
        this.label('right', '2 · ' + choices[choice][1])
      }
      this.label('feed', this.toast?.textContent || (s.t < s.until ? s.feed : ''))
      this.label('alert', s.alert)
      this.game.classList.toggle('alarmed', !!s.alert)
      const danger =
        !!d.strike || (!!d.raid && dist(captain, d.raid) < 9) || (!!d.prey && dist(captain, d.prey) < 6.6)
      const ready = danger && (!d.raid || d.raid.phase >= 1.1 || !!d.strike)
      this.game.classList.toggle('f-can-use', !!s.prompt && !choice)
      this.game.classList.remove('f-busy', 'f-growl', 'f-timing', 'f-ready')
      this.controls.charge.classList.toggle('d-window', ready)
      this.prompt.dataset.free = danger ? 'charge' : 'use'
      this.prompt.querySelector('kbd')!.textContent = danger ? 'J' : 'E'
      this.label(
        'prompt',
        danger ? (d.strike ? '侧闪' : d.raid ? (ready ? '逼退旧群' : '等它伏低') : '猛扑') : s.prompt
      )
      this.label('use', s.prompt === '返回草原' ? '返乡' : '互动')
      this.label('formation', d.tight ? '收队慢行' : '散开快走')
      this.controls.formation.classList.toggle('sneaking', d.tight)
      this.cooldown('care', s.care, '安抚')
      this.cooldown('call', s.call, '召回')
      this.cooldown('charge', s.charge, d.strike ? '侧闪' : d.raid ? '迎战' : d.prey ? '猛扑' : '闪避')
      this.label('sprint', '加速')
      drawDelta(this.mini, s, c.yaw)
      return
    }
    this.controls.charge.classList.remove('d-window')
    this.label('hay', pride ? pride.meat : s.hay)
    this.label('salt', pride ? pride.shared + '/3' : s.salt)
    const activeHunt = away(s)
    const quick = teamHint(s)
    const button = this.controls.team
    button.hidden = !quick
    if (quick) {
      this.label('team', quick)
      this.describe('team', quick)
      button.classList.toggle('watching', activeHunt)
    }
    const trial = onTrial(s),
      cubReady = trial && trialReady(s)
    this.label(
      'shelter',
      pride
        ? baby && baby.hp < 60
          ? '幼狮 ' + Math.ceil(baby.hp)
          : activeHunt
            ? pride.team?.phase === 'return'
              ? '归队中'
              : pride.team?.plan === 'solo'
                ? '独猎中'
                : '赶猎中'
            : pride.trial
              ? '已出师'
              : trial
                ? '试猎中'
                : pride.taught
                  ? '会跟猎'
                  : pride.follow
                    ? '随行中'
                    : '在巢中'
        : s.hidden
          ? '隐蔽中'
          : s.protected
            ? '庇护中'
            : s.home >= 0
              ? '家园 ' + s.level + ' 级'
              : '尚未立巢'
    )
    this.refs.shelter.classList.toggle('f-weak', !!pride && !!baby && baby.hp < 60)
    const target = pride ? undefined : recruit(s)
    if (pride) {
      this.hunting.hidden =
        !!nurse ||
        (activeHunt && pride.team?.phase !== 'flush') ||
        pride.meat > 0 ||
        (!!pride.trial && fieldReady(s)) ||
        captain.action === 'pounce' ||
        baby?.action === 'pounce' ||
        !showHunt(s)
      const v = tracking(s, c.yaw, cubReady)
      this.label('wind', v.wind)
      this.label('prey', v.title)
      this.label('scout', v.second)
      this.hunting.style.setProperty('--alert', v.meter + '%')
      this.hunting.classList.toggle('ready', v.ready)
      this.hunting.classList.toggle('exposed', v.risky)
    }
    const settle = baby && baby.name.length <= 4 ? '跟' + baby.name + '安家' : '建立家园'
    const journey = journeyInfo(s),
      dest = route(s)
    const age = journey?.age ?? Math.floor((baby?.age ?? 0) * 100)
    if (this.refs.age.textContent !== (baby ? age + '%' : '')) {
      this.label('age', baby ? age + '%' : '')
      this.task.style.setProperty('--grown', age + '%')
    }
    this.task.classList.toggle('f-growing', !!baby)
    const sideTrip = !!journey && !!baby && s.home >= 0 && (!pride || !!pride.shared) && !journey.ready
    const urgent =
      !!s.alert ||
      s.water < 30 ||
      s.food < 30 ||
      pride?.ready ||
      pride?.meat ||
      pride?.raid ||
      (pride?.trial && fieldReady(s)) ||
      captain.action === 'pounce'
    const event = s.eco?.saga
    const pending = event?.choice === -1
    const performing = activeChallenge(s)
    const teaching = !!event?.mentor
    const carrying = event?.phase === 'idle' && event.left > 0
    const calling = event?.phase === 'escort'
    const tactic = event?.tactic?.kind
    const listening = !!tactic || event?.phase === 'echo' || event?.phase === 'guard' || calling
    const respond = tactic
      ? ['换一处', '扑灭火星', '呼引野群'].includes(s.prompt)
      : calling
        ? s.prompt === '呼唤同伴'
        : listening && /回应|驱赶/.test(s.prompt)
    const defend = !!s.eco?.enemy || listening
    const field =
      sideTrip &&
      (followingRoute(s) ||
        (!urgent && !s.waypoint && (!pride || (pride.follow && (!pride.prey || s.hint === journey.hint)))))
    const race = s.eco?.chase
    const play =
      !!race ||
      (!activeHunt &&
        canChase(s) &&
        !s.destination &&
        !s.waypoint &&
        !pride?.sneak &&
        !s.alert &&
        s.food >= 30 &&
        s.water >= 30 &&
        (s.weather !== 'drought' || s.weatherLeft > 18))
    const path = wayfinder(s, dest)
    const info =
      !incident &&
      !activeHunt &&
      !pending &&
      (!play || s.nest?.phase !== 'invited') &&
      (!s.alert || (s.eco?.sheltered && s.weather === 'fire')) &&
      !performing &&
      !race &&
      !carrying &&
      ((s.eco?.outing ?? -1) < 0 || s.nest?.phase !== 'invited')
        ? nestPrompt(s)
        : undefined
    this.feather.hidden = !info
    if (info) {
      this.label('feather', info.text)
      this.label('flap', info.label ?? '')
      this.refs.flap.hidden = !!info.choice
      for (let i = 2; i < 4; i++) (this.feather.children[i] as HTMLElement).hidden = !info.choice
    }
    const canGuide = !!path && !path.arrived
    this.guide.hidden = !!incident || activeHunt || (!pending && !play && !canGuide)
    this.guide.dataset.free = pending ? 'log' : play ? 'play' : 'guide'
    this.guide.classList.toggle('decide', pending)
    if (pending || play) this.guide.classList.remove('enroute')
    this.guide.classList.toggle('invited', play && !pending)
    if (pending) {
      this.label('guide', '查看家族抉择')
      this.label('walk', 'L')
    } else if (play) {
      this.label('guide', race ? '结束陪练' : '陪幼崽追逐')
      this.label('walk', 'Q')
    } else if (canGuide && path) {
      const going = !!s.destination && dist(path.point, s.destination) < 1
      this.label('guide', (going ? '正前往' : '前往') + path.name)
      this.label('walk', Math.round(path.distance) + ' m')
      this.guide.classList.toggle('enroute', going)
    }
    const choose = !activeHunt && trial && s.water >= 24 && !pride?.raid
    if (this.task.dataset.free !== (choose ? 'herd' : 'log')) {
      this.task.dataset.free = choose ? 'herd' : 'log'
      this.task.title = choose ? '选择试猎目标 · G' : '草原手记 · L'
    }
    this.label(
      'quest',
      field
        ? journey.title
        : pride
          ? quest(s)
          : s.alert
            ? '留意四周'
            : s.water < 33
              ? '找到水源'
              : s.food < 33
                ? '采集嫩草'
                : s.home < 0
                  ? settle
                  : !baby
                    ? '再育幼崽'
                    : baby.bond < 60
                      ? '照顾幼崽'
                      : count < 3
                        ? '招募同伴'
                        : baby.age < 1
                          ? '陪伴' + baby.name
                          : learned(s)
                            ? '回家交班'
                            : '实地学本领'
    )
    const hint =
      cubReady || (pride?.trial && fieldReady(s) && pride.atDen) || s.hint === s.prompt || s.hint === s.alert
        ? ''
        : pride && s.hint.startsWith('潜行接近 · 距离')
          ? '伏低跟近，等猛扑键亮起'
          : s.hint
    const visibleHint =
      field && journey.hint ? ([s.prompt, s.alert].includes(journey.hint) ? '' : journey.hint) : hint
    if (pending && journey && !urgent && (!pride || pride.shared)) this.label('quest', journey.title)
    if (activeHunt)
      this.label(
        'quest',
        pride?.team?.phase === 'return' ? '迎接幼狮' : pride?.team?.plan === 'solo' ? '幼狮独猎' : '合作赶猎'
      )
    if (teaching) this.label('quest', '传授经验')
    if (race) this.label('quest', '追逐 · 第 ' + (race.round + 1) + ' / 3 回')
    if (nurse) this.label('quest', nurse.title)
    const challenge =
      carrying && dest
        ? '送往' + dest.site.name + ' · 剩 ' + Math.ceil(event.left) + ' 秒'
        : performing && s.hint !== s.prompt && s.hint !== s.alert
          ? s.hint
          : ''
    this.label(
      'hint',
      incident?.line ??
        nurse?.hint ??
        (activeHunt ? workHint(s) : teaching ? s.hint : challenge || chaseHint(s) || visibleHint)
    )
    const night = s.sun > 0.68
    const sky = s.weather === 'fire' ? 'campfire' : s.weather === 'rain' ? 'rain' : night ? 'moon' : 'sun'
    if (this.sky !== sky) {
      this.sky = sky
      this.refs.sun.innerHTML = mark(sky)
    }
    this.label('day', '第 ' + s.day + ' 天')
    this.label(
      'weather',
      (night ? '夜晚' : s.sun < 0.14 ? '清晨' : s.sun < 0.48 ? '白昼' : '黄昏') + ' · ' + climates[s.weather]
    )
    const loc = visit(s)
    this.label(
      'place',
      dest && event && (performing || dist(dest.site, captain) <= dest.site.r + 1.55)
        ? dest.site.name
        : loc
          ? homeName(s, loc)
          : '草原全图'
    )
    this.map.draw(this.mini, s, c.yaw)
    const alert = (incident || nurse || s.road?.fast) && s.alert.startsWith('猎物警觉') ? '' : s.alert
    this.label('alert', alert)
    this.game.classList.toggle('alarmed', !!alert)
    const line = s.voice?.line
    const transient =
      s.t < s.until &&
      !(
        [s.prompt, s.alert, visibleHint].includes(s.feed) ||
        (defend && s.alert && s.feed.includes('鬣狗')) ||
        (pride?.ready && s.feed.includes('靠近再扑'))
      )
    const caption = line && s.voice && s.t - s.voice.at < narration[line][1] ? script[line] : ''
    const dodgeCue = race && race.phase !== 'circle' ? '闪开 · 点金圈外的地面或按方向键' : ''
    this.label('feed', this.toast?.textContent || dodgeCue || (transient ? s.feed : caption))
    const repel = respond || (defend && (s.prompt === '先驱赶鬣狗' || s.prompt === '守在幼崽身边'))
    this.label(
      'prompt',
      respond
        ? s.prompt
        : repel
          ? '驱赶鬣狗'
          : cubReady
            ? '发令 · 让' + (baby?.name || '幼狮') + '扑猎'
            : s.prompt
    )
    const callBaby = cubReady || (!!pride && s.prompt.startsWith('低吼'))
    const available =
      cubReady || (!!s.prompt && !(pride && (s.prompt === '回巢休息' || s.prompt === '带幼狮出发试猎')))
    const chosen = repel ? 'call' : callBaby ? 'care' : 'use'
    if (this.prompt.dataset.free !== chosen) {
      this.prompt.dataset.free = chosen
      this.prompt.querySelector('kbd')!.textContent = repel ? 'R' : callBaby ? 'F' : 'E'
    }
    this.game.classList.toggle(
      'f-can-use',
      incident?.cue ? !!incident.ready : !race && !teaching && (performing ? respond : available)
    )
    this.game.classList.toggle('f-timing', listening)
    this.game.classList.toggle('f-ready', respond)
    this.game.classList.toggle('f-busy', performing)
    this.game.classList.toggle('f-growl', !incident?.cue && (callBaby || repel))
    const action = teaching
      ? '陪伴'
      : performing
        ? '进度'
        : (event && familyActions.get(s.prompt)) ||
          expeditionLabel(s.prompt) ||
          (pride
            ? s.prompt.includes('交班') || s.prompt.includes('接班')
              ? '交班'
              : s.prompt.includes('水')
                ? '饮水'
                : s.prompt.startsWith('登高')
                  ? '远眺'
                  : pride.atDen && pride.meat
                    ? '分享'
                    : '互动'
            : s.prompt.startsWith('让')
              ? '交班'
              : s.prompt.startsWith('登高')
                ? '远眺'
                : s.prompt.startsWith('树下')
                  ? '休息'
                  : s.prompt.startsWith('吃')
                    ? '吃草'
                    : s.prompt.match(/^(饮水|采食|采集|筑巢|挖井|加固|迁居|食用|拾盐|育幼|休养|远眺)/)?.[0] ||
                      '互动')
    this.label('use', incident?.cue ? incident.cue.replace(/^现在/, '').slice(0, 2) : action)
    this.describe(
      'use',
      incident?.cue ?? (performing ? '查看挑战进度' : available && chosen === 'use' ? s.prompt : action)
    )
    this.label('formation', pride ? (pride.sneak ? '潜行中' : '潜行') : formations[s.formation])
    this.controls.formation.classList.toggle('sneaking', !!pride?.sneak)
    this.cooldown('care', s.care, nurse?.ready ? '同行' : trial ? '发令' : pride ? '低吼' : '安抚')
    const affordable =
      target &&
      s.water > 12 &&
      s.food > 12 &&
      count < MAX &&
      (s.salt > 0 || !['elephant', 'buffalo'].includes(target.kind))
    const assist = activeHunt && canAssist(s)
    this.cooldown(
      'call',
      defend ? 0 : s.call,
      assist
        ? '助攻'
        : tactic
          ? ({ seep: '换一处', break: '扑灭', circle: '呼引' } as const)[tactic]
          : calling
            ? '召回'
            : event?.phase === 'echo'
              ? '回应'
              : defend
                ? '驱赶'
                : pride
                  ? '嗅探'
                  : target
                    ? '招募'
                    : '呼唤',
      assist ? '短吼助攻 · 消耗 12 体力' : undefined
    )
    this.controls.call.classList.toggle('tracking', !assist && !defend && !!pride?.scent)
    if (!assist && !defend && pride && pride.scent > 0)
      this.label('call', '追' + Math.ceil(pride.scent) + 's')
    this.cooldown('charge', s.charge, pride ? '猛扑' : '冲撞')
    this.controls.call.classList.toggle(
      'near',
      assist ||
        (performing
          ? respond
          : defend || (!activeHunt && (pride ? !pride.prey && !pride.meat : !!affordable) && !s.call))
    )
    this.controls.charge.classList.toggle(
      'near',
      !performing &&
        (!activeHunt || pride?.team?.phase === 'flush') &&
        (pride ? pride.ready && !trial : s.enemy > 0) &&
        !s.charge
    )
    const thief = pride?.raid ? s.animals.find((a) => a.id === pride.raid) : undefined
    this.controls.care.classList.toggle(
      'near',
      !performing &&
        (nurse?.ready ||
          (!!thief && dist(captain, thief) <= (pride?.skills.includes('gnu') ? 17 : 12)) ||
          callBaby) &&
        !s.care
    )
    this.controls.care.classList.toggle('empty', !baby && !pride)
    if (!this.game.classList.contains('f-road-focus')) this.markers.draw(s, view, c, target)
  }
  show(key: FreePanel, s: Savanna, page?: number) {
    const before = this.modal.querySelector('.f-scroll')?.scrollTop ?? 0
    const same = key === this.panel
    this.panel = key
    if (!key) {
      this.modal.replaceChildren()
      return
    }
    this.modal.innerHTML = panel(key, s, this.img, this.sample, page)
    if (key === 'map' && s.delta?.inside) drawDelta(this.modal.querySelector('[data-field-map]')!, s, 0, true)
    else if (key === 'map') this.map.draw(this.modal.querySelector('[data-field-map]')!, s, 0, true)
    this.modal.querySelector<HTMLElement>('.f-panel')!.focus({ preventScroll: true })
    if (same && page === undefined) this.modal.querySelector<HTMLElement>('.f-scroll')!.scrollTop = before
  }
  dispose() {
    this.modal.replaceChildren()
    this.root.replaceChildren()
  }
}
