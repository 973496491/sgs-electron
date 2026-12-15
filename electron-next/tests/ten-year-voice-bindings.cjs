const assert = require('node:assert/strict');
const path = require('node:path');
const base = process.env.XC_TEN_YEAR_ROOT ? path.join(process.env.XC_TEN_YEAR_ROOT,'modules') : path.resolve(__dirname,'../src');
const clientFactory = require(path.join(base,'adapters/ten-year-voice-client'));
const build = require(path.join(base,'adapters/ten-year-voice-targets'));
const controller = require(path.join(base,'features/ten-year-voice-bindings'));
const library = require(path.join(base,'features/ten-year-voice-library'))({
  window:globalThis,getData:require(path.join(base,'features/ten-year-voice-catalog'))
});
const targets=build({GameCharacters:{character:[{a:2,j:33},{a:300,j:878,k:701}]}},
  {GameSpells:{spell:[{a:33,c:'武圣',m:'900'},{a:900,c:'派生',m:'33'},{a:878,c:'武圣'},{a:701,c:'义绝'}]}});
assert.deepEqual(targets[2].map(t=>[t.id,t.derived]),[[33,false],[900,true]]);
const flush=()=>new Promise(r=>setImmediate(r));
async function regression() {
  const data=await library.query('500201','界关羽');
  const line=data.lines.find(l=>l.title==='义绝'), file=line.clips[0];
  const id='skill:878', key=JSON.stringify(['abc',300,'500201']);
  const ref={label:'界关羽',version:data.version,clip:JSON.stringify([line.source,line.conf,line.skill,line.form,line.slot,file[0]])};
  const legacy={enabled:true,slots:{[id]:{name:'武圣',clips:[ref]}}};
  const prefs=new Map(),owner={CardId:300},seat={General:owner,IsSelf:true},scene={};
  let take, failWrite=false;
  const config={library,window:{localStorage:{getItem:k=>prefs.get(k),setItem(k,v){
    if(failWrite)throw Error('quota');prefs.set(k,v);
  }},AbortController,setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){}},
    skins:{label:()=> '界关羽',choice:()=>[500201]},getSkills:()=>targets[300],
    manager:()=>({}),getContext:()=>({account:'abc',scene,selfSeat:seat}),log(){},
    client:{attach(s,fn){take=(target=id)=>fn({owner,gid:300,target});return ()=>{};},load:async f=>f}};
  function open(){
    const b=controller(config); b.attach();
    return [b,b.editor(300,'500201','界关羽',data)];
  }
  for(const manualFirst of [true,false]){
    prefs.clear();
    const [b,e]=open(),t=e.options.find(o=>o.id===id);
    if(!manualFirst)e.bindMatching();
    e.toggle(line,file,t);
    if(manualFirst)e.bindMatching();
    b.detach();
    const [restored]=open();await flush();
    assert.deepEqual([take(),take(),take()],[file[0],file[0],file[0]],manualFirst?'manual first':'same name first');
    restored.detach();
  }
  prefs.clear();
  prefs.set('xcTenYearVoiceBindings.v1',JSON.stringify({[key]:legacy}));
  const [b,e]=open();await flush();assert.equal(take(),file[0]);
  failWrite=true;assert.throws(()=>e.setEnabled(false),/quota/);
  assert.ok(e.current().enabled);assert.equal(take(),file[0]);failWrite=false;
  e.setEnabled(false);assert.equal(e.current().manual[id].clips.length,1);
  b.detach();
  const [reload,disabled]=open();assert.equal(disabled.current().enabled,false);
  disabled.setEnabled(true);disabled.toggle(line,file,disabled.options[0]);
  assert.equal(disabled.configured(),false);reload.detach();
  const [empty,clean]=open();assert.equal(clean.configured(),false);empty.detach();
  assert.equal(prefs.get('xcTenYearVoiceBindings.v1'),JSON.stringify({[key]:legacy}));
  prefs.delete('xcTenYearVoiceBindings.v2');
  const stale=structuredClone(legacy);
  stale.slots[id].clips[0].version='old';
  prefs.set('xcTenYearVoiceBindings.v1',JSON.stringify({[key]:stale}));
  const [expired,invalid]=open();
  invalid.setAuto({sameName:true,randomTargets:[id]});
  await flush();assert.equal(take(),undefined);
  assert.equal(invalid.plans().get(id).invalid,1);
  assert.equal(invalid.current().manual[id].clips[0].version,'old');
  expired.detach();
  if(process.argv.includes('--manual-only'))return;
  prefs.clear();
  let draw=0;
  config.random=()=>draw;
  const [runtime,editor]=open();
  const [a,bLine]=data.lines.filter(l=>l.title==='武圣');
  const first=a.clips[0][0],last=bLine.clips[0][0];
  editor.bindMatching();await flush();
  assert.deepEqual([take(),take(),take()],[first,last,first]);
  assert.equal(take('hurt:878'),undefined);
  const death=take('dead');assert.match(death,/Dead/);assert.equal(take('dead'),death);
  draw=.999;
  editor.setAuto({randomTargets:[id]});await flush();
  assert.equal(take(),data.lines.filter(l=>l.title==='义绝').at(-1).clips[0][0]);
  editor.toggle(a,a.clips[0],editor.options[0]);
  editor.setAuto({randomTargets:[],sameName:true,randomUnmatched:true});await flush();
  assert.deepEqual([take(),take()],[first,first]);
  config.client.load=async f=>{if(f===first)throw Error('failed');return f;};
  editor.setAuto({randomTargets:[id]});await flush();assert.equal(take(),undefined);
  editor.toggle(line,file,editor.options[0]);await flush();assert.equal(take(),file[0]);
  editor.clearManual(id);await flush();assert.match(take(),/YiJue/);
  let finish;
  config.client.load=f=>f===first?new Promise(r=>finish=r):Promise.resolve(f);
  editor.setAuto({randomTargets:[]});await flush();
  assert.equal(take(),last);
  editor.toggle(line,file,editor.options[0]);await flush();finish(first);await flush();
  assert.equal(take(),file[0]);
  runtime.detach();
  prefs.clear();
  const baseSkills=targets[300];
  const simulated=[baseSkills[0],{id:901,name:'无同名'}];
  config.getSkills=()=>simulated;
  const requests=[];
  config.client.load=async f=>{requests.push(f);return f;};
  const [fallback,edit]=open();
  edit.setAuto({randomUnmatched:true});await flush();
  assert.match(take(),/WuSheng/);
  assert.match(take('skill:901'),/YiJue/);
  assert.equal(take('skill:902'),undefined);
  requests.length=0;
  edit.setAuto({randomTargets:[id]});await flush();
  assert.equal(requests.length,5);
  assert.equal(new Set(requests).size,5);
  fallback.detach();
}
function strategy(){
  const skills=[{id:1,name:'Ａ'},{id:2,name:'X'},{id:3,name:'派生',derived:true}];
  const memory=new Map();
  const b=controller({window:{localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}},getSkills:()=>skills,
    skins:{label:()=> '普通'},getContext:()=>({account:1}),manager:()=>({})});
  b.attach();
  const row=(skill,title,files,form=0)=>({skill,title,form,clips:files.map(f=>[f])});
  const data={version:'1',lines:[row(21,' A ',['a','b']),row(22,'C',['b','c','c','d']),
    row(-1,'阵亡',['dead']),row(24,'变体',['form'],1),row(0,'未知',['unknown'])]};
  const e=b.editor(1,'10','普通',data);
  e.setAuto({sameName:true,randomUnmatched:true});
  const pool=id=>e.plans().get(id).files;
  assert.deepEqual(pool('skill:1'),['a','b']);
  assert.deepEqual(pool('skill:2'),['c','d']);
  assert.deepEqual(pool('skill:3'),[]);
  assert.deepEqual(pool('hurt:1'),[]);
  assert.deepEqual(pool('dead'),['dead']);
  assert.deepEqual(b.editor(1,'10','界',data).plans().get('skill:1').files,[]);
  e.setAuto({randomTargets:['skill:1']});
  assert.deepEqual(pool('skill:1'),['a','b','c','d']);
  e.toggle(data.lines[0],['a'],e.options[0]);
  assert.deepEqual(pool('skill:1'),[]);
  assert.deepEqual(pool('skill:2'),['c','d']);
  e.clearManual('skill:1');
  assert.deepEqual(pool('skill:1'),['a','b','c','d']);
  b.detach();
}
async function run(){
  strategy();
  await regression();
  if(process.argv.includes('--manual-only'))return;
  const log=[], cache=new Map(), plays=[], groups=new Map(), prefs=new Map(), timers=new Set();
  const primary={CardId:2},deputy={CardId:300};
  const context={scene:{},account:'abc'}, game={};
  const player={delayPlayOver(){},onTimerLoop(){},generalSkillSoundDelayDic:{getStringKey:k=>groups.get(k)}};
  const laya={Loader:{getRes:url=>cache.get(url),cacheRes:(url,s)=>cache.set(url,s),clearRes:url=>cache.delete(url)},
    timer:{_handlers:[]},SoundManager:{_soundClass:class Sound {static ctx={decodeAudioData:async()=>({duration:2})}},
      playSound(url,n,cb){
        if(url?.startsWith('https:')) assert.ok(cache.get(url)?.audioBuffer);
        plays.push([url,n,cb]);
        return url;
      }}};
  const raw=laya.SoundManager.playSound;
  const seat=context.selfSeat={
    IsSelf:true,General:primary,General2:deputy,Index:7,
    GetGeneralBySkillIdOnlyId:id=>id===33?primary:deputy,
    PlaySkillSound(skill,_,event){
      if(skill.fail)throw Error('native');
      if(event?.delay){
        const key='7-'+event.GeneralID;
        if(!groups.has(key))groups.set(key,[123]);
        groups.get(key).push(skill.url);
        if(!laya.timer._handlers.length)laya.timer._handlers.push({caller:player,method:player.onTimerLoop});
        return;
      }
      return laya.SoundManager.playSound(skill.url,1,null);
    },
    PlaySkillHurtSound(skill,event){return laya.SoundManager.playSound(skill.hurt,1,null);},
    PlayDeadSound(){return laya.SoundManager.playSound('native-death',1,null);}
  };
  const original=seat.PlaySkillSound;
  const files=[],gate={};
  const window={Laya:laya,localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},AbortController,
    setTimeout,clearTimeout,setInterval(fn){timers.add(fn);return fn;},clearInterval(fn){timers.delete(fn);},
    fetch:async(url,opts)=>{
      files.push([url,opts.signal]);
      if(gate.pending)await gate.pending;
      return {ok:!gate.fail,status:404,headers:{get(){return null;}},arrayBuffer:async()=>new ArrayBuffer(50)};
    }};
  const choices=new Map();
  const skins={label:id=>id===2?'关羽':'界关羽',choice:id=>choices.get(id)};
  const config={window,library,skins,client:clientFactory({window,log:t=>log.push(t)}),
    getContext:()=>context,manager:()=>game,getSkills:id=>targets[id],log:t=>log.push(t),random:()=>0};
  const bindings=controller(config);
  const data=await library.query('dynamic:700201','关羽');
  const variant=await library.query('500201','界关羽');
  const editor=bindings.editor(2,'dynamic:700201','关羽',data);
  const second=bindings.editor(300,'500201','界关羽',variant);
  const skill={ID:33,IsGeneral:true,url:'native',hurt:'damage'};
  const play=(s=skill,evt={GeneralID:2})=>seat.PlaySkillSound(s,'',evt);
  function release(gid){
    const key='7-'+gid,group=groups.get(key);
    group.shift();
    const url=laya.SoundManager.playSound(group[0],1,{caller:player,method:player.delayPlayOver,args:[key]});
    groups.delete(key);return url;
  }
  bindings.attach();bindings.attach();
  assert.equal(seat.PlaySkillSound,original);
  assert.equal(editor.bindMatching(),3);assert.equal(editor.bindMatching(),0);
  assert.equal(second.bindMatching(),5);
  assert.equal(editor.match(data.lines[0]).id,'skill:33');
  assert.equal(second.match(variant.lines[0]).id,'skill:878');
  assert.equal(second.current().manual['skill:685'],undefined);
  assert.equal(bindings.editor(2,'500201','界关羽',variant).bindMatching(),0);
  const hurt=editor.options.find(t=>t.id==='hurt:33');
  editor.toggle(data.lines[0],data.lines[0].clips[0],hurt);
  assert.equal(files.length,0);
  choices.set(2,['dynamic:700201']);choices.set(300,[500201]);
  bindings.sync();
  assert.equal(play(),'native');
  await flush();
  assert.match(play(),/WuSheng_01/);
  assert.equal(cache.size,0);
  assert.equal(play({...skill,IsGeneral:false}),'native');
  assert.equal(play(skill,{GeneralID:300}),'native');
  assert.equal(play({...skill,url:''}),'');
  assert.equal(play({...skill,Seat:{}}),'native');
  assert.equal(seat.PlaySkillHurtSound(skill,{GeneralID:300}),'damage');
  assert.equal(seat.PlaySkillHurtSound({...skill,hurt:''},{}),'');
  assert.match(seat.PlaySkillHurtSound(skill,{GeneralID:2}),/WuSheng/);
  assert.match(seat.PlayDeadSound(primary),/Dead/);assert.match(seat.PlayDeadSound(deputy),/Dead/);
  assert.equal(seat.PlayDeadSound({CardId:2}),'native-death');
  assert.match(play({...skill,ID:701},{GeneralID:300}),/YiJue/);
  assert.equal(seat.IsSelf,true);
  play(skill,{GeneralID:2,delay:true});
  assert.match(release(2),/WuSheng_02/);
  play(skill,{GeneralID:2,delay:true});
  groups.get('7-2').push('native');
  assert.equal(release(2),'native');
  assert.equal(laya.SoundManager.playSound('native',1,null),'native');
  assert.throws(()=>play({...skill,fail:true}),/native/);
  assert.equal(laya.SoundManager.playSound('native',1,null),'native');
  seat.HuaShenCard={};assert.equal(play(),'native');seat.HuaShenCard=null;
  laya.SoundManager.soundMuted=true;assert.equal(play(),'native');laya.SoundManager.soundMuted=false;
  game.IsViewer=true;assert.equal(play(),'native');game.IsViewer=false;
  context.scene.replayBar={};assert.equal(play(),'native');delete context.scene.replayBar;
  seat.IsSelf=false;assert.equal(play(),'native');seat.IsSelf=true;
  play(skill,{GeneralID:2,delay:true});
  editor.setEnabled(false);
  assert.equal(release(2),'native');assert.equal(play(),'native');
  choices.clear();bindings.sync();
  assert.equal(seat.PlaySkillSound,original);assert.equal(laya.SoundManager.playSound,raw);
  editor.setEnabled(true);
  choices.set(2,['dynamic:700201']);
  gate.pending=new Promise(resolve=>gate.open=resolve);
  bindings.sync();await flush();const last=files.at(-1)[1];
  context.account='other';bindings.sync();
  assert.ok(last.aborted);gate.open();await flush();
  assert.equal(play(),'native');
  assert.throws(()=>editor.clear(),/账号/);
  context.account='abc';gate.fail=true;bindings.sync();await flush();
  assert.equal(play(),'native');
  assert.ok(log.some(t=>t.includes('加载失败')));
  bindings.detach();gate.fail=false;
  const reloaded=controller(config);
  reloaded.attach();await flush();assert.match(play(),/WuSheng/);
  choices.delete(2);assert.equal(play(),'native');choices.set(2,['dynamic:700201']);
  const later=seat.PlaySkillSound;
  function after(...args){return later.apply(this,args);}
  seat.PlaySkillSound=after;
  reloaded.detach();
  assert.equal(seat.PlaySkillSound,after);assert.equal(play(),'native');
  assert.equal(laya.SoundManager.playSound,raw);assert.equal(timers.size,0);
  assert.ok(log.some(t=>t.includes('配音就绪')));
  process.stdout.write('PASS voice bindings: targets, account, preload, primary/deputy, delay, hurt, death, fallback, cleanup\n');
}
run().catch(e=>{process.stderr.write(e.stack);process.exitCode=1;});
