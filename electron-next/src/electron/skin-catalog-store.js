// Worker only. Immutable files, one atomic pointer per independent source.
'use strict'
const fs = require('fs')
const path = require('path')
const fmt = require('./skin-catalog-format')
const jsonLimit = 16384
function read(file, limit) {
  const stat = fs.lstatSync(file)
  if (!stat.isFile() || stat.size > limit) throw Error('file-limit')
  return fs.readFileSync(file)
}
function atomic(file, bytes, check) {
  const tmp = file + '.' + require('crypto').randomBytes(8).toString('hex') + '.tmp'
  try {
    fs.writeFileSync(tmp, bytes, {flag:'wx'})
    check()
    fs.renameSync(tmp,file)
  } finally {
    try { fs.unlinkSync(tmp) } catch (_) {}
  }
}
function createStore(directory, reference) {
  const relation = fmt.relation(reference)
  const pointer = name => path.join(directory, name+'.json')
  function records(name) {
    try {
      const index = JSON.parse(read(pointer(name),jsonLimit))
      if (index.schema!==1 || index.relation!==relation || !Array.isArray(index.records)) throw Error('cache-incompatible')
      return index.records.slice(0,2)
    } catch (e) {
      if (e.code==='ENOENT') return []
      throw Error('cache-index-invalid')
    }
  }
  function file(m) { fmt.validateMeta(m); return path.join(directory,m.sha256+'.json.gz') }
  async function restore(name, report, accepts=()=>true) {
    let list
    try { list = records(name) } catch (e) { report(e.message); return }
    for (const meta of list) {
      try {
        if(!accepts(meta)){report('cache-incompatible');continue}
        const data=await fmt.decode(name,meta,read(file(meta),meta.size),reference)
        return {meta,data}
      } catch (_) { report('cache-invalid') }
    }
  }
  function commit(name,meta,bytes,prior,check) {
    check()
    fs.mkdirSync(directory,{recursive:true})
    const target=file(meta)
    atomic(target,bytes,check)
    const next={schema:1, relation, records:prior && prior.content!==meta.content?[meta,prior]:[meta]}
    atomic(pointer(name),JSON.stringify(next),check)
  }
  function prune() {
    try {
      const keep=new Set()
      for(const name of fmt.names) for(const meta of records(name)) keep.add(file(meta))
      for(const item of fs.readdirSync(directory)) {
        if (!/^[a-f0-9]{64}\.json\.gz$/.test(item)) continue
        const full=path.join(directory,item)
        if(!keep.has(full)) fs.unlinkSync(full)
      }
    } catch (_) { /* Do not prune unknown or incompatible stores. */ }
  }
  return {restore,commit,prune}
}
module.exports={createStore,read,jsonLimit}

