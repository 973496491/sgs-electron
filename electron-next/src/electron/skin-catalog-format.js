// Shared by the maintenance build and the Electron worker. Payloads are data only.
'use strict'
const crypto = require('crypto')
const zlib = require('zlib')
const LIMIT = 8 * 1024 * 1024
const names = ['ten', 'mobile']
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const fingerprint = value => hash(JSON.stringify(value))
function check(value, reason) { if (!value) throw Error(reason) }
function embedded() {
  return {
    ten: { catalog: require('../features/ten-year-static-catalog')(), dynamicCatalog: require('../features/ten-year-dynamic-catalog')() },
    mobile: require('../features/mobile-skin-catalog')()
  }
}
function relation(ten) {
  return fingerprint([ten.catalog.generals, ten.catalog.familyAliases])
}
function validate(name, data, reference) {
  const families = new Set(reference.catalog.generals.map(r => r[1]))
  const text = v => typeof v === 'string' && v.trim().length > 0 && v.length < 512
  const pages = pairs => Array.isArray(pairs) && pairs.length && pairs.every(p =>
    Array.isArray(p) && p.length === 2 && families.has(p[0]) && text(p[1]))
  const keys = new Set()
  function unique(id) {
    check(!keys.has(id), 'duplicate-id')
    keys.add(id)
  }
  if (name === 'ten') {
    const {catalog, dynamicCatalog} = data
    check(data.forms===undefined || Array.isArray(data.forms),'form-shape')
    if(data.forms?.length) {
      const parents=new Map([...catalog.skins,...dynamicCatalog].map(r=>[r[0],r]))
      const extra=[], motion=[]
      for(const [key,row] of data.forms) {
        const parent=parents.get(key)
        check(parent && Array.isArray(row) && row.length===(parent[9]?10:9) &&
          !!row[9]===!!parent[9] && JSON.stringify(row[8])===JSON.stringify(parent[8]),'form-parent')
        if(row[9])motion.push(row)
        else extra.push(row)
      }
      return validate(name,{catalog:{...catalog,skins:catalog.skins.concat(extra)},
        dynamicCatalog:dynamicCatalog.concat(motion)},reference)
    }
    check(relation(data) === relation(reference), 'incompatible-families')
    check(Array.isArray(catalog.skins) && Array.isArray(dynamicCatalog) && catalog.versions.every(p => pages([p])), 'ten-shape')
    const version = v => typeof v === 'string' && /^[\da-f]{0,64}$/i.test(v)
    for (const r of [...catalog.skins, ...dynamicCatalog]) {
      check(Array.isArray(r) && text(r[2]) && pages(r[8]) && /^[\w-]+$/.test(r[1]) &&
        version(r[6]) && version(r[7]), 'ten-row')
      unique(r[0])
    }
    const stat = new Map(catalog.skins.map(r=>[r[0],r]))
    for (const r of catalog.skins) check(Number.isSafeInteger(r[0]) && r[0]>0 && !r[9], 'static-id')
    for (const r of dynamicCatalog) {
      const s=r[9], fallback=s && stat.get(s.staticId)
      check(fallback && r[1]===fallback[1] && Number.isSafeInteger(s.id) && r[0]==='dynamic:'+s.id &&
        typeof s.resource==='string' && /^[\w-]+$/.test(s.resource) && ['seat','big'].includes(s.mode) &&
        s.layers.length && s.layers.every(l=>/^[\w-]+\.sk$/.test(l.file) && version(l.version)), 'dynamic-pair')
      if (s.enter!==undefined) {
        const e=s.enter
        const pair=a=>Array.isArray(a) && a.length===2 && a.every(Number.isFinite)
        check(e && typeof e.file==='string' && /^[\w-]+\.sk$/.test(e.file) && version(e.version) &&
          ['near','seat','frame'].includes(e.placement) && (e.placement!=='near' ||
          pair(e.x) && pair(e.y) && pair(e.scale) && e.scale.every(n=>n>0)), 'dynamic-enter')
      }
    }
  } else {
    const {entries,assets,version} = data
    check(typeof version==='string' && /^\d{6,12}$/.test(version) && Array.isArray(entries) && Array.isArray(assets), 'mobile-shape')
    const max = {jpg:12,png:12,zip:64,mp3:4}
    for (const [file,size] of assets) {
      if(typeof file==='string' && /^gallery\/[a-f0-9]{32}\/[\w-]+\.(?:jpg|png)$/.test(file)) {
        check(Number.isSafeInteger(size) && size>0 && size<=12*1048576,'gallery-size')
        continue
      }
      if(typeof file==='string' && /^gallery-audio\/[a-f0-9]{32}\/[\w-]+\.(?:wav|ogg|mp3)$/.test(file)) {
        check(Number.isSafeInteger(size) && size>0 && size<=4*1048576,'gallery-audio-size')
        continue
      }
      const match = typeof file==='string' && /^(?:\w+\/)+[a-f0-9]{32}\.(png|jpg|zip|mp3)$/.exec(file)
      check(match && Number.isSafeInteger(size) && size>0 && size<=max[match[1]]*1048576, 'asset-path')
    }
    const valid = (i,re)=>Number.isSafeInteger(i) && !!assets[i] && re.test(assets[i][0])
    const image = i=>valid(i,/\.(png|jpg)$/)
    for (const r of entries) {
      check(Array.isArray(r) && /^cloud-[\w#-]+$/.test(r[0]) && text(r[1]) && pages(r[2]) &&
        image(r[3]) && image(r[4]) && (r[5]===-1 || valid(r[5],/\.zip$/)) &&
        (r[11]===-1 || image(r[11])) && Array.isArray(r[10]), 'mobile-row')
      unique(r[0])
      for (const voice of r[8]) check(Array.isArray(voice[3]) && voice[3].every(i=>
        (i===-1 && r[0].startsWith('cloud-gallery-')) || valid(i,/\.(mp3|ogg|wav)$/)) &&
        Array.isArray(voice[4]) && voice[4].length===voice[3].length && voice[4].every(t=>typeof t==='string'), 'voice-index')
    }
  }
  check(keys.size > 0, 'empty-source')
  return keys
}
function describe(name,data,reference,version) {
  if(name==='ten' && data.voice) require('./skin-catalog-voice').validateVoice(data,version)
  const count=validate(name,data,reference).size
  const raw=Buffer.from(JSON.stringify(data))
  const bytes=zlib.gzipSync(raw,{level:6})
  const meta={version, count, sha256:hash(bytes), content:hash(raw), size:bytes.length, raw:raw.length}
  validateMeta(meta)
  return {bytes,meta}
}
function validateMeta(m) {
  check(m && typeof m.version==='string' && /^[\w:.-]{1,128}$/.test(m.version) &&
    [m.sha256,m.content].every(x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x)) &&
    Number.isSafeInteger(m.size) && m.size>0 && m.size<=LIMIT/2 &&
    Number.isSafeInteger(m.raw) && m.raw>0 && m.raw<=LIMIT &&
    Number.isSafeInteger(m.count) && m.count>0,'invalid-metadata')
}
function manifest(value,reference) {
  check(value && value.schema===1 && value.relation===relation(reference) &&
    ['paired','embedded-fallback'].includes(value.voice) && value.sources, 'incompatible-manifest')
  return value.sources
}
// Use a bounded stream even in Electron 10, whose Node predates maxOutputLength.
async function decode(name,m,bytes,reference) {
  validateMeta(m)
  check(bytes.length===m.size && hash(bytes)===m.sha256,'digest-mismatch')
  const stream=zlib.createGunzip()
  stream.end(bytes)
  const chunks=[]
  let total=0
  for await (const chunk of stream) {
    total+=chunk.length
    check(total<=m.raw,'inflate-limit')
    chunks.push(chunk)
  }
  const raw=Buffer.concat(chunks)
  check(total===m.raw && hash(raw)===m.content,'invalid-content')
  const data=JSON.parse(raw.toString('utf8'))
  check(validate(name,data,reference).size===m.count,'invalid-count')
  if (name==='ten' && (data.voice || m.origin==='official-v2'))
    require('./skin-catalog-voice').validateVoice(data,m.version)
  return data
}
module.exports={embedded, names, fingerprint, relation, validate, describe, validateMeta, manifest, decode}

