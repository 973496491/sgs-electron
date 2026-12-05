// Actual official human SK/PNG and Laya: pixel-level regression for character occlusion.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),engine=path.join(root,'tmp/self-general-name-native-style-20261129');
const assets=path.join(__dirname,'fixtures/peixiu-human-20261205'),fixture=require('./fixtures/peixiu-20261205.json');
const featureArg=process.argv.indexOf('--feature');
const createAssist=require(featureArg>=0?path.resolve(process.argv[featureArg+1]):'../src/features/peixiu-assist');
const createClient=require('../src/adapters/peixiu-client'),createSolver=require('../src/features/peixiu-solver');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xc-peixiu-arrow-visibility-'));
for(const [name,info]of Object.entries(JSON.parse(fs.readFileSync(path.join(assets,'sources.json'),'utf8')))){
 const data=fs.readFileSync(path.join(assets,name));assert.equal(data.length,info.bytes);assert.equal(require('node:crypto').createHash('sha256').update(data).digest('hex'),info.sha256);
}
async function run(){
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 Laya.init(1100,650);Laya.stage.bgColor='#303940';await wait(30);
 const template=new Laya.Templet();
 await new Promise((resolve,reject)=>{template.once(Laya.Event.COMPLETE,null,resolve);template.once(Laya.Event.ERROR,null,reject);template.loadAni('/FX_MatchGame_peixiu_ren.sk');});
 const scene=new Laya.Sprite();Laya.stage.addChild(scene);
 const client=createClient({getEngine:()=>Laya,getScene:()=>scene,getTables:()=>({cells:fixture.maps,rewards:fixture.rewards}),document});
 const solver=createSolver(),results=[],screenshots={};let feature,bg;
 const capture=png=>{const snap=Laya.stage.drawToCanvas(1100,650,0,0),image=snap.getContext('2d').getImageData(0,0,1100,650);if(png)screenshots[png]=snap.source.toDataURL('image/png');snap.destroy();return image;};
 const difference=(a,b,i)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
 for(const scale of [.5,.75,1])for(const raw of fixture.maps){
  feature?.dispose();bg?.destroy(true);
  bg=new Laya.Sprite();bg.name='PeiXiuMapBackground';bg.resName='peixiuSpBg';bg.boardCellSlots=[];bg.pos(100,80);
  bg.mapState={mapId:+raw.cellID,currentPos:+raw.precell,drawnCells:[],useCount:0,mapConfig:raw};
  bg.getBoardPixelWidth=()=>870;bg.getBoardPixelHeight=()=>290;
  bg.getMarkerPos=cell=>{const y=(Math.floor((cell-1)/5)+.5)*58;return{x:((cell-1)%5+.5)*174+Math.tan(-10*Math.PI/180)*y,y};};
  bg.renderMapState=()=>{};scene.addChild(bg);
  const board=new Laya.Sprite();board.scale(scale,scale);board.pos(17,19);bg.addChild(board);
  for(const cell of client.parse(raw).cells){const p=bg.getMarkerPos(cell),skew=Math.tan(-10*Math.PI/180)*29;
   board.graphics.drawPoly(p.x,p.y,[-87-skew,-29,87-skew,-29,87+skew,29,-87+skew,29],'#e4d8b2','#8b7854',1);}
  // Same verified native sibling order. Deliberately unequal parent offsets also
  // exercise the source-to-destination affine transform, not coincident roots.
  bg.boardEffectLayer=new Laya.Sprite();bg.boardEffectLayer.pos(17,19);bg.addChild(bg.boardEffectLayer);
  bg.boardEffectRoot=new Laya.Sprite();bg.boardEffectRoot.scale(scale,scale);bg.boardEffectLayer.addChild(bg.boardEffectRoot);
  bg.selfLayer=new Laya.Sprite();bg.selfLayer.pos(57,39);bg.addChild(bg.selfLayer);
  bg.selfRoot=new Laya.Sprite();bg.selfRoot.pos(-40,-20);bg.selfRoot.scale(scale,scale);bg.selfLayer.addChild(bg.selfRoot);
  bg.currentMarker=new Laya.Sprite();const marker=bg.getMarkerPos(+raw.precell);bg.currentMarker.pos(marker.x,marker.y);bg.selfRoot.addChild(bg.currentMarker);
  const human=template.buildArmature(0);bg.currentMarker.addChild(human);human.play('ren_huxi',true);human.index=3;human.paused();
  bg.foregroundLayer=new Laya.Sprite();bg.addChild(bg.foregroundLayer);
  feature=createAssist({window,document,storage:{getItem:()=>JSON.stringify({enabled:true,route:true,fullRoute:false,cities:false,mapEffect:false}),setItem(){}},client,solver,permitted:()=>true});
  feature.start();feature.attach(bg);
  const route=[...bg.boardEffectRoot._children,...bg.selfLayer._children].find(node=>node.name==='xcPeiXiuRoute');
  const heads=route?.graphics.cmds?.filter(cmd=>cmd.cmdID==='DrawPoly')||[],directions=solver.optimalDirections(client.parse(raw));
  if(!route||heads.length!==directions.length||!heads.length)throw Error(raw.name+'方向节点缺失');
  route.visible=false;human.visible=false;const base=capture();
  route.visible=true;const routeOnly=capture();
  route.visible=false;human.visible=true;const humanOnly=capture();
  route.visible=true;const combined=capture(+raw.cellID===14&&scale===.75?'bingzhou':null);
  const rows=heads.map((head,index)=>{
   const points=[];for(let i=0;i<head.points.length;i+=2)points.push(route.localToGlobal(new Laya.Point(head.x+head.points[i],head.y+head.points[i+1])));
   const box={left:Math.floor(Math.min(...points.map(p=>p.x)))-1,top:Math.floor(Math.min(...points.map(p=>p.y)))-1,right:Math.ceil(Math.max(...points.map(p=>p.x)))+1,bottom:Math.ceil(Math.max(...points.map(p=>p.y)))+1};
   let total=0,visible=0;
   for(let y=box.top;y<=box.bottom;y++)for(let x=box.left;x<=box.right;x++){
    const i=(y*base.width+x)*4;if(difference(base.data,routeOnly.data,i)>90){total++;if(difference(humanOnly.data,combined.data,i)>40)visible++;}
   }
   return{dir:directions[index].dir,total,visible,visibleRatio:total?visible/total:0};
  });
  results.push({map:raw.name,id:+raw.cellID,current:+raw.precell,scale,routeParent:route.parent===bg.selfLayer?'selfLayer':'boardEffectRoot',humanDraws:human.graphics.cmds?.length,heads:rows});
 }
 feature.dispose();bg.destroy(true);document.getElementById('result').textContent=JSON.stringify({results,screenshots});
}
const html='<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><pre id="result" style="display:none">PENDING</pre>'+['core','ui','html','ani','expand'].map(n=>'<script src="/laya.'+n+'.min.js"></script>').join('')+
 '<script>const fixture='+JSON.stringify(fixture)+';const createClient='+createClient.toString()+';const createSolver='+createSolver.toString()+';const createAssist='+createAssist.toString()+';('+run.toString()+')().catch(e=>document.getElementById("result").textContent=JSON.stringify({error:String(e.stack||e)}));</script>';
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
 const name=path.basename(req.url.split('?')[0]),file=path.join(name.startsWith('laya.')?engine:assets,name);
 if(!fs.existsSync(file)){res.statusCode=404;res.end();return;}res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.png')?'image/png':'application/octet-stream');res.end(fs.readFileSync(file));
});
server.listen(0,'127.0.0.1',()=>{
 const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);assert(chrome);
 const child=spawn(chrome,['--headless','--disable-gpu','--no-first-run','--no-sandbox','--disable-background-networking','--virtual-time-budget=7000','--window-size=1100,740','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','http://127.0.0.1:'+server.address().port],{windowsHide:true});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',()=>{});
 child.on('exit',code=>{server.close();fs.writeFileSync(path.join(dir,'dom.html'),output);process.stdout.write('Artifacts: '+dir+'\n');
  try{
   const match=output.match(/<pre id="result"[^>]*>([^<]+)<\/pre>/);assert(!code&&match&&match[1]!=='PENDING','Render did not complete');
   const result=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));assert(!result.error,result.error);
   for(const[name,url]of Object.entries(result.screenshots))fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(url.split(',')[1],'base64'));
   delete result.screenshots;fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(result,null,2));
   const failures=result.results.filter(row=>row.heads.some(head=>head.total<15||head.visibleRatio<.95));
   process.stdout.write('Missing/occluded start directions: '+[...new Set(failures.map(row=>row.map))].join('、')+'\n');
   assert.equal(failures.length,0,'人物不能遮住首方向箭头');assert(result.results.every(row=>row.humanDraws>0));
   process.stdout.write('PASS 16州 × 3缩放，官方人物SK同层遮挡、箭头像素及非同原点仿射坐标检查（48场景）。\n');
  }catch(error){process.stderr.write(error.message+'\n');process.exitCode=1;}
 });
});
