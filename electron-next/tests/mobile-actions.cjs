const assert=require('node:assert/strict');
const {setup}=require('./ten-year-native.cjs');
const catalog=require('../src/features/mobile-skin-catalog')();
const make=require('../src/features/mobile-skins');
const createClient=require('../src/adapters/ten-year-voice-client');
const createLibrary=require('../src/features/ten-year-voice-library');
const createBindings=require('../src/features/ten-year-voice-bindings');
const createMotion=require('../src/features/mobile-motion');
const flush=()=>new Promise(r=>setImmediate(r));
async function run(){
  const profileKey=JSON.stringify(['123',27,'cloud-83502']);
  const data=new Map([['xcMobileSkinActions.v1',JSON.stringify({[profileKey]:{skill:'11',action:'cloud-83502#1'}})]]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const assets={url:id=>catalog.assets[id][0],image:async()=>({width:138,height:253}),read:async()=>new ArrayBuffer(4),clear(){}};
  const played=[],cache=new Map();
  const log=()=>{};
  class Sound {static ctx={decodeAudioData:async()=>({duration:2})};}
  const mixer={_soundClass:Sound,playSound(url){played.push(url);return 7;}};
  const win={localStorage:storage,setInterval,clearInterval,setTimeout,clearTimeout,AbortController,
    Laya:{SoundManager:mixer,Loader:{getRes:k=>cache.get(k),cacheRes:(k,v)=>cache.set(k,v),clearRes:k=>cache.delete(k)}}};
  const mobile=make({window:win,catalog,assets,log});
  const library=createLibrary({window:win,mobile,getData:()=>{throw Error('unexpected ten year lookup');}});
  const client=createClient({window:win,mobile,log});
  mobile.connect(client);
  const zhao=await library.query('cloud-505','赵云');
  assert(zhao.lines.some(l=>l.skill===-1));
  assert.equal(zhao.lines[0].title,'龙胆');
  assert.equal(zhao.lines[0].text,'金鳞难掩碧血，银铠照我丹心。');
  assert((await library.query('cloud-505','魏延')).unresolved);
  assert.throws(()=>mobile.audioUrl('mobile/audio/unknown.mp3'));
  const env=setup({mobile}),owner={CardId:27},seat=env.seat;
  seat.General=owner;
  seat.GetGeneralBySkillIdOnlyId=()=>owner;
  const original=seat.PlaySkillSound=()=>mixer.playSound('original',1);
  const view=env.open(27).view;
  env.h.tabs.selectTab(env.h.tabs.status().tabs.find(t=>t.label==='势魏延').key);
  const item=view.itemList.find(i=>i.skinData?.__xcMobileEntry==='cloud-83502');
  assert(item);
  await item.click();
  assert.equal(env.extension.choice(27)[0],'cloud-83502');
  assert.equal(env.extension.voiceSource(27).label,'势魏延');
  env.requests.at(-1).resolve();
  assert.equal(env.extension.portraitSource(env.avatar).label,'势魏延');
  const action={ID:11,IsGeneral:true,Seat:seat};
  const ignore=client.attach(seat,()=>null);
  assert.equal(seat.PlaySkillSound(action),7);
  await flush();
  assert.equal(env.extension.choice(27)[0],'cloud-83502#1');
  assert.equal(env.extension.voiceSource(27).key,'cloud-83502#1');
  env.requests.at(-1).resolve();
  assert.equal(env.extension.portraitSource(env.avatar).label,'势魏延');
  assert.equal(env.extension.voiceSource(27).label,'势魏延');
  assert.equal(JSON.parse(env.data.get('xcTenYearMergedSkins.v1'))[123][27],'cloud-83502');
  ignore();
  env.seat.GeneralId=5;env.extension.sync();
  assert.equal(env.extension.voiceSource(27).key,'cloud-83502');
  env.extension.detach();
  assert.equal(seat.PlaySkillSound,original);
  assert.equal(played[0],'original');
  const context={scene:{SelfSeatUi:{seat}},selfSeat:seat,account:'123'};
  owner.CardId=5;
  const skills=[{id:11,name:'龙胆'}];
  const voice=createBindings({window:win,client,library,getContext:()=>context,manager:()=>({SelfSeat:seat}),getSkills:()=>skills,
    skins:{choice:()=>['cloud-505'],label:()=> '赵云'},log});
  voice.attach();
  try {
    const editor=voice.editor(5,'cloud-505','赵云',zhao);
    assert(editor.current().auto.sameName); await flush();
    assert.equal(seat.PlaySkillSound(action),7);
    assert(played.at(-1).startsWith('audio/skill/'));
    mixer.muted=true;seat.PlaySkillSound(action);assert.equal(played.at(-1),'original');
    mixer.muted=false;
    const line=zhao.lines.find(l=>l.title==='摧锋');
    editor.toggle(line,line.clips[0],editor.options.find(o=>o.id==='skill:11'));
    await flush();seat.PlaySkillSound(action);
    assert.equal(played.at(-1),mobile.audioUrl(line.clips[0][0]));
  } finally {voice.detach();}
  assert.equal(seat.PlaySkillSound,original);
  const avatar={seat,addChild(){throw Error('stale actor');}};
  // Imported portrait present first, audio added later with the same skin key and label.
  let imported=false,delayed;
  const offline={has:i=>imported || !catalog.assets[i][0].endsWith('.mp3'),attach:async()=>{},
    choose:done=>{delayed=done;},clear(){}};
  const local=make({window:win,catalog,assets,offline,log});
  const game=setup({mobile:local});
  game.seat.General={CardId:5};
  await game.open(5).view.itemList.find(i=>i.skinData?.__xcMobileEntry==='cloud-505').click();
  assert.equal(game.extension.voiceSource(5).label,'赵云');
  let take,installed=0,released=0;
  const offlineVoice=createBindings({window:win,library:createLibrary({window:win,mobile:local}),
    skins:game.extension,manager:()=>({SelfSeat:game.seat}),getContext:()=>game.ctx,getSkills:()=>skills,log,
    client:{attach(seat,fn){installed++;take=()=>fn({gid:5,owner:seat.General,target:'skill:11'});return ()=>released++;},
      load:async file=>file}});
  offlineVoice.attach();await flush();
  assert.equal(take(),undefined);game.extension.importMedia(()=>{});imported=true;delayed();await flush();
  assert.match(take(),/^mobile\/audio\/skill\//);
  game.extension.sync();assert.equal(installed,2);assert.equal(released,1);
  game.extension.importMedia(()=>assert.fail('late import'));
  offlineVoice.detach();game.extension.detach();delayed();
  assert.equal(released,2);
  let resolve;
  const controller=createMotion({window:win,assets:{read:()=>new Promise(r=>resolve=r)},player:{openMobileZip:()=>assert.fail('cancelled')},log});
  controller.show(avatar,mobile.byId.get('cloud-505'),()=>true,()=>({scale:100}));
  controller.reset();resolve(new ArrayBuffer(2));await flush();
  assert.equal(controller.play(avatar,'enter'),false);
  const pending=[],added=[],disposed=[];
  const motion=createMotion({window:win,assets,log,player:{
    openMobileZip(){return {};},createMobileMotion:()=>new Promise(done=>pending.push(done))
  }});
  const target={seat,width:146,height:172,addChild(actor){added.push(actor.id);}};
  const actor=id=>({actor:{id,scale(){},pos(){}},fit:()=>true,setPlaying(){},dispose(){disposed.push(id);}});
  let rotation=-15; const start=()=>motion.show(target,mobile.byId.get('cloud-505'),()=>true,()=>({scale:100,x:0,y:0,rotation}));
  start();await flush();motion.stop(target);start();await flush();
  const mounted=actor(2);pending[1](mounted);await flush();
  assert.equal(mounted.actor.rotation,-15);assert.equal(mounted.actor.pivotX,73);
  rotation=0;start();assert.equal(mounted.actor.rotation,0);assert.equal(mounted.actor.pivotX,0);
  pending[0](actor(1));await flush();
  assert.deepEqual(added,[2],'a retired motion cannot mount after rapid static/dynamic clicks');
  assert.deepEqual(disposed,[1]);motion.stop(target);assert.deepEqual(disposed,[1,2]);
  process.stdout.write('PASS mobile forms, sound hook sharing, binding priority, mute, cleanup\n');
}
run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
