// The local frame owns the single caption row. Game and picker views share the bounds below it.
'use strict'
const path = require('path')
const { pathToFileURL } = require('url')
const { app, BrowserWindow, BrowserView, ipcMain, nativeImage } = require('electron')
const file = path.join(__dirname, 'secondary-frame.html')
const expected = pathToFileURL(file).href
const titleHeight = 30
const frames = new Map()

function dispatch(event, action) {
  const handle = frames.get(event.sender)
  if (handle && !event.sender.isDestroyed() && event.sender.getURL() === expected &&
      !(event.senderFrame && event.senderFrame.parent)) handle(action)
}

function titleIcon() {
  const icon = nativeImage.createFromPath(path.join(app.getAppPath(), 'icon.png'))
  return icon.isEmpty() ? '' : icon.resize({ width: 36, height: 36 }).toDataURL()
}

function createSecondaryFrame({ owner, title, partition, profile, preload, onFailure }) {
  const [width, outerHeight] = owner.getSize()
  const preferences = { partition, contextIsolation: true, sandbox: true, nodeIntegration: false,
    enableRemoteModule: false, webviewTag: false }
  const win = new BrowserWindow({
    title, width, height: outerHeight, minWidth: 800, minHeight: 540, show: false, frame: false,
    backgroundColor: '#221b14',
    webPreferences: { ...preferences, preload: path.join(__dirname, 'secondary-frame-preload.js') }
  })
  const frame = win.webContents
  let game, menu, caption = title
  function setTitle(next = title) {
    if (win.isDestroyed() || next === caption) return
    caption = next
    win.setTitle(caption)
    if (!frame.isDestroyed() && frame.getURL() === expected) {
      frame.send('xc:secondary:frame-state', { title: caption, maximized: win.isMaximized() })
    }
  }
  function bounds() {
    const [width, total] = win.getContentSize()
    return { x: 0, y: titleHeight, width, height: Math.max(0, total - titleHeight) }
  }
  function resize() {
    if (!win.isDestroyed() && !win.isMinimized() && !game.isDestroyed()) game.setBounds(bounds())
  }
  function focusContent() {
    if (win.isDestroyed() || !win.isFocused()) return
    const views = win.getBrowserViews()
    const top = views[views.length - 1]
    if (top && !top.isDestroyed()) top.webContents.focus()
  }
  function command(action) {
    if (win.isDestroyed()) return
    if (action === 'menu') menu.popup({ window: win, x: 4, y: titleHeight, callback: focusContent })
    if (action === 'minimize') win.minimize()
    if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize()
      else win.maximize()
      focusContent()
    }
    if (action === 'close') win.close()
  }
  function updateButtons() {
    if (!frame.isDestroyed()) frame.send('xc:secondary:frame-state', { maximized: win.isMaximized() })
  }
  function fail() {
    if (win.isDestroyed()) return
    win.destroy()
    onFailure()
  }
  win.once('closed', () => {
    if (frames.delete(frame) && !frames.size) ipcMain.removeListener('xc:secondary:frame', dispatch)
    // Electron 10 runs ResetBrowserViews *after* emitting closed. Destroying a
    // still-attached view here can corrupt the browser process heap on Windows.
    setImmediate(() => {
      if (game && !game.isDestroyed()) game.destroy()
    })
  })
  try {
    win.setMenu(null)
    game = new BrowserView({ webPreferences: { ...preferences, preload, backgroundThrottling: false } })
    if (game.webContents.session !== profile) throw Error('Unexpected secondary profile')
    game.setBackgroundColor('#221b14')
    win.addBrowserView(game)
    resize()
    win.on('resize', resize)
    win.on('restore', resize)
    win.on('maximize', updateButtons)
    win.on('unmaximize', updateButtons)
    win.on('page-title-updated', event => event.preventDefault())
    frame.on('will-navigate', event => event.preventDefault())
    frame.on('new-window', event => event.preventDefault())
    frame.once('preload-error', fail)
    frame.once('crashed', fail)
    frame.on('did-finish-load', () => {
      if (frame.getURL() !== expected) return fail()
      frame.send('xc:secondary:frame-state', { height: titleHeight, title: caption, icon: titleIcon(), maximized: win.isMaximized() })
    })
    return {
      win, page: game.webContents, bounds, setTitle,
      show(actions) {
        menu = actions
        if (!frames.size) ipcMain.on('xc:secondary:frame', dispatch)
        frames.set(frame, command)
        win.loadFile(file).then(() => {
          if (win.isDestroyed()) return
          win.show()
          focusContent()
        }).catch(fail)
      }
    }
  } catch (error) { win.destroy(); throw error }
}

module.exports = { createSecondaryFrame }
