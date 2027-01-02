// Isolated Electron 10. Only --official-login loads a public login form. Never copy real profiles.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { spawnSync } = require('node:child_process')
if (process.argv.includes('--close-only') && process.argv.includes('--official-login')) {
  throw Error('Close diagnostics only run offline')
}
const engine = path.dirname(process.env.XC_RELEASE_ELECTRON || 'F:/Game/SGSOL/SGSOL.exe')
const host = path.join(engine, 'resources/app')
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'xc-secondary-'))
const appDir = path.join(folder, 'resources/app'), user = path.join(folder, 'user')
const live = process.env.XC_SECONDARY_ROOT
fs.mkdirSync(path.join(appDir, 'script'), { recursive: true })
fs.mkdirSync(path.join(folder, 'locales'))
fs.copyFileSync(process.env.XC_RELEASE_ELECTRON || path.join(engine, 'SGSOL.exe'), path.join(folder, 'electron.exe'))
for (const name of fs.readdirSync(engine).filter(s => /\.(pak|dll|dat|bin)$/i.test(s)).concat('locales/en-US.pak')) {
  fs.copyFileSync(path.join(engine, name), path.join(folder, name))
}
for (const entry of require('../release-files.json').files) {
  if (!entry.target.startsWith('modules/runtime/') && !['三国杀打小抄.js', 'version.json', 'card-themes/tarot/manifest.json'].includes(entry.target)) continue
  const dest = path.join(user, entry.target)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(live ? path.join(live, entry.target) : path.resolve(__dirname, '../..', entry.source), dest)
}
const write = (file, data) => fs.writeFileSync(path.join(appDir, file), data)
if (process.argv.includes('--wuxie') || process.argv.includes('--room-ready')) {
  if (process.argv.includes('--official-login')) throw Error('Wuxie probe only runs offline')
  const ol = process.env.XC_OL_ENGINE || path.resolve(__dirname, '../../tmp/ten-year-mingzhaoyun-20261212/ol')
  for (const name of ['laya.core.min.js', 'laya.ani.min.js']) fs.copyFileSync(path.join(ol, name), path.join(appDir, name))
  fs.cpSync(path.join(engine, 'swiftshader'), path.join(folder, 'swiftshader'), {recursive:true})
  fs.copyFileSync(path.join(__dirname,'wuxie-electron.cjs'), path.join(appDir,'wuxie-electron.cjs'))
  fs.copyFileSync(path.join(__dirname,'room-ready-electron.cjs'), path.join(appDir,'room-ready-electron.cjs'))
  const file = path.join(user, '三国杀打小抄.js')
  const source = fs.readFileSync(file,'utf8')
  // Only the disposable copy exposes its existing closure to the synthetic scene.
  fs.writeFileSync(file, source.replace('  const aliveCountrySummary =', '  window.__wuxieProbe = { laya, linkedWuxie, linkedRoomReady };\n  const aliveCountrySummary ='))
}
write('index_wd.html', fs.readFileSync(path.join(host, 'index_wd.html'), 'utf8')
  .replace(/<script\b[^>]*\bsrc=["']https?:[^>]*><\/script>/g, ''))
for (const name of ['electron_frame.js', 'electron_renderer.js', 'account-picker.js']) {
  fs.copyFileSync(path.join(host, 'script', name), path.join(appDir, 'script', name))
}
fs.mkdirSync(path.join(appDir, 'res'))
for (const file of fs.readdirSync(path.join(host, 'res')).filter(s => /\.png$/i.test(s))) {
  if (fs.statSync(path.join(host, 'res', file)).isFile()) fs.copyFileSync(path.join(host, 'res', file), path.join(appDir, 'res', file))
}
write('package.json', JSON.stringify({ name: 'xc-secondary-test', version: '1.0.0', main: 'main.js' }))

function probe() {
  const { app, BrowserWindow, Menu, ipcMain, dialog, session, webContents } = require('electron')
  const path = require('path'), fs = require('fs'), assert = require('assert').strict
  const user = path.resolve(__dirname, '../../user')
  app.setPath('userData', user)
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-background-networking')
  const official = process.argv.includes('--official-login')
  if (!official) app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND')
  app.on('window-all-closed', () => {})
  const legacy = process.argv.includes('--legacy')
  const results = { version: process.versions.electron, legacy, official, passed: [], alerts: [], errors: [],
    hostCloneWarnings: 0, primaryBlankStorageErrors: 0 }
  const pass = s => results.passed.push(s)
  let finished = false
  function done(error) {
    if (finished) return
    finished = true
    if (error) results.error = error.stack || String(error)
    fs.writeFileSync(path.join(user, 'report.json'), JSON.stringify(results, null, 2))
    app.exit(error ? 1 : 0)
  }
  process.on('uncaughtException', done)
  process.on('unhandledRejection', done)
  setTimeout(() => done(Error('Timeout')), process.argv.includes('--room-ready') ? 47000 : 32000)
  const pause = () => new Promise(resolve => setTimeout(resolve, 55))
  async function until(label, read) {
    for (let i = 0; i < (official ? 250 : 110); i++) {
      const value = await read()
      if (value) return value
      await pause()
    }
    throw Error(label)
  }
  const runtime = file => require(path.join(user, 'modules/runtime', file))
  const login = 'https://web.sanguosha.com/login/air/client/h5/index'
  const game = 'https://web.sanguosha.com/220/h5_2/index.php'
  global.PackageId = 1
  global.LoginURL = [login]
  global.IsTest = global.IsDebug = false
  global.ChannelId = 0
  let clean = official, checks = 0
  global.config = { get: key => key === 'clearAutoLogin' && clean }
  if (!legacy) runtime('login-cleanup').registerLoginCleanup({
    app, ipcMain, config: global.config, webContents, resolveSession: () => session.defaultSession
  })
  runtime('release-update').createUpdateChecker = () => ({ check() { checks++ } })
  const source = fs.readFileSync(path.join(user, '三国杀打小抄.js'), 'utf8')
  ipcMain.handle('read-local-script', () => ({ success: true, data: source }))
  const menus = new WeakMap()
  let confirm = true, child
  dialog.showMessageBoxSync = () => confirm ? 0 : 1
  dialog.showMessageBox = async (_, options) => { results.alerts.push(options.message); return { response: 1 } }
  const fixture = '<!doctype html><meta charset="utf-8"><body>OL fixture<input id="SGS_login-account">' +
    '<input type="password" id="SGS_login-password"><button id="SGS_login-btn" disabled>登录</button><script>' +
    'window.fixtureClicks=0;document.querySelector("#SGS_login-btn").onclick=()=>fixtureClicks++;' +
    'window.fixtureToken=localStorage.getItem("$SGS_LOGIN_TOKEN");window.fixtureErrors=[];' +
    'window.addEventListener("error",e=>fixtureErrors.push(e.message));</script>'
  const intercept = profile => new Promise(resolve => profile.protocol.interceptStringProtocol('https', (request, reply) =>
    reply({ mimeType: 'text/html', data: fixture }), resolve))
  let primaryShell
  app.on('web-contents-created', (_, wc) => {
    wc.on('preload-error', (_, file, err) => results.errors.push('preload '+err.message))
    wc.on('console-message', (_, level, msg) => {
      // Both diagnostics reproduced with the original script, before adding the launcher.
      // Keep counts separate and never exempt the secondary or a real login/game page.
      if (wc === primaryShell && /ELECTRON_GUEST_VIEW_MANAGER_CALL.*An object could not be cloned/.test(msg)) {
        results.hostCloneWarnings++
        return
      }
      if (wc.hostWebContents === primaryShell && primaryShell && wc.getURL() === 'about:blank' &&
          /SecurityError: Failed to read the 'localStorage' property/.test(msg)) {
        results.primaryBlankStorageErrors++
        return
      }
      if (official) return
      if (level >= 3 && !/Failed to load resource|ERR_|favicon|Uncaught.*NetworkError/.test(msg) && results.errors.length < 8)
        results.errors.push([wc.getType(), wc.getURL().split('?')[0], msg.slice(0, 125)])
    })
  })
  app.whenReady().then(async () => {
    const profile = session.fromPartition('persist:xc-ol-secondary-1')
    const first = session.defaultSession
    await intercept(first)
    if (!official) await intercept(profile)
    // Emulate a fresh old host with no account-cleanup bindings as well as the current local frame.
    const main = new BrowserWindow({ show: false, width: 1500, height: 820, webPreferences: {
      webviewTag: true, nodeIntegration: true, contextIsolation: false, enableRemoteModule: true,
      nativeWindowOpen: true, sandbox: true, preload: path.join(__dirname, 'script/electron_frame.js')
    } })
    primaryShell = main.webContents
    const shell = code => main.webContents.executeJavaScript(code)
    const ready = () => shell('!!document.querySelector("#xcOpenSecondary:not(:disabled)")')
    const open = () => shell('document.getElementById("xcOpenSecondary").click()')
    const secondary = () => BrowserWindow.getAllWindows().find(win => win !== main)
    const gameView = (win = child) => win.getBrowserViews().find(view => view.webContents.session !== first)
    const gamePage = (win = child) => gameView(win).webContents
    const run = code => gamePage().executeJavaScript(code)
    const command = name => {
      const item = menus.get(child).items.find(entry => entry.label === name)
      assert(item)
      item.click(undefined, child)
    }
    const proto = BrowserWindow.prototype
    proto.show = function () {}
    Menu.prototype.popup = function (options) {
      assert.equal(options.y, gameView(options.window).getBounds().y)
      menus.set(options.window, this)
    }
    async function openMenu(win, id) {
      const frame = win.webContents
      await until('frame ready', () => frame.executeJavaScript('!!document.querySelector("#caption")?.textContent'))
      const point = await frame.executeJavaScript('(()=>{const r=document.getElementById('+JSON.stringify(id)+').getBoundingClientRect();' +
        'const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);' +
        'return {x,y,hit:document.elementFromPoint(x,y)?.id,bar:document.getElementById("bar").offsetHeight}})()')
      assert.equal(point.hit, 'menu')
      assert.equal(point.bar, 30)
      assert.equal(gameView(win).getBounds().y, point.bar)
      menus.delete(win)
      for (const type of ['mouseDown','mouseUp']) frame.sendInputEvent({ type,x:point.x,y:point.y,button:'left',clickCount:1 })
      await until('caption menu', () => menus.has(win))
    }
    await main.loadFile(path.join(__dirname, 'index_wd.html'))
    await until('primary launcher', ready)
    const primary = webContents.getAllWebContents().find(w => w.hostWebContents === main.webContents)
    const left = code => primary.executeJavaScript(code)
    assert.equal(primary.session, first)
    assert.equal(await shell('document.querySelectorAll("#xcOpenSecondary").length'), 1)
    assert.equal(await shell('getComputedStyle(document.querySelector("#xcOpenSecondary")).webkitAppRegion'), 'no-drag')
    await new Promise(resolve => setTimeout(resolve, 300))
    const bar = await main.webContents.capturePage({x:0,y:0,width:400,height:30})
    fs.writeFileSync(path.join(user, 'title.png'), bar.toPNG())
    await left('localStorage.setItem("$SGS_LOGIN_TOKEN","main");localStorage.setItem("setting","primary")')
    const setCookie = (s, value) => s.cookies.set({ url: 'https://cas.dobest.cn', name: 'CASTGC',
      domain: '.dobest.cn', value, expirationDate: Date.now()/1000+3600 })
    const cookie = async s => (await s.cookies.get({ name: 'CASTGC' })).map(c => c.value).join()
    await setCookie(first, 'main')
    pass('real primary shell, guest and launcher')
    const point = await shell('(()=>{const r=document.querySelector("#xcOpenSecondary").getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()')
    for (const type of ['mouseDown', 'mouseUp']) main.webContents.sendInputEvent({ type, ...point, button:'left', clickCount:1 })
    child = await until('opening', secondary)
    const injected = () => run('!!(window.__xcSecondaryLoaded && window.XC)')
    await until('secondary userscript', injected)
    assert.equal(gamePage().session, profile)
    if (process.argv.includes('--close-only')) {
      // The native crash used to happen *after* closed, while freeing an attached view.
      // Wait for actual destruction and verify the surviving pages in later event-loop turns.
      async function closeAndCheck(win, close, ownerExits = false) {
        const views = win.getBrowserViews()
        const pages = views.map(view => view.webContents)
        let viewsAliveAtClose = false
        win.once('closed', () => { viewsAliveAtClose = views.every(view => !view.isDestroyed()) })
        close()
        await until('view teardown', () => win.isDestroyed() && pages.every(page => page.isDestroyed()))
        assert(viewsAliveAtClose, 'destroyed a view inside closed before native detach')
        await pause()
        if (ownerExits) return assert(main.isDestroyed())
        assert(await ready())
        assert(await left('new Promise(resolve=>setTimeout(()=>resolve(!!window.XC),80))'))
      }
      const sibling = child
      await intercept(session.fromPartition('persist:xc-ol-secondary-2'))
      await open()
      child = await until('second secondary', () => BrowserWindow.getAllWindows().find(w => w !== main && w !== sibling))
      await until('second injection', injected)
      await openMenu(child, 'caption')
      command('账号选择')
      await until('picker attached', () => child.getBrowserViews().length === 2 &&
        child.getBrowserViews().some(view => view.webContents.getURL().endsWith('secondary-accounts.html')))
      confirm = false
      child.close()
      await pause()
      assert.equal(child.getBrowserViews().length, 2)
      confirm = true
      await closeAndCheck(child, () => command('关闭副窗'))
      child = sibling
      assert(await injected())
      pass('cancel then close with account picker, sibling and primary still responsive')
      await gamePage().loadURL(game)
      await until('game injected', injected)
      await run('window.xcSecondaryPlayer.update("123456","fixture")')
      await until('nickname', () => child.getTitle().includes('fixture'))
      const closePoint = await child.webContents.executeJavaScript('(()=>{const r=document.querySelector("#close").getBoundingClientRect();' +
        'return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()')
      await closeAndCheck(child, () => {
        for (const type of ['mouseDown', 'mouseUp']) {
          child.webContents.sendInputEvent({ type, ...closePoint, button:'left', clickCount:1 })
        }
      })
      assert.equal(ipcMain.listenerCount('xc:secondary:frame'), 0)
      assert.equal(ipcMain.listenerCount('xc:secondary:player'), 0)
      assert.equal(ipcMain.listenerCount('xc:room-ready:v1'), 0)
      assert(!ipcMain._invokeHandlers.has('xc:secondary:picker-fill'))
      pass('last secondary closed after nickname update, primary responds and handlers released')
      await open()
      child = await until('reopen', secondary)
      await until('reopen injection', injected)
      assert.equal(gamePage().session, profile)
      await closeAndCheck(child, () => main.close(), true)
      pass('same partition reopened, owner exit releases attached view')
      assert.deepEqual(results.alerts, [])
      assert.deepEqual(results.errors, [])
      return done()
    }
    await openMenu(child, 'icon')
    await openMenu(child, 'caption')
    pass('icon and caption open one menu above the game view')
    assert.equal(await run('window.WDVerSion'), '1.0.0')
    assert.equal(await run('typeof require+" "+typeof window.electron'), 'undefined undefined')
    assert.equal(await run('typeof window.daxiaochaoElectron.readCardThemeAsset'), 'function')
    assert(await run('window.daxiaochaoElectron.readCardThemeAsset("manifest.json").then(r=>r.ok)'))
    assert.equal(await run('localStorage.getItem("setting")'), null)
    assert.equal(await cookie(profile), '')
    assert.equal(runtime('secondary-window').attach(child.id), false)
    pass('isolated login, full script, limited asset bridge')
    const launcher = 'document.getElementById("sgsAccountPickerLauncher")'
    await until('secondary account launcher', () => run('!!' + launcher))
    const getPanel = () => child.getBrowserViews().find(view => view.webContents.session === first)
    const dialogReady = async () => {
      const view = getPanel()
      return view && !view.webContents.isLoading() && view.webContents.getURL().endsWith('secondary-accounts.html') &&
        await view.webContents.executeJavaScript('!!document.querySelector("#sgsAccountPicker")')
    }
    const picker = code => getPanel().webContents.executeJavaScript(code)
    async function openPicker() {
      const pos = await run('(()=>{const b='+launcher+',r=b.getBoundingClientRect(); const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return {x,y,hit:document.elementFromPoint(x,y)===b}})()')
      assert(pos.hit, 'login page must not cover the launcher')
      for (const type of ['mouseDown', 'mouseUp']) gamePage().sendInputEvent({
        type, x:pos.x, y:pos.y, button:'left', clickCount:1
      })
      await until('secondary account dialog', dialogReady)
      assert.deepEqual(getPanel().getBounds(), gameView().getBounds())
      assert(await picker('document.querySelector(".sap-dialog").offsetWidth>350'), 'local dialog has a usable width')
    }
    const dismissPicker = async () => {
      // Closing destroys this renderer before Electron 10 can return executeJavaScript's result.
      void picker('document.querySelector(".sap-close").click()').catch(() => {})
      await until('picker dismissed', () => !getPanel())
    }
    if (official) {
      await until('official username + password', () => run('!!(document.querySelector("#SGS_login-account") && document.querySelector("#SGS_login-password"))'))
      await new Promise(resolve => setTimeout(resolve, 1800))
      results.form = await run('({account:document.querySelector("#SGS_login-account").offsetWidth>0, password:document.querySelector("#SGS_login-password").offsetWidth>0,button:document.querySelector("#SGS_login-btn").getBoundingClientRect().toJSON(),agree:!!document.querySelector("#SGS_userProto"),viewport:[innerWidth,innerHeight]})')
      fs.writeFileSync(path.join(user, 'login.png'), (await gamePage().capturePage()).toPNG())
      assert(results.form.account && results.form.password && results.form.agree && results.form.button.width > 0)
      assert(results.form.button.bottom <= results.form.viewport[1] && results.form.button.top >= 0)
      assert(await run(launcher+'.getBoundingClientRect().top>document.querySelector("#SGS_userProto").parentNode.getBoundingClientRect().bottom'))
      await openPicker()
      assert.equal(await picker('document.querySelectorAll(".sap-choice").length'), 0)
      await new Promise(resolve => setTimeout(resolve, 300))
      await dismissPicker()
      pass('official login real mouse opens and closes empty picker')
      pass('official OL login form loaded, no credentials supplied')
      return done()
    }
    const accounts = [{ id:'sample1', alias:'一', account:'test-user-A', password:'synthetic-A' },
      { id:'sample2', alias:'二', account:'test-user-B', password:'synthetic-B' }]
    const seed = () => shell('localStorage.setItem("sgsAccountPicker.v1",'+JSON.stringify(JSON.stringify({version:1, accounts}))+')')
    await seed()
    const beforeDrag = await run('(()=>{const r='+launcher+'.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()')
    for (const type of ['mouseDown', 'mouseMove', 'mouseUp']) {
      gamePage().sendInputEvent({type, x:beforeDrag.x - (type==='mouseDown'?0:85), y:beforeDrag.y, button:'left', clickCount:1, modifiers:type==='mouseUp'?[]:['leftButtonDown']})
      await pause()
    }
    assert(!getPanel(), 'drag should not open panel')
    const afterDrag = await run(launcher+'.getBoundingClientRect().toJSON()')
    assert(Math.abs(afterDrag.x+afterDrag.width/2-beforeDrag.x+85)<2, JSON.stringify({beforeDrag,afterDrag}))
    pass('drag moves launcher without opening picker')
    await openPicker()
    assert.equal(getPanel().webContents.session, first)
    assert.equal(await picker('document.querySelectorAll(".sap-choice").length'), 2)
    assert.equal(await run('localStorage.getItem("sgsAccountPicker.v1")'), null)
    assert.equal(await run('!!document.querySelector("#sgsAccountPicker")'), false)
    await picker('document.querySelector("[data-id=sample2]").click()')
    assert.equal(await run('document.querySelector("#SGS_login-account").value'), '')
    await picker('document.querySelector("[data-action=confirm]").click()')
    await until('picker filled and closed', () => !getPanel())
    assert(await run('document.querySelector("#SGS_login-account").value==="test-user-B" && document.querySelector("#SGS_login-password").value==="synthetic-B" && !document.querySelector("#SGS_login-btn").disabled && fixtureClicks===0'))
    assert.equal(await left('document.querySelector("#SGS_login-account").value'), '')
    pass('trusted shared picker, confirmed secondary-only fill, no auto submit')
    command('账号选择')
    await until('secondary menu picker', dialogReady)
    accounts[0].alias='new'
    await seed()
    await picker('document.querySelector("[data-action=confirm]").click()')
    assert(await picker('document.querySelector(".sap-status").textContent.includes("其他窗口")'))
    await dismissPicker()
    pass('shared revision check, menu reopen and cancel')
    await openPicker()
    await picker('document.querySelector("[data-action=mode]").click();document.querySelector("[data-id=sample1] [data-action=down]").click()')
    await until('shared store updated', () => shell('JSON.parse(localStorage.getItem("sgsAccountPicker.v1")).accounts[0].id==="sample2"'))
    await dismissPicker()
    pass('local picker edits visible to original shell')
    await until('launcher rearmed', ready)
    const otherProfile = session.fromPartition('persist:xc-ol-secondary-2')
    await intercept(otherProfile)
    await open()
    const other = await until('third window', () => BrowserWindow.getAllWindows().find(win => win !== main && win !== child))
    await until('third window injection', () => gamePage(other).executeJavaScript('!!window.__xcSecondaryLoaded'))
    assert.equal(gamePage(other).session, otherProfile)
    assert.equal(gamePage().session, profile)
    await openMenu(other, 'caption')
    assert.notEqual(menus.get(other), menus.get(child))
    assert.equal(BrowserWindow.getAllWindows().length, 3)
    assert.equal(ipcMain.listenerCount('xc:secondary:login'), 1)
    assert.equal(ipcMain.listenerCount('xc:room-ready:v1'), 1)
    other.close()
    await until('third window closed', () => other.isDestroyed())
    assert(ipcMain._invokeHandlers.has('xc:secondary:picker-fill'))
    pass('repeat click creates a separate profile and closing it preserves the first secondary')
    const idb = value => '(' + (function (value) {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open('xc-test', 1)
        request.onupgradeneeded = () => request.result.createObjectStore('values')
        request.onsuccess = () => {
          const db = request.result, tx = db.transaction('values', 'readwrite'), store = tx.objectStore('values')
          if (value) store.put(value, 'key')
          const get = store.get('key')
          tx.oncomplete = () => { db.close(); resolve(get.result || null) }
          tx.onabort = reject
        }
      })
    }).toString() + ')(' + JSON.stringify(value) + ')'
    await left(idb('primary'))
    assert.equal(await run(idb(null)), null)
    await run(idb('secondary'))
    await run('localStorage.setItem("$SGS_LOGIN_TOKEN","secondary");localStorage.setItem("setting","independent")')
    await setCookie(profile, 'secondary')
    await openPicker()
    await gamePage().loadURL(game)
    await until('game injection', injected)
    if (process.argv.includes('--skin')) {
      assert.equal(await run('skinProbe.store'), null)
      await left(`localStorage.setItem('xcLocalOptimization.v1',JSON.stringify({enabled:true,skin:true,otherPlayers:true,vertical:true,skinName:true}));
        localStorage.setItem('xcOtherSeatSkin.v1:389','{"type":"ol","id":38902,"dynamic":false}');
        localStorage.setItem('xcOtherSeatVoices.v1:389','{}')`)
      async function reloadSkin() {
        await gamePage().loadURL(game)
        await until('skin snapshot', () => run('!!window.skinProbe?.store'))
      }
      await reloadSkin()
      assert.equal(await run('Object.values(skinProbe.prefs.get()).every(Boolean)'), true)
      assert.equal(await run('skinProbe.store.getItem("setting")'), null)
      assert.equal(await run('skinProbe.store.getItem("xcOtherSeatVoices.v1:389")'), '{}')
      assert.equal(await run('JSON.parse(skinProbe.store.getItem("xcOtherSeatSkin.v1:389")).id'),38902)
      const before = await run('localStorage.getItem("xcLocalOptimization.v1")')
      await run('skinProbe.prefs.set("otherPlayers",false)')
      assert.equal(await run('localStorage.getItem("xcLocalOptimization.v1")'),before)
      assert.equal(await left('JSON.parse(localStorage.getItem("xcLocalOptimization.v1")).otherPlayers'),true)
      await left('localStorage.removeItem("xcOtherSeatSkin.v1:389")')
      await reloadSkin()
      assert.equal(await run('skinProbe.prefs.get().otherPlayers'),true)
      assert.equal(await run('skinProbe.store.getItem("xcOtherSeatSkin.v1:389")'),null)
      pass('secondary skin snapshot, isolated edits and fresh reload')
    }
    assert(!getPanel())
    assert.equal(await run('!!'+launcher), false)
    pass('navigation removes picker and launcher')
    assert.equal(await run('fixtureToken'), 'secondary')
    results.gameErrors = await run('fixtureErrors.slice(0,4)')
    assert.equal(await left(idb(null)), 'primary')
    await primary.loadURL(game)
    await until('primary game injection', () => left('!!window.XC'))
    assert.equal(await shell('document.querySelectorAll("#xcOpenSecondary").length'), 1)
    pass('both game documents, IndexedDB separation and primary reinjection')
    if (process.argv.includes('--wuxie')) {
      await require('./wuxie-electron.cjs')({primary, main, child, gamePage, left, run, pass, until, pause, results})
    }
    if (process.argv.includes('--room-ready')) {
      await require('./room-ready-electron.cjs')({primary, main, child, gamePage, left, run, pass, until, pause})
    }
    command('副窗静音')
    assert(gamePage().isAudioMuted() && !primary.isAudioMuted())
    command('副窗静音')
    assert(!gamePage().isAudioMuted())
    const reloaded = new Promise(resolve => gamePage().once('did-finish-load',resolve))
    command('重新加载…')
    await reloaded
    await until('reinjection after reload', injected)
    assert.equal(await run('fixtureToken'), 'secondary')
    pass('secondary audio, reload and reinjection')
    confirm = false
    child.close()
    await pause()
    assert(!child.isDestroyed())
    main.close()
    await pause()
    assert(!child.isDestroyed() && !main.isDestroyed())
    confirm = true
    child.close()
    await until('close', () => child.isDestroyed())
    assert.equal(ipcMain.listenerCount('xc:secondary:login'), 0)
    assert.equal(ipcMain.listenerCount('xc:secondary:frame'), 0)
    assert.equal(ipcMain.listenerCount('xc:secondary:picker-open'), 0)
    assert.equal(ipcMain.listenerCount('xc:room-ready:v1'), 0)
    assert(!ipcMain._invokeHandlers.has('xc:secondary:picker-fill'))
    await open()
    child = await until('reopen', secondary)
    await until('reopened injection', injected)
    await openMenu(child, 'caption')
    assert.equal(await run('fixtureToken'), 'secondary')
    assert.equal(await cookie(profile), 'secondary')
    pass('cancel close, cleanup, persistent secondary profile')
    command('切换账号…')
    await until('manual switch', async () => await injected() && await run('fixtureToken===null'))
    assert.equal(await cookie(profile), '')
    assert.equal(await run('localStorage.getItem("setting")'), 'independent')
    assert.equal(await run(idb(null)), 'secondary')
    pass('manual switch before fixture login script, secondary preferences retained')
    await setCookie(profile, 'secondary')
    await run('localStorage.setItem("$SGS_LOGIN_TOKEN","secondary")')
    clean = true
    child.close()
    await until('close 2', () => child.isDestroyed())
    await open()
    child = await until('reopen 2', secondary)
    await until('cleaned injection', injected)
    await openMenu(child, 'caption')
    assert.equal(await run('fixtureToken'), null)
    assert.equal(await cookie(profile), '')
    assert.equal(await cookie(first), 'main')
    assert.equal(await left('localStorage.getItem("$SGS_LOGIN_TOKEN")'), 'main')
    assert.equal(await left('localStorage.getItem("setting")'), 'primary')
    assert.equal(checks, 1)
    assert.deepEqual(results.alerts, [])
    pass('auto cleanup scoped, primary unchanged, one update check')
    const clear = profile.clearStorageData
    profile.clearStorageData = async () => { throw Error('fixture refuses cleanup') }
    command('切换账号…')
    await until('cleanup failure reported', () => results.alerts.length)
    assert.match(results.alerts.pop(), /清理失败/)
    assert.equal(gamePage().getURL(), 'about:blank')
    assert.equal(await cookie(first), 'main')
    profile.clearStorageData = clear
    command('切换账号…')
    await until('retry recovers', injected)
    pass('failed cleanup stops at blank, explicit retry succeeds')
    if (!legacy) {
      await setCookie(profile, 'secondary')
      await run('localStorage.setItem("$SGS_LOGIN_TOKEN","secondary")')
      await shell('window.msgList.channel(1)')
      await until('primary back at login', () => primary.getURL() === login && !primary.isLoading())
      await until('primary reinjected', () => left('!!window.XC'))
      assert.equal(await cookie(first), '')
      assert.equal(await left('fixtureToken'), null)
      assert.equal(await cookie(profile), 'secondary')
      assert.equal(await run('localStorage.getItem("$SGS_LOGIN_TOKEN")'), 'secondary')
      assert.equal(await shell('document.querySelectorAll("#xcOpenSecondary").length'), 1)
      pass('original primary login cleanup leaves secondary intact')
    }
    main.close()
    await until('closing owner', () => child.isDestroyed() && main.isDestroyed())
    assert.equal(ipcMain.listenerCount('xc:secondary:failed'), 0)
    pass('owner exit without orphan')
    assert.deepEqual(results.gameErrors, [])
    assert.deepEqual(results.errors, [])
    done()
  }).catch(done)
}

if (process.argv.includes('--skin')) {
  const file = path.join(user, '三国杀打小抄.js')
  fs.writeFileSync(file, fs.readFileSync(file,'utf8').replace('  function createLocalOptimizationPreferences() {',
    '  window.skinProbe = {store: inheritedSkinPreferences, prefs:createLocalOptimizationPreferences()}; function createLocalOptimizationPreferences() {'))
}
write('main.js', '(' + probe.toString() + ')()')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
if (process.argv.includes('--legacy')) {
  write('script/electron_frame.js', 'window.loadElectronFrame=()=>{const view=document.getElementById("wb");' +
    'view.addEventListener("dom-ready",async()=>{const r=await require("electron").ipcRenderer.invoke("read-local-script");' +
    'view.executeJavaScript(r.data)});view.src="https://web.sanguosha.com/login/air/client/h5/index"}')
  write('script/electron_renderer.js', 'window.electron=require("electron")')
}
const result = spawnSync(path.join(folder, 'electron.exe'), ['--no-sandbox', ...process.argv.slice(2)], {
  windowsHide: true, timeout: 53000, env, encoding: 'utf8'
})
const report = path.join(user, 'report.json')
process.stdout.write(folder+'\n')
if (fs.existsSync(report)) process.stdout.write(fs.readFileSync(report,'utf8') + '\n')
else process.stderr.write(result.stderr || String(result.error))
if (!fs.existsSync(report) || result.status !== 0 || JSON.parse(fs.readFileSync(report,'utf8')).error) process.exitCode=1
