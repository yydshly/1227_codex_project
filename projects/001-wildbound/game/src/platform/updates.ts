// Updates never reload an active family. Only the launcher can commit one.
export async function watchReleases() {
  try {
    const service = navigator.serviceWorker
    const reg = await service.register('./sw.js', { updateViaCache: 'none' })
    const chip = document.createElement('button')
    chip.className = 'wb-update'
    chip.hidden = true
    document.body.append(chip)
    const canUpdate = () =>
      !!document.querySelector('.home') &&
      !document.querySelector('dialog[open]') &&
      !document.body.classList.contains('playing')
    let requested = false
    function update() {
      if (!reg.waiting || !service.controller) return
      chip.hidden = false
      chip.textContent = '新版本已就绪 · 点此更新'
      reg.waiting.postMessage('VERSION')
    }
    service.addEventListener('message', (e) => {
      if (e.data?.kind === 'READY' && e.source === reg.waiting)
        chip.textContent = '更新至 ' + e.data.version + ' · 重新载入'
      if (e.data?.kind === 'BUSY') {
        requested = false
        chip.textContent = '请先关闭其他游戏页，再点此更新'
      }
    })
    service.addEventListener('controllerchange', () => {
      if (requested && canUpdate()) location.reload()
    })
    chip.onclick = () => {
      if (!canUpdate() || !reg.waiting) return
      if (!window.confirm('更新会重新载入游戏，已保存的本机进度会保留。现在更新吗？')) return
      requested = true
      reg.waiting.postMessage('APPLY')
    }
    function listen() {
      const w = reg.installing
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed') setTimeout(update, 100)
      })
    }
    reg.addEventListener('updatefound', listen)
    update()
    listen()
    const check = () => {
      if (!document.hidden && navigator.onLine) reg.update().catch(() => {})
    }
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    window.setInterval(check, 15 * 60000)
  } catch {
    /* private browsing can disable service workers */
  }
}
