// Isolated cookies/storage and the actual guest preload; no real account state.
const assert = require('assert/strict')
const fs = require('fs'), vm = require('vm'), path = require('path')
const { EventEmitter } = require('events')
const { registerLoginCleanup, LOGIN_KEYS } = require('../src/electron/login-cleanup')
const picker = require('../src/renderer/account-picker')
const login = 'https://web.sanguosha.com/login/air/client/h5/index'

async function main() {
  const ipcMain = new EventEmitter(), handlers = new Map(), app = new EventEmitter()
  ipcMain.handle = (key, fn) => handlers.set(key, fn)
  let setting = false, denySave = false, denyRemove = false, removed = [], flushes = 0
  let cookies = [
    { domain: '.dobest.cn', name: 'CASTGC', path: '/', secure: false },
    { domain: '.dobest.cn', name: 'CAS_AUTO_LOGIN', path: '/auth/', secure: true },
    { domain: 'unrelated.invalid', name: 'CASTGC', path: '/' },
    { domain: '.dobest.cn', name: 'other-cookie', path: '/' },
    { domain: 'web.sanguosha.com', name: 'SGSDEVICEID', path: '/' }
  ]
  const session = { cookies: {
    get: async () => cookies,
    remove: async (url, name) => {
      if (denyRemove) throw Error('remove failed')
      removed.push([url, name]); cookies = cookies.filter(item => item.name !== name || !item.domain.endsWith('dobest.cn'))
    }, flushStore: async () => { flushes++ }
  } }
  const sender = { isDestroyed: () => false, send() {} }
  let current = login, transitions = [], releaseBlank
  const guest = Object.assign(new EventEmitter(), {
    hostWebContents: sender, session, isDestroyed: () => false,
    getType: () => 'webview', getURL: () => current,
    loadURL: async url => { transitions.push(url); current = url; if (releaseBlank) await releaseBlank }
  })
  const controller = registerLoginCleanup({ app, ipcMain,
    config: { get: () => setting, set(key, value) { if (denySave) throw Error('save failed'); setting = value } },
    webContents: { fromId: id => id === 7 ? guest : null },
    resolveSession: owner => { assert.equal(owner, sender); return session }
  })
  const invoke = (key, ...args) => handlers.get('sgs-login-cleanup-' + key)({ sender }, ...args)
  assert.equal((await invoke('read')).enabled, false)
  await invoke('prepare', login); assert.equal(removed.length, 0)
  await assert.rejects(async () => invoke('set', 'true'))
  denySave = true; await assert.rejects(async () => invoke('set', true)); assert.equal(setting, false); denySave = false
  await invoke('set', true)
  await invoke('prepare', 'https://example.invalid/login/air/client/h5/index'); assert.equal(removed.length, 0)
  await Promise.all([invoke('prepare', login), invoke('prepare', login)])
  assert.deepEqual(removed, [['http://dobest.cn/', 'CASTGC'], ['https://dobest.cn/auth/', 'CAS_AUTO_LOGIN']])
  assert.equal(flushes, 1); assert.equal(cookies.length, 3)
  process.stdout.write('PASS preference validation/failure, scoped cookies, secure paths and merged cleanup\n')

  const event = {}; ipcMain.emit('sgs-login-cleanup-policy', event)
  assert.deepEqual(event.returnValue, { enabled: true, keys: LOGIN_KEYS })
  // The legacy host lives outside this checkout. Its reviewed patch contains the
  // complete two-line preload plus the new hook, so the default test is portable.
  const patch = fs.readFileSync(path.join(__dirname, '../patches/login-cleanup-host.patch'), 'utf8')
  const section = patch.split('diff --git a/script/electron_renderer.js b/script/electron_renderer.js\n')[1]
  assert(section && /@@ -1,2 \+1,\d+ @@/.test(section), 'Native preload patch must cover the complete file')
  const nativeSource = section.split('\n').filter(line => line.startsWith(' ') ||
    line.startsWith('+') && !line.startsWith('+++')).map(line => line.slice(1)).join('\n') + '\n'
  const preload = process.argv[2] ? fs.readFileSync(path.resolve(process.argv[2]), 'utf8') : nativeSource
  function runPreload({ enabled = true, ready = true, pathname = '/login/air/client/h5/index', fail = false } = {}) {
    const data = new Map([...LOGIN_KEYS.map(key => [key, 'synthetic-token']), ['user-setting', 'preserved']])
    const signals = [], location = { origin: 'https://web.sanguosha.com', pathname, replace: url => signals.push(url) }
    const window = { location, stop: () => signals.push('stopped') }
    vm.runInNewContext(preload, { window, location, process: {isMainFrame:true}, localStorage: {
      removeItem(key) { if (fail) throw Error('storage denied'); data.delete(key) }, getItem: key => data.get(key) || null
    }, require: name => { assert.equal(name, 'electron'); return { remote: { getGlobal: () => ready }, ipcRenderer: {
      on: key => assert.equal(key, 'xc116-fill-request'), sendSync: () => { assert(ready); return { enabled, keys: LOGIN_KEYS } }, send: key => signals.push(key)
    } } } })
    return { data, signals, window }
  }
  let result = runPreload(); assert(LOGIN_KEYS.every(key => !result.data.has(key))); assert.equal(result.data.get('user-setting'), 'preserved')
  assert.equal(result.window.__sgsLoginCleanupActive, true)
  result = runPreload({ enabled: false }); assert(LOGIN_KEYS.every(key => result.data.has(key)))
  result = runPreload({ pathname: '/220/h5_2/' }); assert(LOGIN_KEYS.every(key => result.data.has(key)))
  result = runPreload({ ready: false }); assert(LOGIN_KEYS.every(key => result.data.has(key)))
  result = runPreload({ fail: true }); assert.deepEqual(result.signals, ['stopped', 'sgs-login-cleanup-failed', 'about:blank'])
  process.stdout.write('PASS actual preload clears only login keys before SDK; off/game/failure branches\n')

  current = '/220/h5_2/'; assert.deepEqual(await invoke('reload', 7), { deferred: true }); assert.equal(transitions.length, 0)
  await assert.rejects(() => invoke('reload', 9))
  current = login; await invoke('reload', 7); assert.deepEqual(transitions, ['about:blank', login])
  transitions = []; current = login
  let unlock; releaseBlank = new Promise(resolve => { unlock = resolve })
  const first = invoke('reload', 7), second = invoke('reload', 7); unlock(); await Promise.all([first, second]); releaseBlank = null
  assert.deepEqual(transitions, ['about:blank', login])
  transitions = []; controller.guard(guest); controller.guard(guest); assert.equal(guest.listenerCount('will-navigate'), 1)
  let prevented = false; guest.emit('will-navigate', { preventDefault() { prevented = true } }, login)
  await new Promise(resolve => setImmediate(resolve)); assert(prevented); assert.deepEqual(transitions, ['about:blank', login])
  transitions = []; denyRemove = true
  cookies.push({ domain: '.dobest.cn', name: 'CASTGC', path: '/' })
  await assert.rejects(() => invoke('reload', 7)); assert.deepEqual(transitions, ['about:blank']); denyRemove = false
  process.stdout.write('PASS deferred game toggle, guest ownership, blank-before-clean, merged reload and fail-closed navigation\n')

  const bridge = picker.createLoginCleanup({
    readLoginCleanup: () => invoke('read'), setLoginCleanup: value => invoke('set', value),
    reloadLoginCleanup: () => Promise.reject(Error('fixture reload failed'))
  }, { getWebContentsId: () => 7 })
  assert.deepEqual(await bridge.set(false), { enabled: false, message: '已关闭，下次不再清理自动登录。' })
  const failed = await bridge.set(true); assert(failed.enabled && failed.error && setting)
  process.stdout.write('PASS persisted-on state remains visible when immediate cleanup fails\n')
}
main().catch(error => { process.stderr.write(error.stack + '\n'); process.exitCode = 1 })
