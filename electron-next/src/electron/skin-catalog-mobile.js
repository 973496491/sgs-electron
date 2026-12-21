// Public mobile cloud index + official gallery. Never infer an owner from a numeric ID.
'use strict'
const zlib=require('zlib')
const crypto=require('crypto')
const {readZipEntry}=require('./skin-catalog-reader')
const {fingerprint}=require('./skin-catalog-format')
const seed=require('./skin-catalog-seed.json')
const root='https://mres.sanguosha.cn/update_cloud/public/'
const galleryRoot='https://share.sanguosha.cn/api/skins/'
const photo=/^https:\/\/sjwx-oss\.sanguosha\.cn\/skins\/image\/([\w-]+\.(?:jpg|png))$/
function check(flag,reason){if(!flag)throw Error(reason)}
function parseCloud(text,version) {
  const head=/^return\s*\{\s*version\s*=\s*"(\d+)",\s*dic\s*=\s*\{\s*\r?\n/.exec(text)
  const end=/\r?\n\s*\}\s*\}\s*$/.exec(text)
  check(head && head[1]===version && end,'cloud-version')
  const resources=new Map()
  for(const line of text.slice(head[0].length,end.index).split('\n')) {
    const match=/^\s*\["([^"]+)"\]\s*=\s*\{file="([^"]+)",code="([\da-f]{32})",size=(\d+)\},\s*$/.exec(line)
    check(match,'cloud-entry')
    const [,key,file,digest,size]=match, dot=key.lastIndexOf('.')
    check(dot>0 && file===key.slice(0,key.lastIndexOf('/')+1)+digest+key.slice(dot) &&
      Number.isSafeInteger(+size) && +size>0 && !resources.has(key),'cloud-path')
    resources.set(key,[file,+size])
  }
  return resources
}
async function gallery(get) {
  const rows=[]
  for(const type of [1,2,3]) {
    let pages=1
    for(let page=1;page<=pages;page++){
      const response=JSON.parse(await get(galleryRoot+'list?page='+page+'&type='+type+'&limit=100',512*1024))
      const list=response?.data?.lists
      check(response.code===0 && Array.isArray(list?.data) && list.data.length<=100 &&
        Number.isSafeInteger(list.last_page) && list.last_page>0 && list.last_page<=40,'gallery-shape')
      pages=list.last_page
      for(const {id,general,name,inner_banner} of list.data) {
        if(Number.isSafeInteger(id) && id>0 && typeof general==='string' && typeof name==='string' &&
           name.trim() && general.trim() && photo.test(inner_banner))
          rows.push([id,general.trim().replace(/[·・&]/g,''),name.trim(),photo.exec(inner_banner)[1]])
      }
    }
  }
  check(rows.length>0,'gallery-empty')
  return rows.sort((a,b)=>a[0]-b[0])
}
// Gallery detail is metadata only. Audio bytes remain on demand. Keep an empty
// slot for a published line without a file rather than shifting the slot numbers.
async function galleryVoices(data,id,label,title,get,head,previous) {
  const result=JSON.parse(await get(galleryRoot+id+'/detail',512*1024))
  const info=result?.data?.info
  check(result.code===0 && info?.id===id && info.name?.trim()===title &&
    info.general?.trim().replace(/[·・&]/g,'')===label,'gallery-owner')
  const revision=fingerprint(info.parts || {})
  if(previous===revision)return null
  const groups=new Map()
  for (const [raw,clips] of Object.entries(info.parts || {})) {
    check(Array.isArray(clips) && clips.length<=64,'gallery-lines')
    for(const [index,clip] of clips.entries()) {
      let name=raw.trim(),kind='skill'
      if (/胜利/.test(name) && /阵亡|死亡/.test(name)) {
        name=index===clips.length-1?'阵亡':'胜利'
      }
      if (/阵亡|死亡/.test(name)) kind='death'
      else if (/胜利/.test(name)) kind='victory'
      else if (!name || /未识别|其他/.test(name)) kind='unidentified'
      const key=kind+'/'+name
      const skill=kind==='death'?-1:parseInt(fingerprint(key).slice(0,10),16)+1
      if(!groups.has(key))groups.set(key,[skill,name,kind,[],[]])
      const text=String(clip?.txt||'').trim(), url=clip?.files
      let ref=-1
      if(url) {
        const file=/^https:\/\/sjwx-oss\.sanguosha\.cn\/skins\/skins\/([\w-]+\.(?:wav|mp3|ogg))$/.exec(url)
        check(file,'gallery-voice-path')
        const meta=await head(url)
        check(meta.size<=4*1024*1024,'gallery-audio-size')
        const path='gallery-audio/'+meta.digest+'/'+file[1]
        ref=data.assets.findIndex(a=>a[0]===path)
        if(ref<0)ref=data.assets.push([path,meta.size])-1
      }
      if (text || ref>=0) {
        groups.get(key)[3].push(ref)
        groups.get(key)[4].push(text)
      }
    }
  }
  return {revision,voices:[...groups.values()].filter(r=>r[3].length)}
}
async function addGallery(data,ten,items,audit,head,get) {
  const labels=new Map(),seen=new Set(),names=new Set(),ids=new Map()
  const requested=new Set()
  function addLabel([family,label]) {
    if(!labels.has(label))labels.set(label,family)
    else if(labels.get(label)!==family)labels.set(label,null)
  }
  for(const row of ten.catalog.generals)addLabel(row.slice(1))
  for(const pair of ten.catalog.versions)addLabel(pair)
  for(const [position,row] of data.entries.entries()){
    ids.set(row[0],position)
    for(const pair of row[2]){
      addLabel(pair)
      names.add(JSON.stringify([pair[0],row[1]]))
    }
  }
  for(const [id,label,title,filename] of items) {
    const family=labels.get(label),key='cloud-gallery-'+id,identity=JSON.stringify([family,title])
    if(!family){audit.noPage++;continue}
    if(requested.has(key))continue
    requested.add(key)
    // The list can stay identical while an existing gallery skin gains lines.
    if(ids.has(key)){
      const index=ids.get(key),row=data.entries[index]
      if(row[1]!==title || !row[2].some(p=>p[0]===family && p[1]===label))continue
      const changed=await galleryVoices(data,id,label,title,get,head,row[12])
      if(changed){
        check(!row[8].length || changed.voices.length,'empty-gallery-update')
        const next=row.slice()
        next[8]=changed.voices
        next[12]=changed.revision
        data.entries[index]=next
        audit.voiceUpdates=(audit.voiceUpdates||0)+1
      }
      continue
    }
    if(names.has(identity) || seen.has(filename))continue
    let info
    try { info=await head('https://sjwx-oss.sanguosha.cn/skins/image/'+filename) }
    catch (_) {audit.invalidImage=(audit.invalidImage||0)+1;continue}
    const {voices,revision}=await galleryVoices(data,id,label,title,get,head)
    const ref=data.assets.push(['gallery/'+info.digest+'/'+filename,info.size])-1
    data.entries.push([key,title,[[family,label]],ref,ref,-1,'',null,voices,key,[],-1,revision])
    audit.galleryLines=(audit.galleryLines||0)+voices.reduce((n,r)=>n+r[3].length,0)
    seen.add(filename);names.add(identity);audit.galleryAdded++
  }
}
async function loadMobile(get,base,existing,prior,ten,head) {
  const {cloud}=JSON.parse(await get('https://waym.sanguosha.cn/update/cloud.php',16384))
  check(cloud?.url===root && /^\d{6,12}$/.test(cloud.version) && /^[a-f0-9]{32}$/.test(cloud.md5),'cloud-source')
  const audit={noPage:0,galleryAdded:0,replaced:0,unmatched:0}
  let items
  try {items=await gallery(get)} catch (_) {audit.galleryUnavailable=1}
  const prefix=cloud.version+':'+cloud.md5
  const version=prefix+':'+(items?fingerprint(items):'no-gallery')
  if(prior===version && !existing.entries.some(row=>row[0].startsWith('cloud-gallery-')))
    return {unchanged:true,version,audit}
  check(seed.base===fingerprint(base),'mobile-seed-mismatch')
  const data={version:cloud.version,assets:existing.assets.slice(),entries:existing.entries.slice()}
  if(!prior?.startsWith(prefix+':')) {
    const bytes=await get(root+'cloud_'+cloud.version+'.zip',12*1024*1024)
    check(crypto.createHash('md5').update(bytes).digest('hex')===cloud.md5,'cloud-digest')
    const table=parseCloud((await readZipEntry(bytes,'cloud')).toString('utf8'),cloud.version)
    const keys=JSON.parse(zlib.gunzipSync(Buffer.from(seed.paths,'base64')))
    check(keys.length===base.assets.length && keys.length<=data.assets.length,'mobile-asset-order')
    for(let i=0;i<keys.length;i++) {
      const current=table.get(keys[i])
      if(!current){audit.unmatched++;continue}
      if(current[0]!==data.assets[i][0])audit.replaced++
      data.assets[i]=current
    }
    check(audit.unmatched<keys.length/10,'mobile-missing-assets')
  }
  if(items)await addGallery(data,ten,items,audit,head,get)
  if(prior===version && !audit.voiceUpdates && !audit.galleryAdded)return {unchanged:true,version,audit}
  return {version:audit.invalidImage?prefix+':retry-gallery':version,data,audit}
}
module.exports={loadMobile,addGallery,parseCloud,galleryVoices}

