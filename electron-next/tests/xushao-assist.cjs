// Browser DOM + actual archived OL methods; all game sends are intercepted.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), vm = require('node:vm');
const assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const sourcePath = process.env.XC_XUSHAO_SCRIPT || path.join(__dirname, '../resources/daxiaochao.user.js');
const source = fs.readFileSync(sourcePath, 'utf8').replace(/\r\n/g, '\n');
const fixture = { ...require('./fixtures/xushao-native-20261110.json'),
  grid: require('./fixtures/xushao-grid-20261223.json').methods };
const meritFixture = require('./fixtures/xushao-merits-20261205.json');
const nativeSeat = require('./fixtures/shixi-native-20261213.json').methods;
const seatMethods = Object.fromEntries(['managerGetSeat','managerSelf','managerOver','containerSeat','toolbarOrReplay']
  .map(key=>[key,nativeSeat[key].source]));
const start = source.indexOf('  function D() {'), end = source.indexOf('    ];', start);
const strings = vm.runInNewContext(source.slice(source.indexOf('[', start), end + 5));
const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/', standard = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const decode = text => Buffer.from([...text].map(c => alphabet.includes(c) ? standard[alphabet.indexOf(c)] : c).join(''), 'base64').toString('utf8');
const template = strings.filter(text => text.length > 3000).map(decode).find(text => text.includes('id="wallpaperContainer"'));
const layout = source.slice(source.indexOf('  const settingsLayout = (() => {'), source.indexOf('  // 仅拥有秒杀区域'));
assert(!/\bxuShaoAssist\.|xcXuShaoToggle|xcXuShaoControl/.test(source));
assert(source.includes('builtinPlugins.start();\n    builtinPlugins.mount(') && source.includes('builtinPlugins.dispose();'));
const hostCode = source.slice(source.indexOf('  function createBuiltinPluginHost('),source.indexOf('  // BEGIN GENERATED MODULE: auto-claims-client'));
const manifest = require('../release-files.json');
for (const file of ['src/adapters/xushao-client.js', 'src/features/xushao-assist.js']) assert(manifest.files.some(row => row.source === 'electron-next/' + file));
// Execute the real decoded-config publication and host wiring, including late XC availability.
const publishStart = source.indexOf('(Object[l(177)](w, {');
const publishEnd = source.indexOf('              }),', publishStart);
assert(publishStart > 0 && publishEnd > publishStart);
const publication = source.slice(publishStart + 1, publishEnd + '              })'.length);
const scope = { Object, l: id => id === 177 ? 'assign' : '', w: {},
  buildTenYearVoiceTargets: require('../src/adapters/ten-year-voice-targets'),
  c: { 'cha_spellextend.sgs': { XSPJ: meritFixture.entries } }, window: {}, document: {}, localStorage: {}, laya: {}, Laya: {},
  createXuShaoAssist: options => options, createXuShaoClient: options => options };
for (const name of ['L$1','D$1','x$1','M$1','I$1','A$1','h$1','p','j$1','U$1','S$1','b$1','Z$1','N$1','H$1','K','J$1','O','V$1']) scope[name] = {};
scope.M$1 = Object.fromEntries(Object.entries(meritFixture.names).map(([id, name]) => [id, { name }]));
vm.createContext(scope);
const hostStart = source.indexOf('  const builtinPlugins = (() => {');
const hostEnd = source.indexOf('  // BEGIN GENERATED MODULE: xushao-client', hostStart);
assert(hostStart > 0 && hostEnd > hostStart);
Object.assign(scope,{ XIAOCHAO_VERSION:'test', createSelectionRatings(){}, createAutoClaims(){}, autoTasks:{},
  createBuiltinPluginHost: specs => specs.find(s=>s.id==='xushao-assist'), createExternalPlugins: ({host})=>host });
vm.runInContext(source.slice(hostStart, hostEnd) + ';globalThis.wiring=builtinPlugins.create().client;', scope);
assert.notEqual(scope.wiring,vm.runInContext('builtinPlugins.create().client',scope));
assert.equal(scope.wiring.getPage(), scope.window);
assert.equal(scope.wiring.getMerits(), undefined);
vm.runInContext(publication, scope); scope.window.XC = { initMap: scope.w };
assert.equal(scope.wiring.getMerits(), meritFixture.entries);
assert.equal(scope.wiring.getSpellName(7017), '宴戏');
scope.c['cha_spellextend.sgs'] = { XSPJ: [] }; vm.runInContext(publication, scope);
assert.equal(scope.wiring.getMerits(), scope.c['cha_spellextend.sgs'].XSPJ);
delete scope.c['cha_spellextend.sgs']; vm.runInContext(publication, scope);
assert.equal(scope.wiring.getMerits(), undefined);
function browserTest() {
  let count = 0;
  const check = (name, fn) => { fn(); count++; results.push(name); };
  const assert = (value, message) => { if (!value) throw Error(message || 'assertion failed'); };
  const equal = (a, b) => assert(JSON.stringify(a) === JSON.stringify(b), JSON.stringify([a, b]));
  const results = [], sends = [], logs = [], intervals = new Map(), timeouts = new Map(), callbacks = [];
  let now = 0, nextId = 0, board = null, scene = {}, operation = true;
  Date.now = () => now;
  const clock = { innerWidth: window.innerWidth, innerHeight: window.innerHeight,
    setTimeout(fn, ms) { const id = ++nextId; timeouts.set(id, { fn, at: now + ms }); callbacks.push(fn); return id; },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(fn, ms) { const id = ++nextId; intervals.set(id, { fn, ms, at: now + ms }); return id; },
    clearInterval(id) { intervals.delete(id); } };
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const tasks = [...timeouts].map(([id, task]) => ({ id, task, kind: 'timeout' }))
        .concat([...intervals].map(([id, task]) => ({ id, task, kind: 'interval' }))).filter(entry => entry.task.at <= end)
        .sort((a, b) => a.task.at - b.task.at || a.id - b.id);
      if (!tasks.length) break;
      const { id, task, kind } = tasks[0]; now = task.at;
      if (kind === 'timeout') timeouts.delete(id); else task.at += task.ms;
      task.fn();
    }
    now = end;
  }
  const entries = [...new Map(fixture.entries.concat(meritFixture.entries).map(row => [row.id, row])).values()];
  let liveMerits = null, spellNames = {};
  const AW = { I: () => ({ GetGameSpellsExtendsVoByIdDif: () => ({ Str: fixture.background }),
    GetPingJianDataById: id => entries.find(row => row.id === id),
    GetPingJianDatas: () => ({ breakForEach(fn) { for (const row of entries) if (fn(0, row)) break; } }) }) };
  // Use the current OL grid and selection methods with the archived UI and intercepted send.
  const nativeSource = [fixture.random, fixture.match, fixture.result, fixture.board,
    'const de=lr,JH=AW,mPt=Xmt,mt=le,Kci=y1t,Q_i=V2t',
    'return class extends Zds {reportShiLunProcess(){}' + Object.values(fixture.grid).join('\n') + '}'].join(';');
  const context = { SelfSeatIndex: 0, IsViewer: false, CanOperationInGame: () => operation, IsViewerOrReplay: () => false };
  const nativeTweens = [], nativeTimers = [];
  class EggNode {
    constructor() { this.alpha = 1; this.visible = true; }
    pos(x, y) { this.x = x; this.y = y; }
    InitEffect() { this.alpha = 1; }
    playEffect() {}
  }
  const nativeLaya = { Tween: { to(node, pos, ms, ease, done) { nativeTweens.push(done); } },
    Handler: { create(owner, fn, args) { return () => fn.apply(owner, args); } },
    timer: { once(ms, owner, fn) { nativeTimers.push(() => fn.call(owner)); } } };
  const Native = Function('l_s', 'AW', 'V2t', 'Xmt', 'y1t', 'console', 'gO', 'E$t', 'mNt', 'Laya', nativeSource)(class {}, AW, context,
    { SHILUN: 3911 }, { SendRoleSpellOptRep: (...args) => sends.push(args) }, { log() {} }, EggNode, EggNode, { GetRes: name => name }, nativeLaya);
  const Cell = Function('$jt', 'Laya', fixture.cell + ';return P3t;')(class {}, { Event: { STOPPED: 'stopped' } });
  function cell(index) {
    const ui = Object.create(Cell.prototype);
    Object.assign(ui, { idx: index, width: 40, height: 40, selectBg: {}, textField: {}, topTxt: { visible: true }, hideTex: { visible: false, alpha: 1 },
      plays: 0, playInEff() { this.plays++; }, playGrayEff() { this.grayPlays = (this.grayPlays || 0) + 1; }, playSelectInEff() {}, playMulSlcEff() {}, InitSkin(name) { this.skin = name; } });
    ui.UpdateUI(5); return ui;
  }
  function makeBoard() {
    const w = Object.create(Native.prototype);
    Object.assign(w, { row: 6, seat: { IsSelf: true, Index: 0 }, currentSkill: { ID: 3911 }, Skill: { ID: 3911 },
      inited: true, visible: true, parent: {}, width: 795, height: 420, confirm_btn: { visible: true, enabled: true },
      firstIds: [], selectIds: [], preSelectIds: [], matchedIds: [], matchedDatas: [], helpDatas: [], helpIds: [],
      hideIds: [], preHideIds: [], hasThroughIdxs: [], items: [], updateData: [],
      contentSprite: { width: 795, height: 420, addChild() {} }, playSound() {},
      updateItemUI() {}, updateSkillList() {}, localToGlobal(point) { return { x: point.x + 40, y: point.y + 60 }; } });
    w.initDatas(123, [2, 0, 4, 190, 0, 5, 23, 497, 0, 0]);
    w.items = Array.from({ length: 36 }, (_, index) => cell(index));
    w.items[0].UpdateUI(4); return w;
  }
  const manager = { WindowInstanceDict: { get: () => board } };
  let facade=context, engineContext, pageContext;
  const laya = { get gamescene() { return scene; }, class: name => ({ WindowManager: manager, GameContext: facade })[name], win: () => board };
  const client = createClient({ getLaya: () => laya, getPage: () => ({GameContext:pageContext}),
    getEngine: () => ({ Browser:{window:{GameContext:engineContext}}, Point: class { constructor(x, y) { this.x = x; this.y = y; } }, stage: { width: 1000, height: 700 } }), document,
    getMerits: () => liveMerits, getSpellName: id => spellNames[id] });
  const saved = new Map(), storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) };
  const dragListeners = new Set();
  clock.addEventListener = (type, fn, options) => { dragListeners.add(fn); window.addEventListener(type, fn, options); };
  clock.removeEventListener = (type, fn, options) => { dragListeners.delete(fn); window.removeEventListener(type, fn, options); };
  let list = document.createElement('div'), instance, changes = 0, diagnostics = true;
  list.id = 'xcPluginList'; document.body.appendChild(list);
  const host = createBuiltinPluginHost([{ id:'xushao-assist',controlId:'xcPlugin-xushao-assist',name:'许劭辅助',
    create(notify) {
      return instance = createFeature({ window:clock, document, storage, client, isDebug:()=>diagnostics, log:message=>logs.push(message),
        onStateChange(){changes++;notify();} });
    } }], (id,error)=>{throw error;});
  const startPlugin = () => { host.start(); host.mount(list); };
  const toggle = () => document.getElementById('xcPlugin-xushao-assistToggle');
  const panel = () => document.getElementById('xcXuShaoCombinations');
  const handle = () => document.getElementById('xcXuShaoDragHandle');
  const setToggle = enabled => { toggle().checked = enabled; toggle().dispatchEvent(new Event('change', { bubbles: true })); };
  function pointer(target, type, x, y, id = 1, button = 0) { target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, button, bubbles: true, cancelable: true })); }
  settingsLayout.mount(); board = makeBoard(); startPlugin();
  const originalSelection = board.selectIds;
  for (const method of ['onItemDragStart','onItemMouseIn','onItemDragEnd','checkSelectIds']) board[method] = () => { throw Error('native mutation attempted'); };
  check('default off has no polling or UI', () => { assert(!toggle().checked); equal(intervals.size, 0); assert(!panel()); });
  check('single plugin switch and idempotent start', () => {
    const original = instance; startPlugin();
    assert(instance === original && instance.status()==='disabled' && !instance.isEnabled());
    equal(list.querySelectorAll('article').length, 1); assert(list.contains(toggle()));
  });
  check('incompatible adapter rejected even when disabled', () => {
    const broken = createFeature({window:clock,document,storage,client:{...client,clearEggs:null}});
    let error;
    try { broken.start(); } catch (e) { error=e; }
    broken.dispose(); assert(error?.message.includes('clearEggs')); equal(intervals.size,0);
  });
  check('failed enable leaves no polling or panel', () => {
    const write=storage.setItem; storage.setItem=()=>{throw Error('quota');};
    setToggle(true); storage.setItem=write;
    assert(!toggle().checked && !panel() && logs.pop().includes('quota')); equal(intervals.size,0);
    assert(list.textContent.includes('已保留原设置'));
  });
  check('waiting in lobby is running without repeated notifications', () => {
    const current = board; board = null; setToggle(true);
    const before=changes; startPlugin(); instance.setEnabled(true); advance(800);
    equal(changes,before); equal(intervals.size,1); assert(!panel() && instance.status()==='running');
    board=current; advance(200); assert(panel()); setToggle(false);
  });
  setToggle(true);
  check('enabling displays all horizontal and vertical hints without a dialog', () => {
    assert(panel().textContent.includes('乱击') && panel().textContent.includes('散谣'));
    assert(panel().textContent.includes('横向：1行1列 → 1行5列') && panel().textContent.includes('纵向：1行6列 → 4行6列'));
    assert(!document.getElementById('xcXuShaoSettings')); assert(!instance.openSettings); assert(!instance.getOptions().autoConnect && !timeouts.size);
  });
  check('long-running hints never call native selection or submission', () => { advance(30000); equal(sends.length, 0); assert(board.selectIds === originalSelection); equal(timeouts.size, 0); });
  check('different merits use distinct colors consistently across their cells and legend', () => {
    const rows = client.combinations(client.read()); equal(rows.map(row => row.arcId), [190, 497]);
    assert(rows[0].color !== rows[1].color);
    for (const row of rows) for (const index of row.indices) {
      equal(board.items[index].type, index === 0 ? 4 : 5); equal(board.items[index].topTxt.color, row.color);
      equal(board.items[index].labelColors, Array(5).fill(row.color).join(','));
    }
    const words = panel().querySelectorAll('strong');
    for (const [i, row] of rows.entries()) { const probe = document.createElement('span'); probe.style.color = row.color;
      equal(words[i].style.color, probe.style.color); equal(words[i].nextElementSibling.style.color, probe.style.color); }
    equal(board.items[6].type, 5);
    const plays = board.items[2].plays; advance(600); equal(board.items[2].plays, plays);
  });
  check('native refresh is followed by hint repaint without overwriting selection', () => {
    board.items[0].UpdateUI(5); board.items[2].UpdateUI(5); board.selectIds = [1]; board.items[1].UpdateUI(2); advance(200);
    equal(board.items[0].type, 5); board.items[0].UpdateUI(4);
    equal(board.items[2].type, 5); equal(board.items[1].type, 2); equal(board.items[1].topTxt.color, '#8B701D');
    board.selectIds = []; board.items[1].UpdateUI(5); advance(200); equal(board.items[1].type, 5);
  });
  check('native completed state takes priority over hint blue', () => {
    board.matchedIds = [2]; board.items[2].UpdateUI(1); advance(200);
    equal(board.items[2].type, 1); equal(board.items[2].topTxt.color, '#8B701D');
    board.matchedIds = []; board.items[2].UpdateUI(5); advance(200); equal(board.items[2].type, 5);
  });
  check('native selection remains intact while hints refresh', () => { board.selectIds.push(1); board.items[1].UpdateUI(2); advance(400); equal(board.selectIds, [1]); equal(sends.length, 0); });
  let initial;
  check('dragging header moves and saves hint panel', () => {
    initial = panel().getBoundingClientRect(); pointer(handle(), 'pointerdown', initial.left + 20, initial.top + 10);
    pointer(handle(), 'pointermove', initial.left + 140, initial.top + 90);
    equal(parseFloat(panel().style.left), initial.left + 120); equal(parseFloat(panel().style.top), initial.top + 80);
    pointer(window, 'pointerup', initial.left + 140, initial.top + 90);
    equal(dragListeners.size, 0); assert(instance.getOptions().position); assert(JSON.parse(saved.get('xcXuShaoAssist')).position);
  });
  check('refreshing results keeps moved position and header identity', () => {
    const pos = [panel().style.left, panel().style.top], old = handle(); board.matchedIds = [0]; advance(400);
    equal([panel().style.left, panel().style.top], pos); assert(handle() === old); assert(!panel().textContent.includes('乱击')); assert(panel().textContent.includes('散谣'));
  });
  check('text body does not start a drag', () => {
    const pos = panel().style.left; pointer(panel().lastChild, 'pointerdown', 10, 10); pointer(window, 'pointermove', 90, 90); pointer(window, 'pointerup', 90, 90);
    equal(panel().style.left, pos); equal(dragListeners.size, 0);
  });
  check('drag is clamped to the viewport and pointer cancellation removes listeners', () => {
    pointer(handle(), 'pointerdown', 100, 100); pointer(window, 'pointermove', -5000, -5000); pointer(window, 'pointercancel', -5000, -5000);
    equal(panel().style.left, '8px'); equal(panel().style.top, '8px'); equal(dragListeners.size, 0);
  });
  check('right-click does not start dragging', () => { pointer(handle(), 'pointerdown', 100, 100, 1, 2); equal(dragListeners.size, 0); });
  check('turning off during drag removes DOM, polling and listeners', () => {
    pointer(handle(), 'pointerdown', 20, 20); const oldMove = [...dragListeners][0]; setToggle(false);
    assert(!panel()); equal(intervals.size, 0); equal(dragListeners.size, 0);
    oldMove(new PointerEvent('pointermove', { clientX: 900, clientY: 500, pointerId: 1 })); assert(!panel());
  });
  check('saved position is restored when re-enabled', () => { setToggle(true); equal(panel().style.left, '8px'); equal(panel().style.top, '8px'); });
  check('native hidden and help states display without mutating board', () => {
    board.hideIds = [5]; board.helpIds = [5]; board.items[5].UpdateUI(3); board.items[5].Hide = true;
    advance(200); assert(panel().textContent.includes('含遮挡格') && panel().textContent.includes('已获帮助'));
    equal(board.hideIds, [5]); equal(board.helpIds, [5]);
    equal(board.items[5].type, 3); equal(board.items[5].skin, 'pingjian_item_bg_help');
    equal(board.items[5].topTxt.color, client.combinations(client.read()).find(row => row.arcId === 497).color); equal(board.items[5].topTxt.visible, true);
  });
  check('disabling restores native help and normal colors but preserves native first highlight', () => {
    const ui = board.items[5]; setToggle(false); equal(ui.topTxt.color, '#5D5B60'); equal(ui.type, 3);
    equal(board.items[2].type, 5); equal(board.items[1].type, 2);
    equal(board.items[0].type, 4); equal(ui.topTxt.visible, false); setToggle(true);
  });
  check('overwritten words disappear and stop highlighting', () => {
    board.gridSkillIdsArr[11] = [102]; advance(200); assert(panel().textContent.includes('（0）'));
    equal(board.items[11].type, 5); equal(board.items[5].topTxt.color, '#5D5B60');
  });
  check('diagonal words are never displayed', () => {
    board = makeBoard(); board.WordsStr.fill('囧'); board.gridSkillIdsArr = Array.from({length:36},()=>[]);
    for (const [i, text] of [...'街亭之殇'].entries()) { board.WordsStr[i * 7] = text; board.gridSkillIdsArr[i * 7] = [236]; }
    advance(200); equal(client.combinations(client.read()).length, 0);
  });
  check('closing board during drag removes owned listeners and panel', () => {
    pointer(handle(), 'pointerdown', 20, 20); board.parent = null; advance(200); assert(!panel()); equal(dragListeners.size, 0);
  });
  check('new scene re-reads current window and ignores detached header events', () => {
    board = makeBoard(); advance(200); const old = handle(); scene = {}; board = makeBoard(); advance(200);
    pointer(old, 'pointerdown', 20, 20); equal(dragListeners.size, 0); assert(panel());
  });
  check('externally removed hint panel rebuilds and releases active drag listeners', () => {
    const old = panel(); pointer(handle(), 'pointerdown', 20, 20); old.remove(); advance(200);
    assert(panel() && panel() !== old); equal(dragListeners.size, 0);
  });
  check('viewer and help windows do not display hints', () => {
    context.IsViewer = true; advance(200); assert(!panel()); context.IsViewer = false;
    board.seat.IsSelf = false; advance(200); assert(!panel()); board.seat.IsSelf = true; advance(200); assert(panel());
  });
  check('match observers, replays and malformed boards are excluded', () => {
    context.IsMatchOB=true; advance(200); assert(!panel()); context.IsMatchOB=false;
    context.IsViewerOrReplay=()=>true; advance(200); assert(!panel()); context.IsViewerOrReplay=()=>false;
    for (const patch of [{visible:false},{inited:false},{destroyed:true},{Skill:{ID:3912}},{WordsStr:[]},
      {gridSkillIdsArr:[]},{gridSkillIdsArr:Array(36).fill(0)},{gridSkillIdsArr:Array(36)}]) {
      board=Object.assign(makeBoard(),patch); advance(200); assert(!panel());
    }
    board=makeBoard(); advance(200); assert(panel());
  });
  check('rebuild replaces control without allowing old checkbox to act', () => {
    const old = toggle(), hint=panel(), position=hint.style.left;
    const replacement=list.cloneNode(false); list.replaceWith(replacement); list=replacement; host.mount(list);
    assert(hint===panel() && panel().style.left===position);
    old.checked = false; old.dispatchEvent(new Event('change', { bubbles: true })); assert(instance.getOptions().enabled);
    equal(list.querySelectorAll('article').length, 1);
  });
  check('dispose makes old poll callbacks inert across restart', () => {
    pointer(handle(), "pointerdown", 20, 20);
    const oldPoll = [...intervals.values()][0].fn; host.dispose(); startPlugin(); const oldPanel = panel(); oldPoll(); assert(panel() === oldPanel);
    host.dispose(); equal(intervals.size, 0); equal(dragListeners.size, 0); assert(!panel());
  });
  check('legacy auto preference can only enable read-only hints', () => {
    saved.set('xcXuShaoAssist', JSON.stringify({ enabled: true, mode: 'auto', delay: 1 })); startPlugin(); advance(30000);
    assert(panel()); equal(sends.length, 0); equal(timeouts.size, 0); equal(instance.getOptions(), { enabled: true, position: null, autoConnect: false, minSeconds: 1, maxSeconds: 3, randomLastSecond: false, hideEggs: true });
    setToggle(false); equal(JSON.parse(saved.get('xcXuShaoAssist')), instance.getOptions()); host.dispose();
  });
  board = makeBoard(); board.updateItemUI = Native.prototype.updateItemUI;
  startPlugin(); setToggle(true);
  check('interference branch does not create nodes, Tween or delayed callbacks', () => {
    board.hideIds = [5]; board.updateItemUI();
    equal(board.eggHideSps[5], null); equal(board.eggHideEffs[5], null);
    equal(board.items[5].hideTex.alpha, 0); equal(board.items[5].topTxt.visible, true);
    equal(board.hideIds, [5]); equal(nativeTweens.length, 0); equal(nativeTimers.length, 0); equal(sends.length, 0);
  });
  check('late egg callbacks and direct animation entries cannot enqueue new work', () => {
    const effect = new EggNode(); board.eggHideEffs[5] = effect;
    board.playEggEff(5, effect); board.onEggEffStoped(5, effect);
    equal(effect.alpha, 0); equal(nativeTweens.length, 0); equal(nativeTimers.length, 0);
    equal(board.items[5].topTxt.visible, true);
  });
  check('repeated help and interference updates do not restart cell entrance animations', () => {
    board.helpIds = [11]; const cell = board.items[11], normal = board.items[2];
    const entrance = normal.plays, gray = cell.grayPlays || 0;
    for (let i = 0; i < 100; i++) { board.updateItemUI(); advance(200); }
    equal(normal.plays, entrance); equal(normal.type, 5); equal(normal.topTxt.color, '#60C5FF');
    equal(cell.type, 3); equal(cell.grayPlays || 0, gray); equal(cell.topTxt.color, client.combinations(client.read()).find(row => row.arcId === 497).color);
    equal(nativeTweens.length, 0); equal(nativeTimers.length, 0);
  });
  check('help flights are blocked while real completed-skill animation remains native', () => {
    const original = board.playMultiGridEff; setToggle(false);
    let completed = 0; board.playMultiGridEff = () => { completed++; return 73; }; setToggle(true);
    board.helpDatas = [{ SpellId: 236 }]; board.matchedDatas = [];
    board.playMultiGridEff(236); equal(completed, 0);
    board.matchedDatas = [{ SpellId: 236 }]; equal(board.playMultiGridEff(236), 73); equal(completed, 1);
    setToggle(false); board.playMultiGridEff = original; setToggle(true);
  });
  check('selection and completed states still update immediately under the effect gates', () => {
    board.selectIds = [11]; board.updateItemUI(); equal(board.items[11].type, 2);
    board.selectIds = []; board.matchedIds = [11]; board.updateItemUI(); equal(board.items[11].type, 1);
    assert(board.items[11].grayPlays > 0); equal(sends.length, 0);
    board.matchedIds = []; board.helpIds = []; board.updateItemUI();
  });
  check('disabling restores alpha, render cache and native window methods', () => {
    setToggle(false); equal(board.items[5].hideTex.alpha, 1); equal(board.eggHideEffs[5].alpha, 1);
    equal(board.preHideIds, []); assert(board.updateItemUI === Native.prototype.updateItemUI);
    assert(!Object.prototype.hasOwnProperty.call(board, 'playEggEff'));
  });
  check('uninstall preserves a later native wrapper and old callbacks remain native', () => {
    setToggle(true); const ours = board.onEggEffStoped;
    function later(...args) { return ours.apply(this, args); }
    board.onEggEffStoped = later; setToggle(false); assert(board.onEggEffStoped === later);
    board.eggHideSps[5] = new EggNode(); const effect = board.eggHideEffs[5];
    ours.call(board, 5, effect); equal(effect.alpha, 1); equal(nativeTimers.length, 1);
    while (nativeTimers.length) nativeTimers.shift()(); equal(board.eggHideSps[5].alpha, 1);
  });
  host.dispose();
  // Run the actual archived playGrayEff, including its native effect name.
  function helpBoard() {
    board = makeBoard(); board.updateItemUI = Native.prototype.updateItemUI;
    const ui = board.items[11], effect = { alpha: 1, plays: 0, offAll() {},
      InitEffect(path, name) { this.animation = name; }, playEffect() { this.plays++; } };
    ui.spEff = effect; ui.playGrayEff = Cell.prototype.playGrayEff;
    const frame = client.read(); client.hideEggs(frame);
    board.helpIds = [11]; board.updateItemUI();
    equal(ui.type, 3); equal(effect.plays, 0); equal(effect.alpha, 0);
    return { owner: board, ui, effect, frame };
  }
  check('closing assistance restores the skipped native help loop exactly once', () => {
    const { ui, effect } = helpBoard();
    client.clearEggs(); client.clearHighlights();
    equal(effect.animation, 'gezi_hui_loop'); equal(effect.plays, 1); equal(effect.alpha, 1);
    equal(ui.type, 3); equal(ui.topTxt.color, '#5D5B60');
    client.clearEggs(); ui.UpdateUI(3); equal(effect.plays, 1);
  });
  check('restoring help uses and retains a later installed wrapper', () => {
    const { ui, effect } = helpBoard(); const ours = ui.playGrayEff; let laterCalls = 0;
    const later = function (...args) { laterCalls++; return ours.apply(this, args); };
    ui.playGrayEff = later; client.clearEggs(); client.clearHighlights();
    assert(ui.playGrayEff === later); equal(laterCalls, 1); equal(effect.animation, 'gezi_hui_loop');
  });
  check('cleanup does not replace selected or completed animations with help', () => {
    for (const type of [2, 1]) {
      const { ui, effect } = helpBoard();
      board[type === 2 ? 'selectIds' : 'matchedIds'] = [11]; board.updateItemUI();
      const plays = effect.plays; client.clearEggs(); client.clearHighlights();
      equal(ui.type, type); equal(effect.plays, plays); equal(effect.alpha, 1);
    }
  });
  check('cleanup skips detached, destroyed, replaced cells and changed board generations', () => {
    for (const reason of ['window', 'scene', 'words', 'detached', 'destroyed', 'cell', 'effect']) {
      const { ui, effect } = helpBoard();
      if (reason === 'window') board = makeBoard();
      if (reason === 'scene') scene = {};
      if (reason === 'words') board.WordsStr = board.WordsStr.slice();
      if (reason === 'detached') board.parent = null;
      if (reason === 'destroyed') ui.destroyed = true;
      if (reason === 'cell') board.items[11] = cell(11);
      if (reason === 'effect') ui.spEff = { ...effect };
      client.clearEggs(); client.clearHighlights(); equal(effect.plays, 0);
    }
  });
  check('enabling on existing native help loops only restores alpha without replaying', () => {
    board = makeBoard(); board.updateItemUI = Native.prototype.updateItemUI;
    board.helpIds = [11]; board.updateItemUI();
    const ui = board.items[11], effect = ui.spEff = { alpha: 0.7 };
    const plays = ui.grayPlays; client.hideEggs(client.read()); equal(effect.alpha, 0);
    client.clearEggs(); equal(effect.alpha, 0.7); equal(ui.grayPlays, plays);
  });
  function colorBoard() {
    board = makeBoard(); board.updateItemUI = Native.prototype.updateItemUI;
    const frame = client.read(), rows = client.combinations(frame);
    client.hideEggs(frame); client.highlight(frame, rows);
    return { frame, rows };
  }
  check('remaining merit keeps its color through completion, toggles and candidate return', () => {
    const { rows } = colorBoard(), color = rows[1].color;
    board.matchedIds = [0]; board.updateItemUI();
    equal(client.combinations(client.read()).length, 1); equal(board.items[11].topTxt.color, color);
    client.clearEggs(); client.clearHighlights();
    let frame = client.read(); client.hideEggs(frame); client.highlight(frame, client.combinations(frame));
    equal(board.items[11].topTxt.color, color);
    board.matchedIds = []; board.updateItemUI();
    equal(client.combinations(client.read()).map(row => row.color), rows.map(row => row.color));
    client.clearEggs(); client.clearHighlights();
  });
  check('changing applied colors never records an old helper color as the native snapshot', () => {
    const { frame, rows } = colorBoard(); const ui = board.items[11];
    for (const color of ['#258A61', '#E47735', '#7860C7']) {
      client.highlight(frame, rows.map(row => ({ ...row, color })));
      equal(ui.topTxt.color, color);
    }
    client.clearEggs(); client.clearHighlights();
    equal(ui.topTxt.color, '#665973'); equal(ui.labelColors, Array(5).fill('#665973').join(','));
    equal(board.items[0].topTxt.color, '#60C5FF');
  });
  check('multi-color repaint survives native updates without animation restarts and preserves gold', () => {
    const { rows } = colorBoard(); const ui = board.items[11], plays = ui.plays;
    for (let i = 0; i < 100; i++) board.updateItemUI();
    equal(ui.plays, plays); equal(ui.topTxt.color, rows[1].color);
    board.selectIds = [11]; board.updateItemUI(); equal(ui.topTxt.color, '#8B701D');
    board.selectIds = []; board.matchedIds = [11]; board.updateItemUI(); equal(ui.topTxt.color, '#8B701D');
    client.clearEggs(); client.clearHighlights(); equal(ui.topTxt.color, '#8B701D');
  });
  check('releasing colors preserves a later independent color owner', () => {
    colorBoard(); const ui = board.items[11]; ui.topTxt.color = '#123456'; ui.labelColors = 'external-colors';
    client.clearEggs(); client.clearHighlights(); equal(ui.topTxt.color, '#123456'); equal(ui.labelColors, 'external-colors');
  });
  check('a reused window resets merit assignments when its word generation changes', () => {
    const { rows } = colorBoard(); client.clearEggs(); client.clearHighlights();
    board.WordsStr = board.WordsStr.slice(); board.matchedIds = [0];
    const next = client.combinations(client.read()); equal(next.length, 1); equal(next[0].color, rows[0].color);
    assert(next[0].color !== rows[1].color);
  });
  check('egg text hiding is native while off, revealed on enabling, and restored on closing', () => {
    board = makeBoard(); const ui = board.items[5]; board.hideIds = [5]; ui.Hide = true;
    equal(ui.topTxt.visible, false); assert(!Object.hasOwn(ui, 'Hide'));
    client.hideEggs(client.read()); equal(ui.topTxt.visible, true); equal(ui.textField.visible, false);
    ui.Hide = true; equal(ui.topTxt.visible, true); equal(board.hideIds, [5]);
    client.clearEggs(); equal(ui.topTxt.visible, false); assert(!Object.hasOwn(ui, 'Hide'));
    ui.Hide = false; ui.Hide = true; equal(ui.topTxt.visible, false);
  });
  check('native egg timer queued before enabling cannot hide text after taking over', () => {
    board = makeBoard(); board.hideIds = [5]; const ui = board.items[5], effect = new EggNode();
    board.eggHideSps[5] = new EggNode(); board.eggHideEffs[5] = effect;
    board.onEggEffStoped(5, effect); equal(nativeTimers.length, 1);
    client.hideEggs(client.read()); nativeTimers.shift()();
    equal(ui.topTxt.visible, true); equal(ui.textField.visible, false); equal(board.eggHideSps[5].alpha, 0);
    client.clearEggs(); equal(ui.topTxt.visible, false);
  });
  check('egg cleanup preserves completed visibility and a cleared interference result', () => {
    for (const reason of ['matched', 'cleared']) {
      board = makeBoard(); board.updateItemUI = Native.prototype.updateItemUI; board.hideIds = [5];
      client.hideEggs(client.read()); const ui = board.items[5];
      if (reason === 'matched') board.matchedIds = [5]; else board.hideIds = [];
      board.updateItemUI(); client.clearEggs(); client.clearHighlights(); equal(ui.topTxt.visible, true);
    }
  });
  check('egg Hide accessor cleanup preserves later wrappers and leaves them native while off', () => {
    board = makeBoard(); board.hideIds = [5]; client.hideEggs(client.read()); const ui = board.items[5];
    const ours = Object.getOwnPropertyDescriptor(ui, 'Hide').set; let calls = 0;
    const later = function (value) { calls++; ours.call(this, value); };
    Object.defineProperty(ui, 'Hide', { configurable: true, set: later });
    client.clearEggs(); assert(Object.getOwnPropertyDescriptor(ui, 'Hide').set === later);
    equal(ui.topTxt.visible, false); ui.Hide = true; equal(ui.topTxt.visible, false); equal(calls, 2);
  });
  check('stale egg setters cannot reveal text in a new board generation or replacement cell', () => {
    board = makeBoard(); board.hideIds = [5]; client.hideEggs(client.read()); const ui = board.items[5];
    board.WordsStr = board.WordsStr.slice(); ui.Hide = true; equal(ui.topTxt.visible, false);
    client.clearEggs();
    board = makeBoard(); board.hideIds = [5]; client.hideEggs(client.read()); const old = board.items[5];
    board.items[5] = cell(5); old.Hide = true; equal(old.topTxt.visible, false);
    client.clearEggs(); equal(board.items[5].topTxt.visible, true);
  });
  function meritBoard(row, vertical = false) {
    const result = makeBoard();
    result.firstIds = [];
    result.initDatas(123, [1, 0, (row.name.length - 1) * (vertical ? 6 : 1), row.id, 0, 0]);
    result.items = Array.from({ length: 36 }, (_, index) => cell(index));
    result.items[0].UpdateUI(4);
    return result;
  }
  check('fallback recognizes every current official merit in native horizontal and vertical boards', () => {
    for (const row of meritFixture.entries) for (const vertical of [false, true]) {
      board = meritBoard(row, vertical);
      const rows = client.combinations(client.read());
      equal(rows.map(item => [item.arcId, item.text, item.spell, item.name, item.direction]),
        [[row.id, row.name, row.spell, meritFixture.names[row.spell], vertical ? '纵向' : '横向']]);
    }
  });
  check('live official table recognizes all current merits and honors current spell names', () => {
    liveMerits = meritFixture.entries; spellNames = meritFixture.names;
    for (const row of meritFixture.entries) {
      board = meritBoard(row);
      equal(client.combinations(client.read()).map(item => [item.arcId, item.name]), [[row.id, spellNames[row.spell]]]);
    }
  });
  check('live table removals release obsolete hints and their colors', () => {
    liveMerits = null; board = makeBoard();
    client.highlight(client.read(), client.combinations(client.read()));
    assert(board.items[5].topTxt.color !== '#665973');
    liveMerits = meritFixture.entries;
    const rows = client.combinations(client.read()); equal(rows.map(row => row.arcId), [190]);
    client.highlight(client.read(), rows); equal(board.items[5].topTxt.color, '#665973');
  });
  const future = { id: 900001, name: '未来战功', spell: 950001 };
  entries.push(future);
  check('late official data adds a previously unknown merit without recreating the adapter', () => {
    liveMerits = null; board = meritBoard(future); equal(client.combinations(client.read()).length, 0);
    liveMerits = [future];
    equal(client.combinations(client.read()).map(row => [row.arcId, row.name]), [[future.id, '技能' + future.spell]]);
    spellNames = { [future.spell]: '未来技能' };
    equal(client.combinations(client.read())[0].name, '未来技能');
  });
  check('live reload and empty tables are authoritative without stale fallback matches', () => {
    liveMerits = []; equal(client.combinations(client.read()).length, 0);
    liveMerits = [{ ...future, name: '替换战功' }]; equal(client.combinations(client.read()).length, 0);
    liveMerits = [future]; equal(client.combinations(client.read()).length, 1);
    liveMerits = [null, {}, { id: -1, name: '未来战功', spell: future.spell }]; equal(client.combinations(client.read()).length, 0);
  });
  check('future merits keep matching rules, completed exclusions and read-only behavior', () => {
    liveMerits = [future]; board = meritBoard(future);
    board.WordsStr[0] = '来'; board.WordsStr[1] = '未'; equal(client.combinations(client.read()).length, 1);
    board.matchedIds = [0]; equal(client.combinations(client.read()).length, 0);
    board.matchedIds = []; board.gridSkillIdsArr[0] = [1]; equal(client.combinations(client.read()).length, 0);
    equal(sends.length, 0);
  });
  check('polling refreshes future hint text and colors and clears them when the table is removed', () => {
    board = meritBoard(future); liveMerits = [future]; startPlugin(); setToggle(true); advance(200);
    assert(panel().textContent.includes('未来技能') && panel().textContent.includes('未来战功'));
    equal(board.items[0].topTxt.color, client.combinations(client.read())[0].color);
    liveMerits = []; advance(200); assert(panel().textContent.includes('当前没有可连线组合'));
    equal(board.items[0].topTxt.color, '#60C5FF'); equal(sends.length, 0);
    host.dispose(); liveMerits = null; spellNames = {};
  });
  board = makeBoard();
  check('failed storage write still permits disabling and cleanup', () => {
    startPlugin(); setToggle(true); storage.setItem = () => { throw Error('disk full'); }; setToggle(false);
    assert(!panel()); assert(!toggle().checked); equal(intervals.size, 0);
    assert(list.textContent.includes('重载后可能重新启用') && logs.pop().includes('disk full')); equal(sends.length,0); host.dispose();
  });
  // Exercise the public card, original board methods and intercepted native send together.
  const get = id => document.getElementById('xcXuShao'+id);
  const setSeconds = (min,max) => {
    get('Min').value=min;get('Max').value=max;
    get('Max').dispatchEvent(new Event('change',{bubbles:true}));
  };
  const pairs = [
    [[274,12],[1156,15]], [[682,32],[965,14]], [[1344,13],[1033,13]], [[435,2],[307,2]],
    [[1468,12],[1130,12]], [[682,31],[965,13]], [[1344,2],[1033,2]]
  ];
  const path = (id,start,step=1) => [start,start+(entries.find(row=>row.id===id).name.length-1)*step,id,0];
  const cross = (pair=pairs[0]) => pair.map(([id,start],i)=>path(id,start,i?6:1));
  function open(lines=[path(190,0)]) {
    board=makeBoard();board.firstIds=[];
    const params=[lines.length,...lines.flat(),0];
    board.initDatas(123,params);board.args=[null,{params}];
    board.items=Array.from({length:36},(_,i)=>cell(i));
    board.countdownTimer={countTween:{},RemainValue:10};
    scene={SelfSeatUi:{seat:board.seat}};
    sends.length=0;
    return board;
  }
  const storePreference=(k,v)=>saved.set(k,v);
  const oldRandom=Math.random;
  storage.setItem=storePreference;
  saved.set('xcXuShaoAssist',JSON.stringify({enabled:true,mode:'auto',delay:0}));
  liveMerits=meritFixture.entries;
  operation=true;open();startPlugin();
  check('A01 legacy mode stays read-only even with operation permission',()=>{
    assert(!get('AutoConnect').checked && get('HideEggs').checked);
    advance(3500);equal(sends.length,0);equal(timeouts.size,0);
    assert(board.checkSelectIds===Native.prototype.checkSelectIds);
  });
  check('A02 disabled game operations keep hints but never drag',()=>{
    operation=false;get('AutoConnect').click();advance(4000);
    assert(panel() && !sends.length && !timeouts.size);
    operation=true;
    const original=context.CanOperationInGame;
    delete context.CanOperationInGame;advance(3500);equal(sends.length,0);
    context.CanOperationInGame=original;
    for(const flag of ['IsAiControl','IsDead']){
      board.seat[flag]=true;advance(3500);equal(sends.length,0);board.seat[flag]=false;
    }
    for(const flag of ['isClosing','closeing','isTimerEnd','viewMode','hasPicked','countDownEnd']){
      board[flag]=true;advance(3500);equal(sends.length,0);board[flag]=false;
    }
    scene.SelfSeatUi.seat={IsSelf:true};advance(3500);equal(sends.length,0);
    scene.SelfSeatUi.seat=board.seat;
  });
  check('A06 invalid ranges roll back and the default wait uses one timer',()=>{
    setSeconds(5,1);equal(instance.getOptions().minSeconds,1);equal(instance.getOptions().maxSeconds,3);
    advance(200);equal(timeouts.size,1);
    const delay=[...timeouts.values()][0].at-now;assert(delay>=800 && delay<=3000);
    setSeconds(1,1);
  });
  function desktopBoard() {
    open();facade=engineContext=pageContext=undefined;
    const native=(...keys)=>Function('jri','return ({'+keys.map(k=>seatMethods[k]).join(',')+'})')({I:()=>({IsReplaying:false})});
    const seat=board.seat;
    scene.Manager=Object.assign(native('managerGetSeat','managerSelf','managerOver'),{seats:[seat],selfSeatIndex:0,isGameOver:false});
    scene.SceneName='TableGameScene';
    scene.SelfSeatUi.cardContainer=Object.assign(native('containerSeat'),{seat});
    scene.addGameToolBar=()=>{scene.gameToolbar={parent:scene};};
    native('toolbarOrReplay').addGameToolOrReplay.call(scene);
    Object.assign(board,{IsSelf:true,isTimerEnd:false,countDownEnd:false});
    const start=now;
    board.countdownTimer={countTween:{},seat,parent:board,visible:true,maxValue:15,get tweenPos(){return (now-start)/15000;}};
    return board;
  }
  check('desktop: no exported GameContext, native manager, seat and active timer agree',()=>{
    desktopBoard();advance(2000);
    assert(sends.length===1,'expected one desktop drag, got '+sends.length+' / '+panel()?.textContent);
    equal(sends,[[0,3911,[0,4]]]);
    facade=context;
  });
  check('desktop: active context denial takes priority over a valid timer',()=>{
    desktopBoard();facade=context;operation=false;
    advance(1900);assert(panel().textContent.includes('客户端暂不允许操作'));equal(sends.length,0);
    operation=true;context.IsPause=true;advance(1800);equal(sends.length,0);context.IsPause=false;
    facade=null;pageContext={CanOperationInGame(){return false;}};
    advance(1800);equal(sends.length,0);
    pageContext={CanOperationInGame(){throw Error('no operation');}};
    advance(1800);equal(sends.length,0);
    pageContext=null;facade=context;
  });
  check('desktop: page and engine access support an incomplete facade',()=>{
    for (const useEngine of [true,false]) {
      open();facade={};
      if(useEngine)engineContext=context;else pageContext=context;
      advance(1600);equal(sends,[[0,3911,[0,4]]]);
      engineContext=pageContext=undefined;
    }
    facade=context;
  });
  check('desktop: viewer, replay, mixed seats and inactive timers are never eligible',()=>{
    for (const invalidate of [
      ()=>scene.SelfSeatUi.viewer={},()=>scene.replayBar={},()=>scene.Manager.IsMatchOB=true,
      ()=>scene.Manager.isGameOver=true,()=>scene.Manager.seats[0]={},()=>scene.SelfSeatUi.cardContainer.seat={},
      ()=>board.IsSelf=false,()=>board.seat.IsAiControl=true,()=>board.hinderBtn={visible:true},
      ()=>board.countdownTimer.countTween=null,()=>board.countdownTimer.seat={},()=>board.countdownTimer.parent=null,
      ()=>Object.defineProperty(board.countdownTimer,'tweenPos',{value:.3}),
      ()=>scene.Manager.CanOperationInGame=()=>false,()=>board.confirm_btn.visible=false,
      ()=>scene.IsPause=true,()=>scene.Manager.GameIsPausing=true
    ]) {
      desktopBoard();invalidate();advance(2200);equal(sends.length,0);equal(timeouts.size,0);
    }
    facade=context;
  });
  check('desktop: freezing during a pending drag cancels it, then resumes after the timer advances',()=>{
    desktopBoard();advance(650);equal(timeouts.size,1);
    const timer=board.countdownTimer, before=timer.tweenPos;
    Object.defineProperty(timer,'tweenPos',{value:before,configurable:true});
    advance(2000);equal(sends.length,0);equal(timeouts.size,0);
    assert(panel().textContent.includes('倒计时未运行'));
    const after=now;
    Object.defineProperty(timer,'tweenPos',{get:()=>before+(now-after)/15000});
    advance(1600);equal(sends,[[0,3911,[0,4]]]);facade=context;
  });
  check('desktop: pause window cancels scheduled drag, closing it resumes once',()=>{
    desktopBoard();advance(650);equal(timeouts.size,1);
    const stale=callbacks[callbacks.length-1];
    manager.WindowInstanceDict.getStringKey=name=>name==='OfflineMatchPauseWindow'?{parent:{},visible:true}:null;
    advance(1800);stale();equal(sends.length,0);equal(timeouts.size,0);
    delete manager.WindowInstanceDict.getStringKey;advance(1800);equal(sends,[[0,3911,[0,4]]]);
    facade=context;
  });
  check('desktop: diagnosis distinguishes missing table, empty table and missing seat, once per state',()=>{
    desktopBoard();const start=logs.length;liveMerits=null;diagnostics=false;advance(500);
    equal(logs.length,start);diagnostics=true;advance(1100);
    assert(panel().textContent.includes('实时战功表未加载'));equal(logs.length,start+1);
    liveMerits=[];advance(900);assert(panel().textContent.includes('实时战功表为空'));
    liveMerits=meritFixture.entries;scene.Manager.seats=[];advance(1200);
    assert(panel().textContent.includes('无法确认本人座位'));equal(logs.length,start+3);
    assert(logs[start+2].includes('scene.Manager') && logs[start+2].includes('战功=62'));
    equal(sends.length,0);facade=context;
  });
  check('A01 A04 all 124 live routes send one exact pair through native methods',()=>{
    for(const row of liveMerits) for(const step of [1,6]){
      const line=path(row.id,0,step);open([line]);board.hideIds=[1];
      advance(1250);equal(sends,[[0,3911,line.slice(0,2)]]);
      board.changeData([1,0,line[1],row.id,row.spell,0,0]);advance(400);
      equal(sends.length,1);equal(timeouts.size,0);
    }
  });
  check('A01 no fallback, unordered letters or undeclared route is auto-played',()=>{
    open();liveMerits=null;advance(4000);assert(panel().textContent.includes('高贵的名门'));equal(sends.length,0);
    liveMerits=[];advance(300);assert(panel().textContent.includes('没有可连线'));
    liveMerits=meritFixture.entries;
    [board.WordsStr[0],board.WordsStr[1]]=[board.WordsStr[1],board.WordsStr[0]];
    advance(3500);assert(panel().textContent.includes('高贵的名门'));equal(sends.length,0);
    open();board.args[1].params[3]=95;advance(3500);equal(sends.length,0);
    open(cross());board.args[1].params[3]=95;advance(3500);equal(sends.length,0);
    open(cross());board.WordsStr[12]='囧';advance(3500);equal(sends.length,0);
    open();board.items[2].type=1;advance(3500);equal(sends.length,0);
  });
  check('A03 unrelated matches and eggs never release pending line, even across toggles',()=>{
    open([path(190,0),path(95,6)]);advance(1300);equal(sends,[[0,3911,[0,4]]]);
    board.changeData([1,18,21,95,699,0,1,2]);advance(2500);
    get('AutoConnect').click();get('AutoConnect').click();advance(2500);
    setToggle(false);setToggle(true);advance(2500);equal(sends.length,1);
    board.changeData([1,0,4,190,102,0,0]);advance(990);equal(sends.length,1);
    advance(230);equal(sends,[[0,3911,[0,4]],[0,3911,[6,9]]]);
  });
  check('A03 manual drag between ticks takes priority and waits for matching cells',()=>{
    open([path(190,0),path(95,6)]);advance(300);
    const stale=callbacks[callbacks.length-1];
    board.onItemDragStart(0);for(const i of [1,2,3,4])board.onItemMouseIn(i);board.onItemDragEnd(4);
    stale();advance(3500);equal(sends,[[0,3911,[0,4]]]);
    board.changeData([1,0,4,190,102,0,0]);advance(1300);equal(sends.length,2);
    open();advance(300);board.selectIds=[2];advance(1500);equal(sends.length,0);
    board.selectIds=[];board.isDraging=true;advance(1500);equal(sends.length,0);
  });
  check('A04 stale timeout, changed table, operation pause and reused window invalidate work',()=>{
    open();advance(300);const stale=callbacks[callbacks.length-1];
    liveMerits=[...liveMerits];stale();advance(500);equal(sends.length,0);
    board.WordsStr=board.WordsStr.slice();advance(650);equal(sends.length,0);
    operation=false;advance(1500);equal(sends.length,0);
    operation=true;advance(300);const old=callbacks[callbacks.length-1];
    get('AutoConnect').click();old();advance(2000);assert(panel()&&!timeouts.size&&!sends.length);
    get('AutoConnect').click();
  });
  check('A05 shared cells require real membership and a fresh snapshot before acting',()=>{
    open(cross());
    const frame=client.read();
    equal(board.gridSkillIdsArr[15],[265,3845]);
    board.gridSkillIdsArr[15].shift();
    equal(client.combinations(frame).length,2);
    equal(client.combinations(client.read()).map(row=>[row.arcId,row.executable]),[[1156,false]]);
    advance(2500);equal(sends.length,0);
  });
  check('A05 shared merit can be picked manually, stale choices are inert',()=>{
    open(cross());board.countdownTimer.RemainValue=.5;advance(2000);
    const button=panel().querySelector('[data-arc-id="274"]');
    assert(button && !sends.length);const ids=board.gridSkillIdsArr;
    button.click();equal(sends,[[0,3911,[12,15]]]);assert(board.gridSkillIdsArr===ids);equal(ids[15],[265,3845]);
    open(cross());advance(250);button.click();equal(sends.length,0);
  });
  check('A05 28 crossing cases: both shown, random once, native arrays untouched',()=>{
    get('Random').click();
    for(const pair of pairs) for(const reverse of [false,true]) for(const value of [0,.999]){
      const lines=cross(pair);if(reverse)lines.reverse();open(lines);
      const ids=board.gridSkillIdsArr, before=ids.map(cell=>cell.slice());Math.random=()=>value;
      ids.forEach(Object.freeze);Object.freeze(ids);
      Object.defineProperty(board,'gridSkillIdsArr',{writable:false});
      board.countdownTimer.RemainValue=1.001;advance(1500);
      equal(panel().querySelectorAll('button').length,2);equal(sends.length,0);
      board.countdownTimer.RemainValue=1;advance(1500);
      const ordered=lines.slice().sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
      equal(sends,[[0,3911,ordered[value===0?0:1].slice(0,2)]]);
      assert(board.gridSkillIdsArr===ids);equal(ids,before);
    }
    Math.random=oldRandom;
  });
  check('A05 invalid, hidden, paused or transitioning reserve timers never choose',()=>{
    open(cross());
    for(const props of [{RemainValue:0},{visible:false},{countTween:null},{RemainValue:NaN},
      {TotalTime:15,tweenPos:.5},{reserveTime:5,reserveTimeBar:{visible:true}},
      {maxValue:15,tweenPos:NaN},{maxValue:12,tweenPos:.95,barEx:{visible:true}}]){
      board.countdownTimer={RemainValue:.5,countTween:{},...props};advance(400);equal(sends.length,0);
    }
    board.countdownTimer={countTween:{},maxValue:15,tweenPos:.95,onReserveTime:true,reserveTime:5};
    advance(300);equal(sends.length,1);
    get('Random').click();
  });
  check('A05 ordinary route proceeds and manual choice waits for its confirmation',()=>{
    open([...cross(),path(95,0)]);advance(1300);equal(sends,[[0,3911,[0,3]]]);
    panel().querySelector('[data-arc-id="274"]').click();advance(300);equal(sends.length,1);
    board.changeData([1,0,3,95,699,0,0]);advance(300);
    equal(sends,[[0,3911,[0,3]],[0,3911,[12,15]]]);
  });
  check('A05 native exception leaves shared cell untouched and prevents retry',()=>{
    open(cross());const ids=board.gridSkillIdsArr;
    board.checkSelectIds=function(){
      if(this.selectIds.length===4){assert(this.gridSkillIdsArr===ids);equal(ids[15],[265,3845]);throw Error('native fixture');}
      return Native.prototype.checkSelectIds.call(this);
    };
    advance(300);const logStart=logs.length;
    panel().querySelector('[data-arc-id="274"]').click();advance(1500);
    assert(logs.slice(logStart).some(line=>line.includes('native fixture')) && board.gridSkillIdsArr===ids && !sends.length);
    equal(ids[15],[265,3845]);
  });
  check('A06 controls survive rebuild, storage errors cannot start or keep automation',()=>{
    open();advance(300);const old=get('AutoConnect'),replacement=list.cloneNode(false);
    list.replaceWith(replacement);list=replacement;host.mount(list);old.click();assert(get('AutoConnect').checked);
    const wrapped=board.checkSelectIds, later=function(...args){return wrapped.apply(this,args);};
    board.checkSelectIds=later;storage.setItem=()=>{throw Error('quota');};
    get('AutoConnect').click();advance(2500);
    assert(!get('AutoConnect').checked && !timeouts.size && !sends.length && board.checkSelectIds===later);
    get('AutoConnect').click();advance(1500);assert(!get('AutoConnect').checked && !sends.length);
    storage.setItem=storePreference;
    get('HideEggs').click();equal(board.items[0].hideTex.alpha,1);assert(panel());
    get('HideEggs').click();equal(board.items[0].hideTex.alpha,0);
  });
  check('A07 exit clears scheduled action, observer and panel',()=>{
    open();get('AutoConnect').click();const stale=callbacks[callbacks.length-1];
    host.dispose();stale();advance(3000);
    assert(!panel()&&!timeouts.size&&!intervals.size&&!sends.length && board.checkSelectIds===Native.prototype.checkSelectIds);
    saved.delete('xcXuShaoAssist');liveMerits=null;
  });
  document.getElementById('xcXuShaoTestResult').textContent = JSON.stringify({ passed: count, results });
  if (preview) { storage.setItem = (k, v) => saved.set(k, v); startPlugin(); setToggle(true); }
}

const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
assert(browser);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xc-xushao-test-')), file = path.join(dir, 'test.html');
const html = template.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/url\([^)]*\)/g, 'none').replace(/\bsrc="https?:[^"]*"/g, '');
const preview = process.argv.includes('--preview');
const clientPath = process.env.XC_XUSHAO_CLIENT || path.join(__dirname, '../src/adapters/xushao-client');
const js = 'const preview=' + preview + ';const fixture=' + JSON.stringify(fixture) + ';const seatMethods=' + JSON.stringify(seatMethods) + ';const meritFixture=' + JSON.stringify(meritFixture) + ';const createClient=' + require(clientPath).toString() + ';const createFeature=' + require(process.env.XC_XUSHAO_FEATURE || '../src/features/xushao-assist').toString() + ';' + layout + hostCode + '(' + browserTest.toString() + ')();';
fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><canvas width="1000" height="700" style="position:fixed;inset:0;width:1000px;height:700px;pointer-events:none"></canvas><div id="iframe-source">' + html + '</div><pre id="xcXuShaoTestResult">PENDING</pre><script>try{' + js.replace(/<\/script/gi, '<\\/script') + '}catch(e){document.getElementById("xcXuShaoTestResult").textContent=JSON.stringify({error:e.stack})}</script>');
const output = execFileSync(browser, ['--headless', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-background-networking', '--virtual-time-budget=1000', '--window-size=1100,900', '--user-data-dir=' + path.join(dir, 'profile'), ...(preview ? ['--screenshot=' + path.join(dir, 'preview.png')] : []), '--dump-dom', 'file:///' + file.replace(/\\/g, '/')], { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 8e6, stdio: ['ignore', 'pipe', 'pipe'] });
fs.writeFileSync(path.join(dir, 'dom.html'), output);
const match = output.match(/<pre id="xcXuShaoTestResult">([^<]+)<\/pre>/); assert(match, 'result missing: ' + dir);
const result = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
assert(result.passed, JSON.stringify(result) + ' artifacts: ' + dir);
process.stdout.write('PASS config publication/host wiring + ' + result.passed + ' Xu Shao native/browser checks\nArtifacts: ' + dir + '\n');
