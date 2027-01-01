// Isolated installed Electron + actual official Laya engine and downloaded SK/PNG assets.
// Usage: node tests/ten-year-dynamic-electron.cjs <engine-directory> <asset-directory> [skin-id] [cloud-505.zip]
const fs=require('fs'),path=require('path'),assert=require('assert').strict,{spawn}=require('child_process');
const engine=process.argv[2],assets=path.resolve(process.argv[3]||'');
assert(engine&&fs.existsSync(path.join(engine,'laya.ani.min.js')),'Pass extracted official core/ani engine scripts');
const skinID=Number(process.argv[4]||744001);
const handZip=process.argv[5] && path.resolve(process.argv[5]);
const feature=name=>require(process.env.XC_TEN_YEAR_ROOT ? path.join(process.env.XC_TEN_YEAR_ROOT,'modules/features',name) : '../src/features/'+name);
const create=feature('ten-year-dynamic'),spec=feature('ten-year-dynamic-catalog')().find(r=>r[9].id===skinID)?.[9];
assert(spec,'Skin must be in the dynamic catalog');
assert(spec.layers.every(layer=>fs.existsSync(path.join(assets,spec.resource,layer.file))),'Pass downloaded real SK/PNG asset directory');
const host='F:/Game/SGSOL',probe=fs.mkdtempSync('F:/Game/xc-ten-year-dynamic-'),appDir=path.join(probe,'resources/app');
fs.mkdirSync(appDir,{recursive:true});
for(const entry of fs.readdirSync(host,{withFileTypes:true}))if(entry.isFile()&&(entry.name==='SGSOL.exe'||/\.(dll|pak|dat|bin)$/.test(entry.name)))
 fs.linkSync(path.join(host,entry.name),path.join(probe,entry.name));
for(const sub of ['locales','swiftshader']){
 fs.mkdirSync(path.join(probe,sub));
 for(const name of fs.readdirSync(path.join(host,sub)))fs.linkSync(path.join(host,sub,name),path.join(probe,sub,name));
}
const libraries=['laya.core.min.js','laya.ani.min.js'];
if(handZip)libraries.push('spine-core-4.0.min.js','laya.spine.min.js');
for(const file of libraries)fs.copyFileSync(path.join(engine,file),path.join(appDir,file));
fs.writeFileSync(path.join(appDir,'package.json'),JSON.stringify({name:'xc-ten-year-dynamic-test',version:'1.0.0',main:'main.js'}));
fs.writeFileSync(path.join(appDir,'index.html'),'<meta charset="utf-8"><body><script>window.errors=[];window.onerror=(m,u,l,c,e)=>errors.push(String(e&&e.stack||m));</script>'+
  [...libraries,'renderer.js'].map(f=>'<script src="'+f+'"></script>').join(''));
const mobileProbe=handZip ? `
async function checkMobile(){
  const player=(${feature('mobile-player')})();
  const bytes=require('fs').readFileSync(${JSON.stringify(handZip)});
  const assets={read:async()=>bytes,url:id=>'seat/'+id,image:async()=>({width:138,height:253}),clear(){}};
  const log=s=>logs.push(s),motion=(${feature('mobile-motion')})({window,assets,player,log});
  const mobile=(${feature('mobile-skins')})({window,assets,motion,log,catalog:(${feature('mobile-skin-catalog')})()});
  const row=mobile.byId.get('cloud-505');
  let started=false;
  motion.show(avatar,row,()=>true,()=>({scale:100,x:0,y:0,rotation:-15}),()=>{started=motion.play(avatar,'enter');});
  for(let i=0;i<100&&!started;i++)await sleep(50);
  if(!started)throw Error('mobile entry unavailable '+logs.join(' '));
  const pair=avatar.getChildAt(1);
  if(pair.rotation!==-15 || pair.pivotX!==73)throw Error('mobile rotation');
  const track=()=>pair.getChildAt(1).state.getCurrent(0).animation.name;
  const first=track(), a=capture('mobile-enter');
  await sleep(2100);const b=capture('mobile-next');
  for(let i=0;i<105&&track()===first;i++)await sleep(100);
  const idle=track();
  const manual=motion.play(avatar,'enter');
  motion.stopEnter(avatar);
  const stopped=track();
  motion.reset();
  const removed=avatar.numChildren===1;
  const swap=spec.id===744001?await checkSwap(mobile,assets,bytes):undefined;
  return {started,first,changed:a!==b,idle,manual,stopped,removed,swap};
}
// Drive the real selector and both real players on one isolated seat. Bind
// the two available fixture skins to that seat for cross-source handoffs.
async function checkSwap(mobile,assets,bytes) {
  const createNative=${feature('ten-year-native')};
  const card=new Laya.Sprite(), seat={GeneralId:5,IsSelf:true,SetGeneralSkin(){card.SetSkin(0);}};
  card.size(146,172);card.pos(200,100);card.scale(2,2);
  card.seat=seat;card.generalCard={CardId:5};card.scrollRect=new Laya.Rectangle(0,0,146,172);
  avatar.visible=false;Laya.stage.addChild(card);
  const still=card.addChild(new Laya.Sprite());
  still.graphics.drawRect(0,0,146,172,'#ff00ff');
  const texture={url:'OL/before',width:146,height:172};
  card.skinTex={texture,size(){},pos(){},get visible(){return still.visible;},set visible(v){still.visible=v;}};
  let delayTexture=false,deliver,releaseZip;
  card.SetSkin=function(){};card.removeSkeleton=function(){};
  card.loadSkinComplete=function(t){this.skinTex.texture=t;};
  card.loadSkin=function(url){
    const complete=this.loadSkinComplete;
    deliver=()=>complete.call(this,{url,width:146,height:172},url);
    if(!delayTexture)deliver();
  };
  const ctx={scene:Laya.stage,selfSeat:seat,account:123};
  const dynamic=create({window,log:s=>logs.push(s)});
  const saved=new Map();
  const native=createNative({window,mobile,dynamic,getAvatars:()=>[card],getContext:()=>ctx,
    catalog:{generals:[[5,'赵云','赵云']],skins:[],versions:[]},
    dynamicCatalog:[['dynamic:744001','544001','fixture',5,'',0,'','',[['赵云','赵云']],spec]],
    storage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},
    loadImage:async()=>({width:146,height:172}),log:s=>logs.push(s)});
  let closed=0;
  async function pick(skinData){
    const item={skinData},view={itemList:[item],realGeneralID:5,itemClick(){closed++;}};
    native.bindView(view);
    await view.itemClick({currentTarget:item});
  }
  async function until(test){
    for(let i=0;i<660;i++){if(test())return;await sleep(30);}
    throw Error('swap timed out '+logs.slice(-8).join(' '));
  }
  const ten=()=>card.getChildByName('xcTenYearDynamic');
  const hand=()=>card.getChildByName('sgs-mobile-idle');
  const enter=()=>Laya.stage.getChildByName('xcTenYearEnter');
  const track=()=>hand()?.getChildAt(1).state.getCurrent(0).animation.name;
  blocked=true;native.attach();await pick({__xcTenYearEntry:'dynamic:744001'});await until(ten);
  const old=ten(), oldTex=card.skinTex.texture;
  blocked=false;
  const zip=new Promise(resolve=>releaseZip=resolve);
  assets.read=()=>zip;
  const phases=[],audit={frames:0,flashes:0};
  function inspect(){
    audit.frames++;
    if(still.visible||(!enter()&&!hand()&&!ten()))audit.flashes++;
    const phase=enter()?'enter':hand()?track():'ten';
    if(phases[phases.length-1]!==phase)phases.push(phase);
  }
  Laya.timer.frameLoop(1,audit,inspect);
  await pick({__xcMobileEntry:'cloud-505'});
  const start=capture('swap-before-zip');
  await sleep(430);
  audit.keptTen=closed===2&&ten()===old&&!old.destroyed&&card.skinTex.texture===oldTex&&start!==capture('swap-wait-zip');
  releaseZip(bytes);await until(hand);
  audit.firstHand=track();await sleep(220);
  mobile.motion.stopEnter(card);
  await sleep(150);
  const oldHand=hand(), prior=card.skinTex.texture;
  delayTexture=true;
  await pick({__xcTenYearEntry:'dynamic:744001'});
  const wait=capture('swap-before-texture');
  await sleep(500);
  audit.keptHand=closed===3&&hand()===oldHand&&!oldHand.destroyed&&card.skinTex.texture===prior&&wait!==capture('swap-wait-texture');
  deliver();await until(enter);
  audit.firstTen=ten().alpha===0&&oldHand.destroyed&&!still.visible;
  await until(()=>!enter());await sleep(120);
  Laya.timer.clearAll(audit);
  audit.phases=phases;
  native.detach();card.destroy(true);avatar.visible=true;
  return audit;
}`:'async function checkMobile(){}';
fs.writeFileSync(path.join(appDir,'renderer.js'),`
${mobileProbe}
Laya.init(600,450,Laya.WebGL);Laya.stage.bgColor='#253045';
// A hidden Electron 10 window can suspend requestAnimationFrame for up to a
// second. Drive the real Laya frame loop while hidden, including the short SK.
const tick=setInterval(()=>{if(Laya.Browser.now()-Laya.stage.getFrameTm()>30)Laya.stage._loop();},33);
const create=${create.toString()},spec=${JSON.stringify(spec)},logs=[];
const player=create({window,log:s=>logs.push(s)}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const avatar=new Laya.Sprite();avatar.size(146,172);avatar.pos(200,100);avatar.scale(2,2);avatar.scrollRect=new Laya.Rectangle(0,0,146,172);avatar.seat={};
avatar.graphics.drawRect(0,0,146,172,'#884422');Laya.stage.addChild(avatar);
avatar.skinTex=new Laya.Sprite();avatar.skinTex.graphics.drawRect(0,0,146,172,'#665522');avatar.addChild(avatar.skinTex);
let blocked=true;window.__xcIsSkinEffectsBlocked=()=>blocked;
const capture=name=>{const bytes=Buffer.from(Laya.stage.drawToCanvas(600,450,0,0).toBase64('image/png').split(',')[1],'base64');
 require('fs').writeFileSync(require('path').join(${JSON.stringify(appDir)},name+'.png'),bytes);return require('crypto').createHash('sha256').update(bytes).digest('hex');};
function verifySeatGear() {
 const createNative=${feature('ten-year-native').toString()};
 const state=new Laya.Sprite(), name={visible:false}, E=Laya.Event, touch=Laya.TouchManager.I;
 state.size(292,344);state.pos(200,100);Laya.stage.addChild(state);
 const ui={seatAvatar:avatar,stateContainer:state,otherTopManager:{playerNameTxt:name}};
 const ctx={scene:{SelfSeatUi:ui},selfSeat:avatar.seat,account:123};
 const saved=new Map([['xcTenYearMergedSkins.v1','{"123":{"346":"244001"}}']]);
 avatar.generalCard={CardId:346};avatar.loadSkin=()=>{};
 avatar.clearSkin=()=>{avatar.generalCard=null;};
 avatar.Reset=()=>{avatar.clearSkin();avatar.seat=null;};
 let seatClicks=0;
 state.on(E.ROLL_OVER,state,()=>name.visible=true);state.on(E.ROLL_OUT,state,()=>name.visible=false);
 state.on(E.CLICK,state,()=>seatClicks++);
 const initialDispatch=state.event;
 const feature=createNative({window,storage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},catalog:{generals:[],skins:[[244001,'244001','随兄入蜀']]},
   getContext:()=>ctx,getAvatars:()=>[avatar]});
 feature.attach();feature.sync();
 const gear=state.getChildByName('xcTenYearSeatGear');
 const hit=(x,y)=>{let result;Laya.MouseManager.instance.check(state,x,y,node=>result=node);return result;};
 touch.onMouseMove(state,55);
 const full=gear.visible&&name.visible&&hit(476,428)===gear;
 avatar.scrollRect=new Laya.Rectangle(36,0,73,172);feature.sync();
 const half=hit(330,428)===gear&&hit(476,428)===state;
 touch.onMouseMove(gear,55);
 const over=gear.visible&&name.visible;
 touch.onMouseDown(gear,55,true);touch.onMouseUp(gear,55,true);
 touch.onMouseMove(Laya.stage,55);
 const opened=!!document.querySelector('#xcTenYearScaleDialog')&&!name.visible&&!gear.visible&&!seatClicks;
 touch.onMouseDown(state,55,true);touch.onMouseUp(state,55,true);
 document.querySelector('[data-close]').click();
 touch.onMouseMove(state,56);touch.onMouseMove(gear,56);
 const direct=seatClicks;
 touch.onMouseDown(gear,56,true);touch.onMouseMove(state,56);touch.onMouseUp(state,56,true);
 const fromGear=seatClicks-direct;
 touch.onMouseDown(state,56,true);touch.onMouseMove(gear,56);touch.onMouseUp(gear,56,true);
 const toGear=seatClicks-direct-fromGear;
 touch.onMouseMove(state,56);touch.onMouseDown(state,56,true);touch.onMouseUp(state,56,true);
 const nextClick=seatClicks-direct-fromGear-toGear;
 const dialog=()=>document.getElementById('xcTenYearScaleDialog');
 const cleared=[];
 for(const action of ['clearSkin','Reset']){
   touch.onMouseMove(gear,56);touch.onMouseDown(gear,56,true);touch.onMouseUp(gear,56,true);
   const stale=dialog().querySelector('input');
   avatar[action]();
   const hidden=!gear.visible&&!dialog();
   avatar.generalCard={CardId:346};avatar.seat=ctx.selfSeat;
   feature.onSeatReady();stale.value='155';stale.dispatchEvent(new Event('input'));
   cleared.push(hidden&&gear.visible&&!saved.has('xcTenYearDisplayBySkin.v1'));
 }
 feature.detach();
 const clean=gear.destroyed&&!dialog()&&initialDispatch===state.event;
 state.destroy(true);
 return {full,half,over,opened,direct,fromGear,toGear,nextClick,cleared,clean};
}
window.run=async()=>{
 const before=capture('before');player.attach(()=>player.show(avatar,spec,()=>true));
 await player.prepare(spec);player.show(avatar,spec,()=>true);await sleep(350);
 const mounted=player.status(),first=capture('frame1');await sleep(650);const second=capture('frame2');
 const layer=avatar.getChildByName('xcTenYearDynamic');
 const transform=layer&&{scale:layer.scaleX,x:layer.x,y:layer.y,layers:layer.numChildren};
 const fallbackHidden=avatar.skinTex.visible===false;
 player.setScale(avatar,80);const scaledTransform={scale:layer.scaleX,x:layer.x,y:layer.y};const scaled=capture('scaled-80');
 player.setScale(avatar,150);player.setScale(avatar,80);const stableScale=layer.scaleX===scaledTransform.scale;
 const sameLayerAfterScale=avatar.getChildByName('xcTenYearDynamic')===layer;
 player.setTransform(avatar,{x:18,y:-13});const pannedTransform={scale:layer.scaleX,x:layer.x,y:layer.y};const panned=capture('panned-right18-up13');
 player.setTransform(avatar,{x:-7,y:5});player.setTransform(avatar,{x:18,y:-13});
 for (const rotation of [15,-15,90,-90,180,-180,0]) {
   player.setTransform(avatar,{rotation});
   if(layer.rotation!==rotation) throw Error('rotation mismatch');
   const frame=capture('rotation'+rotation);
   if((rotation===0)!==(frame===panned)) throw Error('rotation pixels '+rotation);
 }
 const stablePan=layer.x===pannedTransform.x&&layer.y===pannedTransform.y&&avatar.getChildByName('xcTenYearDynamic')===layer;
 player.setTransform(avatar,{x:0,y:0});
 player.setScale(avatar,100);
 window.dispatchEvent(new Event('xc-skin-effects-change'));await sleep(100);const withBlock=capture('attack-blocked');
 const sameLayerWhileBlocked=avatar.getChildByName('xcTenYearDynamic')===layer;
 player.visible(avatar,false);await sleep(100);const hidden=capture('native-hidden');
 const fallbackRestoredOnHide=avatar.skinTex.visible===true;
 player.visible(avatar,true);await sleep(250);const restored=capture('restored');
 blocked=false;window.dispatchEvent(new Event('xc-skin-effects-change'));await sleep(100);
 const sameLayerAfterUnblock=avatar.getChildByName('xcTenYearDynamic')===layer;
 const entrance={};
 if(spec.id===744001){
   entrance.started=await player.playEnter(avatar,Laya.stage,()=>!blocked);
   const actor=Laya.stage.getChildByName('xcTenYearEnter');
   entrance.replaced=layer.alpha===0&&actor?.parent===Laya.stage&&!avatar.skinTex.visible;
   entrance.frames=[actor.index];entrance.a=capture('entrance-a');
   await sleep(550);entrance.frames.push(actor.index);entrance.b=capture('entrance-b');
   entrance.stillPlaying=!actor.destroyed;
   const start=Date.now();
   while(!actor.destroyed && Date.now()-start<12500)await sleep(50);
   entrance.elapsed=Date.now()-start;
   entrance.restored=actor.destroyed&&layer.alpha===1&&avatar.getChildByName('xcTenYearDynamic')===layer;
 }
 player.detach();await sleep(100);const disposed=capture('disposed');
 const mobile=await checkMobile();clearInterval(tick);
 return {mobile,entrance,gear:verifySeatGear(),before,first,second,scaled,panned,pannedTransform,stablePan,withBlock,hidden,restored,disposed,fallbackHidden,fallbackRestoredOnHide,scaledTransform,stableScale,sameLayerAfterScale,sameLayerWhileBlocked,sameLayerAfterUnblock,mounted,after:player.status(),transform,logs,errors:window.errors};
};`);
fs.writeFileSync(path.join(appDir,'main.js'),`
const {app,BrowserWindow,protocol}=require('electron'),fs=require('fs'),path=require('path');
app.setPath('userData',path.join(__dirname,'isolated-profile'));app.commandLine.appendSwitch('use-gl','swiftshader');
app.whenReady().then(async()=>{
 const requests=[];
 protocol.interceptBufferProtocol('https',(request,callback)=>{
  const url=new URL(request.url);requests.push(url.pathname);
  const prefix='/10/pc/res/assets/runtime/general/big/dynamic/';let file;
  if(url.pathname.startsWith(prefix))file=path.join(${JSON.stringify(assets)},url.pathname.slice(prefix.length));
  else if(url.pathname.startsWith('/220/h5_2/xc-dynamic-probe/'))file=path.join(__dirname,path.basename(url.pathname));
  if(!file||!fs.existsSync(file))return callback({error:-6});
  callback({data:fs.readFileSync(file),mimeType:file.endsWith('.png')?'image/png':file.endsWith('.html')?'text/html':file.endsWith('.js')?'application/javascript':'application/octet-stream'});
 });
 const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,nodeIntegration:true,contextIsolation:false,enableRemoteModule:true}});
 try{await win.loadURL('https://web.sanguosha.com/220/h5_2/xc-dynamic-probe/index.html');
 const result=await win.webContents.executeJavaScript('(async()=>{try{return await run()}catch(e){return {error:String(e.stack||e),errors:window.errors}}})()');
 fs.writeFileSync(path.join(__dirname,'result.json'),JSON.stringify({electron:process.versions.electron,requests,...result},null,2));
 }catch(e){fs.writeFileSync(path.join(__dirname,'result.json'),JSON.stringify({error:String(e.stack||e)}))}app.quit();
});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const child=spawn(path.join(probe,'SGSOL.exe'),[],{env,windowsHide:true,stdio:'ignore'}),timer=setTimeout(()=>child.kill(),45000);
child.on('exit',()=>{
 clearTimeout(timer);const r=JSON.parse(fs.readFileSync(path.join(appDir,'result.json'),'utf8'));
 process.stdout.write(JSON.stringify({probe,...r})+'\n');
 assert(!r.error,r.error);assert.deepEqual(r.errors,[]);
 assert.deepEqual(r.gear,{full:true,half:true,over:true,opened:true,direct:1,fromGear:0,toGear:0,nextClick:1,cleared:[true,true],clean:true});
 assert.equal(r.mounted.players,1);assert.equal(r.transform.layers,spec.layers.length);
 if(handZip){
   const {swap,...result}=r.mobile;
   assert.deepEqual(result,{started:true,first:'ChuChang',changed:true,idle:'DaiJi',manual:true,stopped:'DaiJi',removed:true});
   if(spec.id===744001){
     assert(swap.frames>10&&swap.flashes===0&&swap.keptHand&&swap.keptTen&&swap.firstTen);
     assert.equal(swap.firstHand,'ChuChang');
     assert.deepEqual(swap.phases,['ten','ChuChang','DaiJi','enter','ten']);
   }
 }
 if(spec.id===744001){
   assert(r.entrance.started && r.entrance.replaced && r.entrance.stillPlaying && r.entrance.restored && r.entrance.elapsed<11000,
     'real entrance replaces the portrait until STOPPED, then restores the same idle');
   assert.notEqual(r.entrance.a,r.entrance.b,'real entrance pixels change');
 }
 assert(r.fallbackHidden&&r.fallbackRestoredOnHide,'real engine static layer is hidden during playback and restored on native hide');
 assert(Math.abs(r.scaledTransform.scale/r.transform.scale-0.8)<0.000001&&r.stableScale&&r.sameLayerAfterScale,'real engine overall scaling preserves the player and does not accumulate transforms');
 assert.notEqual(r.scaled,r.first,'scaled overall animation changes actual rendered pixels');
 assert(r.stablePan&&Math.abs(r.pannedTransform.x-r.scaledTransform.x-18)<0.000001&&Math.abs(r.pannedTransform.y-r.scaledTransform.y+13)<0.000001&&r.pannedTransform.scale===r.scaledTransform.scale,
  'real engine pan moves the combined animation in logical pixels and preserves zoom/player');
 assert.notEqual(r.panned,r.scaled,'panning changes the real rendered image');
 assert.notEqual(r.before,r.first);assert.notEqual(r.first,r.second,'real rendered animation pixels must change');
 assert.notEqual(r.withBlock,r.before,'saved attack-effects blocking must preserve actual idle pixels');
 assert(r.sameLayerWhileBlocked&&r.sameLayerAfterUnblock,'effects toggles must not rebuild the idle layer');
 assert.equal(r.hidden,r.before,'native visibility still restores exactly the static fallback pixels');
 assert.notEqual(r.restored,r.before);assert.equal(r.disposed,r.before);
 assert.equal(r.after.players,0);assert.equal(r.after.templates,0);
 assert(spec.layers.every(layer=>r.requests.some(s=>s.endsWith('/'+spec.resource+'/'+layer.file.replace(/\.sk$/,'.png')))));
});
