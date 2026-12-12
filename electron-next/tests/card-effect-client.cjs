const assert=require('node:assert/strict'),create=require('../src/adapters/card-theme-client');
const spec=require('../resources/card-effects/ming-domain/manifest.json');
const loaded=new Map(),pending=[],released=[],bitmap={id:'sheet'};
class Node {
 constructor(texture){this.texture=texture;this.visible=true;} draw(){}clear(){this.cleared=true;}size(width,height){Object.assign(this,{width,height});}pos(x,y){Object.assign(this,{x,y});}
}
class Ui {
 UpdateCardFace(){}ChangeFlowerAndNumber(){}layout(){}
 addDrawChild(node){this.nodes.add(node);node.mouseEnabled=true;}
 removeDrawChild(node){this.nodes.delete(node);node.clear();}
}
const engine={Loader:{IMAGE:'image'},Handler:{create:(_,f)=>f},Texture:{create(parent,x,y,width,height){return {bitmap:parent.bitmap,x,y,width,height,destroy(){this.destroyed=true;}};}},
 loader:{load(url,done){pending.push({url,done});},getRes:url=>loaded.get(url),clearRes:url=>released.push(url),cancelLoadByUrl(){}}};
const scene={SelfSeatUi:{cardContainer:{cardUis:[]}}};
const client=create({window:{setTimeout,clearTimeout},getEngine:()=>engine,getLaya:()=>({class:()=>Ui,gamescene:scene}),getRegisteredUis:()=>scene.SelfSeatUi.cardContainer.cardUis});
const owner={};client.subscribe(owner);client.start();
const ui=Object.assign(new Ui(),{theCard:{ResName:'Sha',CardNumber:7},bmpFace:new Node({}),width:93,height:130,nodes:new Set()});
scene.SelfSeatUi.cardContainer.cardUis.push(ui);
async function run(){
 assert.equal(client.describeEffectTarget(ui).card,ui.theCard);
 const preview=Object.assign(new Ui(),ui);assert.equal(client.describeEffectTarget(preview),null);
 for(const flag of ['IsEmpty','IsYiCard','IsVirtualCard','IsMultiSkillState']){ui.theCard[flag]=true;assert.equal(client.describeEffectTarget(ui),null);delete ui.theCard[flag];}
 ui.isPokerCardFace=true;assert.equal(client.describeEffectTarget(ui),null);ui.isPokerCardFace=false;
 const request=client.loadEffectSheet('sheet',spec,owner);loaded.set('sheet',{width:1800,height:900,bitmap});pending.shift().done();const result=await request.promise;
 assert.equal(result.source.width,1800);assert.equal(result.source.height,900);assert.equal(result.frames.length,50);
 assert(result.frames.every(f=>f.bitmap===bitmap));assert.equal(result.frames[49].x,1620);assert.equal(result.frames[49].y,720);
 const node=client.createEffectNode(ui,result.frames[0]);assert(node);assert(client.attachEffectNode(ui,node,spec));
 assert.equal(node.mouseEnabled,false);assert.equal(ui.nodes.size,1);assert.deepEqual([node.x,node.y,node.width,node.height],[-36,-15,166,160]);
 ui.width=186;ui.height=260;ui.Gray=true;client.layoutEffectNode(ui,node,spec);assert.deepEqual([node.x,node.y,node.width,node.height],[-72,-30,332,320]);assert(node.Gray);
 client.detachEffectNode(ui,node);assert.equal(ui.nodes.size,0);assert(node.cleared);
 request.release();request.release();assert.equal(result.frames.length,0);assert(result.source.destroyed);
 const late=client.loadEffectSheet('late',spec,owner);late.cancel();assert.equal(await late.promise,null);
 loaded.set('late',{width:1800,height:900,bitmap});pending.shift().done();
 const bad=client.loadEffectSheet('bad',spec,owner);loaded.set('bad',{width:93,height:130,bitmap});pending.shift().done();assert.equal(await bad.promise,null);
 client.dispose();assert(released.includes('sheet')&&released.includes('bad'));
 process.stdout.write('PASS hand membership/special-card gates, physical sheet/shared 50 frames, factory/layout/Gray/mouse, idempotent cleanup and cancelled late/invalid sheet\n');
}
run().catch(e=>{process.stderr.write(e.stack+'\n');client.dispose();process.exitCode=1;});
