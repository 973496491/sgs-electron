'use strict';
const assert=require('node:assert/strict');
const root=process.env.XC_GRANT_MODULES || '../src';
const mixer={playSound:url=>url}, cache=new Map();
const window={Laya:{SoundManager:mixer,Loader:{cacheRes:(k,v)=>cache.set(k,v),clearRes:k=>cache.delete(k),getRes:k=>cache.get(k)}},
  setInterval:()=>1,clearInterval(){},setTimeout,clearTimeout,AbortController,localStorage:{getItem:()=>null}};
const client=require(root+'/adapters/ten-year-voice-client')({window,log(){}});
function seat(Index,CardId){
  return {Index,IsSelf:!Index,General:{CardId},IsFaceUp:i=>!i,SkillsOnSeat:[],
    AddSkill(g,n,ids,f,from){for(const ID of ids)this.SkillsOnSeat.push({ID,FromSkillId:from,IsGeneral:true,Seat:this})},
    GetGeneralSkill(id){return this.SkillsOnSeat.find(s=>s.ID===id)},
    PlaySkillSound(){return mixer.playSound('native',1)}};
}
const self=seat(0,427),other=seat(1,698),receiver=seat(2,1);
const scene={SelfSeatUi:{seat:self},seatContainer:{seatUIs:[self,other,receiver].map(seat=>({seat}))}};
const game={SelfSeat:self},ctx={selfSeat:self,scene,account:1};
const skills={427:[889,890],698:[3677,3679,3680],1:[]};
const list=id=>skills[id].map(id=>({id,name:String(id),derived:id>3677}));
const bindings=require(root+'/features/ten-year-voice-bindings')({
  window,getContext:()=>ctx,manager:()=>game,log(){},getSkills:list,
  skins:{voiceSource:id=>id===427?{key:'427',label:'x'}:null},
  library:{query:async key=>({lines:list(key).map(t=>({skill:t.id,title:t.name,clips:[['local'+t.id]]}))})},
  client:{...client,load:async url=>({url,loaded:true,audioBuffer:{}})}
});
const target={key:'1:0',scene,self,seat:other,general:other.General,id:698};
bindings.others.connect({matches:(a,b)=>a===b,current:()=>true,voiceSource:()=>({key:'698',label:'x'})});
const original=receiver.PlaySkillSound;
bindings.attach();
bindings.others.refresh([target]);
setImmediate(()=>{
  receiver.AddSkill(0,1,[889],[],0);
  const play=id=>receiver.PlaySkillSound(receiver.GetGeneralSkill(id));
  assert.equal(play(889),'local889');
  scene.seatContainer.seatUIs.push({seat:seat(3,427)});
  assert.equal(play(889),'native');
  receiver.SkillsOnSeat=[];
  game.LastUseSpellMsg={SeatID:0,SpellID:890,GeneralID:427,DestSeatIDs:[2]};
  receiver.AddSkill(0,1,[889],[],890);
  assert.equal(play(889),'local889');
  receiver.AddSkill(0,2,[3679,3680],[],3677);
  for(const id of [3679,3680])assert.equal(play(id),'local'+id);
  const stale=receiver.GetGeneralSkill(889);
  receiver.SkillsOnSeat.shift();
  assert.equal(receiver.PlaySkillSound(stale),'native');
  bindings.others.refresh([]);
  assert.equal(play(3679),'native');
  bindings.detach();
  assert.equal(receiver.PlaySkillSound,original);
  process.stdout.write('PASS granted voices\n');
});
