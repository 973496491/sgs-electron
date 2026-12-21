// Isolated Electron 10 webview. --official runs the real startup with no feed,
// toolbox, project working directory or system Node/Python on PATH.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {publish}=require('../scripts/build-skin-catalog.cjs');
const fmt=require('../src/electron/skin-catalog-format');
const executable=process.env.XC_RELEASE_ELECTRON || 'F:/Game/SGSOL/SGSOL.exe';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'xc-catalog-electron-'));
const runtime=path.join(root,'electron'), appDir=path.join(runtime,'resources/app'), user=path.join(root,'user');
const feed=path.join(user,'skin-catalog-source');
const official=process.argv[2]==='--official';
const live=process.env.XC_TEN_YEAR_ROOT;
const script=fs.readFileSync(live?path.join(live,'三国杀打小抄.js'):path.join(__dirname,'../resources/daxiaochao.user.js'),'utf8');
const start=script.lastIndexOf('(function () {',script.indexOf('if (window.__localSkinManualBootstrapInstalled)'));
assert(start>0);
fs.mkdirSync(appDir,{recursive:true});
fs.mkdirSync(path.join(runtime,'locales'),{recursive:true});
fs.copyFileSync(executable,path.join(runtime,'electron.exe'));
for(const file of fs.readdirSync(path.dirname(executable)).filter(f=>/\.(dll|pak|bin|dat)$/i.test(f)).concat(['locales/en-US.pak'])) {
  fs.copyFileSync(path.join(path.dirname(executable),file),path.join(runtime,file));
}
for(const entry of require('../release-files.json').files.filter(v=>/\/(skin-catalog-[\w-]+|(ten-year-(static|dynamic)|mobile-skin)-catalog)\.(js|json)$/.test(v.target))) {
  const to=path.join(user,entry.target);
  fs.mkdirSync(path.dirname(to),{recursive:true});
  fs.copyFileSync(live?path.join(live,entry.target):path.resolve(__dirname,'../..',entry.source),to);
}
if(official)assert(!fs.existsSync(feed));
else if (process.argv[2]) fs.cpSync(process.argv[2],feed,{recursive:true});
else {
  const values=fmt.embedded();
  values.ten.catalog.skins.push([407603,'407603','夜蕴狼心',4,'',1,'','',[['司马懿','司马懿']]]);
  publish(feed,values,{ten:'fixture',mobile:'embedded'},values.ten);
}
const write=(name,text)=>fs.writeFileSync(path.join(appDir,name),text);
write('package.json',JSON.stringify({name:'xc-local-catalog-test',main:'main.js'}));
write('preload.js',"window.electron=require('electron')");
// Inspect the real library instance, not a re-created index. Prime the old
// lazy cache before the worker response in every webview.
write('skin.js',script.slice(start).replace('  window.__xcNativeSkinTabs = nativeSkinTabs;',
  '  window.__testVoice = tenYearVoiceLibrary; window.__testEarly = tenYearVoiceLibrary.query("1256101","冥赵云").then(r=>r.lines.length); window.__xcNativeSkinTabs = nativeSkinTabs;'));
function guest() {
  const {ipcRenderer:ipc}=window.electron;
  const phase=location.hash.slice(1);
  const report=error=>ipc.send('report',{error:String(error)});
  addEventListener('error',e=>report(e.error?.stack||e.message));
  window.XC={userID:91,addTooltip(){}};
  window.SGSMODULE=[];
  window.Laya={stage:{_children:[]}};
  window.__xcGetLocalSkinScene=()=>({account:91});
  const wm={GetWindow(){},GetWindowData(){return null}};
  const manager={GetGeneralSkinIncludeHide(){return []},GetOnlineSKinList(){return []},SendClientGeneralSkinReq(){report('unexpected request')}};
  window.__xcLayaFacade=n=>({WindowManager:wm,GeneralSkinManager:manager})[n];
  localStorage.xcLocalSkinEnabled='true';
  const received=[],original=ipc.invoke.bind(ipc);
  const t=performance.now(),startHeap=performance.memory.usedJSHeapSize;
  let high=startHeap,lag=0,previous=t,afterLoad=null,loaded=0,delayAfter=0;
  const longTasks=[];
  new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>Math.round(e.duration))))
    .observe({entryTypes:['longtask']});
  window.addEventListener('load',()=>{loaded=performance.now()-t;afterLoad=performance.now()});
  const pulse=setInterval(()=>{
    const now=performance.now();
    lag=Math.max(lag,now-previous-10);previous=now;
    if(afterLoad!=null){delayAfter=Math.max(delayAfter,now-afterLoad-10);afterLoad=now}
    high=Math.max(high,performance.memory.usedJSHeapSize);
  },10);
  ipc.invoke=async(...args)=>{
    const result=phase==='control' && args[0]==='xc:skin-catalog:v1'?{events:[]}:await original(...args);
    if (args[0]==='xc:skin-catalog:v1') {
      received.push({phase:args[1],ms:result?.ms,events:result?.events});
      const response=performance.now()-t;
      if (args[1]==='done')setTimeout(async()=>{
        try {
        clearInterval(pulse);
        const a=performance.now();
        const rows=window.__xcTenYearNative.entries(16,'司马懿',[]);
        const query=performance.now()-a;
        const selected=rows.find(x=>x.__xcTenYearEntry==='407603');
        const available=window.__xcTenYearNative.entries(688,'冥赵云',[]).map(x=>x.__xcTenYearEntry);
        const voices=[];
        for(const key of ['1256101','6256101','dynamic:8256101']){
          const result=await window.__testVoice.query(key,'冥赵云');
          voices.push({key,version:result.version,lines:result.lines.length,
            titles:[...new Set(result.lines.map(x=>x.title))],audio:result.lines.filter(x=>x.clips.length&&x.text).length});
        }
        const early=await window.__testEarly;
        window.gc?.();
        ipc.send('report',{phase,received,selected:selected?.skinname,query,lag,loaded,delayAfter,longTasks,response,voices,available,early,
          elapsed:a-t,heapGrowth:high-startHeap,heapAfterGc:window.gc?performance.memory.usedJSHeapSize:null,
          counts:window.__xcTenYearNative.status()});
        } catch (e) { report(e.stack); }
      },60);
    }
    return result;
  };
}
write('guest.html','<!doctype html><meta charset="UTF-8"><section><label class="switch"><input id="cardBackThemeSwitch" type="checkbox"></label></section><script>('+guest.toString()+')()</script><script src="skin.js"></script>');
write('index.html','<!doctype html><webview id="guest"></webview><script>const url=require("url"),p=require("path"),view=document.getElementById("guest");view.setAttribute("preload",url.pathToFileURL(p.join(__dirname,"preload.js")).href);view.src=url.pathToFileURL(p.join(__dirname,"guest.html")).href+location.hash;</script>');
function main() {
  const {app,BrowserWindow,ipcMain}=require('electron'),fs=require('fs'),path=require('path');
  app.setPath('userData',process.env.APP_FIXTURE);
  if(process.env.PHASE==='offline'){
    const cp=require('child_process'),fork=cp.fork;
    cp.fork=(file,args,options)=>fork(file,args,{...options,execArgv:['--require',path.join(__dirname,'offline.js')]});
  }
  if(process.env.OFFLINE_FIXTURE==='1') {
    // Only this isolated test app supplies a local folder instead of official URLs.
    const cp=require('child_process'),fork=cp.fork;
    cp.fork=(...args)=>{
      const proc=fork(...args),send=proc.send.bind(proc);
      proc.send=(options,...rest)=>send({...options,fixture:true},...rest);
      return proc;
    };
  }
  app.disableHardwareAcceleration();app.commandLine.appendSwitch('js-flags','--expose-gc');
  let win;
  const results=[];
  function finish(error) {
    fs.writeFileSync(path.join(app.getPath('userData'),'report.json'),JSON.stringify({error,results,version:process.versions.electron}));
    if(error) return app.exit(1);
    win.close();
    setTimeout(()=>app.quit(),300);
  }
  app.on('window-all-closed',()=>{});
  ipcMain.on('report',(event,data)=>{
    if (data.error)return finish(data.error);
    results.push(data);
    if(results.length===1)event.sender.reload();
    else finish();
  });
  process.on('uncaughtException',error=>finish(String(error.stack)));
  setTimeout(()=>finish('timeout'),70000);
  app.whenReady().then(()=>{
    win=new BrowserWindow({show:false,webPreferences:{webviewTag:true,nodeIntegration:true,contextIsolation:false,enableRemoteModule:true,backgroundThrottling:false}});
    win.loadFile(path.join(__dirname,'index.html'),{hash:process.env.PHASE});
  });
}
write('main.js','('+main.toString()+')()');
write('offline.js',"require('https').get=()=>{throw Object.assign(Error('offline'),{code:'ENETUNREACH'})}");
const env={...process.env,APP_FIXTURE:user,OFFLINE_FIXTURE:official?'0':'1'};
for(const k of Object.keys(env))if(/^(path|node.*|python.*|electron_run_as_node|npm_.*)$/i.test(k))delete env[k];
env.Path=path.join(process.env.SystemRoot,'System32');
for(const phase of official?['control','cold','migration','cached','offline']:['control','cold','cached']) {
  if(phase==='migration'){
    const folder=path.join(user,'skin-catalog-cache');
    const meta=JSON.parse(fs.readFileSync(path.join(folder,'ten.json'))).records[0];
    const v1=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(folder,meta.sha256+'.json.gz'))));
    assert(v1.voice && v1.voice.version===meta.version);
    delete v1.voice;
    const old=fmt.describe('ten',v1,fmt.embedded().ten,meta.version);
    require('../src/electron/skin-catalog-store').createStore(folder,fmt.embedded().ten).commit('ten',
      {...old.meta,base:meta.base,origin:'official-v1'},old.bytes,null,()=>{});
  }
  const run=spawnSync(path.join(runtime,'electron.exe'),['--no-sandbox','--disable-background-timer-throttling','--enable-precise-memory-info'],
    {env:{...env,PHASE:phase},cwd:runtime,timeout:phase==='control'?9000:78000,encoding:'utf8',windowsHide:true});
  const file=path.join(user,'report.json');
  const data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
  assert.equal(run.status,0,JSON.stringify({root,data,error:run.error,stderr:run.stderr?.slice(-900)}));
  assert.equal(data.results.length,2);
  for (const entry of data.results) {
    if(phase==='control'){assert(!entry.selected);assert(entry.voices.every(v=>!v.lines));continue}
    assert.equal(entry.selected,'夜蕴狼心',JSON.stringify({root,entry}));
    if(official){
      assert(!fs.existsSync(feed));
      const events=entry.received.find(x=>x.phase==='done').events;
      const mobile=events.find(e=>e.name==='mobile');
      assert(entry.available.includes('1256101') && entry.available.includes('dynamic:8256101'));
      const ten=events.find(e=>e.name==='ten');
      for(const query of entry.voices) {
        assert.equal(query.lines,7);
        assert.equal(query.audio,7);
        assert.deepEqual(query.titles,['惩魄','冥袭','黯击','阵亡']);
        assert.equal(query.version,ten.version||ten.priorVersion);
      }
      if(phase==='migration')assert(entry.received[0].events.some(e=>e.name==='ten'&&e.status==='cache-incompatible'));
      if(phase==='offline'){
        assert.equal(events.length,2);
        assert(events.every(e=>e.status==='fallback'&&e.reason==='ENETUNREACH'),JSON.stringify(events));
        continue;
      }
      assert(['current','updated'].includes(mobile?.status),JSON.stringify(events));
      if(phase==='cached')assert(mobile.bytes<512*1024 && events.find(e=>e.name==='ten').bytes<16384,'warm cache redownloaded a package');
    }
    assert.equal(entry.received.find(x=>x.phase==='done').events.find(x=>x.name==='ten').status,['cold','migration'].includes(phase)?'updated':'current');
  }
  process.stdout.write(JSON.stringify({root,version:data.version,first:data.results[0],reload:data.results[1].selected})+'\n');
}

