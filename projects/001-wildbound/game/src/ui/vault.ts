import {
  slots,
  fields,
  titles,
  watch,
  blocked,
  lock,
  stale,
  isolated,
  revisions,
  restoreGroup,
  type Slot,
} from '../platform/vault'
import { pack, unpack, describe, release, install, type Entries } from '../platform/portable'
import './vault.css'

const site = !!document.querySelector('meta[name=wild-site]')
export function vaultLinks() {
  return (
    '<nav class="wb-menu">' +
    (site ? '<a href="../">返回官网</a><a class="wb-letter" href="../#feedback">反馈</a>' : '') +
    '<button type="button" data-vault>存档与迁移</button></nav>'
  )
}
export function inspectSaves() {
  for (const id of slots) {
    try {
      const raw = watch(fields[id])
      if (raw !== null) describe(id, raw)
    } catch {
      lock(fields[id])
    }
  }
}
function takeFile(name: string, raw: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 9000)
}
const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(':', '-')
function summary(id: Slot, raw: string) {
  try {
    return describe(id, raw)
  } catch {
    return ''
  }
}
export function showVault() {
  if (document.querySelector('.wb-vault')) return
  const d = document.createElement('dialog')
  d.className = 'wb-vault'
  d.setAttribute('aria-label', '存档与迁移')
  d.innerHTML =
    '<header><div><small>WILDBOUND　/　' +
    release +
    '</small><h2>存档与迁移</h2></div><button aria-label="关闭存档面板" data-close>×</button></header><section></section><aside role="status"></aside>'
  const content = d.querySelector('section')!,
    note = d.querySelector('aside')!
  const tell = (message: string) => {
    note.textContent = message
  }
  function row(tag: string, parent: HTMLElement, text = '', cls = '') {
    const el = document.createElement(tag)
    el.className = cls
    el.textContent = text
    parent.append(el)
    return el
  }
  function action(parent: HTMLElement, title: string, fn: () => void | Promise<void>, cls = '') {
    const b = row('button', parent, title, cls) as HTMLButtonElement
    b.onclick = async () => {
      b.disabled = true
      try {
        await fn()
      } catch (e) {
        tell(
          e instanceof Error && /[一-龥]/.test(e.message)
            ? e.message
            : '操作失败，请检查文件和剩余空间，原进度已保留'
        )
      } finally {
        b.disabled = false
      }
    }
    return b
  }
  function finish() {
    d.querySelectorAll('button').forEach((b) => (b.disabled = true))
    tell('已保存，正在重新载入…')
    if (location.hash) history.replaceState(null, '', location.pathname + location.search)
    location.reload()
  }
  function preview(entries: Entries, reset?: Slot) {
    content.replaceChildren()
    tell('')
    row('h3', content, reset ? '隔离异常存档' : '确认恢复进度')
    row(
      'p',
      content,
      reset
        ? '会在本机保留异常原件，并允许你重新开始。建议同时下载原件。'
        : '只替换下列进度，旧档自动备份。异常原件会单独保留。'
    )
    for (const id of slots) {
      const raw = entries[id]
      if (!raw && reset !== id) continue
      const box = row('article', content)
      row('b', box, titles[id])
      const now = watch(fields[id])
      row('p', box, '现在　' + (now === null ? '暂无' : summary(id, now) || '损坏或不兼容'))
      row('strong', box, '恢复后　' + (raw ? describe(id, raw) : '可重新开始'))
    }
    if (entries.profile && !entries.journey && watch(fields.journey) !== null)
      row('p', content, '当前迁徙断点将备份并退出，避免混用不同旅程。', 'wb-red')
    const tools = row('div', content, '', 'wb-actions')
    action(tools, '取消', render)
    action(
      tools,
      reset ? '确认隔离' : '确认恢复',
      () => {
        if (reset) restoreGroup({ [reset]: null }, describe)
        else install(entries)
        finish()
      },
      'wb-primary'
    )
    content.scrollTop = 0
  }
  function render() {
    content.replaceChildren()
    tell('')
    row(
      'p',
      content,
      '存档留在本机。换浏览器、网址或电脑前，请先导出。支持在同版本网页和 Windows 客户端间迁移。'
    )
    const tools = row('div', content, '', 'wb-actions')
    action(
      tools,
      '导出全部进度',
      async () => {
        const entries: Entries = {}
        let omitted = 0
        for (const id of slots) {
          const raw = watch(fields[id])
          if (raw === null) continue
          if (summary(id, raw)) entries[id] = raw
          else omitted++
        }
        const packed = await pack(entries)
        takeFile('野渡-家族迁移-' + stamp(), packed)
        tell(omitted ? '已导出可读取的进度。异常原件请单独下载。' : '已生成带校验的迁移文件，请妥善保存。')
      },
      'wb-primary'
    )
    const file = row('input', content) as HTMLInputElement
    file.type = 'file'
    file.hidden = true
    file.accept = '.json,application/json'
    file.onchange = async () => {
      const f = file.files?.[0]
      if (!f) return
      file.value = ''
      try {
        if (f.size > 12000000) throw Error()
        const entries = await unpack(await f.text())
        if (file.isConnected) preview(entries)
      } catch {
        tell('文件损坏、版本不兼容或校验失败，未更改进度。请使用原始 JSON 文件。')
      }
    }
    action(tools, '导入存档', () => file.click())
    row(
      'p',
      content,
      '可导入旧版单项 JSON。自动备份保留在当前设备，导出文件只包含可读取的当前进度。',
      'wb-muted'
    )
    for (const id of slots) {
      const key = fields[id],
        box = row('article', content)
      row('b', box, titles[id])
      let raw, items, files
      try {
        raw = watch(key)
        items = revisions(key)
        files = isolated(key)
      } catch {
        row('p', box, '浏览器已限制存储，请先检查权限。', 'wb-red')
        continue
      }
      const valid = raw === null ? '' : summary(id, raw)
      const invalid = raw !== null && !valid
      row('p', box, invalid ? '主档无法读取，已停止覆盖。' : valid || '尚未开始', invalid ? 'wb-red' : '')
      if (raw !== null) {
        const current = raw
        action(box, invalid ? '下载异常原件' : '导出此项', () =>
          takeFile('野渡-' + titles[id] + '-' + stamp(), current)
        )
        if (invalid) action(box, '隔离后重新开始', () => preview({}, id))
      }
      const copies = items.map((item) => ({ ...item, text: summary(id, item.raw) })).filter((v) => v.text)
      if (copies.length) {
        const more = row('details', box) as HTMLDetailsElement
        more.open = invalid
        row('summary', more, '恢复备份 · ' + copies.length)
        for (const copy of copies) {
          const item = row('div', more, '', 'wb-copy')
          row(
            'span',
            item,
            copy.reason + (copy.at ? '　' + new Date(copy.at).toLocaleString('zh-CN') : '') + '\n' + copy.text
          )
          action(item, '恢复', () => preview({ [id]: copy.raw }))
        }
      }
      for (const k of files)
        action(
          box,
          '下载已隔离原件 · ' + new Date(Number(k.split(':').pop())).toLocaleDateString('zh-CN'),
          () => takeFile('野渡-异常原件-' + stamp(), localStorage.getItem(k)!)
        )
    }
    content.scrollTop = 0
  }
  d.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => d.close()
  d.onclose = () => d.remove()
  d.addEventListener('keydown', (e) => e.stopPropagation())
  document.body.append(d)
  render()
  d.showModal()
}
export function watchVault() {
  const alert = document.createElement('button')
  alert.className = 'wb-danger'
  alert.hidden = true
  document.body.append(alert)
  const refresh = () => {
    const bad = slots.filter((id) => blocked.has(fields[id]))
    if (!stale.size && !bad.length) {
      alert.hidden = true
      return
    }
    alert.hidden = false
    alert.classList.toggle('wb-locked', !stale.size)
    alert.textContent = stale.size
      ? '其他窗口已更改进度 · 暂停写入，请导出后刷新'
      : bad.map((i) => titles[i]).join('、') + '无法读取 · 点此恢复'
  }
  alert.onclick = () => {
    if (!document.body.classList.contains('playing')) showVault()
    else alert.hidden = true
  }
  window.addEventListener('wildbound-storage', refresh)
  window.addEventListener('wildbound-no-stash', () => {
    alert.hidden = false
    alert.classList.remove('wb-locked')
    alert.textContent = '未能保存迁徙断点，请检查设备剩余空间'
  })
  window.addEventListener('storage', (e) => {
    if (e.key === null || slots.some((id) => fields[id] === e.key)) {
      stale.add(e.key || '*')
      refresh()
    }
  })
  document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-vault]')) showVault()
  })
  refresh()
}
