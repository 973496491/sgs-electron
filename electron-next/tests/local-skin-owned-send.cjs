// Real inventory/native request methods + current ownership bridge and scene-selection state.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const { harness } = require('./native-skin-tabs.cjs');
const liveRoot = process.env.XC_TEN_YEAR_ROOT;
const source = fs.readFileSync(process.argv[2] || (liveRoot ? path.join(liveRoot,'三国杀打小抄.js') : path.join(__dirname,'../resources/daxiaochao.user.js')), 'utf8');
const createTabs = require(liveRoot ? path.join(liveRoot,'modules/features/native-skin-tabs.js') : '../src/features/native-skin-tabs');
const native = require('./fixtures/local-skin-owned-native-20261121.json');
let checks = 0;
function check(name, run) { run(); checks++; }
function inventory(skinID, extra = {}) { return { ID:skinID, Count:1, IsUpgrade:0, IsUseStatic:0,
  baseInfo:{ firstUsedEffect:skinID, isForeverProp:true, TypeID:5 }, ...extra }; }
function setup() {
  const h = harness({createTabs,nativeBuckets:true});
  h.tabs.attach(); h.window.__xcNativeSkinTabs = h.tabs; h.window.__xcNativeSkinLink = h.link;
  const manager = h.manager, requests = [], logs = [], state = {};
  manager.selfSkinListDict = {values:new Map(),get(id){return this.values.get(id)},add(id,list){this.values.set(id,list)}};
  manager.event = () => {}; manager.GetSelfUsingSkinID = () => 38901;
  let fail = false;
  manager.proxy = { G(request) { if(fail)throw Error('send failed'); requests.push(request); } };
  class Ed { static SET=1; static JINLAN=4; static MULTI_AREA=3; SkinItem={}; }
  const scene = {}, context = {scene,account:123,selfClientID:42,selfSeatIndex:0};
  h.window.__xcGetLocalSkinScene = () => context;
  const facade={class:()=>manager};
  const c = vm.createContext({ window:h.window, laya:facade, getLocalSkinDebugState:()=>state,
    appendLocalSkinDebugLine:(...args)=>logs.push(args), Ed,k:{ORIGINAL_SERVER:1},okt:{TYPE_GENERAL_SKIN:5},
    y8t:{I:()=>manager,NEW_SKIN_UPDATE_EVENT:'skin'},zOt:{I:()=>({ReportBehavior(){}})},
    Zni:{SelfSeat:null,GetModeType:()=>1,ChecHasShareSkin:()=>false},U:{IsGuildMatch:()=>false,IsTZGJ:()=>false,IsLuanDou:()=>false} });
  Object.assign(manager, vm.runInContext('({'+Object.entries(native.methods).filter(([k])=>k!=='closeSelectSure').map(([,v])=>v).join(',')+'})',c));
  const a=source.indexOf('  window.__xcGetServerSkinDefault ='),b=source.indexOf('  // Relays this scope',a);
  const x=source.indexOf('  const localSkinSelections ='),y=source.indexOf('  function installLocalSkinDebugResponseHook(',x);
  assert(a>=0&&b>a&&x>=0&&y>x);
  vm.runInContext(source.slice(a,b)+source.slice(x,y)+'globalThis.selection=localSkinSelections;',c);
  const close=vm.runInContext('({'+native.methods.closeSelectSure+'}).closeSelectSure',c);
  const selection=c.selection;
  selection.installSender?.();
  const add=(id,extra)=>manager.UpdateSkinIDDict(id,inventory(id,extra));
  add(38901); add(38902); add(52801); add(29901);
  function view(id=38902,gid=389,dynamic=0) { const v={clientID:42,realGeneralID:gid,defaultGeneralID:gid,closeSelectSkinId:id,closeSelectDynamicState:dynamic}; selection.attach(v); return v; }
  function send(v) { selection.record(v); return selection.send.call(v,close,[]); }
  function receive(id, options={}) { const entry={GeneralID:389,SkinID:id,state:0,...options.entry};
    const msg={Protocol:{ClientID:42,Type:0,GeneralSkinList:[entry],...options.protocol}};
    selection.apply(msg,msg.Protocol.GeneralSkinList); return entry; }
  return {h,manager,selection,requests,logs,state,context,facade,add,view,send,receive,close,setFail(value){fail=value},window:h.window};
}

const e=setup();
check('native seat sender cannot bypass the picker and submit an unofficial peer skin',()=>{
  const x=setup();
  const seatSend=new Function('Zni','aMt','y8t','Ed','return ({'+native.cacheMethods.SetGeneralSkinToServe+'}).SetGeneralSkinToServe')(
    {CurrentPlayer:{ClientId:42}},{I:()=>({GetGeneralInfo:()=>({Parent:[]})})},{I:()=>x.manager},{SET:1});
  seatSend.call({GeneralId:389},52801);
  assert.equal(x.requests.length,1);assert.equal(x.requests[0].SkinItem.SkinID,38901);
  assert.equal(x.receive(38901).SkinID,52801);
});
check('owned skin sends the selected ID and retains native target identity',()=>{
  e.send(e.view());const p=e.requests.at(-1);assert.equal(p.SkinItem.SkinID,38902);assert.equal(p.SkinItem.GeneralID,389);assert.equal(p.SkinItem.RealGeneralID,389);
});
check('server rejection or old response is never rewritten into success',()=>assert.equal(e.receive(38901).SkinID,38901));
check('unowned OL keeps local fallback/response isolation',()=>{e.send(e.view(38903));assert.equal(e.requests.at(-1).SkinItem.SkinID,38901);assert.equal(e.receive(38901).SkinID,38903)});
check('switching from local to owned exits the previous response override',()=>{e.send(e.view(38902));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902);assert.equal(e.receive(38902).SkinID,38902);assert.equal(e.receive(38901).SkinID,38901)});
check('authoritative accepted skin becomes fallback for next local selection',()=>{e.receive(38902);e.send(e.view(38903));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902)});
check('owned cross-family expansion is NOT native eligibility',()=>{e.send(e.view(52801));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902);assert.equal(e.receive(38902).SkinID,52801)});
check('official parent skin retains native eligibility',()=>{e.send(e.view(29901,1));assert.equal(e.requests.at(-1).SkinItem.SkinID,29901)});
check('owned static does not imply dynamic entitlement',()=>{e.send(e.view(38902,389,1));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902);assert.equal(e.requests.at(-1).SkinItem.State,0)});
check('owned upgraded dynamic sends requested dynamic state',()=>{e.add(38902,{IsUpgrade:32});e.send(e.view(38902,389,1));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902);assert.equal(e.requests.at(-1).SkinItem.State,1)});
check('owned static preference is preserved even for upgraded inventory',()=>{e.send(e.view(38902));assert.equal(e.requests.at(-1).SkinItem.State,0)});
check('temporary valid inventory is accepted without treating it as permanent',()=>{e.add(38902,{baseInfo:{firstUsedEffect:38902,isForeverProp:false},RemainingTime:120});assert.equal(e.window.__xcGetOwnedSkinState(38902).owned,true)});
check('expired or unknown temporary validity keeps isolation',()=>{e.add(38902,{baseInfo:{firstUsedEffect:38902,isForeverProp:false},RemainingTime:0});assert.notEqual(e.window.__xcGetOwnedSkinState(38902).owned,true);const v=e.view(38902);e.send(v);assert.equal(e.selection.isServerSelection(v),false)});
check('zero-count, wrong-skin and incomplete records never authorize server sends',()=>{
  for(const extra of [{Count:0},{baseInfo:{firstUsedEffect:555,isForeverProp:true}},{baseInfo:null}]){e.add(38902,extra);assert.notEqual(e.window.__xcGetOwnedSkinState(38902).owned,true)}
});
check('native inventory exception remains unknown',()=>{const f=e.manager.GetSkinListBySkinID;e.manager.GetSkinListBySkinID=()=>{throw Error('not ready')};assert.equal(e.window.__xcGetOwnedSkinState(38902).owned,null);e.manager.GetSkinListBySkinID=f});
check('missing manager must not become owned',()=>{e.facade.class=()=>undefined;assert.equal(e.window.__xcGetOwnedSkinState(38902).owned,null);const v=e.view();e.send(v);assert.equal(e.selection.isServerSelection(v),false);e.facade.class=()=>e.manager});
check('missing inventory method remains unknown',()=>{const fn=e.manager.GetSkinListBySkinID;e.manager.GetSkinListBySkinID=undefined;assert.equal(e.window.__xcGetOwnedSkinState(38902).owned,null);e.manager.GetSkinListBySkinID=fn});
check('invalid inventory shape remains unknown',()=>{const fn=e.manager.GetSkinListBySkinID;e.manager.GetSkinListBySkinID=()=>({length:1});assert.equal(e.window.__xcGetOwnedSkinState(38902).owned,null);e.manager.GetSkinListBySkinID=fn});
check('zero remains the ten-year/default local carrier',()=>{e.send(e.view(0));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902);assert.equal(e.receive(38902).SkinID,0)});
check('other player receives no local response rewrite',()=>assert.equal(e.receive(38901,{protocol:{ClientID:99}}).SkinID,38901));
check('type 5 uses self seat identity without rewriting a server selection',()=>{e.add(38902);e.send(e.view());assert.equal(e.receive(38901,{protocol:{Type:5,ClientID:0}}).SkinID,38901)});
check('native eligibility cannot be changed by current peer tab',()=>{e.h.open(389);e.h.tabs.selectTab('peer:528');assert.equal(e.h.tabs.canUseNativeSkin(389,52801),false);assert.equal(e.h.tabs.canUseNativeSkin(389,38902),true)});
check('owned server route does not release the other general local choice',()=>{e.send(e.view(29901,299,1));e.send(e.view());const response=e.receive(101,{entry:{GeneralID:299}});assert.equal(response.SkinID,29901);assert.equal(e.receive(38901).SkinID,38901)});
check('alias general responses remain raw and seed the correct future fallback',()=>{const v=e.view();v.defaultGeneralID=777;e.send(v);assert.equal(e.receive(38902,{entry:{GeneralID:777}}).SkinID,38902);e.send(e.view(38903));assert.equal(e.requests.at(-1).SkinItem.SkinID,38902)});
check('scene reset discards server routing and rejects stale views',()=>{const v=e.view();e.context.scene={};e.selection.record(v);assert.equal(e.selection.isServerSelection(v),false)});
check('same-scene account changes reject old view leases',()=>{const v=e.view();e.context.account=456;e.selection.record(v);assert.equal(e.selection.isServerSelection(v),false)});
check('detach makes eligibility unknown without keeping original list alive',()=>{e.h.tabs.detach();assert.equal(e.h.tabs.canUseNativeSkin(389,38902),null)});
const failure=setup();
check('synchronous server send failure restores the previous local override',()=>{
  failure.send(failure.view(38903));const v=failure.view();failure.setFail(true);
  assert.throws(()=>failure.send(v),/send failed/);failure.setFail(false);
  assert.equal(failure.receive(38901).SkinID,38903);assert.equal(v.closeSelectSkinId,38902);
});
check('ownership is rechecked at the actual send boundary',()=>{
  const v=failure.view();failure.selection.record(v);failure.manager.DeleteSkin([inventory(38902)]);
  failure.selection.send.call(v,failure.close,[]);assert.equal(failure.requests.at(-1).SkinItem.SkinID,38901);assert.equal(failure.receive(38901).SkinID,38902);
});
check('polluted native default is replaced on the server with zero while local choice survives',()=>{
  const x=setup();x.manager.GetSelfUsingSkinID=()=>52801;
  const rendered=[];x.context.selfSeat={GeneralId:389,SetGeneralSkin(...args){rendered.push(args)}};
  x.state.pendingSkin={skinID:52801};x.send(x.view(52801));
  assert.equal(x.h.tabs.canUseNativeSkin(389,52801),false);
  assert.equal(x.requests.length,1);assert.equal(x.requests[0].SkinItem.SkinID,0);assert.equal(x.requests[0].SkinItem.State,0);
  assert.deepEqual(rendered,[]);
  assert.equal(x.state.pendingSkin,null);assert.equal(x.receive(38901).SkinID,52801);
  x.send(x.view(38902));assert.equal(x.requests.at(-1).SkinItem.SkinID,38902);
});
check('polluted sub-general default sends zero without losing local dynamic state',()=>{
  const x=setup();x.manager.GetSelfUsingSkinID=()=>52801;
  const rendered=[];x.context.selfSeat={GeneralId:1,General2Id:389,SetGeneralSkin(...args){rendered.push(args)}};
  x.send(x.view(52801,389,1));assert.equal(x.requests[0].SkinItem.SkinID,0);assert.deepEqual(rendered,[]);
  const entry=x.receive(0);assert.equal(entry.SkinID,52801);assert.equal(entry.state,1);
});
check('server cleanup does not depend on local rendering succeeding',()=>{
  const x=setup();x.manager.GetSelfUsingSkinID=()=>52801;
  x.context.selfSeat={GeneralId:389,SetGeneralSkin(){throw Error('render failed')}};
  x.send(x.view(52801));assert.equal(x.requests.length,1);assert.equal(x.requests[0].SkinItem.SkinID,0);
});
check('native general aliases retain local response override after polluted default cleanup',()=>{
  const x=setup();x.manager.GetSelfUsingSkinID=()=>52801;const rendered=[];
  x.context.selfSeat={GeneralId:777,IsSkinGeneralId:g=>g===389,SetGeneralSkin(...args){rendered.push(args)}};
  x.send(x.view(52801));assert.equal(x.requests[0].SkinItem.SkinID,0);assert.deepEqual(rendered,[]);
  assert.equal(x.receive(0).SkinID,52801);
});
check('stale, unregistered and identity-changed local views cannot bypass the gate',()=>{
  for(const mutate of [x=>x.selection.reset(),x=>x.context.scene={},x=>x.context.selfClientID=77]){
    const x=setup(),v=x.view(52801);mutate(x);x.send(v);assert.equal(x.requests.length,0);
  }
  const x=setup();x.selection.send.call({clientID:42,realGeneralID:389,closeSelectSkinId:52801},x.close,[]);
  assert.equal(x.requests.length,0);
});
check('genuinely native unregistered views still submit after the local feature stops',()=>{
  const x=setup();x.selection.stopSender();x.state.started=false;
  x.selection.send.call({clientID:42,realGeneralID:389,closeSelectSkinId:38902,closeSelectDynamicState:0},x.close,[]);
  assert.equal(x.requests[0].SkinItem.SkinID,38902);
});
check('late stale view cannot clear a newer local selection or its pending diagnostic',()=>{
  const x=setup(),stale=x.view(52801);x.selection.reset();const latest=x.view(38903);x.selection.record(latest);
  const pending=x.state.pendingSkin={skinID:38903,generalID:389};
  x.selection.send.call(stale,x.close,[]);assert.equal(x.requests.length,0);
  assert.equal(x.state.pendingSkin,pending);assert.equal(x.receive(38901).SkinID,38903);
});
check('unsafe raw server default is rechecked even when the cache bridge was clean',()=>{
  const x=setup();x.receive(52801);x.send(x.view(38903));assert.equal(x.requests[0].SkinItem.SkinID,0);
  assert.equal(x.receive(38901).SkinID,38903);
});
check('actual outbound selection replaces a stale recorded owned authorization',()=>{
  const x=setup(),v=x.view(38902);x.selection.record(v);v.closeSelectSkinId=52801;
  x.selection.send.call(v,x.close,[]);assert.equal(x.requests.at(-1).SkinItem.SkinID,38901);
  assert.equal(x.receive(38901).SkinID,52801);
  const y=setup(),w=y.view(38902);y.selection.record(w);w.closeSelectDynamicState=1;
  y.selection.send.call(w,y.close,[]);assert.equal(y.requests.at(-1).SkinItem.State,0);
});
check('missing recorded choice is rebuilt and invalid selection never passes through',()=>{
  const x=setup(),v=x.view(52801);x.selection.send.call(v,x.close,[]);
  assert.equal(x.requests[0].SkinItem.SkinID,38901);
  const y=setup(),w=y.view(NaN);y.send(w);assert.equal(y.requests.length,0);
});
check('a second link and picker instance cannot turn local expansion into native permission',()=>{
  const x=setup(),createLink=require(liveRoot?path.join(liveRoot,'modules/features/native-skin-link.js'):'../src/features/native-skin-link');
  const groups=require('../src/features/native-skin-groups')(),labels=require('../src/features/native-skin-labels')();
  const second=createLink({window:x.window,document:{},storage:x.h.storage,laya:{class:n=>n==='GeneralSkinManager'?x.manager:null},groups});
  const tabs=createTabs({window:x.window,laya:()=>null,link:second,groups,labels});tabs.attach();
  assert.equal(second.status().shared,true);x.window.__xcNativeSkinTabs=tabs;
  assert.equal(tabs.canUseNativeSkin(389,52801),false);
  assert.equal(tabs.canUseNativeSkin(1,29901),true);
  x.send(x.view(52801));assert.equal(x.requests[0].SkinItem.SkinID,38901);
  tabs.detach();second.dispose();assert(x.window.__xcNativeSkinLinkHook,'shared consumer preserves owning hook');
});
check('real native response/cache write followed by a fresh selection state cannot leak',()=>{
  const store={389:38901};
  function cache(x){Object.assign(x.manager,new Function('aMt','Zni','jOt','COt','WGt',
    'return ({'+native.cacheMethods.GetSelfUsingSkinID+','+native.cacheMethods.SaveUsingSkinID+'})')(
    {I:()=>({GetGeneralInfo:()=>({})})},{IsInGame:true},{I:()=>({IsModeSkinFree:()=>false})},
    {getObject:()=>({...store}),addObject:(k,v)=>Object.assign(store,v)},{UsedGeneralSkinID:'cache'}));}
  const x=setup();cache(x);x.send(x.view(52801));
  const entry={GeneralID:389,SkinID:38901,state:0,get IsDynamic(){return this.state===1}};
  const msg={Protocol:{ClientID:42,Type:0,Count:1,GeneralSkinList:[entry]}};
  x.selection.apply(msg,msg.Protocol.GeneralSkinList);
  const consume=new Function('Zni','Ed','G8t','L8t','UGt','rE','y8t','return ({'+native.cacheMethods.sceneSkinUpdate+'}).generalSkinUpdateRep')(
    {CanOperationInGame:()=>true},{emrequ_game:5},{I:()=>({GetGeneralSkinBySkinID:()=>null})},{},{},{DATA_XINMO:1},{I:()=>x.manager});
  consume.call({seats:[{PlayerInfo:{ClientId:42},IsSelf:true,Index:0,IsSkinGeneralId:g=>g===389,GetStateValue:()=>0,SetGeneralSkin(){}}]},msg);
  assert.equal(store[389],52801);
  const fresh=setup();cache(fresh);fresh.send(fresh.view(52801));assert.equal(fresh.requests.length,1);
  assert.equal(fresh.requests[0].SkinItem.SkinID,0);
});
check('all native mutation routes sanitize unofficial skins and preserve routing fields',()=>{
  for(const type of [1,3,4]){
    const x=setup();x.manager.SendClientGeneralSkinReq(type,42,389,389,52801,1,7);
    const p=x.requests[0];assert.equal(p.Type,type);assert.equal(p.SkinItem.SkinID,38901);
    assert.equal(p.SkinItem.State,0);assert.equal(p.SkinItem.SkinType,7);
    assert.equal(p.SkinItem.GeneralID,389);assert.equal(p.SkinItem.RealGeneralID,389);
    assert.equal(x.receive(38901).SkinID,52801);
  }
});
check('native reads and all-skin login queries remain unchanged',()=>{
  const x=setup();for(const type of [0,2,5])x.manager.SendClientGeneralSkinReq(type,99,0,0,52801,1);
  assert.deepEqual(x.requests.map(p=>p.SkinItem.SkinID),[52801,52801,52801]);
});
check('native sender retains legal owned and official parent skins',()=>{
  const x=setup();x.manager.SendClientGeneralSkinReq(1,42,389,389,38902,0);
  x.manager.SendClientGeneralSkinReq(1,42,1,1,29901,0);
  assert.deepEqual(x.requests.map(p=>p.SkinItem.SkinID),[38902,29901]);
});
check('sender checks RealGeneralID as well as protocol GeneralID',()=>{
  const x=setup();x.manager.SendClientGeneralSkinReq(1,42,528,389,52801,0);
  assert.equal(x.requests[0].SkinItem.SkinID,0);
  const y=setup();y.manager.SendClientGeneralSkinReq(1,42,389,528,52801,0);
  assert.equal(y.requests[0].SkinItem.SkinID,0);
});
check('another handler changing fields inside native confirmation still meets the final gate',()=>{
  const x=setup(),v=x.view(38902);x.selection.record(v);
  x.selection.send.call(v,function(){return x.manager.SendClientGeneralSkinReq(1,42,389,389,52801,0)},[]);
  assert.equal(x.requests[0].SkinItem.SkinID,38901);assert.equal(x.receive(38901).SkinID,52801);
});
check('native sender cleans an already-polluted raw server default with zero',()=>{
  const x=setup();x.receive(52801);x.manager.SendClientGeneralSkinReq(1,42,389,389,52802,0);
  assert.equal(x.requests[0].SkinItem.SkinID,0);assert.equal(x.receive(0).SkinID,52802);
});
check('ten-year zero carrier also cleans a polluted server default without leaking a source ID',()=>{
  const x=setup();x.receive(52801);x.send(x.view(0));
  assert.equal(x.requests[0].SkinItem.SkinID,0);assert.equal(x.receive(0).SkinID,0);
});
check('unknown official eligibility uses zero rather than a positive cache',()=>{
  const x=setup();x.h.tabs.detach();x.send(x.view(52801));assert.equal(x.requests[0].SkinItem.SkinID,0);
});
check('account change with the same client ID discards the previous account fallback',()=>{
  const x=setup();x.receive(38902);x.context.account=456;x.manager.GetSelfUsingSkinID=()=>0;
  x.send(x.view(52801));assert.equal(x.requests[0].SkinItem.SkinID,0);
});
check('wrong-player or malformed native mutations are blocked',()=>{
  const x=setup();for(const fields of [[99,389,389,52801],[42,0,389,52801],[42,389,389,NaN],[42,389,389,-1]])
    x.manager.SendClientGeneralSkinReq(1,...fields,0);
  assert.equal(x.requests.length,0);
});
check('native sender exception restores the prior local choice and preserves the exception',()=>{
  const x=setup();x.send(x.view(38903));x.setFail(true);
  assert.throws(()=>x.manager.SendClientGeneralSkinReq(1,42,389,389,52801,0),/send failed/);
  assert.equal(x.receive(38901).SkinID,38903);
});
check('explicit native default clears prior local overrides while picker zero remains a carrier',()=>{
  const x=setup();x.send(x.view(52801));x.manager.SendClientGeneralSkinReq(1,42,389,389,0,0);
  assert.equal(x.requests.at(-1).SkinItem.SkinID,0);assert.equal(x.receive(0).SkinID,0);
});
check('sender installation is idempotent and stop preserves later wrappers',()=>{
  const x=setup(),first=x.manager.SendClientGeneralSkinReq;x.selection.installSender();assert.equal(x.manager.SendClientGeneralSkinReq,first);
  let calls=0;const later=function(...args){calls++;return first.apply(this,args)};x.manager.SendClientGeneralSkinReq=later;
  x.selection.stopSender();assert.equal(x.manager.SendClientGeneralSkinReq,later);
  x.manager.SendClientGeneralSkinReq(1,42,389,389,52801,0);assert.equal(x.requests[0].SkinItem.SkinID,52801);assert.equal(calls,1);
  x.selection.installSender();x.manager.SendClientGeneralSkinReq(1,42,389,389,52801,0);
  assert.equal(x.requests[1].SkinItem.SkinID,38901);assert.equal(calls,2);
});
check('ownership loss inside native confirmation is rechecked by the final sender',()=>{
  const x=setup(),v=x.view(38902);x.selection.record(v);
  x.selection.send.call(v,function(){x.manager.DeleteSkin([inventory(38902)]);return x.close.call(this)},[]);
  assert.equal(x.requests[0].SkinItem.SkinID,38901);assert.equal(x.receive(38901).SkinID,38902);
});
check('scene change inside native confirmation rejects the expired submission lease',()=>{
  const x=setup(),v=x.view(52801);x.selection.record(v);
  x.selection.send.call(v,function(){x.context.scene={};return x.close.call(this)},[]);
  assert.equal(x.requests.length,0);
});
check('all new diagnostics use explicit debug-window classification',()=>assert(e.logs.length>0&&e.logs.every(args=>args[0].startsWith('[本地皮肤] ')&&args[1]===false&&args[2]==='debug')));
process.stdout.write('local-skin-owned-send: '+checks+' inventory/native-send/response/lifecycle checks passed\n');
