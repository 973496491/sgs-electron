'use strict'
// Runs under the verified client Node runtime. Only read the known local build.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),vm=require('vm')
const [archive,out,payload]=process.argv.slice(2)
const bytes=require('original-fs').readFileSync(archive)
const digest='18e3f7e89483ce4b9e13ef1e09ae13d4bf3cda5b7e101389484728d0cd3b861a'
if(crypto.createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('仅支持官服 1.1.6')
const root=JSON.parse(bytes.toString('utf8',16,16+bytes.readUInt32LE(12)))
function read(name){
 const e=name.split('/').reduce((d,p)=>d.files[p],root)
 const start=8+bytes.readUInt32LE(4)+Number(e.offset)
 return bytes.slice(start,start+e.size)
}
function lines(name,n,m){return read(name).toString().split(/\r?\n/).slice(n-1,m).join('\n')+'\n'}
function write(name,data){
 if(name.endsWith('.js'))new vm.Script(data.toString(),{filename:name})
 fs.writeFileSync(path.join(out,name),data,{flag:'wx'})
}
const addon=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
fs.mkdirSync(out)
for(const folder of ['res','script'])fs.mkdirSync(path.join(out,folder))
for(const name of Object.keys(root.files.res.files)) write('res/'+name,read('res/'+name))
write('icon.png',read('icon.png'))
write('package.json',read('package.json'))
for(const name of ['host.js','effects.js','menu.js'])write(name,addon(name))
write('script/account-picker.js',fs.readFileSync(path.join(payload,'modules/runtime/account-picker.js')))
const start="const official=require('path').join(process.resourcesPath,'app.asar');\n"+
"if(require('crypto').createHash('sha256').update(require('original-fs').readFileSync(official)).digest('hex')!=='"+digest+"'){\n"+
" const app=require('electron').app;app.setAppPath(official);app.setVersion(require(official+'/package.json').version);require(official)\n}\n"
const main=read('main.js').toString()
 .replace('require("electron-updater")',"require(official+'/node_modules/electron-updater')")
 .replace('function loadWindow()', "const xc=require('./host');\nfunction loadWindow()")
 .replace('width: 1400',"width: xc.config.get('width')")
 .replace('height: 820',"height: xc.config.get('height')")
 .replace("mainWindow.loadFile(", "xc.attach(mainWindow);\n    mainWindow.loadFile(")
write('main.js',start+'else {\n'+main+'\n}')
write('index_wd.html',read('index_wd.html').toString().replace(/if [(]SgsCensus[)]/g,'if (window.SgsCensus)').replace(/<script>\s*window\.loadElectronFrame\(\);/,'<script src="./script/account-picker.js"></script>\n<script>window.loadElectronFrame();'))
write('script/electron_frame.js',lines('script/electron_frame.js',1,194)
 .replace('if (isDeBug == "true") {','{')+
 "attachXc(webview,loginURL,remote.getGlobal('config').get('packageId')||window.PackageId);\n}\n"+addon('frame.js'))
const picker=fs.readFileSync(path.join(out,'script/account-picker.js'),'utf8')
const fill=picker.slice(picker.indexOf('  function fillLogin('),picker.indexOf('  const css ='))
if(!fill.includes('function fillLogin(record)') || !picker.includes('options.fillTarget'))throw Error('账号组件不完整')
write('script/electron_renderer.js',read('script/electron_renderer.js').toString()+'\n'+fill+'\n'+addon('guest.js'))
write('.xc116',digest)

