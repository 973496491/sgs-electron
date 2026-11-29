// Exercise the shipped countdown hook, text layout and absence of diagnostic output.
// Run: node electron-next/tests/play-countdown-diagnostics.cjs [--source <userscript>]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const sourceArg = process.argv.indexOf('--source');
const source = fs.readFileSync(sourceArg < 0 ? path.join(__dirname, '../resources/daxiaochao.user.js') : process.argv[sourceArg + 1], 'utf8').replace(/\r\n/g, '\n');
const map = require('../../doc/彩虹表.js').tables._0x3812.all;
function slice(a, b) {
  const start = source.indexOf(a), end = source.indexOf(b, start);
  assert(start >= 0 && end > start, a); return source.slice(start, end);
}
const hookStart = source.indexOf('      // 出牌读秒：沿原计时链更新数字，显示在条尾右侧。');
const hookEnd = source.indexOf('      })(),', hookStart) + 10;
assert(hookStart >= 0 && hookEnd > hookStart);
const hook = source.slice(source.indexOf('(async function', hookStart), hookEnd).trim();
const redefine = slice('  function redefine(', '  const skins =');
assert(!source.includes('playCountdownDiagnostics'));
assert(!source.includes('xc:play-countdown-diagnose'));
assert(!source.includes('[出牌读秒]'));
function harness(options = {}) {
  const ctx = vm.createContext({ map, options });
  vm.runInContext(`
    const listeners = new Map(), logs = [], getCalls = [];
    const window = {XC:{isDebug:options.debug!==false},
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
      removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
      dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);}
    };
    class CustomEvent {constructor(type,init){this.type=type;this.detail=init.detail;}}
    const Laya={stage:{constructor:{name:'Stage'},visible:true,alpha:1}};
    const globalConfig={countDownSwitch:options.enabled!==false};
    const _0x47c207=key=>map[key];
    const originalError = new Error('original failure'), textError = new Error('label failure');
    class Countdown {
      constructor(){this.tweenPos=.25;this.maxValue=20;this.passedTime=0;this.width=390;this.height=12;
        this.visible=true;this.alpha=1;this.parent=Laya.stage;this.nativeCalls=0;this.children=[];}
      onUpdate(...args){this.nativeCalls++;this.args=args;if(options.nativeError)throw originalError;
        this.RemainValue=(this.maxValue-this.passedTime)*(1-this.tweenPos);return 321;}
      addChild(node){if(node){this.children.push(node);node.parent=this;}return node;}
    }
    class SelfCountdown extends Countdown {}
    class Text {
      constructor(){this.visible=true;this.alpha=1;this.textField={text:'',fontSize:12,color:'#ffffff'};}
      set label(value){if(options.textError)throw textError;this.value=value;this.textField.text=value;}
      get label(){return this.value;}
      set labelColors(value){this.colors=value;}
      set labelBold(value){this.textField.bold=value;}
      set labelAlign(value){this.textField.align=value;}
      set labelValign(value){this.textField.valign=value;}
      size(width,height){this.width=width;this.height=height;return this;}
      pos(x,y){this.x=x;this.y=y;return this;}
    }
    const win={countdownTimer:options.noTimer?null:new SelfCountdown(),ShowCountdownTimer(value){this.shown=value;}};
    const timers=[], scene={SceneName:'TableScene',topMenu:{backBtn:new Text()},SelfSeatUi:{},seatContainer:{seatUIs:[]}};
    const laya={classes:{},scene,gamescene:scene,get(name,a,b,callback){getCalls.push(name);
      if(name==='SgsSpriteFilterBtn')return options.noText?undefined:new Text();
      const value=options.noWindow?undefined:win;if(callback)callback(value);return value;}};
    function appendLocalSkinDebugLine(line,force,channel){if(options.logError)throw Error('logger failure');logs.push({line,force,channel});}
    ${redefine}
    globalThis.api={window,Laya,laya,scene,globalConfig,logs,getCalls,win,Countdown,SelfCountdown,listeners,
      originalError,textError,
      make(){const t=new SelfCountdown();timers.push(t);return t;},
      config(value){globalConfig.countDownSwitch=value;window.dispatchEvent(new CustomEvent('xc:config-change',{detail:{property:'countDownSwitch'}}));}}
  `, ctx);
  const h = ctx.api;
  h.install = () => vm.runInContext(hook, ctx);
  return h;
}
let passed = 0;
async function test(name, run) {
  await run(); passed++; process.stdout.write('PASS ' + name + '\n');
}
(async () => {
  await test('install keeps the native original and repeated installation does not wrap again', async () => {
    const h=harness(), original=h.Countdown.prototype.onUpdate;
    await h.install();assert.equal(h.win.shown,1);
    assert.equal(h.Countdown.prototype.__onUpdate,original);
    const wrapper=h.Countdown.prototype.onUpdate;
    await h.install();assert.equal(h.Countdown.prototype.onUpdate,wrapper);assert.equal(h.logs.length,0);
  });
  await test('normal update forwards this/arguments and preserves red bold text outside the bar', async () => {
    const h=harness();await h.install();const t=h.make();
    for(let i=0;i<100;i++)assert.equal(t.onUpdate('x',i),undefined);
    assert.equal(t.nativeCalls,100);assert.deepEqual(Array.from(t.args),['x',99]);
    assert.equal(t.RemainValue,15);assert.equal(t.text.label,'15');assert.equal(t.text.labelSize,17);
    assert.equal(t.children.length,1);assert.equal(t.text.parent,t);
    assert.equal(t.width,390);assert.equal(t.height,12);
    assert.equal(t.text.x,396);assert.equal(t.text.y,-6);assert.equal(t.text.height,24);
    assert.equal(t.text.textField.color,'#ff4d4f');assert.equal(t.text.textField.align,'left');
    assert.equal(t.text.textField.valign,'middle');assert.equal(t.text.mouseEnabled,false);
    assert.equal(t.text.textField.bold,true);
    assert(t.text.colors.split(',').every(color=>color==='#ff4d4f'));
    t.width=154;t.height=9;t.maxValue=200;t.tweenPos=.1;t.onUpdate();
    assert.equal(t.text.label,'180');assert.equal(t.text.x,160);assert.equal(t.text.width,33);
    assert.equal(t.text.y,Math.round((9-24)/2));assert.equal(t.width,154);assert.equal(h.logs.length,0);
  });
  await test('debug on/off, timer updates and switch changes never log or register diagnostic listeners', async () => {
    for(const debug of [true,false]) {
      const h=harness({debug});await h.install();
      for(let i=0;i<40;i++)h.make().onUpdate();
      h.config(false);h.make().onUpdate();h.config(true);h.make().onUpdate();
      h.window.dispatchEvent({type:'xc:play-countdown-diagnose',detail:{source:'debug-open'}});
      assert.equal(h.logs.length,0);assert.equal(h.listeners.size,0);
    }
  });
  await test('missing window still rejects without retrying or logging', async () => {
    const h=harness({noWindow:true});await assert.rejects(h.install(),/ShowCountdownTimer/);
    const n=h.getCalls.length;h.config(false);h.config(true);assert.equal(h.getCalls.length,n);
    const t=h.make();t.onUpdate();assert.equal(t.text,undefined);assert.equal(h.logs.length,0);
  });
  await test('missing timer leaves the native method alone', async () => {
    const h=harness({noTimer:true}), original=h.Countdown.prototype.onUpdate;
    await h.install();assert.equal(h.Countdown.prototype.onUpdate,original);
    assert.equal(h.Countdown.prototype.__onUpdate,undefined);assert.equal(h.logs.length,0);
  });
  await test('missing onUpdate or an existing saved original still skips installation', async () => {
    const h=harness();delete h.Countdown.prototype.onUpdate;await h.install();
    assert.equal(h.Countdown.prototype.onUpdate,undefined);
    const k=harness(), original=k.Countdown.prototype.onUpdate;
    k.Countdown.prototype.__onUpdate=original;await k.install();
    assert.equal(k.Countdown.prototype.onUpdate,original);assert.equal(k.logs.length,0);
  });
  await test('failed text creation preserves the native update and original failure without logging', async () => {
    const h=harness({noText:true});await h.install();const t=h.make();
    for(let i=0;i<50;i++)assert.throws(()=>t.onUpdate(),/labelSize/);
    assert.equal(t.nativeCalls,50);assert.equal(t.RemainValue,15);assert.equal(h.logs.length,0);
  });
  await test('native exception identity is preserved and text creation is not reached', async () => {
    const h=harness({nativeError:true});await h.install();const t=h.make();
    assert.throws(()=>t.onUpdate(),e=>e===h.originalError);assert.equal(h.logs.length,0);
    assert.equal(h.getCalls.filter(x=>x==='SgsSpriteFilterBtn').length,0);
  });
  await test('label setter failure rethrows the identical exception without logging', async () => {
    const h=harness({textError:true});await h.install();const t=h.make();
    assert.throws(()=>t.onUpdate(),e=>e===h.textError);assert.equal(t.nativeCalls,1);assert.equal(h.logs.length,0);
  });
  await test('switch off keeps native timing and the pre-existing stale label behavior', async () => {
    const h=harness();await h.install();const t=h.make();t.onUpdate();h.config(false);t.tweenPos=.5;t.onUpdate();
    assert.equal(t.RemainValue,10);assert.equal(t.text.label,'15');assert.equal(t.text.parent,t);
    const k=harness({enabled:false});await k.install();const other=k.make();other.onUpdate();assert.equal(other.text,undefined);
    assert.equal(h.logs.length,0);assert.equal(k.logs.length,0);
  });
  await test('cached native handlers and callbacks captured after installation retain their behavior', async () => {
    const h=harness(), old=h.make();old.updateHandler={method:old.onUpdate};
    await h.install();old.updateHandler.method.call(old);assert.equal(old.text,undefined);assert.equal(old.RemainValue,15);
    const t=h.make();t.updateHandler={method:t.onUpdate};t.updateHandler.method.call(t);assert.equal(t.text.label,'15');
  });
  await test('a failing logger cannot affect the countdown because no log call remains', async () => {
    const h=harness({logError:true});await h.install();const t=h.make();t.onUpdate();assert.equal(t.text.label,'15');
    assert.equal(t.nativeCalls,1);
  });
  process.stdout.write(passed+' passed\n');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
