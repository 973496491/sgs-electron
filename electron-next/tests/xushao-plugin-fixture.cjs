// Used by external-plugins.cjs --xushao [--native]. No signing key or test package is persisted.
const assert = require('node:assert/strict');
const path = require('node:path');
const {signBundle} = require('../scripts/build-plugin.cjs');
function packages(key, coreVersion) {
  const meta = require('../plugins/xushao-assist.json');
  assert.equal(meta.id, 'xushao-assist');
  assert(require('../src/electron/release-update').compareVersions(coreVersion, meta.minCore) >= 0);
  assert.deepEqual(meta.dependencies, []);
  const source = require(path.resolve(__dirname, '../plugins', meta.entry)).toString();
  const signed = (version, title) => signBundle({...meta, version}, source.replace('可连线组合（', title+'（'), key);
  const first = signed(meta.version, '初版提示'), second = signed('1.0.1', '新版提示');
  const bad = JSON.parse(second);
  bad.signature = bad.catalogSignature;
  const broken = signBundle({...meta,version:'1.0.2'},
    'deps=>{const api=('+source+')(deps);return {...api,start(){api.start();throw Error("启动失败")}}}',key);
  return {first,second,broken,bad:JSON.stringify(bad)};
}

// The harness serves this function inside the isolated browser, with the assembled host and adapter.
async function verifyXuShao({pkgs,start,load,idle,check,q,notice,cache,results}) {
  const pref = 'xcXuShaoAssist', stage = Number(sessionStorage.stage || 0);
  const card = () => q('[data-plugin="xushao-assist"]');
  const toggle = () => card().querySelector('input');
  const panel = () => q('#xcXuShaoCombinations');
  const heading = () => q('#xcXuShaoDragHandle');
  const version = () => card().querySelector('small').textContent;
  const saved = () => JSON.parse(localStorage.getItem(pref));
  const pointer = (target,type,x) => target.dispatchEvent(new PointerEvent(type,
    {pointerId:1,button:0,bubbles:true,clientX:x,clientY:30}));
  const reload = () => {
    sessionStorage.stage = String(stage+1);
    sessionStorage.checks = JSON.stringify(results);
    location.reload();
  };
  if (!stage) {
    // Model the pre-migration P08 contract at the same version: no built-in slot or client injection.
    const errors = [];
    const legacy = createExternalPlugins({window,document,coreVersion:XIAOCHAO_VERSION,log:()=>{},
      host:createBuiltinPluginHost([], (id,e)=>errors.push(String(e))),
      makeDefinition:(meta,factory)=>({...meta,create:()=>factory({window,document,storage:localStorage})})});
    legacy.start(); legacy.mount(q('#xcPluginList')); await idle(); await load(pkgs.first);
    check('same version without client rejects even when off',errors.some(e=>e.includes('缺少 read')) &&
      notice().includes('未能启动') && !card() && !localStorage.getItem(cache));
    legacy.dispose();
    const readOnly=Object.fromEntries(['read','combinations','bounds','highlight','clearHighlights','hideEggs','clearEggs']
      .map(key=>[key,()=>null]));
    const prior=createExternalPlugins({window,document,coreVersion:XIAOCHAO_VERSION,log:()=>{},
      host:createBuiltinPluginHost([], (id,e)=>errors.push(String(e))),
      makeDefinition:(meta,factory)=>({...meta,create:()=>factory({window,document,storage:localStorage,client:readOnly})})});
    prior.start();prior.mount(q('#xcPluginList'));await idle();await load(pkgs.first);
    check('read-only adapter cannot load auto actions',errors.some(e=>e.includes('缺少 canOperate')) &&
      !card() && !localStorage.getItem(cache));
    prior.dispose();
  }
  let actions=0;
  function makeBoard() {
    const prevent = () => { actions++; };
    const words = Array(36).fill('空'), skills = Array.from({length:36},(_,i)=>i<4?[236]:[]);
    words.splice(0,4,...'街亭之殇');
    const cells = words.map(()=>({topTxt:{color:'#665973',visible:false},hideTex:{alpha:0.8},
      set Hide(value){this.topTxt.visible=!value;}}));
    return {seat:{IsSelf:true},Skill:{ID:3911},visible:true,inited:true,parent:{},items:cells,
      WordsStr:words,gridSkillIdsArr:skills,hideIds:[0],preHideIds:[],selectIds:[],matchedIds:[],
      onItemDragStart:prevent,onItemMouseIn:prevent,onItemDragEnd:prevent,checkSelectIds:prevent,
      updateItemUI:originalUpdate};
  }
  function originalUpdate() {}
  let board=makeBoard(), peak=0, overlap=false;
  manager.WindowInstanceDict = new Map([['PingJianWindow',board]]);
  laya.gamescene={};
  const timers=new Map(), moves=new Set();
  const interval=window.setInterval.bind(window), clear=window.clearInterval.bind(window);
  window.setInterval=(fn,ms,...args)=>{
    const id=interval(fn,ms,...args);
    if(ms===200){
      if(panel() || board.updateItemUI!==originalUpdate) overlap=true;
      timers.set(id,fn); peak=Math.max(peak,timers.size);
    }
    return id;
  };
  window.clearInterval=id=>{timers.delete(id);clear(id);};
  const add=window.addEventListener.bind(window), remove=window.removeEventListener.bind(window);
  window.addEventListener=(type,fn,...args)=>{if(type==='pointermove')moves.add(fn);add(type,fn,...args);};
  window.removeEventListener=(type,fn,...args)=>{if(type==='pointermove')moves.delete(fn);remove(type,fn,...args);};
  function running(title) {
    const cell=board.items[0];
    return document.querySelectorAll('[data-plugin="xushao-assist"]').length===1 &&
      document.querySelectorAll('#xcXuShaoCombinations').length===1 && heading().textContent===title+'（1）' &&
      toggle().checked && card().dataset.state==='running' && board.updateItemUI!==originalUpdate &&
      cell.topTxt.visible && cell.hideTex.alpha===0 && cell.topTxt.color!=='#665973' &&
      timers.size===1 && peak===1 && !overlap;
  }
  function restored(previous) {
    const cell=previous.items[0];
    return previous.updateItemUI===originalUpdate && !cell.topTxt.visible && cell.hideTex.alpha===0.8 &&
      cell.topTxt.color==='#665973' && !previous.selectIds.length;
  }
  if (stage===3) {
    laya.gamescene=null;
    start();q('#xcPluginsTab').click();await idle();
    const settings=()=>q('#xcXuShaoAutoConnect').checked && q('#xcXuShaoMin').value==='0.1' &&
      q('#xcXuShaoMax').value==='0.1' && q('#xcXuShaoRandom').checked && q('#xcXuShaoHideEggs').checked;
    check('lobby reload restores v2 with preferences',version()==='外部 1.0.1' && settings() && !panel());
    // The same desktop game can have no GameContext on the facade, engine or page.
    const traces=[];
    window.XC.isDebug=true;
    window.__xcAppendLocalSkinDebugLine=(message,force,type)=>{if(message.includes('xushao-assist 自动连线'))traces.push({message,force,type});};
    window.XC.initMap.xuShaoMerits=[{id:497,spell:236,name:'街亭之殇'}];
    for (const title of ['新版提示','可连线组合']) {
      if (title==='可连线组合') {
        card().querySelector('.xc-plugin-remove').click();await idle();
        check('lobby revert retains settings',version()==='内置' && !localStorage.getItem(cache) && settings());
      }
      board=makeBoard();board.row=6;
      const initial=performance.now();
      Object.assign(board,{IsSelf:true,confirm_btn:{visible:true,enabled:true},countdownTimer:{
        seat:board.seat,parent:board,countTween:{},get tweenPos(){return (performance.now()-initial)/15000;}
      }});
      const steps=[];
      board.onItemDragStart=i=>{steps.push(i);board.isDraging=true;};
      board.onItemMouseIn=i=>steps.push(i);
      board.onItemDragEnd=i=>{board.isDraging=false;board.matchedIds=[0,1,2,3];};
      manager.WindowInstanceDict.set('PingJianWindow',board);
      laya.gamescene={SceneName:'TableGameScene',gameToolbar:{},Manager:{SelfSeat:board.seat},
        SelfSeatUi:{seat:board.seat,cardContainer:{Seat:board.seat}}};
      [...timers.values()][0]();
      check(title+' visible after entering board',running(title));
      for(let n=0;n<30 && !steps.length;n++)await new Promise(resolve=>setTimeout(resolve,50));
      check(title+' desktop manager permission and diagnostic bridge',traces.some(t=>t.type==='debug' && t.force===false &&
        t.message.includes('来源=scene.Manager') && t.message.includes('状态=可操作')));
      traces.length=0;
      await new Promise(resolve=>setTimeout(resolve,250));
      check(title+' executes one configured drag',steps.join()==='0,1,2,3');
      laya.gamescene=null;[...timers.values()][0]();
      const cell=board.items[0];
      check(title+' preserves completed cell on return to lobby',!panel() && board.updateItemUI===originalUpdate &&
        cell.topTxt.visible && cell.topTxt.color==='#8B701D' && cell.hideTex.alpha===0.8 && !board.selectIds.length);
    }
    builtinPlugins.dispose();
    await finish({results,agent:navigator.userAgent});
    return;
  }
  start(); start(); q('#xcPluginsTab').click();
  if (stage) check('synchronous builtin before cache verification',version()==='内置' && running('可连线组合'));
  await idle();
  if (!stage) {
    toggle().click();
    check('enable on open board',running('可连线组合'));
    pointer(heading(),'pointerdown',80); pointer(window,'pointermove',45); pointer(window,'pointerup',45);
    check('drag persisted',!!saved().position);
    sessionStorage.position=JSON.stringify(saved().position);
    await load(pkgs.first);
    check('install v1 changes heading',version()==='外部 1.0.0' && running('初版提示'));
    const snapshot=localStorage.getItem(cache), firstPanel=panel();
    await load(pkgs.bad);
    check('bad signature preserves instance',notice().includes('签名') && panel()===firstPanel && running('初版提示'));
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k===cache)throw Error('quota');return write.call(this,k,v);};
    try {await load(pkgs.second);} finally {Storage.prototype.setItem=write;}
    check('cache failure rolls back',notice().includes('保存失败') && localStorage.getItem(cache)===snapshot &&
      version()==='外部 1.0.0' && running('初版提示'));
    const stale=toggle(), tick=[...timers.values()][0];
    pointer(heading(),'pointerdown',80); pointer(window,'pointermove',60);
    const oldMove=[...moves][0];
    check('in-flight drag tracked',moves.size===1);
    await load(pkgs.second);
    stale.click(); tick(); oldMove(new PointerEvent('pointermove',{pointerId:1,clientX:200}));
    check('upgrade cancels drag and stale callbacks',!moves.size && version()==='外部 1.0.1' &&
      running('新版提示') && panel().style.left===saved().position.left+'px');
    const upgraded=localStorage.getItem(cache);
    await load(pkgs.broken);
    check('exception after start restores v2',notice().includes('未能启动') && localStorage.getItem(cache)===upgraded &&
      version()==='外部 1.0.1' && running('新版提示'));
    check('adjacent plugins intact',q('#xcClaimsCollect') && q('#xcGeneralRatingsToggle').checked && !actions);
    return reload();
  }
  if (stage===1) {
    check('offline reload hands over once',version()==='外部 1.0.1' && running('新版提示'));
    const previous=board;
    pointer(heading(),'pointerdown',80);
    board=makeBoard();manager.WindowInstanceDict.set('PingJianWindow',board);
    [...timers.values()][0]();
    check('board switch while dragging',restored(previous) && !moves.size && running('新版提示'));
    const tick=[...timers.values()][0];
    card().querySelector('.xc-plugin-remove').click();await idle();tick();
    check('restore builtin and clear cache',!localStorage.getItem(cache) && version()==='内置' && running('可连线组合'));
    return reload();
  }
  check('reverted reload retains position',!localStorage.getItem(cache) && running('可连线组合') &&
    JSON.stringify(saved().position)===sessionStorage.position && panel().style.left===saved().position.left+'px');
  toggle().click();
  check('disabled releases visual changes',!timers.size && !panel() && restored(board));
  toggle().click();pointer(heading(),'pointerdown',80);
  builtinPlugins.dispose();
  check('exit retains preference and releases all',!card() && !timers.size && !moves.size && !panel() &&
    restored(board) && saved().enabled && !actions);
  laya.gamescene=null;start();await idle();
  q('#xcXuShaoAutoConnect').click();
  q('#xcXuShaoMin').value=q('#xcXuShaoMax').value='0.1';
  q('#xcXuShaoMax').dispatchEvent(new Event('change',{bubbles:true}));
  q('#xcXuShaoRandom').click();
  await load(pkgs.first);
  check('lobby install v1 with auto preference',!panel() && version()==='外部 1.0.0' && q('#xcXuShaoAutoConnect').checked);
  await load(pkgs.second);
  check('lobby upgrade to v2 without actions',!panel() && version()==='外部 1.0.1' && !actions);
  return reload();
}
module.exports={packages,verifyXuShao};
