const assert=require('node:assert/strict');
const path=require('node:path');
const root=process.env.XC_TEN_YEAR_ROOT ? path.join(process.env.XC_TEN_YEAR_ROOT,'modules') : path.resolve(__dirname,'../src');
const build=require(path.join(root,'adapters/ol-skin-voice'));
const create=require(path.join(root,'features/ten-year-voice-bindings'));
const clientFactory=require(path.join(root,'adapters/ten-year-voice-client'));
const query=build({heromusic:[
  {CardID:'1,2',skinID:'101;102',skillID:'31,699',name:'A',resources1:'g/3skill1_1',resources2:'g/3skill1_2'},
  {CardID:1,skinID:101,key:1,resources1:'g/3dead01'},
  {CardID:1,skinID:'-1',key:1,resources1:'g/1dead01'}
]});
const skills=[{id:31,name:'A'},{id:33,name:'B'}];
assert(query(2,1,102,0,[{id:88,name:'A'}]).has('skill:88'));
assert(!query(1,1,101,0,skills).has('skill:33'));
const owner={CardId:1}, skill={ID:31,IsGeneral:true};
const cache=new Map(), mixer={_soundClass:class {static ctx={decodeAudioData:async()=>({duration:1})}},
  playSound(url){return url;}};
const native='original';
const seat={General:owner,IsSelf:true,GetGeneralBySkillIdOnlyId:()=>owner,
  PlaySkillSound(){return mixer.playSound(native,1,null);},
  PlaySkillHurtSound(){return mixer.playSound(native,1,null);},
  PlayDeadSound(){return mixer.playSound(native,1,null);}};
const win={Laya:{SoundManager:mixer,Loader:{getRes:k=>cache.get(k),cacheRes:(k,v)=>cache.set(k,v),clearRes:k=>cache.delete(k)}},
  localStorage:{getItem:()=>null},AbortController,setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},
  fetch:async()=>({ok:true,headers:{get(){}},arrayBuffer:async()=>new ArrayBuffer(1)})};
const scene={SelfSeatUi:{seat}};
let source={id:101};
const binding=create({window:win,skins:{olVoice:()=>source},client:clientFactory({window:win,log(){}}),
  getContext:()=>({scene,selfSeat:seat,account:1}),manager:()=>({SelfSeat:seat}),
  getSkills:()=>skills,getOlLines:()=>query,log(){},random:()=>0});
(async()=>{
  binding.attach();
  assert.equal(seat.PlaySkillSound(skill),native);
  await new Promise(setImmediate);
  assert.match(seat.PlaySkillSound(skill),/voice\/spell\/g\/3skill1_1.mp3$/);
  assert.match(seat.PlaySkillHurtSound(skill),/3skill1_2.mp3$/);
  assert.match(seat.PlayDeadSound(owner),/3dead01.mp3$/);
  assert.equal(seat.PlaySkillSound({...skill,ID:33}),native);
  source={id:0}; binding.sync(); await new Promise(setImmediate);
  assert.match(seat.PlayDeadSound(owner),/1dead01.mp3$/);
  binding.detach(); assert.equal(seat.PlayDeadSound(owner),native);
  assert.equal(cache.size,0);
  process.stdout.write('OL skin voice passed\n');
})();
