const fs=require('node:fs'), assert=require('node:assert/strict');
const {setup}=require('./ten-year-native.cjs');
const {build,snapshot}=require('../scripts/build-mobile-skins.cjs');
const staticCatalog=require('../src/features/ten-year-static-catalog')();
const catalog=require('../src/features/mobile-skin-catalog')();
const create=require('../src/features/mobile-skins');
const player=require('../src/features/mobile-player')();
const client=require('../src/adapters/mobile-skin-assets');
const {createHash}=require('node:crypto');
const data=fs.readFileSync(snapshot);
const report=build(data,staticCatalog);
assert.equal(report.source,build(data,staticCatalog).source);
assert.equal(report.audit.length,2309);
assert.equal(report.summary.issues['id-collision'],11);
assert.equal(report.summary.issues['no-portrait'],8);
assert.equal(report.summary.candidates,catalog.entries.length);
const row=id=>report.audit.find(x=>x.id===id);
assert(row('cloud-55051').issues.includes('icon-only'));
assert(row('cloud-406601').issues.includes('missing-owner'));
assert.equal(row('cloud-505').pages.length,4);
assert(row('cloud-3207001').pages.length);
const assets={url:id=>catalog.assets[id][0],image:async()=>({width:138,height:253}),clear(){}};
const factory=(override={})=>create({catalog,assets:{...assets,...override},window:globalThis,player,log:()=>{}});
const mobile=factory();
const find=(v,id='cloud-505')=>v.itemList.find(i=>i.skinData?.__xcMobileEntry===id);
const pick=e=>find(e.open(5).view).click();
// Native KU/zF resets to defalutTex on assignment. A cache hit completes inside
// InitBaseData, before the picker has a chance to listen for COMPLETE.
function picker(source,cache=new Map()) {
  const env=setup({mobile:source,buckets:{5:[501]},createSkinImage(node) {
    const events=new Map();
    return {
      ...node,x:4,y:5,defalutTex:{width:2,height:2},events,
      posInteger(x,y){this.x=x|0;this.y=y|0;},
      once(type,owner,fn){assert(!events.has(type),'duplicate thumbnail listener');events.set(type,{owner,fn});},
      off(type,owner,fn){if(events.get(type)?.owner===owner && events.get(type).fn===fn)events.delete(type);},
      set skin(url){
        this.url=url;this.texture=this.defalutTex;
        if(cache.has(url))this.complete(...cache.get(url));
      },
      get skin(){return this.url;},
      complete(width,height){
        const type=width?'complete':'error',listener=events.get(type);
        if(width)this.texture={url:this.skin,width,height};
        events.delete(type);listener?.fn.call(listener.owner,this);
      }
    };
  }});
  Object.assign(env.h.window.Laya.Event,{COMPLETE:'complete',ERROR:'error'});
  return env;
}
async function testThumbnails() {
  const url=mobile.urls(mobile.byId.get('cloud-505')).seat;
  const bounds=img=>[img.x,img.y,img.width,img.height];
  function portrait(img) {
    assert.equal(img.height,172);
    assert(Math.abs(img.width-93.81818)<.001,'138×253 portrait keeps its aspect ratio');
    assert.deepEqual([img.x,img.y],[30,5]);
    assert.equal(img.events.size,0);
  }
  for(const name of ['ChangeSkinWindow','SelectSkinWindow','ModifyShowSkinWindow']) {
    const env=picker(mobile,new Map([[url,[138,253]]]));
    const {view,win}=env.open(5,name),card=find(view);
    portrait(card.skinImg);
    assert(card.bg.mouseEnabled && card.width===154 && card.height===182);
    assert.deepEqual(bounds(view.itemList.find(i=>i.skinData?.__xcTenYearEntry).skinImg),[4,5,146,172]);
    assert.deepEqual(bounds(view.itemList.find(i=>i.SkinID===501).skinImg),[4,5,154,182]);
    const other=find(view,'cloud-506').skinImg;
    env.extension.fixItems(view);
    assert.equal(other.events.size,2);
    other.complete(300,400);
    assert.deepEqual(bounds(other),[13,5,129,172]);
    const failed=find(view,'cloud-504').skinImg;
    failed.complete();
    assert.equal(failed.events.size,0);
    const closing=find(view,'cloud-503').skinImg;
    win.Close();
    assert.equal(closing.events.size,0);
    portrait(find(env.open(5,name).view).skinImg);
    env.state.stop();
  }
  const env=picker(mobile);
  const {view}=env.open(5);
  const stale=find(view).skinImg,late=stale.events.get('complete'),before=bounds(stale);
  view.RefreshShareSkin();
  assert.equal(stale.events.size,0);
  stale.texture={url,width:138,height:253};late.fn.call(late.owner,stale);
  assert.deepEqual(bounds(stale),before);
  const leaving=find(view).skinImg;
  env.h.tabs.selectTab('peer:302');
  assert.equal(leaving.events.size,0);
  env.h.tabs.selectTab('self');
  const returning=find(view).skinImg;
  returning.complete(138,253);portrait(returning);
  const stopped=find(view,'cloud-506').skinImg;
  env.state.stop();
  assert.equal(stopped.events.size,0);
  const wide=picker(mobile),landscape=find(wide.open(387).view,'cloud-7300101').skinImg;
  landscape.complete(1460,800);
  assert.deepEqual(bounds(landscape),[4,51,146,80]);
  wide.state.stop();

  const seat=mobile.byId.get('cloud-505')[10].seat;
  let loaded=false;
  const downloads=[];
  const online=picker(factory({online:true,ready:id=>id!==seat || loaded,
    url:id=>id===seat?(loaded?'blob:test#seat.png':''):assets.url(id),
    image:(_,signal)=>new Promise(resolve=>downloads.push({signal,resolve}))}));
  const browserView=online.open(5).view,removed=find(browserView);
  browserView.updateContent();
  assert.equal(downloads.length,2);
  assert(downloads[0].signal.aborted);
  const item=find(browserView);
  assert.match(item.skinImg.skin,/^data:image\/gif/);
  item.skinImg.complete(1,1);
  loaded=true;
  downloads[0].resolve({width:138,height:253});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(removed.skinImg.skin,/^data:image\/gif/);
  assert.match(item.skinImg.skin,/^data:image\/gif/);
  downloads[1].resolve({width:138,height:253});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(item.skinImg.skin,'blob:test#seat.png');
  assert.equal(item.skinData.SkinSeatUrl,item.skinImg.skin);
  item.skinImg.complete(138,253);portrait(item.skinImg);
  online.state.stop();
}
async function exercise() {
  await testThumbnails();
  const env=setup({mobile});
  const owners=new Map(staticCatalog.generals.map(([id,family])=>[family,id]));
  const visible=new Set();
  for (const [family,pages] of mobile.pages) for (const [label,rows] of pages) {
    const page=env.extension.entries(owners.get(family),label);
    for (const item of page) if(item.__xcMobileEntry) visible.add(item.__xcMobileEntry);
    for (const row of rows) assert(page.some(e=>e.skinname===row[2]||mobile.byId.get(e.__xcMobileEntry)?.[1]===row[1]));
  }
  assert(visible.size>0);
  const failed=setup({mobile});
  await pick(failed);
  failed.requests.at(-1).fail();
  assert(!failed.extension.choice(5));
  assert.equal(failed.extension.portraitSource(failed.avatar),null);
  assert.equal(JSON.parse(failed.data.get('xcTenYearMergedSkins.v1'))[123][5],'cloud-505');
  assert(failed.requests.at(-1).url.startsWith('OL/'));
  const retry=setup({mobile,data:failed.data});
  retry.open(5);
  assert.equal(retry.extension.choice(5)[0],'cloud-505');
  const viewer=setup({mobile});
  viewer.ctx.scene.IsReplay=true;
  await pick(viewer);assert(!viewer.extension.choice(5));
  const v=env.open(5).view,entry=find(v);
  assert(entry && entry.skinData.skinID===0 && !entry.skinData.__xcTenYearEntry);
  assert.equal(entry.skinData.SkinSeatUrl,mobile.urls(mobile.byId.get('cloud-505')).seat);
  assert(!env.extension.entries(5,'赵云',[{skinname:'蛇年七夕'}]).some(i=>i.__xcMobileEntry==='cloud-505'));
  await entry.click();
  assert.equal(env.extension.choice(5)[0],'cloud-505');
  assert.deepEqual(v.sent,[88]);
  env.requests.at(-1).resolve({width:138,height:253});
  assert.equal(env.extension.portraitSource(env.avatar).label,'赵云');
  assert.equal(env.avatar.skinTex.width,146);
  assert(env.avatar.skinTex.y<0 && env.avatar.skinTex.y>-25);
  const fresh=setup({mobile,data:env.data});
  const reopened=fresh.open(5).view;
  assert(find(reopened).IsUsing && reopened.itemList.filter(i=>i.IsUsing).length===1);
  fresh.ctx.account=999;
  assert.equal(fresh.extension.choice(5),null);
  fresh.ctx.account=123;
  const ten=reopened.itemList.find(i=>i.skinData?.__xcTenYearEntry);
  await ten.click();
  assert.equal(String(fresh.extension.choice(5)[0]),ten.skinData.__xcTenYearEntry);
  await pick(fresh);
  const native=fresh.open(5).view.itemList.find(i=>!i.skinData?.__xcTenYearEntry && !i.skinData?.__xcMobileEntry);
  native.click();
  assert(!fresh.extension.choice(5));
  const bad=setup({mobile:factory({image:async()=>{throw Error('decode');}})});
  await pick(bad);assert(!bad.extension.choice(5) && !bad.requests.length);
  const quota=setup({mobile,failStorage:true});
  await pick(quota);assert(!quota.extension.choice(5));
  const switching=setup({mobile:factory()});
  await pick(switching);
  const beforeStop=switching.requests.at(-1);
  switching.state.stop();
  assert.equal(switching.requests.at(-1).url,'OL/88');
  switching.requests.at(-1).resolve();beforeStop.resolve();
  assert.equal(switching.avatar.skinTex.texture.url,'OL/88');
  switching.enable();assert.equal(switching.extension.choice(5)[0],'cloud-505');
  const interrupted=[];
  const stopped=setup({mobile:factory({image:(_,signal)=>new Promise(resolve=>interrupted.push({signal,resolve}))})});
  const inFlight=pick(stopped);stopped.state.stop();
  assert(interrupted.length && interrupted.every(x=>x.signal.aborted));
  for(const task of interrupted)task.resolve({width:138,height:253});
  await inFlight;stopped.enable();
  assert(!stopped.extension.choice(5),'retired validation cannot save a skin');
  let pending=[];
  const delayed=setup({mobile:factory({image:(_,signal)=>new Promise(resolve=>pending.push({signal,resolve}))})});
  const items=delayed.open(5).view.itemList.filter(i=>i.skinData?.__xcMobileEntry);
  const a=items[0].click(),b=items[1].click();
  assert(pending[0].signal.aborted);
  for(const p of pending.reverse())p.resolve({width:200,height:300});
  await Promise.all([a,b]);
  assert.equal(delayed.extension.choice(5)[0],items[1].skinData.__xcMobileEntry);
  const before=delayed.extension.choice(5);
  pending=[];
  const c=pick(delayed);
  delayed.seat.GeneralId=8;
  for(const p of pending)p.resolve({width:200,height:300});
  await c;
  assert.equal(delayed.extension.choice(5),before);
  pending=[];
  const d=pick(delayed);delayed.extension.detach();
  assert(pending.every(p=>p.signal.aborted));
  for(const p of pending)p.resolve({width:200,height:300});
  await d;
  assert(!delayed.extension.choice(5));
  const blob=Buffer.from('test'), hash=createHash('md5').update(blob).digest('hex');
  let calls=0;
  const api=client({window:{AbortController,setTimeout,clearTimeout,fetch:async()=>{calls++;return new Response(blob);}},
    assets:[['ui/face/skin/'+hash+'.png',4],['ui/face/skin/'+hash+'.jpg',3],['ui/face/skin/'+'0'.repeat(32)+'.jpg',4]],md5:player.mobileMd5});
  const controller=new AbortController(),one=api.read(0,controller.signal),two=api.read(0);
  controller.abort();await assert.rejects(one);assert.equal(Buffer.from(await two).toString(),'test');assert.equal(calls,1);
  await api.read(0);assert.equal(calls,1);
  await assert.rejects(api.read(1));await assert.rejects(api.read(2));await assert.rejects(api.read(-1));
  api.clear();
  process.stdout.write('mobile catalogue, picker, seat, rollback, download and lifecycle passed\n');
}
exercise().catch(err=>{process.stderr.write(err.stack+'\n');process.exitCode=1;});
