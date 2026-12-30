const $ = (s) => document.querySelector(s)
const { version, build } = document.body.dataset
const slides = [
  ['savanna', '非洲大迁徙', '夕阳下母角马带幼崽穿越浅滩'],
  ['tundra', '冰雪远征', '冰原上的家族'],
  ['ocean', '深蓝洄游', '深海中的洄游之路'],
  ['sky', '天空之路', '飞鸟越过云海'],
  ['ancient', '生命纪元', '史前世界的迁徙'],
]
let index = 0
function slide(by) {
  index = (index + slides.length + by) % slides.length
  const [key, title, alt] = slides[index],
    img = new Image()
  img.onload = () => {
    if (key !== slides[index][0]) return
    $('#land').src = img.src
    $('#land').alt = alt
    $('#number').textContent = String(index + 1).padStart(2, '0')
    $('#place').textContent = title
  }
  img.src = 'play/art/' + key + '.webp'
}
$('#prev').onclick = () => slide(-1)
$('#next').onclick = () => slide(1)
const nav = $('#nav'),
  menu = $('#menu')
function toggle(flag) {
  menu.setAttribute('aria-expanded', String(flag))
  nav.classList.toggle('open', flag)
}
menu.onclick = () => toggle(!nav.classList.contains('open'))
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target)) toggle(false)
})
const viewer = $('#viewer'),
  inside = $('#inside')
function show(node, caption) {
  inside.replaceChildren(node)
  viewer.classList.toggle('info', !caption)
  if (caption) {
    const title = document.createElement('figcaption')
    title.textContent = caption
    inside.append(title)
  }
  viewer.setAttribute('aria-label', caption || inside.querySelector('h2')?.textContent || '说明')
  viewer.showModal()
  viewer.scrollTop = 0
}
viewer.querySelector('button').onclick = () => viewer.close()
viewer.onclick = (e) => {
  if (e.target === viewer) viewer.close()
}
viewer.onclose = () => {
  const v = inside.querySelector('video')
  if (v) {
    v.pause()
    v.removeAttribute('src')
    v.load()
  }
  inside.replaceChildren()
}
document.querySelectorAll('[data-film]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const v = document.createElement('video')
      v.controls = true
      v.playsInline = true
      v.poster = 'frames/cross-croc.jpg'
      v.src = 'frames/Crossing.mp4'
      show(v, '草原与湿地之间　·　双向渡河实机　/　v2.5')
      v.play().catch(() => {})
    })
)
document.querySelectorAll('[data-shot]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const img = btn.querySelector('img').cloneNode()
      img.loading = 'eager'
      show(img, img.alt)
    })
)
for (const [sel, id] of [
  ['[data-private]', '#privacy'],
  ['[data-guide]', '#guide'],
]) {
  document.querySelectorAll(sel).forEach((btn) => (btn.onclick = () => show($(id).content.cloneNode(true))))
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggle(false)
  if (viewer.open || e.target.closest('form') || window.scrollY > innerHeight * 0.6) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') slide(e.key === 'ArrowLeft' ? -1 : 1)
})
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  for (let i = 0; i < 26; i++) {
    const speck = document.createElement('i')
    Object.assign(speck.style, {
      top: 52 + Math.random() * 48 + '%',
      left: Math.random() * 100 + '%',
      animationDelay: -Math.random() * 10 + 's',
      animationDuration: 6 + Math.random() * 9 + 's',
    })
    $('.glow').append(speck)
  }
}
const check = $('#check'),
  status = $('#status')
let found = false
async function updates(quiet = false) {
  if (!navigator.onLine) {
    status.textContent = '当前离线，联网后可以检查更新。'
    return
  }
  check.disabled = true
  try {
    const fresh = await request('version.json', { cache: 'no-store' })
    if (fresh.build !== build) {
      status.textContent = '新版 v' + fresh.version + ' 已发布，重新载入后生效。'
      found = true
      check.textContent = '重新载入官网'
    } else if (!quiet) {
      status.textContent = '当前已是最新版本　v' + version
    }
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('play/')
      if (reg) reg.update().catch(() => {})
    }
  } catch {
    if (!quiet) status.textContent = '暂时无法检查，请稍后重试。'
  } finally {
    check.disabled = false
  }
}
check.onclick = () => (found ? location.reload() : updates())
window.addEventListener('pageshow', () => updates(true))
window.addEventListener('online', () => updates(true))
const form = $('#letter'),
  response = $('#response'),
  draft = $('#draft'),
  fields = form.elements,
  cache = 'wildbound:feedback-draft:1'
let pending
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('')
function read() {
  return { category: fields.category.value, scene: fields.scene.value, message: fields.message.value }
}
const counter = () => ($('#count').textContent = fields.message.value.length + ' / 1000')
function draftSave() {
  counter()
  try {
    localStorage.setItem(cache, JSON.stringify({ data: read(), pending }))
    draft.textContent = '草稿已保存在本机'
  } catch {
    draft.textContent = '设备无法保存草稿，请先复制正文'
  }
}
function clear() {
  pending = undefined
  form.reset()
  counter()
  draft.textContent = ''
  try {
    localStorage.removeItem(cache)
  } catch {}
}
try {
  const saved = JSON.parse(localStorage.getItem(cache))
  if (saved?.data) {
    for (const k of ['message', 'category', 'scene']) fields[k].value = saved.data[k]
    pending = saved.pending
    draft.textContent = '已恢复本机草稿'
  }
} catch {}
counter()
$('#discard').onclick = () => {
  clear()
  response.textContent = '草稿已清除'
}
form.addEventListener('input', (e) => {
  if (e.target.name !== 'consent') {
    pending = undefined
    response.textContent = ''
    draftSave()
  }
})
async function request(path, options) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 11000)
  try {
    const r = await fetch(path, { ...options, signal: ctrl.signal })
    if (!r.ok) throw new Error(String(r.status))
    return await r.json()
  } finally {
    clearTimeout(timer)
  }
}
form.onsubmit = async (e) => {
  e.preventDefault()
  if (fields.message.value.trim().length < 5) {
    response.textContent = '请补充到至少 5 个字。'
    fields.message.focus()
    return
  }
  if (fields.address.value) return
  const data = read()
  pending ??= { key: token(), version }
  draftSave()
  if (!navigator.onLine) {
    response.textContent = '网络已断开，请联网后再次提交。'
    return
  }
  if (form.dataset.sending) return
  form.dataset.sending = 'true'
  const controls = Array.from(form.querySelectorAll('input,button:not([data-private]),select,textarea'))
  controls.forEach((el) => (el.disabled = true))
  response.textContent = '正在提交…'
  try {
    const result = await request('api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Wildbound': 'feedback' },
      body: JSON.stringify({ ...data, ...pending, consent: true }),
    })
    if (!/^WD-[0-9A-F]{12}$/.test(result.reference)) throw Error()
    clear()
    response.textContent = '已收到，感谢你的反馈！回执 ' + result.reference
  } catch (error) {
    response.textContent =
      error.message === '429'
        ? '提交较频繁，请 10 分钟后重试。'
        : error.message === '422'
          ? '请检查反馈类型、位置和正文。'
          : '尚未确认送达，请稍后重试。同一条内容仅记录一次。'
    if (error.message === '409') {
      pending = undefined
      draftSave()
    }
  } finally {
    controls.forEach((el) => (el.disabled = false))
    delete form.dataset.sending
  }
}
