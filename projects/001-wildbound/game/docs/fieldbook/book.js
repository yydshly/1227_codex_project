'use strict'
// All paths resolve from docs/index.html. Plain scripts also run over file://.
const one = (s) => document.querySelector(s)
const all = (s) => Array.from(document.querySelectorAll(s))
const pad = (n) => String(n).padStart(2, '0')
const press = (buttons, active) =>
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === active)))
const sourceBase = one('meta[name="source-base"]')?.content || '../'
const listFiles = (paths) =>
  paths.map((path) => '<a href="' + sourceBase + path + '" title="' + path + '">' + path + '</a>').join('')
const worlds = [
  ['savanna', '非洲大迁徙', '角马一家跃过河流'],
  ['tundra', '冰雪远征', '极光下的驯鹿'],
  ['ocean', '深蓝洄游', '深海中的鲸群'],
  ['sky', '天空之路', '飞越群山的候鸟'],
  ['ancient', '生命纪元', '穿过密林的三角龙'],
]
let artIndex = 0
all('.reel button').forEach(
  (button, i) =>
    (button.onclick = () => {
      artIndex = (artIndex + (i ? 1 : -1) + worlds.length) % worlds.length
      const [id, name, desc] = worlds[artIndex]
      const image = one('#art')
      image.src = '../public/art/' + id + '.webp'
      image.alt = name + '章节原画，' + desc
      one('#art-name').textContent = name
      one('#folio').textContent = pad(artIndex + 1) + ' / 05'
    })
)

// Each stop pairs a captured frame with the input and its downstream result.
const walks = [
  {
    name: '母狮狩猎',
    icon: 'M3 10Q12 -2 21 10Q12 22 3 10ZM9 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M12 1v3m0 12v4',
    files: ['src/free/pride.ts', 'src/free/prideWork.ts', 'tests/prideWork.test.ts'],
    steps: [
      [
        'lion',
        '循着气味靠近',
        '从「母狮狩猎」出发。空格潜行，R 嗅探，借高草靠近雪耳。',
        '箭头变绿，出现「可猛扑」再按 J。过早暴露会惊动猎物。',
        '狮穴外的第一场狩猎',
      ],
      [
        'return',
        '护食回巢',
        '猎获后点狮穴标牌。鬣狗逼近时按 F 低吼，必要时按 J 反扑。',
        '携带猎物时要护住食物。交战受伤会影响后续移动与搏斗。',
        '草丛里的争夺',
      ],
      [
        'meal',
        '和麦粒分食',
        '回巢按一次 E，留在幼狮身旁。第一餐后按 F 叫它跟上。',
        '靠近即可连续分食。幼狮随后能跟随母亲离开巢穴，开始学习。',
        '母狮与幼崽的第一餐',
      ],
      [
        'trial',
        '把猎场交给孩子',
        '幼狮成长到 30% 可在 G 族群页安排赶猎。到 55% 后，条件允许时按 T 派它独猎。',
        '猎获回巢记入试猎。试猎成绩、本代旅程与成年条件满足后，回巢交班，猎物种类影响传下的本领。',
        '与幼狮一起试猎',
      ],
    ],
  },
  {
    name: '角马安家',
    icon: 'M3 10 12 3l9 7M5 9v11h14V9M9 20v-6h6v6',
    files: ['src/free/life.ts', 'src/free/herdWork.ts', 'tests/gnu-family.test.ts'],
    steps: [
      [
        'opening',
        '带栗子找到同伴',
        '从「角马安家」出发。点地面或用方向键移动，靠近斑马按 R 招募。',
        '队伍壮大后按 G 分工。派同伴采草要等它带回草束才有补给，警戒同伴能预警并替家人挡伤。',
        '草原上的角马家庭',
      ],
      [
        'water',
        '让幼崽学会生存',
        '水边按 E 饮水，在青穗坡采两份干草。按 M 标出双树家园，抵达后按 E 筑巢。',
        '共同饮水能学识水，在不同草地采食能学寻草。用 L 查看本代旅程与成长条件。',
        '和同伴一起补水',
      ],
      [
        'atlas-flank',
        '护幼，还是夹击',
        '按 Z 切换阵形。按 J 冲撞，猎手失衡时靠近按 K 追击，也可以带队撤退。',
        '每次近战消耗 19 体力。家人和猎手都可能死亡，空出的领地可能被接管。安全时按 I 疗伤。',
        '同伴协助迎击猎手',
      ],
      [
        'preview-end',
        '回家完成交班',
        '完成旅程、成年并学会本领。亲密至少 60，队伍至少 3 只，食物和水分各至少 35，回家按 E。',
        '网页版试玩在首次交班停下，可导出进度。兼容完整版能够由下一代领队继续。',
        '试玩版交班页 · 验收样本',
      ],
    ],
  },
  {
    name: '两岸迁居',
    icon: 'M2 6q2 2 5 0t5 0t5 0t5 0M2 12q2 2 5 0t5 0t5 0t5 0M2 18q2 2 5 0t5 0t5 0t5 0',
    files: ['src/free/crossing.ts', 'src/free/delta.ts', 'tests/crossing.test.ts'],
    steps: [
      [
        'play',
        '从菜单找到渡口',
        '点绿色「草原 ⇄ 湿地」，再选角马或母狮。已有家族可在游戏中按 Y。',
        '选择家族后开启渡口导航。抵达并确认迁居，才开始渡河。',
        '主菜单 · 跨区迁居入口',
      ],
      [
        'atlas-world',
        '确认目的地',
        'N 看世界地图，M 看区域地图，小地图双波纹标出渡口。前往南岸浅滩。',
        '两岸共用同一家族。地图提供路线，过河镜头开始前仍在原来的岸上。',
        '世界地图 · 两岸的连接',
      ],
      [
        'cross-croc',
        '在水中作决定',
        '鳄鱼、落单幼崽、涨水或邻群可能拦路。点选答案或按 1、2，比较本页下方的鳄鱼事件。',
        '渡河使用家族副本。只以两岸为存档点，抉择记入资源与记忆，避免把镜头坐标存成角色位置。',
        '水面起伏与队尾的鳄鱼',
      ],
      [
        'cross-bank',
        '在千羽湿地落脚',
        '上岸按 M 找巢，留意上游裂石河谷与下游湿地的水势。回草原走回风渡。',
        '原区暂停。家族成员、代数和成长随行，洪水、领地与水下伏击改变安家条件。',
        '湿地上岸镜头',
      ],
    ],
  },
  {
    name: '五章迁徙',
    icon: 'M2 18 8 7l5 8 4-6 5 9H2ZM14 5h6m-3-3 3 3-3 3',
    files: ['src/session.ts', 'src/core/run.ts', 'tests/story.test.ts'],
    steps: [
      [
        'game-savanna',
        '选择章节与领队',
        '点「开始迁徙」，从五章中任选一章。每章可选四位领队。这里以非洲大迁徙的角马为例。',
        '普通迁徙延续本章领队的家族，带着幼崽和长辈出发。它和自由生存的角马档案彼此独立。',
        '带领队伍穿过金草旷野',
      ],
      [
        'attack',
        '先移出红色锁定区',
        '猎手锁定时横向移动，保持在红区外直至倒计时结束。',
        '跳跃躲不开扑击。看清地面预警，可以少损失队员。',
        '扑击预警',
      ],
      [
        'jump',
        '看准时机越障',
        '看到「现在跳跃」按 J，或点跳跃按钮。',
        '同一个动作键会随场景变化。越障看时机，切换到俯视猎场则用于冲撞。',
        '越过倒木',
      ],
      [
        'defend',
        '护住队伍',
        '猎场里用摇杆或方向键自由移动，按 J 冲撞拦截，守住三波扑击。',
        '另一类俯视挑战是限时抢收五份补给。完成后队伍继续前进。',
        '俯视猎场 · 防守',
      ],
      [
        'danger',
        '决定谁留在最后',
        '故事暂停时读清代价再选择。抵达雨季草甸后，在章节档案回看。',
        '再次选择同一领队的家族，过去的选择会改变下一代看到的印记。',
        '途中抉择 · 谁留在最后',
      ],
    ],
  },
  {
    name: '存档与反馈',
    icon: 'M5 4h12l3 3v13H4V4h1ZM8 4v6h8V4M8 20v-6h8v6',
    files: ['src/ui/vault.ts', 'src/platform/portable.ts', 'scripts/web-check.py'],
    steps: [
      [
        'vault',
        '导出全部进度',
        '在主菜单点「存档与迁移」，或由官网进入 /play/#saves。换浏览器或换域名前先导出。',
        '四项进度存在当前浏览器。导出为本机 JSON 文件，不会自动同步到其他设备。',
        '存档与迁移 · 四项进度',
      ],
      [
        'damage',
        '发现异常先保留原件',
        '主档损坏时先下载异常原件，再选择可读的备份。遇到多标签冲突，先导出尚未保存的进度。',
        '异常项目暂停覆盖。确认恢复会保留隔离原件，避免新游戏悄悄替换损坏存档。',
        '损坏样本 · 保护与恢复',
      ],
      [
        'confirm',
        '核对预览再恢复',
        '在目标版本导入文件，核对家族、代数和迁徙进度后确认。',
        '校验失败会拒绝写入。仅恢复迁徙手记而未带中途进度时，旧的中途进度也会被清除。',
        '存档恢复前的确认页',
      ],
      [
        'feedback',
        '反馈问题与更新',
        '官网 /#feedback 填写复现步骤，取得回执。离线时先留草稿，联网后再提交。',
        '来信由服务端保存，和本机家族分开。新版本在主菜单提示，玩家决定何时切换。',
        '网页试玩 · 玩家反馈',
      ],
    ],
  },
]
let route = 0
let step = 0
one('.routes').innerHTML = walks
  .map(
    (w) =>
      '<button type="button"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      w.icon +
      '"/></svg>' +
      w.name +
      '</button>'
  )
  .join('')
const routes = all('.routes button')
function go(r, n) {
  route = r
  step = n
  press(routes, r)
  const w = walks[r]
  const [id, title, action, outcome, caption] = w.steps[n]
  const still = one('#still')
  still.src =
    (['lion', 'cross-croc', 'opening'].includes(id) ? '../release/press/' : 'fieldbook/media/') + id + '.jpg'
  still.alt = caption
  one('#caption').textContent = caption
  one('#count').textContent = pad(n + 1) + ' / ' + pad(w.steps.length)
  const container = one('#steps')
  if (container.dataset.route !== String(r)) {
    container.dataset.route = r
    container.innerHTML = w.steps
      .map((s, i) => '<button><span>' + pad(i + 1) + '</span>' + s[1] + '</button>')
      .join('')
    all('#steps button').forEach((b, i) => (b.onclick = () => go(r, i)))
    one('#files').innerHTML = listFiles(w.files)
  }
  press(all('#steps button'), n)
  one('#change').innerHTML =
    '<h3>' + title + '</h3><p>' + action + '</p><p><strong>后续影响</strong> ' + outcome + '</p>'
  one('.next-step').textContent = n === w.steps.length - 1 ? '重看路线 ↺' : '下一步 →'
}
routes.forEach((button, i) => (button.onclick = () => go(i, 0)))
one('.next-step').onclick = () => go(route, (step + 1) % walks[route].steps.length)
go(0, 0)
const choices = all('.options button')
choices.forEach(
  (btn, i) =>
    (btn.onclick = () => {
      press(choices, i)
      one('#consequence').innerHTML = i
        ? '<b>体力 −16　亲密 +3</b><p>领队激起一片水花，孩子紧跟着冲了过去。</p>'
        : '<b>饱食 −6　亲密 +8</b><p>贴着芦苇走，鳄鱼错过了最后一双脚。</p>'
    })
)

// The module directory is intentionally kept separate from runtime imports.
const modules = [
  [
    '菜单与入口',
    '官网 / 主菜单 / 试玩边界',
    'Vite 从 index.html 启动游戏。发行脚本另生成官网，在 /play/ 注入版本标记。更改首屏时分别检查官网和游戏主菜单。',
    'index.html src/main.ts src/ui/menu.ts src/platform/edition.ts site/client/index.html scripts/web-release.mjs scripts/web-check.py',
  ],
  [
    '章节迁徙',
    '五章 / 队伍 / 选择与足迹',
    'Session 驱动 Journey。固定步进更新队伍、路线和故事，镜头与界面读取结果。新增世界先对照章节数据，再测断点恢复。',
    'src/session.ts src/data/index.ts src/data/savanna.ts src/core/run.ts src/core/checkpoint.ts src/core/story.ts src/core/family.ts src/core/flock.ts src/view/panorama.ts tests/story.test.ts tests/checkpoint.test.ts',
  ],
  [
    '自由生存',
    '角马 / 母狮 / 成长与分工',
    '输入经 play 和 life 分发，simulation 推进世界。角马的警戒、采食与母狮的分食、出猎分开处理。改成长速度要同时检查亲密、试猎和交班。',
    'src/free/play.ts src/free/simulation.ts src/free/life.ts src/free/learning.ts src/free/herdWork.ts src/free/pride.ts src/free/prideWork.ts tests/gnu-family.test.ts tests/pride-family.test.ts tests/prideWork.test.ts',
  ],
  [
    '家族与生态',
    '交班 / 记忆 / 支路与沿途相遇',
    '生态压力和家族事件参与后续故事选择。查看家族志核对成员及去向，再比较不同家族的支路。长途快行和顺路补给独立处理。',
    'src/free/generations.ts src/free/lineage.ts src/free/saga.ts src/free/ecology.ts src/free/road.ts src/free/provisions.ts tests/lineage.test.ts tests/saga.test.ts tests/road.test.ts tests/provisions.test.ts',
  ],
  [
    '两岸与迁居',
    '地图 / 渡口 / 洪峰与鳄鱼',
    '小地图定位危险，区域图导航，世界图展示两岸。crossing 管选择和结算，crossArt 负责镜头画面，delta 与 river 处理湿地规则。',
    'src/free/atlas.ts src/free/panelMap.ts src/free/panelMarkers.ts src/free/crossing.ts src/free/crossArt.ts src/free/crossHud.ts src/free/delta.ts src/free/river.ts tests/crossing.test.ts tests/delta.test.ts',
  ],
  [
    '搏斗与领地',
    '失衡 / 追击 / 伤势与接管',
    '检查攻击时机、队友是否有空支援、治疗资源和猎手倒下后的接管。用同一只猎手的前后状态核对伤势。',
    'src/free/combat.ts src/free/territory.ts src/free/territoryArt.ts tests/territory.test.ts tests/tactics.test.ts',
  ],
  [
    '画面与声音',
    '镜头 / 动物 / 音轨和旁白',
    '逻辑按固定时间步推进，画面按设备渲染。调整渡河时，对照分段旁白、字幕、浅滩水声与脚步进入的时机。',
    'src/free/view.ts src/free/camera.ts src/free/actors.ts src/free/actorsPride.ts src/platform/audio.ts src/data/narration.ts design/README.md tests/art.test.ts',
  ],
  [
    '存档与迁移',
    '本机数据 / 异常保护 / JSON',
    '四个本机键为 wildbound:savanna:1、wildbound:pride:1、wildbound:fieldbook:1 和 wildbound:checkpoint:1。整包 wildbound-family 使用 schema 1 和 SHA-256 校验。改格式要兼容旧文件，并覆盖冲突和中断恢复。',
    'src/platform/vault.ts src/platform/portable.ts src/platform/migration.ts src/free/save.ts src/ui/vault.ts tests/vault.test.ts scripts/web-check.py',
  ],
  [
    '网页发行',
    '版本 / 离线重开 / 反馈服务',
    '主菜单检查更新，缓存完整后可离线重开游戏。POST /api/feedback 写入 DATA_DIR 下的 letters.sqlite，服务按 90 天清理历史来信。反馈回执无法反映次日留存。',
    'site/client/field.js site/server.mjs site/db.mjs site/feedback.mjs site/notes.json site/play-worker.js src/platform/updates.ts scripts/service.mjs scripts/web-zip.py scripts/web-check.py',
  ],
]
one('#modules').innerHTML =
  modules
    .map(
      ([title, keywords, desc, paths], i) =>
        '<details><summary><small>' +
        pad(i + 1) +
        '</small><b>' +
        title +
        '</b><span>' +
        keywords +
        '</span></summary><div><p>' +
        desc +
        '</p><div class="paths">' +
        listFiles(paths.split(' ')) +
        '</div></div></details>'
    )
    .join('') + '<p hidden>没有匹配的模块，试试“存档”“渡口”或“saga”。</p>'
const search = one('input[type=search]')
search.oninput = () => {
  const query = search.value.trim().toLowerCase()
  let hits = 0
  all('#modules details').forEach((d) => {
    d.hidden = !d.textContent.toLowerCase().includes(query)
    d.open = Boolean(query) && !d.hidden
    if (!d.hidden) hits++
  })
  one('#modules > p').hidden = Boolean(hits)
}

const modal = one('dialog')
const viewer = one('#viewer')
const audio = one('audio')
function preview(image) {
  audio.pause()
  const item = document.createElement(image ? 'img' : 'video')
  if (image) {
    item.src = image.getAttribute('src')
    item.alt = image.alt
  } else {
    item.controls = true
    item.playsInline = true
    item.poster = '../release/press/cross-croc.jpg'
    item.src = '../release/press/Crossing.mp4'
  }
  one('#modalTitle').textContent = image ? image.alt : '母狮一家 · 往返两岸'
  viewer.replaceChildren(item)
  modal.showModal()
  if (!image) item.play().catch(() => {})
}
all('[data-film]').forEach((b) => (b.onclick = () => preview()))
all('[data-view], #stage').forEach((b) => (b.onclick = () => preview(b.querySelector('img'))))
one('.close').onclick = () => modal.close()
modal.onclick = (e) => {
  if (e.target === modal) modal.close()
}
modal.onclose = () => {
  viewer.querySelector('video')?.pause()
  viewer.replaceChildren()
}
const soundNotes = [
  one('#audioNote').textContent,
  '浅滩水声随渡河镜头移动，与草原环境声和蹄声叠加。',
  '母狮接近猎物时使用的配乐。游戏会按行动状态调整音量和切换速度。',
  '主菜单的主题音乐。这里单独播放原始音轨，进游戏后由声音设置控制。',
]
const sounds = all('[data-audio]')
sounds.forEach(
  (b, i) =>
    (b.onclick = () => {
      press(sounds, i)
      one('#audioNote').textContent = soundNotes[i]
      one('#track').textContent = b.textContent
      audio.src = '../public/audio/' + b.dataset.audio + '.mp3'
      audio.play().catch(() => {})
    })
)
all('pre').forEach((block) => {
  const button = document.createElement('button')
  button.textContent = '复制'
  const code = block.querySelector('code')
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.textContent)
      button.textContent = '已复制'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      button.textContent = '已选中'
    }
    setTimeout(() => (button.textContent = '复制'), 2000)
  }
  block.append(button)
})
