// The webview calls install() through Electron's existing remote bridge. Never
// accept a filename, URL, code or credential from the renderer.
'use strict'
const path = require('path')
const {fork} = require('child_process')
const channel = 'xc:skin-catalog:v1'
let installed = false

function createSession(directory, loopback, budget=loopback?3000:60000) {
  const start=Date.now()
  let sendCache,sendFinal,finished=false
  const cache=new Promise(resolve=>{sendCache=resolve})
  const done=new Promise(resolve=>{sendFinal=resolve})
  // Electron 10 can crash on browser shutdown after using worker_threads.
  // Run a short-lived Node child, hidden, with no application entry point.
  const worker=fork(path.join(__dirname,'skin-catalog-worker.js'),[],{
    env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},execArgv:[],windowsHide:true,silent:true
  })
  worker.stdout.resume()
  worker.stderr.resume()
  const watchdog=setTimeout(()=>{
    worker.kill()
    finish({ms:Date.now()-start,events:[{name:'worker',status:'timeout'}]})
  },Math.max(1,budget-30))
  function finish(result) {
    if (finished) return
    clearTimeout(watchdog)
    finished=true
    sendCache({events:[]})
    sendFinal(result)
  }
  function fail(reason) {
    finish({events:[{name:'worker',status:'fallback',reason}]})
  }
  worker.on('message',({phase,result})=>phase==='cache'?sendCache(result):finish(result))
  worker.once('error',()=>fail('worker-error'))
  worker.once('exit',()=>fail('worker-exit'))
  worker.send({directory,loopback,budget,deadline:start+budget,notBefore:start+(loopback?0:3000)},error=>{if(error)fail('worker-send')})
  return {cache,done,stop(){
    if (finished) return
    worker.kill()
    fail('cancelled')
  }}
}

function install() {
  if (installed) return
  const {app,ipcMain}=require('electron')
  let session
  const clients=new Map()
  function leave(sender) {
    const cleanup=clients.get(sender)
    if (!cleanup) return
    clients.delete(sender)
    sender.removeListener('destroyed',cleanup)
    sender.removeListener('did-start-navigation',cleanup.navigation)
    if(!clients.size && session)session.stop()
  }
  ipcMain.handle(channel,(event,phase)=>{
    const sender=event.sender
    if (phase==='stop') { leave(sender); return }
    if (phase==='cache' && !clients.has(sender)) {
      if(!session)session=createSession(app.getPath('userData'))
      const cleanup=()=>leave(sender)
      cleanup.navigation=(_,url,inPlace,main)=>{if(main && !inPlace)cleanup()}
      clients.set(sender,cleanup)
      sender.once('destroyed',cleanup)
      sender.on('did-start-navigation',cleanup.navigation)
    }
    if (!clients.has(sender) || !['cache','done'].includes(phase)) return
    return session[phase]
  })
  app.once('before-quit',()=>{
    for (const sender of clients.keys()) leave(sender)
    ipcMain.removeHandler(channel)
    installed=false
  })
  installed=true
}
module.exports = process.versions.electron ? {install} : {install, createSession}

