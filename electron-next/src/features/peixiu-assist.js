// Owns preferences, native hook leases, route cache and feature UI. All dependencies are explicit.
module.exports = function createPeiXiuAssist({ window, document, storage, client, solver,
  permitted, notifyTrial = () => {}, placeControl = () => {}, log = () => {} }) {
  const storageKey = 'xcPeiXiuAssist';
  const definitions = [['route','地图连线提示'],['fullRoute','展开完整连线'],['cities','城市技能提示'],['cityPinned','展开城市常驻显示'],['mapEffect','地图效果提示']];
  const infoPanelStyle='box-sizing:border-box;padding:8px 11px;color:#f4e4ba;background:rgba(27,24,20,.96);border:1px solid #a78b54;border-radius:6px;font:12px/1.6 Microsoft YaHei,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 3px 12px #0008';
  let preferences = { enabled: false, route: true, fullRoute: false, cities: true, cityPinned: false, mapEffect: true, mapEffectPosition: null };
  const validMapEffectPosition=value=>!!value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&value.x>=0&&value.x<=1&&value.y>=0&&value.y<=1;
  try {
    const saved = JSON.parse(storage.getItem(storageKey) || '{}');
    for (const key of Object.keys(preferences)) if (typeof preferences[key]==='boolean' && typeof saved?.[key] === 'boolean') preferences[key] = saved[key];
    if (validMapEffectPosition(saved?.mapEffectPosition)) preferences.mapEffectPosition={x:saved.mapEffectPosition.x,y:saved.mapEffectPosition.y};
  } catch (error) { log('配置读取失败：' + String(error)); }
  let active = false, control = null, popup = null, binding = null;
  let frame = null, layer = null, cityTip = null, mapTip = null, hovered = 0;
  let cityView = null;
  let mapEffectView = null, mapEffectDrag = null;
  let recoveryJob = null;
  const cache = new Map(), listeners = [];
  let lastReason = '', lastPermission = null;
  function report(reason) { if (reason !== lastReason) { lastReason=reason; log(reason); } }
  function listen(target, type, callback, list = listeners) {
    target.addEventListener(type,callback); list.push(() => target.removeEventListener(type,callback));
  }
  function closeSettings(focus = false) {
    if (!popup) return;
    const old=popup; popup=null;
    old.cleanup.forEach(fn => fn()); old.node.remove();
    old.caption.setAttribute('aria-expanded','false');
    if (focus && old.caption.isConnected) old.caption.focus();
  }
  function positionPopup() {
    if (!popup) return;
    const rect=popup.caption.getBoundingClientRect(), node=popup.node;
    node.style.left=Math.max(8,Math.min(window.innerWidth-node.offsetWidth-8,rect.left))+'px';
    node.style.top=Math.max(8,Math.min(window.innerHeight-node.offsetHeight-8,rect.bottom+5))+'px';
  }
  function openSettings(caption) {
    if (popup) { closeSettings(true); return; }
    const node=document.createElement('div'), cleanup=[];
    node.id='xcPeiXiuSettings'; node.setAttribute('role','dialog'); node.setAttribute('aria-label','裴秀辅助设置');
    node.style.cssText='position:fixed;z-index:2147483647;width:270px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;padding:12px;box-sizing:border-box;border:1px solid #a78b54;border-radius:8px;background:#211e19;color:#f2de9c;font:13px/1.6 Microsoft YaHei,sans-serif;box-shadow:0 4px 16px #0008';
    const header=document.createElement('div'); header.className='dialog-header'; header.style.cssText='padding:0 0 10px';
    const heading=document.createElement('h3'); heading.textContent='裴秀辅助设置';
    const close=document.createElement('button'); close.type='button'; close.className='dialog-close-btn'; close.textContent='×'; close.setAttribute('aria-label','关闭设置');
    header.append(heading,close); node.appendChild(header);
    const inputs={};
    for (const [key,text] of definitions) {
      const row=document.createElement('label'); row.style.cssText='display:flex;align-items:center;justify-content:space-between;margin:12px 0;gap:12px';
      const caption=document.createElement('span'); caption.textContent=text;
      const toggle=document.createElement('span'); toggle.className='switch';
      const input=document.createElement('input'); input.type='checkbox'; input.id='xcPeiXiu-'+key; input.checked=preferences[key]; input.setAttribute('aria-label',text);
      const slider=document.createElement('span'), status=document.createElement('span'); slider.className='slider'; status.className='status';
      toggle.append(input,slider,status); row.append(caption,toggle); node.appendChild(row); inputs[key]=input;
      listen(input,'change',() => setOption(key,input.checked),cleanup);
    }
    const note=document.createElement('p'); note.textContent='完整连线显示全部剩余路线，关闭时只提示下一步方向。城市常驻在地图外展示效果，关闭时悬停查看。';
    note.style.cssText='font-size:12px;color:#b6ab95;margin:8px 0 0'; node.appendChild(note);
    popup={node,caption,cleanup,inputs}; document.body.appendChild(node); caption.setAttribute('aria-expanded','true');
    listen(close,'click',() => closeSettings(true),cleanup);
    listen(document,'pointerdown',event => { if (!node.contains(event.target) && !caption.contains(event.target)) closeSettings(false); },cleanup);
    listen(node,'keydown',event => {
      if (event.key==='Escape') { event.preventDefault(); event.stopPropagation(); closeSettings(true); }
      if (event.key==='Tab') {
        const focusable=[close,...Object.values(inputs)], index=focusable.indexOf(document.activeElement);
        if ((event.shiftKey && index===0) || (!event.shiftKey && index===focusable.length-1)) {
          event.preventDefault(); focusable[event.shiftKey ? focusable.length-1 : 0].focus();
        }
      }
    },cleanup);
    positionPopup(); close.focus();
  }
  function mount() {
    if (!active) return;
    if (popup && !popup.caption.isConnected) closeSettings();
    const panel=document.querySelector('#createIframe .setting.panel-content') || document.querySelector('.setting.panel-content');
    if (!panel?.isConnected) return;
    if (control?.isConnected && control.closest('.setting.panel-content')===panel) return;
    closeSettings();
    control?.remove(); document.getElementById('xcPeiXiuControl')?.remove();
    control=document.createElement('div'); control.id='xcPeiXiuControl'; control.className='switch-container';
    const caption=document.createElement('span'); caption.className='explanation'; caption.textContent='裴秀辅助';
    caption.tabIndex=0; caption.setAttribute('role','button'); caption.setAttribute('aria-label','裴秀辅助设置');
    caption.setAttribute('aria-haspopup','dialog'); caption.setAttribute('aria-controls','xcPeiXiuSettings'); caption.setAttribute('aria-expanded','false'); caption.style.cursor='pointer';
    const label=document.createElement('label'); label.className='switch';
    const input=document.createElement('input'); input.type='checkbox'; input.id='xcPeiXiuToggle'; input.checked=preferences.enabled; input.setAttribute('aria-label','裴秀辅助');
    const slider=document.createElement('span'), status=document.createElement('span'); slider.className='slider'; status.className='status';
    label.append(input,slider,status); control.append(caption,label);
    const owner=control, live=() => active && control===owner && owner.isConnected;
    input.addEventListener('change',() => { if (live()) setOption('enabled',input.checked); });
    caption.addEventListener('click',() => { if (live()) openSettings(caption); });
    caption.addEventListener('keydown',event => { if (live() && (event.key==='Enter' || event.key===' ')) { event.preventDefault(); openSettings(caption); } });
    panel.appendChild(control);placeControl(control);log('已创建设置开关');
  }
  function setOption(key, value) {
    if (typeof preferences[key]!=='boolean' || typeof value !== 'boolean') return false;
    const next={...preferences,[key]:value};
    try { storage.setItem(storageKey,JSON.stringify(next)); }
    catch (error) { log('配置保存失败：'+String(error)); if (value) { syncControls(); return false; } }
    preferences=next; syncControls(); refresh();if (key==='enabled'&&value) resume('toggle');return true;
  }
  function syncControls() {
    const input=control?.querySelector('input'); if (input) input.checked=preferences.enabled;
    if (popup) for (const [key,input] of Object.entries(popup.inputs)) input.checked=preferences[key];
  }
  function clearDisplay() {
    layer?.destroy(true); layer=null;
    clearCityView();
    clearMapEffect(); cityTip?.remove();
    cityTip=null; frame=null; hovered=0;
  }
  function releaseBinding() {
    const old=binding; binding=null; clearDisplay();
    if (!old) return;
    old.live=false;
    for (const hook of old.hooks) if (hook.target[hook.name]===hook.wrapper) {
      if (hook.descriptor) Object.defineProperty(hook.target,hook.name,hook.descriptor);
      else delete hook.target[hook.name];
    }
    old.events.forEach(fn => fn());
  }
  function attach(bg) {
    if (!active) return false;
    if (!client.supports(bg)) { if (bg?.resName==='peixiuSpBg' || bg?.name==='PeiXiuMapBackground') report('能力不支持：原生地图缺少必要接口'); return false; }
    const scene=client.getScene();
    if (binding?.bg===bg && binding.scene===scene) { refresh(); return preferences.enabled && !!lastPermission; }
    releaseBinding();
    const current={bg,scene,live:true,hooks:[],events:[]}; binding=current;
    function hook(name, before, after) {
      const original=bg[name]; if (typeof original!=='function') return;
      const descriptor=Object.getOwnPropertyDescriptor(bg,name);
      const wrapper=function(...args) {
        const live=active && current.live && binding===current;
        if (live && before) before();
        const result=original.apply(this,args);
        if (live && current.live && after) after();
        return result;
      };
      Object.defineProperty(bg,name,{configurable:true,writable:true,value:wrapper}); current.hooks.push({target:bg,name,descriptor,wrapper});
    }
    for (const name of ['renderMapState','syncPresentationVisibility','applyMapState','applyMapSwitchState','resolvePendingMapState','ShowOnScene','OnStageResize']) hook(name,null,refresh);
    hook('HideOnScene',clearDisplay,refresh); hook('Destroy',releaseBinding);
    const engine=client.getEngine();
    if (typeof bg.on==='function' && engine?.Event) {
      const onRemove=() => { if (binding!==current||!current.live) return;releaseBinding();report('正常隐藏：地图已移出场景');resume('background-removed'); };
      bg.on(engine.Event.REMOVED,current,onRemove);
      current.events.push(() => { if (!bg.destroyed) bg.off(engine.Event.REMOVED,current,onRemove); });
    }
    log('已绑定原生地图');refresh(); return preferences.enabled && !!lastPermission;
  }
  function refresh() {
    if (!active || !preferences.enabled) { clearDisplay(); report('正常隐藏：总开关关闭'); return; }
    if (!binding) { clearDisplay(); report('数据缺失：等待原生地图'); return; }
    if (binding.scene!==client.getScene() || binding.bg.destroyed) { releaseBinding();report('正常隐藏：场景已切换');resume('scene-changed');return; }
    let allowed=false;
    try { allowed=!!permitted(); } catch (error) { log('权限检查失败：'+String(error)); }
    if (allowed && lastPermission!==true) notifyTrial(); lastPermission=allowed;
    if (!allowed) { clearDisplay(); report('权限跳过：需要裴秀高级功能或可用试用'); return; }
    const current=client.read(binding.bg,binding.scene);
    if (!current.ok) { clearDisplay(); report(current.reason); return; }
    if (frame && (frame.mapId!==current.mapId || frame.digest!==current.digest)) hovered=0;
    frame=current;
    try { renderRoute(current); renderMapEffect(current); renderCities(current); }
    catch (error) { clearDisplay(); report('显示失败：'+String(error)); }
  }
  function tip(id) {
    const node=document.createElement('div'); node.id=id;
    node.style.cssText='position:fixed;z-index:2147483645;pointer-events:none;max-width:320px;'+infoPanelStyle;
    document.body.appendChild(node); return node;
  }
  function placeTip(node,x,y) {
    node.style.maxWidth=Math.max(100,Math.min(320,window.innerWidth-16))+'px';
    node.style.left=Math.max(8,Math.min(window.innerWidth-node.offsetWidth-8,x))+'px';
    node.style.top=Math.max(8,Math.min(window.innerHeight-node.offsetHeight-8,y))+'px';
  }
  function placeCityTip(node,x,y) {
    const obstacles=[mapTip].filter(Boolean).map(item=>item.getBoundingClientRect());
    const candidates=[[x+22,y+16],[x-node.offsetWidth-22,y+16],[x+22,y-node.offsetHeight-18],[x-node.offsetWidth-22,y-node.offsetHeight-18]];
    let best=null;
    for (const [left,top] of candidates) {
      placeTip(node,left,top);const rect=node.getBoundingClientRect();
      const score=obstacles.reduce((sum,r)=>sum+Math.max(0,Math.min(rect.right,r.right)-Math.max(rect.left,r.left))*Math.max(0,Math.min(rect.bottom,r.bottom)-Math.max(rect.top,r.top)),0);
      if (!best || score<best.score) best={left:rect.left,top:rect.top,score};
    }
    placeTip(node,best.left,best.top);
  }
  function clearRoute() { layer?.destroy(true); layer=null; }
  function renderRoute(current) {
    if (!preferences.route) { clearRoute(); return; }
    // Atomic server state drives remaining routes. Never combine it with tween positions.
    if (current.animating) { clearRoute(); return; }
    const key=current.key;
    const options={current:current.current,drawn:current.drawn};
    let entry=cache.get(key);
    if (!entry) {
      try { entry={solution:solver.solve(current.map,options),directions:null}; }
      catch (error) { clearRoute(); report('求解失败：'+String(error)); return; }
      cache.set(key,entry); if (cache.size>32) cache.delete(cache.keys().next().value);
    }
    let result=entry.solution;
    const cities=current.map.rewards.filter(([cell])=>cell>=1&&cell<=25).map(([cell])=>cell);
    const allDrawn=cities.length>0 && cities.every(cell=>current.drawn.includes(cell));
    if (allDrawn) result={...result,status:'no-move',actions:[],steps:0,diamonds:0};
    clearRoute();
    const engine=client.getEngine();
    if (!engine?.Sprite) { report('能力不支持：路线绘图节点缺失'); return; }
    layer=new engine.Sprite(); layer.name='xcPeiXiuRoute'; layer.mouseEnabled=false; layer.zOrder=999;
    const graphics=layer.graphics;
    if (typeof graphics?.drawLine!=='function' || typeof graphics?.drawPoly!=='function') {
      clearRoute(); report('能力不支持：路线线段或实心箭头绘图接口缺失'); return;
    }
    const placement=client.routePlacement(current,preferences.fullRoute);
    if (placement.matrix) layer.transform=new engine.Matrix(...placement.matrix);
    placement.parent.addChild(layer);
    const edges=[];
    if (preferences.fullRoute) {
      for (const action of result.actions) for (let i=1;i<action.path.length;i++) edges.push({
        from:action.path[i-1],to:action.path[i],forced:i>=action.forcedAt,
        key:[Math.min(action.path[i-1],action.path[i]),Math.max(action.path[i-1],action.path[i])].join(':') });
    } else if (!allDrawn) {
      if (!entry.directions) entry.directions=solver.optimalDirections(current.map,options,result);
      for (const action of entry.directions) edges.push({from:current.current,to:action.path[1],forced:false,
        key:[Math.min(current.current,action.path[1]),Math.max(current.current,action.path[1])].join(':')});
    }
    const counts=new Map(), used=new Map();
    for (const edge of edges) counts.set(edge.key,(counts.get(edge.key)||0)+1);
    const color='#000000', lineWidth=2.8;
    for (const edge of edges) {
      const a=current.center(edge.from), b=current.center(edge.to), dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy);
      if (!length) continue;
      const index=used.get(edge.key)||0; used.set(edge.key,index+1);
      // Canonical normals keep opposite-direction traversals on distinct fixed lanes.
      const sign=edge.from<edge.to?1:-1, lane=(index-(counts.get(edge.key)-1)/2)*18;
      const nx=-dy/length*sign, ny=dx/length*sign, inset=Math.min(20,length*.22);
      const p={x:a.x+dx/length*inset+nx*lane,y:a.y+dy/length*inset+ny*lane};
      const q={x:b.x-dx/length*inset+nx*lane,y:b.y-dy/length*inset+ny*lane};
      const ux=dx/length, uy=dy/length, distance=Math.hypot(q.x-p.x,q.y-p.y);
      // A filled 14x14 head remains readable after the native board's 0.75/0.6 scale.
      const headLength=Math.min(14,distance*.5), halfHead=headLength*.5;
      const shaftLength=Math.max(0,distance-headLength+1);
      if (edge.forced) {
        for (let n=0;n<shaftLength;n+=10) {
          const end=Math.min(n+6,shaftLength);
          graphics.drawLine(p.x+ux*n,p.y+uy*n,p.x+ux*end,p.y+uy*end,color,lineWidth);
        }
      } else {
        graphics.drawLine(p.x,p.y,p.x+ux*shaftLength,p.y+uy*shaftLength,color,lineWidth);
      }
      graphics.drawPoly(q.x,q.y,[0,0,-ux*headLength-uy*halfHead,-uy*headLength+ux*halfHead,
        -ux*headLength+uy*halfHead,-uy*headLength-ux*halfHead],color);
    }
  }
  function mapEffectViewport() {
    return {width:Math.max(1,document.documentElement.clientWidth||window.innerWidth||1),
      height:Math.max(1,document.documentElement.clientHeight||window.innerHeight||1)};
  }
  function placeMapEffect(left,top) {
    if (!mapTip) return null;
    const {width,height}=mapEffectViewport(),margin=8;
    mapTip.style.width=Math.max(1,Math.min(320,width-margin*2))+'px';
    mapTip.style.maxWidth=Math.max(1,width-margin*2)+'px';
    mapTip.style.maxHeight=Math.max(24,height-margin*2)+'px';
    const maxLeft=Math.max(0,width-mapTip.offsetWidth-margin),maxTop=Math.max(0,height-mapTip.offsetHeight-margin);
    const x=Math.max(Math.min(margin,maxLeft),Math.min(maxLeft,left))/width;
    const y=Math.max(Math.min(margin,maxTop),Math.min(maxTop,top))/height;
    mapTip.style.left=x*100+'%';mapTip.style.top=y*100+'%';
    return {x,y};
  }
  function saveMapEffectPosition(position) {
    if (!validMapEffectPosition(position)) return false;
    preferences={...preferences,mapEffectPosition:{x:position.x,y:position.y}};
    try { storage.setItem(storageKey,JSON.stringify(preferences));return true; }
    catch (error) { log('地图效果位置保存失败：'+String(error));return false; }
  }
  function finishMapEffectDrag(save=true,redraw=true) {
    const drag=mapEffectDrag;mapEffectDrag=null;
    if (!drag) return;
    drag.cleanup();
    if (save && drag.moved&&saveMapEffectPosition(drag.position)) log('地图效果位置已保存');
    if (redraw && cityView && frame) renderCityView(frame);
  }
  function clearMapEffect() {
    finishMapEffectDrag(true,false);
    const old=mapEffectView;mapEffectView=null;mapTip=null;
    if (!old) return;
    old.cleanup.forEach(fn=>fn());old.node.remove();
  }
  function beginMapEffectDrag(event,view) {
    const kind=event.type==='touchstart'?'touch':event.type==='mousedown'?'mouse':'pointer';
    if ((kind==='touch'?event.touches.length!==1:event.button!==0) || (kind==='mouse'&&event.sourceCapabilities?.firesTouchEvents) || mapEffectDrag || !active || !preferences.enabled || !preferences.mapEffect ||
        mapEffectView!==view || !view.node.isConnected) return;
    const first=kind==='touch'?event.touches[0]:event;
    if (!Number.isFinite(first.clientX)||!Number.isFinite(first.clientY)) return;
    if (event.cancelable) event.preventDefault();event.stopPropagation();
    const rect=view.node.getBoundingClientRect();
    const drag={kind,id:kind==='touch'?first.identifier:kind==='pointer'?event.pointerId:null,x:first.clientX,y:first.clientY,left:rect.left,top:rect.top,moved:false,position:null,view};
    mapEffectDrag=drag;
    log('地图效果开始拖动：'+kind);
    view.heading.style.cursor='grabbing';
    const live=()=>mapEffectDrag===drag&&mapEffectView===view&&active&&preferences.enabled&&preferences.mapEffect&&view.node.isConnected;
    const point=(e,ending=false)=>{
      if (kind==='pointer'&&e.pointerId!==drag.id) return null;
      const p=kind==='touch'?Array.from((ending?e.changedTouches:e.touches)||[]).find(t=>t.identifier===drag.id):e;
      return p&&Number.isFinite(p.clientX)&&Number.isFinite(p.clientY)?p:null;
    };
    const apply=p=>{
      const dx=p.clientX-drag.x,dy=p.clientY-drag.y;
      if (!drag.moved&&Math.abs(dx)+Math.abs(dy)<3) return;
      drag.moved=true;drag.position=placeMapEffect(drag.left+dx,drag.top+dy);
    };
    const move=e=>{
      if (!live()) return;const p=point(e);if (!p) return;
      if (e.cancelable) e.preventDefault();e.stopPropagation();apply(p);
    };
    const finish=e=>{
      if (!live()) return;
      if (e.type==='pointercancel'||e.type==='touchcancel') {
        if (kind==='pointer'&&e.pointerId!==drag.id) return;
        if (kind==='touch'&&!point(e,true)&&Array.from(e.touches||[]).some(t=>t.identifier===drag.id)) return;
        e.stopPropagation();finishMapEffectDrag();return;
      }
      const p=point(e,true);
      if (!p && (kind==='pointer'||kind==='touch'&&Array.from(e.touches||[]).some(t=>t.identifier===drag.id))) return;
      if (p) apply(p);e.stopPropagation();finishMapEffectDrag();
    };
    const cancel=()=>{if (mapEffectDrag===drag) finishMapEffectDrag();};
    const moveType=kind==='touch'?'touchmove':kind==='mouse'?'mousemove':'pointermove';
    const endTypes=kind==='touch'?['touchend','touchcancel']:kind==='mouse'?['mouseup']:['pointerup','pointercancel'];
    window.addEventListener(moveType,move,{capture:true,passive:false});
    endTypes.forEach(type=>window.addEventListener(type,finish,true));window.addEventListener('blur',cancel);
    drag.cleanup=()=>{
      window.removeEventListener(moveType,move,true);endTypes.forEach(type=>window.removeEventListener(type,finish,true));window.removeEventListener('blur',cancel);
      view.heading.style.cursor='move';
    };
  }
  function renderMapEffect(current) {
    if (!preferences.mapEffect) { clearMapEffect(); return; }
    // 26 is a reward sentinel, never a board coordinate or city.
    const entry=current.map.rewards.find(([cell]) => cell===26);
    const reward=entry ? rewardText(current,entry[1]) : {name:current.map.name,desc:'当前地图缺少完成奖励配置。'};
    if (!entry) report('数据缺失：地图'+current.mapId+'缺少CellID=26完成奖励');
    if (!mapEffectView || !mapEffectView.node.isConnected) {
      clearMapEffect();mapTip=tip('xcPeiXiuMapTip');
      mapTip.style.pointerEvents='auto';mapTip.style.overflowY='auto';mapTip.style.overscrollBehavior='contain';
      const heading=document.createElement('span'),body=document.createElement('span'),cleanup=[];
      heading.style.cssText='display:block;width:100%;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none;font-weight:bold;white-space:normal';heading.title='拖动标题移动面板';body.style.display='block';
      mapTip.append(heading,body);
      const view={node:mapTip,heading,body,cleanup,identity:null};mapEffectView=view;
      listen(heading,'pointerdown',event=>beginMapEffectDrag(event,view),cleanup);
      listen(heading,'mousedown',event=>beginMapEffectDrag(event,view),cleanup);
      const touchStart=event=>beginMapEffectDrag(event,view);heading.addEventListener('touchstart',touchStart,{passive:false});cleanup.push(()=>heading.removeEventListener('touchstart',touchStart));
      for (const type of ['pointerdown','mousedown','touchstart','click','wheel']) listen(mapTip,type,event=>event.stopPropagation(),cleanup);
    }
    const view=mapEffectView,identity=current.mapId+'#'+current.digest;
    if (view.identity!==identity) finishMapEffectDrag(true,false);
    view.identity=identity;
    view.heading.textContent='完成地图效果 · '+current.map.name+' / '+reward.name+'\n';view.body.textContent=reward.desc;
    if (mapEffectDrag) return;
    const position=preferences.mapEffectPosition;
    if (position) {const {width,height}=mapEffectViewport();placeMapEffect(position.x*width,position.y*height);return;}
    const anchor=client.screen(current,5);
    if (anchor) placeMapEffect(anchor.x+55,anchor.y-28);
    else {clearMapEffect();report('能力不支持：地图效果屏幕坐标不可用');}
  }
  function plain(value) {
    // Decode official rich text in an inert template; feature tips are always plain text.
    const template=document.createElement('template'); template.innerHTML=String(value||'').replace(/<br\s*\/?\s*>/gi,'\n');
    return template.content.textContent || '';
  }
  function rewardText(current, id) {
    const reward=current.reward(id);
    if (!reward || !reward.name || !reward.desc) {
      report('数据缺失：地图'+current.mapId+'奖励'+id+'的名称/技能说明未加载');
      return { name: plain(reward?.name) || '奖励'+id, desc: '官方技能说明未加载，请稍候。' };
    }
    return {name:plain(reward.name),desc:plain(reward.desc)};
  }
  function cityText(current,cell,rewardId) {
    const reward=rewardText(current,rewardId), drawn=current.drawn.includes(cell);
    const special=current.map.specials.find(row => row[0]===cell);
    const effect=special?.[1]===1?'摸'+special[2]+'张牌':special?.[1]===2?'回复'+special[2]+'点体力':
      special?.[1]===3?'向'+({1:'左',2:'上',3:'右',4:'下'}[special[2]]||'?')+'额外移动'+special[3]+'格':'';
    return {heading:reward.name+' · '+(drawn?'已绘制（本格效果已结算）':'未绘制'),
      body:'城市技能效果：'+reward.desc+(effect?'\n格子基础效果：'+effect:'')};
  }
  function updateCityTip(current) {
    const entry=current.map.rewards.find(([cell]) => cell===hovered && cell>=1 && cell<=25);
    if (!preferences.cities || preferences.cityPinned || !entry) { cityTip?.remove(); cityTip=null; return; }
    const text=cityText(current,entry[0],entry[1]);
    cityTip ||= tip('xcPeiXiuCityTip');
    cityTip.textContent=text.heading+'\n'+text.body;
    const anchor=client.screen(current,hovered);
    if (anchor) placeCityTip(cityTip,anchor.x,anchor.y);
    else { cityTip.remove(); cityTip=null; report('能力不支持：城市提示屏幕坐标不可用'); }
  }
  function clearCityView() {
    const old=cityView; cityView=null;
    if (!old) return;
    old.rails.forEach(rail=>rail.cleanup()); old.root.remove();
  }
  function renderCities(current) {
    if (!preferences.cities || !preferences.cityPinned) { clearCityView(); updateCityTip(current); return; }
    cityTip?.remove(); cityTip=null; hovered=0;
    renderCityView(current);
  }
  function svgNode(name,attrs={}) {
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    return node;
  }
  function boardBounds(current) {
    const a=client.screen(current,1),b=client.screen(current,2),c=client.screen(current,6);
    if (!a || !b || !c) return null;
    const u={x:b.x-a.x,y:b.y-a.y},v={x:c.x-a.x,y:c.y-a.y};
    const corners=[[-.5,-.5],[4.5,-.5],[-.5,4.5],[4.5,4.5]].map(([x,y])=>({x:a.x+u.x*x+v.x*y,y:a.y+u.y*x+v.y*y}));
    return {left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),
      top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
  }
  function drawCityLeaders(view) {
    if (cityView!==view) return;
    view.svg.textContent='';
    view.svg.setAttribute('viewBox','0 0 '+window.innerWidth+' '+window.innerHeight);
    for (const entry of view.entries) {
      const rail=entry.node.parentNode?.getBoundingClientRect(),rect=entry.node.getBoundingClientRect(),p=entry.anchor;
      if (!p || !rail || rect.bottom<=rail.top || rect.top>=rail.bottom) continue;
      const x=rect.right<=view.bounds.left?rect.right:rect.left>=view.bounds.right?rect.left:Math.max(rect.left+8,Math.min(rect.right-8,p.x));
      const y=rect.bottom<=view.bounds.top?rect.bottom:rect.top>=view.bounds.bottom?rect.top:
        Math.max(rail.top+2,Math.min(rail.bottom-2,rect.top+Math.min(26,rect.height/2)));
      const dx=x-p.x;
      const path=svgNode('path',{'data-cell':entry.cell,'data-start-x':p.x,'data-start-y':p.y,
        d:'M '+p.x+' '+p.y+' C '+(p.x+dx*.42)+' '+p.y+', '+(x-dx*.42)+' '+y+', '+x+' '+y,
        fill:'none',stroke:'#000000','stroke-opacity':'.6','stroke-width':'1.3'});
      view.svg.append(path,svgNode('circle',{cx:p.x,cy:p.y,r:2.4,fill:'#000000',stroke:'#fff8e7','stroke-width':1}));
    }
  }
  function cityRail(view,entries,{key,x,width,top,bottom,columns=1,center}) {
    const node=document.createElement('div'); node.className='xc-peixiu-city-rail';
    node.dataset.side=key;
    node.style.cssText='position:absolute;box-sizing:border-box;display:grid;gap:8px;align-content:start;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;pointer-events:none';
    Object.assign(node.style,{left:x+'px',width:width+'px',top:top+'px',maxHeight:Math.max(24,bottom-top)+'px',gridTemplateColumns:'repeat('+columns+',minmax(0,1fr))'});
    entries.forEach(entry=>node.appendChild(entry.node)); view.root.appendChild(node);
    const height=node.getBoundingClientRect().height;
    node.style.top=Math.max(top,Math.min(bottom-height,center-height/2))+'px';
    if (node.scrollHeight>node.clientHeight+1) { node.style.pointerEvents='auto';node.title='滚动查看全部城市效果'; }
    const onScroll=()=>drawCityLeaders(view); node.addEventListener('scroll',onScroll);
    view.rails.push({node,cleanup:()=>node.removeEventListener('scroll',onScroll)});
    node.scrollTop=view.scrolls.get(key)||0;
  }
  function renderCityView(current) {
    const bounds=boardBounds(current);
    if (!bounds) { clearCityView(); report('能力不支持：城市常驻提示的屏幕坐标不可用'); return; }
    const identity=current.mapId+'#'+current.digest;
    if (!cityView || cityView.identity!==identity) {
      clearCityView();
      const root=document.createElement('div');root.id='xcPeiXiuCityCallouts';root.dataset.mapId=String(current.mapId);
      root.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483644;pointer-events:none';
      const svg=svgNode('svg',{'aria-hidden':'true'});svg.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none';
      root.appendChild(svg); document.body.appendChild(root);
      const cities=[...new Map(current.map.rewards.filter(([cell])=>cell>=1&&cell<=25&&current.map.cells.includes(cell)).map(row=>[row[0],row])).values()];
      const entries=cities.map(([cell,id])=>{
        const node=document.createElement('article'),heading=document.createElement('strong'),body=document.createElement('div');
        node.className='xc-peixiu-city-callout';node.dataset.cell=String(cell);node.dataset.rewardId=String(id);
        node.style.cssText='min-width:0;pointer-events:none;'+infoPanelStyle;
        heading.style.cssText='display:block;margin-bottom:4px';node.append(heading,body);
        return {cell,id,node,heading,body};
      });
      cityView={root,svg,identity,entries,rails:[],scrolls:new Map(),bounds};
    }
    const view=cityView; view.bounds=bounds;
    for (const entry of view.entries) {
      entry.anchor=client.cellCenterScreen(current,entry.cell);
      if (!entry.anchor) { clearCityView();report('能力不支持：城市格屏幕坐标不可用');return; }
      const text=cityText(current,entry.cell,entry.id);
      if (entry.heading.textContent!==text.heading) entry.heading.textContent=text.heading;
      if (entry.body.textContent!==text.body) entry.body.textContent=text.body;
    }
    for (const rail of view.rails) {view.scrolls.set(rail.node.dataset.side,rail.node.scrollTop);rail.cleanup();rail.node.remove();}view.rails=[];
    const w=window.innerWidth,h=window.innerHeight,margin=8,gap=24,minWidth=170;
    const left=bounds.left-gap-margin,right=w-bounds.right-gap-margin;
    const entries=view.entries.slice().sort((a,b)=>a.anchor.x-b.anchor.x||a.anchor.y-b.anchor.y);
    const center=entries.reduce((sum,e)=>sum+e.anchor.y,0)/Math.max(1,entries.length);
    function column(items,side,available) {
      if (!items.length) return;
      const width=Math.min(280,available),x=side==='left'?bounds.left-gap-width:bounds.right+gap;
      let spans=[[margin,h-margin]];const obstacle=mapTip?.getBoundingClientRect();
      if (obstacle && x<obstacle.right+8&&x+width>obstacle.left-8) spans=[[margin,Math.max(margin,obstacle.top-8)],[Math.min(h-margin,obstacle.bottom+8),h-margin]];
      const span=spans.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
      cityRail(view,items.sort((a,b)=>a.anchor.y-b.anchor.y||a.anchor.x-b.anchor.x),{key:side,x,width,top:span[0],bottom:span[1],center});
    }
    if (left>=minWidth || right>=minWidth) {
      if (left>=minWidth&&right>=minWidth) {const mid=Math.ceil(entries.length/2);column(entries.slice(0,mid),'left',left);column(entries.slice(mid),'right',right);}
      else if (left>=minWidth) column(entries,'left',left);else column(entries,'right',right);
    } else {
      const above=bounds.top-gap-margin,below=h-bounds.bottom-gap-margin;
      const lower=below>=above,top=lower?bounds.bottom+gap:margin,bottom=lower?h-margin:bounds.top-gap;
      if (bottom-top<24) {clearCityView();report('能力不支持：地图外没有城市说明可用空间');return;}
      cityRail(view,entries,{key:lower?'below':'above',x:margin,width:w-2*margin,top,bottom,columns:w>=420?2:1,center:(top+bottom)/2});
    }
    drawCityLeaders(view);
  }
  function onPointerMove(event) {
    if (!frame || !active || !preferences.enabled || !preferences.cities || preferences.cityPinned) return;
    // Refresh native visibility before reading hover; do not intercept game input.
    const current=client.read(frame.bg,frame.scene);
    if (!current.ok) { clearDisplay(); return; }
    frame=current; hovered=client.pointerCell(current,event); updateCityTip(current);
  }
  function onResize() { finishMapEffectDrag(true,false);positionPopup();refresh();if (!control?.isConnected||!binding) resume('resize'); }
  function resume(source='resume') {
    if (!active) return;
    if (recoveryJob) return;
    const job={timer:null,attempts:0};recoveryJob=job;
    const run=()=>{
      if (!active||recoveryJob!==job) return;job.timer=null;
      try {
        mount();const scene=client.getScene();
        if (binding&&(binding.scene!==scene||binding.bg.destroyed)) releaseBinding();
        if (preferences.enabled) {const bg=client.findBackground();if (bg) attach(bg);else refresh();}
        else refresh();
        if (control?.isConnected&&(!preferences.enabled||binding)) {recoveryJob=null;return;}
      } catch (error) {report('恢复等待：'+String(error));}
      if (++job.attempts<40) job.timer=window.setTimeout(run,500);
      else {recoveryJob=null;report('恢复等待：设置面板或地图尚未就绪（'+source+'）');}
    };
    job.timer=window.setTimeout(run,0);
  }
  function onMessage(name) {
    if (!active) return;
    if (/^(?:MsgReconnectGame|GsCStartGameRep|MsgGameDealCharacter|SmsgGameSetCharacter|MsgEnterGameStageNtf)$/.test(name||'')) resume('message:'+name);
  }
  function start() {
    if (active) {resume('start');return;}
    active=true;listen(window,'resize',onResize);listen(window,'xc-peixiu-config-ready',()=>resume('config-ready'));
    listen(window,'pagehide',dispose);listen(document,'DOMContentLoaded',()=>resume('dom-ready'));
    listen(document,'pointermove',onPointerMove);
    listen(document,'pointerleave',() => { hovered=0; cityTip?.remove(); cityTip=null; });
    resume('start');
  }
  function dispose() {
    if (recoveryJob?.timer!=null) window.clearTimeout(recoveryJob.timer);recoveryJob=null;
    active=false; releaseBinding(); closeSettings(); listeners.splice(0).forEach(fn => fn());
    control?.remove(); control=null; cache.clear(); lastPermission=null;
  }
  return Object.freeze({ start,mount,attach,refresh,resume,onMessage,dispose,setOption,getOptions:() => ({...preferences,mapEffectPosition:preferences.mapEffectPosition?{...preferences.mapEffectPosition}:null}) });
};
