const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),assert=require('assert/strict'),{spawn}=require('child_process');
const factory=require('../src/features/card-effects'),spec=require('../resources/card-effects/ming-domain/manifest.json');
function probe(){
 const checks=[];function check(ok,name){if(!ok)throw Error(name);checks.push(name);}
 const pause=()=>new Promise(r=>setTimeout(r,0));let unavailable=true,nativeTheme='original',clock=0;
 const storage=new Map(),ui={},node={size(){},pos(){},visible:true};
 const client={subscribe:()=>()=>{},start:()=>true,cancelLoads(){},getEffectContext:()=>({scene:ui,uis:[ui]}),describeEffectTarget:()=>({ui,card:ui,scene:ui,visible:true}),
  readEffectAsset:async(_id,file)=>unavailable?{ok:false,code:'host-unavailable'}:file==='manifest.json'?{ok:true,manifest:spec}:{ok:true,dataUrl:'sheet'},
  loadEffectSheet:()=>({promise:Promise.resolve({frames:Array.from({length:50},()=>({})),release(){}}),release(){}}),
  createEffectNode:()=>node,attachEffectNode:()=>true,layoutEffectNode:()=>true,detachEffectNode(){}};
 const feature=create({window,document,storage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},client,
  getEngine:()=>({timer:{frameLoop(){clock++;},clear(){clock--;}}})});
 const mount=()=>{feature.mount(document.getElementById('cardThemeDialog'));feature.mount(document.getElementById('cardThemeDialog'));};
 window.addEventListener('load',async()=>{try{
  feature.start();mount();check(document.querySelectorAll('#xcCardEffectSettings').length===1,'idempotent mount');
  check(document.querySelectorAll('#cardThemeDialog>.cardback-config>[role=radio]').length===3,'three original face radios retained');
  check(document.querySelectorAll('#cardEffectOptions>.cardback-preview-cell').length===2,'effect row has two cells');
  check([...document.querySelectorAll('#cardEffectOptions .cardback-preview-label')].map(n=>n.textContent).join(',')==='无,冥将','effect choices use requested labels');
  check(document.getElementById('xcCardEffectNoneBtn').getAttribute('aria-checked')==='true','default none');
  document.getElementById('xcCardEffectMingBtn').click();await pause();await pause();
  check(document.querySelector('[role=status]').textContent.includes('不支持'),'unavailable reason is visible');
  unavailable=false;document.getElementById('xcCardEffectRetryBtn').click();await pause();await pause();
  check(feature.status().state==='ready'&&clock===1,'retry starts independent effect');
  for(const theme of ['original','miao','tarot']){nativeTheme=theme;feature.setMode('none');feature.setMode('ming-domain');await pause();await pause();check(nativeTheme===theme,'effect preserves '+theme);}
  const old=document.getElementById('xcCardEffectNoneBtn'),oldDialog=document.getElementById('cardThemeDialog');oldDialog.remove();const fresh=oldDialog.cloneNode(true);fresh.querySelector('#xcCardEffectSettings').remove();document.body.appendChild(fresh);mount();
  old.click();check(feature.status().mode==='ming-domain','old detached button inert');
  document.getElementById('xcCardEffectNoneBtn').click();
  check(clock===0&&feature.status().nodes===0&&storage.get('xcCardEffect')==='none','close stops clock and preserves preference');
  feature.dispose();check(!document.getElementById('xcCardEffectSettings'),'dispose removes controls');
  document.getElementById('result').textContent='PASS '+checks.length+' real DOM checks: '+checks.join('; ');
 }catch(e){document.getElementById('result').textContent='FAIL '+e.stack;}});
}
const html='<meta charset="utf-8"><body><div id="cardThemeDialog"><div class="cardback-config"><button role="radio">原始</button><button role="radio">猫猫</button><button role="radio">塔罗</button></div></div><pre id="result">PENDING</pre><script>const create='+factory.toString()+';const spec='+JSON.stringify(spec)+';('+probe.toString()+')();</script>';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xc-effect-settings-')),server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);});
fs.writeFileSync(path.join(dir,'index.html'),html);
server.listen(0,'127.0.0.1',()=>{
 const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--dump-dom','--virtual-time-budget=2000','--user-data-dir='+path.join(dir,'profile'),'http://127.0.0.1:'+server.address().port],{windowsHide:true});
 let output='';browser.stdout.on('data',b=>output+=b);const timer=setTimeout(()=>browser.kill(),30000);
 browser.on('close',()=>{clearTimeout(timer);server.close();const result=output.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];fs.writeFileSync(path.join(dir,'result.txt'),result||output);process.stdout.write((result||'No browser result')+'\nReport: '+dir+'\n');process.exitCode=result?.startsWith('PASS ')?0:1;});
});
