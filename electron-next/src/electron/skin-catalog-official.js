// This module runs only in the short-lived game Node process.
'use strict'
const https=require('https')
const crypto=require('crypto')
const {loadTen}=require('./skin-catalog-reader')
const {projectTen}=require('./skin-catalog-ten')
const {withVoices}=require('./skin-catalog-voice')
const {loadMobile}=require('./skin-catalog-mobile')
const tenRoot='https://web.sanguosha.com/10/pc/'
const decoderHash='af1c27938880ab5edb4c48bb2279ee7da9c263ab04b8ea62db9d751b5dbf9279'
function allowed(url) {
  return /^https:\/\/web\.sanguosha\.com\/10\/pc\/(?:versionConf\.js|res\/assets\/(?:default\.res|spinePngHash)\.json|libs\/min\/resc\?v=2020032001|(?:res\/config\/Config\.sgs|version\.json)\?v=[a-f0-9]{1,32})$/.test(url) ||
    url==='https://waym.sanguosha.cn/update/cloud.php' ||
    /^https:\/\/mres\.sanguosha\.cn\/update_cloud\/public\/cloud_\d{6,12}\.zip$/.test(url) ||
    /^https:\/\/sjwx-oss\.sanguosha\.cn\/skins\/image\/[\w-]+\.(?:jpg|png)$/.test(url) ||
    /^https:\/\/sjwx-oss\.sanguosha\.cn\/skins\/skins\/[\w-]+\.(?:mp3|wav|ogg)$/.test(url) ||
    /^https:\/\/share\.sanguosha\.cn\/api\/skins\/[1-9]\d{0,15}\/detail$/.test(url) ||
    /^https:\/\/share\.sanguosha\.cn\/api\/skins\/list\?page=[1-9]\d?&type=[123]&limit=100$/.test(url)
}
function request(url,limit,remaining,head=false) {
  return new Promise((resolve,reject)=>{
    if(!allowed(url))return reject(Error('source-rejected'))
    const req=https.get(url,{method:head?'HEAD':'GET',agent:false,headers:{'Accept-Encoding':'identity','Cache-Control':'no-cache'}},res=>{
      if(res.statusCode!==200 || Number(res.headers['content-length'])>limit) {
        res.destroy()
        reject(Error('http-'+res.statusCode))
        return
      }
      if (head) {
        const size=Number(res.headers['content-length'])
        const digest=String(res.headers.etag||'').replace(/^"|"$/g,'').toLowerCase()
        res.resume()
        if(!Number.isSafeInteger(size) || size<=0 || !/^[a-f0-9]{32}$/.test(digest))return reject(Error('gallery-headers'))
        resolve({size,digest})
        return
      }
      const chunks=[]
      let size=0
      res.on('data',chunk=>{
        size+=chunk.length
        if(size>limit){req.destroy(Error('size-limit'));return}
        chunks.push(chunk)
      })
      res.on('error',reject)
      res.on('aborted',()=>reject(Error('interrupted')))
      res.on('end',()=>size>limit?reject(Error('size-limit')):resolve(Buffer.concat(chunks)))
    })
    const timer=setTimeout(()=>req.destroy(Error('timeout')),Math.max(1,Math.min(15000,remaining)))
    req.once('error',reject)
    req.once('close',()=>clearTimeout(timer))
  })
}
function officialSources(base,deadline,transport=request) {
  // Version queries for both sources may overlap; at most two transfers total.
  let active=0
  const queue=[]
  async function download(url,limit,head=false) {
    if(active>=2)await new Promise(resolve=>queue.push(resolve))
    else active++
    try {
      const remaining=deadline-Date.now()
      if(remaining<=0)throw Error('timeout')
      return await transport(url,limit,remaining,head)
    } finally {
      if(queue.length)queue.shift()()
      else active--
    }
  }
  return async function update(name,current,previous) {
    let bytes=0
    async function get(url,limit) {
      const payload=await download(url,limit)
      bytes+=payload.length
      return payload
    }
    try {
      if(name==='mobile') {
        const result=await loadMobile(get,base.mobile,current,previous,base.ten,url=>download(url,12*1024*1024,true))
        return {...result,bytes}
      }
      const source=await loadTen(async(file,max)=>{
        const payload=await get(tenRoot+file,max)
        if(file.startsWith('libs/min/resc') &&
          crypto.createHash('sha256').update(payload).digest('hex')!==decoderHash)throw Error('reader-version-changed')
        return payload
      },previous)
      if(source.unchanged)return {unchanged:true,version:source.version,bytes}
      const projected=projectTen(source,base.ten)
      const data=withVoices(source,projected.data)
      return {data,version:source.version,bytes,audit:{...projected.audit,
        voiceSkins:Object.keys(data.voice.records).length,voiceTexts:data.voice.texts.length,
        voiceFiles:data.voice.files.length}}
    } catch(error) { error.transferred=bytes;throw error }
  }
}
module.exports={officialSources,allowed}

