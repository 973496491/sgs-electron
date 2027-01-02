// Exercise the assembled host, real picker methods and a controlled media/DOM boundary.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { harness } = require('./native-skin-tabs.cjs');
const create = require('../src/features/ten-year-voice');
const root = process.env.XC_TEN_YEAR_ROOT;
const source = fs.readFileSync(root ? path.join(root, '三国杀打小抄.js') :
  path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8');
const between = (a,b) => {
  const start = source.indexOf(a), end = source.indexOf(b,start);
  assert(start >= 0 && end > start);
  return source.slice(start,end);
};
const modules = between('  // BEGIN GENERATED MODULE: ten-year-voice-catalog','  // END GENERATED MODULE: native-skin-tabs');
const inject = between('  const tenYearVoiceLibrary = createTenYearVoiceLibrary(', '  window.__xcNativeSkinTabs = nativeSkinTabs;');
const boot = new Function('window','document','tenYearNative','nativeSkinLink','getNativeSkinGroups','getNativeSkinLabels',
  'appendLocalSkinDebugLine','appendLocalSkinTabDebugLine','mobileSkins','const inheritedSkinPreferences=window.localStorage;\n' + modules + inject + '\n return nativeSkinTabs;');
const wait = () => new Promise(r=>setTimeout(r,5));
async function until(predicate) {
  for (let i=0;i<300;i++) { if (predicate()) return; await wait(); }
  throw Error('timeout waiting for view');
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {resolve,reject,promise};
}
class Element {
  constructor(tag) { this.tag=tag;this.children=[];this.attributes={};this.value=''; }
  set textContent(text) { this.text=text; this.children=[]; }
  get textContent() { return (this.text||'')+this.children.map(c=>c.textContent).join(''); }
  get isConnected() { return this.tag==='body'||!!this.parent?.isConnected; }
  appendChild(child) { this.children.push(child);child.parent=this; }
  attachShadow(){return this;}
  setAttribute(key,v){this.attributes[key]=v;}
  removeAttribute(key){delete this[key];}
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
  contains(target){return this===target||this.children.some(c=>c.contains(target));}
  focus(){}
  all(tag){return [...(this.tag===tag?[this]:[]),...this.children.flatMap(c=>c.all(tag))];}
}
function environment(){
  const sounds=[], timers=new Map(), listeners=new Map(), errors=[];
  const body=new Element('body'), context={scene:{},selfSeat:{},account:4};
  const sets={MainClose:false,GeneralClose:false,MainVol:78,GeneralVol:27,OtherClose:false,OtherVol:14};
  const game={IsLayaMobile:false};
  const manager=name=>name==='SettingManager'?{SoundSets:sets}:name==='GameContext'?game:null;
  const document={body,createElement(tag){
    const e=new Element(tag);
    if(tag==='audio'){
      Object.assign(e,deferred(),{play(){this.playing=true;return this.promise;},pause(){this.playing=false;},load(){}});
      sounds.push(e);
    }
    return e;
  },addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:(k,f)=>{if(listeners.get(k)===f)listeners.delete(k);}};
  let sequence=0;
  const set=(fn,ms)=>{timers.set(++sequence,{fn,ms});return sequence;};
  const window={atob,Blob,Response,DecompressionStream,setTimeout:set,setInterval:set,
    clearTimeout:k=>timers.delete(k),clearInterval:k=>timers.delete(k),__xcGetLocalSkinScene:()=>context};
  function tick(ms=200){for(const task of [...timers.values()])if(task.ms===ms)task.fn();}
  const options={window,document,getContext:()=>context,manager,log:t=>errors.push(t)};
  return {window,document,body,sounds,sets,game,manager,timers,listeners,context,errors,tick,options};
}
function currentSelect(e,key){
  const el=e.body.all('select')[0];
  assert.ok(el.children.some(c=>c.value===key));
  el.value=key;el.onchange();
}
const clips=e=>e.body.all('button').filter(b=>b.attributes['aria-label']);
function state(view) {return [view.clickCheck,view.closeSelectSkinId,view.closeSelectDynamicState,view.commits,...view.sent];}

async function pairedPicker(){
  const {readCatalog,pack}=require('./skin-catalog-voice.cjs');
  const data=readCatalog(),e=environment();
  let install;
  const wired=new Function('window','document','tenYearNative','nativeSkinLink','getNativeSkinGroups','getNativeSkinLabels',
    'appendLocalSkinDebugLine','appendLocalSkinTabDebugLine','mobileSkins','connect',
    'const inheritedSkinPreferences=window.localStorage;\n'+modules+inject+'\nconnect(tenYearVoiceLibrary);return nativeSkinTabs;');
  const fg=n=>require(root?path.join(root,'modules/features',n):'../src/features/'+n);
  const h=harness({skins:{688:[{skinID:68801,generalID:688,skinname:'原生'}]},createTabs(args){
    Object.assign(args.window,e.window);
    args.window.__xcLayaFacade=n=>e.manager(n)||args.laya(n);
    args.window.XC={initMap:{voiceTargets:{688:[{id:101,name:'惩魄'}]}}};
    args.window.localStorage={getItem(){return null;},setItem(){throw Error('unexpected preference change')}};
    const extension=fg('ten-year-native')({window:args.window,storage:args.window.localStorage,
      getContext:()=>e.context,getAvatars:()=>[],catalog:fg('ten-year-static-catalog')(),
      dynamicCatalog:fg('ten-year-dynamic-catalog')(),dynamic:{prepare(){},attach(){},detach(){},reset(){}},
      installVoiceCatalog:payload=>install(payload)});
    return wired(args.window,e.document,extension,args.link,()=>args.groups,()=>args.labels,()=>{},args.log,null,
      lib=>{install=lib.install});
  }});
  h.tabs.attach();
  const first=h.open(688,true,'ChangeSkinWindow');
  assert(!h.tabs.status().tabs.some(x=>x.label==='冥赵云'));
  h.tabs.stageCatalog({ten:{rows:[...data.catalog.skins,...data.dynamicCatalog],remove:[],
    versions:data.catalog.versions,voice:pack(data.voice)}});
  assert(!h.tabs.status().tabs.some(x=>x.label==='冥赵云'),'freeze active window');
  first.win.Close();await wait();
  const {win,view}=h.open(688,true,'ChangeSkinWindow');
  const tab=h.tabs.status().tabs.find(t=>t.label==='冥赵云');assert(tab);
  h.tabs.selectTab(tab.key);
  const button=win.children.find(x=>x.name==='xcSkinTabs').children.find(x=>x.name==='xcTenYearVoiceButton');
  button.click();
  for(const key of ['1256101','dynamic:8256101']){
    currentSelect(e,key);
    await until(()=>clips(e).length===7);
    for(const skill of ['惩魄','冥袭','黯击','阵亡'])assert(e.body.textContent.includes(skill));
    assert(!e.body.textContent.includes('本皮肤暂无台词记录'));
  }
  assert.deepEqual(view.sent,[]);
  h.tabs.detach();
}
async function integration(){
  const e=environment(), writes=[], logs=[];
  const fg = n => require('../src/features/'+n);
  const h=harness({
    skins:{2:[{skinID:23,generalID:2,skinname:'原生'}]},
    createTabs(args){
      Object.assign(args.window,e.window);
      args.window.__xcLayaFacade=n=>e.manager(n)||args.laya(n);
      const extension=fg('ten-year-native')({window:args.window,storage:{getItem(){return null;},setItem(k){writes.push(k);}},
        getContext:()=>e.context,getAvatars:()=>[],catalog:fg('ten-year-static-catalog')(),
        dynamicCatalog:fg('ten-year-dynamic-catalog')(),dynamic:{prepare(){},attach(){},detach(){},reset(){}}});
      return boot(args.window,e.document,extension,args.link,()=>args.groups,()=>args.labels,(...args)=>logs.push(args),args.log);
    }
  });
  const prefs=new Map();
  h.window.localStorage={getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)};
  h.window.XC={initMap:{voiceTargets:{2:[{id:33,name:'武圣'}]}}};
  h.tabs.attach();
  const {win,view}=h.open(2);
  const bar=win.children.find(x=>x.name==='xcSkinTabs');
  const button=bar.children.find(x=>x.name==='xcTenYearVoiceButton');
  assert.ok(button.visible);
  const before=state(view);
  assert.ok(button.dispatch('mousedown').stopped && button.dispatch('mouseup').stopped && button.click().stopped);
  currentSelect(e,'dynamic:700201');
  await until(()=>clips(e).length===3);
  assert.equal(e.sounds.length,0);
  assert.ok(e.body.textContent.includes('武圣')&&!e.body.textContent.includes('义绝'));
  assert.match(e.body.textContent,/武圣 同名 ×2/);
  assert.equal(prefs.size,0);
  assert.deepEqual(before,state(view));
  const action=name=>e.body.all('button').find(el=>el.textContent===name).onclick();
  const profile=()=>Object.values(JSON.parse(prefs.get('xcTenYearVoiceBindings.v2')))[0];
  action('取消同名与阵亡');
  action('绑定同名与阵亡');
  assert.equal(profile().auto.sameName,true);
  assert.match(e.body.textContent,/武圣 同名 ×2/);
  assert.match(e.body.textContent,/阵亡 ×1/);
  let dest=e.body.all('select')[1];
  dest.value='skill:33';dest.onchange();action('绑定');
  const beforeAuto=profile().manual;
  assert.equal(beforeAuto['skill:33'].clips.length,1);
  action('指定随机');action('未匹配随机');assert.equal(profile().auto.randomUnmatched,false);
  action('未匹配随机');action('取消同名与阵亡');
  assert.deepEqual(profile().manual,beforeAuto);
  assert.deepEqual(profile().auto,{sameName:false,randomUnmatched:true,randomTargets:['skill:33']});
  assert.match(e.body.textContent,/手动 ×1（覆盖指定随机）/);
  action('关闭');button.click();currentSelect(e,'dynamic:700201');
  await until(()=>clips(e).length===3);
  dest=e.body.all('select')[1];dest.value='skill:33';dest.onchange();
  assert.match(e.body.textContent,/手动 ×1（覆盖指定随机）/);
  action('解除手动');assert.match(e.body.textContent,/武圣 指定随机 ×2/);
  assert.deepEqual(profile().manual,{});
  dest.value='hurt:33';dest.onchange();action('绑定');
  assert.equal(profile().manual['hurt:33'].clips.length,1);
  assert.equal(e.body.all('button').find(el=>el.textContent==='指定随机').disabled,true);
  action('解绑');assert.ok(!profile().manual['hurt:33']);
  action('停用配音');assert.equal(profile().enabled,false);
  action('启用配音');assert.equal(profile().enabled,true);
  action('恢复原声');assert.equal(profile().enabled,false);
  assert.deepEqual(profile().manual,{});
  assert.equal(profile().auto.randomTargets.length,0);
  action('启用配音');assert.equal(profile().enabled,true);
  assert.equal(prefs.size,1);
  assert.deepEqual(before,state(view));
  assert.equal(e.sounds.length,0);
  const play=()=>clips(e)[0].onclick();
  // The desktop client dispatches LEVEL_CHANGE on a separate bus, not on Self.
  // The skin and setting managers inherit the same static registry.
  const facade=h.window.__xcLayaFacade;
  h.window.__xcLayaFacade=name=>name==='SettingManager'?undefined:facade(name);
  class BaseManager { static managerList=[]; }
  class SkinManager extends BaseManager {}
  class Settings extends BaseManager {
    get SoundSets(){return this.soundSets;}
  }
  Object.setPrototypeOf(h.manager,SkinManager.prototype);
  const settings=new Settings();
  settings.soundSets={MainClose:false,GeneralClose:false,MainVol:43,GeneralVol:23};
  BaseManager.managerList.push(h.manager,{get SoundSets(){throw Error('not ready');}},settings);
  play();
  assert.equal(e.sounds.at(-1)?.volume,0.23,e.body.all('footer')[0].textContent);
  settings.soundSets={mainClose:'0',generalClose:'0',mainVol:'14',generalVol:'55'};
  e.tick();assert.equal(e.sounds.at(-1).volume,0.14);
  settings.soundSets.generalClose='1';e.tick();assert.ok(!e.sounds.at(-1).playing);
  BaseManager.managerList.length=0;
  const values={mainClose:'0',generalClose:'0',mainVol:'65',generalVol:'31'};
  h.window.Laya.LocalStorage={getItem:key=>values[key]??null};
  play();assert.equal(e.sounds.at(-1).volume,0.31);
  values.generalVol='0';e.tick();assert.ok(!e.sounds.at(-1).playing);
  e.game.IsLayaMobile=true;
  Object.assign(values,{mobileMainVol:'24',mobileOtherVol:'38',mobileOtherClose:'0'});
  play();assert.equal(e.sounds.at(-1).volume,0.24);
  values.mobileOtherClose='1';e.tick();assert.ok(!e.sounds.at(-1).playing);
  e.game.IsLayaMobile=false;
  h.window.Laya.LocalStorage={getItem(){throw Error('unavailable');}};
  const bindingStorage=h.window.localStorage;
  h.window.localStorage={getItem:key=>({mainVol:'60',generalVol:'9'})[key]??null};
  play();assert.equal(e.sounds.at(-1).volume,0.09);
  delete h.window.localStorage;
  e.tick();assert.ok(!e.sounds.at(-1).playing);
  play();assert.match(e.body.textContent,/声音设置暂不可用/);
  assert.match(logs.pop()[0],/未读到有效音量/);
  h.window.localStorage=bindingStorage;
  h.window.__xcLayaFacade=facade;
  h.window.Laya.SoundManager={soundMuted:true};
  play();assert.match(e.body.textContent,/静音/);
  h.window.Laya.SoundManager.soundMuted=false;
  delete h.window.Laya.LocalStorage;
  e.sounds.length=0;
  e.sets.MainClose=true;play();e.sets.MainClose=false;
  e.sets.GeneralClose=true;play();e.sets.GeneralClose=false;
  e.sets.MainVol=0;play();e.sets.MainVol=78;
  assert.equal(e.sounds.length,0);
  play();
  const a=e.sounds.at(-1);
  assert.equal(a.volume,0.27);
  assert.match(a.src,/guanyu04\/GuanYu_WuSheng_01.mp3$/);
  const stale=a.onerror;
  clips(e)[1].onclick();
  const b=e.sounds.at(-1);
  assert.match(b.src,/WuSheng_02.mp3$/);
  assert.ok(!a.playing && !a.src);
  a.reject(Error('late rejection'));stale();b.resolve();await wait();
  assert.ok(b.playing && e.body.textContent.includes('试听中'));
  e.sets.MainVol=10;e.tick();assert.equal(b.volume,0.10);
  e.sets.MainClose=true;e.tick();assert.ok(!b.playing);
  e.sets.MainClose=false;e.game.IsLayaMobile=true;e.sets.MainVol=60;
  play();assert.equal(e.sounds.at(-1).volume,0.14);
  e.sounds.at(-1).onerror();
  assert.match(e.body.textContent,/重试/);
  assert.deepEqual(logs[0].slice(1),[false,'debug']);
  assert.match(logs[0][0],/^\[十周年台词\]/);
  play();e.tick(12000);assert.match(e.body.textContent,/超时/);
  play();e.sounds.at(-1).reject({name:'NotAllowedError'});await wait();assert.match(e.body.textContent,/阻止/);
  play();e.sounds.at(-1).onended();assert.match(e.body.textContent,/播放完毕/);
  assert.deepEqual(before,state(view));
  play();
  const peer=h.tabs.status().tabs.find(x=>x.label==='界关羽');
  h.tabs.selectTab(peer.key);
  assert.equal(e.body.children.length,0);
  assert.ok(e.sounds.every(s=>!s.playing));
  button.click();currentSelect(e,'dynamic:700201');
  await until(()=>e.body.textContent.includes('义绝'));
  assert.match(e.body.textContent,/界关羽/);
  dest=e.body.all('select')[1];dest.value='skill:33';dest.onchange();
  const automatic=e.body.all('button').filter(el=>/同名与阵亡|未匹配随机|指定随机/.test(el.textContent));
  assert.equal(automatic.length,3);assert.ok(automatic.every(el=>!el.disabled),'cross-page automatic controls');
  action('指定随机');assert.match(e.body.textContent,/武圣 指定随机 ×4/);
  action('指定随机');assert.match(e.body.textContent,/武圣 同名 ×2/);
  view.RefreshShareSkin();
  assert.equal(e.body.children.length,0);
  assert.equal(writes.length,0);
  assert.deepEqual(before,state(view));
  view.clickCheck=true;view.closeSelectSkinId=23;view.closeSelectDynamicState=1;
  const saved=state(view);
  button.click();e.listeners.get('keydown')({key:'Escape',stopPropagation(){},preventDefault(){}});
  assert.deepEqual(saved,state(view));
  button.click();win.destroy();
  assert.deepEqual(view.sent,[23]);
  assert.equal(e.body.children.length,0);
  for(let i=0;i<2;i++){
    h.tabs.detach();h.tabs.attach();
    const open=h.open(2);
    open.win.children.find(x=>x.name==='xcSkinTabs').children.find(c=>c.name==='xcTenYearVoiceButton').click();
    assert.equal(e.body.children.length,1);
    h.tabs.detach();
    assert.equal(e.body.children.length,0);
  }
  assert.equal(e.timers.size+e.listeners.size+writes.length,0);
}
async function races(){
  const e=environment(), tasks=[];
  const panel=create({...e.options,library:{query(){const p=deferred();tasks.push(p);return p.promise;}}});
  const open=()=>panel.open({},'甲',[{__xcTenYearEntry:'1'},{__xcTenYearEntry:'2'}],()=>true);
  open();currentSelect(e,'2');
  tasks[1].resolve({lines:[],unresolved:false});await wait();
  tasks[0].reject(Error('late'));await wait();
  assert.equal(e.errors.length,0);assert.match(e.body.textContent,/暂无台词记录/);
  e.context.account++;e.tick();
  assert.equal(e.body.children.length,0);
  open();e.context.scene={};e.tick();tasks[2].reject(Error('late'));await wait();
  assert.equal(e.errors.length+e.timers.size+e.body.children.length,0);
  open();tasks[3].reject(Error('corrupt'));await wait();
  assert.match(e.body.textContent,/重新读取/);panel.close();
  assert.equal(e.timers.size+e.listeners.size,0);
}
async function handMobile() {
  const catalog=require('../src/features/mobile-skin-catalog')();
  const makeSkins=require('../src/features/mobile-skins');
  const createLibrary=require('../src/features/ten-year-voice-library');
  const assets={url:id=>catalog.assets[id][0],image:async()=>({width:138,height:253}),read:async()=>new ArrayBuffer(4),clear(){}};
  const logs=[];
  function setup(offline) {
    const e=environment();
    const writes=[];
    e.window.localStorage={getItem(){return null;},setItem(k,v){writes.push(k);}};
    const mobile=makeSkins({window:e.window,catalog,assets,log:t=>logs.push(t),offline:offline||null});
    const library=createLibrary({window:e.window,mobile,getData:()=>{throw Error('unexpected ten year lookup');}});
    const editor=lines=>({
      options:[{id:'skill:11',name:'缮甲',text:'缮甲'},{id:'dead',name:'阵亡',text:'阵亡'},
        ...lines.some(l=>l.kind==='victory')?[{id:'victory',name:'胜利',text:'胜利'}]:[],
        ...[...new Set(lines.filter(l=>l.kind==='card').map(l=>l.title))].map(t=>({id:'card:'+t,name:'卡牌 '+t,text:'卡牌 '+t}))],
      name:'曹纯',
      current:()=>({manual:{},auto:{sameName:false,randomUnmatched:false,randomTargets:[]},enabled:false}),
      match:line=>line.kind==='card'?{id:'card:'+line.title,name:'卡牌 '+line.title,text:'卡牌 '+line.title}:
        line.kind==='victory'?{id:'victory',name:'胜利',text:'胜利'}:line.kind==='death'?{id:'dead',name:'阵亡',text:'阵亡'}:null,
      allowed:(line,target)=>!!target&&((line.kind==='card'&&target.id==='card:'+line.title)||
        (line.kind==='victory'&&target.id==='victory')||(line.kind==='death'&&target.id==='dead')),
      bound:()=>false,toggle(){},clearManual(){},setAuto(){},bindMatching:()=>0,configured:()=>false,
      plans:()=>new Map(),
      worn:()=>false,setEnabled(){},clear(){}
    });
    // Give the stub editor a complete plan map per rendered result.
    const wrapped={editor:(gid,key,label,result)=>{
      const mock=editor(result.lines);
      const plans=new Map(mock.options.map((o,i)=>[o.id,{mode:'',files:[],binding:null,eligible:false,
        invalid:0}]));
      mock.plans=()=>plans;
      return mock;
    }};
    const panel=create({...e.options,library,bindings:wrapped,mobile});
    let generation=0;
    return {e,writes,mobile,library,panel,logs,open(view,label,entries){
      return panel.open(view,label,entries,()=>true);
    }};
  }
  // 1) Mixed entries: source prefix, title distinction, grouping, audition success/failure/timeout and bind controls.
  const a=setup();
  const view={realGeneralID:3000408,clickCheck:false,closeSelectSkinId:0,closeSelectDynamicState:0,commits:[],sent:[]};
  const before=state(view);
  a.open(view,'曹纯',[{__xcMobileEntry:'cloud-3000408',skinname:'神锋靖世'},{__xcTenYearEntry:'1',skinname:'旧台词'}]);
  currentSelect(a.e,'cloud-3000408');
  await until(()=>clips(a.e).length>0);
  assert.ok(a.e.body.textContent.includes('曹纯 · 皮肤配音'));
  const options=a.e.body.all('option').map(o=>o.textContent);
  assert.ok(options.includes('手杀 · 神锋靖世'));
  assert.ok(options.includes('十周年 · 旧台词'));
  const text=a.e.body.textContent;
  assert.ok(text.includes('技能配音')&&text.includes('卡牌配音')&&text.includes('胜利配音')&&text.includes('阵亡配音'));
  assert.ok(text.includes('释卷纵马，小试吾锋！'));
  assert.ok(text.includes('天下兵锋在曹氏，曹氏兵锋虎豹骑！'));
  assert.ok(!text.includes('本句暂无文字'));
  assert.ok(text.includes('共 40 句'));
  assert.ok(a.e.body.all('button').filter(b=>b.textContent==='绑定').length===40);
  assert.ok(a.e.body.all('button').filter(b=>b.textContent==='试听').length===40);
  assert.equal(a.e.sounds.length,0);
  const firstPlay=clips(a.e)[0];
  firstPlay.onclick();
  const played=a.e.sounds.at(-1);
  assert.ok(played&&played.src.endsWith('.mp3'));
  assert.equal(played.volume,0.27);
  assert.ok(a.e.body.textContent.includes('加载中'));
  played.resolve();await wait();
  assert.ok(a.e.body.textContent.includes('试听中'));
  assert.equal(firstPlay.textContent,'重播');
  // Switching skin while a track is active stops it; late resolution is ignored.
  const oldAudio=played;
  currentSelect(a.e,'cloud-3000408');
  await until(()=>a.e.body.textContent.includes('共 40 句'));
  assert.ok(!oldAudio.playing&&!oldAudio.src);
  // Timeout and retry on the same button.
  const play=a.e.body.all('button').filter(b=>b.textContent==='试听')[0];
  play.onclick();const timed=a.e.sounds.at(-1);
  a.e.tick(12000);
  assert.ok(a.e.body.textContent.includes('加载超时，可点击重试'));
  play.onclick();const retried=a.e.sounds.at(-1);
  assert.notEqual(retried,timed);
  retried.reject({name:'NotAllowedError'});await wait();
  assert.ok(a.e.body.textContent.includes('播放被浏览器阻止，可点击重试'));
  play.onclick();const ok=a.e.sounds.at(-1);
  ok.resolve();await wait();ok.onended();
  assert.ok(a.e.body.textContent.includes('播放完毕'));
  // Clicking bind/trial never touches the native view submit/preview state.
  const bindButtons=a.e.body.all('button').filter(b=>b.textContent==='绑定');
  bindButtons[0].onclick();bindButtons[1].onclick();
  assert.deepEqual(before,state(view));
  assert.equal(a.writes.length,0);
  // Local binding controls exist for card/victory/skill/death lines.
  assert.ok(a.e.body.all('button').some(b=>b.textContent==='绑定同名与阵亡'));
  a.panel.close();
  assert.equal(a.e.timers.size+a.e.listeners.size,0);
  // 2) Unidentified lines stay playable but have no bind button.
  const online=setup();
  online.e.window.AbortController=AbortController;
  const downloads=[];
  online.mobile.online=true;
  let ready=false;
  online.mobile.audioUrl=()=>ready?'blob:verified':'';
  online.mobile.audioBytes=(_,signal)=>{
    const task=deferred();downloads.push({...task,signal});
    return task.promise.then(()=>{ready=true;});
  };
  online.open({realGeneralID:3000408},'曹纯',[{__xcMobileEntry:'cloud-3000408',skinname:'神锋靖世'}]);
  currentSelect(online.e,'cloud-3000408');
  await until(()=>clips(online.e).length>0);
  const trial=clips(online.e)[0];
  trial.onclick();
  assert(!online.e.sounds.at(-1).playing);
  downloads[0].resolve();
  await until(()=>online.e.body.textContent.includes('请再次点击试听'));
  trial.onclick();
  assert.equal(online.e.sounds.at(-1).src,'blob:verified');
  assert(online.e.sounds.at(-1).playing);
  ready=false;
  trial.onclick();
  online.panel.close();
  assert(downloads[1].signal.aborted);
  downloads[1].resolve();
  await wait();
  assert(!online.e.sounds.some(audio=>audio.playing));
  assert.equal(online.e.body.children.length,0);
  const b=setup();
  b.open({realGeneralID:205501},'孔融',[{__xcMobileEntry:'cloud-205501',skinname:'凛然重义'}]);
  currentSelect(b.e,'cloud-205501');
  await until(()=>b.e.body.textContent.includes('未识别配音'));
  assert.ok(b.e.body.textContent.includes('未识别配音仅试听，不参与绑定'));
  assert.ok(b.e.body.textContent.includes('本句暂无文字'));
  assert.ok(b.e.body.textContent.includes('覆巢之下，岂有完卵'));
  assert.equal(b.e.body.all('button').filter(x=>x.textContent==='绑定').length,1); // death line only
  assert.equal(b.e.body.all('button').filter(x=>x.textContent==='试听').length,5);
  b.panel.close();
  // 3) Offline import lacks audio: explicit hint, no playable clips, no throw.
  const c=setup({has:()=>false,url(){throw Error('offline');},bytes(){throw Error('offline');}});
  c.open({realGeneralID:205501},'孔融',[{__xcMobileEntry:'cloud-205501',skinname:'凛然重义'}]);
  currentSelect(c.e,'cloud-205501');
  await until(()=>c.e.body.textContent.includes('离线未导入此配音'));
  assert.ok(c.e.body.textContent.includes('覆巢之下，岂有完卵'));
  assert.equal(c.e.body.all('button').filter(x=>x.textContent==='试听').length,0);
  assert.equal(c.e.body.all('button').filter(x=>x.textContent==='绑定').length,0);
  assert.ok(c.e.body.all('button').some(x=>x.textContent==='恢复原声'));
  assert.match(c.e.body.textContent,/没有可用的技能配音/);
  c.panel.close();
  // 4) Unregistered source after clear() throws inside guarded preview path, not out of the click.
  const d=setup();
  const viewD={realGeneralID:3000408};
  d.open(viewD,'曹纯',[{__xcMobileEntry:'cloud-3000408',skinname:'神锋靖世'}]);
  currentSelect(d.e,'cloud-3000408');
  await until(()=>clips(d.e).length>0);
  d.mobile.clear();
  const broken=clips(d.e)[0];
  assert.doesNotThrow(()=>broken.onclick());
  assert.ok(d.e.body.textContent.includes('无法播放，可点击重试'));
  assert.ok(d.e.errors.some(t=>t.includes('配音来源无效')||t.includes('试听失败')));
  d.panel.close();
  // 5) Stale async response after close/switch is ignored and cleaned up.
  const e=environment();e.window.localStorage={getItem(){return null;},setItem(){}};
  const pending=[];let mode='ok';
  const fakeLibrary={query:(key,label)=>new Promise((resolve,reject)=>{pending.push({key,label,resolve,reject});})};
  const deferredPanel=create({...e.options,library:fakeLibrary});
  deferredPanel.open({realGeneralID:1},'曹纯',[{__xcMobileEntry:'cloud-1',skinname:'甲'},{__xcMobileEntry:'cloud-2',skinname:'乙'}],()=>true);
  currentSelect(e,'cloud-2');
  deferredPanel.close();
  assert.equal(e.timers.size+e.listeners.size,0);
  pending[0].reject(Error('late'));pending[1].resolve({lines:[{source:'cloud-2',conf:1,skill:1,title:'甲',form:0,slot:1,text:'',clips:[],refs:[['cloud-2',1]],fallback:false,kind:'skill'}],unresolved:false,version:1});
  await wait();
  assert.equal(e.body.children.length,0);
  assert.equal(e.errors.length+e.timers.size+e.listeners.size,0);
}
async function otherPlayback(){
  const code=between('  // BEGIN GENERATED MODULE: ten-year-voice-client','  // BEGIN GENERATED MODULE: skin-catalog-client');
  const [adapter,controller,view]=new Function(code+'\nreturn [createTenYearVoiceClient,createTenYearVoiceBindings,createTenYearVoice]')();
  const e=environment(),writes=[],cache=new Map(),skills=[{id:11,name:'甲技'}];
  const mixer={playSound:url=>url}, original=mixer.playSound;
  const storage=new Map();
  Object.assign(e.window,{AbortController,localStorage:{getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>{writes.push([key,value]);storage.set(key,value);}},
    Laya:{SoundManager:mixer,Loader:{getRes:k=>cache.get(k),cacheRes:(k,v)=>cache.set(k,v),clearRes:k=>cache.delete(k)}}});
  e.context.selfSeat.IsSelf=true;
  const general={CardId:9},seat={Index:2,IsSelf:false,General2:general,GetGeneralBySkillIdOnlyId:()=>general,
    PlaySkillSound(){return mixer.playSound('native',1);}};
  const target={scene:e.context.scene,self:e.context.selfSeat,key:'2:1',seat,general,id:9,name:'甲',deputy:true};
  const lines=['one','two'].map((name,i)=>({source:1,conf:1,skill:11,form:0,slot:i+1,title:'甲技',
    text:name,clips:[[name,true]],refs:[[1,1]]}));
  const library={query:async()=>({lines,version:'1'})},client=adapter(e.options);
  client.load=async url=>({url,loaded:true,audioBuffer:{}});
  function bootBindings(){
    const bindings=controller({...e.options,library,client,skins:{label:()=>target.name},getSkills:()=>skills,log:()=>{}});
    bindings.others.connect({current:t=>t===target,matches:(a,b)=>a===b,
      voiceSource:()=>({key:'2',label:'甲',revision:1})});
    return bindings;
  }
  const bindings=bootBindings();
  const panel=view({...e.options,bindings,library});
  panel.attach();bindings.others.refresh([target]);
  panel.open({realGeneralID:9},'甲',[{__xcTenYearEntry:'2',skinname:'甲'}],()=>true,{target});
  await wait();
  assert.match(e.body.textContent,/甲 副将/);
  const buttons=name=>e.body.all('button').filter(b=>b.textContent===name);
  buttons('绑定')[1].onclick();await wait();
  assert.match(e.body.textContent,/手动 ×1/);
  buttons('关闭')[0].onclick();
  for(let i=0;i<3;i++)assert.equal(seat.PlaySkillSound({ID:11,IsGeneral:true}),'two');
  bindings.others.refresh([]);
  assert.equal(seat.PlaySkillSound({ID:11,IsGeneral:true}),'native');
  panel.detach();
  assert.equal(mixer.playSound,original);
  e.context.account=888;
  const again=bootBindings();
  again.attach();again.others.refresh([target]);await wait();
  for(let i=0;i<3;i++)assert.equal(seat.PlaySkillSound({ID:11,IsGeneral:true}),'two');
  again.detach();
  assert.equal(mixer.playSound,original);
  assert.deepEqual(writes.map(x=>x[0]),['xcOtherSeatVoices.v1:9']);
  assert.equal(cache.size+e.timers.size+e.listeners.size,0);
  assert.deepEqual(e.errors,[]);
}
async function otherPanel(){
  const e=environment(),target={seat:{Index:2},id:9,name:'甲',deputy:true};
  let called=0,valid=true;
  const bindings={editor(){assert.fail('self editor');},others:{
    worn:()=>({key:'cloud-2'}),
    editor(t,key){assert.equal(t,target);assert.equal(key,'cloud-2');called++;return null;}
  }};
  const panel=create({...e.options,bindings,library:{query:async()=>({lines:[]})}});
  panel.open({realGeneralID:9},'甲',[1,2].map(i=>({__xcMobileEntry:'cloud-'+i,skinname:String(i)})),()=>valid,{target});
  await wait();assert.equal(called,1);
  valid=false;e.tick();assert.equal(e.body.children.length,0);assert.deepEqual(e.errors,[]);
}
(async()=>{await otherPlayback();await otherPanel();await integration();await races();await handMobile();await pairedPicker();
  process.stdout.write('PASS assembled picker, read-only voice controls, M10-M12, lifecycle, playback failures, mobile panel\n')})()
  .catch(error=>{process.stderr.write(error.stack);process.exitCode=1;});
