// Exercise the actual gear, DOM and preference owners in Chromium with isolated seat players.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const root = process.env.XC_TEN_YEAR_ROOT;
const feature = name => require(path.join(root || path.join(__dirname,'..'), root ? 'modules' : 'src', 'features', name));
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xc-motion-settings-'));
const file = path.join(dir,'index.html');
async function exercise() {
  let checks=0;
  function check(ok, name) { if(!ok) throw Error(name); checks++; }
  const modes='xcTenYearMotionMode.v1', actions='xcMobileSkinActions.v1', choices='xcTenYearMergedSkins.v1';
  const key=JSON.stringify(['123',5,'cloud-505']);
  const saved=new Map([[choices,JSON.stringify({123:{2:'dynamic:700201',5:'cloud-505',8:'244001'},999:{2:'dynamic:700201'}})],
    [actions,JSON.stringify({[key]:{skill:'11',action:'special'}})]]);
  const initial=saved.get(choices);
  let reject=false, loads=0, preparations=0, sent=0, voice=0;
  const storage={getItem:k=>saved.get(k),setItem(k,v){if(reject)throw Error('quota');saved.set(k,v);}};
  const events={ROLL_OVER:'over',ROLL_OUT:'out',MOUSE_DOWN:'down',MOUSE_UP:'up',CLICK:'click'};
  class Sprite {
    constructor(){this.handlers={};this.graphics={drawCircle(){},drawPoly(){}};}
    size(){} pos(){} globalToLocal(p){return p;}
    on(type,owner,fn){this.handlers[type]=fn;}
    off(type){delete this.handlers[type];}
    emit(type){this.handlers[type]({stopPropagation(){}});}
    addChild(node){this.gear=node;node.parent=this;}
    destroy(){this.destroyed=true;this.parent.gear=null;}
  }
  const state=Object.assign(new Sprite(),{parent:{}}),seat={IsSelf:true,SetGeneralSkin(){sent++;}};
  const avatar={seat,generalCard:{CardId:2},width:146,height:172,x:0,y:0,scaleX:1,scaleY:1,pivotX:0,pivotY:0,
    parent:{localToGlobal:p=>p},scrollRect:{width:146,height:172},skinTex:{size(){},pos(){}},
    loadSkin(url){loads++;this.loadSkinComplete({url,width:138,height:253},url);},
    loadSkinComplete(texture){this.skinTex.texture=texture;}, removeSkeleton(){}, ShowType(){}, SetSkin(){}};
  const ctx={account:123,selfSeat:seat,scene:{SelfSeatUi:{stateContainer:state,seatAvatar:avatar}}};
  const win={document,AbortController,localStorage:storage,XC:{initMap:{voiceTargets:{5:[{id:11,name:'龙胆'}]}}},
    Laya:{Sprite,Event:events,Point:class {constructor(x,y){Object.assign(this,{x,y});}}}};
  let blocked=false;
  win.__xcIsSkinEffectsBlocked=()=>blocked;
  win.addEventListener=window.addEventListener.bind(window);
  win.removeEventListener=window.removeEventListener.bind(window);
  const ten={count:0,attach(){},detach(){},reset(){},stop(){this.playing=false;},async prepare(){preparations++;},
    show(a,s,live,t,ready){this.live=live;this.playing=true;ready?.();},setTransform(){},
    playEnter(){this.count++;return true;},stopEnter(){this.cancelled=true;}};
  const hand={count:0,stop(){this.playing=false;this.enter=false;},reset(){},
    show(a,row,live,t,ready){this.playing=true;this.live=live;ready?.();},
    play(a,k){if(k==='enter'){this.count++;this.enter=true;}return this.playing;}};
  const mobile=createMobile({window:win,log(){},motion:hand,assets:{url:i=>'image/'+i,clear(){}},
    catalog:{assets:[['face.png'],['art.jpg'],['idle.zip']],entries:[
      ['cloud-505','蛇年七夕',[['赵云','赵云']],0,1,2,'',null,[],'505',[],-1]]}});
  const dynamicRow=['dynamic:700201','500201','动态·飞龙在天',5,'',0,'','',[['关羽','关羽']],{id:700201,staticId:500201,enter:{file:'chuchang.sk'}}];
  function mount(){
    const api=createNative({window:win,storage,getContext:()=>ctx,getAvatars:()=>[avatar],mobile,dynamic:ten,
      catalog:{generals:[[2,'关羽','关羽'],[5,'赵云','赵云']],skins:[[244001,'244001','随兄入蜀',1,'',0,'','',[]]]},
      dynamicCatalog:[dynamicRow],loadImage:async()=>({width:200,height:350})});
    api.observeVoice(()=>voice++);api.attach();return api;
  }
  let api=mount();
  const panel=()=>document.getElementById('xcTenYearScaleDialog');
  const mode=name=>panel().querySelector('[data-mode="'+name+'"]');
  const active=name=>mode(name)?.getAttribute('aria-pressed')==='true';
  function open(){
    state.emit('over');
    for(const e of ['down','up','click'])state.gear.emit(e);
    state.emit('out');check(panel()?.isConnected,'gear opens panel');
  }
  function switchTo(gid){avatar.generalCard={CardId:gid};api.onSeatReady();}
  function layout(){
    const node=panel(),rect=node.getBoundingClientRect();
    if(window.frameElement)check(innerWidth===360 && innerHeight===485,'narrow frame uses actual CSS pixels');
    check(rect.width<=innerWidth && rect.top>=0 && rect.bottom<=innerHeight+1,'panel fits viewport');
    check(node.scrollWidth<=node.clientWidth+1 && [...node.querySelectorAll('section')].every(s=>s.scrollWidth<=s.clientWidth+1),'no horizontal overflow');
    const scroller=node.querySelector('.xc-skin-body');
    scroller.scrollTop=scroller.scrollHeight;
    const last=[...scroller.querySelectorAll('section')].filter(s=>!s.hidden).at(-1);
    check(last.getBoundingClientRect().bottom<=node.querySelector('footer').getBoundingClientRect().top+1,'last controls scroll above footer');
    scroller.scrollTop=0;
  }
  open();layout();
  check(active('dynamic') && ten.playing,'ten-year starts dynamic');
  const tenMode=()=>panel().querySelector('[aria-label="十周年动态"]');
  check(ten.count===1 && tenMode()?.value==='enter','ten-year default entrance');
  api.onSeatReady();avatar.ShowType();avatar.loadSkin('native/repaint');
  check(ten.count===1,'same skin redraw never replays');
  blocked=true;window.dispatchEvent(new Event('xc-skin-effects-change'));
  panel().querySelector('[data-play-enter]').click();
  check(ten.cancelled && ten.count===1 && ten.playing,'blocking stops only the entrance');
  blocked=false;window.dispatchEvent(new Event('xc-skin-effects-change'));
  panel().querySelector('[data-play-enter]').click();
  check(ten.count===2,'manual replay');
  ctx.gameId='23';api.onSeatReady();
  api.resetPortrait();api.onSeatReady();
  check(ten.count===2,'late game id and duplicate start preserve the same entrance');
  ctx.gameId='24';api.onSeatReady();api.onSeatReady();
  check(ten.count===3,'new match in a reused scene plays once');
  ctx.scene={SelfSeatUi:ctx.scene.SelfSeatUi};api.onSeatReady();open();
  check(ten.count===3,'same match reconnect does not count as a new selection');
  blocked=true;ctx.gameId='25';api.onSeatReady();
  blocked=false;api.onSeatReady();
  check(ten.count===3,'blocked entrance is not queued on unblock');
  ctx.scene.IsViewer=true;ctx.gameId='26';api.onSeatReady();ctx.scene.IsViewer=false;
  check(ten.count===3,'no observer entrance');
  api.endMatch();api.onSeatReady();
  check(ten.count===4,'explicit game end clears the record');
  const before=loads, prior=ten.live, previousVoice=voice;
  reject=true;mode('static').click();reject=false;
  check(ten.playing && active('dynamic') && !saved.has(modes),'failed save preserves ten-year mode');
  mode('static').click();
  check(!prior() && !ten.playing && active('static') && previousVoice===voice,'ten-year stops without rebinding voices');
  await api.validate(dynamicRow);
  avatar.ShowType();api.onSeatReady();
  check(!ten.playing && preparations===0 && loads===before && !sent,'static skips SK, no reload or submit');
  const stale=mode('dynamic');
  panel().querySelector('[data-close]').click();stale.click();
  api.detach();api=mount();open();
  check(active('static') && !ten.playing,'mode persists after restart');
  ctx.account=999;api.onSeatReady();open();
  check(active('dynamic') && ten.playing,'per-account ten-year mode');
  ctx.account=123;api.onSeatReady();open();
  mode('dynamic').click();await api.validate(dynamicRow);
  check(ten.playing && preparations===1,'resumed ten-year dynamic');
  const resumed=ten.count;
  reject=true;tenMode().value='idle';tenMode().dispatchEvent(new Event('change'));reject=false;
  check(tenMode().value==='enter','failed save keeps intro');
  tenMode().value='idle';tenMode().dispatchEvent(new Event('change'));
  mode('static').click();mode('dynamic').click();
  check(ten.count===resumed && tenMode().value==='idle','ten explicit idle survives off/on');
  tenMode().value='enter';tenMode().dispatchEvent(new Event('change'));
  const again=ten.count;mode('static').click();mode('dynamic').click();
  check(ten.count===again+1,'restore dynamic replays once');
  const retired=mode('static');switchTo(5);retired.click();
  check(!panel() && hand.enter,'switch releases panel and restores mobile enter');
  api.onSeatReady();avatar.ShowType();
  check(hand.count===1,'mobile default entrance once per selection');
  avatar.loadSkin('native/repaint');api.onSeatReady();
  check(hand.count===1,'mobile controller rebuild does not replay');
  open();layout();
  const profile=()=>JSON.parse(saved.get(actions))[key];
  const priorMobile=hand.live, mobileLoads=loads;
  mode('static').click();avatar.ShowType();api.onSeatReady();
  check(!priorMobile() && !hand.playing && profile().mode==='off','mobile stays static on relayout');
  check(!panel().querySelector('[aria-label="触发动作"]').offsetHeight,'animation-only commands hide in static mode');
  reject=true;mode('dynamic').click();reject=false;
  check(active('static') && !hand.playing,'failed save preserves mobile mode');
  panel().querySelector('[data-reset]').click();
  check(active('static') && profile().mode==='off','reset only changes placement');
  mode('dynamic').click();
  check(hand.count===2 && hand.playing && hand.enter && profile().mode==='enter','mobile restores enter mode');
  const intro=panel().querySelector('[aria-label="手杀动态"]');
  intro.value='idle';intro.dispatchEvent(new Event('change'));
  mode('static').click();mode('dynamic').click();
  check(!hand.enter && profile().mode==='idle' && profile().skill==='11' && profile().action==='special','keeps skill rules and idle');
  check(loads===mobileLoads && !sent && initial===saved.get(choices),'no preview, repick or server requests');
  switchTo(8);open();
  check(!mode('dynamic') && !mode('static'),'no toggle for static-only skins');
  switchTo(9);state.emit('over');
  check(!panel() && !state.gear.visible,'unresolved skin has no gear');
  const node=(x,y)=>({x,y,scaleX:1,scaleY:1,rotation:0});
  avatar.skinItemID=700201;
  avatar.__xcTenYearFitted=false;
  avatar.skinTex=Object.assign(node(0,0),{texture:{},size(){},pos(){}});
  avatar.skinBigSps={...node(73,86),parent:avatar,scaleX:0.8,scaleY:0.8};
  api.sync();open();layout();
  check(panel().querySelector('.xc-skin-source').textContent==='OL' && !mode('static'),'OL placement only');
  adjust('static',150);adjust('staticX',12);
  adjust('dynamic',125);adjust('dynamicY',-6);adjust('dynamicRotation',15);
  api.sync();api.sync();
  check(avatar.skinTex.x===-24.5 && avatar.skinTex.scaleX===1.5,'native still center');
  check(avatar.skinBigSps.scaleX===1 && avatar.skinBigSps.y===80 && avatar.skinBigSps.rotation===15,'OL motion preserves native zoom');
  const target={scene:ctx.scene,seat:{},client:20,ui:{},avatar:{generalCard:{CardId:9},skinItemID:700201,
    width:73,height:172,scrollRect:{x:36,width:73,height:172},skinTex:node(0,0)}};
  api.syncOtherOl([target],()=>true);
  check(target.avatar.skinTex.x===-24.25,'same skin half viewport');
  check(api.openOtherOl(target,()=>true),'other native panel');
  adjust('staticX',32);
  api.sync();
  check(avatar.skinTex.x===-24.5 && target.avatar.skinTex.x===-4.25,'only edited native seat moves');
  const actor={...node(72.5,86),parent:target.avatar,scaleX:-1};
  target.avatar.spineSkeleon=actor;
  target.avatar.skeletonBg={...node(72.5,86),parent:target.avatar};
  api.syncOtherOl([target],()=>true);
  check(actor.scaleX===-1.25 && actor.y===80 && target.avatar.skeletonBg.rotation===15,'late remote layers and flip');
  adjust('dynamicX',17);
  check(actor.x===89.5 && target.avatar.skeletonBg.x===89.5,'other motion in lockstep');
  const staleOl=panel().querySelector('#xcTenYearScale-staticX');
  target.avatar.skinItemID=0;
  staleOl.value=100;staleOl.dispatchEvent(new Event('input'));
  check(!panel(),'stale OL input closes');
  api.syncOtherOl([target],()=>true);
  check(target.avatar.skinTex.x===0 && actor.x===72.5 && actor.scaleX===-1,'restores on skin change');
  api.openOtherOl(target,()=>true);adjust('staticY',18);
  const table=JSON.parse(saved.get('xcTenYearDisplayBySkin.v1'));
  check(table['ol:default:9'].staticY===18 && table['ol:700201'].staticX===32,'native key isolation');
  api.syncOtherOl([]);
  check(!panel() && target.avatar.skinTex.y===0,'release remote placement');
  open();check(avatar.skinTex.x===-4.5,'shared value on reopen');
  panel().querySelector('[data-reset]').click();
  check(avatar.skinTex.x===0 && avatar.skinBigSps.scaleX===0.8 && avatar.skinBigSps.y===86,'native reset');
  delete avatar.skinBigSps;
  delete avatar.skinItemID;
  api.sync();
  const peer={id:2,seat:{},scene:ctx.scene}, layer={};
  let paints=0,last;
  const show=ten.show;
  ten.show=(a,s,live,transform,ready)=>{check(a===layer,'remote layer only');last=transform();ready();};
  const remote=api.seatMotion(layer,peer,dynamicRow,()=>true);
  const passive=api.seatMotion({},peer,dynamicRow,()=>true);
  const baseline=passive.display;
  remote.open(()=>paints++);
  api.sync();
  check(panel()?.isConnected,'self sync preserves remote settings');
  if (!active('dynamic')) mode('dynamic').click();
  function adjust(key,value){
    const input=panel().querySelector('#xcTenYearScale-'+key);
    input.value=value;input.dispatchEvent(new Event('input'));
  }
  adjust('dynamic',180);adjust('dynamicX',33);
  check(last.scale===180 && last.x===33,'instant motion without rotation');
  mode('static').click();
  adjust('static',140);adjust('staticY',-20);
  check(remote.display.static===140 && remote.display.staticY===-20 && paints===5,'still placement');
  passive.update(false);
  check(passive.display===baseline,'normal polling keeps the other layer unchanged');
  passive.stop();
  const oldInput=panel().querySelector('#xcTenYearScale-static');
  remote.stop();ten.show=show;
  oldInput.value=90;oldInput.dispatchEvent(new Event('input'));
  check(!panel(),'remote disposed');
  switchTo(2);open();
  check(api.getDisplaySettings().static===140 && api.getDisplaySettings().dynamicX===33,'shared placement');
  panel().querySelector('[data-reset]').click();
  mode('dynamic').click();
  switchTo(location.hash==='#ten'?2:5);open();layout();
  if(location.hash==='#static')mode('static').click();
  const current=panel().querySelector('[data-placement]:not([hidden])');
  check(current.dataset.placement===(active('dynamic')?'dynamic':'static'),'show controls for active mode');
  const angle=current.querySelector('input[id$="Rotation"]');
  angle.value='-15';angle.dispatchEvent(new Event('input'));
  check(api.getDisplaySettings()[current.dataset.placement+'Rotation']===-15,'rotation saves in active mode');
  panel().querySelector('[data-reset]').click();
  check(angle.value==='0','reset rotation');
  const slider=current.querySelector('input[type=range]');
  slider.value='120';slider.dispatchEvent(new Event('input'));
  check(api.getScales()[current.dataset.placement]===120,'scale selected layer');
  document.getElementById('result').textContent='PASS '+checks;
}
fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><body style="margin:0;background:#393937"><output hidden id="result"></output><script>const createNative='+feature('ten-year-native')+',createMobile='+feature('mobile-skins')+';('+exercise+')().catch(e=>document.getElementById("result").textContent=e.stack);</script>');
process.stdout.write(dir+'\n');
// Desktop Chrome can clamp the top-level viewport to >500px, so use a real narrow subframe.
const narrow=path.join(dir,'small.html');
fs.writeFileSync(narrow,'<!doctype html><meta charset="utf-8"><body style="margin:0;background:#393937"><output hidden id="result"></output><iframe width="360" height="485" style="border:0;display:block" src="index.html" onload="document.getElementById(\'result\').textContent=this.contentDocument.getElementById(\'result\').textContent"></iframe>');
for(const [name,size] of [['mobile','520,680'],['ten','520,500'],['static','520,650'],['small','520,485']]){
  const html=execFileSync(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking',
    '--allow-file-access-from-files',
    '--user-data-dir='+path.join(dir,'profile'),'--virtual-time-budget=1000','--window-size='+size,
    '--screenshot='+path.join(dir,name+'.png'),'--dump-dom','file:///'+(name==='small'?narrow:file).replace(/\\/g,'/')+'#'+name],
    {encoding:'utf8',windowsHide:true,timeout:30000,stdio:['ignore','pipe','pipe'],maxBuffer:2e6});
  const result=html.match(/<output[^>]*>([\s\S]*?)<\/output>/)?.[1];
  assert.match(result||'',/^PASS /,result||'empty result');process.stdout.write(name+' '+result+'\n');
}
