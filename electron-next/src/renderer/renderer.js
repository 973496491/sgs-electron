const urlList = [
  'https://web.sanguosha.com/login/air/client/h5/index',
  'https://web.sanguosha.com/login/air/client/h5/index',
  'https://my.4399.com/yxsgs/wd-home',
  'https://my.4399.com/yxsgs/wd-home',
  'http://web.kuaiwan.com/kwsgsn/index.html',
  'http://web.kuaiwan.com/kwsgsn/index.html',
  'https://web.sanguosha.com/login/air/feihuo/client/index',
  'https://web.sanguosha.com/login/air/feihuo/client/index',
  'https://wan.baidu.com/microend?gameId=19793595',
  'https://wan.baidu.com/microend?gameId=19793595'
]

const webview = document.getElementById('wb')
let currentPackageId = null
const accountPicker = SGSAccountPicker.attach(webview, {
  document,
  loginCleanup: SGSAccountPicker.createLoginCleanup(window.electronAPI, webview),
  getPackageId: () => currentPackageId
})

let loginNavigation = 0
async function navigateGame(url) {
  const generation = ++loginNavigation
  if (url.startsWith('https://web.sanguosha.com/login/air/client/h5/index')) {
    if (webview.getAttribute('src')) await webview.loadURL('about:blank')
    if (generation !== loginNavigation) return
    await window.electronAPI.prepareLoginPage(url)
  }
  if (generation === loginNavigation) webview.src = url
}

function showLoginCleanupError(message) {
  cxDialog({ title: '登录状态清理失败', info: message, maskClose: true })
}
window.electronAPI.onLoginCleanupError(showLoginCleanupError)

const msgList = {
  openAccountPicker() {
    accountPicker.open()
  },
  changeSize() {
    if (!webview) return
    webview
      .executeJavaScript(
        `if(window.SystemContext){
        window.SystemContext.GAME_MIN_WIDTH = 1100
        window.SystemContext.GAME_MIN_HEIGHT = 670
      }`
      )
      .then(() => {
        window.electronAPI.sendMsg('setBounds')
      })
  },
  channel(pid) {
    if (!webview) return
    currentPackageId = pid
    navigateGame(urlList[pid - 1]).catch(error => showLoginCleanupError(error.message))
  },
  switchAccount() {
    switchAccount()
  },
  executeJS(str) {
    if (!webview) return
    webview.executeJavaScript(str)
  },
  // 查询缓存大小
  getCacheSize() {
    if (!webview) return
    const id = webview.getWebContentsId()
    window.electronAPI.sendMsg('getCacheSize', id)
  },
  // 消息回调
  cacheSize(data) {
    clearCache(data)
  },
  // 清理缓存
  clearCache() {
    if (!webview) return
    const id = webview.getWebContentsId()
    window.electronAPI.sendMsg('clearCache', id)
  },
  loadingxiaochao() {
    if (!webview) return
    webview
      .executeJavaScript(
        `(() => {
        const logger = console._log || console.log

        function log() {
          try {
            logger.apply(console, ['[local-loader]'].concat(Array.from(arguments)))
          } catch (error) {}
        }

        function loadLocalScript(url, flagName) {
          if (window[flagName]) return Promise.resolve(true)

          return new Promise((resolve) => {
            const script = document.createElement('script')
            script.type = 'text/javascript'
            script.dataset.localLoader = url
            script.onload = () => {
              window[flagName] = true
              log('loaded', url)
              resolve(true)
            }
            script.onerror = (error) => {
              window[flagName] = false
              log('failed', url, error && (error.stack || error.message || error))
              if (window.XC && typeof window.XC.addTooltip === 'function') {
                window.XC.addTooltip('\u672c\u5730\u811a\u672c\u52a0\u8f7d\u5931\u8d25\uff1a' + url.replace('atom://', ''), 'acTooltip', 3000)
              }
              resolve(false)
            }
            script.src = url
            ;(document.body || document.documentElement).appendChild(script)
          }).catch((error) => {
            window[flagName] = false
            log('failed', url, error && (error.stack || error.message || error))
            if (window.XC && typeof window.XC.addTooltip === 'function') {
              window.XC.addTooltip('\u672c\u5730\u811a\u672c\u52a0\u8f7d\u5931\u8d25\uff1a' + url.replace('atom://', ''), 'acTooltip', 3000)
            }
            return false
          })
        }

        return loadLocalScript('https://www.desuwa.link/sgs/daxiaochao.user.js', '__localXiaoChaoLoaded').then(() => {
          return Promise.all([
            loadLocalScript('https://www.desuwa.link/sgs/local-card-back-enable.js', '__localCardBackLoaded')
          ])
        })
      })()`
      )
      .then(() => {
        console.log('记牌器加载')
      })
  },
  openCache() {
    if (!webview) return
    webview.executeJavaScript(`(() => {
  if (window.__sgsCacheWorkerOpened || window.__sgsCacheWorkerOpening) {
    addTooltip('缓存已开启', 'acTooltip', 1500, 'green')
    return Promise.resolve()
  }

  window.__sgsCacheWorkerOpening = true

  return fetch('atom://workerloader.js')
    .then((response) => response.text())
    .then((scriptText) => {
      if (window.__sgsCacheWorker) {
        window.__sgsCacheWorker.terminate()
        window.__sgsCacheWorker = null
      }

      if (window.__sgsCacheWorkerBlobUrl) {
        URL.revokeObjectURL(window.__sgsCacheWorkerBlobUrl)
        window.__sgsCacheWorkerBlobUrl = null
      }

      const blob = new Blob([scriptText], { type: 'application/javascript' })
      const blobUrl = URL.createObjectURL(blob)
      const worker = new Laya.Browser.window['Worker'](blobUrl)
      worker.onmessage = Laya.WorkerLoader.I.worker.onmessage
      Laya.WorkerLoader.I.worker = worker
      window.__sgsCacheWorker = worker
      window.__sgsCacheWorkerBlobUrl = blobUrl
      window.__sgsCacheWorkerOpened = true
      addTooltip('缓存已开启', 'acTooltip', 1500, 'green')
    })
    .finally(() => {
      window.__sgsCacheWorkerOpening = false
    })
})()`)
  },
  closeCache() {
    if (!webview) return
    webview.executeJavaScript(`(() => {
  if (window.__sgsCacheWorker) {
    window.__sgsCacheWorker.terminate()
    if (window.Laya?.WorkerLoader?.I?.worker === window.__sgsCacheWorker) {
      window.Laya.WorkerLoader.I.worker = null
    }
    window.__sgsCacheWorker = null
  }

  if (window.__sgsCacheWorkerBlobUrl) {
    URL.revokeObjectURL(window.__sgsCacheWorkerBlobUrl)
    window.__sgsCacheWorkerBlobUrl = null
  }

  window.__sgsCacheWorkerOpened = false
  window.__sgsCacheWorkerOpening = false
})()`)
  }
}

var min = document.getElementById('min')
if (min) {
  min.addEventListener('click', () => {
    window.electronAPI.sendMsg('window-min')
  })
}

var close = document.getElementById('close')
if (close) {
  close.addEventListener('click', () => {
    cxDialog({
      title: '提示',
      info: '是否确定退出游戏',
      maskClose: true,
      ok: () => {
        msgList.closeCache()
        cleanup()
        window.electronAPI.sendMsg('window-close')
      },
      no: () => {}
    })
  })
}

const menutTemplate = [
  {
    text: '账号选择（OL）',
    events: {
      click: () => accountPicker.open()
    }
  },
  {
    text: '切换账号（OL）',
    events: {
      click: () => switchAccount()
    }
  },
  {
    text: '新建窗口',
    sub: Array.from({ length: 8 }, (_, i) => ({
      text: String(i + 1),
      events: {
        click: () => {
          window.electronAPI.sendMsg('createWindow', i + 1)
        }
      }
    }))
  },
  {
    text: '跳转页面',
    sub: [
      {
        text: 'ol',
        events: {
          click: () => {
            channel(1)
          }
        }
      },
      {
        text: '4399',
        events: {
          click: () => {
            channel(3)
          }
        }
      },
      {
        text: '百度',
        events: {
          click: () => {
            channel(9)
          }
        }
      }
    ]
  },
  {
    text: '加载小抄',
    selectable: true,
    events: {
      click: () => {
        msgList.loadingxiaochao()
      }
    }
  },
  {
    text: '开启缓存',
    selectable: true,
    events: {
      click: () => {
        msgList.openCache()
      }
    }
  },
  {
    text: '清除缓存',
    events: {
      click: () => {
        msgList.getCacheSize()
      }
    }
  },
  {
    type: 'cm-divider',
    text: '关闭菜单'
  }
]

const menu = new cMenu(menutTemplate)

window.onload = () => {
  window.addEventListener('keyup', (e) => {
    if (e.key == 'F12') {
      if (webview) webview.openDevTools({ mode: 'detach' })
    }
  })

  document.getElementById('cmenu').addEventListener(
    'click',
    function (e) {
      menu.toggle(e)
    },
    false
  )
}

function channel(packageId) {
  cxDialog({
    title: '提示',
    info: '页面将会刷新',
    maskClose: true,
    ok: () => {
      msgList['channel'](packageId)
      menu.init(menutTemplate)
    },
    no: () => {}
  })
}

function switchAccount() {
  if (!webview || (currentPackageId !== 1 && currentPackageId !== 2)) {
    cxDialog({ title: '提示', info: '账号切换目前仅支持 OL 登录页', maskClose: true })
    return
  }

  cxDialog({
    title: '切换账号',
    info: '当前窗口将退出登录并返回账号选择页。确定继续？',
    maskClose: true,
    ok: async () => {
      try {
        await webview.executeJavaScript(
          "localStorage.removeItem('SGS_LASTLOGIN_ACCOUNT'); localStorage.removeItem('SGS_LASTLOGIN_ACCOUNT1')"
        )
      } catch (error) {
        // 登录状态仍由下面的会话 Cookie 清理决定。
      }

      try {
        await window.electronAPI.clearCurrentAccountSession()
        await navigateGame(urlList[0])
      } catch (error) {
        cxDialog({ title: '切换账号失败', info: String(error && error.message ? error.message : error), maskClose: true })
      }
    },
    no: () => {}
  })
}

function clearCache(data) {
  const size = (data / 1024 / 1024).toFixed(2)
  cxDialog({
    title: '提示',
    info: `缓存大小为${size}MB,是否清除缓存`,
    maskClose: true,
    ok: () => {
      msgList['clearCache']()
    },
    no: () => {}
  })
}

const cleanup = window.electronAPI.onMessage((msg, param) => {
  if (msgList[msg]) {
    msgList[msg](param)
  }
})

window.electronAPI.loadElectronFrame().then(async (data) => {
  console.log('初始化')

  const { partition, packageId } = data
  currentPackageId = packageId
  const WDVerTxt = document.getElementById('WDVerSion')
  WDVerTxt.innerHTML = document.title = '三国杀' + partition

  WDVerTxt.addEventListener(
    'contextmenu',
    (e) => {
      e.preventDefault()
      window.electronAPI.sendMsg('menu')
    },
    false
  )

  webview.partition = 'persist:sgs' + partition
  await navigateGame(urlList[packageId - 1])
}).catch(error => showLoginCleanupError(error.message || '登录页尚未加载，请重试。'))

webview.addEventListener('dom-ready', () => {
  const id = webview.getWebContentsId()
  console.log('WebContents ID:', id)
})
