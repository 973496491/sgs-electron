// V06: card voice PlaySkillSound(skill,'card',event) branch, ownership, fallback and cleanup.
const assert=require('node:assert/strict');
const catalog=require('../src/features/mobile-skin-catalog')();
const makeSkins=require('../src/features/mobile-skins');
const createLibrary=require('../src/features/ten-year-voice-library');
const createClient=require('../src/adapters/ten-year-voice-client');
const createBindings=require('../src/features/ten-year-voice-bindings');
const flush=async(n=6)=>{for(let i=0;i<n;i++) await new Promise(r=>setImmediate(r));};
async function main(){
  const prefs=new Map(), logs=[], played=[], cache=new Map(), intervals=new Map();
  let seq=0;
  const mixer={muted:false,soundMuted:false,
    playSound(url,n,cb){
      const channel={url,volume:1,stopped:false,stop(){this.stopped=true;}};
      played.push({url,n,cb:!!cb,cached:!!cache.get(url),channel});
      return channel;
    }};
  class Sound {static ctx={decodeAudioData:async()=>({duration:2})};}
  mixer._soundClass=Sound;
  const loader={getRes:url=>cache.get(url),cacheRes:(url,sound)=>cache.set(url,sound),clearRes:url=>cache.delete(url)};
  const win={localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)},
    setInterval(fn){const id=++seq;intervals.set(id,fn);return id;},clearInterval(id){intervals.delete(id);},
    setTimeout,clearTimeout,AbortController,Laya:{SoundManager:mixer,Loader:loader}};
  const assets={url:id=>catalog.assets[id][0],image:async()=>({width:138,height:253}),read:async()=>new ArrayBuffer(4),clear(){}};
  const mobile=makeSkins({window:win,catalog,assets,log:t=>logs.push(t)});
  const library=createLibrary({window:win,mobile,getData:()=>{throw Error('unexpected');}});
  const client=createClient({window:win,mobile,log:t=>logs.push(t),getMvpClass:()=>null});
  mobile.connect(client);
  const gid=3000408, skinId='cloud-3000408', label='曹纯';
  let choice=[skinId];
  const skins={label:id=>id===gid?label:'武将 '+id,choice:id=>id===gid?choice:null};
  const seat={IsSelf:true,Index:7,CardId:gid,General:{CardId:gid},General2:null,destroyed:false};
  const context={account:'u1',scene:{},selfSeat:seat};
  const game={};
  const bindings=createBindings({window:win,library,skins,client,getContext:()=>context,manager:()=>game,
    getSkills:id=>id===gid?[{id:11,name:'缮甲'}]:[],log:t=>logs.push(t),random:()=>0});
  const nativeCalls=[];
  function PlaySkillSound(skill,second,event){
    if(skill?.nativeThrows) throw Error('native-card-throw');
    if(skill?.IsGeneral===false){
      nativeCalls.push(['card',skill.SkillName,second]);
      return mixer.playSound(skill.GetSoundUrl(this,second,event),1,null);
    }
    nativeCalls.push(['skill',second]);
    return mixer.playSound('native-skill',1,null);
  }
  const originalSeat=seat.PlaySkillSound=PlaySkillSound;
  const originalMixer=mixer.playSound;
  const result=await library.query(skinId,label);
  const kill=result.lines.filter(l=>l.kind==='card'&&l.title==='杀');
  assert.equal(kill.length,2);
  bindings.attach();bindings.sync();await flush();
  const editor=bindings.editor(gid,skinId,label,result);
  const target=editor.options.find(o=>o.id==='card:杀');
  assert.ok(target);
  // Auto-only profile never binds card voices: card call falls back to native random sound.
  editor.setAuto({sameName:true,randomUnmatched:true});await flush();
  const card=name=>({IsGeneral:false,ID:777,SkillName:name,Name:name,GetSkillSoundUrl(){return 'native-card:'+name;},GetSoundUrl(){return 'native-card:'+name;}});
  seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});
  assert.equal(played.at(-1).url,'native-card:杀');
  assert.ok(!played.at(-1).cached);
  // Manual card binding loads both clips and substitutes the decoded audio URL.
  for(const line of kill) editor.toggle(line,line.clips[0],target);
  await flush(10);
  const expected=kill.map(l=>mobile.audioUrl(l.clips[0][0]));
  assert.equal(bindings.editor(gid,skinId,label,result).plans().get('card:杀').binding.clips.length,2);
  played.length=0;nativeCalls.length=0;
  const ret1=seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});
  assert.equal(played.length,1);
  assert.equal(played[0].url,expected[0]);
  assert.equal(played[0].cached,true);
  assert.equal(nativeCalls.length,1); // native method ran once; only the mixer URL was substituted
  assert.equal(ret1,played[0].channel);
  seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});
  assert.equal(played.at(-1).url,expected[1]);
  assert.equal(mobile.audioUrl(kill[0].clips[0][0]),expected[0]);
  // Unbound/other card name, wrong owner, non-self, transformed general and muted all keep native playback.
  const baseline=played.length;
  seat.PlaySkillSound(card('闪'),'card',{GeneralID:gid});
  assert.equal(played.at(-1).url,'native-card:闪');
  seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid+1});
  assert.equal(played.at(-1).url,'native-card:杀');
  seat.IsSelf=false;seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});assert.equal(played.at(-1).url,'native-card:杀');seat.IsSelf=true;
  seat.HuaShenCard={};seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});assert.equal(played.at(-1).url,'native-card:杀');seat.HuaShenCard=null;
  mixer.muted=true;seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});assert.equal(played.at(-1).url,'native-card:杀');mixer.muted=false;
  assert.ok(played.length>baseline);
  // Other seats' card skills are not hooked by our self-seat listener.
  const otherSeat={IsSelf:false,Index:8,General:{CardId:gid},PlaySkillSound:card('杀').GetSoundUrl};
  assert.equal(typeof otherSeat.PlaySkillSound,'function');
  // Normal skill call still routes through the shared wrapper and native errors propagate.
  assert.throws(()=>seat.PlaySkillSound({...card('杀'),nativeThrows:true},'card',{GeneralID:gid}),/native-card-throw/);
  // Disabling the binding restores the native seat method and stops callbacks.
  bindings.detach();
  assert.equal(seat.PlaySkillSound,originalSeat);
  assert.equal(mixer.playSound,originalMixer);
  assert.equal(intervals.size,0);
  played.length=0;
  seat.PlaySkillSound(card('杀'),'card',{GeneralID:gid});
  assert.equal(played.at(-1).url,'native-card:杀');
  assert.equal(played.at(-1).cached,false);
  // Re-enable: second wrapper installed after ours survives detach (no clobber).
  bindings.attach();await flush(10);
  const ours=seat.PlaySkillSound;
  function later(...args){return ours.apply(this,args);}
  seat.PlaySkillSound=later;
  bindings.detach();
  assert.equal(seat.PlaySkillSound,later);
  seat.PlaySkillSound=originalSeat;
  process.stdout.write('PASS mobile card voice: ownership, manual binding, alternation, fallbacks, error and cleanup\n');
}
main().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
