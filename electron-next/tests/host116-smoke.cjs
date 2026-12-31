// Run only on the disposable installed copy under workspace tmp.
const path=require('path'),fs=require('fs'),assert=require('assert'),cp=require('child_process')
const engine=path.resolve(__dirname,'../../tmp/xc116-engine')
const app=path.join(engine,'resources/app'),user=path.join(engine,'user')
assert(fs.existsSync(path.join(app,'.xc116')))
assert(fs.existsSync(path.join(user,'三国杀打小抄.js')))
for(const file of [app,engine,user])assert.strictEqual(fs.realpathSync(file),file)
const source=fs.readFileSync(path.join(app,'main.js'),'utf8')
const html=fs.readFileSync(path.join(app,'index_wd.html'),'utf8')
const report=path.join(engine,'probe.json')
fs.writeFileSync(report,'{}')
fs.writeFileSync(path.join(user,'config.json'),'{"firstTime":false}')
const probe=String.raw`
const {app:testApp}=require('electron')
testApp.setPath('userData',process.env.PROBE_USER)
const report={}
function finish(code){
 require('fs').writeFileSync(process.env.PROBE_FILE,JSON.stringify(report))
 testApp.exit(code)
}
process.on('uncaughtException',err=>{report.error=err.stack;finish(5)})
testApp.on('web-contents-created',(_,contents)=>{
 contents.on('preload-error',(_,file,err)=>{report.preload=err.message})
 contents.on('console-message',(_,level,msg)=>{if(level>=3)(report.errors||(report.errors=[])).push(msg.slice(0,150))})
})
testApp.once('ready',()=>{
 const {session,dialog}=require('electron')
 dialog.showMessageBox=async()=>({response:1})
 session.defaultSession.protocol.interceptBufferProtocol('https',(req,cb)=>{
 if(req.url.includes('startup.php'))return cb({mimeType:'application/javascript',data:Buffer.from('')})
 if(req.url.includes('slow.png'))return setTimeout(()=>cb({error:-2}),8500)
 cb({mimeType:'text/html',data:Buffer.from('<body><input id="SGS_login-account"><input id="SGS_login-password"><button id="SGS_login-btn"></button><img src="/slow.png"></body>')})
 })
})
setTimeout(async()=>{
 const win=require('electron').BrowserWindow.getAllWindows()[0]
 report.dom=await win.webContents.executeJavaScript("['setting','xcOpenSecondary','sgsAccountPickerLauncher','topBottmDiv'].map(id=>!!document.getElementById(id))")
 const guest=require('electron').webContents.getAllWebContents().find(w=>w.hostWebContents===win.webContents)
 report.fill=await win.webContents.executeJavaScript("(async()=>{localStorage.setItem('sgsAccountPicker.v1',JSON.stringify({version:1,accounts:[{account:'fixture116',password:'dummy116',alias:'test',id:'test'}]}));document.getElementById('sgsAccountPickerLauncher').click();await new Promise(r=>setTimeout(r,200));document.querySelector('.sap-footer .sap-primary').click();await new Promise(r=>setTimeout(r,500));return !document.getElementById('sgsAccountPicker')})()")
 report.early=guest.isLoading()
 await new Promise(resolve=>setTimeout(resolve,600))
 report.values=await guest.executeJavaScript("['SGS_login-account','SGS_login-password'].map(id=>document.getElementById(id)?.value.length)")
 for(let n=0;n<40&&!report.loaded;n++){report.loaded=await guest.executeJavaScript("!!window.XC");if(!report.loaded)await new Promise(r=>setTimeout(r,100))}
 report.tarot=await guest.executeJavaScript("window.electron.ipcRenderer.invoke('read-card-theme-asset','manifest.json').then(r=>r.ok)")
 finish(report.early&&report.fill&&report.values.join()==='10,8'&&report.loaded&&report.tarot&&report.dom.every(Boolean)?0:2)
},2200)
`
const bootstrap=path.join(user,'modules/runtime/release-update.js')
const old=fs.readFileSync(bootstrap)
try{
 fs.writeFileSync(bootstrap,"exports.createUpdateChecker=()=>({check:()=>Promise.resolve()})")
 fs.writeFileSync(path.join(app,'main.js'),probe+source.replace('width: xc.config','show:false,width: xc.config').replace('autoUpdater.checkForUpdates();','').replace(/globalShortcut.register/g,'voidShortcut').replace('function createWindow()', 'function voidShortcut(){} function createWindow()'))
 fs.writeFileSync(path.join(app,'index_wd.html'),html.replace(/<script[^>]*src="https:[^>]*><[/]script>/g,'').replace(/if [(]SgsCensus[)]/g,'if(false)'))
 const r=cp.spawnSync(path.join(engine,'SGSOL.exe'),[],{env:{...process.env,PROBE_FILE:report,PROBE_USER:user},timeout:22000,windowsHide:true})
 process.stdout.write(fs.readFileSync(report)+String(r.stderr).slice(-500))
 assert.strictEqual(r.status,0)
}finally{
 fs.writeFileSync(bootstrap,old)
 fs.writeFileSync(path.join(app,'main.js'),source)
 fs.writeFileSync(path.join(app,'index_wd.html'),html)
}


