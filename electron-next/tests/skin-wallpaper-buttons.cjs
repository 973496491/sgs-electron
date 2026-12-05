// Real native dispatcher -> shipped method resolver/hook -> detail buttons -> apply.
const fs = require('fs'), path = require('path'), vm = require('vm');
const assert = require('assert').strict;
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8');
const native = require('./fixtures/skin-wallpaper-open-native-20261205.json');
const decode = key => require('../../doc/彩虹表.js').tables._0x3812.all[key];
function slice(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a >= 0 && b > a, start);
  return source.slice(a, b);
}
const caller = slice('    caller: (() => {', '    class(n, t, e) {');
const apply = slice('  async function _0x333387(', '  async function _0x495cfb(');
const buttons = slice('  const getskin = (() => {', '  function _0x3e5da0(');
const open = slice('        async function L(n) {', '        w &&');
const hook = slice('        let y = laya[r(870)][r(1476)]', '      })(),');
const descriptor = { url: 'https://example.invalid/skin.png', type: 0, width: 350, height: 464 };
function harness(options = {}) {
  const children = [], calls = [], logs = [], tasks = [], events = [], listCalls = [];
  class Button {
    constructor() { this.listeners = []; this.visible = true; }
    pos(x, y) { Object.assign(this, { x, y }); }
    InitSkin(...skins) { this.skins = skins; }
    on(event, owner, fn) { this.listeners.push({ event, owner, fn }); }
    off(event, owner, fn) { this.listeners = this.listeners.filter(x => x.event !== event || x.owner !== owner || x.fn !== fn); }
    click() { return this.listeners[0].fn.call(this.listeners[0].owner); }
  }
  const win = { skinFrame: { x: 253, y: 26, width: 354, height: 467 }, skinImg: { skin: descriptor.url },
    contentSprite: { addDrawChild(node) { children.push(node); } }, Close() { calls.push('close'); } };
  const paper = { res: {}, async setBg(value) { calls.push(['setBg', value]); Object.assign(this.res, value); } };
  const globalConfig = { skinPaperSwitch: options.enabled !== false };
  const nativeMethods = Object.values(native.methods).join('\n');
  const currentMethods = options.legacy ? nativeMethods.replace('[WINDOW_BLOCKED]', '弹窗被功能关闭拦截') : nativeMethods;
  const ctx = vm.createContext({ _0x47c207: decode, _0x3812: decode, r: decode,
    Laya: { Event: { CLICK: 'click' } }, paper, globalConfig, globalState: {}, win,
    getButton: () => new Button(), wait: async fn => fn(), sleep: async () => {},
    _0x4a3f54: () => ({ width: 350, height: 464 }), _0x304942: async () => descriptor, _0x5ad56d: () => false,
    _0x4de983: text => calls.push(['tip', text]), notifyScriptError: error => calls.push(['error', error.message]),
    appendLocalSkinDebugLine: (...args) => logs.push(args), _0x13bcf6: value => listCalls.push(value),
    console: { debug() {}, warn() {} }, setTimeout: fn => tasks.push(fn), emit: (type, event) => events.push({ type, event }),
    nB: { I: () => ({ IsFuncCloseByName: () => !!options.blocked }) }, aai: { IsMatchServer: false },
    redefine(target, key, descriptor) { target['__' + key] = target[key]; Object.defineProperty(target, key, { ...descriptor, configurable: true }); },
  });
  vm.runInContext(`
    class BOt { static OPEN_WINDOW='open'; static CLOSE_WINDOW='close'; static HIDE_WINDOW='hide';
      static RESHOW_WINDOW='reshow'; static UPDATE_WINDOW='update'; }
    class dt { windowNameList=[]; event(type,value){emit(type,value)}; ${currentMethods} }
    const ged=new dt();
    const laya={ged,win:()=>win,get:()=>getButton(),${caller}};
    globalThis.adapter=laya;
  ` + apply + buttons + open + '\nglobalThis.api={open:L,mount:getskin,apply:_0x333387,install:()=>{' + hook + '}};', ctx);
  const laya = ctx.adapter;
  return { ctx, api: ctx.api, win, laya, children, calls, logs, tasks, events, listCalls, paper, globalConfig,
    async flush() { while (tasks.length) await tasks.shift()(); } };
}
let count = 0;
async function check(name, run) { await run(); count++; process.stdout.write('PASS ' + name + '\n'); }
(async () => {
  await check('current native [WINDOW_BLOCKED] resolves ShowWindow to A', async () => {
    const h = harness(); assert.equal(h.laya.caller.method(h.laya.ged, 'GameEventDispatcher', 'ShowWindow'), 'A');
  });
  await check('enabled wallpaper: actual native open reaches both detail buttons', async () => {
    const h = harness(); h.api.install(); h.laya.ged.A('SkinInfoWindow', 'skin-data', 2); await h.flush();
    assert.equal(h.events.length, 1); assert.equal(h.events[0].type, 'open');
    assert.equal(h.events[0].event.WindowName, 'SkinInfoWindow'); assert.deepEqual(Array.from(h.events[0].event.Data), ['skin-data', 2]);
    assert.equal(h.children.length, 2); assert.equal(h.win.myFuncBtn0.label, '设为壁纸'); assert.equal(h.win.myFuncBtn1.label, '保存图片');
    assert.equal(h.win.myFuncBtn0.x, 264); assert.equal(h.win.myFuncBtn0.y, -24);
    assert.equal(h.win.myFuncBtn1.x, 430); assert(h.children.every(node => node.visible));
  });
  await check('actual detail click reaches the existing paper.setBg and success notification', async () => {
    const h = harness(); h.api.install(); h.laya.ged.A('SkinInfoWindow'); await h.flush(); await h.win.myFuncBtn0.click();
    assert.equal(h.paper.res.url, descriptor.url); assert.equal(h.calls[0], 'close');
    assert(h.calls.some(call => call[0] === 'setBg')); assert(h.calls.some(call => call[0] === 'tip' && /设置成功/.test(call[1])));
  });
  await check('legacy warning text also resolves and installs buttons', async () => {
    const h = harness({ legacy: true }); h.api.install(); h.laya.ged.A('SkinInfoWindow'); await h.flush(); assert.equal(h.children.length, 2);
  });
  await check('repeat opening reuses buttons and retains one callback each', async () => {
    const h = harness(); h.api.install(); h.laya.ged.A('SkinInfoWindow'); await h.flush();
    h.laya.ged.A('SkinInfoWindow'); await h.flush();
    assert.equal(h.children.length, 2); assert(h.children.every(node => node.listeners.length === 1));
  });
  await check('wallpaper switch continues to gate the original feature', async () => {
    const h = harness({ enabled: false }); h.api.install(); h.laya.ged.A('SkinInfoWindow'); await h.flush(); assert.equal(h.children.length, 0);
  });
  await check('shared ChangeSkinWindow hook reaches existing background-button installer', async () => {
    const h = harness(); h.api.install(); h.laya.ged.A('ChangeSkinWindow'); await h.flush();
    assert.equal(h.listCalls.length, 1); assert.equal(h.listCalls[0], h.win);
  });
  await check('function aliases do not make native dispatch matching ambiguous', async () => {
    const h = harness(); h.laya.caller.method(h.laya.ged, 'GameEventDispatcher');
    assert.equal(typeof h.laya.ged.ShowWindow, 'function');
    assert.equal(h.laya.caller.method(h.laya.ged, 'GameEventDispatcher', 'ShowWindow'), 'A');
  });
  await check('missing dispatch method reports classified debug and installs no empty-name hook', async () => {
    const h = harness(); Object.defineProperty(Object.getPrototypeOf(h.laya.ged), 'A', { value() {}, configurable: true });
    h.api.install(); assert.equal(h.laya.ged[''], undefined);
    assert(h.logs.some(call => /^\[窗口增强\]/.test(call[0]) && call[2] === 'debug'));
  });
  await check('ambiguous native dispatch methods are refused with diagnosis', async () => {
    const h = harness(); Object.defineProperty(Object.getPrototypeOf(h.laya.ged), 'OtherOpen', { value: h.laya.ged.A, configurable: true });
    assert.equal(h.laya.caller.method(h.laya.ged, 'GameEventDispatcher', 'ShowWindow'), '');
    h.api.install(); assert.equal(h.laya.ged[''], undefined); assert.equal(h.logs.length, 1);
  });
  await check('native blocked window preserves dispatch semantics', async () => {
    const h = harness({ blocked: true }); h.api.install(); h.laya.ged.A('SkinInfoWindow'); await h.flush(); assert.equal(h.events.length, 0);
  });
  await check('destroyed detail window cannot be patched by delayed open callback', async () => {
    const h = harness(); h.api.install(); h.laya.ged.A('SkinInfoWindow'); h.win.destroyed = true; await h.flush(); assert.equal(h.children.length, 0);
  });
  process.stdout.write(count + ' skin wallpaper open-chain regressions passed.\n');
})().catch(error => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
