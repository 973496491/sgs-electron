// Combine the real local-skin bootstrap/selection/response bridge with native picker methods.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { harness } = require('./native-skin-tabs.cjs');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8');
const createTabs = require(process.argv[3] || '../src/features/native-skin-tabs');
const native = require('./fixtures/local-skin-native-20261110.json');
const a = source.indexOf('  function getLocalSkinDebugSkinList('), b = source.indexOf('  function notifyLocalSkinError(', a);
const c = source.indexOf('  function runLocalSkinEnableInline()'), d = source.indexOf('  function requestEightIdentityRecordProbe(', c);
assert(a >= 0 && b > a && c >= 0 && d > c);
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const allSkins = { 6: [601, 602], 107: [10701, 10702], 303: [30301, 30302], 6027: [602701],
  65534: [6553401, 6553402] };

function setup(storage) {
  // Execute the actual main-script callback rather than duplicating its cross-IIFE bridge.
  const bridge = source.match(/prepareView:\s*([^\r\n]+),/);
  const h = harness({ createTabs, skins: Object.fromEntries(Object.entries(allSkins).map(([id, list]) =>
    [id, list.map(skinID => ({ skinID, generalID: +id }))])),
    prepareView: bridge ? view => new Function('window', 'view', 'return (' + bridge[1] + ')(view)')(h.window, view) : undefined });
  h.window.XC = { isDebug: false, addTooltip() {} };
  h.window.SGSMODULE = []; h.window.Laya.stage = { _children: [] };
  const state = h.window.__localSkinDebug = { hookedMethods: new WeakSet(), timers: [], printResp: false };
  const seat = { Index: 0, IsSelf: true, GeneralId: 6, PlayerInfo: { ClientId: 42 }, skin: 88, dynamic: false,
    general: 6, IsSkinGeneralId(id) { return id === this.general; }, GetStateValue() { return 0; },
    SetGeneralSkin(gid, skinID, dynamic) { this.skin = skinID; this.dynamic = dynamic; } };
  const Scene = new Function('V2t', 'iA', 'ZJt', 'zf',
    'return class Scene {constructor(seat){this.seats=[seat]} ' + native.generalSkinUpdateRep + '}')(
      { IsPveRoguelike: false, CanOperationInGame: () => false }, { emrequ_game: 5 },
      { I: () => ({ GetGeneralSkinBySkinID: () => null }) }, { DATA_XINMO: 1 });
  const scene = new Scene(seat);
  h.window.__xcGetLocalSkinScene = () => ({ scene, selfSeat: seat, selfClientID: 42, selfSeatIndex: 0 });
  h.window.__xcGetServerSkinDefault = () => ({ skinID: 88, isDynamic: 0 });
  const requests=[];
  h.manager.SendClientGeneralSkinReq=function(...args){requests.push(args)};
  h.window.__xcNativeSkinLink=h.link;
  h.window.__xcLayaFacade=()=>h.wm;
  h.window.localStorage=storage || h.storage;
  const controls=source.slice(source.indexOf('  function setLocalSkinSwitchState('),
    source.indexOf('  function findLocalSkinLayoutParent('));
  // Generic native defaults in this combined fixture; real bucket eligibility is tested separately.
  h.window.__xcNativeSkinTabs={canUseNativeSkin:(gid,sid)=>sid===88||sid===999||h.tabs.canUseNativeSkin(gid,sid)};
  const catalogCalls=[];
  const catalog={start(){catalogCalls.push('start')}, stop(){catalogCalls.push('stop')}};
  const boot = new Function('skinCatalogClient','window', 'Laya', 'document', 'getLocalSkinDebugState', 'appendLocalSkinDebugLine',
    'ensureLocalSkinDebugPanel', 'getLocalSkinDebugResponseName', 'logEightIdentityInterfaceProbe',
    'isLocalSkinDebugResponsePrintIgnored', 'queueLocalSkinDebugResponseDump', 'setTimeout', 'clearTimeout',
    'setInterval', 'clearInterval', 'nativeSkinTabs', 'nativeSkinLink', 'notifyLocalSkinError','notifyLocalSkinInfo',
    source.slice(a, b) + source.slice(c, d) + controls +
    'return {runLocalSkinEnableInline,localSkinSelections,localOptimization};')(
      catalog,h.window, h.window.Laya, {}, () => state, text => h.logs.push(text), () => {},
      o => o.className || '', () => {}, () => true, () => {}, h.window.setTimeout,
      h.window.clearTimeout, () => 0, () => {}, h.tabs,h.link,e=>{throw e},()=>{});
  const input=Object.assign(new EventTarget(),{isConnected:true});
  function mount() { boot.localOptimization.start();boot.localOptimization.bind(input); }
  function toggle(value) { input.checked=value;input.dispatchEvent(new Event('change')); }
  let wireDefault = 88;
  function receive(gid, skinID = 88) {
    wireDefault = skinID;
    const entry = { GeneralID: gid, SkinID: skinID, state: 0, get IsDynamic() { return this.state === 1; } };
    const response = { Protocol: { ClientID: 42, Type: 0, Count: 1, GeneralSkinList: [entry] } };
    state.respHook(response); scene.generalSkinUpdateRep(response);
    return entry;
  }
  return { h, state, boot, seat, receive, requests, input, mount, toggle, catalogCalls, get wireDefault() { return wireDefault; } };
}

async function initialize(firstName) {
  const env = setup(), first = env.h.open(6, true, firstName);
  env.h.window.Laya.stage._children = [first.win];
  env.boot.runLocalSkinEnableInline(); await flush();
  assert.equal(env.state.showHooked, true, 'the original local bootstrap has finished');
  first.win.Close();
  return env;
}

function choose(env, windowName, gid = 6, tabKey = 'peer:107', skinID = 10702, loading = false) {
  const { win, view } = env.h.open(gid, true, windowName, loading);
  env.seat.general = gid;
  if (loading) { win.loading = false; win.loadResComplete(); }
  // Click immediately: correctness must not depend on the old async patch/scan being scheduled.
  if (tabKey) {
    const bar = win.children.find(node => node.name === 'xcSkinTabs');
    assert(bar && bar.parent === win && bar.visible, 'the picker must retain its visible tab bar');
    const index = env.h.tabs.status().tabs.findIndex(tab => tab.key === tabKey);
    assert(index >= 0);
    bar.children[0].children[0].children[index].click();
  }
  view.itemList.find(item => item.SkinID === skinID).click();
  assert.equal(win.closes, 1, 'picking closes once');
  assert.equal(view.closeSelectSkinId, skinID, 'the native handler chose the requested skin');
  assert.deepEqual(view.sent, [env.wireDefault], 'only the authoritative default is sent to the server');
  assert.equal(env.receive(gid).SkinID, skinID, 'the new view must register its local choice');
  assert.equal(env.seat.skin, skinID, 'the native response consumer updates the seat skin');
  assert.equal(env.receive(gid, 999).SkinID, skinID, 'late server skins cannot overwrite the choice');
  return { win, view };
}

(async () => {
  let count = 0;
  const key='xcLocalOptimization.v1', page=setup(), disk=page.h.storage;
  disk.setItem('xcNativeSkinLink.v1','{"enabled":true}');
  page.mount();assert.equal(page.input.checked,false);assert.equal(disk.getItem(key),null);
  page.toggle(true);page.mount();
  assert.equal(page.state.loadCount,1);assert.equal(JSON.parse(disk.getItem(key)).enabled,true);
  page.boot.localOptimization.dispose();assert.equal(JSON.parse(disk.getItem(key)).enabled,true);
  assert.deepEqual(page.catalogCalls,['start','stop']);
  const restart=setup(disk);
  restart.h.window.XC.userID=77;
  restart.mount();assert.ok(restart.state.started && restart.input.checked);
  restart.toggle(false);assert.equal(JSON.parse(disk.getItem(key)).enabled,false);assert.equal(restart.h.tabs.active,false);
  const off=setup(disk);off.mount();assert.ok(!off.state.started && !off.input.checked); count++;
  disk.setItem(key,'corrupt');
  const waiting=setup(disk);waiting.mount();assert.ok(!waiting.input.checked);
  const wm=waiting.h.window.__xcLayaFacade;waiting.h.window.__xcLayaFacade=()=>null;
  waiting.toggle(true);assert.ok(waiting.input.checked && !waiting.state.started);
  waiting.toggle(false);waiting.h.window.__xcLayaFacade=wm;waiting.h.flush();
  assert.ok(!waiting.state.started && !waiting.h.tabs.active);
  waiting.h.window.__xcLayaFacade=()=>null;waiting.toggle(true);
  waiting.h.window.__xcLayaFacade=wm;waiting.h.flush();assert.equal(waiting.state.loadCount,1);
  waiting.toggle(false);count++;
  const deferred=setup(disk);
  disk.setItem(key,JSON.stringify({enabled:true,skin:true,vertical:false,skinName:false}));deferred.h.window.__xcLayaFacade=()=>null;
  deferred.mount();deferred.h.flush();
  assert.ok(deferred.input.checked && !deferred.h.tabs.active);
  deferred.h.window.__xcLayaFacade=()=>deferred.h.wm;
  deferred.boot.localOptimization.start();
  assert.ok(deferred.h.tabs.active,'login resumes after the initial wait budget');
  deferred.toggle(false);count++;
  const quota=setup({getItem(){throw Error('unavailable')},setItem(){throw Error('quota')}});
  quota.mount();quota.toggle(true);assert.ok(!quota.h.tabs.active && !quota.input.checked);
  quota.toggle(false);assert.ok(!quota.input.checked && !quota.state.started);count++;
  const dual=setup(), changes=[];
  Object.assign(dual.seat,{general:{SkinId:601,IsDynamic:true,DySkinType:2},General2Id:107,
    general2:{SkinId:10701,IsDynamic:false},SetGeneralSkin(...args){changes.push(args)}});
  dual.mount();dual.toggle(true);
  dual.boot.localSkinSelections.rememberPortrait(6);
  dual.seat.general.SkinId=0;
  dual.boot.localSkinSelections.rememberPortrait(6);
  dual.boot.localSkinSelections.rememberPortrait(107);
  dual.toggle(false);
  assert.deepEqual(changes,[[6,601,true,2],[107,10701,false,1]]);
  assert.equal(dual.requests.length,0);count++;
  for (const change of ['account','scene','general','other','replay','invalid']) {
    const x=setup(), current=x.h.window.__xcGetLocalSkinScene(), restored=[];
    x.h.window.__xcGetLocalSkinScene=()=>current;
    x.seat.general={SkinId:10702}; x.seat.SetGeneralSkin=(...args)=>restored.push(args);
    x.mount();x.toggle(true);x.boot.localSkinSelections.rememberPortrait(6);
    if(change==='account')current.account=19;
    if(change==='scene')current.scene={};
    if(change==='general')x.seat.general={SkinId:601};
    if(change==='other')x.seat.IsSelf=false;
    if(change==='replay')current.scene.IsReplay=true;
    x.toggle(false);
    assert.deepEqual(restored,change==='invalid'?[[6,0,false,1]]:[],change);count++;
  }
  for (const [first, second] of [['SelectSkinWindow', 'ChangeSkinWindow'], ['ChangeSkinWindow', 'SelectSkinWindow'],
    ['ModifyShowSkinWindow', 'ChangeSkinWindow'], ['SelectSkinWindow', 'ModifyShowSkinWindow']]) {
    const env = await initialize(first); choose(env, second); count++;
  }
  const live = setup(), {h, state, boot} = live;
  const senderBefore = h.manager.SendClientGeneralSkinReq;
  const first = h.open(6);
  h.window.Laya.stage._children = [first.win];
  const proto = Object.getPrototypeOf(first.win), show = proto.Show;
  h.window.XC.isDebug = true;
  boot.runLocalSkinEnableInline(); await flush();
  assert.equal(h.manager.GetGeneralSkinIncludeHide(6).length, 7);
  state.stop();
  assert.equal(h.manager.GetGeneralSkinIncludeHide(6).length, 2, 'stop restores native buckets');
  assert.deepEqual(first.view.rendered, [601,602], 'live view is refreshed without local entries');
  assert.equal(proto.Show, show);
  assert.ok(h.window.SGSMODULE.includes(state.respHook), 'keep debug response listener');
  first.win.Close();
  const reopened = h.open(6); h.flush(); await flush();
  const item = reopened.view.itemList[0];
  item.hasSkin=false; item.InitBaseData('','',0,false,false,601);
  assert.equal(item.hasSkin,false);
  assert.equal(h.manager.SendClientGeneralSkinReq,senderBefore,'must stay stopped after reopening');
  reopened.win.Close(); count++;
  h.window.Laya.stage._children = [h.open(6).win];
  boot.runLocalSkinEnableInline();
  const firstStop = state.stop;
  firstStop(); await flush(); h.flush(); await flush();
  assert.equal(h.manager.SendClientGeneralSkinReq,senderBefore,'stale microtask cannot revive sender');
  boot.runLocalSkinEnableInline(); await flush();
  firstStop();
  assert.equal(state.started,true,'retired stop cannot dispose next run');
  assert.equal(h.window.SGSMODULE.filter(x=>x===state.respHook).length,1);
  const wrapped = proto.Show, later = proto.Show = function(){return wrapped.apply(this,arguments)};
  state.stop(); assert.equal(proto.Show,later,'leave later wrappers intact');
  boot.runLocalSkinEnableInline(); await flush(); state.stop();
  assert.equal(proto.Show,later); count++;
  const portrait = await initialize('SelectSkinWindow');
  choose(portrait,'ChangeSkinWindow');
  const nRequests = portrait.requests.length;
  portrait.state.stop();
  assert.equal(portrait.seat.skin,999,'restore last raw server response');
  assert.equal(portrait.requests.length,nRequests,'local restore must not submit');
  assert.equal(portrait.receive(6,88).SkinID,88); count++;
  const late = await initialize('SelectSkinWindow'); choose(late, 'ChangeSkinWindow', 6, 'peer:107', 10702, true); count++;
  const twice = await initialize('SelectSkinWindow');
  choose(twice, 'ChangeSkinWindow'); choose(twice, 'ChangeSkinWindow', 6, 'peer:303', 30301); count++;
  const single = await initialize('SelectSkinWindow'); choose(single, 'ChangeSkinWindow', 65534, null, 6553402); count++;
  const sender=await initialize('SelectSkinWindow');
  sender.h.manager.SendClientGeneralSkinReq(1,42,6,6,10702,0);
  assert.equal(sender.requests.at(-1)[4],88,'the real bootstrap installs the final sender gate');
  assert.equal(sender.receive(6,88).SkinID,10702);count++;
  sender.receive(6,10702);sender.h.manager.SendClientGeneralSkinReq(1,42,6,6,30301,1);
  assert.equal(sender.requests.at(-1)[4],0,'an already-leaked raw server skin is replaced with default');
  assert.equal(sender.receive(6,0).SkinID,30301);count++;
  sender.state.stop();sender.h.manager.SendClientGeneralSkinReq(1,42,6,6,10702,0);
  assert.equal(sender.requests.at(-1)[4],10702,'stop removes the final sender gate');count++;
  sender.boot.runLocalSkinEnableInline();sender.h.manager.SendClientGeneralSkinReq(1,42,6,6,10702,0);
  assert.equal(sender.requests.at(-1)[4],0,'reenable installs the sender gate once again');count++;
  assert.equal(typeof single.state.bindSelectView, 'function');
  single.state.stop(); assert.equal(single.state.bindSelectView, null); count++;
  process.stdout.write('native-skin-local-tabs: ' + count + ' combined lifecycle/response scenarios passed\n');
})().catch(error => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
