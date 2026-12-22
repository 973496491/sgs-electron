// Only loaded in the local file view. Never give the online page access to the store.
'use strict'
const { ipcRenderer } = require('electron')

window.addEventListener('DOMContentLoaded', () => {
  if (location.protocol !== 'file:' || !location.pathname.endsWith('/secondary-accounts.html')) return
  try {
    window.SGSAccountPicker.createPicker({
      document,
      async fill(record) {
        const result = await ipcRenderer.invoke('xc:secondary:picker-fill', record)
        if (!result.ok) throw Error(result.message)
      },
      onClose() { ipcRenderer.send('xc:secondary:picker-close') }
    }).open()
  } catch (_) {
    ipcRenderer.send('xc:secondary:picker-close', true)
  }
}, { once: true })
