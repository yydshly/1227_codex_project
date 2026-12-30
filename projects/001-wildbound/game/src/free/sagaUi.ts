import { roadJournal } from './road'
import { child, dist, type Savanna } from './model'
import { mark, safe, who } from './panelKit'
import { assistance, sagaInfo } from './saga'
import { taleFor, jobs, type Job } from './sagaBook'
import { habitat, stopAt } from './territory'
import { denOptions } from './settlement'
import { actorLink } from './lineageUi'
import { reserveButton } from './prideUi'
import type { Journey } from './generations'

type FamilyStory = NonNullable<ReturnType<typeof sagaInfo>>

const actions: Record<Job, string> = {
  seep: '辨泉',
  break: '开火道',
  circle: '分群',
  escort: '接回同伴',
  drive: '引斑马',
  shelter: '挡风',
  echo: '回应',
  guard: '守护',
  herd: '避兽群',
  storm: '躲雷雨',
  trail: '追踪',
  quiet: '静候',
  relay: '衔取',
  deliver: '送达',
}
// Match the same action phrases shown in the log and the on-site prompt.
export const familyActions = new Map(
  (Object.keys(jobs) as Job[]).map((job) => [jobs[job], job === 'echo' ? '倾听' : actions[job]])
)
familyActions.set('陪长辈歇脚', '歇脚')
familyActions.set('传授经验', '传授')
// Offer both alternatives before committing. Navigation remains a separate decision.
function choices(s: Savanna, story: FamilyStory) {
  const saga = s.eco!.saga!
  const plans = taleFor(saga).plans
  const hungry =
    s.pride && s.eco?.stock && story.options.every((o, i) => o.blocked && plans[i].price === 'food')
  return `<div class="f-decide"><b>为家族选一条路</b><small>点选后即生效，本代不可更改</small></div>
  ${hungry ? reserveButton(s, true) : ''}
  <div class="f-paths">${story.options
    .map((o, i) => {
      const at = stopAt(s, 0, i === 0 ? 0 : 1) ?? s.sites[o.site]
      const ground = habitat(s, 0, i === 0 ? 0 : 1)
      const blocked = o.blocked
      const tasks = plans[i].jobs.map((job) => actions[job]).join(' → ')
      return `<button class="f-path" type="button" data-free="path:${i}" aria-keyshortcuts="${i + 1}" ${blocked ? 'disabled' : ''}>
      <span class="f-path-head"><i>${i + 1}</i><b>${safe(o.label)}</b>${mark('right')}</span>
      <span class="f-path-place">${mark(ground ? ({ ash: 'campfire', reed: 'pond', grove: 'grove', salt: 'salt', trail: 'paw' } as const)[ground] : at.kind)}${safe(at.name)} · ${Math.round(dist(s.animals[0], at))} m</span>
      <span class="f-path-tasks">${mark('trail')}${tasks}</span>
      <span class="f-path-cost">${mark('threat')}${safe(o.cost)}${blocked ? ` · ${safe(blocked)}` : ''}</span>
      <span class="f-path-gain">${mark('leaf')}${safe(o.effect)}</span>
     </button>`
    })
    .join('')}</div>
  <p class="f-path-help"><span>按 1 或 2 也可选择。</span>${saga.arc ? '完成第一站后，回手记看看谁能帮你。' : '第五代起，幼崽在家族挑战中成长，无须再做两次野外实践。'}</p>`
}

function mentorNote(s: Savanna) {
  const e = s.eco!,
    saga = e.saga!
  if (!child(s)) return ''
  if (saga.mentor === 0) return '幼崽已经学会了家族经验。'
  if (saga.mentor) return '陪在孩子身边，完成传授后食物和水分各消耗 6 点。'
  const condition = s.pride
    ? '分食三份、无余肉，让幼狮看过捕猎或自己带回猎物。'
    : '教会幼崽本领，亲密达到 60。'
  return (
    (e.dodge ? '' : '按 Q 陪练，或继续探索。') +
    '想加快成长，可以回家按 E 传授经验。' +
    condition +
    '食水各至少 20 点，陪伴 6 秒，完成后各消耗 6 点。'
  )
}

function homeward(s: Savanna) {
  if (s.status !== 'playing') return ''
  if (s.eco?.saga?.resettled)
    return `<p class="f-planned">${mark('den')}已迁居 · ${safe(s.sites[s.home].name)}</p>`
  const q = denOptions(s)
  if (!q) return ''
  const moving = s.eco?.saga?.moving === q.next.id
  const choice = (move: boolean) => {
    const place = move ? q.next : q.home
    const blocked = move && !!q.blocked
    return `<button type="button" data-free="settle:${move ? 'new' : 'home'}" ${blocked ? 'disabled' : ''}>
      <b>${mark(move ? 'pin' : 'den')}${move ? '迁居' : '留守'} · ${safe(place.name)}${mark('right')}</b>
      <span>${Math.round(dist(s.animals[0], place))} m · ${move ? (moving ? '继续前往新巢' : '抵达后迁居') : moving ? '取消迁居并返回' : '回到原家园'}</span>
    </button>`
  }
  return `<section class="f-homeward">
    <h4>去哪儿交班</h4>
    <p>${safe(q.why)}</p>
    <p class="f-move-cost">迁居代价 · ${safe(q.cost)}</p>
    ${q.blocked ? `<p class="f-move-blocked">${safe(q.blocked)}</p>` : ''}
    <div>${choice(false)}${choice(true)}</div>
  </section>`
}

function selected(s: Savanna, story: FamilyStory, j: Journey, guide: string, index: 0 | 1) {
  const o = story.options[index]
  const underway = j.done < j.stages.length
  const head = underway ? j.step : j.ready ? '准备交班' : '陪伴幼崽长大'
  const progress = [...new Set([story.progress, j.hint].map((t) => t.replace(/ · L 可分工$/, '')))].filter(
    (t) => t && t !== head && t !== story.result && !(t === '先低吼让幼狮跟随' && j.hint.startsWith('低吼让'))
  )
  const offer = assistance(s)
  const trail = s
    .eco!.route.map((id, i) => safe((stopAt(s, i) ?? s.sites[id]).name))
    .filter((v, i, all) => !i || v !== all[i - 1])
  return `<div class="f-taken"><span>${mark('trail')} 家族选择</span><b>${safe(o.label)}</b></div>
    <div class="f-next-step"><div><h4>${safe(head)}</h4>${progress.map((t) => `<p>${safe(t)}</p>`).join('')}</div>${guide}</div>
    ${!underway ? homeward(s) : ''}
    ${
      offer
        ? `<div class="f-kin-offer">
      <div><b>${mark('care')}也可以请家人接手</b><p>${safe(offer.detail)}</p>
      ${offer.blocked ? `<small>${safe(offer.blocked)}</small>` : ''}</div>
      <button type="button" data-free="assist" ${offer.blocked ? 'disabled' : ''}>${safe(offer.label)}${mark('right')}</button>
    </div>`
        : ''
    }
    ${j.stages.length ? `<ol class="f-chapters">${j.stages.map((stage, i) => `<li class="${i < j.done ? 'complete' : i === j.done ? 'now' : ''}"><i>${i < j.done ? mark('check') : i + 1}</i>${safe(stage)}</li>`).join('')}</ol>` : ''}
    ${trail.length ? `<p class="f-planned">${mark('pin')}${trail.join(' → ')}</p>` : ''}
    ${!underway && !j.ready && child(s) ? `<p class="f-muted">${mentorNote(s)}</p>` : ''}
    ${underway && j.detail && ![j.hint, story.cause, story.progress].includes(j.detail) ? `<p class="f-muted">${safe(j.detail)}</p>` : ''}
    ${s.eco?.dodge ? `<p class="f-planned">${mark('shield')}${s.eco.dodge === 'ready' ? '幼崽可以闪避一次袭击' : '幼崽已躲过一次袭击'}</p>` : ''}
    <div class="f-next-life">${story.result ? `<p><b>故事结局</b>${safe(story.result)}</p><p><b>留下的改变</b>${safe(o.effect)}</p>` : `<p><b>代价</b>${safe(o.cost)}</p><p><b>完成后</b>${safe(o.effect)}</p>`}</div>`
}
export function familyPage(s: Savanna, j: Journey, guide: string) {
  const e = s.eco,
    saga = e?.saga,
    story = sagaInfo(s),
    k = child(s)
  if (!e || !saga || !story) return ''
  const selectedPath = saga.choice
  const records = story.history
  const previous = e.chronicle.filter(
    (t) => !t.includes('选择「') || !saga.records.some((r) => t.startsWith('第 ' + r.gen + ' 代 · '))
  )
  return `<section class="f-journey f-story">
    <div class="f-journey-top"><h3>第 ${s.generation} 代 · ${safe(story.title)}</h3><span>${k ? who(k) + ' · 成长 ' + Math.floor(j.age) + '%' : '等待幼崽'}</span></div>
    <div class="f-age-bar"><i style="width:${Math.min(100, Math.max(0, j.age))}%"></i></div>
    <p class="f-cause">${actorLink(s, saga.arc?.actorId)}${safe(story.cause)}</p>
    ${selectedPath === -1 ? choices(s, story) : selected(s, story, j, guide, selectedPath)}
    <details class="f-chronicle"><summary>沿途相遇 · ${s.road?.quiet ? '已关闭' : '行进中可遇见'}</summary><p>安全长路按 C 切换快行。途中按 1、2 选择或继续赶路。孩子会记住亲历的事，最近一次成功的经历会在交班后生效。</p>${roadJournal(
      s
    )
      .map((t) => `<p>${safe(t)}</p>`)
      .join(
        ''
      )}<button type="button" class="f-formation f-glass" data-free="road:quiet">${s.road?.quiet ? '开启沿途相遇' : '暂时关闭沿途相遇'}</button></details>
    ${records.length ? `<details class="f-chronicle"><summary>历代选择 · ${records.length} 段</summary>${records.map((t) => `<p>${safe(t)}</p>`).join('')}</details>` : ''}
    ${previous.length ? `<details class="f-chronicle"><summary>家族记忆 · ${previous.length} 段</summary>${previous.map((t) => `<p>${safe(t)}</p>`).join('')}</details>` : ''}
  </section>`
}

export const familyHelp = [
  [
    'trail',
    '长途快行 · C',
    '从第二代起，点长途路标后会在安全时快行，遇险、接近目标或自己移动时恢复常速。按 C 可关闭。',
  ],
  [
    'paw',
    '沿途相遇 · 1 / 2',
    '路上的相遇可以忽略。选择后会自动靠近，留在青圈内，或等提示亮起按 E。事情结束后会继续赶路。',
  ],
  [
    'trail',
    '家族抉择 · L',
    '点任务条打开手记。先看两条路的代价和回报，再点选或按 1、2 决定。家族的决定与草原上的水草变化会影响后代。',
  ],
  [
    'care',
    '分头行动 · L',
    '第十一代起，有些旅程走过第一站后，家人可以接手第二站。按 L 查看代价，或自己继续赶路。谁去做，会改变家人的记忆。',
  ],
  ['well', '旱地辨泉 · R', '找一找有青苔的地方。按 R 换一处，选中后走进青圈挖水。'],
  ['campfire', '开隔火带 · R', '到缺口等候。等火线收进青圈，按 R 扑灭火星，再赶往下一处。'],
  [
    'herd',
    '兽群分流 · R',
    '先到一侧按 R 呼引，留在圈里等它们跟上，再去另一侧。先引瞪羚能补水，先引角马能让草甸恢复。',
  ],
  ['herd', '接回同伴 · R', '先靠近掉队的同伴，再沿青圈带它回来。它跟不上时，停下等一等，或按 R 呼唤。'],
  ['paw', '引斑马归群', '跟着青圈绕到斑马后侧，把它往草甸引。它转弯时，跟着调整位置。'],
  ['shield', '替孩子挡风', '走向来风一侧的青圈，用身体护住孩子。风向改变时要换边，守住两阵风。'],
  [
    'pin',
    '带孩子前往 · E',
    '点浅绿路标前往目标。把孩子带到身边，按 E 或点屏幕上的提示开始。任务完成后回手记看改变。',
  ],
  [
    'signal',
    '听声与守卫 · R',
    '听到呼唤，或等鬣狗伏低，提示亮起再按 R。听声时回应三次，守卫时驱赶两只鬣狗。',
  ],
  [
    'threat',
    '躲兽群与雷雨',
    '在倒计时结束前赶到青圈里，待到危险过去。连续三波，躲过其中两波。每一波都有新的安全位置。',
  ],
  [
    'paw',
    '足迹、静候与补给',
    '限时找到三段金色足迹。静候时原地不动七秒。第十一代起，孩子本代亲历过成功的相遇，静候减半。运送补给时，带孩子赶往下一站，按 E 交付。',
  ],
  [
    'care',
    '陪伴成长 · E 与 Q',
    '幼崽在家族挑战中成长，不再需要两次野外实践。完成旅程后，还可以回家传授经验或陪幼崽追逐。追逐时跑出金圈，三回躲开两次。',
  ],
]

export function familyPrelude(s: Savanna) {
  const story = sagaInfo(s)
  if (!story) return ''
  return `<section class="f-prelude"><h3>${mark('atlas')} 第 ${s.generation} 代 · ${safe(story.title)}</h3><p>${safe(story.cause)}</p>${story.history[0] ? `<small>${safe(story.history[0])}</small>` : ''}</section>`
}
