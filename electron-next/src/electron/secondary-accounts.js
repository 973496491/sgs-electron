// One trusted local BrowserView per open picker. Only the local file shares the shell's
// account store. The game view never changes session.
'use strict'
const path = require('path')
const { pathToFileURL } = require('url')
const { BrowserView, ipcMain, session } = require('electron')
const { isLoginURL } = require('./login-cleanup')
const file = path.join(__dirname, 'secondary-accounts.html')
const expected = pathToFileURL(file).href

// A single invoke handler serves all panels. The trusted sender determines the destination.
const launchers = new Map()
const panels = new Map()
const unavailable = () => ({ ok: false, message: '登录页已变化，请重新打开账号选择。' })
function launchPicker(event) {
  const launch = launchers.get(event.sender)
  if (launch) launch()
}
function closePicker(event, failed) {
  const panel = panels.get(event.sender)
  if (panel) panel.dismiss(event, failed)
}
function fillPicker(event, record) {
  const panel = panels.get(event.sender)
  return panel ? panel.fill(event, record) : unavailable()
}

// A running host may still have the older, direct-page secondary-window module cached.
function createSecondaryAccounts({ win, page = win.webContents, bounds, profile, installer, active, notice }) {
  let current = null
  const atLogin = () => active() && !page.isDestroyed() && page.session === profile && isLoginURL(page.getURL())
  const owned = event => current && current.view && !current.view.isDestroyed() &&
    event.sender === current.view.webContents && !event.sender.isDestroyed() && event.sender.getURL() === expected

  function resize() {
    if (!current || !current.view || !active() || win.isMinimized()) return
    if (bounds) return current.view.setBounds(bounds())
    const [width, height] = win.getContentSize()
    current.view.setBounds({ x: 0, y: 0, width, height })
  }
  function close() {
    const entry = current
    current = null
    if (!entry || !entry.view) return
    panels.delete(entry.panel)
    const view = entry.view
    // During closed, Electron 10 still owns the attached view until the event returns.
    if (win.isDestroyed()) {
      setImmediate(() => { if (!view.isDestroyed()) view.destroy() })
      return
    }
    win.removeBrowserView(view)
    if (!view.isDestroyed()) view.destroy()
    if (atLogin()) page.focus()
  }
  function fail(entry) {
    if (current !== entry) return
    close()
    if (active()) notice('账号选择暂时无法打开，可在副窗手动登录。请完整退出微端后重试。')
  }
  async function open() {
    if (!atLogin()) return notice('请点击左上角副窗标题，选择「切换账号」返回官服登录页。')
    if (current) return
    const entry = current = { view: null, busy: false }
    try {
      await installer.whenIdle()
      if (entry !== current) return
      if (!atLogin()) return close()
      // The page has a file-only CSP, and its sandboxed preload uses the same local
      // picker API as the host. Nothing is exposed to the online document.
      const view = entry.view = new BrowserView({ webPreferences: {
        session: session.defaultSession, sandbox: true, nodeIntegration: false, enableRemoteModule: false,
        contextIsolation: false, webviewTag: false, preload: path.join(__dirname, 'secondary-accounts-preload.js')
      } })
      const panel = entry.panel = view.webContents
      panels.set(panel, { dismiss, fill })
      panel.on('will-navigate', event => event.preventDefault())
      panel.on('new-window', event => event.preventDefault())
      panel.once('preload-error', () => fail(entry))
      panel.once('crashed', () => fail(entry))
      view.setBackgroundColor('#00000000')
      win.addBrowserView(view)
      resize()
      await panel.loadFile(file)
      if (current !== entry) return
      if (!atLogin() || panel.getURL() !== expected) return close()
      if (!await panel.executeJavaScript('!!document.getElementById("sgsAccountPicker")')) return fail(entry)
      if (current !== entry) return
      panel.focus()
    } catch (_) { fail(entry) }
  }
  function launcher() { if (atLogin()) void open() }
  function dismiss(event, failed) {
    if (!owned(event)) return
    if (failed) fail(current)
    else close()
  }
  async function fill(event, record) {
    if (!owned(event) || !atLogin() || current.busy || !record ||
        typeof record.account !== 'string' || typeof record.password !== 'string') {
      return unavailable()
    }
    const entry = current
    entry.busy = true
    try {
      // The shared helper also validates the committed document inside the target.
      await require('./account-picker').fillTarget(page, record)
      return { ok: true }
    } catch (_) {
      return { ok: false, message: '请等待副窗登录框加载完成后重试。' }
    } finally { entry.busy = false }
  }
  function checkLocation() { if (!atLogin()) close() }
  if (!launchers.size) {
    ipcMain.handle('xc:secondary:picker-fill', fillPicker)
    ipcMain.on('xc:secondary:picker-open', launchPicker)
    ipcMain.on('xc:secondary:picker-close', closePicker)
  }
  launchers.set(page, launcher)
  win.on('resize', resize)
  win.on('restore', resize)
  page.on('did-navigate-in-page', checkLocation)
  return {
    open, close,
    dispose() {
      if (!launchers.delete(page)) return
      win.removeListener('resize', resize)
      win.removeListener('restore', resize)
      page.removeListener('did-navigate-in-page', checkLocation)
      if (!launchers.size) {
        ipcMain.removeListener('xc:secondary:picker-open', launchPicker)
        ipcMain.removeListener('xc:secondary:picker-close', closePicker)
        ipcMain.removeHandler('xc:secondary:picker-fill')
      }
      close()
    }
  }
}

module.exports = { createSecondaryAccounts }
