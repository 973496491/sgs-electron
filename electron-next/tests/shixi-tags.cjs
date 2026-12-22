// Native ShiXi/flower methods + real host factory/wiring. Other client services are isolated.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const source=fs.readFileSync(process.argv.includes('--source')?process.argv[process.argv.indexOf('--source')+1]:path.join(__dirname,'../resources/daxiaochao.user.js'),'utf8').replace(/\r\n/g,'\n');
const evidence=require('./fixtures/shixi-native-20261213.json');
const createClient=require('../src/adapters/shixi-client'),createTags=require('../src/features/shixi-tags');
const nativeTags=require('./fixtures/card-marks-native-20261110.json');
let passed=0;function check(name,fn){fn();passed++;process.stdout.write('PASS '+name+'\n');}
const names=Object.fromEntries(evidence.config.names.map(r=>[r.a,{name:r.c}]));
const nativeContext={aai:{IsPokerDDZ:false},KOt:{ROGUE_CARD_NAME:'【{0}】'},lt:{F:(s,n)=>s.replace('{0}',n)},AK:{I:()=>({GetSkillInfoById:id=>names[id]})},Laya:{superGetter:()=>''},YGt:{ACTIVE:1},QGt:{JINNANG:2},abi:class{Clear(){}}};
nativeContext.KOt.Card_Flower_Name_Array=['','红桃','方块','黑桃','梅花'];
nativeContext.Kei=vm.runInNewContext('(class {SetSkillUseCntInRound(){} SetSkillUseCountInGame(){} cleanSeatState(){} RemoveReactiveListener(){} '+['baseUpdate','baseClear','baseClearData','baseRemark','retain'].map(k=>evidence.methods[k].source).join('\n')+'})',{console:{debug(){}},_5i:{I:()=>({IsNewPlotSpell:()=>false})}});
const ZF=vm.runInNewContext('('+evidence.methods.flower.source+')',nativeContext);nativeContext.ZF=ZF;
const Skill=vm.runInNewContext('('+evidence.methods.ShiXi.source+')',nativeContext);
class Ui {constructor(card){this.Card=card;this.tempCardTag=[];this.children=[];this.height=130;}getCardTagBtn(){return {height:20,labelSize:14,sizeGrid:'10,10,10,10',background:{height:20,width:48},get labelWidth(){return (this.label||'').length*this.labelSize},size(w,h){this.width=this.background.width=w;this.height=this.background.height=h},destroy(){this.destroyed=true}}}addDrawChild(n){this.children.push(n)}removeDrawChild(n){this.children.splice(this.children.indexOf(n),1);n.destroy()} Clear(){this.tempCardTag=[];this.UpdateTag();for(const n of this.children)n.visible=false;return 'clear'}clear(){return this.Clear()}destroy(){this.Clear();this.destroyed=true}Draw(card){this.Card=card;this.UpdateTag();return 'draw'}}
for(const [k,v]of Object.entries(nativeTags.methods))Ui.prototype[k]=vm.runInNewContext('({'+v+'})')[k];
const makeCard=(id,flower,type=1)=>({CardId:id,CardFlower:flower,FlowerOnSeat:flower===3?1:3,CardBaseType:type,IsInHand:true,TagArr1:['百出','炁'],AddCardTag(text){if(!this.TagArr1.includes(text))this.TagArr1.push(text);this.TagArr1.sort((a,b)=>a.localeCompare(b,'zh'))}});
let enabled=true,match=true,scene,context,skill,seat,uis,container;
const jobs=new Map(),logs=[];
function fresh(){skill=new Skill();uis=[1,2,3,4].map((f,i)=>new Ui(makeCard(i+1,f,i%3+1)));seat={IsSelf:true,HandCards:uis.map(u=>u.Card),EquipCards:[],GetGeneralSkill:()=>skill,SetSkillUseCntInRound(){},SetSkillUseCountInGame(){},seatStateDic:{forEach(){}},SetCardUIRemark(card){card.TagArr1.splice(0);card.AddCardTag('炁');return 'remark'},event(){return 'event'},HasSkill:id=>id===3872};skill.Seat=seat;skill.SkillId=3872;container={cardUis:uis,PrivateUpdateCardUis(){for(const u of uis){seat.SetCardUIRemark(u.Card);u.UpdateTag()}return 'refresh'},skillOrStateDataChange(){return this.PrivateUpdateCardUis()}};scene={SelfSeatUi:{Seat:seat,cardContainer:container}};context={SelfSeat:seat,LastGameID:1};}
fresh();
const facade={get gamescene(){return scene},class:name=>name==='GameContext'?context:name==='ShiXi'?Skill:null};
const client=createClient({getLaya:()=>facade,isEnabled:()=>enabled,getSkillInfo:id=>names[id],isMatchActive:()=>match});
let feature;
const table=require('../../doc/彩虹表.js').tables._0x3812.all;
const scope={createShiXiTags:createTags,createShiXiClient:createClient,laya:facade,globalConfig:{get cardLabelSwitch(){return enabled}},get game(){return {isGameStart:match,isPassed:false,spellSpace:{}}},window:{XC:{isDebug:true,initMap:{spellDict:names}}},timer:{delay(k,fn){jobs.set(k,fn)},clear(k){jobs.delete(k)}},appendLocalSkinDebugLine:(...a)=>logs.push(a),_0x47c207:k=>table[k],cardMarkStack:{start(){}},room:{getSeat:()=>({seat}),myID:1},_0x1e5192:{}};
scope.room[table[611]]=()=>({[table[447]]:seat});
const host=source.slice(source.indexOf('  const shiXiTags ='),source.indexOf('  const _0x287c73 ='));
vm.runInNewContext(host+'\nthis.feature=shiXiTags;\n'+source.slice(source.indexOf('  function AddShunJiCardTags()'),source.indexOf('  // Display-only extension:')),scope);
feature=scope.feature;
function drain(){let n=0;while(jobs.size){const [k,fn]=[...jobs][0];jobs.delete(k);fn();assert(++n<100)}}
function update(data,removed=false){const msg={IsSpell:true,DataID:3872,Datas:[0,0,...data]};skill.UpdateRoleDataResponse(msg,seat,removed);drain();}
const tags=ui=>ui.Card.TagArr1.filter(t=>t.startsWith('[拾昔]'));
check('T01 fixture hash/config and native suit enums',()=>{assert.equal(evidence.sha256,'2f07f98afe79ad6a1b41bf73ae2ab40ecfa0591733b1ef47e5f08d0ed5938b65');assert.equal(evidence.config.character.a,751);assert.equal(evidence.config.spell.a,3872);assert.deepEqual([ZF.Heart,ZF.Diamond,ZF.Spade,ZF.Club],[1,2,3,4]);assert.equal(skill.RetainRoleDataExLastParams,true);});
check('real host AddShunJi starts empty with no records and no selection',()=>{scope.AddShunJiCardTags();assert(uis.every(ui=>!tags(ui).length));assert.equal(client.read().skill,skill)});
check('attachment after native zero cannot revive a previously retained Map',()=>{feature.dispose();skill.flowerSkillMap.set(3,4);skill.roleDataResponseDatas=[0,0,0];scope.AddShunJiCardTags();assert.equal(client.read().reason,'no-record');assert(!tags(uis[2]).length);skill.roleDataResponseDatas=null;skill.flowerSkillMap.clear()});
check('native first record completes before merged refresh; no next interaction needed',()=>{const msg={IsSpell:true,DataID:3872,Datas:[0,0,1,3,4]};skill.UpdateRoleDataResponse(msg,seat);assert.equal(skill.flowerSkillMap.get(3),4);assert(jobs.size===1);assert.equal(tags(uis[2]).length,0);drain();assert.deepEqual(tags(uis[2]),['[拾昔]顺手']);assert.equal(tags(uis[0]).length,0)});
check('actual native dispatcher gets seat instance, retains final pair and refreshes afterward',()=>{const dispatch=vm.runInNewContext('({'+evidence.methods.dispatch.source+'}).ServerProxy_GsCUpdateRoleDataExNtf',{uF:{}});const data=[0,0,1,3,4];dispatch.call({GetSeat:()=>seat},{Protocol:{IsSpell:true,DataID:3872,SeatID:1,Datas:data}});assert.deepEqual(data,[0,0,1,3,4]);assert.equal(skill.flowerSkillMap.get(3),4);assert.equal(jobs.size,1);drain();assert.equal(tags(uis[2])[0],'[拾昔]顺手')});
check('native description and hand plus equipment count describe records without single-card conversion',()=>{seat.EquipCards=[makeCard(400,3,3)];assert.equal(skill.GetFlowerCardCount(3),2);assert(skill.Describe.includes('顺手牵羊'));seat.EquipCards=[]});
check('four suits and same trick on two suits use CardFlower, not FlowerOnSeat',()=>{update([4,1,5,2,6,3,4,4,4]);assert.deepEqual(uis.map(ui=>tags(ui)[0]),['[拾昔]过河','[拾昔]五谷','[拾昔]顺手','[拾昔]顺手'])});
check('record display ignores Activated, turn and playable target conditions',()=>{Object.defineProperty(skill,'Activated',{get(){throw Error('must not query Activated')}});scope.AddShunJiCardTags();assert.equal(tags(uis[2])[0],'[拾昔]顺手')});
check('native remark/refresh return and other producers survive',()=>{assert.equal(container.PrivateUpdateCardUis(),'refresh');drain();assert(uis.every(u=>u.Card.TagArr1.includes('炁')&&tags(u).length===1))});
check('native zero retains Map but display gate clears until next positive record',()=>{const map=skill.flowerSkillMap;update([0]);assert.equal(map.size,4);assert(uis.every(u=>tags(u).length===0));feature.start();assert(uis.every(u=>tags(u).length===0));update([1,3,4]);assert.equal(tags(uis[2]).length,1)});
check('removal notification invalidates even if native writes a positive record',()=>{update([1,3,4],true);assert.equal(skill.flowerSkillMap.size,1);assert(!tags(uis[2]).length);update([1,3,4])});
check('toggle clears immediately and restores from current Map, no Map writes',()=>{const map=skill.flowerSkillMap;enabled=false;feature.start();assert(!tags(uis[2]).length);enabled=true;feature.start();assert.equal(tags(uis[2]).length,1);assert.equal(map,skill.flowerSkillMap)});
check('moving out clears owned model only and newly drawn same suit tags',()=>{const old=uis.pop();container.cardUis=uis;seat.HandCards=uis.map(u=>u.Card);feature.start();assert.equal(tags(old).length,0);const ui=new Ui(makeCard(20,3,3));uis.push(ui);seat.HandCards.push(ui.Card);container.PrivateUpdateCardUis();drain();assert.equal(tags(ui)[0],'[拾昔]顺手')});
check('UI reuse cleans old card and only current physical hand receives tags',()=>{const ui=uis.at(-1),old=ui.Card,next=makeCard(30,1);seat.HandCards.splice(seat.HandCards.indexOf(old),1,next);assert.equal(ui.Draw(next),'draw');assert.equal(old.TagArr1.some(t=>t.startsWith('[拾昔]')),false);assert.equal(tags(ui).length,0);next.CardFlower=3;ui.UpdateTag();assert.equal(tags(ui).length,1);assert.equal(ui.clear(),'clear');assert.equal(tags(ui).length,0);ui.UpdateTag();assert.equal(tags(ui).length,1)});
check('virtual/unknown/not-in-hand and other windows/players are excluded',()=>{const ui=uis.at(-1);for(const key of ['IsVirtualCard','IsEmpty']){ui.Card[key]=true;ui.UpdateTag();assert.equal(tags(ui).length,0);ui.Card[key]=false}ui.Card.IsInHand=false;ui.UpdateTag();assert.equal(tags(ui).length,0);ui.Card.IsInHand=true;const alien=new Ui(makeCard(80,3));alien.UpdateTag();assert.equal(tags(alien).length,0)});
check('invalid suits/IDs and missing config skipped; bounded late config recovery',()=>{update([4,0,4,5,4,3,-1,2,99999]);assert(uis.every(ui=>!tags(ui).length));names[99999]={name:'测试迟到牌名'};feature.request();drain();assert.equal(tags(uis[1])[0],'[拾昔]测试迟到牌名');delete names[99999];update([1,3,4])});
check('late config resolves on bounded task without manual refresh',()=>{const original=names[4];delete names[4];skill.UpdateRoleDataResponse({IsSpell:true,DataID:3872,Datas:[0,0,1,3,4]},seat);const fn=[...jobs.values()][0];jobs.clear();fn();assert(!tags(uis[2]).length);assert(jobs.size);names[4]=original;drain();assert.equal(tags(uis[2]).length,1)});
check('coalesces repeated requests and stale callbacks cannot write new scene',()=>{feature.request();feature.request();assert.equal(jobs.size,1);const stale=[...jobs.values()][0];jobs.clear();fresh();skill.flowerSkillMap.set(3,4);stale();assert.equal(tags(uis[2]).length,0);drain();assert.equal(tags(uis[2]).length,1)});
check('spectator/replay/poker/end gates clear and return restores',()=>{for(const key of ['IsViewer','IsMatchOB','IsPokerDDZ']){context[key]=true;feature.start();assert(uis.every(u=>!tags(u).length));context[key]=false;feature.start();assert.equal(tags(uis[2]).length,1)}context.IsViewerOrReplay=()=>true;feature.start();assert(!tags(uis[2]).length);delete context.IsViewerOrReplay;match=false;feature.start();assert(!tags(uis[2]).length);match=true;feature.start()});
check('skill removal/replacement and reconnect suppress reused Map until native update',()=>{const old=skill;skill=null;feature.start();assert(uis.every(ui=>!tags(ui).length));skill=old;feature.start();seat.event('RECONNECT_CLEAR');drain();assert(!tags(uis[2]).length);update([1,3,4])});
check('game identity change with reused instance never revives prior records',()=>{context.LastGameID++;feature.start();assert(uis.every(ui=>!tags(ui).length));update([1,3,4]);assert.equal(tags(uis[2]).length,1)});
check('new game native update arriving before refresh wins over invalidation',()=>{context.LastGameID++;skill.UpdateRoleDataResponse({IsSpell:true,DataID:3872,Datas:[0,0,1,3,4]},seat);drain();assert.equal(tags(uis[2]).length,1)});
check('Clear native base does not clear Map, but owned display stays cleared',()=>{skill.Clear();drain();assert(skill.flowerSkillMap.size);assert(!tags(uis[2]).length);update([1,3,4])});
check('dispose cancels old callbacks, later wrapper is preserved and remains functional',()=>{feature.request();const stale=[...jobs.values()][0],inner=Ui.prototype.UpdateTag;let laterCalls=0;Ui.prototype.UpdateTag=function(){laterCalls++;return inner.apply(this,arguments)};const later=Ui.prototype.UpdateTag;feature.dispose();assert.equal(Ui.prototype.UpdateTag,later);stale();assert.equal(jobs.size,0);assert(!tags(uis[2]).length);feature.start();assert(!tags(uis[2]).length);update([1,3,4]);assert.equal(tags(uis[2]).length,1);assert(laterCalls>0);feature.dispose()});
check('native exceptions keep identity and diagnostics use explicit debug channel',()=>{const error=new Error('native');const old=container.PrivateUpdateCardUis;container.PrivateUpdateCardUis=()=>{throw error};feature.start();assert.throws(()=>container.PrivateUpdateCardUis(),e=>e===error);feature.dispose();container.PrivateUpdateCardUis=old;assert(logs.length>0);assert(logs.every(([text,force,type])=>text.startsWith('[拾昔标记] ')&&force===false&&type==='debug'))});
const createStack=vm.runInNewContext('('+source.slice(source.indexOf('  function createCardMarkStack('),source.indexOf('  const cardMarkStack =')).trim()+')');
check('real stack/native slots/all modes/font sizing integrate without duplicate labels',()=>{fresh();feature.start();update([1,3,4]);const ui=uis[2];ui.Card.TagArr1=['其他甲','其他乙',...tags(ui)];const nativeLabel=ui.Card.TagArr1.slice(0,2);ui.UpdateTag();assert.deepEqual([ui.cardTagBtn.label,ui.cardTagBtn2.label],nativeLabel);const stack=createStack({window:{},document:{},storage:{getItem:()=>null,setItem(){}},getClass:()=>Ui,listUis:()=>uis,placeControl(){},log(){}});stack.setEnabled(true);assert.equal(ui.children.filter(n=>n.visible&&n.label==='[拾昔]顺手').length,1);stack.setFontSize(8);assert(ui.children.filter(n=>n.visible).every(n=>n.labelSize===8));stack.setEnabled(false);assert.deepEqual([ui.cardTagBtn.label,ui.cardTagBtn2.label],nativeLabel);stack.dispose();feature.dispose()});
check('host lifecycle, setting, assembly and release mapping contain actual sources',()=>{assert(source.includes("i === 'cardLabelSwitch' && shiXiTags.start()"));assert(source.includes('function addFrame()'));assert(source.includes('shiXiTags.dispose();\n    cardMarkStack.dispose()'));const map=require('../release-files.json');for(const file of ['src/adapters/shixi-client.js','src/features/shixi-tags.js'])assert(map.files.some(e=>e.source==='electron-next/'+file));assert.equal(require('../scripts/build-userscript-modules.cjs').assemble(source),source)});
check('red hearts keep 无中生有 beside 坚白 after immediate native recomputation and hand UI replacement', () => {
  fresh();
  const heart = new Ui(makeCard(11, 1, 3));
  uis.push(heart);
  seat.HandCards.push(heart.Card);
  seat.GetHandCard = id => seat.HandCards.find(card => card.CardId === id);
  uis[0].Card = { ...uis[0].Card };
  uis[0].tempCardTag = ['坚白'];
  scope.window.GameContext = context;
  const resolve = facade.class;
  facade.class = name => name === 'GameContext' ? { SelfSeat: {} } : resolve(name);
  feature.start();
  update([1, 1, 7]);
  scene.SelfSeatUi.cardContainer = container = { cardUis: uis, Seat: seat };
  feature.start();
  for (const ui of uis) {
    seat.SetCardUIRemark(ui.Card);
    assert.deepEqual(tags(ui), ui.Card.CardFlower === 1 ? ['[拾昔]无中'] : []);
  }
  assert.deepEqual(uis[0].tempCardTag, ['坚白']);
  feature.dispose();
  facade.class = resolve;
  delete scope.window.GameContext;
});
check('late diagnostic reads current hand without replaying logs and record event wakes stopped feature', () => {
  fresh();
  const listeners = new Set(), output = [];
  const events = {
    addEventListener(name, fn) { assert.equal(name, 'xc:shixi-diagnose'); listeners.add(fn); },
    removeEventListener(name, fn) { listeners.delete(fn); }
  };
  let debug = false;
  const feature = createTags({
    client: createClient({getLaya: () => ({scene, gamescene: null, class: facade.class}),
      isEnabled: () => true, getSkillInfo: id => names[id]}),
    schedule: fn => jobs.set('wake', fn), cancel: () => jobs.delete('wake'), events,
    isDebugEnabled: () => debug, log: line => output.push(line)
  });
  feature.mount(); feature.mount();
  assert.equal(listeners.size, 1);
  feature.start(); feature.stop();
  skill.flowerSkillMap.set(1, 7);
  skill.roleDataResponseDatas = [0, 0, 1, 1, 7];
  feature.wake('GsCUpdateRoleDataExNtf');
  drain();
  assert.equal(output.length, 0);
  debug = true;
  const detail = {};
  for (const inspect of listeners) inspect({detail});
  const status = JSON.parse(detail.result);
  assert.equal(status.状态, 'ready');
  assert.equal(status.写入, 1);
  assert.equal(output.length, 0);
  feature.dispose();
  assert.equal(listeners.size, 0);
});
// Observed on TableGameScene: live self seat, skill and three hand UIs, no exported GameContext.
check('no GameContext: native manager routes the real record to both hearts and debug window', () => {
  fresh();
  const methods = evidence.methods;
  const manager = vm.runInNewContext('new (class {' +
    ['managerGetSeat','managerSelf','managerOver'].map(k => methods[k].source).join('\n') + '})()');
  Object.assign(manager, {seats: {2:seat}, selfSeatIndex:2, isGameOver:false});
  container = Object.assign(vm.runInNewContext('({' + methods.containerSeat.source + '})'), container, {seat});
  uis.pop();
  uis[2].Card.CardFlower = 1;
  uis[0].tempCardTag = ['坚白'];
  seat.HandCards = seat.handCards = uis.map(ui => ui.Card);
  seat.GetHandCard = vm.runInNewContext('({' + methods.handById.source + '}).GetHandCard');
  scene = {SceneName:'TableGameScene', Manager:manager, SelfSeatUi:{seat, cardContainer:container},
    addGameToolBar(){this.gameToolbar={}}, addReplayBar(){this.replayBar={}}};
  const tool = vm.runInNewContext('({' + methods.toolbarOrReplay.source + '}).addGameToolOrReplay',
    {jri:{I:()=>({IsReplaying:false})}});
  tool.call(scene);
  const getClass = facade.class;
  facade.class = () => { throw new ReferenceError('Laya is not defined'); };
  const listeners = new Set();
  scope.window.addEventListener = (name, fn) => listeners.add(fn);
  scope.window.removeEventListener = (name, fn) => listeners.delete(fn);
  scope.cardMarkStack.hasVisibleSkillLabel = (ui, text) => ui.cardTagBtn?.visible && ui.cardTagBtn.label === text;
  feature.mount();
  feature.start('seat-ready');
  const before = logs.length;
  update([1,1,7]);
  const detail = {};
  for (const inspect of listeners) inspect({detail});
  const snapshot = JSON.parse(detail.result);
  assert.equal(snapshot.状态, 'ready', detail.result);
  assert.deepEqual(uis.map(tags), [['[拾昔]无中'],[],['[拾昔]无中']]);
  assert.equal(snapshot.上下文来源, 'scene.Manager');
  assert.equal(snapshot.可见标签节点, 2);
  assert.deepEqual(uis[0].tempCardTag, ['坚白']);
  assert(logs.slice(before).some(([line,force,channel])=>line.includes('记录更新') && !force && channel==='debug'));
  for (const [target, key, value] of [[scene.SelfSeatUi,'viewer',{}],[scene,'replayBar',{}],
    [scene,'gameToolbar',null],[manager,'selfSeatIndex',4],[container,'seat',{}],
    [scene,'SceneName','DouDiZhuGameScene'],[uis[0],'isPokerCardFace',true]]) {
    const saved = target[key];
    target[key] = value;
    feature.start();
    assert(!uis.some(ui=>tags(ui).length), key);
    target[key] = saved;
    feature.start();
    assert.equal(tags(uis[0]).length, 1, key);
  }
  for (const excluded of [{SelfSeat:seat,IsViewer:true}, {IsViewer:true}, {SelfSeat:{}}]) {
    facade.class = name => name === 'GameContext' ? excluded : null;
    feature.start();
    assert(!uis.some(ui=>tags(ui).length));
  }
  feature.dispose();
  facade.class = getClass;
});
check('effect 8 after invalidation restores both records on all three matching cards', () => {
  fresh();
  const dispatch = vm.runInNewContext('({' + evidence.methods.dispatch.source +
    '}).ServerProxy_GsCUpdateRoleDataExNtf', {uF:evidence.roleEffectIds});
  const effect = (type, ...data) => {
    dispatch.call({GetSeat: () => seat}, {Protocol: {
      IsSpell:false, DataID:type, SeatID:2, Datas:[3872,2,...data]
    }});
    drain();
  };
  uis.pop();
  uis[2].Card.CardFlower = 2;
  seat.HandCards = uis.map(ui=>ui.Card);
  uis[0].tempCardTag = ['坚白'];
  const resolve = facade.class;
  facade.class = () => null;
  scene.Manager = {SelfSeat:seat, IsGameOver:false};
  scene.SceneName = 'TableGameScene';
  scene.gameToolbar = {};
  container.Seat = seat;
  feature.mount();
  feature.start();
  seat.event('RECONNECT_CLEAR');
  drain();
  effect(8, 2,1,7,2,4);
  assert.deepEqual(Array.from(skill.flowerSkillMap, ([suit,id]) => [suit,id]), [[1,7],[2,4]]);
  assert.equal(client.read().reason, 'ready');
  assert.equal(uis.filter(ui => client.label(client.read(),ui).text).length,3);
  const expected = [['[拾昔]无中'],['[拾昔]顺手'],['[拾昔]顺手']];
  assert.deepEqual(uis.map(tags), expected);
  assert.deepEqual(uis[0].tempCardTag, ['坚白']);
  effect(9, 2,1,7,2,4);
  assert(uis.every(ui=>!tags(ui).length));
  effect(8, 2,1,7,2,4);
  assert.deepEqual(uis.map(tags), expected);
  effect(8, 0);
  assert(uis.every(ui=>!tags(ui).length));
  effect(8, 2,1,7,2,4);
  assert.deepEqual(uis.map(tags), expected);
  feature.dispose();
  facade.class = resolve;
});
check('fresh native response missed by the hook replaces a blocked snapshot, not a stale one', () => {
  fresh();
  feature.start();
  update([1,1,7]);
  seat.event('RECONNECT_CLEAR');
  drain();
  feature.start();
  assert(!tags(uis[0]).length);
  Skill.prototype.UpdateRoleDataResponse.call(skill, {DataID:8, IsSpell:false, Datas:[3872,2,1,1,7]}, seat);
  feature.start();
  assert.deepEqual(tags(uis[0]), ['[拾昔]无中']);
  feature.dispose();
});
check('temporary loss of the scene must not block a live record, or revive it after a reset', () => {
  fresh();
  feature.start();
  update([2,1,7,2,4]);
  const sameScene = scene;
  scene = null;
  feature.start();
  assert(!uis.some(ui=>tags(ui).length));
  scene = sameScene;
  feature.start();
  assert.deepEqual(tags(uis[0]), ['[拾昔]无中']);
  assert.deepEqual(tags(uis[1]), ['[拾昔]顺手']);
  scene = null;
  feature.start();
  feature.stop();
  scene = sameScene;
  feature.start();
  assert(!uis.some(ui=>tags(ui).length));
  feature.dispose();
});
// Run the actual end/ready/start methods. ready calls end(true) during a live native scene.
function desktopMatch() {
  fresh();
  uis.push(new Ui(makeCard(5, 4)));
  [3,4,1,4,3].forEach((suit, index) => { uis[index].Card.CardFlower = suit; });
  seat.HandCards = uis.map(ui=>ui.Card);
  container.Seat = seat;
  Object.assign(scene, {SceneName:'TableGameScene', gameToolbar:{}, Manager:{
    SelfSeat:seat, gameStartPlay:true, IsGameOver:false
  }});
  const noop = () => {}, listeners = new Set();
  const decoder = require('../../doc/彩虹表.js').tables._0x3911.all;
  const stubs = {
    ...scope, _0x4efae6: key => decoder[key], _0x3cdad4:{}, _0x20d6a4:{cardIDsOrder:[]},
    window:{XC:{isDebug:true,initMap:{spellDict:names}},
      addEventListener:(name,fn)=>listeners.add(fn), removeEventListener:(name,fn)=>listeners.delete(fn)},
    room:{size:2,seatIDs:[2,4],reset:noop}, game:undefined,
    laya:{get gamescene(){return scene},class:()=>null,reset:noop,init:noop,ged:{CloseWindow:noop}},
    timer:{delay(k,fn){if(k==='shixiCardTags')jobs.set(k,fn)},clear:k=>jobs.delete(k)},
    handCards:{setMatchActive:noop},xinYouCardTags:{reset:noop},selfGeneralNameVertical:{reset:noop,request:noop},
    shaCountDisplay:{start:noop,stop:noop},linkedWuxie:{start:noop,stop:noop},
    cardEffectsFeature:null,aliveCountrySummary:{start:noop,stop:noop},
    closeAutoShouQiDialog:noop,UI:{},getSeatUIs:noop,clearAdvancedFeatureTrial:noop,
    document:{querySelectorAll:()=>[]},_0x30ee40:noop,getseven:noop,retry:noop,
    cancelEightPveFigureOut:noop,peiXiuAssist:{resume:noop},resetAdvancedFeatureTrial:noop,
    logLightRoomContext:noop,scheduleEightPveFigureOut:noop,Qcard:{init:noop},Zone:{init:noop,draw:noop},
    clearSWJGSeatOrder:noop,domInit:noop,globalState:{},recGameRecord:noop,scheduleAutoShouQiFallback:noop,
    logEightIdentity:noop,autoTasks:{beginMatch:noop},resetOrderContainer:noop,hideOrderContainer:noop
  };
  const methods = source.slice(source.indexOf('        end(n) {'),source.indexOf('        enter(n, t, e) {'));
  vm.runInNewContext(host + '\nthis.feature=shiXiTags; game={isGameStart:true,isPassed:false,spellSpace:{},' + methods + '}',stubs);
  return { ...stubs, inspect() {
    const detail = {};
    for(const listener of listeners) listener({detail});
    return JSON.parse(detail.result);
  }};
}
check('live 5-card snapshot survives real game.ready -> end(true) -> game.start', () => {
  const h = desktopMatch();
  h.feature.start();
  update([2,1,7,2,4]);
  assert.equal(h.inspect().写入,1);
  h.feature.request();
  const stale = jobs.get('shixiCardTags');
  h.game.end(true); // ServerProxy_StartGame also resets the host before game.ready
  assert.equal(tags(uis[2]).length,0);
  h.game.ready([1,2,3,4,5]);
  stale();
  h.game.start();
  drain();
  const state=h.inspect();
  assert.equal(state.匹配,1);
  assert.equal(state.写入,1,JSON.stringify(state));
  assert.equal(state.可见标签节点,1);
  assert.deepEqual(tags(uis[2]),['[拾昔]无中']);
  h.game.end(false);
  assert.equal(tags(uis[2]).length,0);
  h.game.ready([1,2,3,4,5]);
  h.game.start();
  drain();
  assert.equal(h.inspect().写入,0,'a real exit must suppress unchanged old records');
  h.feature.dispose();
});
check('real exit blocks retained Map only, later native Map changes work without public response data', () => {
  const h = desktopMatch();
  h.feature.start();
  skill.flowerSkillMap.set(1,4);
  h.game.end(false);
  h.game.ready([1,2,3,4,5]);
  h.game.start();
  drain();
  assert.equal(h.inspect().写入,0);
  skill.flowerSkillMap.set(1,7);
  skill.flowerSkillMap.set(2,4);
  h.feature.start();
  assert.equal(h.inspect().写入,1);
  assert.deepEqual(tags(uis[2]),['[拾昔]无中']);
  h.feature.dispose();
});
check('host reset never clears explicit removal, even when followed by a real exit', () => {
  const h = desktopMatch();
  h.feature.start();
  update([1,1,7],true);
  h.game.end(false);
  h.game.ready([1,2,3,4,5]);
  h.game.start();
  skill.flowerSkillMap.set(1,4);
  h.feature.start();
  assert.equal(h.inspect().失效原因,'移除');
  assert.equal(h.inspect().写入,0);
  update([1,1,4]);
  assert.deepEqual(tags(uis[2]),['[拾昔]顺手']);
  h.feature.dispose();
});
check('opening reset on an empty skill cannot block later records without a public snapshot', () => {
  const h = desktopMatch();
  h.feature.start();
  h.game.ready([1,2,3,4,5]);
  h.game.start();
  skill.flowerSkillMap.set(1,7);
  skill.flowerSkillMap.set(2,4);
  container.PrivateUpdateCardUis();
  drain();
  assert.equal(h.inspect().记录失效,false);
  assert.deepEqual(tags(uis[2]),['[拾昔]无中']);
  h.feature.dispose();
});
check('only four-character names shorten and neither side of [拾昔] has padding', () => {
  fresh();
  feature.start();
  for (const [name, expected] of [['无中生有','无中'],['决斗','决斗'],['三字牌','三字牌'],['五字锦囊名','五字锦囊名']]) {
    names[90000] = {name};
    update([1,1,90000]);
    assert.deepEqual(tags(uis[0]), ['[拾昔]' + expected]);
    assert.equal(names[90000].name, name);
    assert(skill.Describe.includes(name));
  }
  delete names[90000];
  feature.dispose();
});
process.stdout.write(passed+' ShiXi checks passed\n');
