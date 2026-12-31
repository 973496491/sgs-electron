'use strict'
const fs=require('fs')
const path=require('path')
const {app,ipcMain,webContents,dialog,session,shell,globalShortcut}=require('electron')
const root=app.getPath('userData')
const runtime=name=>require(path.join(root,'modules/runtime',name))
const log=msg=>{try{fs.appendFileSync(path.join(root,'app-log.txt'),'['+new Date().toISOString()+'] [微端116] '+msg+'\n')}catch(_){}}
const configPath=path.join(root,'config.json')
const data=Object.assign({width:1500,height:820,firstTime:true,packageId:1},
  fs.existsSync(configPath)?JSON.parse(fs.readFileSync(configPath,'utf8').replace(/^\uFEFF/,'')):{})
const config=global.config={
  get:(key,fallback)=>data[key]===undefined?fallback:data[key],
  set(key,value){
    const text=JSON.stringify({...data,[key]:value},null,2)
    const tmp=configPath+'.'+process.pid+'.tmp'
    fs.writeFileSync(tmp,text,{flag:'wx'})
    fs.renameSync(tmp,configPath)
    data[key]=value
  }
}
global.xcMedia116=path.join(root,'User','microclient')
let owner
const installer=runtime('release-install').getInstallCoordinator({targetDirectory:root,log})
runtime('login-cleanup').registerLoginCleanup({app,ipcMain,config,webContents,resolveSession(sender){
  if(!owner||sender!==owner.webContents)throw Error('无效窗口')
  return session.defaultSession
}})
ipcMain.handle('read-local-script',async event=>{
  try{
    if(!owner||event.sender!==owner.webContents)throw Error()
    await installer.whenIdle()
    const source=fs.readFileSync(path.join(root,'三国杀打小抄.js'),'utf8')
    log('已读取本地脚本')
    return {success:true,data:source}
  }catch(_){log('读取失败，请重新运行小抄安装器');return {success:false,suppressRemoteFallback:true}}
})
ipcMain.on('xc116-result',(event,ok)=>{
  if(owner&&event.sender===owner.webContents)log(ok?'页面已创建 XC':'页面未确认 XC')
})
// Only the local shell can request a fill. A navigation cancels the one-shot handoff.
let ticket=0
const isLogin=runtime('login-cleanup').isLoginURL
ipcMain.handle('xc116-fill', (event,id,record)=>{
  if(!owner || owner.isDestroyed() || event.sender!==owner.webContents || !Number.isInteger(id))return false
  const page=webContents.fromId(id)
  if(!page || page.hostWebContents!==event.sender || page.session!==session.defaultSession || !isLogin(page.getURL()))return false
  const key='xc116-once-'+(++ticket)
  return new Promise(resolve=>{
    let taken=false
    const cancel=()=>finish(false)
    const timer=setTimeout(cancel,4000)
    function finish(ok){
      clearTimeout(timer)
      ipcMain.removeHandler(key)
      ipcMain.removeListener(key,ack)
      page.removeListener('did-start-navigation',cancel)
      page.removeListener('destroyed',cancel)
      resolve(ok)
    }
    function ack(e,ok){if(e.sender===page&&taken)finish(ok===true)}
    page.once('did-start-navigation',cancel)
    page.once('destroyed',cancel)
    ipcMain.handle(key,e=>{
      if(taken || e.sender!==page || !isLogin(page.getURL()) || (e.senderFrame && e.senderFrame.parent))return null
      taken=true
      return record
    })
    ipcMain.on(key,ack)
    try{page.send('xc116-fill-request',key)}catch(_){cancel()}
  })
})
global.xcFill116=true
module.exports={config, attach(win){
  owner=win
  // Attach the launcher to the local shell even if the remote document never finishes.
  win.webContents.on('dom-ready',()=>{
    try {runtime('secondary-window').attach(win.id)}
    catch(_){log('多开初始化失败')}
  })
  log('启动 '+app.getVersion())
  require('./menu')(win,config,()=>{
    dialog.showMessageBox(win,{message:'请退出微端后运行小抄安装包中的 install.cmd，选择修复。',buttons:['打开小抄更新目录','取消']})
      .then(r=>{if(!r.response)shell.openPath(path.join(app.getPath('downloads'),'小抄更新'))})
  })
  require('./effects')(win,config,global.xcMedia116)
  globalShortcut.register('F6',()=>{if(!win.isDestroyed())win.webContents.send('onF6')})
  win.once('closed',()=>globalShortcut.unregister('F6'))
  for(const [name,init] of [['card-theme-assets','bootstrapCardThemeAssets'],['card-face-theme-assets','bootstrapCardFaceThemeAssets'],['card-effect-assets','bootstrapCardEffectAssets']]){
    try{runtime(name)[init]()}catch(_){log(name+' 不可用')}
  }
  runtime('release-bootstrap').bootstrapReleaseUpdates(win.id)
}}
