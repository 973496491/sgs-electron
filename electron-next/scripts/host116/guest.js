if (window.location.origin === 'https://web.sanguosha.com' &&
    window.location.pathname === '/login/air/client/h5/index' &&
    window.electron.remote.getGlobal('SGSLoginCleanupReady') === true) {
    const policy = window.electron.ipcRenderer.sendSync('sgs-login-cleanup-policy');
    if (policy && policy.enabled) {
        window.__sgsLoginCleanupActive = true;
        try {
            for (const key of policy.keys) {
                localStorage.removeItem(key);
                if (localStorage.getItem(key) !== null) throw new Error('Login state not cleared');
            }
        } catch (_) {
            window.stop();
            window.electron.ipcRenderer.send('sgs-login-cleanup-failed');
            window.location.replace('about:blank');
        }
    }
}
