// Isolated Chromium + official saved Laya. Real native coordinate/state methods, no account/session.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fixture=require('./fixtures/peixiu-20261205.json');
const root=path.resolve(__dirname,'../..'),assets=path.join(root,'tmp/self-general-name-native-style-20261129');
const source=fs.readFileSync(path.join(root,'electron-next/resources/daxiaochao.user.js'),'utf8').replace(/\r\n/g,'\n');
function slice(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,a);return source.slice(i,j);}
const layout=slice('  const settingsLayout = (() => {','  // 仅拥有秒杀区域');
const entry=slice('  function _0x37c403(n) {','  // 局内皮肤攻击动效');
const attachEntry=slice('  function handlePeiXiuRouteBackground(', '  const _0x45f4d8');
const modules=['peixiu-client','peixiu-solver','peixiu-assist'].map((id,i)=>{
  const dir=i?'features':'adapters',factory=require('../src/'+dir+'/'+id);
  return 'const '+['createClient','createSolver','createAssist'][i]+'='+factory.toString()+';';
}).join('\n');
const nativeKeys=['getMarkerPos','transformBoardPointToOverlay','getBoardSkewFactor','getBoardPixelWidth','getBoardPixelHeight','cloneMapState','applyMapState','resolvePendingMapState','getDisplayedCurrentPos'];
const native=nativeKeys.map(k=>fixture.methods[k]).join('\n');
async function checks() {
  const results=[], check=(name,fn)=>{fn();results.push(name);};
  const assert=(value,message)=>{if(!value)throw Error(message||'assertion failed');};
  const wait=()=>new Promise(r=>setTimeout(r,50));
  Laya.init(1100,700);Laya.stage.bgColor='#283038';
  await wait();
  const scene=new Laya.Sprite();Laya.stage.addChild(scene);let currentScene=scene;
  const bg=new NativeMap();scene.addChild(bg);bg.pos(80,90);
  const tables={cells:fixture.maps,rewards:fixture.rewards},saved=new Map(),logs=[];
  let allowed=true,solves=0,directionCalls=0;
  const storage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
  const client=createClient({getEngine:()=>Laya,getScene:()=>currentScene,getTables:()=>tables,document});
  const realSolver=createSolver(),solver={solve:(map,options)=>{solves++;return realSolver.solve(map,options);},
    optimalDirections:(...args)=>{directionCalls++;return realSolver.optimalDirections(...args);}};
  const feature=createAssist({window,document,storage,client,solver,permitted:()=>allowed,placeControl:settingsLayout.place,log:m=>logs.push(m)});
  const legacy=createAssist({window,document,client,solver,permitted:()=>true,
    storage:{getItem:()=>JSON.stringify({enabled:true,route:true,cities:false,mapEffect:true}),setItem(){throw Error('不应自动改写旧配置');}}});
  check('旧偏好缺少新字段时默认收起且不开城市常驻，保留原总开关和子项选择',()=>assert(legacy.getOptions().enabled&&legacy.getOptions().route&&!legacy.getOptions().fullRoute&&!legacy.getOptions().cityPinned&&!legacy.getOptions().cities&&legacy.getOptions().mapEffect));
  check('新版宽高能力不依赖旧size接口',()=>assert(client.supports(bg)&&typeof bg.getBoardPixelSize==='undefined'));
  check('缺少原生格中心能力明确拒绝',()=>assert(!client.supports({name:bg.name,mapState:{},boardCellSlots:[],boardEffectRoot:{},getBoardPixelWidth(){},getBoardPixelHeight(){}})));
  function setMap(i){const raw=fixture.maps[i];bg.mapState={mapId:+raw.cellID,currentPos:+raw.precell,drawnCells:[],useCount:0,mapConfig:new SJ(raw)};bg.renderMapState();}
  const route=()=>[bg.boardEffectRoot,bg.selfLayer].flatMap(root=>root?._children||[]).find(n=>n.name==='xcPeiXiuRoute');
  const headCommands=()=>route()?.graphics.cmds?.filter(cmd=>cmd.cmdID==='DrawPoly')||[];
  function hover(cell){const p=client.screen(client.read(bg,scene),cell),canvas=document.querySelector('canvas');canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:p.x,clientY:p.y,bubbles:true}));}
  function assertNoDisplay(){assert(!route()&&!document.getElementById('xcPeiXiuCityTip')&&!document.getElementById('xcPeiXiuCityCallouts')&&!document.getElementById('xcPeiXiuMapTip')&&!document.getElementById('xcPeiXiuRouteSummary'),'display remained');}
  setMap(15); feature.start();
  check('真实onGetSpBg场景包装器可达功能且保留原返回值',()=>assert(verifyNativeEntry(feature,bg)===123));
  feature.start();feature.mount();
  check('默认总关、原三项全开、完整连线及城市常驻默认关闭；重复初始化一套控件',()=>{
    assertNoDisplay();assert(document.querySelectorAll('#xcPeiXiuToggle').length===1);assert(!feature.getOptions().enabled&&!feature.getOptions().fullRoute&&!feature.getOptions().cityPinned&&feature.getOptions().cities&&feature.getOptions().route&&feature.getOptions().mapEffect);
  });
  feature.setOption('enabled',true);
  check('首方向箭头位于人物层内并高于人物容器',()=>assert(route().parent===bg.selfLayer&&route().zOrder>bg.selfRoot.zOrder));
  check('缺少人物层的旧背景保持原绘图位置能力回退',()=>{const placement=client.routePlacement({bg:{boardEffectRoot:bg.boardEffectRoot}},false);assert(placement.parent===bg.boardEffectRoot&&placement.matrix===null);});
  check('收起模式只显示当前应走方向的一支相邻格箭头',()=>{
    assert(headCommands().length===1);const target=bg.getMarkerPos(11),head=headCommands()[0];
    assert(head.y<target.y&&head.y>bg.getMarkerPos(6).y,'宁州首步只提示向下');
  });
  const compactSolves=solves,compactDirections=directionCalls;
  feature.setOption('fullRoute',true);
  check('展开完整连线立即显示当前全部剩余路线，保留原地图效果层',()=>assert(headCommands().length===12&&route().parent===bg.boardEffectRoot));
  feature.setOption('fullRoute',false);
  check('切换收起立即恢复首方向并复用方向缓存',()=>assert(headCommands().length===1&&solves===compactSolves&&directionCalls===compactDirections));
  const tiedRaw={cellID:'98',name:'同成本两方向',cell:'1,2,6,7',precell:'1',spcell:'',reward:'7,1'};
  bg.mapState={mapId:98,currentPos:1,drawnCells:[],useCount:0,mapConfig:new SJ(tiedRaw)};bg.renderMapState();
  check('收起模式同时显示全部同成本最优首方向',()=>assert(headCommands().length===2));
  bg.mapState.drawnCells=[7];bg.renderMapState();
  check('收起模式全部已绘制时不显示方向箭头',()=>assert(!headCommands().length));
  setMap(15);feature.setOption('fullRoute',true);
  check('真实Laya路线无序号无花色，无路线说明面板',()=>{assert(route()?.graphics.cmds?.length>0);assert(!route()._children.length);assert(!document.getElementById('xcPeiXiuRouteSummary'));});
  check('普通路线和额外位移全部使用纯黑色',()=>{
    for (const command of route().graphics.cmds) {
      assert(command.cmdID==='DrawLine'||command.cmdID==='DrawPoly','只应包含线段及箭头');
      if(command.cmdID==='DrawLine')assert(command.lineColor==='#000000'&&command.lineWidth===2.8);
      else assert(command.fillColor==='#000000'&&!command.lineColor);
    }
  });
  check('箭头使用足够面积的实心三角，0.75缩放下保持清楚',()=>{
    const heads=route().graphics.cmds.filter(cmd=>cmd.cmdID==='DrawPoly');assert(heads.length>0);
    for(const head of heads){const p=head.points;assert(p.length===6);const area=Math.abs(p[2]*p[5]-p[3]*p[4])/2;assert(area>=90);assert(area*.75*.75>=50);}
  });
  check('往返重复路线间距加大到18原生坐标单位',()=>{
    const center=bg.getMarkerPos(18),next=bg.getMarkerPos(19);
    const heads=route().graphics.cmds.filter(cmd=>cmd.cmdID==='DrawPoly'&&cmd.x>center.x&&cmd.x<next.x&&Math.abs(cmd.y-center.y)<20);
    assert(heads.length===2,'宁州18↔19应保留两条路线');assert(Math.abs(Math.abs(heads[0].y-heads[1].y)-18)<.01,'重复连线上下分隔');
  });
  check('完成地图效果只显示标题和效果，不附括号说明',()=>{
    const reward=fixture.rewards.find(row=>row.ID===client.parse(fixture.maps[15]).rewards.find(([cell])=>cell===26)[1]);
    assert(document.getElementById('xcPeiXiuMapTip').textContent==='完成地图效果 · 宁州 / '+reward.name+'\n'+reward.desc);
  });
  const before=solves;bg.renderMapState();bg.renderMapState();
  check('重复原生刷新复用求解缓存',()=>assert(solves===before));
  const ningMap=client.parse(fixture.maps[15]),ningPlan=realSolver.solve(ningMap);
  function advanceNing(count){
    let drawn=[];
    for(const action of ningPlan.actions.slice(0,count)) drawn.push(...action.path.slice(1));
    bg.applyMapState({mapId:16,currentPos:count?ningPlan.actions[count-1].to:ningMap.start,drawnCells:[...new Set(drawn)],useCount:count,mapConfig:new SJ(fixture.maps[15])},16,bg.mapState.currentPos,false);
  }
  advanceNing(1);
  check('完成第一步后历史6→11→16连线消失，只保留剩余路线',()=>{
    assert(headCommands().length===10,'第一步后应只剩10段');
    const cell=bg.getMarkerPos(16);assert(headCommands().every(head=>head.x>cell.x+70||head.y>=cell.y-1),'旧起点到16的箭头应消失');
  });
  advanceNing(2);
  check('经过城市后清除本次已走路线，状态更新重新求解一次',()=>assert(headCommands().length===4));
  advanceNing(3);
  check('历史上行线隐藏，后续需要返走的下行线仍保留',()=>{
    const a=bg.getMarkerPos(13),b=bg.getMarkerPos(18);
    const heads=headCommands().filter(head=>head.y>a.y&&head.y<b.y&&Math.abs(head.x-b.x)<25);
    assert(heads.length===1,'同一路段只剩将来的下行箭头');assert(heads[0].points[3]+heads[0].points[5]<0,'箭头应朝下');
  });
  const progressed=JSON.stringify(headCommands().map(head=>[head.x,head.y,head.points]));
  feature.setOption('enabled',false);feature.setOption('enabled',true);bg.HideOnScene();bg.ShowOnScene();
  check('关闭再开及隐藏重进不恢复已走历史连线',()=>assert(JSON.stringify(headCommands().map(head=>[head.x,head.y,head.points]))===progressed));
  setMap(15);const animationSolves=solves;
  bg.isPlayingMoveTween=true;bg.displayCurrentPos=11;bg.movePath=[16];
  bg.mapState={mapId:16,currentPos:16,drawnCells:[11,16],useCount:1,mapConfig:new SJ(fixture.maps[15])};bg.renderMapState();
  check('移动动画中隐藏连线，不把动画位置和最终绘制格混算',()=>assert(!route()&&solves===animationSolves));
  bg.isPlayingMoveTween=false;bg.movePath=[];bg.displayCurrentPos=16;bg.renderMapState();
  check('动画结束只显示最终状态的剩余连线',()=>assert(headCommands().length===10));
  setMap(15);
  bg.pendingMapState={mapId:16,currentPos:16,drawnCells:[11,16],useCount:1,mapConfig:new SJ(fixture.maps[15])};bg.renderMapState();assert(!route());
  bg.resolvePendingMapState();
  check('真实原生resolvePendingMapState清空pending后立即补回剩余连线',()=>assert(!bg.pendingMapState&&headCommands().length===10));
  bg.mapState={mapId:16,currentPos:23,drawnCells:[11,16,17,18,19,20,23],useCount:3,mapConfig:new SJ(fixture.maps[15])};bg.renderMapState();
  check('偏离原路线后从真实位置更新，不恢复原始起点箭头',()=>{
    const remaining=realSolver.solve(ningMap,{current:23,drawn:bg.mapState.drawnCells});
    assert(remaining.actions[0].from===23);assert(headCommands().length===remaining.actions.reduce((sum,a)=>sum+a.path.length-1,0));
    assert(headCommands().every(head=>head.y>=bg.getMarkerPos(11).y));
  });
  const deviationSolves=solves;bg.renderMapState();bg.renderMapState();
  check('相同剩余状态重复刷新不重复求解',()=>assert(solves===deviationSolves));
  feature.setOption('fullRoute',false);
  check('收起模式随真实剩余状态更新方向，隐藏后续多步线路',()=>assert(headCommands().length===2));
  feature.setOption('fullRoute',true);
  for(const raw of fixture.maps){
    setMap(+raw.cellID-1);const map=client.parse(raw),plan=realSolver.solve(map);let drawn=[];
    for(const action of plan.actions){
      drawn=[...new Set(drawn.concat(action.path.slice(1)))];
      bg.applyMapState({mapId:+raw.cellID,currentPos:action.to,drawnCells:drawn,useCount:action.step,mapConfig:new SJ(raw)},+raw.cellID,action.from,false);
      const remaining=realSolver.solve(map,{current:action.to,drawn});
      assert(headCommands().length===remaining.actions.reduce((sum,a)=>sum+a.path.length-1,0),raw.name+'剩余绘制');
      if(action.step===plan.actions.length)assert(!headCommands().length,raw.name+'完成清空');
    }
  }
  check('16州逐步推进均按当前位置/已绘制格更新并在完成时清空',()=>{});
  setMap(15);
  feature.setOption('cityPinned',true);
  const callouts=()=>Array.from(document.querySelectorAll('#xcPeiXiuCityCallouts .xc-peixiu-city-callout'));
  function assertCalloutLayout(){
    const a=client.screen(client.read(bg,scene),1),b=client.screen(client.read(bg,scene),2),c=client.screen(client.read(bg,scene),6);
    const corners=[[-.5,-.5],[4.5,-.5],[-.5,4.5],[4.5,4.5]].map(([x,y])=>({x:a.x+(b.x-a.x)*x+(c.x-a.x)*y,y:a.y+(b.y-a.y)*x+(c.y-a.y)*y}));
    const bounds={left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
    for(const rail of document.querySelectorAll('#xcPeiXiuCityCallouts .xc-peixiu-city-rail')){
      const r=rail.getBoundingClientRect();assert(r.right<=bounds.left||r.left>=bounds.right||r.bottom<=bounds.top||r.top>=bounds.bottom,'说明必须在地图外');
      assert(r.left>=0&&r.top>=0&&r.right<=window.innerWidth+1&&r.bottom<=window.innerHeight+1,'外侧栏须在视口内');
    }
    for(const path of document.querySelectorAll('#xcPeiXiuCityCallouts path[data-cell]')){
      const p=client.screen(client.read(bg,scene),+path.dataset.cell);assert(Math.abs(+path.dataset.startX-p.x)<.01&&Math.abs(+path.dataset.startY-p.y)<.01,'引线须对准原生格中心');
    }
  }
  check('常驻开启无需鼠标，四城效果与引线显示在地图外',()=>{assert(callouts().length===4);assert(document.querySelectorAll('#xcPeiXiuCityCallouts path[data-cell]').length===4);assert(!document.getElementById('xcPeiXiuCityTip'));assertCalloutLayout();});
  check('常驻引线和卡片不拦截地图城市的原生鼠标操作',()=>{const p=client.screen(client.read(bg,scene),19);assert(document.elementFromPoint(p.x,p.y)===document.querySelector('canvas'));});
  bg.mapState.drawnCells=[22];bg.renderMapState();
  check('已绘制城市继续常驻并区分已结算状态',()=>assert(callouts().find(n=>n.dataset.cell==='22').textContent.includes('已绘制（本格效果已结算）')));
  for(const raw of fixture.maps){setMap(+raw.cellID-1);const map=client.parse(raw);assert(callouts().length===4);for(const [cell,id]of map.rewards.filter(([cell])=>cell<=25))assert(callouts().find(n=>+n.dataset.cell===cell)?.textContent.includes(fixture.rewards.find(row=>row.ID===id).desc),raw.name+'城市常驻');assert(document.getElementById('xcPeiXiuCityCallouts').dataset.mapId===raw.cellID);}
  check('16州所有64城市常驻查询正确，换图无旧城市残留',()=>{});
  setMap(15);bg.boardEffectRoot.scale(.4,.4);bg.pos(300,190);window.dispatchEvent(new Event('resize'));
  check('缩放后可使用地图两侧分栏，引线仍对应原生格中心',()=>{assert(document.querySelectorAll('#xcPeiXiuCityCallouts .xc-peixiu-city-rail').length===2);assertCalloutLayout();});
  bg.boardEffectRoot.scale(1.3,.75);bg.pos(0,110);window.dispatchEvent(new Event('resize'));
  check('窄横向空间改到地图上方或下方，不盖住地图',()=>{assert(document.querySelector('#xcPeiXiuCityCallouts .xc-peixiu-city-rail').dataset.side.match(/above|below/));assertCalloutLayout();});
  // Config-ready schedules the real resume job for the next timer turn.
  async function notifyConfigReady() {
    window.dispatchEvent(new Event('xc-peixiu-config-ready'));
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  const normalRewards=tables.rewards;tables.rewards=fixture.rewards.map(row=>({...row,desc:row.desc.repeat(18)}));await notifyConfigReady();
  check('长说明在地图外滚动读取，不挤回地图上',()=>{assert(callouts().every(n=>n.textContent.length>200));assert(Array.from(document.querySelectorAll('#xcPeiXiuCityCallouts .xc-peixiu-city-rail')).some(n=>n.scrollHeight>n.clientHeight+1&&getComputedStyle(n).pointerEvents==='auto'));assertCalloutLayout();});
  const staleRail=document.querySelector('#xcPeiXiuCityCallouts .xc-peixiu-city-rail');staleRail.scrollTop=100;staleRail.dispatchEvent(new Event('scroll'));
  tables.rewards=[];await notifyConfigReady();
  check('常驻配置缺失显示未加载，不借用旧城市效果',()=>assert(callouts().every(n=>n.textContent.includes('未加载'))));
  tables.rewards=normalRewards;bg.boardEffectRoot.scale(.75,.75);bg.pos(80,90);await notifyConfigReady();
  feature.setOption('cities',false);
  check('城市总项关闭清除常驻与引线，保留常驻偏好',()=>assert(!document.getElementById('xcPeiXiuCityCallouts')&&feature.getOptions().cityPinned));feature.setOption('cities',true);
  feature.setOption('enabled',false);staleRail.dispatchEvent(new Event('scroll'));
  check('总关释放常驻节点，旧滚动事件不能重建',assertNoDisplay);feature.setOption('enabled',true);
  bg.HideOnScene();check('地图隐藏时常驻与引线清除',assertNoDisplay);bg.ShowOnScene();
  check('重新进入只恢复一套常驻节点与引线',()=>assert(document.querySelectorAll('#xcPeiXiuCityCallouts').length===1&&callouts().length===4));
  feature.setOption('cityPinned',false);hover(22);
  check('关闭常驻恢复原来的城市悬停提示',()=>assert(!document.getElementById('xcPeiXiuCityCallouts')&&document.getElementById('xcPeiXiuCityTip')));
  for(let flags=0;flags<32;flags++){
    feature.setOption('cityPinned',!!(flags&16));
    feature.setOption('fullRoute',!!(flags&8));
    feature.setOption('route',!!(flags&1));feature.setOption('cities',!!(flags&2));feature.setOption('mapEffect',!!(flags&4));hover(22);
    check('五子项组合'+flags,()=>{assert(!!route()===!!(flags&1),'route '+flags);assert(!!document.getElementById('xcPeiXiuCityTip')===(!!(flags&2)&&!(flags&16)),'city '+flags);assert(!!document.getElementById('xcPeiXiuCityCallouts')===(!!(flags&2)&&!!(flags&16)),'pinned '+flags);assert(!!document.getElementById('xcPeiXiuMapTip')===!!(flags&4),'map '+flags);if(flags&1)assert(headCommands().length===(flags&8?12:1),'fullRoute '+flags);});
  }
  feature.setOption('cityPinned',false);
  for(const raw of fixture.maps){setMap(+raw.cellID-1);const map=client.parse(raw);
    for(const [cell,id] of map.rewards){
      const reward=fixture.rewards.find(r=>r.ID===id);
      if(cell===26){assert(document.getElementById('xcPeiXiuMapTip').textContent.includes(reward.desc),raw.name+' completion');continue;}
      hover(cell);assert(document.getElementById('xcPeiXiuCityTip')?.textContent.includes(reward.name),raw.name+' city '+cell);
    }
  }
  check('16州64城市/16地图效果均取官方名称说明',()=>{});
  setMap(15);hover(22);bg.mapState.drawnCells=[22];bg.renderMapState();
  check('已绘制城市仍可查看且显示结算状态',()=>assert(document.getElementById('xcPeiXiuCityTip').textContent.includes('已绘制')));
  bg.displayCurrentPos=1;bg.isPlayingMoveTween=true;bg.renderMapState();
  check('动画位置不参与求解或污染原生最终状态',()=>{assert(bg.mapState.currentPos===+fixture.maps[15].precell);assert(!document.getElementById('xcPeiXiuRouteSummary'));});
  bg.isPlayingMoveTween=false;
  bg.mapState.drawnCells=client.parse(fixture.maps[15]).rewards.filter(([cell])=>cell<=25).map(([cell])=>cell);bg.renderMapState();
  check('全部已绘制清除旧箭头且不创建路线说明面板',()=>assert(!route().graphics.cmds?.length&&!document.getElementById('xcPeiXiuRouteSummary')));
  bg.mapState.drawnCells=[];bg.renderMapState();
  const caption=document.querySelector('#xcPeiXiuControl .explanation');
  caption.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  check('齿轮键盘展开，五项设置含展开城市常驻显示，复用布局矢量图标',()=>{assert(document.querySelector('#xcPeiXiuSettings'));for(const text of ['地图连线提示','展开完整连线','城市技能提示','展开城市常驻显示','地图效果提示'])assert(document.getElementById('xcPeiXiuSettings').textContent.includes(text));assert(caption.querySelector('svg'));});
  const pinSwitch=document.getElementById('xcPeiXiu-cityPinned');pinSwitch.checked=true;pinSwitch.dispatchEvent(new Event('change'));
  check('设置区城市常驻开关真实事件生效并独立保存',()=>{const restored=createAssist({window,document,storage,client,solver,permitted:()=>true});assert(callouts().length===4&&JSON.parse(saved.get('xcPeiXiuAssist')).cityPinned===true&&restored.getOptions().cityPinned);});pinSwitch.checked=false;pinSwitch.dispatchEvent(new Event('change'));
  const expand=document.getElementById('xcPeiXiu-fullRoute');expand.checked=false;expand.dispatchEvent(new Event('change'));
  check('设置区真实新开关立即生效并独立持久保存',()=>assert(!feature.getOptions().fullRoute&&headCommands().length===1&&JSON.parse(saved.get('xcPeiXiuAssist')).fullRoute===false));
  expand.checked=true;expand.dispatchEvent(new Event('change'));
  document.getElementById('xcPeiXiuSettings').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  check('关闭设置不关闭业务',()=>assert(!document.getElementById('xcPeiXiuSettings')&&route()));
  const stale=document.getElementById('xcPeiXiuToggle');document.getElementById('xcPeiXiuControl').remove();feature.mount();stale.checked=false;stale.dispatchEvent(new Event('change'));
  check('控件重建保留偏好，旧handler不能操作新控件',()=>assert(feature.getOptions().enabled&&document.getElementById('xcPeiXiuToggle').checked));
  const original=bg.mapState.mapConfig;bg.mapState.mapConfig=null;feature.refresh();
  check('原生配置缺失可读当前官方表后备',()=>assert(route()));
  bg.mapState.mapConfig=original;
  bg.mapState.mapConfig=null;tables.cells=[];feature.refresh();check('配置未就绪不展示旧路线',assertNoDisplay);tables.cells=fixture.maps;bg.mapState.mapConfig=original;feature.refresh();
  tables.rewards=[];await notifyConfigReady();hover(22);
  check('晚到或缺失奖励可审计且不借旧说明',()=>assert(document.getElementById('xcPeiXiuCityTip').textContent.includes('未加载')&&logs.some(m=>m.includes('数据缺失'))));
  tables.rewards=fixture.rewards;await notifyConfigReady();hover(22);
  check('官方配置晚到立即更新',()=>assert(!document.getElementById('xcPeiXiuCityTip').textContent.includes('未加载')));
  let nativeClicks=0;const canvas=document.querySelector('canvas'),click=()=>nativeClicks++;canvas.addEventListener('click',click);canvas.dispatchEvent(new MouseEvent('click',{bubbles:true}));canvas.removeEventListener('click',click);
  check('提示不拦截原生canvas点击',()=>assert(nativeClicks===1&&getComputedStyle(document.getElementById('xcPeiXiuCityTip')).pointerEvents==='none'));
  allowed=false;feature.refresh();check('权限跳过清理并说明原因',()=>{assertNoDisplay();assert(logs.some(m=>m.includes('权限跳过')));});allowed=true;feature.refresh();
  feature.setOption('enabled',false);check('总关立即清除且保留子项',()=>{assertNoDisplay();assert(feature.getOptions().route&&feature.getOptions().cities&&feature.getOptions().mapEffect);});feature.setOption('enabled',true);
  bg.HideOnScene();check('原生隐藏清除',assertNoDisplay);bg.ShowOnScene();
  check('重新进入恢复一套路线',()=>assert([bg.boardEffectRoot,bg.selfLayer].flatMap(root=>root._children).filter(n=>n.name==='xcPeiXiuRoute').length===1));
  bg.boardEffectRoot.scale(.6,.6);bg.pos(140,130);window.dispatchEvent(new Event('resize'));hover(22);
  check('真实原生格中心/逆换随缩放和位移吻合',()=>assert(document.getElementById('xcPeiXiuCityTip')));
  const shifted={...fixture.maps[15],precell:'13'};bg.mapState.mapConfig=shifted;const oldCount=solves;feature.refresh();
  check('同地图ID配置变化使缓存失效',()=>assert(solves===oldCount+1));bg.mapState.mapConfig=original;
  feature.setOption('cityPinned',true);
  const wrapper=bg.renderMapState;let laterCalls=0;const later=function(){laterCalls++;return wrapper.apply(this,arguments);};bg.renderMapState=later;
  feature.dispose();bg.renderMapState();
  check('卸载保留后装包装器且旧回调不重建',()=>{assert(bg.renderMapState===later&&laterCalls>0);assertNoDisplay();});
  feature.start();feature.attach(bg);feature.setOption('enabled',true);currentScene=new Laya.Sprite();feature.refresh();
  check('切场清理不跨局污染',assertNoDisplay);
  currentScene=scene;feature.attach(bg);feature.setOption('enabled',true);bg.removeSelf();
  check('移出场景清理并释放旧引用',assertNoDisplay);
  scene.addChild(bg);feature.attach(bg);feature.setOption('enabled',true);bg.Destroy();
  check('原生Destroy释放所有显示',assertNoDisplay);
  feature.dispose();feature.start();await wait();
  check('重启恢复独立持久偏好',()=>assert(feature.getOptions().enabled&&feature.getOptions().fullRoute&&document.getElementById('xcPeiXiuToggle').checked));
  feature.dispose();
  // Reviewable remaining route after Ningzhou's first completed move, with no old 6→16 line.
  const preview=new NativeMap();scene.addChild(preview);preview.pos(244,120);preview.mapState={mapId:16,currentPos:16,drawnCells:[11,16],useCount:1,mapConfig:fixture.maps[15]};
  const fresh=createAssist({window,document,storage,client,solver,permitted:()=>true,placeControl:settingsLayout.place});fresh.start();fresh.attach(preview);fresh.setOption('enabled',true);fresh.setOption('fullRoute',false);fresh.setOption('cityPinned',true);
  const p=client.screen(client.read(preview,scene),22);document.querySelector('canvas').dispatchEvent(new PointerEvent('pointermove',{clientX:p.x,clientY:p.y,bubbles:true}));
  const board=new Laya.Sprite();preview.addChildAt(board,0);board.scale(.75,.75);
  for(const cell of client.parse(fixture.maps[15]).cells){
    const center=preview.getMarkerPos(cell),skew=Math.tan(-10*Math.PI/180)*29;
    board.graphics.drawPoly(center.x,center.y,[-87-skew,-29,87-skew,-29,87+skew,29,-87+skew,29],'#ddd3ad','#776b45',1);
    const label=new Laya.Text();label.text=String(cell);label.fontSize=15;label.color='#393020';label.pos(center.x-8,center.y-8);board.addChild(label);
  }
  await wait();document.getElementById('result').textContent=JSON.stringify({results,logs,solves});
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xc-peixiu-render-'));
const scripts=['core','ui','html','ani','expand'].map(name=>'<script src="file:///'+path.join(assets,'laya.'+name+'.min.js').replace(/\\/g,'/')+'"></script>').join('');
const harness=`const fixture=${JSON.stringify(fixture)};const gD={GRID_SIZE:5,CELL_WIDTH:174,CELL_SIZE:58,BOARD_SKEW_X:-10};function Ty(t){return{row:Math.floor((t-1)/5),col:(t-1)%5};}
const dD={Closing:1,Opened:2},fD={Idle:0};
function verifyNativeEntry(peiXiuAssist,bg){const _0x47c207=id=>({738:'__proto__',587:'onGetSpBg',1458:'__onGetSpBg',756:'apply',201:'SpecialBackground'})[id];
function redefine(proto,key,descriptor){proto['__'+key]=proto[key];Object.defineProperty(proto,key,descriptor);return true;}
${entry}\n${attachEntry}
const holder={__proto__:{onGetSpBg(value){return value.SpecialBackground===bg?123:0;}}};_0x37c403(holder);return holder.__proto__.onGetSpBg.call(holder,{SpecialBackground:bg});}
function pJ(t,i=','){return t?t.split(i).map(Number).filter(t=>!isNaN(t)&&t>0):[];}
${fixture.nativeConfig}
class NativeMap extends Laya.Sprite {
constructor(){super();this.name='PeiXiuMapBackground';this.resName='peixiuSpBg';this.boardCellSlots=[];this.boardEffectLayer=new Laya.Sprite();this.addChild(this.boardEffectLayer);this.boardEffectRoot=new Laya.Sprite();this.boardEffectRoot.scale(.75,.75);this.boardEffectLayer.addChild(this.boardEffectRoot);this.selfLayer=new Laya.Sprite();this.addChild(this.selfLayer);this.selfRoot=new Laya.Sprite();this.selfRoot.scale(.75,.75);this.selfLayer.addChild(this.selfRoot);this.mapState={};this.visible=true;this.entranceState=fD.Idle;this.cloudState=dD.Opened;}
${native}
renderMapState(){return 77;}syncPresentationVisibility(){}updateMoveAnimation(){}canPlayMoveAnimation(){return false;}canRenderSmallMap(){return true;}ShowOnScene(){this.visible=true;}HideOnScene(){this.visible=false;}Destroy(){this.destroy(true);}}
${modules}\n${layout}\n(${checks.toString()})().catch(e=>document.getElementById('result').textContent=JSON.stringify({error:e.stack}));`;
const file=path.join(dir,'test.html');fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><style>body{margin:0}.setting{position:fixed;right:10px;bottom:10px;z-index:999;color:white}.xc-settings-gear svg{width:18px;height:18px}</style><div class="setting panel-content"><div id="xcSettingsGeneral"></div></div><pre id="result" style="display:none">PENDING</pre>'+scripts+'<script>'+harness+'</script>');
const browser=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);assert(browser);
const output=execFileSync(browser,['--headless','--disable-gpu','--no-sandbox','--no-first-run','--disable-background-networking','--virtual-time-budget=2000','--window-size=1100,850','--user-data-dir='+path.join(dir,'profile'),'--screenshot='+path.join(dir,'preview.png'),'--dump-dom','file:///'+file.replace(/\\/g,'/')],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8e6,stdio:['ignore','pipe','pipe']});
fs.writeFileSync(path.join(dir,'dom.html'),output);process.stdout.write('Artifacts: '+dir+'\n');
const match=output.match(/<pre id="result"[^>]*>([^<]+)<\/pre>/);assert(match&&match[1]!=='PENDING');
const result=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));assert(!result.error,result.error);fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(result,null,2));
for(const name of result.results)process.stdout.write('PASS '+name+'\n');
