const assert=require('node:assert/strict');
const create=require('../src/adapters/card-theme-client');
const calls=[],callbacks=[],cancelled=[];
const nativeError=Error('native');
class Ui {
 ChangeFlowerAndNumber(){} UpdateCardFace(value){calls.push(['native',this,value]);if(value===nativeError)throw value;return value;}
 Draw(value){return value;}
}
const native=Ui.prototype.UpdateCardFace,window={setTimeout,clearTimeout};
const textures=new Map();
const engine={Handler:{create:(_owner,done)=>done},Loader:{IMAGE:'image'},Texture:{create:()=>({})},
 loader:{load(url,done){callbacks.push({url,done});},getRes:url=>textures.get(url),cancelLoadByUrl:url=>cancelled.push(url)}};
const client=create({window,getLaya:()=>({class:()=>Ui}),getEngine:()=>engine,getRegisteredUis:()=>[]});
async function run(){
 const a={beforeUpdate:(ui,args)=>calls.push(['a-before',ui,args[0]]),afterUpdate:()=>calls.push(['a-after'])};
 const b={afterUpdate:()=>calls.push(['b-after'])};
 const stopA=client.subscribe(a),stopB=client.subscribe(b);client.subscribe(a);assert(client.start());
 const installed=Ui.prototype.UpdateCardFace;client.start();assert.equal(Ui.prototype.UpdateCardFace,installed);
 const ui=new Ui();assert.equal(ui.UpdateCardFace(17),17);
 assert.deepEqual(calls.map(x=>x[0]),['a-before','native','a-after','b-after']);assert.equal(calls[1][1],ui);calls.length=0;
 stopA();stopA();ui.UpdateCardFace(18);assert.deepEqual(calls.map(x=>x[0]),['native','b-after']);calls.length=0;
 const bad={beforeUpdate(){throw Error('observer');},afterUpdate(){throw Error('after');}};
 const stopBad=client.subscribe(bad);ui.UpdateCardFace(19);assert(calls.some(x=>x[0]==='b-after'));calls.length=0;
 assert.throws(()=>ui.UpdateCardFace(nativeError),error=>error===nativeError);assert(!calls.some(x=>x[0]==='b-after'));stopBad();
 const one=client.makeTexture('one',[93,130],a),two=client.makeTexture('two',[93,130],b);
 client.cancelLoads(a);assert.equal(await one,null);assert.deepEqual(cancelled,['one']);
 textures.set('two',{width:1800,height:900});callbacks.find(x=>x.url==='two').done();assert((await two).width===93);
 const sharedA=client.makeTexture('shared',[93,130],a),sharedB=client.makeTexture('shared',[93,130],b);
 client.cancelLoads(a);assert.equal(await sharedA,null);assert(!cancelled.includes('shared'));
 textures.set('shared',{width:1800,height:900});for(const x of callbacks.filter(x=>x.url==='shared'))x.done();assert(await sharedB);
 const before=Ui.prototype.UpdateCardFace,later=function(...args){return before.apply(this,args);};Ui.prototype.UpdateCardFace=later;
 stopB();client.dispose();assert.equal(Ui.prototype.UpdateCardFace,later);
 calls.length=0;assert.equal(ui.UpdateCardFace(21),21);assert.deepEqual(calls.map(x=>x[0]),['native']);
 assert.equal(client.isReady(),false);assert.equal(Ui.prototype.Draw(22),22);assert.notEqual(native,later);
 process.stdout.write('PASS observer order, duplicate start, unsubscribe isolation, callback/native errors, owner cancellation, shared URL cancellation and cooperative final cleanup\n');
}
run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
