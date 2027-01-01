// One isolated worker per Electron process. No rendering, cookies or user preferences here.
'use strict'
const path = require('path')
const zlib = require('zlib')
const {performance} = require('perf_hooks')
const fmt = require('./skin-catalog-format')
const {createStore,read,jsonLimit} = require('./skin-catalog-store')

// File/loopback reads are isolated test fixtures only. The application IPC
// accepts neither paths nor URLs and always uses the official transport.
function readSource(options,file,limit,remaining) {
  if (!options.loopback) return read(path.join(options.directory,'skin-catalog-source',file),limit)
  return new Promise((resolve,reject)=>{
    const req=require('http').get({hostname:'127.0.0.1',port:options.loopback,path:'/'+file,agent:false}, res=>{
      if (res.statusCode!==200 || Number(res.headers['content-length'])>limit) {
        res.destroy(); reject(Error('http-'+res.statusCode)); return
      }
      const chunks=[]
      let size=0
      res.on('data',chunk=>{
        size+=chunk.length
        if (size>limit) req.destroy(Error('size-limit'))
        else chunks.push(chunk)
      })
      res.on('error',reject)
      res.on('aborted',()=>reject(Error('interrupted')))
      res.on('end',()=>resolve(Buffer.concat(chunks)))
    })
    const timer=setTimeout(()=>req.destroy(Error('timeout')),Math.max(1,remaining))
    req.on('error',reject)
    req.on('close',()=>clearTimeout(timer))
  })
}

// Send only differences against the previous in-memory snapshot. Resource numbers
// are local to one catalog. Keep existing indexes valid for players still in use.
function projection(base) {
  const previous={}
  const assets=base.mobile.assets.slice()
  const slots=new Map(assets.map(([key],i)=>[key,i]))
  const rows=(name,data)=>name==='ten'?[...data.catalog.skins,...data.dynamicCatalog]:data.entries
  for (const name of fmt.names) previous[name]=new Map(rows(name,base[name]).map(r=>[r[0],r]))
  return function plan(name,data) {
    const patch={rows:[],remove:[]}, added=[]
    let incoming=rows(name,data)
    if (name==='mobile') {
      const fresh=new Map()
      const mapping=data.assets.map(([key,size],i)=>{
        if (assets[i] && assets[i][0]===key && assets[i][1]===size) return i
        if (slots.has(key)) {
          const at=slots.get(key)
          if (assets[at][1]!==size) throw Error('size-conflict')
          return at
        }
        if (!fresh.has(key)) { fresh.set(key,assets.length+added.length); added.push([key,size]) }
        return fresh.get(key)
      })
      const ref=i=>i<0?-1:mapping[i]
      incoming=incoming.map(row=>{
        const r=row.slice()
        for (const i of [3,4,5,11]) r[i]=ref(r[i])
        r[8]=r[8].map(([id,title,kind,files,texts])=>[id,title,kind,files.map(ref),texts])
        return r
      })
      Object.assign(patch,{assets:added,offset:assets.length,version:data.version})
    } else {
      patch.versions=data.catalog.versions
      if(data.forms)patch.forms=data.forms
      // Keep voice data compressed over IPC. The query library only unpacks it on use.
      if(data.voice)patch.voice={version:data.voice.version,
        packed:zlib.gzipSync(JSON.stringify(data.voice),{level:4}).toString('base64')}
    }
    const next=new Map(incoming.map(r=>[r[0],r]))
    for (const [id,r] of next) if (JSON.stringify(previous[name].get(id))!==JSON.stringify(r)) patch.rows.push(r)
    for (const id of previous[name].keys()) if(!next.has(id)) patch.remove.push(id)
    return {patch,accept() {
      previous[name]=next
      for(const asset of added){slots.set(asset[0],assets.length);assets.push(asset)}
    }}
  }
}

async function run(options,emit) {
  const base=fmt.embedded(), store=createStore(path.join(options.directory,'skin-catalog-cache'),base.ten)
  const plan=projection(base), prior={}, current={}, baseline={}, cache={changes:{},events:[]}
  const activeData={...base}
  const direct=!options.loopback && !options.fixture
  const origin='official-v2'
  const cancelled=()=>!process.connected
  for (const name of fmt.names) {
    const initial=baseline[name]=fmt.fingerprint(base[name])
    current[name]=initial
    const saved=await store.restore(name,status=>cache.events.push({name,status}),
      meta=>meta.base===initial && (!direct || meta.origin===origin))
    if(cancelled())return
    if(!saved) continue
    try {
      const {meta,data}=saved
      if(meta.content!==initial) {
        const staged=plan(name,data)
        staged.accept()
        cache.changes[name]=staged.patch
        activeData[name]=data
      }
      current[name]=meta.content
      prior[name]=meta
      cache.events.push({name,status:'cache',version:meta.version,count:meta.count})
    } catch (_) { cache.events.push({name,status:'cache-invalid'}) }
  }
  emit('cache',cache)
  if(direct && options.notBefore>Date.now())await new Promise(resolve=>setTimeout(resolve,options.notBefore-Date.now()))
  // Leave room for timer granularity, IPC and dispatch on the legacy Windows host.
  const started=performance.now()
  const limit=Math.min(options.budget,options.deadline-Date.now())-Math.min(120,Math.max(60,options.budget*0.04))
  const elapsed=()=>Math.round(performance.now()-started)
  const check=()=>{
    if(cancelled()) throw Error('cancelled')
    if(performance.now()-started>=limit) throw Error('timeout')
  }
  const get=async(file,max)=>{
    check()
    const bytes=await readSource(options,file,max,limit-(performance.now()-started))
    check()
    return bytes
  }
  const result={changes:{},events:[]}
  try {
    const sources=direct?null:fmt.manifest(JSON.parse(await get('manifest.json',jsonLimit)),base.ten)
    const update=direct?require('./skin-catalog-official').officialSources(base,options.deadline-120):null
    await Promise.all(fmt.names.map(async name=>{
      const priorVersion=prior[name]?.version || 'embedded'
      let meta, bytes, data, fetched=0, audit
      try {
        check()
        if(update) {
          const known=prior[name]?.origin===origin && (name!=='ten' || activeData.ten.voice?.awake)?priorVersion:undefined
          const source=await update(name,activeData[name],known)
          fetched=source.bytes
          audit=source.audit
          check()
          if(source.unchanged) {
            result.events.push({name,status:'current',version:known,count:prior[name].count,bytes:fetched,audit})
            return
          }
          data=source.data
          if(name==='ten' && !data.voice)throw Error('voice-not-ready')
          const pack=fmt.describe(name,data,base.ten,source.version)
          meta={...pack.meta,origin}
          bytes=pack.bytes
        } else {
          meta=sources[name]
          fmt.validateMeta(meta)
          if(current[name]===meta.content) {
            result.events.push({name,status:'current',version:meta.version,count:meta.count,bytes:0})
            return
          }
          bytes=await get(meta.sha256+'.json.gz',meta.size)
          fetched=bytes.length
          data=await fmt.decode(name,meta,bytes,base.ten)
        }
        const present=fmt.validate(name,data,base.ten)
        const originals=name==='ten'?[...base.ten.catalog.skins,...base.ten.dynamicCatalog]:base.mobile.entries
        if(originals.some(r=>!present.has(r[0])))throw Error('missing-baseline')
        const staged=current[name]===meta.content?null:plan(name,data)
        check()
        store.commit(name,{...meta,base:baseline[name]},bytes,prior[name],check)
        if(staged) {
          staged.accept()
          result.changes[name]=staged.patch
        }
        result.events.push({name,status:staged?'updated':'current',priorVersion,version:meta.version,bytes:fetched,audit,count:meta.count,
          before:prior[name]?.count || originals.length})
      } catch(e) {
        result.events.push({name,status:e.message==='timeout'||performance.now()-started>=limit?'timeout':'fallback',reason:e.code||e.message,priorVersion,bytes:e.transferred || fetched})
      }
    }))
  } catch(e) {
    result.events.push({name:'manifest',status:e.message==='timeout'||performance.now()-started>=limit?'timeout':'fallback',reason:e.code||e.message})
  }
  result.ms=elapsed()
  if(!cancelled()) { emit('done',result); store.prune() }
}
process.once('message',options=>{
  try {
    const os=require('os')
    os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  } catch (_) { /* priority hints are optional on older hosts */ }
  function emit(phase,result) {
    if(process.connected)process.send({phase,result})
  }
  run(options,emit).catch(e=>emit('done',{events:[{name:'worker',status:'fallback',reason:e.code||e.message}]}))
    .finally(()=>{if(process.connected)process.disconnect()})
})

