const assert = require('node:assert/strict');
const path = require('node:path');
const {setup} = require('./ten-year-native.cjs');
const root = process.env.XC_TEN_YEAR_ROOT ? path.join(process.env.XC_TEN_YEAR_ROOT,'modules') : path.resolve(__dirname,'../src');
const feature = name => require(path.join(root,'features',name));

async function restore(gid,key,label,skill,late) {
  const data = new Map([['xcTenYearMergedSkins.v1',JSON.stringify({123:{[gid]:key,__voicePages:{[gid]:{key,label}}}})]]);
  const catalog = feature('mobile-skin-catalog')();
  const mobile = feature('mobile-skins')({catalog,window:globalThis,assets:{
    url:id=>catalog.assets[id][0], ready:()=>true, clear(){}
  },motion:{show(){},stop(){},reset(){}}});
  const {seat,ctx,avatar,extension:skins,requests} = setup({data,mobile});
  const library = feature('ten-year-voice-library')({window:globalThis,mobile,getData:feature('ten-year-voice-catalog')});
  const lines = (await library.query(key,label)).lines;
  const timers = new Set(), files = [], skills = [skill];
  const owner = {CardId:gid};
  let resolve;
  seat.GeneralId = 0;
  avatar.generalCard = null;
  ctx.scene.SelfSeatUi = {seat,seatAvatar:avatar};
  const bindings = feature('ten-year-voice-bindings')({
    window:{localStorage:{getItem:k=>data.get(k)},AbortController,setTimeout,clearTimeout,
      setInterval(fn){timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn)},
    client:{attach(s,fn){resolve=fn;return ()=>{resolve=null;};},async load(file){files.push(file);return file;}},
    library,skins,getContext:()=>ctx,manager:()=>({SelfSeat:seat}),getSkills:()=>skills,log(){},random:()=>0
  });
  bindings.attach();
  skins.onSeatReady();
  assert.equal(timers.size,0);
  avatar.generalCard = owner;
  seat.GeneralId = gid;
  if (!late) seat.General = owner;
  avatar.SetSkin(88);
  assert.equal(timers.size,late ? 0 : 1,key+' start');
  seat.General = owner;
  requests.at(-1).resolve();
  await new Promise(r=>setImmediate(r));
  assert.equal(timers.size,1,key+' completion');
  const take = target=>resolve({owner,gid,target});
  assert.equal(take('skill:'+skill.id),lines.find(l=>l.title===skill.name).clips[0][0]);
  assert.equal(take('dead'),lines.find(l=>l.skill===-1).clips[0][0]);
  const count = files.length;
  avatar.SetSkin(88);
  const stale = requests.at(-1);
  avatar.SetSkin(88);
  requests.at(-1).resolve();
  await new Promise(r=>setImmediate(r));
  assert.equal(files.length,count);
  seat.General = {CardId:8};
  assert.equal(take('dead'),undefined);
  bindings.detach();
  stale.resolve();
  assert.equal(timers.size,0);
  assert.equal(resolve,null);
  skins.detach();
}
(async()=>{
  for (const late of [false,true]) {
    await restore(300,'500201','界关羽',{id:701,name:'义绝'},late);
    await restore(5,'cloud-505','赵云',{id:38,name:'龙胆'},late);
  }
  process.stdout.write('PASS cross-match voice restore\n');
})();
