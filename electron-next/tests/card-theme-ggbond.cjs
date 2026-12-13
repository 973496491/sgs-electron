const assert=require('assert/strict');
const {fixture}=require('./card-theme.cjs'),manifest=require('../resources/card-themes/ggbond/manifest.json');
const next=()=>new Promise(r=>setTimeout(r,5));
function setup(options={}){
 const h=fixture(options),reads=[];
 h.client.readThemeAsset=async(id,file)=>{reads.push([id,file]);return options.read?options.read(id,file):file==='manifest.json'?{ok:true,manifest}:{ok:true,dataUrl:id+'/'+file};};
 const make=h.client.makeTexture;
 h.client.makeTexture=async(url,size)=>{if(options.load)await options.load(url);return url.startsWith('ggbond/')?{id:url,width:size[0],height:size[1]}:make(url,size);};
 return {...h,reads};
}
(async()=>{
 const h=setup(),ui=h.view();h.feature.start();assert(await h.feature.setMode('ggbond'));
 assert.equal(h.reads.length,45,'four suits share one physical image request');assert.equal(ui.bmpNumber.texture.id,'red_2');assert.equal(ui.bmpFlower.texture.id,'heart');
 let cases=0;for(const key of Object.keys(manifest.faces))for(let f=1;f<=4;f++)for(let n=1;n<=13;n++){
  Object.assign(ui.theCard,{ResName:key.replace(/_png$/,''),CardFlower:f,CardNumber:n});ui.UpdateCardFace();
  assert.equal(ui.bmpFace.texture.id,'ggbond/faces/'+key+'.png');assert.equal(ui.bmpNumber.texture.id,(f<3?'red_':'black_')+({1:'A',11:'J',12:'Q',13:'K'}[n]||n));cases++;
 }
 ui.theCard.ResName='Unmapped';ui.UpdateCardFace();assert.equal(ui.bmpFace.texture.id,'Unmapped_png');
 Object.assign(ui.theCard,{ResName:'Shan',CardFlower:1,CardNumber:2});ui.UpdateCardFace();await h.feature.setMode('tarot');assert(ui.bmpNumber.texture.id.includes('ranks/'));
 await h.feature.setMode('ggbond');assert.equal(ui.bmpNumber.texture.id,'red_2');assert.equal(ui.bmpFlower.texture.id,'heart');
 h.config.cardBackSwitch=false;await next();assert.equal(ui.bmpFace.texture.id,'Shan_png');h.config.cardBackSwitch=true;await next();assert(ui.bmpFace.texture.id.startsWith('ggbond/'));
 ui.Clear();assert.equal(ui.bmpFace.texture.id,'EMPTY');h.feature.dispose();h.client.dispose();
 const missing=setup({read:async(id,file)=>file==='manifest.json'?{ok:true,manifest}:{ok:false,code:'missing'}});missing.feature.start();await missing.feature.setMode('miao');assert.equal(await missing.feature.setMode('ggbond'),false);assert.equal(missing.feature.getMode(),'miao');assert.equal(missing.storage.get('xcCardFaceTheme'),'miao');missing.feature.dispose();
 const partial=setup({read:async(id,file)=>file==='manifest.json'?{ok:true,manifest}:file==='faces/Shan_png.png'?{ok:false,code:'missing'}:{ok:true,dataUrl:id+'/'+file}}),p=partial.view();partial.feature.start();await partial.feature.setMode('ggbond');assert.equal(p.bmpFace.texture.id,'Shan_png');assert.equal(p.bmpNumber.texture.id,'red_2');partial.feature.dispose();
 let release;const gate=new Promise(r=>release=r);const slow=setup({load:async url=>{if(url.startsWith('ggbond/'))await gate;}}),v=slow.view();slow.feature.start();const pending=slow.feature.setMode('ggbond');await next();await slow.feature.setMode('original');release();assert.equal(await pending,false);assert.equal(v.bmpFace.texture.id,'Shan_png');slow.feature.dispose();
 let finish;const late=setup({load:()=>new Promise(r=>finish=r)});late.client.readThemeAsset=async(id,file)=>file==='manifest.json'?{ok:true,manifest:{...manifest,faces:{Shan_png:manifest.faces.Shan_png}}}:{ok:true,dataUrl:id+'/'+file};late.feature.start();const job=late.feature.setMode('ggbond');await next();late.feature.dispose();finish();assert.equal(await job,false);assert(late.released.some(x=>x.texture));
 // Identical relative paths must not alias across themes.
 const namespaced=setup({read:async(id,file)=>file==='manifest.json'?{ok:true,manifest:{...manifest,faces:{Shan_png:{1:'faces/Shan_heart.png'}}}}:{ok:true,dataUrl:id+'/'+file}}),a=namespaced.view();namespaced.feature.start();await namespaced.feature.setMode('tarot');const tarot=a.bmpFace.texture;await namespaced.feature.setMode('ggbond');assert.notEqual(a.bmpFace.texture,tarot);assert.equal(a.bmpFace.texture.id,'ggbond/faces/Shan_heart.png');namespaced.feature.dispose();
 const retained=setup(),discard=retained.view(),keys=['bmpFace2','bmpNormalName','bmpNameBg','bmpName','bmpCardType','bmpSmallDesc'];
 retained.Ui.prototype.layout=function(){};delete discard.layout;
 discard.isNewCardUI=false;for(const key of keys)discard[key]={visible:true};
 retained.feature.start();await retained.feature.setMode('ggbond');assert(keys.every(key=>!discard[key].visible),'legacy mode cannot exclude retained content layers');
 discard.bmpFace2.visible=true;discard.layout();assert(!discard.bmpFace2.visible,'layout reconciles a returned original illustration');
 await retained.feature.setMode('original');assert(keys.every(key=>discard[key].visible),'original restores actual prior content flags');retained.feature.dispose();
 process.stdout.write('PASS ggbond: '+cases+' resource/suit/rank combinations; shared paths, four-theme restoration, master switch, missing/partial failure, fast selection, late disposal and namespace isolation\n');
})().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
