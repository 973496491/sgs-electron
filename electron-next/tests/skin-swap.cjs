// Native picker + real player controllers. Resolve the texture and animation
// independently, as happens on a warm portrait cache and a slow ZIP.
const assert = require('node:assert/strict');
const path = require('node:path');
const {setup} = require('./ten-year-native.cjs');
const feature = name => require(process.env.XC_TEN_YEAR_ROOT ?
  path.join(process.env.XC_TEN_YEAR_ROOT,'modules/features',name) : '../src/features/'+name);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const owners=[['赵云','赵云']];
const mobileRow=(id,i)=>[id,'手杀'+i,owners,i,i,i,'',null,[],id,[],-1];
const zip=[],calls=[];
const player={openMobileZip:(_,bytes)=>bytes,createMobileMotion:(_,id)=>new Promise(resolve=>zip.push({id,resolve}))};
const assets={url:id=>'face/'+id,image:async()=>({width:138,height:253}),read:async id=>id,clear(){}};
const motion=feature('mobile-motion')({window:globalThis,assets,player,log(){}});
const mobile=feature('mobile-skins')({window:globalThis,motion,assets,log(){},
  catalog:{assets:[['a'],['b'],['c']],entries:[mobileRow('cloud-505',0),mobileRow('cloud-506',1),mobileRow('cloud-507',2)]}});
function animation(id) {
  const actor={id,scale(){},pos(){},running:false};
  return {actor,fit:()=>1,effects:{enter:{},actions:[]},setPlaying(b){actor.running=b;},
    playEffect(plan,options){calls.push(id);this.finish=options.onFinish;return true;},
    stopEffect(){this.finish?.();},dispose(){actor.destroyed=true;actor.running=false;}};
}
async function main(){
  const e=setup({mobile,buckets:{5:[501]}});
  const av=e.avatar;
  const pick=async id=>{
    const v=e.open(5).view;
    await v.itemList.find(item=>item.skinData?.__xcMobileEntry===id).click();
    assert.deepEqual(v.sent,[88],'selection closes and submits exactly once before the ZIP completes');
    return e.requests.at(-1);
  };
  const previous=av.skinTex.texture={url:'native/previous',width:146,height:172};
  av.skinTex.visible=true;
  av.addChild=node=>{if(node.id!=null)node.attached=true;};
  const a=await pick('cloud-505');
  av.needShowChangeAni=true;av.oldTexture=previous;
  a.resolve();await flush();
  assert.equal(av.skinTex.texture,previous,'slow ZIP cannot expose the new static texture');
  assert.equal(av.skinTex.visible,true);
  const old=animation(0);zip[0].resolve(old);await flush();
  assert(old.actor.attached&&old.actor.running);
  assert.deepEqual(calls,[0]);assert.equal(av.skinTex.visible,false);
  const oldFace=av.skinTex.texture;
  assert(av.needShowChangeAni,'native change flag restored');
  av.SetSkin(0);e.extension.onSeatReady();await flush();
  assert.equal(zip.length,1,'repeated same-skin response cannot cut an entrance or start a second ZIP');
  const b=await pick('cloud-506');
  b.resolve();await flush();
  e.extension.onSeatReady();av.ShowType(2);av.ClearFilter();
  assert.equal(av.skinTex.texture,oldFace);
  assert.equal(e.extension.portraitSource(av).label,'赵云');
  assert(old.actor.running&&!old.actor.destroyed,'previous actor keeps animating across native refreshes');
  const c=await pick('cloud-507');await flush();
  const stale=animation(1);zip[1].resolve(stale);await flush();
  assert(stale.actor.destroyed&&!stale.actor.attached);
  const winner=animation(2);zip[2].resolve(winner);await flush();
  assert(old.actor.running&&!winner.actor.attached,'ready motion waits for its own texture');
  av.ShowSkeleton(false);
  c.resolve();await flush();
  assert(!winner.actor.attached&&av.skinTex.texture===oldFace,'native hide defers the entire handoff');
  av.ShowSkeleton(true);
  assert(old.actor.destroyed&&winner.actor.attached&&winner.actor.running);
  assert.deepEqual(calls,[0,2]);assert.equal(av.skinTex.texture.url,'face/2');
  const fail=await pick('cloud-506');fail.resolve();await flush();
  zip[3].resolve(null);await flush();
  assert(winner.actor.destroyed&&av.skinTex.visible&&av.skinTex.texture.url==='face/1');
  const interrupted=await pick('cloud-505');await flush();
  const retired=animation(0);zip[4].resolve(retired);await flush();
  assert(!retired.actor.attached);
  const original=e.open(5).view.itemList.find(i=>i.SkinID===501);
  original.click();interrupted.resolve();await flush();
  assert(retired.actor.destroyed&&!retired.actor.attached,'return to OL releases detached actor');
  const late=await pick('cloud-505');late.resolve();await flush();
  e.extension.detach();const abandoned=animation(0);zip[5].resolve(abandoned);await flush();
  assert(abandoned.actor.destroyed&&!abandoned.actor.attached);
  process.stdout.write('PASS native close, slow ZIP, active idle, reverse order, A-B-C, fallback and detach\n');
}
main().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
