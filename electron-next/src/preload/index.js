const { contextBridge, ipcRenderer } = require('electron')

const initPromise = ipcRenderer.invoke('get-window-data').then((data) => {
  return data
})

const loadElectronFrame = () => initPromise

function sendMsg(msg, ...arg) {
  ipcRenderer.send(msg, ...arg)
}

contextBridge.exposeInMainWorld('electronAPI', {
  loadElectronFrame,
  sendMsg,
  clearCurrentAccountSession: () => ipcRenderer.invoke('clear-current-account-session'),
  readLoginCleanup: () => ipcRenderer.invoke('sgs-login-cleanup-read'),
  setLoginCleanup: enabled => ipcRenderer.invoke('sgs-login-cleanup-set', enabled),
  reloadLoginCleanup: id => ipcRenderer.invoke('sgs-login-cleanup-reload', id),
  prepareLoginPage: url => ipcRenderer.invoke('sgs-login-cleanup-prepare', url),
  onLoginCleanupError: callback => {
    const listener = (_, message) => callback(message)
    ipcRenderer.on('sgs-login-cleanup-error', listener)
    return () => ipcRenderer.removeListener('sgs-login-cleanup-error', listener)
  },
  onMessage: (callback) => {
    const subscription = (event, msg, param) => callback(msg, param)
    ipcRenderer.on('rendererMsg', subscription)
    return () => ipcRenderer.removeListener('rendererMsg', subscription)
  }
})
