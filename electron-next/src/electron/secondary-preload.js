// Sandboxed Electron 10 preload. Only the official OL page receives the read-only asset methods.
'use strict'
const { contextBridge, ipcRenderer } = require('electron')

// This isolated preload owns only the button. The shared picker is a separate local view.
function installLauncher() {
  if (location.origin !== 'https://web.sanguosha.com' || location.pathname !== '/login/air/client/h5/index') return
  const button = document.createElement('button')
  button.id = 'sgsAccountPickerLauncher'
  button.type = 'button'
  button.textContent = '账号选择'
  button.title = '选择已保存的账号，按住可拖动'
  button.setAttribute('aria-haspopup', 'dialog')
  button.style.cssText = 'position:fixed;left:50%;top:80%;transform:translate(-50%,-50%);z-index:2147482000;' +
    'min-width:148px;padding:11px 25px;border:1px solid #dfbd7c;border-radius:8px;background:#c6a15b;color:#201d17;' +
    'box-shadow:0 4px 18px #0007;font:16px "Microsoft YaHei",sans-serif;cursor:grab;touch-action:none;user-select:none'
  let down = null, dragged = false
  button.addEventListener('pointerdown', event => {
    if (!event.isTrusted || !event.isPrimary || event.button !== 0) return
    down = { x: event.clientX, y: event.clientY, rect: button.getBoundingClientRect() }
    dragged = false
    button.setPointerCapture(event.pointerId)
  })
  function place(x, y) {
    button.style.transform = 'none'
    button.style.left = Math.max(0, Math.min(x, innerWidth - button.offsetWidth)) + 'px'
    button.style.top = Math.max(0, Math.min(y, innerHeight - button.offsetHeight)) + 'px'
  }
  button.addEventListener('pointermove', event => {
    if (!down || !event.isPrimary) return
    const dx = event.clientX - down.x, dy = event.clientY - down.y
    if (!dragged && Math.hypot(dx, dy) < 5) return
    dragged = true
    place(down.rect.left + dx, down.rect.top + dy)
  })
  button.addEventListener('lostpointercapture', () => { down = null })
  button.addEventListener('click', event => {
    if (!event.isTrusted || (event.detail && dragged)) return
    ipcRenderer.send('xc:secondary:picker-open')
  })
  window.addEventListener('resize', () => {
    if (button.style.transform === 'none') place(button.offsetLeft, button.offsetTop)
  })
  document.body.appendChild(button)
}

if (process.isMainFrame && location.origin === 'https://web.sanguosha.com') {
  if (location.pathname === '/login/air/client/h5/index') {
    try {
      const keys = ipcRenderer.sendSync('xc:secondary:login')
      if (!Array.isArray(keys)) throw Error('Login policy unavailable')
      for (const key of keys) {
        localStorage.removeItem(key)
        if (localStorage.getItem(key) !== null) throw Error('Login data remains')
      }
      window.addEventListener('DOMContentLoaded', installLauncher, { once: true })
    } catch (_) {
      window.stop()
      ipcRenderer.send('xc:secondary:failed')
      location.replace('about:blank')
    }
  }
  // Keep the renderer on a fixed channel. Never expose the IPC event or a generic send API.
  if (location.pathname.startsWith('/220/h5_2/')) {
    // The main process tags this document before injecting the userscript.
    let generation = null
    ipcRenderer.once('xc:secondary:player-init', (_, round) => { generation = round })
    contextBridge.exposeInMainWorld('xcSecondaryPlayer', {
      update(id, nickname) {
        if (Number.isSafeInteger(generation) && typeof id === 'string' && id.length <= 20 &&
            typeof nickname === 'string' && nickname.length <= 128) {
          ipcRenderer.send('xc:secondary:player', generation, id, nickname)
        }
      }
    })
    const channel = 'xc:wuxie:v1'
    let listener = null
    ipcRenderer.on(channel, (_, type, data) => { if (listener) listener(type, data) })
    contextBridge.exposeInMainWorld('xcWuxie', {
      subscribe(callback) { listener = typeof callback === 'function' ? callback : null },
      state(value) { ipcRenderer.send(channel, 'state', value) },
      pass(value) { ipcRenderer.send(channel, 'pass', value) }
    })
    const readyChannel = 'xc:room-ready:v1'
    let readyListener = null
    ipcRenderer.on(readyChannel, (_, type, data) => {
      if (readyListener && (type === 'follow' || type === 'reset')) readyListener(type, data)
    })
    contextBridge.exposeInMainWorld('xcRoomReady', {
      subscribe(callback) { readyListener = typeof callback === 'function' ? callback : null },
      state(value) { ipcRenderer.send(readyChannel, 'state', value) },
      manual(value) { ipcRenderer.send(readyChannel, 'manual', value) }
    })
  }
  contextBridge.exposeInMainWorld('daxiaochaoElectron', {
    readCardThemeAsset: file => ipcRenderer.invoke('read-card-theme-asset', file),
    readCardFaceThemeAsset: (theme, file) => ipcRenderer.invoke('read-card-face-theme-asset', theme, file),
    readCardEffectAsset: (effect, file) => ipcRenderer.invoke('read-card-effect-asset', effect, file)
  })
}
