// Actual matching-page classes and native pool handlers; no account requests.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const native = require('./fixtures/eight-player-general-pool-native-20261121.json');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8');
const start = source.indexOf('  const eightPlayerGeneralPool = (() => {');
const end = source.indexOf('  async function setProto()', start);
const controller = start < 0 ? 'const eightPlayerGeneralPool={install(){},dispose(){}};' : source.slice(start, end);
const debugStart = source.indexOf('  function openDebugFromButton(');
const debugOpen = source.slice(debugStart, source.indexOf('  function insertDebugButton(', debugStart));
function harness(options = {}) {
  const context = vm.createContext({ native, options });
  vm.runInContext(`
    const calls=[],logs=[],buttons=[];
    const listeners=new Map();
    const window={XC:{isDebug:options.debug!==false},
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
      removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
      dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);}};
    class CustomEvent {constructor(type,init){this.type=type;this.detail=init.detail;}}
    class Events {
      constructor(){this.events=new Map();}
      on(type,owner,fn){this.events.set(type,{owner,fn});}
      off(type,owner,fn){if(this.events.get(type)?.fn===fn)this.events.delete(type);}
      emit(type){this.event(type,this);}
      event(type,value){const e=this.events.get(type);e?.fn.call(e.owner,value);}
      hasListener(type){return this.events.has(type);}
    }
    const Laya={EventDispatcher:Events};
    class Node extends Events {
      constructor(){super();this.width=100;this.height=28;this.visible=true;this.children=[];
        this.drawContaniers=[];this.textureList=[];this._originalChildSizes=new Map();
        this._originalChildPositions=new Map();this._originalChildFontSizes=new Map();}
      addChild(node){if(!(node instanceof Node))throw TypeError('addChild requires a Sprite');
        this.children.push(node);node.parent=this;return node;}
      pos(x,y){this.x=x;this.y=y;}
      size(w,h){this.width=w;this.height=h;}
      removeSelf(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}
      destroy(){this.destroyed=true;}
      InitSkin(...skins){this.skins=skins;}
      RemoveRedPoint(){this.redRemoved=true;}
      invalidateSort(){}
      globalToLocal(point){return {x:point.x-(this.x||0),y:point.y-(this.y||0)};}
      UpdateBtnStatus(){} OnUpdateBtnStatus(){} UpdateTeamInfo(){} OnUpdateInfoTxt(){} resetPos(){}
    }
    const uni=Base=>class extends Base {
      constructor(){super();this._rx={value:0};this._ry={value:0};this._rWidth={value:100};this._rHeight={value:28};}
      get x(){return this._rx.value;}get y(){return this._ry.value;}
      get width(){return this._rWidth.value;}get height(){return this._rHeight.value;}
      get visible(){return this.isVisible!==false;}set visible(value){this.isVisible=value;}
      Dispose(){this.disposed=true;this.events.clear();}
    };
    const MOt={D(){}},j_={SORT_BASE:100000},fkt=class{};
    class z_ extends Events {
      constructor(){super();this.mouseEnabled=true;this.alpha=1;this.width=100;this.height=28;this.texture={width:100,height:28};}
      get renderVisible(){return this.parentContainer?.visible!==false;}
      get renderX(){return this.parentContainer?.renderX||0;}get renderY(){return this.parentContainer?.renderY||0;}
      get renderWidth(){return this.width;}get renderHeight(){return this.height;}
      draw(render){this.render=render;}
      resetVisible(){}
      clear(){this.render=null;this.events.clear();}
    }
    ${native.flatContainerClass}
    // qN -> $b -> W$t are ordinary Sprites. Only the hall's j_ base can draw flat controls.
    class RenderHost extends Node {
      ${native.renderHostConstructor}
      onSizeChanged(){}
      graphics={cmds:[]};
    }
    Object.assign(RenderHost.prototype,{${native.flatRendering.addDrawChild},${native.flatRendering.removeDrawChild},
      ${Object.values(native.renderHostMouse).join(',')}});
    class Button extends vU {
      constructor(){super();buttons.push(this);this.background=new z_;this.addDrawChild(this.background);this.enabled=true;}
      InitSkin(...skins){this.skins=skins;}
      RemoveRedPoint(){this.redRemoved=true;}
      get interactive(){return this.background.events.has('click');}
      cancelClickDarkenPendingClear(){}
      onOver(){this.phase='over';}onOut(){this.phase='out';}onDown(){this.phase='down';}onUp(){this.phase='up';}
      ${native.flatRendering.Draw}
      ${native.flatRendering.clear}
      ${native.flatRendering.addEventListener}
      ${native.flatRendering.removeEventListener}
      ${native.flatRendering.onClick}
    }
    const U={MODEL_EIGHT_PEOPLE:156,MODEL_FIVE_PEOPLE:141,SECTION_2:2,SECTION_3:3};
    const _kt={gameWidth:native.sceneLayoutEvidence.acceptedViewport.width,
      gameHeight:native.sceneLayoutEvidence.acceptedViewport.height,getFixHeightValue:v=>v};
    const Dbt={Lv10:10}, _jt={BTN_TYPE_START:1,BTN_TYPE_READY:2,BTN_TYPE_CANCLE:3};
    const manager={IsMatching:false,enterPageTypeID:options.matchContext?156:0,sectionKind:options.ordinaryStart?undefined:options.matchSection??3,
      ${native.matchingContextEvidence.getters.join(',')},${native.matchingContextEvidence.clearPageTypeID}},thi={I:()=>manager};
    const woi=class extends Node{constructor(){super();this.CancelBtn={};}},ajt=Node,e$t=Node,ujt=Node,Loi=Node,$$t=Node;
    class W$t extends Node {
      constructor(){super();this.nativeCalls=[];this.tmManager={IsSelfLeader:true};}
      ${native.sceneLayoutEvidence.measure}
      addSceneRes(){} createTopUI(){this.topView=new Node();this.addChild(this.topView);}
      createChildren(){this.measure();this.nativeCalls.push('create');this.createTopUI();this.startBtn=new Node();this.cancelBtn=new Node();
        this.toolBar=new Node();this.chatViewUI=new Node();this.matchEffect=new Node();this.matchEffect.visible=false;}
      updateTeamInfo(){} OnStageResize(...args){this.nativeCalls.push(['resize',...args]);if(options.nativeError)throw Error('native failure');this.measure();return 77;}
      destroy(...args){this.nativeCalls.push(['destroy',...args]);super.destroy();return 99;}
    }
    ${native.fivePlayerClass}
    ${native.eightPlayerClass}
    if(options.nativeTarget===false)a7i.prototype.onTrueMkReq=undefined;
    Object.assign(Laya,{Event:{CLICK:'click',REMOVED:'removed',MOUSE_UP:'up',MOUSE_OVER:'over',MOUSE_MOVE:'move',
        ROLL_OVER:'roll',ROLL_OUT:'rollout',MOUSE_DOWN:'down',MOUSE_OUT:'out',DOUBLE_CLICK:'double'},EventDispatcher:Events,
      Point:class{constructor(x,y){this.x=x;this.y=y;}},
      ClassUtils:{getClass:name=>options.missingClass?null:name==='BaRenSFScene'?a7i:null},
      Tween:{to(){},clearAll(){}},timer:{clearAll(){}},Browser:{window:{isDebug:false}},
      superGetter:(Type,obj,key)=>Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Type.prototype),key).get.call(obj),
      superSetter:(Type,obj,key,value)=>Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Type.prototype),key).set.call(obj,value),
      Ease:{bounceOut(){}},Handler:{create(){}}});
    const current={modeId:156,groupId:3};
    class NativeContext {${native.gameContextEvidence.methods.join('\n')}}
    Object.defineProperties(NativeContext,{mode_type:{get:()=>current.modeId},groupID:{get:()=>current.groupId}});
    const gameContext=NativeContext;
    if(options.engineContext)Laya.Browser.window.GameContext=gameContext;
    if(options.pageContext)window.GameContext=gameContext;
    const laya={scene:null,class:name=>name==='GameContext'&&!options.missingContext?gameContext:null};
    const dt={I:()=>({A:(...args)=>calls.push(args)})},Zni={IsU3d:false,IsLayaWeb:true};
    const eJ={GetGameGeneralModelByGeneralTab:()=>options.noConfig?0:1};
    const zOt={I:()=>({ReportClickBehavior(){}})},Yz={jiangchi:'jiangchi'};
    const poolManager={${native.openPool}},uhi={I:()=>poolManager};
    class HallView extends RenderHost {
      getTopBtnByName(){return options.missingTemplate?null:new Button();}
      ${native.hallClick}
    }
    const hall=new HallView();
    const appendLocalSkinDebugLine=(line,force,channel)=>{if(window.XC.isDebug)logs.push({line,force,channel});};
    window.__xcPoolDiagnosticSink=(line,force,channel)=>{if(window.XC.isDebug)logs.push({line,force,channel});};
    ${options.noCore ? 'const eightPlayerGeneralPool={install(){},dispose(){}};' : controller}
    const ensureLocalSkinDebugPanel=()=>{},installLocalSkinDebugResponseHook=()=>{},closeLocalSkinDebugPanel=()=>{},setDebugSwitchState=()=>{},getLocalSkinDebugState=()=>({});
    ${debugOpen}
    globalThis.h={calls,logs,buttons,current,viewport:_kt,laya,Laya,NativeContext,hall,manager,window,listeners,controller:eightPlayerGeneralPool,Node,RenderHost,Button,a7i,Coi,
      openDebug(checked=true){openDebugFromButton({checked});},
      diagnose(){const detail={source:'test',handled:false};window.dispatchEvent(new CustomEvent('xc:eight-player-general-pool-diagnose',{detail}));return detail;},
      install(){eightPlayerGeneralPool.install(hall);},
      create(Type=a7i){const s=new Type();laya.scene=s;s.createChildren();return s;},
      host(s){return s.children.find(n=>n instanceof RenderHost);},
      entry(s){return this.host(s)?.drawContaniers.find(n=>n instanceof Button);},
      mouse(s,type='click',dx=2,dy=2){const host=this.host(s);host.event(type,{currentTarget:host,stageX:host.x+dx,stageY:host.y+dy});},
      click(s){this.mouse(s);}};
  `, context);
  return context.h;
}
let passed = 0;
function test(name, run) { run(); passed++; process.stdout.write('PASS '+name+'\n'); }
test('native eight-player page gains exactly one pool entry; title stays hidden', () => {
  const h=harness();h.install();const s=h.create();
  assert.equal(typeof s.addDrawChild,'undefined');
  assert(h.entry(s));assert.equal(s.topView.visible,false);assert.equal(h.entry(s).visible,true);
  h.install();s.OnStageResize('size');s.OnStageResize('size');
  assert.equal(s.children.filter(n=>n instanceof h.RenderHost).length,1);
  assert.equal(h.host(s).drawContaniers.filter(n=>n instanceof h.Button).length,1);
  assert.equal(h.entry(s).drawed,true);assert.equal(h.entry(s).interactive,true);
  assert.equal(h.host(s).x,933);assert.equal(h.host(s).y,61);
  assert(s.nativeCalls.some(v=>Array.isArray(v)&&v[0]==='resize'));
});
test('click follows native eligibility and eight-player ExtendGeneralPoolWindow routing', () => {
  const h=harness();h.install();const s=h.create();h.click(s);
  assert.deepEqual(Array.from(h.calls[0]),['ExtendGeneralPoolWindow',156,3]);
  h.current.groupId=7;h.click(s);assert.equal(h.calls[1][2],7);
  const unavailable=harness({noConfig:true});unavailable.install();const t=unavailable.create();unavailable.click(t);
  assert.equal(unavailable.calls.length,0);
});
test('matching entry remains visible; success, native hide and restoration follow page state', () => {
  const h=harness();h.install();const s=h.create();s.isMatching=true;s.OnStageResize();
  assert.equal(h.entry(s).visible,true);s.setOtherUIVisible(false);assert.equal(h.entry(s).visible,false);
  h.click(s);assert.equal(h.calls.length,0);s.setOtherUIVisible(true);assert.equal(h.entry(s).visible,true);
  assert.equal(h.host(s).visible,true);
  s.matchSuccess=true;s.OnStageResize();assert.equal(h.entry(s).visible,false);
  assert.equal(h.host(s).visible,false);
  s.matchSuccess=false;s.matchSucView=new h.Node();s.OnStageResize();assert.equal(h.entry(s).visible,false);
});
test('five-player page is untouched and callbacks cannot open a pool after scene change', () => {
  const h=harness();h.install();const s=h.create();const t=h.create(h.Coi);
  assert.equal(h.entry(t),undefined);h.click(s);assert.equal(h.calls.length,0);
});
test('destroy cleans the button and listener; new page receives its own button', () => {
  const h=harness();h.install();const s=h.create(),b=h.entry(s),host=h.host(s);assert.equal(s.destroy('arg'),99);
  assert.equal(b.disposed,true);assert.equal(b.events.size,0);assert.equal(b.render,null);assert.equal(b.interactive,false);
  assert.equal(host.destroyed,true);assert.equal(host.parent,null);
  const t=h.create();assert(h.entry(t));assert.notEqual(h.entry(t),b);
});
test('dispose removes owned hooks without replacing later wrappers', () => {
  const h=harness();h.install();const s=h.create(),b=h.entry(s),inner=h.a7i.prototype.OnStageResize;
  const later=function(...args){return inner.apply(this,args);};h.a7i.prototype.OnStageResize=later;
  h.controller.dispose();assert.equal(b.disposed,true);assert.equal(h.a7i.prototype.OnStageResize,later);
  s.OnStageResize();assert.equal(h.entry(s),undefined);assert.equal(Object.hasOwn(h.a7i.prototype,'createChildren'),false);
});
test('missing native page is skipped with typed in-app diagnostics', () => {
  const h=harness({missingClass:true});h.install();assert(h.logs.some(row=>/跳过/.test(row.line)));
  assert(h.logs.every(row=>row.force===false&&row.channel==='debug'&&/八人将池/.test(row.line)));
});
test('native exceptions keep their original propagation', () => {
  const h=harness({nativeError:true});h.install();const s=h.create();assert.throws(()=>s.OnStageResize(),/native failure/);
});
test('failed drawing clears the flat control and reports through the debug window', () => {
  const h=harness();h.RenderHost.prototype.addDrawChild=function(){};h.install();const s=h.create();
  assert.equal(h.entry(s),undefined);
  assert.equal(h.host(s),undefined);
  assert.equal(h.buttons.at(-1).disposed,true);
  assert.equal(h.buttons.at(-1).render,null);
  assert.match(h.logs.at(-1).line,/显示失败.*未接入绘图层/);
  assert.equal(h.logs.at(-1).channel,'debug');assert.equal(h.logs.at(-1).force,false);
});
test('late installation mounts the already-created start page without rebuilding it', () => {
  const h=harness(),s=h.create();assert.equal(h.entry(s),undefined);
  h.install();assert(h.entry(s));h.click(s);assert.equal(h.calls.length,1);
  assert.equal(s.nativeCalls.filter(v=>v==='create').length,1);
});
test('native evidence keeps the matching scene separate from the hall flat renderer', () => {
  assert.equal(native.renderHostEvidence.sceneInheritance.at(-1).declaration,'class qN extends Laya.Sprite');
  assert(native.renderHostEvidence.sceneInheritance.every(row=>!row.hasOwnAddDrawChild&&!row.hasOwnRemoveDrawChild));
  const h=harness();assert.equal(typeof h.a7i.prototype.addDrawChild,'undefined');
  assert.equal(typeof h.hall.addDrawChild,'function');
});
test('missing hall template is skipped and can be installed when the template becomes available', () => {
  const h=harness({missingTemplate:true});h.install();const s=h.create();assert.equal(h.entry(s),undefined);
  assert.match(h.logs.at(-1).line,/大厅按钮=false/);
  h.hall.getTopBtnByName=()=>new h.Button();h.install();assert(h.entry(s));
});
test('missing flat rendering capability skips installation without requiring it on the scene', () => {
  const h=harness();h.RenderHost.prototype.removeDrawChild=undefined;h.install();
  assert.equal(h.entry(h.create()),undefined);assert.match(h.logs.at(-1).line,/跳过/);
});
test('a drawing exception cleans the host and retains the original diagnostic', () => {
  const h=harness();h.RenderHost.prototype.addDrawChild=function(){throw Error('draw failure');};
  h.install();const s=h.create();assert.equal(h.host(s),undefined);
  assert.equal(h.buttons.at(-1).disposed,true);assert.match(h.logs.at(-1).line,/显示失败 draw failure/);
});
function snapshot(h){const line=h.logs.filter(row=>row.line.startsWith('[八人将池] inspect ')).at(-1);assert(line);return JSON.parse(line.line.slice('[八人将池] inspect '.length));}
test('opening debug late samples the current page without installing or recreating anything', () => {
  const h=harness({debug:false});h.controller.start?.();h.install();const s=h.create(),b=h.entry(s),count=h.buttons.length;
  assert.equal(h.logs.length,0);h.openDebug();const info=snapshot(h);  assert.equal(info.phase,'installed');assert.equal(info.attempts,1);assert.equal(info.current.isEightPlayer,true);
  assert.equal(info.current.startUI,true);assert.equal(info.entry.drawed,true);assert.equal(info.entry.renderMatchesHost,true);
  assert.equal(info.hookCalls.createChildren,1);assert.equal(h.buttons.length,count);assert.equal(h.entry(s),b);assert.equal(h.calls.length,0);
  assert(!h.logs.some(row=>row.line.includes('inspect:request')));
  assert(!h.logs.some(row=>/create:start|按钮已绘制/.test(row.line)));
});
test('debug open distinguishes a controller created before setProto from an unstarted core', () => {
  const h=harness({debug:false});h.openDebug();assert.equal(snapshot(h).phase,'created');assert.equal(snapshot(h).attempts,0);
  const missing=harness({debug:false,noCore:true});missing.openDebug();
  assert(!missing.logs.some(row=>/八人将池/.test(row.line)));
});
test('skipped installation reports exact missing capabilities after debug was initially off', () => {
  const h=harness({debug:false,missingTemplate:true});h.controller.start();h.install();h.create();h.openDebug();const info=snapshot(h);
  assert.equal(info.phase,'skipped');assert.equal(info.installed,false);assert.equal(info.capabilities.template,false);
  assert.equal(info.entry,null);assert.equal(info.attempts,1);
});
test('missing contexts and an unverified native target leave a visible button but reject the click', () => {
  const h=harness({missingContext:true,nativeTarget:false});h.install();const s=h.create();assert(h.entry(s));assert.equal(h.entry(s).visible,true);
  h.click(s);assert(h.logs.some(row=>/click:skip.*context-unavailable/.test(row.line)));h.diagnose();const info=snapshot(h);
  assert.equal(info.context.available,false);assert.equal(info.entry.drawed,true);assert.equal(h.calls.length,0);
});
test('snapshots expose dimensions, ancestor clipping, hidden parents and missing textures', () => {
  const h=harness();h.install();const s=h.create(),host=h.host(s);s.visible=false;s.alpha=0;s.scrollRect={x:1,y:2,width:20,height:30};
  h.entry(s).background.texture=null;
  host.width=0;h.diagnose();const info=snapshot(h),nodes=info.entry.hostChain.nodes;
  assert.equal(nodes[0].width,0);assert.equal(nodes[1].visible,false);assert.equal(nodes[1].alpha,0);
  assert.equal(nodes[1].scrollRect.width,20);assert.equal(info.entry.texture,null);
});
test('steady resizes do not repeat state logs; snapshots do not call layout', () => {
  const h=harness();h.install();h.create();h.logs.length=0;
  h.laya.scene.OnStageResize();const afterFirst=h.logs.length;h.laya.scene.OnStageResize();assert.equal(h.logs.length,afterFirst);
  const count=h.buttons.length,resizeCount=h.laya.scene.nativeCalls.length;h.diagnose();h.diagnose();
  assert.equal(h.buttons.length,count);assert.equal(h.laya.scene.nativeCalls.length,resizeCount);
});
test('debug off and disposal leave diagnostics silent and remove the event listener', () => {
  const h=harness({debug:false});h.install();h.create();assert.equal(h.diagnose().handled,false);assert.equal(h.logs.length,0);
  h.controller.dispose();h.window.XC.isDebug=true;assert.equal(h.diagnose().handled,false);
  assert.equal(h.listeners.get('xc:eight-player-general-pool-diagnose').size,0);
});
test('diagnostic getters cannot remove a healthy button or change native resize results', () => {
  const h=harness();h.install();const s=h.create(),host=h.host(s),b=h.entry(s);
  Object.defineProperty(host,'scrollRect',{get(){throw Error('diagnostic getter failure');}});
  assert.equal(s.OnStageResize(),undefined);assert.equal(h.entry(s),b);assert.equal(host.destroyed,undefined);
  h.diagnose();assert.match(snapshot(h).entry.error,/diagnostic getter failure/);
});
test('native exceptions and installation failures are retained without swallowing the original error', () => {
  const h=harness(),failure=new Error('exact native failure');h.Coi.prototype.OnStageResize=()=>{throw failure;};
  h.install();const s=h.create();assert.throws(()=>s.OnStageResize(),error=>error===failure);
  h.diagnose();assert.equal(snapshot(h).lastFailure,'exact native failure');
  assert(h.logs.some(row=>/native:error.*OnStageResize/.test(row.line)));
  const broken=harness();broken.hall.getTopBtnByName=()=>{throw failure;};
  assert.throws(()=>broken.install(),error=>error===failure);broken.diagnose();
  assert.equal(snapshot(broken).phase,'install-error');assert.equal(snapshot(broken).lastFailure,'exact native failure');
});
test('missing facade reads native engine export and opens the original pool for the current group', () => {
  const h=harness({missingContext:true,engineContext:true});h.install();const s=h.create();assert(h.entry(s));h.click(s);
  assert.deepEqual(Array.from(h.calls[0]),['ExtendGeneralPoolWindow',156,3]);
  h.current.groupId=7;h.click(s);assert.equal(h.calls[1][2],7);h.diagnose();assert.equal(snapshot(h).context.source,'engine-export');
});
test('invalid truthy or throwing facade cannot mask a usable native export', () => {
  for(const throwing of [false,true]){
    const h=harness({engineContext:true});h.laya.class=()=>{if(throwing)throw Error('facade failed');return {GetModeType:()=>156,GetGroupID:()=>'3'};};
    h.install();const s=h.create();h.click(s);assert.equal(h.calls.length,1);h.diagnose();
    const context=snapshot(h).context;assert.equal(context.source,'engine-export');assert.equal(context.candidates[0].valid,false);
  }
});
test('late native context is reread on click without recreating the button', () => {
  const h=harness({missingContext:true,nativeTarget:false});h.install();const s=h.create(),button=h.entry(s);h.click(s);assert.equal(h.calls.length,0);
  h.Laya.Browser.window.GameContext=h.NativeContext;h.click(s);assert.equal(h.calls.length,1);assert.equal(h.entry(s),button);
});
test('page export is independently validated and invalid identifiers never open a pool', () => {
  const h=harness({missingContext:true,pageContext:true,nativeTarget:false});h.install();const s=h.create();h.click(s);assert.equal(h.calls.length,1);
  h.diagnose();assert.equal(snapshot(h).context.source,'page-export');
  h.current.groupId=-1;h.click(s);assert.equal(h.calls.length,1);h.diagnose();assert.equal(snapshot(h).context.available,false);
});
test('host routes real coordinates through native hit testing and clears mouse listeners on removal', () => {
  const h=harness();h.install();const s=h.create(),host=h.host(s),b=h.entry(s);
  h.mouse(s,'move');assert.equal(b.phase,'over');h.mouse(s,'down');assert.equal(b.phase,'down');
  h.mouse(s,'up');assert.equal(b.phase,'up');h.mouse(s,'click',-2,-2);assert.equal(h.calls.length,0);
  h.click(s);assert.equal(h.calls.length,1);s.destroy();
  assert.equal(host.hasListener('click'),false);assert.equal(host.hasListener('move'),false);
});
test('all global exports missing uses only the active native matching-page mode and section', () => {
  const h=harness({missingContext:true,matchContext:true,matchSection:7,nativeTarget:false});h.install();const s=h.create();h.click(s);
  assert.deepEqual(Array.from(h.calls[0]),['ExtendGeneralPoolWindow',156,7]);h.diagnose();assert.equal(snapshot(h).context.source,'matching-page');
  h.manager.sectionKind=3;h.click(s);assert.equal(h.calls[1][2],3);
  h.manager.ClearPageTypeID();h.click(s);assert.equal(h.calls.length,2);
});
test('matching-page fallback rejects another mode, invalid section and a stale scene', () => {
  const h=harness({missingContext:true,matchContext:true,nativeTarget:false});h.install();const s=h.create();
  h.manager.enterPageTypeID=141;h.click(s);assert.equal(h.calls.length,0);
  h.manager.enterPageTypeID=156;h.manager.sectionKind=-1;h.click(s);assert.equal(h.calls.length,0);
  h.manager.sectionKind=3;h.create(h.Coi);h.click(s);assert.equal(h.calls.length,0);
});
test('matching-page context preserves native pool eligibility and rejects an unentered page', () => {
  const h=harness({missingContext:true,matchContext:true,noConfig:true,nativeTarget:false});h.install();const s=h.create();h.click(s);
  assert.equal(h.calls.length,0);assert(h.logs.some(row=>/click:dispatch.*matching-page/.test(row.line)));
  h.manager.enterPageTypeID=0;h.click(s);assert(h.logs.some(row=>/click:skip.*context-unavailable/.test(row.line)));
});
test('missing native mouse dispatcher capability skips a noninteractive renderer explicitly', () => {
  const h=harness();h.RenderHost.prototype.addClick=undefined;h.install();const s=h.create();assert.equal(h.entry(s),undefined);
  h.diagnose();assert.deepEqual(Array.from(snapshot(h).capabilities.missingHostMouseMethods),['addClick']);
});
test('ordinary native start page opens its proven pool even with no global or manager context', () => {
  const h=harness({missingContext:true,ordinaryStart:true,nativeTarget:true});h.install();const s=h.create();
  assert.equal(h.manager.TypeID,0);assert.equal(h.manager.Section,undefined);h.click(s);
  assert.deepEqual(Array.from(h.calls[0]),['ExtendGeneralPoolWindow',156,3]);h.diagnose();
  assert.equal(snapshot(h).context.source,'native-page-target');
});
test('native target mapping requires the exact audited native start method and honors pool eligibility', () => {
  const h=harness({missingContext:true,ordinaryStart:true,nativeTarget:true});
  h.a7i.prototype.onTrueMkReq=function(){this.adManager.Bt(1,141,0,2);};h.install();const s=h.create();h.click(s);assert.equal(h.calls.length,0);
  const denied=harness({missingContext:true,ordinaryStart:true,nativeTarget:true,noConfig:true});denied.install();const t=denied.create();denied.click(t);
  assert.equal(denied.calls.length,0);assert(denied.logs.some(row=>/click:dispatch.*native-page-target/.test(row.line)));
});
test('native target reading never invokes a start or matching request', () => {
  const h=harness({missingContext:true,ordinaryStart:true,nativeTarget:true});h.manager.Bt=()=>{throw Error('real matchmaking must not run');};
  h.install();const s=h.create();h.diagnose();h.click(s);assert.equal(h.calls.length,1);
  h.create(h.Coi);h.click(s);assert.equal(h.calls.length,1);
});
test('resize preserves configured percentage coordinates and native mouse hit testing', () => {
  const h=harness();h.install();const s=h.create(),host=h.host(s),button=h.entry(s);
  assert.equal(host.x,933);assert.equal(host.y,61);
  for(const [width,height] of [[1000,600],[1600,900],[1920,1080],[4000/3,2300/3]]){
    h.viewport.gameWidth=width;h.viewport.gameHeight=height;s.OnStageResize();
    assert(Math.abs(host.x/width-.7)<=.5/width);assert(Math.abs(host.y/height-.08)<=.5/height);
    assert.equal(h.host(s),host);assert.equal(h.entry(s),button);h.click(s);
  }
  assert.equal(h.calls.length,4);assert.equal(host.x,933);assert.equal(host.y,61);
});
test('zero or invalid sizes retain the last position; small viewports keep the button in bounds', () => {
  const h=harness();h.install();const s=h.create(),host=h.host(s);
  h.viewport.gameWidth=0;h.viewport.gameHeight=0;s.OnStageResize();assert.equal(host.x,933);assert.equal(host.y,61);
  h.viewport.gameWidth=NaN;h.viewport.gameHeight=Infinity;s.OnStageResize();assert.equal(host.x,933);assert.equal(host.y,61);
  h.viewport.gameWidth=120;h.viewport.gameHeight=32;s.OnStageResize();
  assert(host.x>=0&&host.x+host.width<=120);assert(host.y>=0&&host.y+host.height<=32);
});
assert(source.includes('eightPlayerGeneralPool.install(e);'));
assert(source.includes('eightPlayerGeneralPool.dispose();'));
process.stdout.write(passed+' matching-page checks passed\n');
