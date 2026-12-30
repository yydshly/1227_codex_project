import { narration, script, type Line } from '../data/narration'
import { isFamilyName } from './family'
import { species } from '../data'
import { clamp } from './math'
import type { Realm } from '../data/types'
import type { Run } from './run'
export type Lesson = 'none' | 'guide' | 'guard'
export const lessonNames = { none: '初识', guide: '识途', guard: '护群' }
export type Mentor = { name: string; type: string; years: number; trust: number }
export type Trace = {
  name: string
  type: string
  generation: number
  at: number
  side: number
  kind: 'farewell' | 'guide' | 'guard' | 'rest'
}
export type Legacy = {
  mentor: Mentor
  lesson: Lesson
  marks: Trace[]
  chapter: number
  haven: boolean
  sheltered?: boolean
  missing?: string
}
export type FieldBook = { stories: Record<string, Legacy> }
export type Chapter = 'share' | 'learn' | 'danger' | 'memory' | 'home'
export type StoryOption = { title: string; cost: string }
export type Encounter = { kind: Chapter; title: string; body: string; options: [StoryOption, StoryOption] }
export type Entry = { at: number; title: string; text: string; choice?: string; kind: Chapter | 'life' }
export type Chronicle = {
  mentor: Mentor
  lesson: Lesson
  ending: 'together' | 'farewell' | 'rest' | 'lost'
  entries: Entry[]
  epilogue: string
  next: Legacy
}
// Each named visitor belongs to one family, independently of recruits of the same species.
export const habitats = {
  savanna: {
    type: 'elephant',
    names: ['长牙', '石耳', '弯月', '红泥', '远山', '大河', '雨脚', '银背'],
    sign: '一串深深的象足印',
    route: '干涸的河床',
    meet: '河床只剩几个泥坑。',
    tip: '湿泥下还有水。',
    threat: '狮群绕到了队尾。',
    rest: '无花果树下',
  },
  tundra: {
    type: 'musk',
    names: ['厚绒', '岩角', '霜鬃', '灰岭', '冻土', '短尾', '雪松', '石青'],
    sign: '矮柳上挂着的绒毛',
    route: '背风的雪脊',
    meet: '风停了，雪窝里还有余温。',
    tip: '雪脊下有一处背风窝。',
    threat: '狼群在雪坡下分成了两路。',
    rest: '山坳的矮柳旁',
  },
  ocean: {
    type: 'whale',
    names: ['低吟', '长湾', '回音', '沉星', '蓝鳍', '沧澜', '潮声', '月弧'],
    sign: '礁壁间熟悉的回声',
    route: '弧形的珊瑚礁',
    meet: '水面透下了一束光。',
    tip: '暗礁上方有一股上升流。',
    threat: '鲨鱼已经绕到鱼群背后。',
    rest: '平静的海湾里',
  },
  sky: {
    type: 'swan',
    names: ['归羽', '素颈', '远岚', '高风', '云笛', '寒翎', '春信', '雨白'],
    sign: '落在风口的白羽',
    route: '两山之间的风口',
    meet: '山口的气流变得很乱。',
    tip: '山壁旁有一道上升气流。',
    threat: '一只鹰正从云层上方俯冲。',
    rest: '山下的芦苇荡',
  },
  ancient: {
    type: 'trike',
    names: ['钝角', '石盾', '宽颈', '岩冠', '苔背', '褐纹', '锈红', '断齿'],
    sign: '凝在火山灰里的趾印',
    route: '冷却的熔岩坡',
    meet: '灰烬里露出几片新叶。',
    tip: '纷飞的火山灰下有一线绿意。',
    threat: '迅猛龙追上了最后几只幼兽。',
    rest: '蕨林最深处',
  },
} as const
function visitor(world: Realm, index = 0, trust = 30): Mentor {
  const h = habitats[world]
  return { type: h.type, name: h.names[index % h.names.length], years: 1, trust }
}
export function inheritance(p: FieldBook, world: Realm, starter: string): Legacy {
  return p.stories[starter] ?? { mentor: visitor(world), lesson: 'none', marks: [], chapter: 1, haven: false }
}

const resting = (r: Run) => habitats[r.world.id].rest
const option = (title: string, cost: string) => ({ title, cost })
const bound = (v: number) => clamp(v, 0, 100)
const anchor = 0.68,
  alternative = 0.758
export class Story {
  readonly mentor: Mentor
  lesson: Lesson = 'none'
  pending?: Encounter
  readonly entries: Entry[] = []
  caption = ''
  captionTime = 0
  line?: Line
  stage = 0
  ageName = '幼年'
  gone = false
  farewellTime = 0
  echoTime = 0
  trace?: Trace
  private opened = false
  private shared = false
  private taught = false
  private home = false
  private returned = false
  private hazard = false
  private accompanied = false
  private helped = false
  private helper = ''
  private secondGuard = ''
  private markedMissing = false
  private separated = false
  private remembered = false
  private protectedBy = ''
  private scout = ''
  private watch = 0
  private haven = false
  private sheltered = false
  private retire = false
  private sign?: Trace
  private lastKind = ''
  private observed = new Set<string>()
  private readonly dangerAt: number
  constructor(readonly source: Legacy) {
    this.mentor = { ...source.mentor }
    const latest = source.marks[0]
    // Return to the same site even on a different route length. Occasionally
    // revisit a much older loss instead of always showing the newest crossing.
    this.trace =
      source.chapter % 3 === 0 ? (source.marks.find((m) => m.kind === 'farewell') ?? latest) : latest
    this.dangerAt = this.trace?.at === anchor ? alternative : anchor
  }
  start(r: Run) {
    r.seen.add(this.mentor.type)
    const leader = r.family.leader
    if (this.source.lesson === 'guard') this.protectedBy = leader
    if (this.source.lesson === 'guide') this.scout = leader
    if (this.source.haven) {
      r.water = bound(r.water + 10)
      r.energy = 100
    }
    if (this.source.sheltered) r.shield = Math.min(3, r.shield + 1)
    this.record(
      r,
      '再出发',
      this.mentor.years > 1
        ? leader + '又见到了' + this.mentor.name + '。这是它们同行的第' + this.mentor.years + '季。'
        : species[this.mentor.type].name + this.mentor.name + '走近了' + leader + '和' + r.foalName + '。'
    )
    if (this.source.lesson !== 'none')
      this.record(r, '传下来的本领', leader + '还记得' + lessonNames[this.source.lesson] + '的办法。')
    if (this.source.haven)
      this.record(
        r,
        '上季留下的补给',
        '上一代的停留给了后来者休整的机会，出发时补充了' +
          r.energyName +
          (this.source.sheltered ? '，留在路口的同伴为它们护送了一程。' : '。')
      )
  }
  private learnGuard(y: string) {
    if (this.protectedBy) this.secondGuard = y
    else this.protectedBy = y
  }
  actionEntry(r: Run, title: string, text: string) {
    this.record(r, title, text)
    if (title === '寸步不让' || title === '守住了队伍') this.trust(8)
    if (title === '满载而归') this.trust(4)
  }
  private record(r: Run, title: string, text: string, kind: Entry['kind'] = 'life', choice?: string) {
    this.entries.push({ at: Math.floor(r.s), title, text, kind, ...(choice ? { choice } : {}) })
  }
  private speak(text: string, line?: Line) {
    this.line = line
    this.caption = line ? script[line] : text
    this.captionTime = line ? narration[line][1] + 0.2 : 4.3
  }
  private once(r: Run, key: string, title: string, text: string, line?: Line) {
    if (this.observed.has(key)) return
    this.observed.add(key)
    this.record(r, title, text)
    if ((this.captionTime <= 0 || line) && !this.pending && !this.farewellTime && !this.echoTime)
      this.speak(text, line)
  }
  private trust(n: number) {
    if (!this.gone) this.mentor.trust = bound(this.mentor.trust + n)
  }
  care(r: Run) {
    this.trust(3)
    this.once(r, 'care', '依偎', r.foalName + '第一次贴近了' + r.family.leader + '。它记住了这个气息。')
    if (r.care === 2) this.once(r, 'second', '安定', r.foalName + '又靠了过来。这回，它没有发抖。')
  }
  rescued(r: Run, call: boolean) {
    this.trust(call ? 4 : 9)
    this.once(
      r,
      'rescue',
      '失而复得',
      call
        ? r.foalName + '循着' + r.family.leader + '的声音回到身边。'
        : r.family.leader + '离开原路，亲自接回了' + r.foalName + '。',
      call ? 'rescue' : undefined
    )
  }
  lost(r: Run) {
    this.separated = true
    this.once(
      r,
      'missing',
      '失散',
      r.foalName + '的声音消失了。' + (this.taught ? '队伍等了很久。' : '再往前，还有一次折返的机会。')
    )
  }
  helpedWild(r: Run, name: string) {
    this.trust(7)
    this.helped = true
    if (!this.helper) this.helper = name
    this.once(
      r,
      'wild',
      '回应',
      name +
        '群赶上了它们。' +
        (this.gone ? '队尾又热闹起来。' : this.mentor.name + '把最小的几只让进了内侧。')
    )
  }
  fork(r: Run, safe: boolean) {
    this.trust(safe ? 2 : 5)
    this.lastKind = safe ? 'safe' : 'risk'
    const text = safe
      ? '它们停在' + r.world.supply + '旁，留足了赶路的力气。'
      : '队伍为陌生的同伴停了下来。后面也多了一道影子。'
    this.record(r, safe ? '补给小径' : '招募小径', text)
    if (!this.captionTime) this.speak(text)
  }
  protect(r: Run) {
    const who = this.protectedBy
    if (!who || (who === r.foalName && (!r.foal || r.stray?.id === 1))) return false
    this.protectedBy = this.secondGuard
    this.secondGuard = ''
    this.once(r, 'block' + who, '站到外侧', who + '领着后排收紧了队形。这一次，没有谁掉队。')
    r.grace = 2.5
    r.emit(who + '护住了队尾', 'safe')
    return true
  }
  private findPath(r: Run) {
    if (!this.scout || (this.scout === r.foalName && (!r.foal || r.stray?.id === 1))) return
    const next = r.path.rivers.find((f) => f.from >= r.s && f.from - r.s < 26)
    if (!next) return
    const who = this.scout
    this.scout = ''
    this.watch = next.to
    const text = who + '先找到了' + (next.lane < 0 ? '左边' : '右边') + '的通路。' + habitats[r.world.id].tip
    this.once(r, 'route' + who, '领路', text, who === r.foalName ? 'guide' : undefined)
    r.water = bound(r.water + 8)
    r.emit(who + '领路 · 往' + (next.lane < 0 ? '左' : '右') + '走，漂移减弱', 'safe')
  }
  get navigating() {
    return this.watch > 0
  }
  private ask(r: Run, kind: Chapter, title: string, body: string, a: StoryOption, b: StoryOption) {
    this.captionTime = 0
    this.line = undefined
    this.caption = ''
    this.pending = { kind, title, body, options: [a, b] }
    r.state = 'choosing'
    r.choices = []
  }
  private get team() {
    return this.mentor.trust >= 55 || this.helped
  }
  private get toll() {
    return this.team ? 6 : this.lastKind === 'safe' ? 12 : 18
  }
  private get hunt() {
    return !this.team || this.lastKind === 'risk'
  }
  update(r: Run, dt: number) {
    for (const key of ['farewellTime', 'echoTime', 'captionTime'] as const)
      this[key] = Math.max(0, this[key] - dt)
    if (!this.captionTime) {
      this.line = undefined
      this.caption = ''
    }
    if (r.s >= this.watch) this.watch = 0
    if (!this.opened && r.elapsed >= 0.5) {
      this.opened = true
      this.speak('', r.family.generation > 1 ? 'inherit' : r.world.id)
    }
    if (this.farewellTime || this.echoTime) return
    this.findPath(r)
    if (this.stage === 1 && r.progress >= 0.574 && r.foal && !r.stray) {
      this.stage = 2
      this.ageName = '青年'
      this.once(
        r,
        'age',
        '独当一面',
        r.foalName + (this.lesson === 'guide' ? '第一次走在了长辈前面。' : '已能独自照看后排的同伴。')
      )
    }
    if (r.stray || r.action?.locked) return
    const h = habitats[r.world.id],
      y = r.foalName,
      m = this.mentor.name,
      res = r.energyName
    const p = r.progress
    if (!this.shared && p >= 0.052 && r.elapsed >= 6.05) {
      const previous = this.source.marks[0]
      const memory = this.source.missing
      const familiar = this.mentor.years > 1
      const text = memory
        ? r.family.leader + '认出了留给' + memory + '的记号。' + m + '还在那里等。'
        : this.mentor.years === 3
          ? '第三个迁徙季。' + m + '已经很少走到前排了。' + r.family.leader + '放慢了脚步。'
          : familiar
            ? '上一季，' + m + '曾守在' + r.family.leader + '身边。这次，它自己落在了后面。'
            : previous?.kind === 'farewell'
              ? previous.name + '走后，' + r.family.leader + '第一次看见' + m + '。它也落在队尾。'
              : previous?.kind === 'rest'
                ? previous.name + '留在了' + resting(r) + '。今天，' + m + '想跟上它们。'
                : h.meet + m + '慢了下来。' + (r.foal ? y : r.family.leader) + '回头望着它。'
      this.ask(
        r,
        'share',
        memory ? '留下的记号' : familiar ? '又一季同行' : previous ? '陌生的身影' : '最慢的那一个',
        text,
        option('停下来等它', res + ' −8 · 信任 +22'),
        option('先去探路', '护盾 +1 · 信任 −6')
      )
    } else if (!this.taught && p >= 0.29) {
      if (!r.foal) {
        this.ask(
          r,
          'learn',
          '队伍里空出的位置',
          this.separated
            ? m + '又听见了' + y + '的呼唤。折返要用掉最后一段路的储备。'
            : m + '守在空出的位置。余下的路还很长。',
          this.separated
            ? option('折返找回' + y, res + ' −22 · 体力 −30')
            : option('照看余下的同伴', '护盾 +1 · 信任 +6'),
          option('继续向前', this.separated ? '保留补给 · 与幼崽失散' : res + ' +10')
        )
      } else {
        const teacher =
          this.source.lesson !== 'none'
            ? r.family.leader +
              '从小就懂得' +
              lessonNames[this.source.lesson] +
              '。' +
              y +
              '也要跟着' +
              m +
              '学一样的本领吗？'
            : (r.rescuedYoung ? '重逢以后，' + y + '总是紧跟着你。' : y + '已经跟得上大队了。') +
              m +
              '让出一个位置。让它学什么？'
        this.ask(
          r,
          'learn',
          this.source.lesson === 'none' ? '第一次离开身边' : '和你小时候一样',
          teacher,
          option('跟着长辈认路', '下次过境补给 +8 · 减弱漂移'),
          option('学着护住队尾', '挡下一次伤害 · 信任 +6')
        )
      }
    } else if (!this.returned && this.trace && p >= this.trace.at) {
      const z = this.trace
      this.ask(
        r,
        'memory',
        z.kind === 'farewell' ? '还记得' + z.name + '吗' : '旧路上的记号',
        h.route +
          '旁，' +
          h.sign +
          '。第' +
          z.generation +
          '代的' +
          z.name +
          (z.kind === 'farewell'
            ? '就是在这里掉头的。'
            : z.kind === 'rest'
              ? '最后一次经过这里时，已经慢得跟不上队伍了。'
              : z.kind === 'guard'
                ? '曾守在队尾，教幼崽保护同伴。'
                : '曾在这里教幼崽认路。'),
        option('循着旧迹', res + ' +14 · 庇护 8 秒'),
        option('为后来者开路', '体力 −20 · 下季留下补给')
      )
    } else if (!this.hazard && p >= this.dangerAt) {
      const help = this.helped
        ? '你救过的' + this.helper + '群赶来接应。'
        : this.team
          ? m + '认得你的声音。'
          : this.lastKind === 'risk'
            ? '岔路上跟来的追兵也到了。'
            : '它们已经落在了后面。'
      this.ask(
        r,
        'danger',
        '谁留在最后',
        h.threat + m + '转过身去。' + help,
        option('一起接它回来', res + ' −' + this.toll + (this.hunt ? ' · 引来追击' : ' · 同伴接应')),
        option('让' + m + '断后', '它将不再归队 · 全队脱险')
      )
    } else if (!this.home && p >= 0.911) {
      if (!r.foal)
        this.ask(
          r,
          'home',
          '还要等它吗',
          y + '没有回来。' + (this.gone ? '它们停在了最后一处岔路。' : m + '又回头看了一眼。'),
          option('为它留下记号', res + (this.haven ? ' −6 · 下季护盾 +1' : ' −6 · 下季留下补给')),
          option('送队伍回家', '保留补给 · 护盾 +1')
        )
      else
        this.ask(
          r,
          'home',
          '最后一段路',
          this.gone
            ? y + '在队尾等了很久，那里再也没有了' + m + '的身影。'
            : this.mentor.years >= 3
              ? m + '走完了第三季。它快要在' + resting(r) + '停下了。'
              : m + '放慢了速度。' + y + '第一次站到了队伍最前面。',
          option('让' + y + '带路', '下一代保留' + lessonNames[this.lesson] + ' · 体力 −12'),
          this.haven
            ? option('守住歇脚地', '下季再获护盾 · 放下所学')
            : option('留下补给', '下季资源 +10 · 放下所学')
        )
    }
  }

  private passedLesson = false
  private mark(r: Run, kind: Trace['kind']) {
    return {
      name: this.mentor.name,
      type: this.mentor.type,
      generation: r.family.generation,
      at: this.dangerAt,
      side: r.x > 0 ? -1 : 1,
      kind,
    }
  }
  private chase(r: Run) {
    const type = r.world.animals.find((a) => a.role === 'hunter')!.id
    const s = r.s + 36,
      x = r.x > 0 ? -6 : 6
    r.active.unshift({
      s,
      x,
      type,
      kind: 'hunter',
      i: -2,
      originS: s,
      originX: x,
      y: r.planes ? Math.sign(r.vertical) : 0,
      r: 2.3,
      w: 2.3,
      count: 0,
      wind: 0,
      active: 0,
      used: false,
    })
  }
  select(r: Run, index: number) {
    const event = this.pending
    if (!event || r.state !== 'choosing' || (index !== 0 && index !== 1)) return false
    const first = index === 0,
      m = this.mentor.name,
      y = r.foalName,
      h = habitats[r.world.id]
    let text = '',
      line: Line | undefined
    const supply = (change: number) => {
      r.water = bound(r.water + change)
    }
    const shield = () => {
      r.shield = Math.min(3, r.shield + 1)
    }
    this.pending = undefined
    r.state = 'running'
    r.grace = Math.max(r.grace, 1.5)
    r.signalTime = 0
    switch (event.kind) {
      case 'share':
        this.shared = true
        if (first) {
          this.accompanied = true
          supply(-8)
          this.trust(22)
          text = r.family.leader + '放慢脚步，等到' + m + '重新跟上。'
          line = 'share'
        } else {
          this.trust(-6)
          shield()
          text = m + '独自赶上来。它和幼崽之间隔了一段距离。'
        }
        break
      case 'learn':
        this.taught = true
        if (!r.foal && this.separated && first) {
          supply(-22)
          r.energy = bound(r.energy - 30)
          r.retrieve()
          this.lesson = 'guard'
          this.learnGuard(y)
          text = m + '找回了' + y + '。从此，它学会守在队尾。'
          this.trust(8)
          line = 'rescue'
        } else if (!r.foal) {
          r.leaveChild()
          if (first) {
            shield()
            this.trust(6)
          } else if (!this.separated) supply(10)
          text = '它们记住了' + y + '的名字。下一次，仍由' + r.family.leader + '带队。'
        } else if (first) {
          this.lesson = 'guide'
          this.scout = y
          text = y + '开始跟着' + m + '辨认方向。下一处险境，它会走在前面。'
        } else {
          this.lesson = 'guard'
          this.learnGuard(y)
          this.trust(6)
          text = y + '跟着' + m + '守住了队尾。下一次遇险，它会保护同伴。'
          line = 'guard'
        }
        if (r.foal) {
          this.ageName = '少年'
          this.stage = 1
        }
        break
      case 'memory': {
        this.returned = true
        const z = this.trace!
        if (first) {
          this.remembered = true
          supply(14)
          r.cover = Math.max(r.cover, 8)
          text = '沿着' + z.name + '留下的旧路，它们又找到了' + r.world.supply + '。'
        } else {
          r.energy = bound(r.energy - 20)
          this.haven = true
          this.trust(4)
          text = '在' + z.name + '曾经停下的地方，它们为下一季留了一处歇脚地。'
        }
        this.echoTime = 5
        r.grace = Math.max(6, r.grace)
        if (z.kind === 'farewell' || z.kind === 'rest') line = 'echo'
        break
      }
      case 'danger':
        this.hazard = true
        if (first) {
          const hunt = this.hunt
          supply(-this.toll)
          text =
            (this.helped
              ? '曾经被救下的' + this.helper + '群赶来接应。'
              : this.accompanied
                ? '就像出发时一样，队伍再一次等了它。'
                : '队伍折回了危险之中。') +
            m +
            '回来了。'
          if (hunt) this.chase(r)
          else r.cover = Math.max(5, r.cover)
          this.trust(12)
          this.sign = this.mark(r, this.lesson === 'guard' ? 'guard' : 'guide')
          line = 'stay'
        } else {
          this.gone = true
          this.farewellTime = 6
          r.panic = 0
          r.grace = Math.max(9, r.grace)
          r.cover = Math.max(10, r.cover)
          r.energy = 100
          for (const a of r.active)
            if ((a.kind === 'hunter' || a.kind === 'ambush') && Math.abs(a.s - r.s) < 32) a.used = true
          this.sign = this.mark(r, 'farewell')
          text = m + '独自折回' + h.route + '。队伍脱险后，再也没有等到它。'
          line = 'farewell'
        }
        break
      case 'home':
        this.home = true
        this.sheltered = this.haven && first !== r.foal
        if (!r.foal) {
          if (first) {
            this.markedMissing = true
            this.haven = true
            supply(-6)
          } else shield()
          text = first
            ? '它们在最后的路口留下记号，等' + y + '回来。'
            : '为了身后的同伴，' + r.family.leader + '没有停下。'
        } else if (first) {
          this.passedLesson = true
          r.energy = bound(r.energy - 12)
          text = y + '用' + lessonNames[this.lesson] + '的本领带着队伍走向家园。'
        } else {
          this.haven = true
          text = this.sheltered
            ? y + '守在歇脚地外。下一季，先到的同伴会在这里接应。'
            : y + '记住了这处歇脚地。下季出发，幼崽会多一份补给。'
        }
        this.retire = !this.gone && this.mentor.years >= 3
        if (this.retire) {
          line = 'rest'
          text += m + '留在了' + resting(r) + '。'
        }
        break
    }
    this.record(r, event.title, text, event.kind, event.options[index].title)
    this.speak(text, line)
    r.note(event.options[index].title, 'story')
    return true
  }
  finish(r: Run) {
    if (r.state === 'won' && r.foal) this.speak('', 'home')
    else {
      this.line = undefined
      this.caption = ''
      this.captionTime = 0
    }
  }
  result(r: Run, passed: boolean): Chronicle {
    const retired = this.retire && r.state === 'won'
    const ending: Chronicle['ending'] = this.gone
      ? 'farewell'
      : retired
        ? 'rest'
        : r.state === 'lost'
          ? 'lost'
          : 'together'
    const m = this.mentor
    const record: Trace | undefined = retired && this.sign ? { ...this.sign, kind: 'rest' } : this.sign
    const marks = record ? [record, ...this.source.marks].slice(0, 10) : this.source.marks.slice()
    const nextVisitor = this.gone || retired
    const next: Legacy = {
      chapter: this.source.chapter + 1,
      marks,
      mentor: nextVisitor
        ? visitor(
            r.world.id,
            (habitats[r.world.id].names as readonly string[]).indexOf(m.name) + 1,
            this.remembered ? 44 : 30
          )
        : { ...m, years: Math.min(3, m.years + Number(passed)) },
      lesson: passed ? (this.passedLesson ? this.lesson : 'none') : this.source.lesson,
      haven: this.haven,
      ...(this.markedMissing ? { missing: r.foalName } : {}),
      ...(this.sheltered ? { sheltered: true } : {}),
    }
    const end = this.gone
      ? m.name + '没有回来。' + habitats[r.world.id].route + '旁，留下了' + habitats[r.world.id].sign + '。'
      : retired
        ? m.name + '留在了' + resting(r) + '。三季同行，在这里告一段落。'
        : r.state === 'lost'
          ? m.name + '守着停下的队伍。'
          : m.name + '和' + r.family.leader + '一起抵达了' + r.world.home + '。'
    const child = passed
      ? r.foalName +
        (this.passedLesson
          ? '会带着「' + lessonNames[this.lesson] + '」领队。'
          : '给下一代留下了一处歇脚地。')
      : !r.foal
        ? '它们的家谱上，仍有' + r.foalName + '的名字。'
        : r.foalName + '还有机会再试一次。'
    return {
      ending,
      mentor: { ...m },
      lesson: this.lesson,
      entries: this.entries.slice(),
      epilogue: end + child,
      next,
    }
  }
}
function validMentor(m: Mentor, id: Realm) {
  const h = habitats[id]
  return (
    !!m &&
    m.type === h.type &&
    (h.names as readonly string[]).includes(m.name) &&
    [1, 2, 3].includes(m.years) &&
    Number.isInteger(m.trust) &&
    m.trust >= 0 &&
    m.trust <= 100
  )
}
export function validLegacy(l: Legacy, id: Realm) {
  const h = habitats[id]
  return (
    !!l &&
    !!h &&
    validMentor(l.mentor, id) &&
    typeof l.haven === 'boolean' &&
    (l.missing === undefined || (l.haven && isFamilyName(id, l.missing))) &&
    (l.sheltered === undefined || (l.haven && typeof l.sheltered === 'boolean')) &&
    Number.isInteger(l.chapter) &&
    l.chapter > 0 &&
    l.chapter < 1e8 &&
    ['none', 'guard', 'guide'].includes(l.lesson) &&
    Array.isArray(l.marks) &&
    l.marks.length <= 10 &&
    l.marks.every(
      (m) =>
        m &&
        m.type === h.type &&
        (h.names as readonly string[]).includes(m.name) &&
        Number.isInteger(m.generation) &&
        m.generation > 0 &&
        m.generation <= 1e7 &&
        [1, -1].includes(m.side) &&
        [anchor, alternative].includes(m.at) &&
        ['guide', 'rest', 'farewell', 'guard'].includes(m.kind)
    )
  )
}
export function validChronicle(c: Chronicle, w: Realm, distance: number) {
  const safe = (s: string) =>
    typeof s === 'string' && s.length > 0 && s.length <= 180 && !/[<>&"'\x00-\x1F]/.test(s)
  return (
    !!c &&
    validLegacy(c.next, w) &&
    validMentor(c.mentor, w) &&
    ['rest', 'together', 'farewell', 'lost'].includes(c.ending) &&
    ['none', 'guide', 'guard'].includes(c.lesson) &&
    safe(c.epilogue) &&
    Array.isArray(c.entries) &&
    c.entries.length <= 60 &&
    c.entries.every(
      (e, i) =>
        e &&
        Number.isInteger(e.at) &&
        e.at >= (c.entries[i - 1]?.at ?? 0) &&
        e.at <= distance &&
        safe(e.title) &&
        safe(e.text) &&
        (e.choice === undefined || safe(e.choice)) &&
        ['share', 'learn', 'danger', 'memory', 'home', 'life'].includes(e.kind)
    )
  )
}
