function attachXc(webview,loginURL,loginForm) {
document.getElementById('WDVerSion').parentElement.querySelector('img[src="res/smallicon.png"]').id='setting'
for(const id of ['setting','WDVerSion']){
 const el=document.getElementById(id)
 el.style.webkitAppRegion='no-drag'
 el.style.cursor='pointer'
 el.onclick=()=>ipcRenderer.send('show-context-menu')
}
    var currentPackageId = loginForm;
    let accountPicker = null;
    function getAccountPicker() {
        if (!accountPicker) {
            accountPicker = window.SGSAccountPicker.attach(webview, {
                document,
                fillTarget: remote.getGlobal('xcFill116') ? async (view,record)=>{
                    const target=new URL(view.getURL())
                    if(target.origin!=='https://web.sanguosha.com'||target.pathname!=='/login/air/client/h5/index')
                        throw Error('请先返回 OL 登录界面。')
                    const ok=await ipcRenderer.invoke('xc116-fill',view.getWebContentsId(),record)
                    if(!ok)throw Error('登录页已变化或表单尚未就绪，请重新选择账号。')
                } : undefined,
                getPackageId: () => currentPackageId,
                loginCleanup: window.SGSAccountPicker.createLoginCleanup({
                    readLoginCleanup: () => ipcRenderer.invoke('sgs-login-cleanup-read'),
                    setLoginCleanup: enabled => ipcRenderer.invoke('sgs-login-cleanup-set', enabled),
                    reloadLoginCleanup: id => ipcRenderer.invoke('sgs-login-cleanup-reload', id)
                }, webview)
            });
        }
        return accountPicker;
    }

    let loginNavigation = 0;
    function showLoginCleanupError(error) {
        let notice = document.getElementById('sgsLoginCleanupError');
        if (!notice) {
            notice = document.createElement('div'); notice.id = 'sgsLoginCleanupError';
            notice.style.cssText = 'position:fixed;left:50%;top:55%;transform:translate(-50%,-50%);z-index:2147482001;padding:12px 18px;background:#302820;color:#ffb1a8;border:1px solid #865252;border-radius:6px';
            document.body.appendChild(notice);
        }
        notice.textContent = error && error.message || String(error);
    }
    ipcRenderer.on('sgs-login-cleanup-error', (_, message) => showLoginCleanupError(message));
    async function navigateGame(url) {
        const generation = ++loginNavigation;
        let loginPage = false;
        try { const target = new URL(url); loginPage = target.origin === 'https://web.sanguosha.com' && target.pathname === '/login/air/client/h5/index'; } catch (_) {}
        if (loginPage) {
            if (webview.getAttribute('src')) await webview.loadURL('about:blank');
            if (generation !== loginNavigation) return;
            await ipcRenderer.invoke('sgs-login-cleanup-prepare', url);
        }
        if (generation !== loginNavigation) return;
        const notice = document.getElementById('sgsLoginCleanupError');
        if (notice) notice.remove();
        webview.src = url;
    }
    const msgList = {
        openAccountPicker() {
            try {
                getAccountPicker().open();
            } catch (error) {
                remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                    type: 'error', title: '账号选择',
                    message: '账号选择组件加载失败，登录界面仍可使用。请重启客户端后重试。',
                    buttons: ['确定']
                });
            }
        },
        channel(packageId) {
            if(![1,3,5,9].includes(packageId)) return; currentPackageId = packageId;
            void navigateGame(loginURL[packageId - 1]).catch(showLoginCleanupError)
        },
        async switchAccount() {
            if (currentPackageId !== 1 && currentPackageId !== 2) {
                remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                    type: 'info', title: '切换账号', message: '目前仅支持 OL 账号切换', buttons: ['确定']
                });
                return;
            }
            const window = remote.getCurrentWindow();
            const choice = await remote.dialog.showMessageBox(window, {
                type: 'question', title: '切换账号',
                message: '退出当前账号并返回登录页？', buttons: ['确定', '取消'], defaultId: 1, cancelId: 1
            });
            if (choice.response !== 0) return;
            try {
                await webview.executeJavaScript("localStorage.removeItem('SGS_LASTLOGIN_ACCOUNT'); localStorage.removeItem('SGS_LASTLOGIN_ACCOUNT1'); localStorage.removeItem('SGS_login-remember_checked')");
            } catch (error) {
            }
            try {
                await ipcRenderer.invoke('clear-current-account-session');
                await navigateGame(loginURL[0]);
            } catch (error) {
                remote.dialog.showMessageBox(window, {
                    type: 'error', title: '切换账号失败',
                    message: String(error && error.message ? error.message : error), buttons: ['确定']
                });
            }
        },

 }
 window.msgList=Object.freeze({channel:msgList.channel})
 ipcRenderer.on('rendererMsg', (_,key,arg)=>{if(Object.prototype.hasOwnProperty.call(msgList,key)) msgList[key](arg)})
 let epoch=0
 webview.addEventListener('did-start-navigation', e=>{if(e.isMainFrame&&!e.isInPlace) epoch++})
 webview.addEventListener('dom-ready',async()=>{
   const token=epoch
   try {
     const url=new URL(webview.getURL())
     if (!['https:','http:'].includes(url.protocol) || !/(^|[.])(sanguosha[.]com|4399[.]com|kuaiwan[.]com|baidu[.]com)$/.test(url.hostname)) return
     await execute(webview)
     const r=await ipcRenderer.invoke('read-local-script')
     if(token!==epoch || !r.success) return
     const ok=await webview.executeJavaScript('(()=>{if(location.href!=='+JSON.stringify(url.href)+'||window.__xc116)return false;window.__xc116=true;const s=document.createElement("script");s.textContent='+JSON.stringify(r.data)+';document.body.appendChild(s);s.remove();return !!window.XC})()')
     ipcRenderer.send('xc116-result',ok)
   }catch(_){ipcRenderer.send('xc116-result',false)}
 })
    if (remote.getGlobal('IsTest')) {
        if (loginForm == 1 || loginForm == 2) {
            void navigateGame(remote.getGlobal('URLOffTest')).catch(showLoginCleanupError);
        } else {
            void navigateGame(remote.getGlobal('URLLYTest')).catch(showLoginCleanupError);
        }
    } else {
        void navigateGame(loginURL[loginForm - 1]).catch(showLoginCleanupError);
    }
    window.setTimeout(() => {
        try {
            getAccountPicker();
        } catch (error) {
            const notice = document.createElement('div');
            notice.id = 'sgsAccountPickerLoadError';
            notice.textContent = '账号选择组件加载失败，登录界面仍可使用。';
            notice.style.cssText = 'position:fixed;left:50%;top:66.6667%;transform:translate(-50%,-50%);z-index:2147482000;padding:8px 14px;background:#302820;color:#f4d99b;border-radius:6px';
            document.body.appendChild(notice);
        }
    }, 0);
}

ipcRenderer.on('set-video-path',(_,url)=>{
 const wb=document.getElementById('wb')
 wb.executeJavaScript('(()=>{const v=document.getElementById("sgsBgVideo");if(v)v.src='+JSON.stringify(url)+'})()').catch(()=>{})
})
function execute(webview) {
    return webview.executeJavaScript(`(() => {
      window.WDVerSion = '1.0.0';
      if (window.location.origin !== 'https://web.sanguosha.com' ||
          window.location.pathname !== '/login/air/client/h5/index') return;
      const userRemember = document.querySelector('#SGS_login-remember');
      if (userRemember && !window.__sgsLoginCleanupActive) {
        userRemember.addEventListener('change', () => {
          if (userRemember.checked) localStorage.setItem('SGS_login-remember_checked', 'true');
          else localStorage.removeItem('SGS_login-remember_checked');
        });
        if (localStorage.getItem('SGS_login-remember_checked') === 'true') {
          userRemember.click();
        } else {
          fetch('https://cas.dobest.cn/cas/logout?url=https%3A%2F%2Fweb.sanguosha.com%2Findex.html', {
            referrer: 'https://web.sanguosha.com/',
            referrerPolicy: 'strict-origin-when-cross-origin',
            body: null, method: 'GET', mode: 'no-cors', credentials: 'include'
          }).then(response => response.json()).catch(() => {});
        }
      }
      const userProto = document.querySelector('#SGS_userProto');
      if (userProto) {
        userProto.checked = true;
        if (userProto.parentNode) userProto.parentNode.classList.add('on');
      }
      const loginbtn = document.querySelector('#SGS_login-btn');
      if (loginbtn) {
        loginbtn.removeAttribute('disabled');
        loginbtn.classList.remove('SGS_loginbtn-disable');
      }
    })()`);
}

