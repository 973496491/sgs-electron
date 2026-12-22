// Owns the persistent preference, scoped CAS cookies and login navigation jobs.
// Guest preloads consume policy.keys synchronously before the official SDK runs.
const LOGIN_KEYS = ['$SGS_LOGIN_TOKEN', 'SGS_USERINFO_KEY', 'SGS_TICKET_FIRSTGET_TIME', 'SGS_login-remember_checked']
const SETTING = 'clearAutoLogin'

function isLoginURL(value) {
  try {
    const url = new URL(value)
    return url.origin === 'https://web.sanguosha.com' && url.pathname === '/login/air/client/h5/index'
  } catch (_) { return false }
}

function isLoginCookie(cookie) {
  const domain = cookie.domain.replace(/^\./, '').toLowerCase()
  return (domain === 'dobest.cn' || domain === 'cas.dobest.cn') &&
    (cookie.name === 'CASTGC' || cookie.name === 'CAS_AUTO_LOGIN')
}

function createCookieCleaner() {
  const cookieJobs = new WeakMap()
  return async function clearCookies(session) {
    if (cookieJobs.has(session)) return cookieJobs.get(session)
    const job = (async () => {
      const cookies = (await session.cookies.get({})).filter(isLoginCookie)
      for (const cookie of cookies) {
        const host = cookie.domain.replace(/^\./, '')
        await session.cookies.remove((cookie.secure ? 'https://' : 'http://') + host + (cookie.path || '/'), cookie.name)
      }
      if (session.cookies.flushStore) await session.cookies.flushStore()
      if ((await session.cookies.get({})).some(isLoginCookie)) throw new Error('登录 Cookie 未清理完成，请重试。')
    })()
    cookieJobs.set(session, job)
    try { await job } finally { if (cookieJobs.get(session) === job) cookieJobs.delete(session) }
  }
}

function registerLoginCleanup({ app, ipcMain, config, webContents, resolveSession }) {
  const navigationJobs = new WeakMap(), attached = new WeakSet()
  const clearCookies = createCookieCleaner()
  const enabled = () => config.get(SETTING) === true
  const policy = () => ({ enabled: enabled(), keys: LOGIN_KEYS.slice() })

  async function prepare(session, url) {
    if (enabled() && isLoginURL(url)) await clearCookies(session)
    return policy()
  }

  function restart(guest, url) {
    if (navigationJobs.has(guest)) return navigationJobs.get(guest)
    const job = (async () => {
      // Destroy the previous document and its authentication callbacks first.
      await guest.loadURL('about:blank')
      if (guest.isDestroyed()) return
      await prepare(guest.session, url)
      if (!guest.isDestroyed() && guest.getURL() === 'about:blank') await guest.loadURL(url)
    })()
    navigationJobs.set(guest, job)
    const release = () => { if (navigationJobs.get(guest) === job) navigationJobs.delete(guest) }
    job.then(release, release)
    return job
  }

  function report(guest) {
    const host = guest.hostWebContents
    if (host && !host.isDestroyed()) host.send('sgs-login-cleanup-error', '清理登录状态失败，登录页已停止，请重试或重启客户端。')
  }

  function guard(guest) {
    if (guest.getType() !== 'webview' || attached.has(guest)) return
    attached.add(guest)
    const navigate = (event, url) => {
      if (!enabled() || !isLoginURL(url)) return
      event.preventDefault()
      restart(guest, url).catch(() => report(guest))
    }
    guest.on('will-navigate', navigate)
    guest.on('will-redirect', navigate)
  }

  ipcMain.on('sgs-login-cleanup-policy', event => { event.returnValue = policy() })
  ipcMain.handle('sgs-login-cleanup-read', event => { resolveSession(event.sender); return policy() })
  ipcMain.handle('sgs-login-cleanup-set', (event, value) => {
    resolveSession(event.sender)
    if (typeof value !== 'boolean') throw new Error('清理自动登录设置无效。')
    config.set(SETTING, value)
    if (enabled() !== value) throw new Error('清理自动登录设置保存失败。')
    return policy()
  })
  ipcMain.handle('sgs-login-cleanup-prepare', (event, url) => prepare(resolveSession(event.sender), url))
  ipcMain.handle('sgs-login-cleanup-reload', async (event, id) => {
    resolveSession(event.sender)
    const guest = webContents.fromId(id)
    if (!guest || guest.isDestroyed() || guest.hostWebContents !== event.sender) throw new Error('登录窗口已变化，请重新打开账号选择。')
    if (!enabled() || !isLoginURL(guest.getURL())) return { deferred: true }
    await restart(guest, guest.getURL())
    return { deferred: false }
  })
  ipcMain.on('sgs-login-cleanup-failed', event => report(event.sender))
  app.on('web-contents-created', (_, contents) => guard(contents))
  // Electron 10 may reload the new guest preload before the old main process exits.
  // The explicit readiness bridge prevents a synchronous IPC call to that old main.
  global.SGSLoginCleanupReady = true
  return { prepare, clearCookies, guard }
}

module.exports = { registerLoginCleanup, createCookieCleaner, isLoginURL, isLoginCookie, LOGIN_KEYS, SETTING }
