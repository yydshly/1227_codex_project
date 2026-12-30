'use strict'

const stages = [
  [
    '迁徙起点',
    '1.1 — 1.4',
    'danger',
    '迁徙故事 · 谁留在最后',
    '除了向前走，还能为谁停下？',
    '保留五章迁徙。红区出现时要侧移，越过倒木要看时机，进入俯视猎场后要守队或抢收。故事把决定交回玩家手里。',
    '遇险时选择谁留在队尾。抵达后翻看章节档案，下次再带同一家族出发，寻找上一趟留下的印记。',
    'flow',
    '查看交互流程',
  ],
  [
    '自由生存',
    '1.5 — 1.6',
    'meal',
    '母狮狩猎 · 第一餐',
    '离开固定路线，先做什么？',
    '给角马和母狮不同的生存目标。角马带栗子找水、招募同伴、收集筑巢用的干草。母狮要借高草潜行，带着猎物避开鬣狗。',
    '同一片水边，对角马是补给点，对母狮却是猎场。第一次回巢分食后，幼狮麦粒就能跟着母亲出发。',
    'flow',
    '对比两种开局',
  ],
  [
    '家族传承',
    '1.7 — 2.0',
    'lineage',
    '家族志 · 世代与成员',
    '如果每一代都要重新喂养呢？',
    '给幼崽安排学习、赶猎和独猎。长辈可以合围、留守或护送。家族志记录成员的性格、经历和去向。',
    '前四代有各自的旅程。从第五代起，上一代的选择、家族旧约与草原压力一起影响任务。孩子独猎带回的猎物也能改变传承。',
    'logic',
    '查找家族与生态模块',
  ],
  [
    '长途探索',
    '2.1 — 2.3',
    'road-hunt',
    '沿途相遇 · 夜间捕猎',
    '怎样让熟悉的路值得再走？',
    '改变任务落点与完成方式，允许家人代办部分行程。安全的长途可以快行，经过水源能顺路补给。',
    '路遇陷入泥里的小象，可以停下救援、呼唤母象，或继续赶路。帮助过的白鹭还可能在隔天或下一代带路。',
    'history',
    '阅读设计取舍',
  ],
  [
    '两岸迁居',
    '2.4 — 2.6',
    'cross-bank',
    '河谷湿地 · 全家上岸',
    '过河之后，原来的家还在吗？',
    '把渡口标在菜单和地图上，迁居途中加入水流、旁白和取舍。湿地的洪峰、领地争夺与水下伏击改变落脚点。',
    '离开的区域暂停，家族成员与成长随行。猎手也会受伤或死亡，原来的领地可能出现新的占领者。',
    'media',
    '观看两岸实录',
  ],
  [
    '网页发行',
    '2.7.0',
    'confirm',
    '存档管理 · 恢复前核对',
    '从链接开始，怎样带走自己的家族？',
    '官网串起试玩、更新与玩家反馈。家族保存在本机，换设备前可把两支家族、迁徙手记和中途进度一起导出。',
    '试玩到首次交班，导出后可在兼容的完整版续玩。验收时发现无历史存档的测试样例不一致，已改为调用正式交班逻辑生成样例。',
    'dev',
    '阅读发行与复验记录',
  ],
]
const byId = (id) => document.getElementById(id)
const group = document.querySelector('.periods')
const buttons = stages.map(([name, v], i) => {
  const button = document.createElement('button')
  button.innerHTML = '<span>0' + (i + 1) + '</span>' + name
  button.title = 'v' + v
  button.onclick = () => selectStage(i)
  group.append(button)
  return button
})
function selectStage(i) {
  const [, version, frame, caption, question, decision, effect, section, label] = stages[i]
  buttons.forEach((button, n) => button.setAttribute('aria-pressed', String(n === i)))
  byId('frame').src = 'game/docs/fieldbook/media/' + frame + '.jpg'
  byId('frame').alt = caption
  byId('frameText').textContent = caption
  byId('version').textContent = 'v' + version
  byId('question').textContent = question
  byId('decision').textContent = decision
  byId('effect').textContent = effect
  byId('detail').href = 'game/docs/index.html#' + section
  byId('detail').textContent = label + ' ↗'
}
selectStage(0)

const slider = byId('generation')
const [previous, next] = document.querySelectorAll('.move button')
const modes = Array.from(byId('strategy').children)
let mode = 'solo'
function repeated(rows, i) {
  if (i === 0) return []
  return rows[i].jobs.filter((job) => rows[i - 1].jobs.includes(job))
}
function counts(rows) {
  // 2.0 used fixed sites. 2.1 may assign different names to the same point.
  const keys = rows.flatMap((r) => (r.xy ? r.xy.map((point) => point.join(',')) : r.places))
  return [new Set(keys).size, rows.filter((_, i) => repeated(rows, i).length > 0).length]
}
function plot(id, before, after, total) {
  byId(id).innerHTML = [before, after]
    .map(
      (value, i) =>
        '<div><span>v2.' +
        i +
        '</span><div class="line"><div style="width:' +
        (value / total) * 100 +
        '%"></div></div><b>' +
        value +
        '</b></div>'
    )
    .join('')
}
function drawStudy() {
  modes.forEach((b) => b.setAttribute('aria-pressed', String(mode === b.dataset.team)))
  const before = counts(routesByRun[mode + '20'])
  const after = counts(routesByRun[mode + '21'])
  plot('places', before[0], after[0], 60)
  plot('overlap', before[1], after[1], 19)
  drawGeneration()
}
function drawGeneration() {
  const i = Number(slider.value) - Number(slider.min)
  byId('num').textContent = slider.value
  previous.disabled = slider.value === slider.min
  next.disabled = slider.value === slider.max
  const older = routesByRun[mode + '20']
  const newer = routesByRun[mode + '21']
  byId('pair').innerHTML = [older, newer]
    .map((rows, version) => {
      const r = rows[i]
      const shared = repeated(rows, i)
      const path = r.jobs
        .map(
          (job, k) =>
            '<li><span>' +
            r.places[k] +
            '</span><strong class="' +
            (shared.includes(job) ? 'repeat' : '') +
            '">' +
            job +
            '</strong></li>'
        )
        .join('')
      return (
        '<article><small>v2.' +
        version +
        '　/　领队 ' +
        r.leader +
        '</small><h4>' +
        r.chapter +
        '</h4><p>选择「' +
        r.choice +
        '」</p><ol>' +
        path +
        '</ol></article>'
      )
    })
    .join('')
  const count = repeated(older, i).length
  byId('result').textContent =
    i === 0
      ? '这是本次对照的起点。往后翻一代，就能看到哪些动作接连出现。'
      : '和第 ' +
        (i + 10) +
        ' 代相比，2.0 有 ' +
        count +
        ' 种动作重复，2.1 有 ' +
        repeated(newer, i).length +
        ' 种。' +
        (newer[i].help.some(Boolean) ? '本代的 2.1 路线包含家人代办的站点。' : '')
}
modes.forEach(
  (b) =>
    (b.onclick = () => {
      mode = b.dataset.team
      drawStudy()
    })
)
slider.oninput = drawGeneration
previous.onclick = () => {
  slider.stepDown()
  drawGeneration()
}
next.onclick = () => {
  slider.stepUp()
  drawGeneration()
}
drawStudy()
