// Real panel handler and DOM events; isolated browser, no game or user settings.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8').replace(/\r\n/g, '\n');
const start = source.indexOf('  function _0x1b8c7a() {'), end = source.indexOf('  function domInit()', start);
assert(start >= 0 && end > start);
const table = require('../../doc/彩虹表.js').tables._0x871b.all;
const fn = source.slice(start, end), indexes = [...new Set([...fn.matchAll(/\b\w+\((\d+)\)/g)].map(m => m[1]))];
const decoded = Object.fromEntries(indexes.map(i => [i, table[i]]));
const payload = Buffer.from('var mainPanelDragBinding=null;var globalConfig={padding:0},globalState={closeIframe:false};var decoded='+JSON.stringify(decoded)+';var _0x41a3d0=i=>decoded[i];'+fn+';_0x1b8c7a();').toString('base64');
async function browserChecks(payload) {
  const results = [], ensure = (v, m) => { if (!v) throw Error(m); };
  async function check(name, test) {
    const frame = document.createElement('iframe'); frame.style.cssText = 'width:1000px;height:700px;border:0'; document.body.append(frame);
    const w = frame.contentWindow, d = w.document;
    await new Promise(r => w.setTimeout(r, 30));
    d.body.innerHTML = '<div id="createIframe"><p id="header">Drag<button id="toggle-me">-</button></p></div><div id="sidebarHint"></div>';
    const errors = [], frames = new Map(); let nextFrame = 0, resizeCount = 0, toggleCount = 0;
    w.addEventListener('error', e => { errors.push(e.message); e.preventDefault(); });
    w.addEventListener('resize', () => resizeCount++);
    w.requestAnimationFrame = callback => { frames.set(++nextFrame, callback); return nextFrame; };
    w.cancelAnimationFrame = id => frames.delete(id);
    w.eval(atob(payload));
    let header = d.getElementById('header'), panel = d.getElementById('createIframe'), hint = d.getElementById('sidebarHint');
    d.getElementById('toggle-me').onclick = () => { toggleCount++; w.globalState.closeIframe = false; };
    const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(f => f(0)); };
    const mouse = (type,x=300,y=80,extra={}) => header.dispatchEvent(new w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,buttons:type==='mouseup'?0:1,...extra}));
    const point = (id,x,y) => new w.Touch({identifier:id,target:header,clientX:x,clientY:y});
    const touch = (type,x=300,y=80,id=1,extra={}) => {
      const p = point(id,x,y), active = /end|cancel/.test(type)?[]:[p];
      const event = new w.TouchEvent(type,{bubbles:true,cancelable:true,touches:active,targetTouches:active,changedTouches:[p],...extra});
      header.dispatchEvent(event); return event;
    };
    const docked = () => ensure(w.globalConfig.padding===232 && panel.style.transform==='translate(0px, 0px)', 'expected docked panel');
    const idle = () => ensure(hint.style.display==='none' && header.style.cursor!=='grabbing' && panel.style.willChange!=='transform', 'drag not cleaned');
    const api={w,d,header,panel,hint,errors,frames,flush,mouse,touch,point,docked,idle,getResize:()=>resizeCount,getToggle:()=>toggleCount};
    try { await test(api); ensure(!errors.length,errors.join('\n')); results.push(name); }
    catch(e) { throw Error(name+': '+e.message+'; events: '+errors.join('; ')); }
    finally { frame.remove(); }
  }
  await check('mouse release near right edge docks and clears preview', ({mouse,flush,docked,idle,getResize})=>{
    mouse('mousedown');mouse('mousemove',990,120);flush();mouse('mouseup',990,120);docked();idle();ensure(getResize()===1,'resize count');
  });
  await check('touch release uses changedTouches when touches is empty', ({touch,flush,docked,idle,getResize})=>{
    touch('touchstart');touch('touchmove',990,120);flush();const e=touch('touchend',990,120);
    ensure(e.touches.length===0&&e.changedTouches[0].clientX===990,'invalid release');docked();idle();ensure(getResize()===1,'resize count');
  });
  await check('touch exactly 25px away stays floating, inside threshold docks', ({w,touch,flush,panel,docked})=>{
    touch('touchstart');touch('touchmove',975,120);flush();touch('touchend',975,120);
    ensure(w.globalConfig.padding===0&&panel.style.transform==='translate(675px, 40px)','outside threshold');
    touch('touchstart',975,120);touch('touchmove',976,120);touch('touchend',976,120);docked();
  });
  await check('mouse outside threshold stays floating', ({w,mouse,flush,panel})=>{
    mouse('mousedown');mouse('mousemove',970,120);flush();mouse('mouseup',970,120);
    ensure(w.globalConfig.padding===0&&panel.style.transform==='translate(670px, 40px)','floating position');
  });
  await check('mouse zero coordinates are valid', ({mouse,flush,panel,idle})=>{
    mouse('mousedown',0,0);mouse('mousemove',50,40);flush();mouse('mouseup',50,40);idle();ensure(panel.style.transform==='translate(50px, 40px)','zero mouse');
  });
  await check('touch zero coordinates are valid', ({touch,flush,panel,idle})=>{
    touch('touchstart',0,0);touch('touchmove',50,40);flush();touch('touchend',50,40);idle();ensure(panel.style.transform==='translate(50px, 40px)','zero touch');
  });
  await check('touch cancellation cleans without docking or later moves', ({w,touch,flush,panel,idle})=>{
    touch('touchstart');touch('touchmove',990,120);touch('touchcancel',990,120);flush();idle();const before=panel.style.transform;
    touch('touchmove',800,140);flush();ensure(w.globalConfig.padding===0&&panel.style.transform===before,'cancelled drag changed');
  });
  await check('window blur cancels and removes mouse-pressed state', ({w,d,mouse,flush,panel,idle})=>{
    mouse('mousedown');mouse('mousemove',990,120);w.dispatchEvent(new w.Event('blur'));flush();idle();const before=panel.style.transform;
    mouse('mousemove',800,140);flush();ensure(w.globalConfig.padding===0&&panel.style.transform===before&&!d.body.classList.contains('mouse-pressed'),'blur cleanup');
  });
  await check('pending frame after docking cannot overwrite reset transform', ({touch,frames,docked,flush})=>{
    touch('touchstart');touch('touchmove',990,120);const late=[...frames.values()];touch('touchend',990,120);late.forEach(f=>f(0));flush();docked();
  });
  await check('late frame from old drag cannot write during new drag', ({touch,frames,panel,flush})=>{
    touch('touchstart');touch('touchmove',700,100);const late=[...frames.values()];touch('touchcancel',700,100);
    touch('touchstart',700,100);touch('touchmove',750,110);const before=panel.style.transform;late.forEach(f=>f(0));ensure(panel.style.transform===before,'stale frame wrote');flush();touch('touchend',750,110);
    ensure(panel.style.transform==='translate(450px, 30px)','new position');
  });
  await check('release coordinates include movement since last move event', ({touch,panel,idle})=>{
    touch('touchstart');touch('touchmove',500,100);touch('touchend',600,110);idle();ensure(panel.style.transform==='translate(300px, 30px)','final delta');
  });
  await check('missing end coordinates fall back to last tracked touch', ({touch,docked})=>{
    touch('touchstart');touch('touchmove',990,120);touch('touchend',0,0,1,{changedTouches:[]});docked();
  });
  await check('second finger cannot take over or finish first finger drag', ({w,touch,point,panel,flush,docked})=>{
    touch('touchstart');const first=point(1,300,80),second=point(2,990,120);
    touch('touchstart',990,120,2,{touches:[first,second],targetTouches:[first,second]});
    touch('touchend',990,120,2,{touches:[first],targetTouches:[first]});ensure(w.globalConfig.padding===0,'other finger docked');
    touch('touchmove',400,90,1,{touches:[second,point(1,400,90)]});flush();ensure(panel.style.transform==='translate(100px, 10px)','tracked wrong finger');
    touch('touchend',990,120);docked();
  });
  await check('multi-touch initial gesture does not start panel drag', ({w,touch,point,flush,panel})=>{
    touch('touchstart',300,80,1,{touches:[point(1,300,80),point(2,400,90)]});touch('touchmove',990,120);touch('touchend',990,120);flush();
    ensure(w.globalConfig.padding===0&&!panel.style.transform,'multi-touch started');
  });
  await check('mouse events cannot finish active touch drag', ({w,touch,mouse,docked})=>{
    touch('touchstart');touch('touchmove',990,120);mouse('mouseup',990,120);ensure(w.globalConfig.padding===0,'mouse ended touch');touch('touchend',990,120);docked();
  });
  await check('right mouse button does not start drag', ({w,mouse,panel,flush})=>{
    mouse('mousedown',300,80,{button:2,buttons:2});mouse('mousemove',990,120);mouse('mouseup',990,120);flush();ensure(w.globalConfig.padding===0&&!panel.style.transform,'right button drag');
  });
  await check('accepted touch events suppress scrolling and synthetic mouse', ({touch})=>{
    ensure(touch('touchstart').defaultPrevented,'start not prevented');ensure(touch('touchmove',500,100).defaultPrevented,'move not prevented');touch('touchend',500,100);
  });
  await check('header controls remain clickable and do not start touch drag', ({w,d,header,touch,getToggle})=>{
    const button=d.getElementById('toggle-me'),p=new w.Touch({identifier:1,target:button,clientX:300,clientY:80});
    const event=new w.TouchEvent('touchstart',{bubbles:true,cancelable:true,touches:[p],changedTouches:[p]});button.dispatchEvent(event);
    ensure(!event.defaultPrevented,'control touch prevented');button.click();touch('touchend',990,120);ensure(getToggle()===1&&w.globalConfig.padding===0,'control drag');
  });
  await check('docking a collapsed panel expands exactly once', ({w,touch,docked,getToggle})=>{
    w.globalState.closeIframe=true;touch('touchstart');touch('touchmove',990,120);touch('touchend',990,120);docked();ensure(getToggle()===1&&!w.globalState.closeIframe,'expand count');
  });
  await check('drag detaches existing dock then reattaches', ({w,touch,flush,docked,getResize})=>{
    w.globalConfig.padding=232;touch('touchstart',990,120);touch('touchmove',700,100);flush();ensure(w.globalConfig.padding===0&&getResize()===1,'detach');
    touch('touchmove',990,120);touch('touchend',990,120);docked();ensure(getResize()===2,'reattach resize');
  });
  await check('repeated initialization is idempotent during a drag', ({w,touch,flush,panel,docked})=>{
    touch('touchstart');touch('touchmove',600,100);w._0x1b8c7a();touch('touchmove',700,110);flush();ensure(panel.style.transform==='translate(400px, 30px)','duplicate or reset drag');
    touch('touchend',990,120);docked();
  });
  await check('dispose cancels frames, listeners and restores owned styles', ({w,header,touch,frames,panel,flush})=>{
    touch('touchstart');touch('touchmove',990,120);const late=[...frames.values()];w.mainPanelDragBinding.dispose();late.forEach(f=>f(0));flush();const before=panel.style.transform;
    touch('touchmove',800,140);touch('touchend',990,120);ensure(w.globalConfig.padding===0&&panel.style.transform===before&&header.style.touchAction==='','disposed changed');
  });
  await check('DOM replacement retires old handlers and accepts new panel', ({w,d,header,touch,frames,flush})=>{
    touch('touchstart');touch('touchmove',990,120);const late=[...frames.values()];d.body.innerHTML='<div id="createIframe"><p id="header">new</p><button id="toggle-me">-</button></div><div id="sidebarHint"></div>';
    w._0x1b8c7a();late.forEach(f=>f(0));flush();touch('touchend',990,120);ensure(w.globalConfig.padding===0,'old drag docked replacement');
    const next=d.getElementById('header');next.dispatchEvent(new w.MouseEvent('mousedown',{bubbles:true,clientX:300,clientY:80}));
    d.dispatchEvent(new w.MouseEvent('mousemove',{clientX:990,clientY:120}));d.dispatchEvent(new w.MouseEvent('mouseup',{clientX:990,clientY:120}));
    ensure(w.globalConfig.padding===232&&d.getElementById('createIframe').style.transform==='translate(0px, 0px)','new panel not docked');
  });
  await check('removed panel cannot write shared docking state', ({w,panel,touch,flush})=>{
    touch('touchstart');touch('touchmove',990,120);panel.remove();flush();touch('touchend',990,120);ensure(w.globalConfig.padding===0,'detached panel docked');
  });
  await check('legacy mouse-through forwarding remains single and removable', async ({w,d,mouse})=>{
    const overlay=d.createElement('div');overlay.className='sorder-body';d.body.append(overlay);const under=d.createElement('div');d.body.append(under);
    let forwards=0;under.addEventListener('mousedown',()=>forwards++);d.elementFromPoint=()=>under;
    w._0x1b8c7a();w._0x1b8c7a();overlay.dispatchEvent(new w.MouseEvent('mousedown',{bubbles:true,cancelable:true,clientX:400,clientY:100}));
    await new Promise(r=>w.setTimeout(r,10));ensure(forwards===1&&d.body.classList.contains('mouse-pressed'),'forward count');mouse('mouseup');ensure(!d.body.classList.contains('mouse-pressed'),'mouse-pressed stuck');
  });
  document.getElementById('result').textContent=JSON.stringify(results);
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xc-panel-docking-')),html=path.join(dir,'test.html');
fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><pre id="result">PENDING</pre><script>('+browserChecks.toString()+')('+JSON.stringify(payload)+').catch(e=>document.getElementById("result").textContent=JSON.stringify({error:e.stack}));</script>');
const browser=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);assert(browser);
const output=execFileSync(browser,['--headless','--disable-gpu','--no-sandbox','--no-first-run','--disable-background-networking','--virtual-time-budget=3500','--window-size=1100,900','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file:///'+html.replace(/\\/g,'/')],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:2e6,stdio:['ignore','pipe','pipe']});
fs.writeFileSync(path.join(dir,'dom.html'),output);
const match=output.match(/<pre id="result">([^<]+)<\/pre>/);assert(match&&match[1]!=='PENDING','browser did not complete: '+dir);
const result=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
fs.writeFileSync(path.join(dir,'verification.json'),JSON.stringify(result,null,2));
process.stdout.write('Artifacts: '+dir+'\n');assert(Array.isArray(result),JSON.stringify(result));
result.forEach(name=>process.stdout.write('PASS '+name+'\n'));
