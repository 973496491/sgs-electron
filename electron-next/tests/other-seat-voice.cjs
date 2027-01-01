'use strict';
const assert=require('node:assert/strict');
const create=require('../src/adapters/ten-year-voice-client');
const groups=new Map(), cache=new Map(), played=[], prefs=new Map();
const timer={onTimerLoop(){},delayPlayOver(){},generalSkillSoundDelayDic:{getStringKey:k=>groups.get(k)}};
const mixer={playSound(url){played.push(url);return url;}}, original=mixer.playSound;
const window={Laya:{SoundManager:mixer,Loader:{getRes:k=>cache.get(k),cacheRes:(k,v)=>cache.set(k,v),clearRes:k=>cache.delete(k)},
 timer:{_handlers:[{caller:timer,method:timer.onTimerLoop}]}},localStorage:{getItem:k=>prefs.get(k)??null,
   setItem:(k,v)=>prefs.set(k,v)},AbortController,setTimeout,clearTimeout};
const client=create({window,log:()=>{}});
function seat(Index){
 return {Index,IsSelf:Index===0,General:{CardId:9},GetGeneralBySkillIdOnlyId(){return this.General;},
 PlaySkillSound(skill,type,event){
  if(type==='delay'){const key=Index+'-9';if(!groups.has(key))groups.set(key,[1]);groups.get(key).push('native');return;}
  return mixer.playSound('native',1);
 },PlaySkillHurtSound(){return mixer.playSound('hurt',1);},
 PlayDeadSound(){return this.nested?this.nested():mixer.playSound('dead',1);}};
}
function flush(i){
 const key=i+'-9',group=groups.get(key);group.shift();
 const url=mixer.playSound(group[0],1,{caller:timer,method:timer.delayPlayOver,args:[key]});
 groups.delete(key);return url;
}
const sound=url=>({url,audioBuffer:{},loaded:true});
const a=seat(0),b=seat(1),c=seat(2),skill={ID:8,IsGeneral:true},event={GeneralID:9};
const release=client.attach(a,x=>sound('self'+x.target)), shared=mixer.playSound;
const rb=client.attachOther(b,x=>sound('b'+x.target),()=>true);
const actions=[];
const releaseAction=client.watchOtherSkills(b,action=>actions.push(action));
b.PlaySkillSound(skill,undefined,event);
releaseAction();
b.PlaySkillSound(skill,undefined,event);
assert.equal(actions.length,1);
assert.equal(actions[0].owner,b.General);
assert.equal(mixer.playSound,shared);
a.nested=()=>b.PlayDeadSound(b.General);
assert.equal(a.PlayDeadSound(a.General),'bdead');
a.nested=()=>b.PlaySkillSound({...skill,Seat:a});
assert.equal(a.PlayDeadSound(a.General),'native');
assert.equal(b.PlaySkillHurtSound(skill,{SpellID:7}),'hurt');
assert.equal(b.PlaySkillHurtSound(skill,{SpellID:8}),'bhurt:8');
for(const s of [a,b]) s.PlaySkillSound(skill,'delay',event);
assert.equal(flush(1),'bskill:8');assert.equal(flush(0),'selfskill:8');
for(const ID of [8,9]) b.PlaySkillSound({...skill,ID},'delay',event);
assert.equal(flush(1),'native');
release();rb();assert.equal(mixer.playSound,original);

// A rebuilt scene may publish SelfSeat before the previous other-seat refresh.
function swappedSeat(){
  const s=seat(3);
  let hits=0;
  const closeOther=client.attachOther(s,()=>sound('other'),()=>true);
  s.PlaySkillSound(skill,'delay',event);
  s.IsSelf=true;
  const closeSkills=client.watchSkills(s,()=>hits++);
  const closeSelf=client.attach(s,()=>sound('self'));
  const result=[flush(3),s.PlaySkillSound(skill)];
  closeOther();
  result.push(s.PlaySkillSound(skill),hits);
  closeSkills?.();closeSelf?.();
  assert.deepEqual(result,['native','self','self',2]);
  assert.equal(mixer.playSound,original);
}

function changedForm(){
  const s=seat(4),close=client.attachOther(s,()=>sound('other'),()=>true);
  s.PlaySkillSound(skill,'delay',event);
  s.HuaShenCard={};
  const result=flush(4);
  close();
  assert.equal(result,'native');
}

function sharedSkill(){
  const s=seat(6);
  s.General2={CardId:10};
  s.General.HasSkill=s.General2.HasSkill=id=>id===8;
  const close=client.attachOther(s,x=>sound('owner-'+x.gid),()=>true);
  try {
    assert.equal(s.PlaySkillSound(skill),'native');
    assert.equal(s.PlaySkillSound(skill,'',{GeneralID:9}),'owner-9');
    assert.equal(s.PlaySkillSound(skill,'',{GeneralID:10}),'owner-10');
    assert.equal(s.PlaySkillHurtSound(skill,{GeneralID:10,SpellID:8}),'owner-10');
    assert.equal(s.PlaySkillSound(skill,'',{GeneralID:99}),'native');
    assert.equal(s.PlaySkillSound({...skill,ID:7},'',{GeneralID:10}),'native');
    s.General2.CardId=9;
    assert.equal(s.PlaySkillSound(skill,'',{GeneralID:9}),'native');
  } finally { close(); }
}

async function dualGeneral(){
  const s=seat(5), ctx={scene:{SelfSeatUi:{seat:a}},selfSeat:a,account:42};
  s.General2={CardId:10};
  s.GetGeneralBySkillIdOnlyId=id=>id===8?s.General:s.General2;
  const targets=[s.General,s.General2].map((general,i)=>({
    scene:ctx.scene,self:a,key:s.Index+':'+i,seat:s,general,id:general.CardId,deputy:!!i
  }));
  const sources=[{key:'main',label:'page',revision:1},{key:'deputy',label:'page',revision:1}];
  const skills=[{id:8,name:'spell'}], deputySkills=[{id:9,name:'spell'}];
  const loads=[], gates=[];
  const bindings=require('../src/features/ten-year-voice-bindings')({
    window,getContext:()=>ctx,manager:()=>null,getSkills:id=>id===9?skills:deputySkills,log:()=>{},
    library:{query:async key=>({lines:[{source:1,conf:1,skill:8,form:0,slot:1,title:'spell',clips:[[key]]}]})},
    skins:{label:()=>''},client:{...client,load:async(file,signal)=>{
      loads.push({file,signal});
      if(file==='main') await new Promise(done=>gates.push(done));
      return sound(file);
    }}
  });
  const tick=()=>new Promise(done=>setImmediate(done)), other=bindings.others;
  other.connect({current:t=>targets.includes(t),matches:(x,y)=>x===y,
    voiceSource:t=>sources[Number(t.deputy)]});
  bindings.attach();other.refresh(targets);
  await tick();
  const first=loads.find(x=>x.file==='main');
  sources[1]={...sources[1],key:'new-deputy'};
  other.refresh(targets);await tick();
  const count=loads.filter(x=>x.file==='main').length, aborted=first.signal.aborted;
  for(const done of gates) done();
  await tick();
  assert.equal(s.PlaySkillSound(skill),'main');
  assert.equal(s.PlaySkillSound({...skill,ID:9}),'new-deputy');
  s.PlaySkillSound(skill,'delay',event);
  sources[1]=null;other.refresh(targets);
  const after=flush(5);
  s.PlaySkillSound(skill,'delay',event);
  sources[0]={...sources[0],key:'replacement'};other.refresh(targets);
  const stale=flush(5);
  await tick();
  assert.equal(s.PlaySkillSound(skill),'replacement');
  // Reuse an in-flight file for both slots, then remove the first consumer.
  sources[0]=sources[1]={key:'main',label:'page',revision:2};
  other.refresh(targets);await tick();
  const shared=loads.filter(x=>x.file==='main');
  assert.equal(shared.length,2);
  sources[0]=null;
  other.refresh(targets);
  assert(!shared[1].signal.aborted);
  gates[1]();await tick();
  assert.equal(s.PlaySkillSound(skill),'native');
  assert.equal(s.PlaySkillSound({...skill,ID:9}),'main');
  sources[1]={...sources[1],revision:3};
  other.refresh(targets);await tick();
  bindings.detach();
  assert(loads[loads.length-1].signal.aborted);
  gates[2]();await tick();
  assert.equal(s.PlaySkillSound({...skill,ID:9}),'native');
  assert.deepEqual({after,stale,count,aborted},
    {after:'main',stale:'native',count:1,aborted:false});
  assert.equal(mixer.playSound,original);
}

async function integration(){
  const ctx={scene:{SelfSeatUi:{seat:a}},selfSeat:a,account:42};
  const skills=[{id:8,name:'spell'}];
  const data={version:'1',lines:[{source:1,conf:1,skill:8,form:0,slot:1,title:'spell',clips:[['a'],['b']]},
    {kind:'victory',title:'victory',clips:[['v']]}]};
  const bindings=require('../src/features/ten-year-voice-bindings')({
    window,getContext:()=>ctx,manager:()=>null,getSkills:()=>skills,log:()=>{},
    library:{query:async()=>data},skins:{label:()=>''},client:{...client,load:async file=>sound(file)}
  });
  const other=bindings.others;
  let targets=[b,c].map(s=>({scene:ctx.scene,self:a,key:s.Index+':0',seat:s,general:s.General,id:9}));
  const source={key:'cloud-1',label:'page',revision:1};
  other.connect({current:t=>targets.includes(t),matches:(x,y)=>x===y,voiceSource:t=>t.off?null:source});
  bindings.attach();other.refresh(targets);
  const edit=targets.map((t,i)=>{
    const e=other.editor(t,source.key,source.label,data);
    assert(!e.options.some(o=>o.id==='victory'));
    e.toggle(data.lines[0],data.lines[0].clips[i],e.options[0]);
    return e;
  });
  const tick=()=>new Promise(done=>setImmediate(done));
  await tick();
  assert.equal(b.PlaySkillSound(skill),'a');assert.equal(c.PlaySkillSound(skill),'b');
  b.PlaySkillSound(skill,'delay',event);
  edit[0].setEnabled(false);assert.equal(flush(1),'native');
  assert.equal(c.PlaySkillSound(skill),'b');
  edit[0].setEnabled(true);await tick();
  assert.equal(b.PlaySkillSound(skill),'a');
  mixer.muted=true;assert.equal(b.PlaySkillSound(skill),'native');mixer.muted=false;
  cache.set('a',42);assert.equal(b.PlaySkillSound(skill),'native');assert.equal(cache.get('a'),42);cache.clear();
  targets[0].off=true;assert.equal(b.PlaySkillSound(skill),'native');
  targets=[];assert.equal(c.PlaySkillSound(skill),'native');
  other.refresh(targets);assert.throws(()=>edit[1].clear());
  assert.deepEqual([...prefs.keys()],['xcOtherSeatVoices.v1:9']);
  ctx.account=321;
  const d=seat(7);
  targets=[{scene:ctx.scene,self:a,key:'7:0',seat:d,general:d.General,id:9}];
  other.refresh(targets);await tick();
  assert.equal(d.PlaySkillSound(skill),'a');assert.equal(d.PlaySkillSound(skill),'a');
  const restored=other.editor(targets[0],source.key,source.label,data);
  assert.equal(restored.current().manual['skill:8'].clips.length,1);
  restored.setAuto({sameName:false,randomTargets:['skill:8']});
  restored.setEnabled(false);
  other.refresh([]);delete ctx.account;other.refresh(targets);await tick();
  const muted=other.editor(targets[0],source.key,source.label,data);
  assert.equal(muted.current().enabled,false);assert.equal(muted.current().auto.sameName,false);
  assert.deepEqual(muted.current().auto.randomTargets,['skill:8']);
  assert.equal(d.PlaySkillSound(skill),'native');
  assert.equal(other.editor(targets[0],'cloud-2',source.label,data).configured(),false);
  muted.clear();other.refresh([]);other.refresh(targets);
  const cleared=other.editor(targets[0],source.key,source.label,data);
  assert.deepEqual(cleared.current().manual,{});assert.equal(cleared.current().enabled,false);
  bindings.detach();assert.equal(mixer.playSound,original);
}
(async()=>{
  for (const check of [swappedSeat,changedForm,sharedSkill,dualGeneral,integration]) {
    try { await check(); }
    catch (error) { process.stderr.write(check.name+' '+error.stack+'\n');process.exitCode=1; }
  }
  if (!process.exitCode) process.stdout.write('PASS other seat voice routing, profiles, isolation and cleanup\n');
})();
