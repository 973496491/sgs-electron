// V08: card/victory audio assets in manifest, downloader selection and offline IndexedDB import checks.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const catalog=require('../src/features/mobile-skin-catalog')();
const player=require('../src/features/mobile-player')();
const createAssets=require('../src/adapters/mobile-skin-assets');
const createLocal=require('../src/adapters/mobile-local-media');
const {collect}=require('../scripts/download-mobile-skins.cjs');
const md5=bytes=>crypto.createHash('md5').update(Buffer.from(bytes)).digest('hex');

// Manifest validation for every projected asset (including newly admitted audio).
const pattern=/^(?:ui|audio)(?:\/\w+)+\/([a-f0-9]{32})\.(png|jpg|mp3|zip)$/;
const limits={png:12,jpg:12,mp3:4,zip:64};
let maxMp3=0;
for(const [path,size] of catalog.assets){
  const match=pattern.exec(path);
  assert.ok(match,path);
  assert.ok(Number.isSafeInteger(size)&&size>0&&size<=limits[match[2]]*1048576,path);
  if(match[2]==='mp3')maxMp3=Math.max(maxMp3,size);
  assert.equal(match[1]+'.'+match[2],path.split('/').pop());
}
assert.ok(maxMp3<=4*1048576);
// Every voice clip index resolves to a valid audio asset of the expected directory and
// carries an aligned official line text (except 66 legacy files absent from SoundCfg).
let voiceFiles=0,voiceTexts=0;
for(const entry of catalog.entries){
  for(const voice of entry[8]){
    assert.equal(voice.length,5);
    const [id,,kind,clips,texts]=voice;
    assert.ok(id>0||id===-1);
    assert.ok(['skill','death','card','victory','unidentified'].includes(kind));
    assert.equal(texts.length,clips.length);
    for(const [i,index] of clips.entries()){
      voiceFiles++;
      assert.equal(typeof texts[i],'string');
      if(texts[i]) voiceTexts++;
      const path=catalog.assets[index][0];
      assert.match(path,kind==='victory'?/^audio\/victory\//:kind==='death'?/^audio\/dead\//:/^audio\/skill\//);
    }
  }
}
assert.equal(voiceFiles,13748);
assert.equal(voiceTexts,13682);
// Asset adapter accepts the new card/victory paths and produces CDN URLs.
const api=createAssets({window:globalThis,assets:catalog.assets,md5:player.mobileMd5});
const findAsset=kind=>{
  for(const entry of catalog.entries) for(const voice of entry[8]) if(voice[2]===kind&&voice[3].length) return catalog.assets[voice[3][0]][0];
};
for(const kind of ['card','victory','skill','death','unidentified']){
  const path=findAsset(kind);
  assert.ok(path,kind);
  const index=catalog.assets.findIndex(([p])=>p===path);
  assert.ok(index>=0);
  assert.equal(api.url(index),'https://mres.sanguosha.cn/update_cloud/public/'+path);
}
api.clear();
// Downloader selection includes card/victory/skill/death audio for the requested skin families.
for(const [selector,kind] of [['cloud-3000408','card'],['cloud-3001903','victory'],['cloud-505','skill']]){
  const {list,files}=collect(catalog.entries,[selector]);
  assert.ok(list.length>0,selector);
  const expected=new Set();
  for(const entry of list) for(const voice of entry[8]) if(voice[2]===kind||kind==='skill') for(const index of voice[3]) expected.add(catalog.assets[index][0].split('/').pop());
  assert.ok(expected.size>0,selector);
  for(const name of expected) assert.ok(files.has(name),selector+' '+name);
  if(kind==='card') assert.ok([...files.values()].some(i=>catalog.assets[i][0].startsWith('audio/skill/')));
  if(kind==='victory') assert.ok([...files.values()].some(i=>catalog.assets[i][0].startsWith('audio/victory/')));
}
assert.throws(()=>collect(catalog.entries,['cloud-not-found']),/没有对应候选/);

// Browser offline import: matching size + md5 files in catalog are accepted and cached;
// wrong size/hash/duplicates are rejected. Covers the same path used for card/victory audio.
function fakeIDB(){
  const store=new Map();
  const db={
    createObjectStore(){},
    close(){},
    transaction(){
      let oncomplete;
      const tx={objectStore(){return {
        getAll(){return {result:[...store.values()]};},
        put(value,key){store.set(key,value);return {};}
      };}};
      Object.defineProperty(tx,'oncomplete',{configurable:true,set(fn){oncomplete=fn;setTimeout(fn,0);},get(){return oncomplete;}});
      return tx;
    }
  };
  return {open(){const request={result:db,error:null};setTimeout(()=>request.onsuccess?.(),0);return request;}};
}
const raw=Buffer.from('fake-card-voice-bytes');
const hash=md5(raw);
const fakeCatalog={assets:[['audio/skill/'+hash+'.mp3',raw.length],['audio/victory/'+'a'.repeat(32)+'.mp3',10]]};
let urls=0;
const fakeWindow={
  indexedDB:fakeIDB(),
  URL:{createObjectURL:()=> 'blob:fake-'+(++urls),revokeObjectURL(){}},
  document:{createElement(){throw Error('not needed');}}
};
const storeLogs=[];
const local=createLocal({window:fakeWindow,catalog:fakeCatalog,md5:player.mobileMd5,log:t=>storeLogs.push(t)});
const file=(name,bytes)=>({name,size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),
  slice(start,end,type){const part=bytes.subarray(start,end);return {size:part.length,type,arrayBuffer:async()=>part.buffer.slice(part.byteOffset,part.byteOffset+part.byteLength)};}});
(async()=>{
  await local.attach();
  assert.equal(await local.importFiles([file(hash+'.mp3',raw)]),1);
  assert.equal(local.has(0),true);
  assert.equal(local.has(1),false);
  assert.equal(Buffer.from(await local.bytes('audio/skill/'+hash+'.mp3')).toString(),'fake-card-voice-bytes');
  const url=local.url('audio/skill/'+hash+'.mp3');
  assert.match(url,/#/);
  assert.equal(local.url('audio/skill/'+hash+'.mp3'),url);
  // Wrong hash and wrong size are rejected; duplicate names collapse to one verified entry.
  assert.equal(await local.importFiles([file('b'.repeat(32)+'.mp3',raw),file(hash+'.mp3',Buffer.from('x'))]),0);
  assert.equal(local.has(0),true);
  assert.equal(await local.importFiles([file(hash+'.mp3',raw),file(hash+'.mp3',raw)]),1);
  local.clear();
  assert.equal(local.has(0),false);
  assert.equal(await local.importFiles([file(hash+'.mp3',raw)]),1);
  const late={assets:[]};
  const reopened=createLocal({window:fakeWindow,catalog:late,md5:player.mobileMd5,log:t=>storeLogs.push(t)});
  await reopened.attach();
  late.assets.push(fakeCatalog.assets[0]);
  reopened.sync();
  assert(reopened.has(0),'a late catalog must find files imported before reload');
  assert.deepEqual(Buffer.from(await reopened.bytes(fakeCatalog.assets[0][0])),raw);
  reopened.clear();
  process.stdout.write('PASS mobile voice resources: manifest, downloader selection, offline import and cache limits\n');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
