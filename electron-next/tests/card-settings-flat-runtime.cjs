// Exercise the actual shared registry and refresh functions with existing Flat cards.
// These UIs intentionally live only in seat.cardContainer.cardUis, not in scene._children.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const createClient=require('../src/adapters/card-theme-client'),createTheme=require('../src/features/card-theme'),createEffects=require('../src/features/card-effects');
const arg=process.argv.indexOf('--source'),source=fs.readFileSync(arg<0?path.join(__dirname,'../resources/daxiaochao.user.js'):process.argv[arg+1],'utf8');
const table=require('../../doc/彩虹表.js').tables._0x262d,mappings={...table.all,...table.used};
const manifest=require('../resources/card-themes/tarot/manifest.json'),effectSpec=require('../resources/card-effects/ming-domain/manifest.json');
function slice(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert(start>=0&&end>start);return source.slice(start,end);}
function setup(){
 const config={cardBackSwitch:true,miaoCardSwitch:false},native={id:'original'},gold={id:'gold'},custom={id:'custom'};
 let back='origin',scans=0;
 class Node{constructor(texture){this.texture=texture;this.visible=true;}draw(){}clear(){}pos(){}size(width,height){Object.assign(this,{width,height});}}
 class Ui{
  constructor(id){this.theCard={cardId:id,ResName:'Shan',CardFlower:1,CardNumber:2,IsEmpty:id===0};this.bmpFace=new Node(native);this.bmpNumber=new Node(native);this.bmpFlower=new Node(native);this.width=93;this.height=130;this.nodes=new Set();}
  get Card(){return this.theCard;}UpdateCardFace(){this.SetCardFace();}RefreshCardFace(){this.SetCardFace();}SetCardFace(){this.bmpFace.texture=native;}ChangeFlowerAndNumber(){}Draw(){}clear(){}Clear(){}destroy(){this.destroyed=true;}
  addDrawChild(node){this.nodes.add(node);}removeDrawChild(node){this.nodes.delete(node);}
 }
 const hand=new Ui(1),unknown=new Ui(0),muniu=new Ui(2),seat={cardContainer:{cardUis:[unknown],muniuCardUis:[]}};
 const scene={_children:[],SelfSeatUi:{cardContainer:{cardUis:[hand],muniuCardUis:[muniu]}},seatContainer:{seatUIs:[seat]}};
 const facade={scene,gamescene:scene,classes:{},get:()=>null,find:()=>null,
  caller:Object.assign(()=>undefined,{has:()=>false,method(){}})};
 // Execute the actual facade method: no NormalCardUi branch/export means live UIs are required.
 const classStart=source.indexOf('    class(n, t, e) {'),classEnd=source.indexOf('    get(n, t, e = !1, i) {',classStart);
 assert(classStart>=0&&classEnd>classStart);
 facade.class=vm.runInNewContext('({'+source.slice(classStart,classEnd)+'}).class',
  {_0x47c207:k=>require('../../doc/彩虹表.js').tables._0x3812.all[k]});
 const textures=new Map(),clocks=new Map();
 const engine={URL:{formatURL:url=>url},Loader:{textureMap:{},IMAGE:'image'},Handler:{create:(_,fn)=>fn},
  Texture:{create(parent,x,y,width,height){return {bitmap:parent.bitmap,width,height,destroy(){this.destroyed=true;}};}},
  timer:{frameLoop(_interval,owner,fn){clocks.set(owner,fn);},clear(owner){clocks.delete(owner);}},
  loader:{load(url,done){textures.set(url,{width:1800,height:900,bitmap:{}});setImmediate(done);},getRes:url=>({gold,custom}[url]||textures.get(url)),clearRes(){},cancelLoadByUrl(){}}};
 const scope={window:{},Laya:engine,appendLocalSkinDebugLine(){},_0x43fec8:k=>mappings[k],_0x10ff56:{laya:facade},
  _0x293ce3:()=>config,_0x5db4b9:()=>config.miaoCardSwitch,_0x2beec1:()=>true,_0x19e0b1:()=>config.cardBackSwitch,
  _0x1dffb0:()=>back==='origin',_0x4feefe:()=>back};
 const context=vm.createContext(scope);
 vm.runInContext(slice('  function _0xca70c3()', '  function _0xe6980e()')+
  slice('  function _0x52c243()', '  function installCardThemeRuntime()')+'\nglobalThis.runtime=_0x52c243();globalThis.refreshBack=_0xca70c3;',context);
 const runtime=scope.runtime;
 const client=createClient({window:{setTimeout,clearTimeout},getLaya:()=>facade,getEngine:()=>engine,getRegisteredUis:()=>{scans++;return runtime.listCardUis();}});
 client.readAsset=async file=>file==='manifest.json'?{ok:true,manifest}:{ok:true,dataUrl:file};
 client.makeTexture=async file=>({id:file});client.releaseTexture=()=>{};
 client.readEffectAsset=async(_id,file)=>file==='manifest.json'?{ok:true,manifest:effectSpec}:{ok:true,dataUrl:'sheet'};
 const store=new Map(),storage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)};
 const window={setTimeout,clearTimeout,addEventListener(){},removeEventListener(){}};
 const theme=createTheme({window,document:{},storage,client,getConfig:()=>config,setMiaoEnabled:async()=>{},log(){}});
 const effects=createEffects({window,storage,client,getEngine:()=>engine,log(){}});
 return {runtime,theme,effects,client,scene,hand,unknown,muniu,native,gold,custom,clocks,scans:()=>scans,
  setBack(value){back=value;return scope.refreshBack();}};
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
 const h=setup();
 try{
  assert.equal(h.runtime.listCardUis().length,3,'existing Flat hand/back/muniu UIs must be registered before any new Draw');
  h.theme.start();h.effects.start();
  await h.theme.setMode('tarot');assert.equal(h.hand.bmpFace.texture.id,'faces/Shan_heart.png','selection must change actual existing card texture');
  assert(h.setBack('gold'));assert.equal(h.unknown.bmpFace.texture,h.gold,'gold back must refresh existing hidden card');
  assert(h.setBack('custom'));assert.equal(h.unknown.bmpFace.texture,h.custom,'custom back must refresh existing hidden card');
  assert(h.setBack('origin'));assert.equal(h.unknown.bmpFace.texture,h.native,'original back must restore existing hidden card');
  h.effects.setMode('ming-domain');for(let i=0;i<30&&h.effects.status().state!=='ready';i++)await sleep(5);
  assert.equal(h.effects.status().state,'ready');assert.equal(h.effects.status().nodes,1);assert.equal(h.hand.nodes.size,1);
  assert.equal(h.unknown.nodes.size,0);assert.equal(h.muniu.nodes.size,0);
  const scans=h.scans();for(const [owner,tick]of [...h.clocks])for(let i=0;i<5;i++)tick.call(owner);assert.equal(h.scans(),scans,'animation must not scan the registry');
  h.effects.setMode('none');assert.equal(h.hand.nodes.size,0);assert.equal(h.clocks.size,0);
  await h.theme.setMode('original');assert.equal(h.hand.bmpFace.texture,h.native);
  const count=h.runtime.cardUiRegistry.size;h.runtime.listCardUis();h.runtime.listCardUis();assert.equal(h.runtime.cardUiRegistry.size,count,'repeat discovery is idempotent');
  process.stdout.write('PASS existing Flat UI discovery, actual face/back/effect updates, original/none restoration, scope and no animation scans\n');
 }finally{h.effects.dispose();h.theme.dispose();h.client.dispose();}
}
if(require.main===module)run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
module.exports={setup,run};
