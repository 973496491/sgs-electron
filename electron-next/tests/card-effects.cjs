const assert=require('node:assert/strict'),createClient=require('../src/adapters/card-theme-client'),createFeature=require('../src/features/card-effects');
const spec=require('../resources/card-effects/ming-domain/manifest.json');
const wait=()=>new Promise(r=>setTimeout(r,5));
function fixture(saved='none'){
 const calls={reads:0,loads:0,scans:0,frames:0},timers=new Map(),logs=[],store=new Map([['xcCardEffect',saved]]),pending=[];
 class Node {constructor(texture){this.texture=texture;this.visible=true;}size(width,height){Object.assign(this,{width,height});}pos(x,y){Object.assign(this,{x,y});}draw(){}clear(){this.cleared=true;}}
 class Ui {
  constructor(){this.theCard={ResName:'Sha',CardNumber:7};this.bmpFace=new Node({});this.width=93;this.height=130;this.nodes=new Set();}
  UpdateCardFace(){}ChangeFlowerAndNumber(){}Draw(){return 27;}layout(){}Clear(){this.theCard=null;}clear(){this.Clear();}destroy(){this.destroyed=true;}
  get visible(){return this._visible!==false;}set visible(v){this._visible=v;}
  get Gray(){return !!this._gray;}set Gray(v){this._gray=v;}
  addDrawChild(node){this.nodes.add(node);node.mouseEnabled=true;}removeDrawChild(node){this.nodes.delete(node);node.clear();}
 }
 let scene={SelfSeatUi:{cardContainer:{cardUis:[]}}};
 const engine={timer:{frameLoop(_n,owner,callback){assert(!timers.has(owner));timers.set(owner,callback);},clear(owner){timers.delete(owner);}},
  Loader:{IMAGE:'image'},Handler:{create:(_,f)=>f},Texture:{create(parent,x,y,width,height){calls.frames++;return {bitmap:parent.bitmap,width,height,destroy(){this.destroyed=true;}};}},
  loader:{load(url,done){calls.loads++;pending.push(()=>done());if(!calls.slow)setImmediate(()=>pending.shift()?.());},getRes:()=>({width:1800,height:900,bitmap:{}}),clearRes(){},cancelLoadByUrl(){}}};
 const client=createClient({window:{setTimeout,clearTimeout},getEngine:()=>engine,getLaya:()=>({class:()=>Ui,gamescene:scene}),getRegisteredUis:()=>{calls.scans++;return scene.SelfSeatUi.cardContainer.cardUis;}});
 client.readEffectAsset=async(_id,file)=>{calls.reads++;return file==='manifest.json'?{ok:true,manifest:spec}:{ok:true,dataUrl:'sheet'};};
 const feature=createFeature({window:{setTimeout,clearTimeout},storage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},client,getEngine:()=>engine,log:v=>logs.push(v)});
 const add=()=>{const ui=new Ui();scene.SelfSeatUi.cardContainer.cardUis.push(ui);return ui;};
 return {feature,client,engine,add,store,calls,timers,logs,pending,tick(){for(const [owner,fn]of [...timers])fn.call(owner);},setScene(){scene={SelfSeatUi:{cardContainer:{cardUis:[]}}};},uis:()=>scene.SelfSeatUi.cardContainer.cardUis};
}
async function ready(h){for(let i=0;i<30&&h.feature.status().frames!==50;i++)await wait();assert.equal(h.feature.status().frames,50);}
async function run(){
 const h=fixture(),a=h.add(),b=h.add();h.feature.start();h.feature.start();assert.equal(h.calls.reads,0);assert.equal(h.timers.size,0);
 const other={afterUpdate(){other.calls++;},calls:0},unsub=h.client.subscribe(other);
 h.feature.setMode('ming-domain');await ready(h);assert.equal(h.feature.status().nodes,2);assert.equal(h.calls.loads,1);assert.equal(h.calls.frames,51);assert.equal(h.timers.size,1);assert.equal(h.calls.scans,0);
 const original=a.theCard,old=[...a.nodes][0];for(let i=0;i<10;i++){a.Draw();h.tick();}await wait();assert.equal(a.nodes.size,1);assert.equal(a.theCard,original);
 a.clear(false);a.theCard=original;a.Draw();await wait();assert.equal(a.nodes.size,1);assert(!a.nodes.has(old));
 a.theCard={ResName:'Shan'};h.tick();a.UpdateCardFace();await wait();assert.equal(a.nodes.size,1);
 a.visible=false;b.visible=false;h.tick();assert.equal(h.timers.size,0);a.visible=true;await wait();assert.equal(h.timers.size,1);
 h.feature.setMode('none');assert.equal(h.feature.status().nodes,0);assert.equal(h.timers.size,0);a.UpdateCardFace();assert(other.calls>0);
 h.feature.setMode('ming-domain');await ready(h);h.setScene();h.feature.refresh();assert.equal(a.nodes.size,0);assert.equal(h.timers.size,0);
 const fresh=h.add();fresh.Draw();await ready(h);assert.equal(fresh.nodes.size,1);
 h.feature.suspend();assert.equal(fresh.nodes.size,0);h.feature.refresh();assert.equal(h.feature.status().nodes,0);h.feature.resume();await ready(h);
 h.feature.dispose();assert.equal(h.timers.size,0);assert.equal(fresh.nodes.size,0);assert.equal(h.store.get('xcCardEffect'),'ming-domain');unsub();h.client.dispose();
 const late=fixture('ming-domain');late.calls.slow=true;const v=late.add();late.feature.start();for(let i=0;i<20&&!late.pending.length;i++)await wait();late.feature.dispose();late.pending.forEach(fn=>fn());await wait();assert.equal(v.nodes.size,0);assert.equal(late.timers.size,0);late.client.dispose();
 const waiting=fixture('ming-domain');waiting.feature.start();assert(waiting.logs.some(line=>line.includes('目标检查 scene=true container=true handUis=0 adapterReady=true')));
 const logCount=waiting.logs.length;waiting.feature.refresh();waiting.feature.refresh();assert.equal(waiting.logs.length,logCount,'unchanged waiting context does not spam logs');waiting.feature.dispose();waiting.client.dispose();
 process.stdout.write('PASS default/off independence, shared sheet/clock, no tree scan, idempotent draw, sort clear(false), card reuse, hide/wake, scene/end/resume and late disposal\n');
}
if(require.main===module)run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
module.exports={fixture,ready};
