// V07: GameMvpWindow.showMvpEgg/playRandomSound hook, volume keys, dedupe, lifecycle and cleanup.
const assert=require('node:assert/strict');
const catalog=require('../src/features/mobile-skin-catalog')();
const makeSkins=require('../src/features/mobile-skins');
const createLibrary=require('../src/features/ten-year-voice-library');
const createClient=require('../src/adapters/ten-year-voice-client');
const createBindings=require('../src/features/ten-year-voice-bindings');
const flush=async(n=8)=>{for(let i=0;i<n;i++) await new Promise(r=>setImmediate(r));};
async function main(){
  const nativeMvp=[],played=[],logs=[],prefs=new Map(),volume=new Map(),cache=new Map(),intervals=new Map();
  let seq=0;
  class FakeMvpWindow{
    constructor(result){this.gameResult=result;this.hasEgg=false;this.egg=false;}
    showMvpEgg(gid){
      const seatId=this.gameResult?.MvpResult?.SeatID;
      nativeMvp.push(['egg',gid,seatId]);
      if(this.egg){this.hasEgg=true;nativeMvp.push(['egg-play']);}
    }
    playRandomSound(){nativeMvp.push(['random',this.gameResult?.MvpResult?.GeneralId]);}
  }
  const originalEgg=FakeMvpWindow.prototype.showMvpEgg;
  const originalRandom=FakeMvpWindow.prototype.playRandomSound;
  const playedTree=[];
  const mixer={muted:false,soundMuted:false,playSound(url,n){
    const channel={url,volume:1,stopped:false,stop(){this.stopped=true;}};
    played.push({url,n,cached:!!cache.get(url),channel});
    return channel;
  }};
  class Sound{static ctx={decodeAudioData:async()=>({duration:2})};}
  mixer._soundClass=Sound;
  const loader={getRes:url=>cache.get(url),cacheRes:(url,sound)=>cache.set(url,sound),clearRes:url=>cache.delete(url)};
  const win={localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)},
    setInterval(fn){const id=++seq;intervals.set(id,fn);return id;},clearInterval(id){intervals.delete(id);},
    setTimeout,clearTimeout,AbortController,
    Laya:{SoundManager:mixer,Loader:loader,LocalStorage:{getItem:k=>volume.has(k)?volume.get(k):null}}};
  const assets={url:id=>catalog.assets[id][0],image:async()=>({width:138,height:253}),read:async()=>new ArrayBuffer(4),clear(){}};
  const mobile=makeSkins({window:win,catalog,assets,log:t=>logs.push(t)});
  const library=createLibrary({window:win,mobile,getData:()=>{throw Error('unexpected');}});
  const missingClient=createClient({window:win,mobile,log:()=>{},getMvpClass:()=>({prototype:{}})});
  assert.equal(missingClient.watchVictory(()=>({loaded:true,audioBuffer:{}})),null);
  const client=createClient({window:win,mobile,log:t=>logs.push(t),getMvpClass:()=>FakeMvpWindow});
  mobile.connect(client);
  const gid=3001903,skinId='cloud-3001903',label='裴秀';
  let choice=[skinId];
  const skins={label:id=>id===gid?label:'武将 '+id,choice:id=>id===gid?choice:null};
  const seat={IsSelf:true,Index:7,CardId:gid,General:{CardId:gid},General2:null,destroyed:false};
  const context={account:'u1',scene:{},selfSeat:seat};
  const game={};
  const bindings=createBindings({window:win,library,skins,client,getContext:()=>context,manager:()=>game,
    getSkills:id=>id===gid?[{id:1,name:'行图'}]:[],log:t=>logs.push(t),random:()=>0});
  const result=await library.query(skinId,label);
  const vic=result.lines.find(l=>l.kind==='victory');
  assert.ok(vic);
  const victoryUrl=mobile.audioUrl(vic.clips[0][0]);
  bindings.attach();bindings.sync();await flush();
  const editor=bindings.editor(gid,skinId,label,result);
  const target=editor.options.find(o=>o.id==='victory');
  assert.ok(target);
  // Auto-only never plays victory: no manual binding means native random sound stays.
  editor.setAuto({sameName:true,randomUnmatched:true});await flush();
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}}).playRandomSound();
  assert.equal(nativeMvp.at(-1)[0],'random');
  assert.equal(played.length,0);
  editor.toggle(vic,vic.clips[0],target);await flush(12);
  assert.equal(JSON.parse(prefs.get('xcTenYearVoiceBindings.v2'))[JSON.stringify(['u1',gid,skinId])].manual.victory.clips.length,1);
  assert.notEqual(FakeMvpWindow.prototype.showMvpEgg,originalEgg);
  assert.notEqual(FakeMvpWindow.prototype.playRandomSound,originalRandom);
  volume.set('mobileMainVol','60');volume.set('mobileOtherVol','40');
  volume.set('mobileMainClose','0');volume.set('mobileOtherClose','0');
  nativeMvp.length=0;played.length=0;
  const firstResult={MvpResult:{SeatID:7,GeneralId:gid}};
  const mvp=new FakeMvpWindow(firstResult);
  mvp.showMvpEgg(gid);
  assert.deepEqual(nativeMvp,[['egg',gid,7]]);
  assert.equal(played.length,1);
  assert.equal(played[0].url,victoryUrl);
  assert.equal(played[0].cached,true);
  assert.ok(Math.abs(played[0].channel.volume-0.4)<1e-9);
  const firstChannel=played[0].channel;
  // Same result window/slot second callback must not duplicate native or our sound.
  mvp.playRandomSound();
  assert.equal(played.length,1);
  assert.deepEqual(nativeMvp,[['egg',gid,7]]);
  new FakeMvpWindow(firstResult).playRandomSound();
  assert.equal(played.length,1);
  // Direct playRandomSound path (special MVP skin/updateBg) plays once and replaces native random.
  const secondResult={MvpResult:{SeatID:7,GeneralId:gid}};
  new FakeMvpWindow(secondResult).playRandomSound();
  assert.equal(played.length,2);
  assert.equal(played[1].url,victoryUrl);
  assert.ok(!nativeMvp.some(x=>x[0]==='random'));
  // Non-self seat, other seat, other general and replay/viewer never claim the hook.
  seat.IsSelf=false;
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}}).playRandomSound();
  assert.equal(nativeMvp.at(-1)[0],'random');seat.IsSelf=true;
  new FakeMvpWindow({MvpResult:{SeatID:8,GeneralId:gid}}).playRandomSound();
  assert.equal(nativeMvp.at(-1)[0],'random');
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid+1}}).playRandomSound();
  assert.equal(nativeMvp.at(-1)[0],'random');
  game.IsViewer=true;
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}}).playRandomSound();
  assert.equal(nativeMvp.at(-1)[0],'random');game.IsViewer=false;
  // Native egg priority is preserved: original runs, sets hasEgg, victory is skipped.
  const beforeEgg=played.length;
  const eggWin=new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}});eggWin.egg=true;
  eggWin.showMvpEgg(gid);
  eggWin.playRandomSound();
  assert.ok(nativeMvp.some(x=>x[0]==='egg-play'));
  assert.equal(played.length,beforeEgg);
  assert.equal(nativeMvp.at(-1)[0],'random');
  // Volume keys: close flag or zero/muted suppresses victory and native replacement.
  volume.set('mobileMainClose','1');
  const randomCount=nativeMvp.filter(x=>x[0]==='random').length;
  const mutedWin=new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}});
  mutedWin.showMvpEgg(gid);
  mutedWin.playRandomSound();
  assert.equal(played.length,beforeEgg);
  assert.equal(nativeMvp.filter(x=>x[0]==='random').length,randomCount);
  volume.set('mobileMainClose','0');volume.set('mobileOtherClose','1');
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}}).playRandomSound();
  assert.equal(played.length,beforeEgg);
  volume.set('mobileOtherClose','0');
  mixer.soundMuted=true;
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}}).playRandomSound();
  assert.equal(played.length,beforeEgg);
  mixer.soundMuted=false;
  // Detach restores prototypes and stops active channels.
  bindings.detach();
  assert.equal(FakeMvpWindow.prototype.showMvpEgg,originalEgg);
  assert.equal(FakeMvpWindow.prototype.playRandomSound,originalRandom);
  assert.equal(firstChannel.stopped,true);
  nativeMvp.length=0;
  new FakeMvpWindow({MvpResult:{SeatID:7,GeneralId:gid}}).playRandomSound();
  assert.equal(nativeMvp.at(-1)[0],'random');
  // Pending victory load is aborted on detach and never writes after release.
  let pendingResolve, pendingSignals=[];
  const originalRead=assets.read;
  assets.read=(index,signal)=>new Promise(resolve=>{pendingSignals.push(signal);pendingResolve=resolve;});
  bindings.attach();bindings.sync();await flush(6);
  assert.ok(pendingSignals.length>0);
  bindings.detach();
  assert.ok(pendingSignals.every(signal=>signal.aborted));
  pendingResolve(new ArrayBuffer(4));await flush();
  assets.read=originalRead;
  assert.equal(FakeMvpWindow.prototype.playRandomSound,originalRandom);
  // A later wrapper survives our hook release.
  bindings.attach();await flush(8);
  const ours=FakeMvpWindow.prototype.playRandomSound;
  function later(...args){return ours.apply(this,args);}
  FakeMvpWindow.prototype.playRandomSound=later;
  bindings.detach();
  assert.equal(FakeMvpWindow.prototype.playRandomSound,later);
  FakeMvpWindow.prototype.playRandomSound=originalRandom;
  process.stdout.write('PASS mobile victory voice: hook priority, dedupe, volume keys, fallbacks, abort and cleanup\n');
}
main().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
