// Actual Card/Zone, seat DOM, recovery factory and native hooks in Chromium.
// Optional argument reads an exact delivery/runtime file or a pre-fix snapshot.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const sourcePath=path.resolve(process.argv[2]||path.join(__dirname,'../resources/daxiaochao.user.js'));
const source=fs.readFileSync(sourcePath,'utf8').replace(/\r\n/g,'\n');
const tables=require('../../doc/彩虹表.js').tables;
function slice(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,a);return source.slice(i,j);}
const fixed=source.includes('  function createSeatOverlayLifecycle(');
const model=slice('  // 可见牌诊断','  function mergeGoodsList(');
const code=slice('  function _0x226fc5(','  function _0xe558(')+
  slice('  function _0x2ae8f3(','  function _0x2f6cfa(')+
  slice('  function _0x2f6cfa(','  function debounce(')+
  slice('  function drawSeatUIs()','  window[_0xcbf83c(700)]')+
  slice('  function _0x2f68d6()','  function _0x518b()')+
  slice('  function getSeatUIs(n)','  function _0x2a327f()');
const lifecycle=fixed?slice('  function createSeatOverlayLifecycle(','  function drawSeatUIs()'):'';
async function browserChecks(model,code,lifecycle,tables,fixed){
  const results=[];
  const ensure=(v,m)=>{if(!v)throw Error(m||'assertion failed');};
  async function check(name,fn){
    const frame=document.createElement('iframe');frame.style.cssText='width:1000px;height:750px';document.body.append(frame);
    const w=frame.contentWindow,d=w.document,frames=new Map(),timers=new Map(),logs=[],errors=[];let next=0;
    d.body.innerHTML='<div id="seatUI"></div><div id="1"></div><div id="2"></div><div id="3"></div>';
    w.addEventListener('error',event=>{errors.push(event.message);event.preventDefault();});
    w.UI={seatUIs:[],width:1600,height:920,scale:1,unscaledWidth:146,unscaledHeight:172,
      selfSeatUiUnscaledHeight:178,rightBarWidth:221,paddingRight:15,paddingLeft:10,paddingTop:30,
      paddingBottom:0,paddingLeftTopExtra:0,leftRightTop:20};
    w.order=[0,1,2];w.room={myID:0,mySeats:[0],seatUIs:[],sequence:()=>w.order.slice(),getOrder:id=>w.order.indexOf(id),name:id=>String(id)};
    w._0x41a3d0=n=>tables._0x871b.all[n];w._0xcbf83c=w._0xe558=n=>tables._0xe558.all[n];
    w._0x4efae6=n=>tables._0x3911.all[n];w._0x47c207=n=>tables._0x3812.all[n];
    w.SystemContext={gameScale:1};w.XC={isDebug:false,RAND:65282};
    w.gameClientInitialization={describe(){return {};}};w.cardEffectsFeature=null;w.peiXiuAssist={resume(){}};w.shiXiTags={wake(){}};
    w.selfGeneralNameVertical={request(){}};w.shaCountDisplay={onSceneReady(){}};
    w.Qcard={query:new Set(),draw(){}};w._0x537542=()=>{};
    w.game={turn:1,round:1,phase:4,isGameStart:true,isPassed:false};
    w._0x20d6a4={markSpell:{3338:'百出'}};w.DI=0;w.DING=65280;w.RAND=65282;
    w._0x5984e1=w._0x50e4e7=new Proxy({}, {get:(_,id)=>({id:Number(id),name:'牌',number:7,color:1,type:1,ncn:String(id)})});
    w._0x4b1bae=info=>String(info.id);w.__publicField=(obj,key,value)=>{obj[key]=value;};
    w.deckResets=0;w.deckVisibilityPanel={refresh(){},reset(){w.deckResets++;}};
    w.appendLocalSkinDebugLine=(...args)=>logs.push(args);
    w.__xcAppendLocalSkinDebugLine=(...args)=>logs.push(args);
    w.globalConfig={seatUISwitch:true};w.laya={gamescene:{seatContainer:{seatUIs:[]}}};
    w.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};w.cancelAnimationFrame=id=>frames.delete(id);
    w.setTimeout=(fn,ms)=>{timers.set(++next,{fn,ms});return next;};w.clearTimeout=id=>timers.delete(id);
    w.eval('let _c,_d,_e,_f,_g,_h,_i;'+model+';window.Card=Card;window.Zone=Zone;'+lifecycle+code+
      (fixed?';window.owner=seatOverlay;window.diagnostics=seatOverlayDiagnostics;window.createOwner=createSeatOverlayLifecycle;':''));
    w.Zone.init([],'2-255');
    const flush=()=>{let limit=30;while(frames.size){ensure(limit-->0,'frame loop');const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(0));}};
    const tick=()=>{const entry=timers.entries().next().value;if(entry){timers.delete(entry[0]);entry[1].fn();}flush();};
    const drain=()=>{flush();let limit=45;while(timers.size){ensure(limit-->0,'unbounded retry');tick();}};
    const keys=id=>Array.from(d.getElementById(id)?.querySelectorAll(':scope>.shoupai')||[],n=>Number(n.dataset.key));
    const seed=(seat,ids,zone=5)=>{const key=zone===5?'5-'+seat:'4-'+seat+'-3338';w.Zone.obj[key]=ids.map(id=>new w.Card(id,id,key));};
    const native=(x=500,seat=1)=>({seat:{index:seat},x,y:100,ScaledHeight:172,ScaledWidth:146,DisplayLocation:'Right'});
    const installScene=()=>{
      function Scene(){this.seatContainer=new Container();}function Container(){this.seatUIs=[native(500,1),native(700,2)];}
      Scene.prototype.OnStageResize=function(value){this.calls=(this.calls||0)+1;return value;};
      Container.prototype.OnStageResize=function(value){this.calls=(this.calls||0)+1;return value;};
      return w.laya.gamescene=new Scene();
    };
    flush();
    try{await fn({w,d,frames,timers,logs,flush,tick,drain,keys,seed,native,installScene,ensure});ensure(!errors.length,errors.join(';'));results.push({name,pass:true});}
    catch(error){results.push({name,pass:false,error:error.stack});}
    finally{w.owner?.dispose();frame.remove();}
  }
  await check('ordinary seat refresh preserves every known hand and does not reset deck overlay',({w,seed,keys,ensure})=>{
    seed(1,[7]);seed(2,[14]);w.getSeatUIs();w.Zone._renderZone('5-1');w.Zone._renderZone('5-2');
    const resets=w.deckResets;w.getSeatUIs();ensure(keys('s2').join()==='7'&&keys('s3').join()==='14','known faces lost');
    ensure(w.deckResets===resets,'ordinary refresh reset independent deck overlay');
  });
  await check('recreated DOM replays current model without requiring another card move',({w,d,seed,keys,ensure})=>{
    seed(1,[7]);w.getSeatUIs();d.getElementById('sor2').remove();w.drawSeatUIs();
    ensure(keys('s2').join()==='7','new empty mirror was not replayed');
  });
  await check('hand model can repaint mirror while main recorder DOM is missing',({w,d,seed,keys,ensure})=>{
    seed(1,[7]);w.getSeatUIs();d.getElementById('2').remove();d.getElementById('sor2').remove();w.drawSeatUIs();
    w.Zone._renderZone('5-1');ensure(keys('s2').join()==='7','mirror depends on main recorder');
  });
  await check('zero coordinates create valid new overlay nodes',({w,d,ensure})=>{
    w.UI.seatUIs=[{seatID:1,actualSeatID:2,posX:0,posY:0}];w.drawSeatUIs();
    ensure(!!d.getElementById('s2'),'zero coordinate skipped');
  });
  await check('explicit game-end cleanup still removes seat DOM',({w,d,seed,ensure})=>{
    seed(1,[7]);w.getSeatUIs();w.getSeatUIs(null);ensure(!d.getElementById('s2')&&!w.UI.seatUIs.length,'game end resurrected mirror');
  });
  if(fixed){
    await check('markers and pending ownership preserve their data and visual flag across rebuilding',({w,d,seed,ensure})=>{
      seed(1,[7,14]);seed(1,[22],4);w.Card.pack(w.Zone.obj['5-1'],false);w.getSeatUIs();
      const before=JSON.stringify(w.Zone.obj['5-1'].map(c=>[c.id,c.key]));
      const html=d.getElementById('s2').innerHTML;d.getElementById('sor2').remove();w.drawSeatUIs();
      ensure(JSON.stringify(w.Zone.obj['5-1'].map(c=>[c.id,c.key]))===before,'replay changed candidates');
      ensure(d.getElementById('s2').innerHTML===html&&html.includes('uncertain'),'candidate/marker display lost');
    });
    await check('marker-only replay also works without its main recorder parent',({w,d,seed,ensure})=>{
      seed(1,[22],4);d.getElementById('2').remove();w.getSeatUIs();
      ensure(d.getElementById('s2').querySelector('.shoupai')?.dataset.key==='22','marker replay depended on main DOM');
    });
    await check('seat-order remapping removes stale faces and replays each new owner',({w,seed,keys,ensure})=>{
      seed(1,[7]);seed(2,[14]);w.getSeatUIs();w.order=[0,2,1];w.getSeatUIs();
      ensure(keys('s2').join()==='14'&&keys('s3').join()==='7','faces retained previous seat identity');
    });
    await check('moving a known card after rebuild removes its old face',({w,seed,keys,flush,ensure})=>{
      seed(1,[7,14]);w.getSeatUIs();w.getSeatUIs();new w.Zone(255,3).add(new w.Zone(1).remove([7]));flush();
      ensure(keys('s2').join()==='14'&&w.Zone.shoupai(1).join()==='14','used card remains after recovery');
    });
    await check('late native data is retried and becomes visible without an extra event',({w,d,native,flush,drain,ensure})=>{
      w.getSeatUIs();w.owner.start();flush();w.laya.gamescene.seatContainer.seatUIs=[native(500,1),native(700,2)];drain();
      ensure(d.getElementById('sor2').style.left===(500/w.devicePixelRatio)+'px','late native geometry not applied');
    });
    await check('late room identity list is retried and then rebuilt',({w,d,native,flush,drain,ensure})=>{
      w.order=[];w.laya.gamescene.seatContainer.seatUIs=[native(500,1),native(700,2)];w.owner.start();flush();
      w.order=[0,1,2];drain();ensure(!!d.getElementById('s2'),'late room identities did not create overlay');
    });
    await check('native scene and seat resize wrappers preserve this arguments and return value',({w,d,installScene,drain,ensure})=>{
      const scene=installScene();w.getSeatUIs();w.owner.start();drain();scene.seatContainer.seatUIs[0].x=400;
      ensure(scene.seatContainer.OnStageResize(37)===37&&scene.seatContainer.calls===1,'native seat method changed');drain();
      ensure(d.getElementById('sor2').style.left===(400/w.devicePixelRatio)+'px','native seat resize missed');
      ensure(scene.OnStageResize(42)===42&&scene.calls===1,'native scene method changed');
    });
    await check('native exceptions propagate and hooks are idempotent',({w,installScene,ensure})=>{
      const scene=installScene(),proto=Object.getPrototypeOf(scene);proto.showRightPanel=function(){throw Error('native failure');};
      w.owner.start();const wrapper=proto.OnStageResize;w.owner.start();ensure(proto.OnStageResize===wrapper,'duplicate wrapper');
      let message;try{scene.showRightPanel();}catch(error){message=error.message;}ensure(message==='native failure','native exception swallowed');
    });
    await check('many layout notifications share a single bounded retry budget',({w,frames,timers,flush,tick,drain,logs,ensure})=>{
      w.getSeatUIs();w.XC.isDebug=true;w.owner.start();for(let i=0;i<100;i++)w.dispatchEvent(new w.Event('dxc-seat-overlay-layout'));
      ensure(frames.size===1,'duplicate frames');flush();
      for(let i=0;i<10;i++){w.owner.request();tick();ensure(timers.size<=1,'duplicate retries');}
      drain();ensure(timers.size===0&&frames.size===0,'retry did not end');
      ensure(logs.filter(args=>String(args[0]).includes('等待结束')).length===1,'budget reset by duplicate notifications');
      ensure(logs.filter(args=>args[0].startsWith('[明牌框]')).every(args=>args[1]===false&&args[2]==='debug'),'log routing changed');
    });
    await check('closing switch cancels tasks; reopening recovers destroyed DOM',({w,d,frames,timers,seed,drain,ensure})=>{
      seed(1,[7]);w.getSeatUIs();w.owner.start();w.globalConfig.seatUISwitch=false;
      w.dispatchEvent(new w.CustomEvent('xc:config-change',{detail:{property:'seatUISwitch'}}));
      ensure(!frames.size&&!timers.size,'disabled task still pending');d.getElementById('sor2').remove();
      w.globalConfig.seatUISwitch=true;w.dispatchEvent(new w.CustomEvent('xc:config-change',{detail:{property:'seatUISwitch'}}));drain();
      ensure(d.getElementById('s2').querySelector('.shoupai')?.dataset.key==='7','enable did not replay');
    });
    await check('page visibility and pageshow resume with current geometry and model',({w,d,seed,installScene,drain,frames,timers,ensure})=>{
      seed(1,[7]);const scene=installScene();w.getSeatUIs();w.owner.start();drain();
      Object.defineProperty(d,'hidden',{configurable:true,value:true});d.dispatchEvent(new w.Event('visibilitychange'));
      ensure(!frames.size&&!timers.size,'hidden page keeps recovery polling');d.getElementById('sor2').remove();
      scene.seatContainer.seatUIs[0].x=350;Object.defineProperty(d,'hidden',{configurable:true,value:false});
      d.dispatchEvent(new w.Event('visibilitychange'));w.dispatchEvent(new w.Event('pageshow'));drain();
      ensure(d.getElementById('sor2').style.left===(350/w.devicePixelRatio)+'px'&&!!d.getElementById('s2').querySelector('.shoupai'),'resume failed');
    });
    await check('stale callback from old scene cannot write to a new scene job',({w,d,installScene,frames,flush,drain,ensure})=>{
      installScene();w.getSeatUIs();w.owner.start();const stale=[...frames.values()][0];
      const current=installScene();current.seatContainer.seatUIs[0].x=300;w.owner.request();stale(0);drain();
      ensure(d.getElementById('sor2').style.left===(300/w.devicePixelRatio)+'px','old job changed new scene');
    });
    await check('root replacement invalidates old job and new mounted root can recover',({w,d,seed,frames,drain,ensure})=>{
      seed(1,[7]);w.getSeatUIs();w.owner.start();const stale=[...frames.values()][0];
      d.getElementById('seatUI').remove();const root=d.createElement('div');root.id='seatUI';d.body.append(root);
      w.owner.request();stale(0);drain();ensure(root.querySelector('#s2 .shoupai')?.dataset.key==='7','root replacement did not recover');
    });
    await check('game end cancels pending recovery and page events cannot resurrect ended match',({w,d,seed,frames,timers,drain,ensure})=>{
      seed(1,[7]);w.getSeatUIs();w.owner.start();const stale=[...frames.values()][0];w.getSeatUIs(null);stale(0);
      w.dispatchEvent(new w.Event('pageshow'));drain();ensure(!d.getElementById('s2')&&!frames.size&&!timers.size,'ended match resurrected');
      w.Zone.init([],'2-255');seed(1,[14]);w.getSeatUIs();drain();ensure(d.getElementById('s2').querySelector('.shoupai')?.dataset.key==='14','new match not resumed');
    });
    await check('dispose preserves later wrappers and stale hooks stay inactive after restart',({w,installScene,frames,timers,drain,ensure})=>{
      const scene=installScene();w.getSeatUIs();w.owner.start();drain();const proto=Object.getPrototypeOf(scene),owned=proto.OnStageResize;
      const later=function(...args){return owned.apply(this,args);};proto.OnStageResize=later;
      w.owner.dispose();ensure(proto.OnStageResize===later,'later hook overwritten');scene.OnStageResize(1);
      ensure(!frames.size&&!timers.size,'disposed wrapper still schedules');w.owner.start();drain();
      scene.OnStageResize(2);ensure(frames.size===1,'old wrapper duplicated restarted task');
    });
    await check('dispose removes page subscriptions and cancels queued callbacks',({w,frames,timers,ensure})=>{
      w.getSeatUIs();w.owner.start();const stale=[...frames.values()][0];w.owner.dispose();stale(0);
      w.dispatchEvent(new w.Event('pageshow'));w.dispatchEvent(new w.Event('resize'));
      ensure(!frames.size&&!timers.size,'disposed callbacks changed lifecycle');
    });
  }
  if(fixed&&lifecycle.includes('createSeatOverlayDiagnostics')){
    const inspect=w=>w.dispatchEvent(new w.CustomEvent('xc:seat-overlay-diagnose',{detail:{source:'test'}}));
    const seatLines=logs=>logs.filter(args=>args[0].startsWith('[明牌框]'));
    const payload=line=>JSON.parse(line[0].slice(line[0].indexOf('{')));
    await check('diagnostics inspect current model DOM CSS viewport and native state without recovery',({w,d,seed,logs,frames,timers,ensure})=>{
      seed(1,[7]);w.getSeatUIs();d.getElementById('s2').innerHTML='';w.XC.isDebug=true;inspect(w);
      const line=seatLines(logs).find(args=>args[0].includes(' inspect '));ensure(!!line,'inspect missing');
      const data=payload(line);ensure(data.build==='seat-overlay-20261202-log-v1','missing diagnostic build');
      ensure(data.state.issues.includes('seat-1:known-with-empty-mirror'),'model/mirror mismatch not diagnosed');
      ensure(data.state.seats[1].model.known[0]===7&&data.state.page.dpr===w.devicePixelRatio,'snapshot fields missing');
      ensure(!frames.size&&!timers.size&&!d.getElementById('s2').children.length,'inspect performed a repair');
    });
    await check('diagnostics do no snapshot or observer work while debug is closed',async({w,d,seed,logs,ensure})=>{
      seed(1,[7]);w.getSeatUIs();inspect(w);d.getElementById('seatUI').style.display='none';await Promise.resolve();
      ensure(!seatLines(logs).length,'closed diagnostics wrote or replayed logs');
      w.XC.isDebug=true;inspect(w);ensure(seatLines(logs).length===1,'closed history was buffered');
    });
    await check('diagnostics observe root hiding and external removal without recreating it',async({w,d,logs,ensure})=>{
      w.getSeatUIs();w.XC.isDebug=true;inspect(w);d.getElementById('seatUI').style.display='none';await Promise.resolve();
      const hidden=seatLines(logs).find(args=>args[0].includes('dom:changed'));
      ensure(payload(hidden).state.issues.includes('root-hidden'),'hidden root not reported');
      d.getElementById('seatUI').remove();await Promise.resolve();
      const removed=seatLines(logs).find(args=>args[0].includes('dom:root-changed'));
      ensure(payload(removed).state.issues.includes('root-missing')&&!d.getElementById('seatUI'),'missing root not observed read-only');
    });
    await check('diagnostics explain missing mirror targets and explicit clearing',({w,seed,logs,ensure})=>{
      seed(1,[7]);w.XC.isDebug=true;w.Zone._renderZone('5-1');
      const write=seatLines(logs).find(args=>args[0].includes('mirror:write'));
      ensure(payload(write).present===false&&payload(write).keys[0]==='7','missing target not diagnosed');
      w.getSeatUIs();w.getSeatUIs(null);
      ensure(seatLines(logs).some(args=>args[0].includes('mirror:clear-all')),'clear path missing');
      ensure(seatLines(logs).some(args=>args[0].includes('seats:refresh')&&payload(args).caller.length),'clear caller missing');
    });
    await check('diagnostics record recovery trigger first result and timeout reason',({w,logs,drain,ensure})=>{
      w.getSeatUIs();w.XC.isDebug=true;w.owner.start();drain();
      const first=seatLines(logs).find(args=>args[0].includes('job:first'));
      ensure(payload(first).result.reason==='native-seats-empty','wait reason absent');
      const last=seatLines(logs).find(args=>args[0].includes('job:timeout'));
      ensure(payload(last).attempts===40,'budget summary missing');
      ensure(seatLines(logs).filter(args=>args[0].includes('job:first')).length===1,'polling flooded normal logs');
    });
    await check('closing diagnostics disconnects observers and rejects old callbacks',async({w,d,logs,ensure})=>{
      w.getSeatUIs();w.XC.isDebug=true;inspect(w);const count=seatLines(logs).length;
      w.dispatchEvent(new w.CustomEvent('xc:seat-overlay-diagnose',{detail:{stop:true}}));
      d.getElementById('seatUI').remove();await Promise.resolve();ensure(seatLines(logs).length===count,'stopped observer still reports');
      w.XC.isDebug=false;w.diagnostics.report('test',()=>{throw Error('must not read');},true);
      ensure(seatLines(logs).length===count,'disabled snapshot accessed data');
    });
    await check('diagnostics failures cannot interrupt known-card repaint',({w,d,seed,logs,ensure})=>{
      seed(1,[7]);w.getSeatUIs();w.XC.isDebug=true;const original=w.getComputedStyle;
      w.getComputedStyle=()=>{throw Error('snapshot failure');};d.getElementById('sor2').remove();w.drawSeatUIs();
      ensure(d.getElementById('s2').querySelector('.shoupai').dataset.key==='7','diagnostic failure blocked rendering');
      w.getComputedStyle=original;ensure(seatLines(logs).some(args=>args[0].includes('diagnostic:error')),'diagnostic failure not visible');
    });
    await check('diagnostics log explicit debug category and preserve native/model state',({w,seed,logs,ensure})=>{
      seed(1,[7]);w.getSeatUIs();w.XC.isDebug=true;const before=JSON.stringify(w.Zone.obj['5-1'].map(c=>[c.id,c.key]));inspect(w);inspect(w);
      ensure(seatLines(logs).every(args=>args[1]===false&&args[2]==='debug'),'typed normal channel missing');
      ensure(JSON.stringify(w.Zone.obj['5-1'].map(c=>[c.id,c.key]))===before,'diagnostics changed model');
    });
  }
  document.getElementById('result').textContent=JSON.stringify(results);
}
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'xc-seat-overlay-')),html=path.join(directory,'test.html');
const payload='('+browserChecks.toString()+')('+[model,code,lifecycle,tables,fixed].map(x=>JSON.stringify(x)).join(',')+')';
fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><pre id="result">PENDING</pre><script>'+payload.replace(/<\/script/gi,'<\\/script')+'</script>');
const browser=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);assert(browser);
const output=execFileSync(browser,['--headless','--disable-gpu','--no-sandbox','--no-first-run','--disable-background-networking',
  '--virtual-time-budget=1500','--window-size=1100,900','--user-data-dir='+path.join(directory,'profile'),'--dump-dom','file:///'+html.replace(/\\/g,'/')],
  {encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8e6,stdio:['ignore','pipe','pipe']});
fs.writeFileSync(path.join(directory,'dom.html'),output);
const match=output.match(/<pre id="result">([^<]+)<\/pre>/);assert(match&&match[1]!=='PENDING',directory);
const results=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
fs.writeFileSync(path.join(directory,'verification.json'),JSON.stringify({source:sourcePath,results},null,2));
process.stdout.write('Artifacts: '+directory+'\n');
for(const r of results)process.stdout.write((r.pass?'PASS ':'FAIL ')+r.name+(r.error?' '+r.error:'')+'\n');
process.stdout.write(results.filter(r=>r.pass).length+'/'+results.length+' checks passed\n');
if(results.some(r=>!r.pass))process.exitCode=1;
