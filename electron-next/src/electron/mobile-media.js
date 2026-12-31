'use strict'
// Only public mobile media. The renderer supplies a manifest path, never a URL.
const https = require('https')
const crypto = require('crypto')
const channel = 'xc:mobile-media:v1'
function resolveAsset(path, size) {
  if (typeof path !== 'string' || path.length > 240 || !Number.isSafeInteger(size) || size <= 0) throw Error('invalid asset')
  const cloud = /^(?:ui|audio)(?:\/\w+)+\/([a-f0-9]{32})\.(png|jpg|mp3|zip)$/.exec(path)
  const gallery = /^gallery(-audio)?\/([a-f0-9]{32})\/([\w-]+\.(png|jpg|mp3|ogg|wav))$/.exec(path)
  const type = cloud ? cloud[2] : gallery && gallery[4]
  if (!type || size > ({png:12,jpg:12,zip:64,mp3:4,ogg:4,wav:4})[type]*1048576) throw Error('invalid media')
  if (cloud) return {url:'https://mres.sanguosha.cn/update_cloud/public/'+path, hash:cloud[1], type}
  if (!!gallery[1] !== /^(mp3|wav|ogg)$/.test(type)) throw Error('invalid gallery')
  return {url:'https://sjwx-oss.sanguosha.cn/skins/'+(gallery[1]?'skins/':'image/')+gallery[3], hash:gallery[2], type}
}
function download(job) {
  const {url,hash,type,size} = job
  return new Promise((resolve,reject)=>{
    const req = https.get(url,{headers:{'Accept-Encoding':'identity'}}, res=>{
      const length=res.headers['content-length']
      if (res.statusCode!==200 || (length!=null && Number(length)!==size)) {
        reject(Error('media HTTP '+res.statusCode))
        res.destroy()
        return
      }
      const chunks=[]
      let count=0
      res.on('data',chunk=>{
        count+=chunk.length
        if(count>size) req.destroy(Error('media overflow'))
        else chunks.push(chunk)
      })
      res.on('error',reject)
      res.on('aborted',()=>reject(Error('media interrupted')))
      res.on('end',()=>{
        if(count!==size)return reject(Error('media length'))
        const data=Buffer.concat(chunks)
        if(crypto.createHash('md5').update(data).digest('hex')!==hash)return reject(Error('media digest'))
        resolve(data)
      })
    })
    const timer=setTimeout(()=>req.destroy(Error('media timeout')),type==='zip'?45000:15000)
    req.on('error',reject)
    req.once('close',()=>clearTimeout(timer))
    job.cancel=()=>req.destroy(Error('cancelled'))
  })
}
let installed=false
function install(){
  if(installed)return
  const {app,ipcMain}=require('electron')
  const clients=new Map(), queue=[]
  let active=0
  function pump(){
    while(active<4 && queue.length){
      const job=queue.shift()
      if(job.stopped)continue
      active++
      download(job).then(job.resolve,job.reject).finally(()=>{active--;pump()})
    }
  }
  function stop(job){
    job.stopped=true
    if(job.cancel)job.cancel()
    job.reject(Error('cancelled'))
  }
  ipcMain.handle(channel,async ({sender},id,path,size)=>{
    if(!/^https:\/\/web\.sanguosha\.com\/220\/h5_2\//.test(sender.getURL()) ||
        !Number.isSafeInteger(id))throw Error('invalid media request')
    let jobs=clients.get(sender)
    if(path===null){
      if(jobs && jobs.has(id))stop(jobs.get(id))
      return
    }
    const job={...resolveAsset(path,size),size}
    if(!jobs){
      jobs=new Map()
      clients.set(sender,jobs)
      const clear=()=>{
        for(const j of jobs.values())stop(j)
        clients.delete(sender)
        sender.removeListener('destroyed',clear)
        sender.removeListener('did-start-navigation',navigation)
      }
      const navigation=(_,url,inPlace,main)=>{if(main&&!inPlace)clear()}
      sender.once('destroyed',clear)
      sender.on('did-start-navigation',navigation)
    }
    if(jobs.has(id)||jobs.size>=128)throw Error('media busy')
    jobs.set(id,job)
    try{
      return await new Promise((resolve,reject)=>{
        queue.push(Object.assign(job,{resolve,reject}))
        pump()
      })
    }finally{jobs.delete(id)}
  })
  app.once('before-quit',()=>{
    for(const jobs of clients.values())for(const job of jobs.values())stop(job)
    ipcMain.removeHandler(channel)
    installed=false
  })
  installed=true
}
module.exports=process.versions.electron?{install}:{resolveAsset,download}
