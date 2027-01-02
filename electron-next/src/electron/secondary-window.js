// The original shell owns its OL windows. A number identifies a persistent profile, not a login.
'use strict'
const fs = require('fs')
const path = require('path')
const { fileURLToPath } = require('url')
const { app, BrowserWindow, Menu, dialog, ipcMain, session } = require('electron')
const { getInstallCoordinator } = require('./release-install')
const { createCookieCleaner, isLoginURL, LOGIN_KEYS, SETTING } = require('./login-cleanup')
// An already-running host may still have the previous login module in its require cache.
const clearCookies = typeof createCookieCleaner === 'function' && createCookieCleaner()
const loginURL = 'https://web.sanguosha.com/login/air/client/h5/index'
const titlePrefix = '三国杀 OL · '
const title = titlePrefix + '官服副窗'
const isGameURL = url => /^https:\/\/web\.sanguosha\.com\/220\/h5_2\//.test(url)
const directory = app.getPath('userData')
const installer = getInstallCoordinator({ targetDirectory: directory })
const bindings = new WeakMap()
const pages = new Map()
const owners = new WeakMap()
const pendingCleanup = new Map()

function live(win) { return !!win && !win.isDestroyed() }
function isShell(win) {
  if (!live(win)) return false
  try {
    const url = new URL(win.webContents.getURL())
    return url.protocol === 'file:' &&
      path.relative(app.getAppPath(), fileURLToPath(url)) === 'index_wd.html'
  } catch (_) { return false }
}
function focus(win) {
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
function notice(win, message) {
  if (live(win)) void dialog.showMessageBox(win, { type: 'warning', title, message, buttons: ['知道了'] })
}
function confirm(win, message, action) {
  return dialog.showMessageBoxSync(win, {
    title, message, type: 'question', buttons: [action, '取消'], defaultId: 1, cancelId: 1
  }) === 0
}

// Runs only in index_wd.html. A single pending click stays with the shell across game navigations.
// This works with a sandboxed frame preload without exposing a new page-to-main command.
function waitForLauncher() {
  const top = document.getElementById('topDiv')
  if (!top || !document.getElementById('wb')) return false
  let button = document.getElementById('xcOpenSecondary')
  if (!button) {
    button = document.createElement('button')
    button.id = 'xcOpenSecondary'
    button.textContent = '＋ 多开'
    button.title = '每次点击新开一个官服副窗，登录状态独立'
    button.style.cssText = 'position:absolute;top:3px;left:108px;z-index:10;height:24px;padding:0 11px;' +
      'font:13px "Microsoft YaHei",sans-serif;cursor:pointer;-webkit-app-region:no-drag;' +
      'color:#ffe5ae;background:#402f20;border:1px solid #ac8955;border-radius:4px'
    button.onmouseenter = () => { button.style.background = '#72502a' }
    button.onmouseleave = () => { button.style.background = '#402f20' }
    top.appendChild(button)
  }
  button.disabled = false
  return new Promise(resolve => {
    button.onclick = () => {
      button.onclick = null
      button.disabled = true
      resolve(true)
    }
  })
}

function attach(windowId) {
  if (!Number.isInteger(windowId)) return false
  const owner = BrowserWindow.fromId(windowId)
  if (!isShell(owner)) return false
  const host = owner.webContents
  if (bindings.has(host)) return true
  const binding = {}
  bindings.set(host, binding)
  const reset = () => {
    host.removeListener('did-start-navigation', navigating)
    host.removeListener('destroyed', reset)
    if (bindings.get(host) === binding) bindings.delete(host)
  }
  function navigating(_, url, inPlace, main) { if (main && !inPlace) reset() }
  host.on('did-start-navigation', navigating)
  host.once('destroyed', reset)
  async function listen() {
    try {
      while (bindings.get(host) === binding && isShell(owner)) {
        if (!await host.executeJavaScript('(' + waitForLauncher.toString() + ')()')) break
        if (bindings.get(host) !== binding || !isShell(owner)) break
        try {
          await installer.whenIdle()
          if (bindings.get(host) !== binding || !isShell(owner)) break
          if (!clearCookies) notice(owner, '多开模块已更新，请完整退出微端后重开。')
          else openWindow(owner)
        } catch (_) {
          notice(owner, '副窗启动失败，请检查小抄更新是否完整并重启微端。主窗口可继续使用。')
        }
      }
    } catch (_) { /* shell navigated or was closed */ }
    finally { reset() }
  }
  void listen()
  return true
}

// sendSync needs exactly one reply, including when the sender is no longer registered.
function loginPolicy(event) {
  const entry = pages.get(event.sender)
  event.returnValue = entry && live(entry.win) ? entry.loginKeys() : null
}
function loginFailed(event) {
  const entry = pages.get(event.sender)
  if (entry) notice(entry.win, entry.cleanupError)
}
function playerChanged(event, round, id, nickname) {
  const entry = pages.get(event.sender)
  if (entry && !(event.senderFrame && event.senderFrame.parent)) entry.updatePlayer(round, id, nickname)
}

function watchOwner(owner) {
  const children = new Set()
  function destroyAll() {
    for (const child of Array.from(children)) if (live(child)) child.destroy()
  }
  function closeWithOwner(event) {
    if (!confirm(owner, '关闭主窗口也会退出全部 ' + children.size + ' 个官服副窗。确定全部关闭？', '全部关闭')) {
      event.preventDefault()
    } else destroyAll()
  }
  owner.on('close', closeWithOwner)
  owner.once('closed', destroyAll)
  const group = {
    children,
    remove(win) {
      children.delete(win)
      if (children.size) return
      owner.removeListener('close', closeWithOwner)
      owner.removeListener('closed', destroyAll)
      owners.delete(owner)
    }
  }
  owners.set(owner, group)
  return group
}

// Runs in the owning official guest. Only these preferences may leave the page.
function readSkinSnapshot() {
  if (location.origin !== 'https://web.sanguosha.com' ||
      !(location.pathname.startsWith('/220/h5_2/') || location.pathname === '/login/air/client/h5/index')) return null
  const settings = localStorage.getItem('xcLocalOptimization.v1')
  if (!settings) return null
  const records = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (/^xcOtherSeat(?:Skin|Voices)\.v1:[1-9]\d*$/.test(key)) records.push([key, localStorage.getItem(key)])
  }
  return { settings, records }
}

async function primarySkinSnapshot(owner) {
  let timer
  try {
    const host = owner.webContents
    const guests = require('electron').webContents.getAllWebContents().filter(w =>
      !w.isDestroyed() && w.getType() === 'webview' && w.hostWebContents === host &&
      w.session === host.session && (isLoginURL(w.getURL()) || isGameURL(w.getURL())))
    if (guests.length !== 1) return null
    const guest = guests[0], url = guest.getURL()
    const data = await Promise.race([
      guest.executeJavaScript('(' + readSkinSnapshot.toString() + ')()'),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 1000) })
    ])
    return !guest.isDestroyed() && guest.getURL() === url && guest.hostWebContents === host ? data : null
  } catch (_) { return null }
  finally { clearTimeout(timer) }
}

function openWindow(owner) {
  const preload = path.join(__dirname, 'secondary-preload.js')
  fs.accessSync(preload, fs.constants.R_OK)
  const occupied = new Set(Array.from(pages.values(), entry => entry.number))
  let number = 1
  while (occupied.has(number)) number++
  const partition = 'persist:xc-ol-secondary-' + number
  const profile = session.fromPartition(partition)
  if (!profile || profile === session.defaultSession || Array.from(pages.values()).some(entry => entry.profile === profile)) {
    throw Error('Missing or occupied secondary profile')
  }
  const { win, page, bounds, show, setTitle } = require('./secondary-frame').createSecondaryFrame({
    owner, title: title + ' ' + number, partition, profile, preload,
    onFailure: () => notice(owner, '副窗标题栏加载失败，请检查小抄更新是否完整。')
  })
  let switching = false, manual = false, generation = 0
  let accounts, disconnectWuxie, disconnectReady
  const active = () => live(win) && pages.has(page)
  const autoClean = () => !!(global.config && typeof global.config.get === 'function' && global.config.get(SETTING) === true)
  const cleanupError = '副窗登录状态清理失败，已停止登录。请点击左上角副窗标题，重试切换账号。'

  function updatePlayer(round, id, nickname) {
    if (!active() || round !== generation || page.isDestroyed() || page.session !== profile ||
        !isGameURL(page.getURL())) return
    if (id === '' && nickname === '') return setTitle()
    if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id) ||
        typeof nickname !== 'string' || nickname.length > 128) return
    const name = nickname.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, '').trim()
    if (name) setTitle(titlePrefix + name + '（ID ' + id + '）')
  }

  function loginKeys() {
    const keys = manual ? LOGIN_KEYS.concat('SGS_LASTLOGIN_ACCOUNT', 'SGS_LASTLOGIN_ACCOUNT1')
      : autoClean() ? LOGIN_KEYS : []
    manual = false
    return keys
  }
  async function navigate(url, force) {
    if (switching || !active()) return
    switching = true
    let prepared = false
    try {
      if (page.getURL() && page.getURL() !== 'about:blank') await page.loadURL('about:blank')
      // A close followed by an immediate reopen must not race the previous profile's cookie write.
      await pendingCleanup.get(number)
      if (!active()) return
      if (force || autoClean()) {
        const job = force ? profile.clearStorageData({ storages: ['cookies'] }) : clearCookies(profile)
        const done = job.catch(() => {})
        pendingCleanup.set(number, done)
        try { await job }
        finally { if (pendingCleanup.get(number) === done) pendingCleanup.delete(number) }
      }
      if (!active()) return
      manual = force
      prepared = true
      await page.loadURL(url)
    } catch (error) {
      if (active() && error.code !== 'ERR_ABORTED') {
        notice(win, prepared ? '官服登录页加载失败，请检查网络后重试。' : cleanupError)
      }
    } finally { switching = false }
  }
  function guard(event, url) {
    if (!switching && isLoginURL(url) && autoClean()) {
      event.preventDefault()
      const round = generation
      setImmediate(() => { if (round === generation) void navigate(url, false) })
    }
  }

  async function inject() {
    const round = generation
    const url = page.getURL()
    if (!isLoginURL(url) && !isGameURL(url)) return
    try {
      await installer.whenIdle()
      if (!active() || round !== generation) return
      const source = await fs.promises.readFile(path.join(directory, '三国杀打小抄.js'), 'utf8')
      if (!active() || round !== generation) return
      if (!source.trim()) throw Error('Missing script')
      const snapshot = isGameURL(url) ? await primarySkinSnapshot(owner) : null
      if (!active() || generation !== round || page.getURL() !== url) return
      if (isGameURL(url)) page.send('xc:secondary:player-init', round)
      // The renderer rechecks the target in case a redirect raced the IPC request.
      const loaded = await page.executeJavaScript('(() => { if (location.origin+location.pathname !== ' +
        JSON.stringify(new URL(url).origin + new URL(url).pathname) +
        ' || window.__xcSecondaryLoaded) return; window.WDVerSion="1.0.0";' +
        'const s=document.createElement("script");s.textContent=' + JSON.stringify(source) +
        (isGameURL(url) ? ';s.xcSkinSnapshot=' + JSON.stringify(snapshot || null) : '') +
        ';try {document.body.appendChild(s)} finally {delete s.xcSkinSnapshot} return window.__xcSecondaryLoaded=!!window.XC; })()')
      if (loaded === false) throw Error('Script did not start')
    } catch (_) {
      if (active() && generation === round) notice(win, '副窗加载小抄失败，请检查更新后重新打开副窗。')
    }
  }

  const group = owners.get(owner) || watchOwner(owner)
  group.children.add(win)
  if (!pages.size) {
    ipcMain.on('xc:secondary:login', loginPolicy)
    ipcMain.on('xc:secondary:failed', loginFailed)
    ipcMain.on('xc:secondary:player', playerChanged)
  }
  pages.set(page, { number, win, profile, loginKeys, cleanupError, updatePlayer })
  win.once('closed', () => {
    pages.delete(page)
    group.remove(win)
    if (!pages.size) {
      ipcMain.removeListener('xc:secondary:login', loginPolicy)
      ipcMain.removeListener('xc:secondary:failed', loginFailed)
      ipcMain.removeListener('xc:secondary:player', playerChanged)
    }
    if (disconnectReady) disconnectReady()
    if (disconnectWuxie) disconnectWuxie()
    if (accounts) accounts.dispose()
  })
  try {
    win.on('close', event => {
      if (!confirm(win, '关闭官服副窗 ' + number + '？其他窗口将继续运行。', '关闭副窗')) event.preventDefault()
    })
    page.on('will-navigate', guard)
    page.on('will-redirect', guard)
    page.on('did-start-navigation', (_, url, inPlace, main) => {
      if (main && !inPlace) {
        generation++
        setTitle()
        if (accounts) accounts.close()
      }
    })
    page.on('dom-ready', inject)
    page.on('preload-error', () => {
      if (active()) { win.destroy(); notice(owner, '副窗预加载失败，请重新安装完整更新包。') }
    })
    page.on('new-window', event => event.preventDefault())
    accounts = require('./secondary-accounts').createSecondaryAccounts({
      win, page, bounds, profile, installer, active, notice: message => notice(win, message)
    })
    try {
      disconnectWuxie = require('./wuxie-coordinator').connectWuxie({ ipcMain, owner, win, page, profile })
    } catch (_) {
      notice(owner, '无懈联动模块未就绪，副窗仍可正常使用。')
    }
    try {
      disconnectReady = require('./room-ready-coordinator').connectRoomReady({ ipcMain, owner, win, page, profile })
    } catch (_) {
      notice(owner, '准备联动模块未就绪，副窗仍可正常使用。')
    }
    const menu = Menu.buildFromTemplate([
      { label: '账号选择', click: accounts.open },
      { label: '切换账号…', click() {
        if (!switching && confirm(win, '仅退出副窗账号并返回官服登录页？', '切换账号')) void navigate(loginURL, true)
      } },
      { label: '重新加载…', click() {
        if (switching || !confirm(win, '重新加载副窗可能中断对局。确定继续？', '重新加载')) return
        const url = page.getURL()
        if (isLoginURL(url) || !url || url === 'about:blank') void navigate(loginURL, manual)
        else page.reload()
      } },
      { label: '副窗静音', type: 'checkbox', click: item => page.setAudioMuted(item.checked) },
      { label: '返回主窗口', click: () => { if (live(owner)) focus(owner) } },
      { type: 'separator' },
      { label: '关闭副窗', click: () => win.close() }
    ])
    require('./card-theme-assets').bootstrapCardThemeAssets()
    require('./card-effect-assets').bootstrapCardEffectAssets()
    require('./card-face-theme-assets').bootstrapCardFaceThemeAssets()
    show(menu)
    void navigate(loginURL, false)
  } catch (error) { win.destroy(); throw error }
}

module.exports = { attach }
