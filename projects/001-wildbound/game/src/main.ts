import './style.css'
import { bootVault, blocked, fields, writeSafe, conflict, watch } from './platform/vault'
import { inspectSaves, showVault, watchVault, vaultLinks } from './ui/vault'
import { install } from './platform/portable'
import { webPreview } from './platform/edition'
import { watchReleases } from './platform/updates'
import { ExpeditionFree } from './free/play'
import { read as readRange } from './free/save'
import './free/entry.css'
import './free/crossing.css'
import './free/atlas.css'
import './ui/hud.css'
import { household } from './core/family'
import './ui/book.css'
import './ui/kin.css'
import './ui/story.css'
import './ui/action.css'
import { inheritance } from './core/story'
import { storyScene, chronicle } from './ui/story'
import { familyAlbum } from './ui/lineage'
import { worlds, realm } from './data'
import { load, store, collect, KEY, type Quality } from './platform/save'
import { backup, chooseFile, parseProfile } from './platform/migration'
import { Soundscape } from './platform/audio'
import { daily, dayAt, parseRoute, routeCode, type Trial } from './core/challenge'
import { challengePanel, typedRoute } from './ui/challenge'
import { art } from './platform/assets'
import { home, setup, chapters, primary } from './ui/menu'
import { pause, choose, options, guide, confirmQuit, panel } from './ui/panels'
import { round, icon } from './ui/icons'
import { journal, results, postcard } from './ui/record'
import { Journey, CHECKPOINT } from './core/checkpoint'
import { Session } from './session'
import { Studio } from './view/portrait'
import { Collection } from './ui/collection'
import { redeem } from './data/rewards'
import type { ModeId, Realm } from './data/types'
import type { RecordRun, Expedition } from './core/model'
import type { Perk } from './data/perks'
const screen = document.getElementById('screen')!,
  backdrop = document.getElementById('backdrop')!,
  modal = document.getElementById('modal')!
const storageReady = bootVault()
if (storageReady) inspectSaves()
const p = load(),
  music = new Soundscape(p)
let range: ExpeditionFree | undefined
let incoming: typeof p | undefined, trial: Trial | undefined
let studio: Studio | undefined, session: Session | undefined, collection: Collection | undefined
const img = (id: string) => (studio ??= new Studio()).img(id)
let page = 'home',
  dialog = '',
  selectedRecord: RecordRun | undefined,
  toastId = 0
const save = () => {
  if (store(p)) return true
  toast('本机存储不可用，请先从设置导出迁徙手记。')
  return false
}
function toast(msg: string) {
  const el = document.getElementById('live')!
  el.textContent = msg
  clearTimeout(toastId)
  toastId = window.setTimeout(() => (el.textContent = ''), 3200)
}
function refreshTools() {
  document.querySelectorAll<HTMLButtonElement>('[data-action=sound]').forEach((b) => {
    b.innerHTML = icon(p.muted ? 'mute' : 'volume')
    b.ariaLabel = b.title = p.muted ? '开启声音' : '关闭声音'
  })
  document.querySelectorAll<HTMLButtonElement>('[data-action=fullscreen]').forEach((b) => {
    b.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')
    b.ariaLabel = b.title = document.fullscreenElement ? '退出全屏' : '全屏'
  })
}
function navigate(next: string, refresh = false) {
  document.body.classList.remove('playing', 'photo', 'free-roam')
  session?.close()
  session = undefined
  dialog = ''
  modal.innerHTML = ''
  collection?.leave()
  page = next
  const bg = page === 'report' || page === 'record' ? selectedRecord!.world : p.world
  music.setWorld(bg)
  backdrop.style.backgroundImage = 'url("' + art(bg) + '")'
  document.body.dataset.world = bg
  const offset = refresh ? (screen.querySelector('.page')?.scrollTop ?? 0) : 0
  switch (page) {
    case 'setup':
      screen.innerHTML = setup(p, img)
      break
    case 'chapters':
      screen.innerHTML = chapters(p)
      break
    case 'journal':
      screen.innerHTML = journal(p)
      break
    case 'atlas':
    case 'camp':
      collection = new Collection(p, screen, (studio ??= new Studio()))
      collection.index = worlds.indexOf(realm(p.world))
      collection.id = realm(p.world).animals[0].id
      if (page === 'atlas') collection.atlas()
      else collection.habitat()
      break
    case 'record':
    case 'report':
      screen.innerHTML = results(selectedRecord!, p, page === 'record')
      break
    default:
      screen.innerHTML = home(p, readRange(), readRange('lion'))
      screen.querySelector('.home')?.insertAdjacentHTML('beforeend', vaultLinks())
  }
  if (refresh) {
    screen.firstElementChild?.classList.remove('enter')
    screen.firstElementChild?.scrollTo(0, offset)
  }
}
function popup(key: string) {
  dialog = key
  if (key !== 'story') session?.pause()
  switch (key) {
    case 'story':
      modal.innerHTML = storyScene(session!.r, p)
      modal.querySelector<HTMLElement>('.story-scene')?.focus({ preventScroll: true })
      break
    case 'challenge':
      trial = daily()
      modal.innerHTML = challengePanel(p, trial)
      break
    case 'pause':
      modal.innerHTML = pause(session!.r)
      break
    case 'choice':
      modal.innerHTML = choose(session!.r)
      break
    case 'quit':
      modal.innerHTML = confirmQuit()
      break
    case 'options':
      modal.innerHTML = options(p, !!session)
      try {
        if (!session && localStorage.getItem(KEY + ':prior'))
          modal
            .querySelector('.saves .tabs')
            ?.insertAdjacentHTML('beforeend', '<button data-action="undo-import">换回原存档</button>')
      } catch {}
      break
    case 'guide':
    case 'help':
      modal.innerHTML = guide(realm(p.world), !session || !!session.r.action)
      break
    case 'photo':
      session!.photo = true
      session!.view.inPhoto = true
      session!.resize()
      document.body.classList.add('photo')
      modal.innerHTML =
        '<div class="photo-controls">' +
        round('resume', '退出摄影', 'close') +
        '<label>角度<input type="range" min="-180" max="180" value="0" data-lens="orbit"></label><label>远近<input type="range" min="-30" max="14" value="0" data-lens="lens"></label><label>高度<input type="range" min="-4" max="17" value="0" data-lens="altitude"></label>' +
        primary('capture', '保存照片', 'photo') +
        '</div>'
      break
  }
}
let graphicsLost = false
const surface = document.getElementById('world')!
const waitingForGraphics = () => {
  if (graphicsLost) toast('画面恢复中，请稍候')
  return graphicsLost
}
function resume() {
  if (session && waitingForGraphics()) return
  modal.innerHTML = ''
  dialog = ''
  if (session) {
    const leavingPhoto = session.photo
    session.photo = false
    session.view.inPhoto = false
    session.view.orbit = 0
    session.view.altitude = 0
    session.view.lens = 0
    document.body.classList.remove('photo')
    if (leavingPhoto) session.resize()
    session.resume()
  }
}
let albumReturn: { starter: string; scroll: number; log: number } | undefined
function dismiss() {
  if (dialog === 'choice' || dialog === 'story') return
  if (dialog === 'chronicle' && albumReturn) {
    const { starter, scroll, log } = albumReturn
    albumReturn = undefined
    dialog = 'family'
    modal.innerHTML = familyAlbum(p, starter, img)
    modal.querySelector('.kin-book')!.scrollTop = scroll
    modal.querySelector('.kin-log')!.scrollTop = log
    return
  }
  if (session && ['quit', 'options', 'help'].includes(dialog)) popup('pause')
  else resume()
}
function discardCheckpoint() {
  try {
    writeSafe(CHECKPOINT, null, JSON.parse, true)
  } catch {}
}
function begin(replay?: RecordRun, fixed?: Trial, interrupted?: Journey) {
  if (waitingForGraphics()) return
  if (blocked.has(KEY) || blocked.has(CHECKPOINT)) {
    showVault()
    return
  }
  if (interrupted) {
    const c = interrupted.r.config
    p.world = c.world
    p.mode = c.mode
    p.lead[c.world] = c.starter
  }
  if (replay?.challenge) fixed = replay.challenge === dayAt() ? daily() : parseRoute(routeCode(replay))
  if (fixed) {
    p.world = fixed.world
    p.mode = fixed.mode
    p.lead[p.world] = fixed.starter
  }
  if (replay) {
    p.world = replay.world
    p.mode = replay.mode
    p.lead[p.world] = replay.starter
  }
  session?.close()
  session = undefined
  const w = realm(p.world),
    starter = p.lead[p.world] ?? w.animals[0].id,
    family = household(p, p.world, starter),
    best = p.best[p.world]
  const config: Expedition = fixed
    ? { ...fixed, lineage: 1, action: true }
    : {
        action: true,
        world: p.world,
        starter,
        mode: p.mode,
        seed: replay?.seed ?? Math.floor(1e5 + Math.random() * 9e5),
        family,
        lineage: family.generation,
        history: inheritance(p, p.world, starter),
        trait: p.world === 'ancient' ? p.gene : undefined,
        legacy: p.offspring[p.world],
        memory: replay?.trail ?? (best?.mode === p.mode ? best.trail : undefined),
      }
  page = 'play'
  dialog = ''
  modal.innerHTML = ''
  music.setWorld(w.id)
  document.body.classList.add('playing')
  session = new Session(
    interrupted ?? new Journey(config),
    p,
    music,
    screen,
    popup,
    (r) => {
      selectedRecord = r
      collect(p, r)
      if (save()) discardCheckpoint()
    },
    () => navigate('report')
  )
  if (interrupted && !session.deciding) {
    popup(interrupted.r.state === 'choosing' ? 'choice' : 'pause')
    toast('已恢复上次中断的旅程')
  }
}
function pick(index: number) {
  const perk = session?.r.choices[index]
  if (!perk || dialog !== 'choice' || waitingForGraphics()) return
  dialog = ''
  modal.innerHTML = ''
  session!.select(perk)
}
function decide(index: number) {
  if (dialog !== 'story' || waitingForGraphics() || !session?.decide(index)) return
  dialog = ''
  modal.innerHTML = ''
}
function openRange(direct = false, mode: 'gnu' | 'lion' = 'gnu', sample?: 5 | 10 | 30 | 31 | 'hunt') {
  if (range || waitingForGraphics()) return
  if (!sample && blocked.has(fields[mode])) {
    showVault()
    return
  }
  const parked = !!session || !!sample
  const previousMute = p.muted
  session?.stash()
  session?.close()
  session = undefined
  page = 'savanna'
  dialog = ''
  modal.innerHTML = ''
  document.body.dataset.world = 'savanna'
  document.body.classList.add('playing', 'free-roam')
  music.setWorld('savanna')
  try {
    range = new ExpeditionFree(
      p,
      music,
      img,
      () => {
        range = undefined
        if (sample) {
          p.muted = previousMute
          music.sync()
        }
        if (sample || ['#savanna', '#lion'].includes(location.hash))
          history.replaceState(null, '', location.pathname + location.search)
        document.body.classList.remove('free-roam')
        if (parked) {
          try {
            const stored = localStorage.getItem(CHECKPOINT)
            if (stored) {
              begin(undefined, undefined, Journey.resume(stored))
              return
            }
          } catch {}
        }
        navigate('home')
      },
      save,
      toast,
      direct,
      mode,
      sample
    )
  } catch (error) {
    console.error(error)
    navigate('home')
    toast('无法加载草原，请检查 WebGL 2 图形支持')
  }
}
function openFord() {
  range?.river()
}
async function act(cmd: string, arg: string) {
  if (range) return
  music.unlock()
  if (session?.settled) return
  if (cmd === 'comfort') {
    if (!session || dialog || session.r.state !== 'running' || session.r.action?.arena) return
    const { r, journey } = session
    if (r.stray?.id === 1) {
      if (r.cooldown > 0) toast('靠近' + r.foalName + '，或等 ' + Math.ceil(r.cooldown) + ' 秒再呼唤')
      else journey.call()
    } else if (!journey.comfort()) toast(r.careBlock)
    return
  }
  if (cmd !== 'sound') music.cue('click')
  switch (cmd) {
    case 'wetland': {
      const el = document.querySelector<HTMLButtonElement>('.river-launch')
      if (el) el.setAttribute('aria-expanded', String(el.getAttribute('aria-expanded') !== 'true'))
      break
    }
    case 'lion':
    case 'savanna':
      {
        const river = !!document.querySelector('.river-launch[aria-expanded=true]')
        openRange(false, cmd === 'lion' ? 'lion' : 'gnu')
        if (river) openFord()
      }
      break
    case 'next':
    case 'prev':
      p.world =
        worlds[
          (worlds.indexOf(realm(p.world)) + worlds.length + (cmd === 'next' ? 1 : -1)) % worlds.length
        ].id
      navigate('home', true)
      break
    case 'world':
      p.world = arg as Realm
      navigate('home')
      break
    case 'sound':
      p.muted = !p.muted
      music.sync()
      refreshTools()
      break
    case 'fullscreen':
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
        else toast('此浏览器暂不支持全屏')
      } catch {
        toast('此浏览器暂不支持全屏')
      }
      break
    case 'family':
      dialog = 'family'
      modal.innerHTML = familyAlbum(
        p,
        arg || p.ancestry[0]?.starter || p.lead[p.world] || realm(p.world).animals[0].id,
        img
      )
      break
    case 'chronicle': {
      const record = arg ? p.records[Number(arg)] : selectedRecord
      if (!record?.story || !record.kin) return
      albumReturn =
        dialog === 'family'
          ? {
              starter: record.starter,
              scroll: modal.querySelector('.kin-book')!.scrollTop,
              log: modal.querySelector('.kin-log')!.scrollTop,
            }
          : undefined
      dialog = 'chronicle'
      modal.innerHTML = chronicle(record, !!albumReturn)
      modal.querySelector<HTMLElement>('[data-action="dismiss"]')?.focus({ preventScroll: true })
      break
    }
    case 'succeed':
      if (page === 'report' && selectedRecord?.kin?.passed) {
        p.world = selectedRecord.world
        p.mode = selectedRecord.mode
        p.lead[p.world] = selectedRecord.starter
        begin()
      }
      break
    case 'lead':
      p.lead[p.world] = arg
      navigate(page, true)
      break
    case 'mode':
      p.mode = arg as ModeId
      navigate(page, true)
      break
    case 'home':
      if (session) discardCheckpoint()
      navigate('home')
      break
    case 'setup':
      if (blocked.has(KEY) || blocked.has(CHECKPOINT)) {
        showVault()
        return
      }
      navigate(cmd)
      break
    case 'chapters':
    case 'journal':
    case 'atlas':
    case 'camp':
      navigate(cmd)
      break
    case 'export':
      backup(p)
      break
    case 'import':
      chooseFile(
        (data) => {
          incoming = data
          dialog = 'import'
          modal.innerHTML = panel(
            '<h2>导入这份存档？</h2><p class="flags">共 ' +
              data.runs +
              ' 次旅程 · ' +
              data.amber +
              ' 枚琥珀</p><p class="flags">确认后会替换当前进度，原进度会保留在本机，可从设置恢复。</p><div class="stack">' +
              primary('accept', '确认导入', 'check') +
              '</div>'
          )
        },
        () => toast('导入失败，请使用从野渡导出的完整 JSON 存档。')
      )
      break
    case 'undo-import':
      try {
        incoming = parseProfile(localStorage.getItem(KEY + ':prior') ?? '{}')
        await act('accept', '')
      } catch {
        toast('找不到可恢复的存档')
      }
      break
    case 'accept':
      if (blocked.has(KEY)) {
        showVault()
        return
      }
      if (incoming) {
        try {
          if (conflict(KEY) || conflict(CHECKPOINT)) throw Error()
          if (watch(CHECKPOINT) !== null && !window.confirm('导入手记将备份并退出当前迁徙断点，是否继续？'))
            return
          localStorage.setItem(KEY + ':prior', JSON.stringify(p))
          install({ profile: JSON.stringify(incoming) })
        } catch {
          toast('请检查存储空间或其他窗口，原进度已保留')
          return
        }
        p.gene = undefined
        Object.assign(p, incoming)
        incoming = undefined
        music.sync()
        navigate('home')
        toast('已读取存档')
      }
      break
    case 'challenge':
      popup(cmd)
      break
    case 'daily':
      if (trial) begin(undefined, trial)
      break
    case 'join-route': {
      const parsed = typedRoute(true)
      if (parsed) begin(undefined, parsed)
      break
    }
    case 'copy-route': {
      const code = routeCode(selectedRecord!)
      try {
        await navigator.clipboard.writeText(code)
        toast('已复制路线码 ' + code)
      } catch {
        toast('路线码 ' + code + ' · 可在每日同行中输入')
      }
      break
    }
    case 'go':
      begin()
      break
    case 'arch-next':
    case 'arch-prev': {
      collection!.change(cmd === 'arch-next' ? 1 : -1, page === 'camp')
      const id = worlds[collection!.index].id
      music.setWorld(id)
      backdrop.style.backgroundImage = 'url("' + art(id) + '")'
      break
    }
    case 'see':
      collection!.id = arg
      collection!.atlas()
      break
    case 'inspect':
    case 'badge':
      dialog = 'inspect'
      modal.innerHTML = cmd === 'badge' ? collection!.badge(arg) : collection!.inspect(arg)
      break
    case 'buy':
      if (redeem(p, arg)) {
        resume()
        collection!.habitat(true)
        music.cue('rare')
      }
      break
    case 'replay':
      begin(selectedRecord)
      break
    case 'next-run':
      p.world = worlds[(worlds.indexOf(realm(selectedRecord!.world)) + 1) % worlds.length].id
      navigate('setup')
      break
    case 'record':
      selectedRecord = p.records[Number(arg)]
      navigate('record')
      break
    case 'framing': {
      if (!session || dialog || session.r.action?.arena) break
      const v = session.view
      v.framing = v.framing === 'follow' ? 'wide' : v.framing === 'wide' ? 'close' : 'follow'
      toast({ follow: '跟随视角', wide: '全景视角', close: '近景视角' }[v.framing])
      break
    }
    case 'postcard':
      await postcard(selectedRecord!)
      break
    case 'pause':
    case 'options':
    case 'guide':
    case 'help':
    case 'quit':
    case 'photo':
      popup(cmd)
      break
    case 'pick':
      pick(session!.r.choices.indexOf(arg as Perk))
      break
    case 'decide':
      decide(Number(arg))
      return
    case 'capture':
      session!.photograph()
      toast('照片已生成')
      break
    case 'resume':
      resume()
      break
    case 'dismiss':
      dismiss()
      break
    case 'quality':
      p.quality = arg as Quality
      session?.resize()
      popup('options')
      break
  }
  save()
}
document.addEventListener('click', (e) => {
  if (e.target === modal.firstElementChild && (e.target as Element).classList.contains('scrim')) {
    dismiss()
    return
  }
  const el = (e.target as Element).closest<HTMLElement>('[data-action]')
  if (!el || (dialog && !modal.contains(el))) return
  const [cmd, arg] = el.dataset.action!.split(':')
  act(cmd, arg).catch((err) => {
    console.error(err)
    if (!session && page === 'play') navigate('home')
    toast('未能完成此操作，请检查浏览器的 WebGL 2 图形支持。')
  })
})
document.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement,
    key = input.dataset.value
  if (input.id === 'route-code') {
    typedRoute()
    return
  }
  const adjust = input.dataset.lens
  if (session && (adjust === 'orbit' || adjust === 'altitude' || adjust === 'lens')) {
    session.view[adjust] = Number(input.value) * (adjust === 'orbit' ? Math.PI / 180 : 1)
    session.paint()
    return
  }
  if (key === 'effects' || key === 'music') {
    p[key] = Number(input.value)
    input.nextElementSibling!.textContent = input.value
  }
  if (key === 'muted' || key === 'motion' || key === 'labels' || key === 'tutorial' || key === 'narration')
    p[key] = input.checked
  refreshTools()
  music.sync()
  save()
})
document.addEventListener('keydown', (e) => {
  if (range || document.querySelector('.wb-vault[open]')) return
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
  if (session?.settled) return
  if (e.code === 'KeyF' && page === 'play' && !dialog) {
    e.preventDefault()
    void act('comfort', '')
    return
  }
  if (e.code === 'KeyV' && page === 'play' && !dialog) {
    void act('framing', '')
    return
  }
  if (dialog === 'challenge' && e.key === 'Enter' && (e.target as HTMLElement).id === 'route-code') {
    e.preventDefault()
    act('join-route', '')
    return
  }
  if (dialog === 'choice') {
    if (/^[123]$/.test(e.key)) pick(Number(e.key) - 1)
    return
  }
  if (dialog === 'story') {
    if (/^[12]$/.test(e.key)) {
      e.preventDefault()
      music.unlock()
      decide(Number(e.key) - 1)
    } else if (e.key === 'Escape' || e.code === 'KeyP') popup('pause')
    return
  }
  if (e.key === 'Escape' || (page === 'play' && e.code === 'KeyP')) {
    if (dialog) dismiss()
    else if (session) popup('pause')
    else if (page !== 'home') navigate('home')
    return
  }
  if (dialog) return
  if (page === 'home' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft'))
    act(e.code === 'ArrowLeft' ? 'prev' : 'next', '')
  if (e.key === 'Enter' && document.activeElement === document.body) {
    if (page === 'home') act('setup', '')
    else if (page === 'setup') act('go', '')
  }
})
function suspend() {
  if (session && ((!dialog && session.r.state === 'running') || dialog === 'story')) popup('pause')
}
surface.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  graphicsLost = true
  suspend()
  if (session) toast('画面暂时中断，旅程已暂停')
})
surface.addEventListener('webglcontextrestored', () => {
  graphicsLost = false
  // Let Three.js finish restoring its state before redrawing the frozen scene.
  requestAnimationFrame(() => {
    if (!session || graphicsLost) return
    session.resize()
    toast('画面已恢复')
  })
})
window.addEventListener('blur', suspend)
window.addEventListener('pagehide', () => session?.stash())
window.addEventListener('resize', () => session?.resize())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
  music.sync()
})
document.addEventListener('fullscreenchange', refreshTools)
navigate('home')
watchVault()
if (!storageReady) toast('本机存储不可用，未开启自动存档')
try {
  const sample = webPreview
    ? undefined
    : location.hash === '#hunt'
      ? 'hunt'
      : location.hash === '#family5'
        ? 5
        : location.hash === '#family10'
          ? 10
          : location.hash === '#family31'
            ? 31
            : location.hash === '#family30'
              ? 30
              : undefined
  const vault = location.hash === '#saves'
  const interrupted =
    sample || vault || blocked.has(CHECKPOINT) || blocked.has(KEY) ? null : localStorage.getItem(CHECKPOINT)
  if (vault || blocked.size) showVault()
  else if (sample) openRange(true, 'lion', sample)
  else if (['#savanna', '#lion'].includes(location.hash) && !interrupted)
    openRange(true, location.hash === '#lion' ? 'lion' : 'gnu')
  else if (interrupted) begin(undefined, undefined, Journey.resume(interrupted))
} catch {
  navigate('home')
  toast('无法恢复中断的旅程，已保留完成的记录')
}

if (
  import.meta.env.PROD &&
  location.protocol !== 'file:' &&
  !location.hostname.endsWith('.invalid') &&
  'serviceWorker' in navigator
) {
  watchReleases()
}
