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
  'appendLocalSkinDebugLine','appendLocalSkinTabDebugLine','mobileSkins',modules + inject + '\n return nativeSkinTabs;');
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
  assert.deepEqual(before,state(view));
  const action=name=>e.body.all('button').find(el=>el.textContent===name).onclick();
  const profile=()=>Object.values(JSON.parse(prefs.get('xcTenYearVoiceBindings.v2')))[0];
  action('绑定同名与阵亡');
  assert.equal(profile().auto.sameName,true);
  assert.match(e.body.textContent,/武圣 同名 ×2/);
  assert.match(e.body.textContent,/阵亡 ×1/);
  let dest=e.body.all('select')[1];
  dest.value='skill:33';dest.onchange();action('绑定');
  const beforeAuto=profile().manual;
  assert.equal(beforeAuto['skill:33'].clips.length,1);
  action('指定随机');action('未匹配随机');action('取消同名与阵亡');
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
  action('恢复原声');assert.equal(profile(),undefined);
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
  h.window.localStorage={getItem:key=>({mainVol:'60',generalVol:'9'})[key]??null};
  play();assert.equal(e.sounds.at(-1).volume,0.09);
  delete h.window.localStorage;
  e.tick();assert.ok(!e.sounds.at(-1).playing);
  play();assert.match(e.body.textContent,/声音设置暂不可用/);
  assert.match(logs.pop()[0],/未读到有效音量/);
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
(async()=>{await integration();await races();process.stdout.write('PASS assembled picker, read-only voice controls, M10-M12, lifecycle and playback failures\n')})()
  .catch(error=>{process.stderr.write(error.stack);process.exitCode=1;});
