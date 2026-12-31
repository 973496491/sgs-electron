const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {resolveAsset}=require('../src/electron/mobile-media')
const create=require('../src/adapters/mobile-skin-assets')
const md5=b=>crypto.createHash('md5').update(b).digest('hex')
const catalog=require('../src/features/mobile-skin-catalog')()
const rows=catalog.entries.filter(r=>r[2].some(g=>g[1]==='神郭嘉'))
assert.equal(rows.length,6)
for(const row of rows)for(const id of [row[3],row[4]])assert.equal(resolveAsset(...catalog.assets[id]).hash,catalog.assets[id][0].split('/').pop().split('.')[0])
for(const [path,size] of catalog.assets)resolveAsset(path,size)
for(const path of ['https://example.com/a','../a','ui/../a','gallery/1234/a.png'])assert.throws(()=>resolveAsset(path,100))
assert.throws(()=>resolveAsset(...[catalog.assets[rows[0][3]][0],13000000]))
async function test(){
 const bytes=Buffer.from('fixture'),hash=md5(bytes)
 const assets=['ui/face/skin/'+hash+'.png','audio/skill/'+hash+'.mp3','ui/face/skin/'+hash+'.zip'].map(p=>[p,bytes.length])
 let installs=0,calls=0,cancels=0
 const remote={app:{getPath:()=>'/user'},require:key=>key==='path'?require('path'):{install(){installs++}}}
 const ipcRenderer={async invoke(channel,id,p,size){
   assert.equal(channel,'xc:mobile-media:v1')
   if(p===null){cancels++;return}
   calls++
   assert.equal(resolveAsset(p,size).hash,hash)
   return new Uint8Array(bytes)
 }}
 const window={electron:{remote,ipcRenderer},URL,Blob,AbortController,setTimeout,clearTimeout,
   Image:class{async decode(){this.naturalWidth=138;this.naturalHeight=253}}}
 const a=create({window,assets,md5})
 assert(a.online && !a.ready(0));assert.equal(a.url(0),'')
 const ctrl=new AbortController()
 await Promise.all([a.image(0,ctrl.signal),a.image(0,ctrl.signal)])
 assert.equal(calls,1);assert.match(a.url(0),/^blob:/)
 await a.audio(1,ctrl.signal);assert.match(a.url(1),/^blob:/)
 const pending=a.read(2,ctrl.signal)
 ctrl.abort()
 await assert.rejects(pending)
 assert.equal(cancels,1);assert.equal(installs,1)
 a.clear();assert(!a.ready(0))
 process.stdout.write('mobile-media passed\n')
}
test().catch(e=>{process.stderr.write(e.stack);process.exitCode=1})
