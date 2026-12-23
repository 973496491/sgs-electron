// Isolated local page. Test fixtures use a throwaway publisher key; --real also verifies the release package.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict'), crypto = require('node:crypto'), http = require('node:http');
const {spawn} = require('node:child_process');
const {signBundle,publicKey} = require('../scripts/build-plugin.cjs');
const root = path.join(__dirname,'..');
const native = process.argv.includes('--native'), real = process.argv.includes('--real');
const xu = process.argv.includes('--xushao') ? require('./xushao-plugin-fixture.cjs') : null;
const hand = process.argv.includes('--hand-cards') ? require('./hand-cards-plugin-fixture.cjs') : null;
assert([xu,hand,real].filter(Boolean).length <= 1, 'Choose one fixture or the release package');
const script = process.env.XC_PLUGIN_SCRIPT || path.join(root,'resources/daxiaochao.user.js');
const source = fs.readFileSync(script,'utf8');
const hash = () => crypto.createHash('sha256').update(fs.readFileSync(script)).digest('hex');
const baseline = hash();
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'xc-external-'));
function slice(a,b) {
  const i = source.indexOf(a), j = source.indexOf(b,i);
  assert(i>0 && j>i,a);
  return source.slice(i,j);
}
const manifest = require('../plugins/selection-ratings.json');
const code = require('../src/features/selection-ratings').toString();
const key = crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
const sign = (overrides={}, factory=code) => signBundle({...manifest,...overrides},factory,key);
const minimal = '({onStateChange})=>{let enabled=true;return {start(){},status:()=>enabled?"running":"disabled",isEnabled:()=>enabled,setEnabled(v){enabled=v;onStateChange();return true},dispose(){}}}';
const other = (id,dependencies=[],version='1.0.0')=>sign({id,name:id,dependencies,version},minimal);
const packages = {
  claims:sign({id:'auto-claims',name:'自动领取'},require('../src/features/auto-claims').toString()),
  claims2:sign({id:'auto-claims',name:'自动领取',version:'1.1.0'},require('../src/features/auto-claims').toString()),
  headlessClaims:other('auto-claims',[],'1.2.0'),
  brokenControls:sign({id:'auto-claims',name:'自动领取',version:'1.2.0'},
    'ctx=>({...('+minimal+')(ctx),mountControls(){throw Error("fixture")}})'),
  valid:sign(), updated:sign({version:'1.1.0'}), newer:sign({minCore:'999.0.0'}),
  error:sign({version:'1.2.0'},'()=>{throw Error("broken")}'),
  broken:sign({version:'1.2.0'},'()=>({})'),
  missing:other('dependent',['base']), base:other('base'), cycle:other('base',['dependent'],'1.1.0'),
  wrong:signBundle(manifest,code,crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey)
};
let runtime = slice('  // BEGIN GENERATED MODULE: selection-ratings-client','  // BEGIN GENERATED MODULE: peixiu-client');
runtime += slice('  // BEGIN GENERATED MODULE: hand-cards-client','  function _0x14cdaf(n) {');
const keyMatch = runtime.match(/const publisherKey = "([^"]+)"/);
assert(keyMatch);
if (real) {
  const text = fs.readFileSync(path.join(root,'release/plugins/selection-ratings-'+manifest.version+'.xcplugin.json'),'utf8');
  assert.equal(JSON.parse(JSON.parse(text).payload).source,code);
  packages.valid = text;
} else runtime = runtime.replace(keyMatch[1],publicKey(key));
const tabs = slice('  function mountMainPanelTabs(', '  function addFrame() {');
const tables = require('../../doc/彩虹表.js').tables;
const preferences = [
  slice('  function isClaimPreference(', '  let Id_Key_Value ='),
  'let Id_Key_Value = [' + slice('    [_0x4efae6(560), _0x4efae6(538)', '\n') +
    slice('    [_0x4efae6(261), _0x4efae6(591)', '\n') + '];',
  'const ' + slice('    globalConfig = new Proxy(', '  window.XC[_0x4efae6(260)]'),
  slice('  async function setServerSetting(', '  async function postBlacklist('),
  slice('  function _0x2b0073() {','  const _0x12fbeb ='),
].join('\n');
const version = source.match(/const XIAOCHAO_VERSION = "([^"]+)"/)[1];
const map = require('../release-files.json');
assert(map.files.some(row=>row.target==='modules/features/external-plugins.js' && row.source==='electron-next/src/features/external-plugins.js'));
async function verify(pkgs,release) {
  const cache='xcExternalPlugins.v1';
  const results=JSON.parse(sessionStorage.getItem('checks')||'[]');
  const check=(name,ok)=>{if(!ok)throw Error(name+' '+notice());results.push(name)};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const q=sel=>document.querySelector(sel), notice=()=>q('#xcPluginImport [role=status]')?.textContent;
  const onlyBuiltins=()=>[...document.querySelectorAll('#xcPluginList article')].map(n=>n.dataset.plugin).sort().join()==='auto-claims,hand-cards,local-sgx,selection-ratings,xushao-assist';
  const label=()=>q('#xcGeneralRatingsControl small').textContent;
  const isExternal=()=>label().startsWith('外部');
  const toggle=()=>q('#xcGeneralRatingsToggle').click();
  const idle=async()=>{
    for(let i=0;i<300;i++) { if(!q('#xcPluginImport button').disabled)return;await wait(10); }
    throw Error('verification timeout');
  };
  async function load(text) {
    const input=q('#xcPluginImport input'),data=new DataTransfer();
    data.items.add(new File([text],'sample.xcplugin.json',{type:'application/json'}));
    input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    await idle();
  }
  function start() { builtinPlugins.start();builtinPlugins.mount(q('#xcPluginList')); }
  mountMainPanelTabs(q('#iframe-source'));
  if (typeof verifyXuShao === 'function') return verifyXuShao({pkgs,start,load,idle,check,q,notice,cache,results});
  if (typeof verifyHandCards === 'function') return verifyHandCards({pkgs,start,load,idle,check,q,notice,cache,results});
  start();q('#xcPluginsTab').click();await idle();
  if (!results.length) {
    check('no cache uses built-in',!isExternal());
    const bundle=JSON.parse(pkgs.valid);
    for(const [bad,reason] of [
      ['{','格式'], ['x'.repeat(524289),'512'], [pkgs.wrong,'目录签名'],
      [JSON.stringify({...bundle,catalog:bundle.catalog+' '}),'目录签名'],
      [JSON.stringify({...bundle,payload:bundle.payload+' '}),'摘要'],
      [JSON.stringify({...bundle,signature:bundle.catalogSignature}),'包签名']
    ]) {
      await load(bad);
      check('reject '+reason,notice().includes(reason)&&!isExternal()&&!localStorage.getItem(cache));
    }
    if(!release) {
      await load(pkgs.newer);check('minimum core enforced',notice().includes('999.0.0'));
      await load(pkgs.missing);check('dependency absent',notice().includes('缺少依赖'));
    }
    const old=q('#xcGeneralRatingsToggle');
    toggle(); await load(pkgs.valid);
    check('signed external inherits disabled preference',isExternal()&&!q('#xcGeneralRatingsToggle').checked&&manager.GetWindow===original);
    old.click();check('detached old card cannot change state',!q('#xcGeneralRatingsToggle').checked);
    toggle(); await wait(340);
    check('already open window gets one score',card.children.length===1&&card.children[0].text==='7/10');
    check('one card, one switch',document.querySelectorAll('#xcGeneralRatingsControl').length===1);
    await load(pkgs.valid);check('duplicate version rejected',notice().includes('已安装'));
    sessionStorage.setItem('checks',JSON.stringify(results));
    location.reload(); return;
  }
  await wait(340);
  check('verified cache survives actual page reload',isExternal()&&card.children.length===1);
  if(!release) {
    const saved=localStorage.getItem(cache),nativeSet=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error('quota')};
    await load(pkgs.updated);Storage.prototype.setItem=nativeSet;
    check('failed storage restores previous',label()==='外部 1.0.0'&&localStorage.getItem(cache)===saved&&notice().includes('保存失败'));
    await load(pkgs.updated);check('verified upgrade',label()==='外部 1.1.0');
    await load(pkgs.valid);check('reject downgrade',notice().includes('更高版本'));
    for(const problem of [pkgs.broken,pkgs.error]) {
      await load(problem);await wait(320);
      check('activation rollback',label()==='外部 1.1.0'&&card.children.length===1&&notice().includes('未能启动'));
    }
    await load(pkgs.base);await load(pkgs.missing);
    check('new IDs and dependencies',q('[data-plugin="dependent"]')&&q('[data-plugin="base"]'));
    await load(pkgs.cycle);check('cycle blocked',notice().includes('循环依赖'));
    q('[data-plugin="base"] .xc-plugin-remove').click();await idle();
    check('protect required plugin',notice().includes('请先移除'));
    for(const id of ['dependent','base']) {q('[data-plugin="'+id+'"] .xc-plugin-remove').click();await idle();}
    check('remove independent IDs',onlyBuiltins());
    const claimTitle=()=>q('[data-plugin="auto-claims"] small').textContent;
    const enable=()=>q('#xcPlugin-auto-claimsToggle').click();
    const controls=()=>q('[data-plugin="auto-claims"] .xc-plugin-controls');
    const collect=()=>q('#xcClaimsCollect'), automatic=()=>q('#xcClaimsAutomatic'), skip=()=>q('#xcClaimsSkipTrial');
    const oldButton=collect();
    check('one enabled action area',controls().contains(oldButton)&&automatic().checked&&!skip().checked);
    skip().click();
    check('trial skip writes existing key only',globalConfig.autoSignSkipSwitch&&localStorage.getItem('AUTO_SIGN_SKIP_SWITCH')==='true'&&!sent.length);
    enable();
    await setServerSetting(true,[{settingKey:'autoTaskSwitch',value:'false'}]);
    check('server settings restore without controls',!controls()&&!globalConfig.autoTaskSwitch&&writes.length===1);
    enable();
    check('plugin enable restores preferences without claims',!automatic().checked&&skip().checked&&!sent.length);
    oldButton.click();
    check('detached manual button inert',!oldButton.onclick&&!sent.length);
    await setServerSetting(true,[{settingKey:'autoTaskSwitch',value:'true'}]);
    check('server refresh updates UI silently',automatic().checked&&writes.length===1&&!sent.length);
    automatic().click();
    check('auto off retains manual',!globalConfig.autoTaskSwitch&&!collect().disabled&&writes.length===2);
    collect().click();
    await wait(10);
    check('manual click starts one full cycle',collect().disabled&&sent.join()==='query');
    enable();enable();
    automatic().click();await wait(10);
    check('switch explicitly triggers once',globalConfig.autoTaskSwitch&&sent.join()==='query,query');
    automatic().click();await wait(10);
    check('switch off cancels remaining steps',!globalState.autoTaskRunning&&!collect().disabled&&!automatic().checked);
    sent.length=0;
    await setServerSetting(true,[{settingKey:'autoTaskSwitch',value:'true'}]);
    const stale=collect();
    await load(pkgs.claims);
    check('claim v1 activates without sending',claimTitle()==='外部 1.0.0'&&!sent.length&&!stale.onclick&&collect()!==stale);
    builtinPlugins.dispose();start();
    const early=autoTasks.request(true,'daily',10);
    await idle();
    check('early login restored once',await early && sent.join()==='query,58538,drum,drum,drum,jd');
    const active=autoTasks.request(true,'button');
    await load(pkgs.claims2);
    check('active replacement refused',claimTitle()==='外部 1.0.0'&&notice().includes('正在领取'));
    enable();const count=sent.length;
    check('stop cancels manual and automatic',!controls()&&!await active&&!await autoTasks.request(true,'button')&&!await autoTasks.request(true,'game.end'));
    _0x46e1d4.v=false;
    enable();
    check('restore respects original privileges',collect().disabled&&automatic().disabled&&!skip().disabled&&!await autoTasks.request(true,'button'));
    _0x46e1d4.v=true;autoTasks.start();
    check('restored access updates single plugin UI',!collect().disabled&&!automatic().disabled&&document.querySelectorAll('#xcClaimsCollect').length===1);
    Storage.prototype.setItem=()=>{throw Error('quota')};
    await load(pkgs.claims2);Storage.prototype.setItem=nativeSet;
    check('claim rollback no replay',claimTitle()==='外部 1.0.0'&&sent.length===count);
    await load(pkgs.claims2);
    check('claim upgrade keeps login day',claimTitle()==='外部 1.1.0'&&await autoTasks.request(true,'daily',10)&&sent.length===count);
    for(const pkg of [pkgs.headlessClaims,pkgs.brokenControls]){
      await load(pkg);
      check('control failure restores prior controller and UI',claimTitle()==='外部 1.1.0'&&sent.length===count&&
        controls().contains(collect())&&document.querySelectorAll('#xcClaimsCollect').length===1);
    }
    q('[data-plugin="auto-claims"] .xc-plugin-remove').click();await idle();
    check('claim revert no replay',claimTitle()==='内置'&&sent.length===count);
    autoTasks.beginMatch();
    await autoTasks.request(true,'game.end');
    check('one post-match cycle',!await autoTasks.request(true,'game.end')&&sent.slice(count).join()==='query,jd');
  }
  q('.xc-plugin-remove').click();await idle();await wait(330);
  check('revert to built-in',!isExternal()&&!localStorage.getItem(cache)&&card.children.length===1);
  const pending=load(pkgs.valid);builtinPlugins.dispose();start();await pending;await wait(100);
  check('stale file read cannot install after exit',!isExternal()&&!localStorage.getItem(cache));
  builtinPlugins.dispose();
  localStorage.setItem(cache,JSON.stringify(release?[pkgs.wrong]:[pkgs.wrong,pkgs.missing,pkgs.base]));start();await idle();
  check('bad cache cannot execute',!isExternal()&&notice().includes('签名'));
  if(!release) {
    check('unrelated valid cached plugins load in dependency order',q('[data-plugin="dependent"]')&&q('[data-plugin="base"]'));
    builtinPlugins.dispose();
    localStorage.setItem(cache,JSON.stringify([pkgs.valid,pkgs.cycle,pkgs.missing]));start();await idle();
    check('cyclic cached graph isolated',isExternal()&&notice().includes('循环依赖')&&onlyBuiltins());
    builtinPlugins.dispose();
    localStorage.setItem(cache,JSON.stringify([pkgs.valid,pkgs.updated]));start();await idle();
    check('duplicate cache IDs fail closed',!isExternal()&&notice().includes('重复 ID'));
  }
  builtinPlugins.dispose();
  check('cleanup releases labels and buttons',!q('#xcPluginImport')&&!card.children.length&&manager.GetWindow===original);
  await finish({results,agent:navigator.userAgent});
}
const html = `<!doctype html><meta charset="UTF-8"><div id="createIframe" style="width:230px"><div id="iframe-source"></div></div>
<script>
const finish=data=>fetch('/done',{method:'POST',body:JSON.stringify(data)});
window.onerror=(message,url,line)=>finish({error:message+' @'+line});
</script><script>
const XIAOCHAO_VERSION=${JSON.stringify(version)};
class Sprite { constructor(){Object.assign(this,{width:94,height:131,x:0,y:40,children:[],parent:{},visible:true})}
  addChild(c){c.parent=this;this.children.push(c)} destroy(){this.destroyed=true;this.parent.children=this.parent.children.filter(c=>c!==this)} }
const card=new Sprite();card.Card={CardId:716};const win=new Sprite();win.generalUis=[card];
const original=()=>win,manager={GetWindow:original,GetWindowData:name=>name==='SelectGeneralWindow'?win:null};
const sent=[],globalState={},timer={},_0x1e5192={taskIds:[],seriesList:[]},_0x46e1d4={v:true},_0x3cdad4=_0x46e1d4;
const writes=[],recSetting=v=>writes.push(v),_0x2dd085=recSetting;
const _0x4efae6=k=>(${JSON.stringify(tables._0x3911.all)})[k],_0x1ca036=k=>(${JSON.stringify(tables._0x2e57.all)})[k];
const _0x3bd896=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const _0x18bfd1=(k,d)=>JSON.parse(localStorage.getItem(k))??d,_0x3a819e=_0x18bfd1;
${preferences}
function appendLocalSkinDebugLine(){}
function _0x1a312f(){sent.push('shop')}
const managers={WindowManager:manager, Self:{}, TaskManager:{getTaskListFromServer(){sent.push('query')},
  GetAllTaskDataByTaskID(){return {CanAward:true,baseVo:{},CanRewardCount:1}},RequestTaskAward(id){sent.push(id)}},
  ActivityManager:{ReqDrawAllNewJDRwd(){sent.push('jd')}},
  NewPrivilegeCardManager:{CanShowNewPrivilegeDaliyReward:true},
  GuildManager:{CanDrum:true,LeftFreeDrumTimes:3,SendGuildDonate(){sent.push('drum')}}};
const fallback={IsFigureMode:true,SelfFigure:2};
const laya={class:key=>managers[key]||fallback},Laya={Text:Sprite};
window.XC={initMap:{generalGrades:[{id:716,Grade_4:7}]}};
${runtime}
${tabs}
${xu ? xu.verifyXuShao.toString() : hand ? hand.verifyHandCards.toString() : ""}
(${verify.toString()})(${JSON.stringify((xu || hand)?.packages(key,version) || packages).replace(/</g,'\\u003c')},${real}).catch(e=>finish({error:e.stack}));
</script>`;
function launch(url) {
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const options={windowsHide:true,stdio:'ignore',env};
  if(!native) return spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--user-data-dir='+temp,url],options);
  const exe=process.env.XC_RELEASE_ELECTRON||'F:/Game/SGSOL/SGSOL.exe';
  const app=path.join(temp,'resources/app');fs.mkdirSync(app,{recursive:true});
  fs.mkdirSync(path.join(temp,'locales'));
  for(const file of ['chrome_100_percent.pak','chrome_200_percent.pak','d3dcompiler_47.dll','ffmpeg.dll','icudtl.dat',
    'libEGL.dll','libGLESv2.dll','resources.pak','snapshot_blob.bin','v8_context_snapshot.bin','vk_swiftshader.dll',
    'vk_swiftshader_icd.json','vulkan-1.dll','locales/en-US.pak']){
    const src=path.join(path.dirname(exe),file);
    if(fs.existsSync(src))fs.copyFileSync(src,path.join(temp,file));
  }
  fs.copyFileSync(exe,path.join(temp,'electron.exe'));
  fs.writeFileSync(path.join(app,'package.json'),'{"name":"xc-plugin-probe","main":"main.js"}');
  fs.writeFileSync(path.join(app,'index.html'),'<webview src="'+url+'"></webview>');
  fs.writeFileSync(path.join(app,'main.js'),`const {app,BrowserWindow}=require('electron');
    app.setPath('userData',${JSON.stringify(path.join(temp,'profile'))});app.disableHardwareAcceleration();
    let w;app.whenReady().then(()=>{w=new BrowserWindow({show:false,webPreferences:{webviewTag:true}});
      w.loadFile(require('path').join(__dirname,'index.html'));});setTimeout(()=>app.exit(1),25000);`);
  return spawn(path.join(temp,'electron.exe'),[],options);
}
let child,timeout;
const server=http.createServer((req,res)=>{
  if(req.url==='/done'&&req.method==='POST'){
    let body='';req.on('data',b=>body+=b);req.on('end',()=>{
      res.end('ok');const data=JSON.parse(body);
      assert.equal(hash(),baseline,'core changed during plugin tests');
      data.coreSHA256=baseline;
      process.stdout.write(JSON.stringify(data)+'\n');process.exitCode=data.results?.length?0:1;
      clearTimeout(timeout);server.close();child.kill();
    });return;
  }
  if(req.url!=='/'){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);
});
server.listen(0,'127.0.0.1',()=>{
  child=launch('http://127.0.0.1:'+server.address().port+'/');
  timeout=setTimeout(()=>{server.close();child.kill();process.stderr.write('Test timed out\n');process.exitCode=1},27000);
});
