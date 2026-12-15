// Isolated installed Electron + actual official Laya engine and downloaded SK/PNG assets.
// Usage: node tests/ten-year-dynamic-electron.cjs <engine-directory> <asset-directory> [skin-id]
const fs=require('fs'),path=require('path'),assert=require('assert').strict,{spawn}=require('child_process');
const engine=process.argv[2],assets=path.resolve(process.argv[3]||'');
assert(engine&&fs.existsSync(path.join(engine,'laya.ani.min.js')),'Pass extracted official core/ani engine scripts');
const skinID=Number(process.argv[4]||744001);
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
for(const file of ['laya.core.min.js','laya.ani.min.js'])fs.copyFileSync(path.join(engine,file),path.join(appDir,file));
fs.writeFileSync(path.join(appDir,'package.json'),JSON.stringify({name:'xc-ten-year-dynamic-test',version:'1.0.0',main:'main.js'}));
fs.writeFileSync(path.join(appDir,'index.html'),'<meta charset="utf-8"><body><script>window.errors=[];window.onerror=(m,u,l,c,e)=>errors.push(String(e&&e.stack||m));</script><script src="laya.core.min.js"></script><script src="laya.ani.min.js"></script><script src="renderer.js"></script>');
fs.writeFileSync(path.join(appDir,'renderer.js'),`
Laya.init(600,450,Laya.WebGL);Laya.stage.bgColor='#253045';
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
 player.detach();await sleep(100);const disposed=capture('disposed');
 return {gear:verifySeatGear(),before,first,second,scaled,panned,pannedTransform,stablePan,withBlock,hidden,restored,disposed,fallbackHidden,fallbackRestoredOnHide,scaledTransform,stableScale,sameLayerAfterScale,sameLayerWhileBlocked,sameLayerAfterUnblock,mounted,after:player.status(),transform,logs,errors:window.errors};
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
 const win=new BrowserWindow({show:false,webPreferences:{nodeIntegration:true,contextIsolation:false,enableRemoteModule:true}});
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
