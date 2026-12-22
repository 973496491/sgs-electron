// Local frame only. No window controls are exposed to the game or the account picker.
'use strict'
const { ipcRenderer } = require('electron')

if (process.isMainFrame && location.protocol === 'file:' && location.pathname.endsWith('/secondary-frame.html')) {
  window.addEventListener('DOMContentLoaded', () => {
    const element = id => document.getElementById(id)
    for (const action of ['menu', 'minimize', 'maximize', 'close']) {
      element(action).addEventListener('click', event => {
        if (event.isTrusted) ipcRenderer.send('xc:secondary:frame', action)
      })
    }
    ipcRenderer.on('xc:secondary:frame-state', (_, { height, title, icon, maximized }) => {
      if (title) {
        document.title = element('caption').textContent = title
        if (height) element('bar').style.height = height + 'px'
        if (icon) {
          const image = new Image(18, 18)
          image.alt = ''
          image.src = icon
          element('icon').textContent = ''
          element('icon').appendChild(image)
        }
      }
      const button = element('maximize')
      button.classList.toggle('maximized', maximized)
      button.title = maximized ? '还原' : '最大化'
      button.setAttribute('aria-label', button.title)
    })
  }, { once: true })
}
