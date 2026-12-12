const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),assert=require('assert/strict'),{spawnSync}=require('child_process');
const create=require('../src/adapters/card-theme-client'),backend=require('../src/electron/card-effect-assets');
const project=path.resolve(__dirname,'..'),root=fs.mkdtempSync(path.join(os.tmpdir(),'xc-effect-assets-'));
const installed=process.env.XC_CARD_EFFECT_INSTALLED;
const userData=installed?fs.realpathSync(installed):path.join(root,'userData');
if(installed)assert(userData.startsWith(path.resolve(project,'../tmp')+path.sep)||userData.startsWith(os.tmpdir()+path.sep),'Only isolated installed test directories are accepted');
function copy(source,target){fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(source,target);}
if(!installed){
 for(const file of ['manifest.json','frames.png'])copy(path.join(project,'resources/card-effects/ming-domain',file),path.join(userData,'card-effects/ming-domain',file));
 for(const name of ['card-effect-assets.js','release-install.js'])copy(path.join(project,'src/electron',name),path.join(userData,'modules/runtime',name));
}
const options={roots:[path.join(userData,'card-effects')]};
function client(window){return create({window,getLaya:()=>null,getEngine:()=>null,getRegisteredUis:()=>[]});}
async function run(){
 const read=backend.createCardEffectAssetReader(options);assert((await read('ming-domain','manifest.json')).ok);assert((await read('ming-domain','frames.png')).ok);
 for(const args of [['../ming-domain','frames.png'],['ming-domain','../version.json'],['ming-domain','x.skel'],['ming-domain','C:/x.png']])assert.equal((await read(...args)).code,'invalid-asset');
 let unblock;const barrier=new Promise(r=>unblock=r);let done=false;
 const waiting=backend.createCardEffectAssetReader({...options,whenIdle:()=>barrier})('ming-domain','manifest.json').then(()=>done=true);
 await Promise.resolve();assert(!done);unblock();await waiting;
 await assert.rejects(backend.createCardEffectAssetReader({...options,whenIdle:()=>Promise.reject(Error('installation failed'))})('ming-domain','manifest.json'),/installation failed/);
 const handlers=new Map([['read-card-theme-asset',()=>({ok:true,old:true})]]);let registrations=0,bootstraps=0;
 const ipcMain={handle(name,handler){assert(!handlers.has(name));handlers.set(name,handler);registrations++;}};
 const window={electron:{ipcRenderer:{async invoke(name,...args){if(!handlers.has(name))throw Error("No handler registered for '"+name+"'");return handlers.get(name)({},...args);}},
 remote:{app:{getPath:()=>userData},require(name){if(name==='path')return path;return {bootstrapCardEffectAssets(){bootstraps++;backend.registerCardEffectAssets({ipcMain,...options});return {ok:true};}};}}}};
 const c=client(window),both=await Promise.all([c.readEffectAsset('ming-domain','manifest.json'),c.readEffectAsset('ming-domain','frames.png')]);assert(both.every(r=>r.ok));
 assert.equal(bootstraps,1);assert.equal(registrations,1);assert((await window.electron.ipcRenderer.invoke('read-card-theme-asset')).old);
 const png=path.join(userData,'card-effects/ming-domain/frames.png'),bytes=fs.readFileSync(png);fs.writeFileSync(png,'bad');assert.equal((await c.readEffectAsset('ming-domain','frames.png')).code,'invalid-png');fs.writeFileSync(png,bytes);
 assert.equal(bootstraps,1);assert.equal((await client({}).readEffectAsset('ming-domain','manifest.json')).code,'host-unavailable');
 let badBoot=0;const fail=client({electron:{ipcRenderer:{invoke:async()=>{throw Error("No handler registered for 'read-card-effect-asset'");}},remote:{app:{getPath:()=>userData},require:name=>name==='path'?path:{bootstrapCardEffectAssets(){badBoot++;return {ok:false};}}}}});
 await fail.readEffectAsset('ming-domain','manifest.json');await fail.readEffectAsset('ming-domain','manifest.json');assert.equal(badBoot,1);
 const unrelated=client({electron:{ipcRenderer:{invoke:async()=>{throw Error('install barrier');}},remote:{require(){throw Error('must not bootstrap');}}}});
 await assert.rejects(unrelated.readEffectAsset('ming-domain','manifest.json'),/install barrier/);
 process.stdout.write('PASS effect reader contract, installation barrier, old handler coexistence, concurrent/bounded bootstrap, bad PNG and error boundaries\n');
 if(process.argv.includes('--native'))nativeProbe();
}
function nativeProbe(){
 const host='F:/Game/SGSOL',runtime=path.join(root,'electron'),app=path.join(runtime,'resources/app');fs.mkdirSync(app,{recursive:true});
 copy(path.join(host,'SGSOL.exe'),path.join(runtime,'electron.exe'));
 for(const entry of fs.readdirSync(host,{withFileTypes:true}))if(entry.isFile()&&/\.(dll|pak|dat|bin|json)$/.test(entry.name))copy(path.join(host,entry.name),path.join(runtime,entry.name));
 copy(path.join(host,'locales/en-US.pak'),path.join(runtime,'locales/en-US.pak'));
 fs.writeFileSync(path.join(app,'package.json'),JSON.stringify({name:'xc-effect-probe',version:'1.0.0',main:'main.js'}));
 const report=path.join(root,'native-result.json');
 let hostHandler='';
 if(installed){
  const hostSource=fs.readFileSync(path.join(host,'resources/app/main.js'),'utf8');
  const start=hostSource.indexOf("ipcMain.handle('read-local-script', async () => {"),end=hostSource.indexOf('\n});',start)+5;
  assert(start>=0&&end>start);hostHandler=hostSource.slice(start,end);
  fs.writeFileSync(path.join(root,'host-read-local-script.js'),hostHandler);
 }
 fs.writeFileSync(path.join(app,'preload.js'),"window.electron=require('electron');");
 const renderer=`const client=(${create.toString()})({window,getLaya:()=>null,getEngine:()=>null,getRegisteredUis:()=>[]});
 (async()=>{const results=await Promise.all([client.readEffectAsset('ming-domain','manifest.json'),client.readEffectAsset('ming-domain','frames.png')]);
 const legacy=await electron.ipcRenderer.invoke('read-card-theme-asset');
 let script=null;if(${!!installed}){const local=await electron.ipcRenderer.invoke('read-local-script');if(!local.success)throw Error('actual host read failed');
 script={sha256:require('crypto').createHash('sha256').update(local.data).digest('hex'),modules:(local.data.match(/BEGIN GENERATED MODULE:/g)||[]).length,hasEffects:local.data.includes('BEGIN GENERATED MODULE: card-effects')};if(!script.hasEffects)throw Error('effect module absent');}
 electron.ipcRenderer.send('result',{ok:results.every(r=>r.ok)&&legacy.old,sha:results[1].sha256,bytes:results[1].dataUrl.length,script});})().catch(e=>electron.ipcRenderer.send('result',{ok:false,error:String(e.stack||e)}));`;
 fs.writeFileSync(path.join(app,'index.html'),'<meta charset="utf-8"><script>'+renderer+'</script>');
 fs.writeFileSync(path.join(app,'main.js'),`const {app,BrowserWindow,ipcMain}=require('electron'),fs=require('fs'),path=require('path');
 app.setPath('userData',${JSON.stringify(userData)});app.disableHardwareAcceleration();let registrations=0;
 const scriptPath=path.join(app.getPath('userData'),'三国杀打小抄.js');
 const getXiaochaoInstallCoordinator=()=>require(path.join(app.getPath('userData'),'modules/runtime/release-install.js')).getInstallCoordinator({targetDirectory:app.getPath('userData')});
 const logMessage=()=>{};
 ${hostHandler}
 ipcMain.handle('read-card-theme-asset',()=>({ok:true,old:true}));const original=ipcMain.handle.bind(ipcMain);
 ipcMain.handle=(name,...args)=>{if(name==='read-card-effect-asset')registrations++;return original(name,...args)};
 const finish=result=>{fs.writeFileSync(${JSON.stringify(report)},JSON.stringify({...result,registrations,electron:process.versions.electron,node:process.versions.node}));app.exit(result.ok&&registrations===1?0:1)};
 ipcMain.on('result',(_,result)=>finish(result));setTimeout(()=>finish({ok:false,error:'timeout'}),20000);
 app.whenReady().then(()=>{const win=new BrowserWindow({show:false,webPreferences:{nodeIntegration:true,contextIsolation:false,enableRemoteModule:true,sandbox:false,preload:path.join(__dirname,'preload.js')}});win.loadFile(path.join(__dirname,'index.html'));});`);
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=spawnSync(path.join(runtime,'electron.exe'),[],{env,windowsHide:true,timeout:30000});
 const result=fs.existsSync(report)?JSON.parse(fs.readFileSync(report)):{};assert.equal(child.status,0,JSON.stringify(result));
 assert(result.ok&&result.registrations===1);process.stdout.write('PASS real isolated legacy IPC '+JSON.stringify(result)+'\nReport: '+report+'\n');
}
run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
