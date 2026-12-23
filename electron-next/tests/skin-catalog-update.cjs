// No external requests. One loopback feed; all caches use isolated temporary roots.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const root = fs.mkdtempSync(path.join(os.tmpdir(),'xc-catalog-test-'));
const runtime = process.env.XC_TEN_YEAR_ROOT ? path.join(process.env.XC_TEN_YEAR_ROOT,'modules/runtime') : path.resolve(__dirname,'../src/electron');
const {createSession} = require(path.join(runtime,'skin-catalog-bootstrap'));
const fmt = require(path.join(runtime,'skin-catalog-format'));
const {publish} = require('../scripts/build-skin-catalog.cjs');
const {setup} = require('./ten-year-native.cjs');
const createClient = require('../src/features/skin-catalog-client');
const createMobile = require('../src/features/mobile-skins');
const wait = ms => new Promise(r=>setTimeout(r,ms));
const temp = () => fs.mkdtempSync(path.join(root,'user-'));
const read = f => fs.readFileSync(path.join(root,f));
const send = (res,bytes)=>{if(!res.destroyed)res.end(bytes)};
let hits=[], override;
const server = http.createServer((req,res)=>{
  const file=req.url.slice(1);
  hits.push(file);
  if(!/^(manifest\.json|[a-f0-9]{64}\.json\.gz)$/.test(file)) return res.writeHead(404).end();
  if(!override?.(file,res))send(res,read(file));
});
const base=fmt.embedded();
function versions(n=1){return {ten:'ten-'+n,mobile:'mobile-'+n}}
function updated(n=1) {
  const data=fmt.embedded(), ten=data.ten.catalog.skins;
  const template=ten.find(r=>r[8].some(x=>x[1]==='司马懿'));
  ten.push([99000001,'99000001','模拟皮肤'+n,...template.slice(3)]);
  const m=data.mobile, sample=m.entries.find(r=>r[0]==='cloud-505');
  const art=m.assets.length;
  m.assets.push(['ui/face/char/'+'a'.repeat(32)+'.png',199]);
  const newRow=['cloud-9000001','模拟手杀'+n,...sample.slice(2)];
  newRow[3]=art; newRow[4]=art; newRow[9]=newRow[0];
  m.entries.unshift(newRow);
  m.version='46201'+n;
  return data;
}
function events(result){return result.events.map(e=>e.status).sort()}
function session(dir,ms=3000){hits=[];return createSession(dir,server.address().port,ms)}
async function run() {
  // A new script version is unnecessary when only the voice index changes.
  const paired=fmt.embedded(),voiceRoot=temp();
  const embedded=require('../src/features/ten-year-voice-catalog')();
  const z=require('node:zlib');
  const voice=paired.ten.voice=JSON.parse(z.gunzipSync(Buffer.from(embedded,'base64')));
  publish(root,paired,{ten:voice.version,mobile:paired.mobile.version},base.ten);
  const initialPacket=(await session(voiceRoot).done).changes.ten;
  assert.equal(initialPacket.rows.length,0);
  assert.equal(initialPacket.voice.version,voice.version);
  voice.version='abcd:9123';
  voice.texts[0]='更新文本';
  publish(root,paired,{ten:voice.version,mobile:paired.mobile.version},base.ten);
  const voiceOnly=(await session(voiceRoot).done).changes.ten;
  assert.equal(voiceOnly.rows.length,0);
  assert.equal(voiceOnly.voice.version,voice.version);
  const changed=JSON.parse(z.gunzipSync(Buffer.from(voiceOnly.voice.packed,'base64')));
  assert.equal(changed.texts[0],'更新文本');
  const dir=temp();
  let manifest=publish(root,base,versions(0),base.ten);
  let task=session(dir);
  assert.deepEqual(events(await task.done),['current','current']);
  assert.deepEqual(hits,['manifest.json']);
  const v1=updated();
  manifest=publish(root,{ten:v1.ten,mobile:base.mobile},versions(),base.ten);
  const first=await session(dir).done;
  assert.deepEqual(events(first),['current','updated']);assert.equal(hits.length,2);
  assert.equal(first.changes.ten.rows.length,1);
  assert(!first.changes.mobile);
  manifest=publish(root,v1,versions(),base.ten);
  task=session(dir);
  const cached=await task.cache;
  assert.equal(cached.changes.ten.rows[0][0],99000001);
  const hand=await task.done;
  assert.deepEqual(events(hand),['current','updated']);
  assert.equal(hits.length,2);
  const cat=fmt.embedded().mobile;
  const mobile=createMobile({catalog:cat,assets:{url:i=>cat.assets[i][0],clear(){},image:async()=>({width:100,height:100})},window:globalThis,log(){}});
  const initial=mobile.urls(mobile.byId.get('cloud-505'));
  mobile.updateCatalog(hand.changes.mobile);
  const added=mobile.byId.get('cloud-9000001');
  assert(mobile.urls(added).seat.endsWith('a'.repeat(32)+'.png'));
  assert.deepEqual(mobile.urls(mobile.byId.get('cloud-505')),initial);
  assert(mobile.query('cloud-9000001',added[8][0][1]).lines.length>0);
  assert.throws(()=>mobile.updateCatalog(hand.changes.mobile),/基线不匹配/);
  const same=session(dir);
  assert.deepEqual(events(await same.done),['current','current']);
  assert.deepEqual(hits,['manifest.json']);
  const timings=[];
  for(const name of ['SelectSkinWindow','ModifyShowSkinWindow','ChangeSkinWindow']){
    const env=setup({dynamicCatalog:base.ten.dynamicCatalog,buckets:{16:[1601,1602]}});
    const old=env.open(16,name);
    const has=v=>v.itemList.some(i=>i.skinData?.__xcTenYearEntry==='99000001');
    assert(!has(old.view));
    env.h.tabs.stageCatalog(first.changes);
    assert(!has(old.view),'open list must stay stable');
    old.win.Close();assert.deepEqual(old.view.sent,[]);
    const t=performance.now(),current=env.open(16,name);
    timings.push(+(performance.now()-t).toFixed(2));
    assert(has(current.view));current.win.Close();
    env.state.stop();env.enable();assert(has(env.open(16,name).view));
  }
  const worn=setup({data:new Map([['xcTenYearMergedSkins.v1',JSON.stringify({123:{8:'522401'}})]])});
  const before=worn.extension.choice(8);
  const next=before.slice();next[1]='other';
  worn.h.tabs.stageCatalog({ten:{rows:[next],remove:[],versions:base.ten.catalog.versions}});
  assert.equal(worn.extension.choice(8),before);
  worn.state.stop();worn.enable();assert.equal(worn.extension.choice(8)[1],'other');
  const both=session(temp());
  assert.deepEqual(events(await both.done),['updated','updated']);assert.equal(hits.length,3);
  const v2=updated(2);
  const nextManifest=publish(root,v2,versions(2),base.ten);
  override=(file,res)=>{if(file.startsWith(nextManifest.sources.ten.sha256)){send(res,Buffer.from('broken'));return true}};
  assert.deepEqual(events(await session(dir).done),['fallback','updated']);
  override=null;
  assert.deepEqual(events(await session(dir).done),['current','updated']);
  const cacheDir=path.join(dir,'skin-catalog-cache');
  const pointer=()=>JSON.parse(fs.readFileSync(path.join(cacheDir,'ten.json')));
  assert.equal(pointer().records.length,2);
  fs.writeFileSync(path.join(cacheDir,pointer().records[0].sha256+'.json.gz'),'corrupted');
  override=(file,res)=>{send(res,Buffer.from('{"schema":2}'));return true};
  const damaged=session(dir);
  assert.equal((await damaged.cache).changes.ten.rows[0][2],'模拟皮肤1');
  assert.deepEqual(events(await damaged.done),['fallback']);
  assert.equal(hits.length,1);
  const incompatible={...nextManifest,relation:'different'};
  override=(file,res)=>{send(res,JSON.stringify(incompatible));return true};
  assert.equal((await session(dir).done).events[0].reason,'incompatible-manifest');
  override=null;
  const unwritable=temp();fs.writeFileSync(path.join(unwritable,'skin-catalog-cache'),'x');
  assert.deepEqual(events(await session(unwritable).done),['fallback','fallback']);
  const rollback=publish(root,base,versions(0),base.ten);
  assert.deepEqual(events(await session(dir).done),['updated','updated']);
  assert.equal(pointer().records[0].content,rollback.sources.ten.content);
  manifest=publish(root,v1,versions(),base.ten);
  const late=temp();
  // Hold only the mobile response until the round is over. A 450 ms budget
  // also timed out the healthy source on machines with slower worker startup.
  let releaseMobile;
  override=(file,res)=>{
    if(file==='manifest.json'){setTimeout(()=>send(res,read(file)),90);return true}
    if(file.startsWith(manifest.sources.mobile.sha256)){releaseMobile=()=>send(res,read(file));return true}
  };
  const slow=await session(late).done;
  assert(releaseMobile,'mobile download never started');
  releaseMobile();
  assert.equal(slow.events.find(e=>e.name==='mobile').status,'timeout');
  assert.equal(slow.events.find(e=>e.name==='ten').status,'updated');
  assert(fs.existsSync(path.join(late,'skin-catalog-cache','ten.json')));
  await wait(350);
  assert(!fs.existsSync(path.join(late,'skin-catalog-cache','mobile.json')));
  override=(_,res)=>{res.on('close',()=>{});return true};
  const began=performance.now();
  const timeout=await session(temp()).done;
  const total=Math.round(performance.now()-began);
  assert.equal(timeout.events[0].status,'timeout');
  assert(total>=2700 && total<=3000,'elapsed '+total);
  const closed=temp(),cancel=session(closed);
  await cancel.cache;cancel.stop();
  assert.equal((await cancel.done).events[0].reason,'cancelled');
  assert(!fs.existsSync(path.join(closed,'skin-catalog-cache','ten.json')));
  const invalid=updated();invalid.mobile.assets[0][0]='https://example.org/invalid';
  assert.throws(()=>fmt.validate('mobile',invalid.mobile,base.ten),/asset-path/);
  const logs=[],applied=[];let resolve,stops=0;
  const ipcRenderer={invoke:async(_,phase)=>phase==='stop'?stops++:phase==='cache'?cached:new Promise(r=>{resolve=r})};
  const remote={app:{getPath(){return root}},require:name=>name==='path'?path:{install(){}}};
  const client=createClient({window:{electron:{remote,ipcRenderer}},apply:p=>applied.push(p),log:v=>logs.push(v)});
  const pending=client.start();await client.start();await wait(0);
  client.stop();resolve(hand);await pending;
  assert.equal(applied.length,1);assert.equal(stops,1);
  const again=client.start();await wait(0);resolve(hand);await again;
  assert.equal(applied.length,2);assert(logs.some(x=>x.includes('手杀') && x.includes('更新就绪')));
  assert(logs.some(x=>x.includes('读取缓存')));
  process.stdout.write(JSON.stringify({ok:true,single:first.ms,dual:(await both.done).ms,unchanged:(await same.done).ms,
    partial:slow.ms,timeout:timeout.ms,timeoutWithStartup:total,openMs:timings,root})+'\n');
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;}).finally(()=>server.close()));

