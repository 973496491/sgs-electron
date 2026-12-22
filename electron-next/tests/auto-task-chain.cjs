// Actual userscript controller, decoded UI handlers and daily/game-end entry points.
// Game managers and time are simulated; no account requests are sent.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const sourceArg = process.argv.indexOf('--source');
const source = fs.readFileSync(sourceArg < 0 ? path.join(__dirname, '../resources/daxiaochao.user.js') : process.argv[sourceArg + 1], 'utf8').replace(/\r\n/g, '\n');
const tables = require('../../doc/彩虹表.js').tables;
const native = require('./fixtures/auto-task-native-20261121.json');
const jieYueNative = require('./fixtures/jieyue-native-20261121.json');
function slice(from, to) {
  const a = source.indexOf(from), b = source.indexOf(to, a);
  assert(a >= 0 && b > a, 'source boundary: ' + from);
  return source.slice(a, b);
}
function emitter() {
  const handlers = [];
  return {
    handlers,
    on(name, caller, fn) { handlers.push({ name, caller, fn }); },
    off(name, caller, fn) {
      for (let i = handlers.length - 1; i >= 0; i--)
        if (handlers[i].name === name && handlers[i].caller === caller && handlers[i].fn === fn) handlers.splice(i, 1);
    },
    event(name, value) { return handlers.filter(h => h.name === name).map(h => h.fn.call(h.caller, value)); },
  };
}
function fixture() {
  let now = 0, sequence = 0;
  const jobs = new Map(), events = new Map(), calls = [], logs = [], logCalls = [], controls = new Map();
  const taskData = new Map();
  const record = name => (...args) => { calls.push([name, ...args]); };
  const managers = {
    Self: {},
    TaskManager: {
      getTaskListFromServer: record('refresh'), GetAllTaskDataByTaskID: id => taskData.get(id),
      RequestTaskAward: record('award'), JdTaskRewardNum: 9,
      HasRewardQuest: level => level === 2, SendGetJdCalcQuestRewardReq: record('jd-task'),
    },
    ActivityManager: {
      GetTaskItemType: () => 1, SendDDZTLLInfoReq: record('ddz-info'),
      NewFestivalSignDataDic:{_maps:{71:{id:71,awards:[{date:20261021},{date:20261020}]}}}, NewFestivalSignNeedShow:()=>true,
      GetFesSignAwdState: award => award.date === 20261021 ? 2 : 0,
      SendNewClientFestivalSignGetRewardReq: record('sign'),
      HasDDZTLLRewardRed: true, SendDDZTLLAwardReq: record('ddz-award'),
      HasJDRewardRed: true, ReqDrawAllJDRwd: record('jd-award'),
      SendGetNewJDInfoReq: record('jieyue-query'), ReqDrawAllNewJDRwd: record('jieyue-award'),
    },
    WelfareManger: { JgqyuserInfo:{IsBuyStoreWine:()=>true,CurrentStoreWineCount:1}, ReqJgqyInfo: record('wine-query'), ReqJgqyGetStoreWine: record('wine'),
      ReqJbpInfo: record('tree-query'), ReqJbpTreeUsing: record('tree-chop'), ReqJbpAwd: record('tree-award'),
      JbpUserData: {Status:1,Level:1}, LotteryHasFreeNode:true, SendClientLotteryReq:record('lottery') },
    BlessManager: {CanFreeBless:true, FreeBlessItemEnough:true},
    BlessNewManager: {infoDic:{forEach(fn){fn(101,{roundId:101});}}, CanFreeBless:()=>true, sendQifuDrawReq:record('qifu-new')},
    GameGoodsManager: {SendClientQifuReq:record('qifu')},
    GameShopManager: {BuySingleItem:record('tree-item'), CheckGoodsLimit:()=>true},
    OfficerManager: {CanGetOfficerDayReward:()=>true, sendGetDayReward:record('salary-day'), CanGetOfficerWeekReward:()=>true, sendGetWeekReward:record('salary-week')},
    GuildManager: {CanDrum:true, LeftFreeDrumTimes:3, SendGuildDonate:record('drum')},
    NewPrivilegeCardManager: {SendNewPrivilegeCardDataReq:record('card-query'), IsCardActive:()=>true, IsClaimedToday:()=>false,
      CanShowNewMonthWeekCardCanAward:true, CanShowNewPrivilegeDaliyReward:true, SendNewPrivilegeCardDailyRewardReq:record('card')},
    NewFuLiManager: { GetPassData: () => ({ HasCanGetReward: () => true }), SendSetOutRewardAllReq: record('welfare') },
    GameGeneralManager: {
      FreeOpenGeneralPackTime:0, CanFreeOpenGeneral:()=>true, SendClientUseGeneralDrawCardReq:record('recruit'),
      LampRewardCanAward: () => true, LampHasReward: () => false, LampRewardReq: record('lamp'),
      atlasGeneralDict: { _maps: { 11: true, 12: false } }, GeneralAtlasRewardReq: record('atlas'),
    },
  };
  Object.assign(managers.WelfareManger, emitter(), {
    GetKanShuPropID:()=>0, ReqJbpInfo(){ calls.push(['tree-query']); this.event('UPDATE_JBP_USER_INFO'); }
  });
  Object.assign(managers.GameGoodsManager,{SelfBagFinished:true,GetGoodsNumByBaseID:()=>1});
  managers.LoginManager={signDataInit:true,CheckInfo:[1,2,3],SubCheckGetInfo:[1,2],TotalSignNum:7,
    VipPrizeGetInfo:[],AddupprizeDays:[],RequestLoginPrize(day,type){record(type===1?'daily-sign':type===2?'extra-sign':'total-sign')(day,type);}};
  const context = {
    Promise, Set, Map,
    Date: class extends Date { static now() { return now; } },
    window: {
      addEventListener(name, fn) { if (!events.has(name)) events.set(name, new Set()); events.get(name).add(fn); },
      removeEventListener(name, fn) { if (events.has(name)) events.get(name).delete(fn); },
    },
    document: {
      getElementById: id => controls.get(id) || null,
      createElement: () => ({
        set id(v){controls.set(v,this);}, append(){}, setAttribute(){},
        click(){return this.onclick({stopPropagation(){}});},
        change(value){this.checked=value;return this.onchange({currentTarget:this,stopPropagation(){}});}
      })
    },
    setTimeout(fn, delay) { const id = ++sequence; jobs.set(id, { at: now + delay, fn }); return id; },
    clearTimeout(id) { jobs.delete(id); },
    appendLocalSkinDebugLine: (...args) => { logs.push(args[0]); logCalls.push(args); },
    globalState: { autoTaskRunning: false }, globalConfig: { autoTaskSwitch: true, yuekaRemindSwitch: true },
    timer: { clear() {}, now:()=>Date.UTC(2026,11,16) },
    XIAOCHAO_VERSION:"1.1.0", localStorage: {getItem:()=>null, setItem(){}}, Laya:{},
    _0x1a312f:record('free-gift'),
    laya: { get:()=>assert.fail("领取不创建签到视图"), ged: emitter(), class: name => managers[name], goods: id => ({ CheckHasPropItem: id === 99 }) },
    _0x1e5192: { signAwards:[{month:12,loginday:3,goods:"1000,1"},{month:12,loginday:7,totalRewards:"1000,1"}],treeAwards:[{grade:1,buyItem:12130101,needMoney:100}], taskIds: new Set(), seriesList: [1], goodsID: id => ({ name: id === 98 ? '抵价券' : '普通道具' }) },
    _0x46e1d4: { v: true }, _0x1804b1() {},
    drum() {}, wujiang() {}, kanshu() {}, yueka() {}, dummy() {}, openAutoShouQiConfig() {},
    autoSign() {}, closeBaiShengGenerals() {}, reorderCard() {},
    openSkinPackPurchaseWindow() { assert.fail('领取不得触发皮肤包商城'); },
  };
  for (const [name, table] of [['_0x41a3d0', '_0x871b'], ['_0x47c207', '_0x3812'], ['_0x4efae6', '_0x3911'], ['J', '_0x497b']]) {
    const values = { ...tables[table].all, ...tables[table].used };
    context[name] = index => { assert(index in values, name + ':' + index); return values[index]; };
  }
  vm.createContext(context);
  vm.runInContext('laya.caller = ({' + slice('    caller: (() => {', '    class(n, t, e) {') + '}).caller;', context);
  Object.assign(context.window, {localStorage:context.localStorage,setTimeout:context.setTimeout,clearTimeout:context.clearTimeout,
    setInterval,clearInterval,requestAnimationFrame(){},cancelAnimationFrame(){},getComputedStyle(){}});
  context.document.readyState = 'loading';
  context.document.addEventListener = context.window.addEventListener;
  context.document.removeEventListener = context.window.removeEventListener;
  context.createSelectionRatingsClient=()=>({});
  context.createSelectionRatings=()=>({start(){},dispose(){},status:()=>'disabled',setEnabled(){},isEnabled:()=>false});
  // Exercise the assembled plugin's controls with a minimal DOM. Browser tests cover the host container.
  vm.runInContext(slice('  // BEGIN GENERATED MODULE: external-plugins','  // BEGIN GENERATED MODULE: peixiu-client')
    .replace('owner = bound = api;', 'owner = bound = api; globalThis.activeClaims = api;') +
    slice('  // BEGIN GENERATED MODULE: hand-cards-client','  function _0x14cdaf(n) {') +
    '\nglobalThis.api = {...autoTasks,dispose(){builtinPlugins.dispose();autoTasks.dispose();}};',context);
  vm.runInContext('Object.assign(laya, {' + slice('    task(enabled, source = "TASK_VIP") {', '  };\n  // 统一领取') + '});',context);
  vm.runInContext(slice('  const _0x408e48 = {', '  function _0x1804b1()') + '\nglobalThis.initButtons = initAllButtons;', context);
  const init = context.initButtons;
  let mounted;
  context.initButtons = () => {
    init();
    if (context.activeClaims && mounted !== context.activeClaims) {
      mounted = context.activeClaims;
      mounted.mountControls({isConnected:true,append(){}});
    }
  };
  function addTask(id, changes = {}) {
    const task = { id, CanAward: true, CanRewardCount: 2, baseVo: { TaskRewardItem: [] }, ...changes };
    taskData.set(id, task); context._0x1e5192.taskIds.add(id); return task;
  }
  addTask(1);
  async function microtasks() { for (let i = 0; i < 20; i++) await Promise.resolve(); }
  async function advance(ms) {
    const end = now + ms;
    await microtasks();
    for (;;) {
      const next = [...jobs].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at; jobs.delete(next[0]); next[1].fn(); await microtasks();
    }
    now = end; await microtasks();
  }
  function setEnabled(value) {
    context.globalConfig.autoTaskSwitch = value;
    for (const fn of events.get('xc:config-change') || []) fn({ detail: { property: 'autoTaskSwitch', value } });
  }
  function daily(day) {
    context.day = day;
    // Evaluate the actual conditional block from the secret-info response branch.
    const begin = '        if (autoTasks.loginDue(t))';
    const body = slice(begin, '\n      } else if');
    vm.runInContext('{ const t = day; ' + body + ' }', context);
  }
  return { ...context, context, managers, calls, logs, logCalls, controls, taskData, addTask, advance, setEnabled, daily, jobs, events };
}
function nativeManager(f, lookup = native.methods.lookup) {
  for (const task of f.taskData.values()) task.baseVo.CheckVersionFiltrate = () => false;
  Object.assign(f.context, {
    ori: class {}, Zni: {}, zhi: { I: () => ({
      Z: id => f.taskData.get(id), st: (...args) => f.calls.push(['new-award', ...args]),
    }) },
    e0t: { I: () => ({ D: id => f.taskData.get(id) }) },
    ELt: { I: () => ({ GetTaskById: () => null }) },
    gB: class {}, _B: class {},
  });
  const methods = [lookup, native.methods.serverLookup, native.methods.award, native.methods.refresh];
  if (lookup === native.oldLookup) methods.push(native.oldCacheFallback);
  // Real class constructor.toString() contains all methods; it must not count as a second lookup.
  const proto = vm.runInContext('(class NativeTaskManager { ' + methods.join('\n') + ' }).prototype', f.context);
  const manager = Object.assign(Object.create(proto), f.managers.TaskManager);
  delete manager.GetAllTaskDataByTaskID; delete manager.RequestTaskAward;
  delete manager.getTaskListFromServer;
  manager.allTasks = new Map();
  manager.ct = () => null;
  manager.proxy = { G(message) {
    if ('taskID' in message) f.calls.push(['award', message.taskID, message.selectRewardId, message.count]);
    else f.calls.push(['refresh']);
  } };
  f.managers.TaskManager = manager;
  f.laya.caller.method(manager, 'TaskManager');
  return manager;
}
function jieYueFixture(options = {}) {
  const f = fixture(), proxy = emitter(), tasks = f.managers.TaskManager;
  Object.assign(tasks, emitter());
  const state = {
    open: true, season: { Rewards: 1 }, score: 0, level: 0,
    baseAwards: [], paidAwards: [], rewards: [{ Id: 1, ItemId: 90, FfItemId: 91, Point: 10 }],
    ...options.state,
  };
  const activity = f.managers.ActivityManager;
  delete activity.SendGetNewJDInfoReq;
  delete activity.ReqDrawAllNewJDRwd;
  Object.assign(f.context, {
    jF: { I: () => ({ GetBarDataById: () => ({ IsOpen: state.open }) }) },
    Nbt: { NEW_JD_JIEYUE: 1 }, hK: { I: () => ({
      CurrentNewSeasonMainVo: state.season, GetNewRewardGroupById: () => state.rewards,
    }) },
    F9t: { I: () => ({ GetGoodsNumByBaseID: () => state.score }) },
    L8t: { NewJunDianScoreId: 11987201 }, aq: { Normal: 1 },
    LOt: { ...jieYueNative.protocols, GetProtocolNameById: id => jieYueNative.protocolNames[id] },
    $ei: { I: () => tasks, REWARD_REP: 'REWARD_REP' }, s0: { HASAWARD: 3, HASTAKE: 2 },
    H2: {}, U2: { CheckIsMentorTask: () => false }, C1: { I: () => ({ GetTaskByTaskId: () => null }) },
  });
  const keys = ['query', 'claimAll', 'claim', 'canAward', 'baseInfo', 'paidInfo', 'baseList', 'paidList', 'level', 'paid'];
  const NativeActivity = vm.runInContext('(class { static NEW_JD_INFO_TAIL=0; static NEW_JD_INFO_SUC="NEW_JD_INFO_SUC";\n' +
    keys.map(key => jieYueNative.methods[key]).join('\n') + '\n})', f.context);
  f.context.chi = NativeActivity; NativeActivity.I = () => activity;
  Object.setPrototypeOf(activity, NativeActivity.prototype);
  Object.assign(activity, emitter(), {
    proxy, newJDLevel: state.level, newJDHaveRewardList: [], newJDHaveRewardList_bp: [],
    newJDTempHaveRewardList: [], newJDTempHaveRewardList_bp: [],
  });
  const deliver = (name, data) => proxy.event(name, { Protocol: { Data: { ProtoObj: data } } });
  proxy.AddEventListener = vm.runInContext('({' + jieYueNative.methods.proxyAddEventListener + '}).AddEventListener', f.context);
  proxy.AddEventListener(170299, activity, activity.clientNewJDInfoNtf);
  proxy.AddEventListener(170306, activity, activity.clientNewJDBpAwardNtf);
  const baseReply = () => deliver('decodeClientNewJDInfoNtf', { jd_level: state.level, awards: state.baseAwards, type: 0 });
  const paidReply = () => deliver('decodeClientNewJDBpAwardNtf', { bp_awards: state.paidAwards, type: 0 });
  proxy.M = (id, data) => {
    f.calls.push([id, data]);
    if (id === 170298) {
      if (options.queryThrows) throw Error('jieyue query failure');
      if (!options.queryTimeout) {
        if (options.syncInfo) { baseReply(); if (!options.noPaid) paidReply(); }
        else {
          f.setTimeout(baseReply, options.baseDelay ?? 20);
          if (!options.noPaid) f.setTimeout(paidReply, options.paidDelay ?? 40);
        }
      }
    } else if (id === 170296) {
      if (options.claimThrows) throw Error('jieyue claim failure');
      state.baseAwards = [1]; if (state.level) state.paidAwards = [1];
    } else assert.fail('unexpected protocol: ' + id);
  };
  const newTaskReceiver = vm.runInContext('({' + jieYueNative.methods.newTaskAwardResult + '})', f.context);
  const oldTaskReceiver = vm.runInContext('({' + jieYueNative.methods.oldTaskAwardResult + '})', f.context);
  const receiver = {
    getOrUpdateOrAddTask: id => f.taskData.get(id), UpTaskState() {}, onUpActivityTitleEvent() {},
    sortTaskVector() {}, nowTakedCount: 1, event: (...args) => tasks.event(...args),
  };
  function deliverTask(id = 1) {
    state.score += 10; f.calls.push(['task-confirmed', id]);
    const task = f.taskData.get(id); task.CanAward = false;
    task.completeTimes = 0; task.baseVo.maxComplete = 1;
    if (options.legacyTask) oldTaskReceiver.TaskAward_Response.call(receiver, { Protocol: { TaskID: id, CompleteTimes: 1 } });
    else newTaskReceiver.onOpCompleteTask.call(receiver, id);
  }
  const award = tasks.RequestTaskAward;
  tasks.RequestTaskAward = (...args) => {
    award(...args);
    if (options.syncTask) deliverTask(args[0]);
    else if (!options.taskTimeout) f.setTimeout(() => deliverTask(args[0]), options.taskDelay ?? 200);
  };
  return Object.assign(f, { proxy, activity, state, deliver, deliverTask, baseReply, paidReply });
}
function gameLifecycle(f) {
  const noop = () => {};
  Object.assign(f.context, {
    shaCountDisplay: { start: noop, stop: noop }, selfGeneralNameVertical: { request: noop, reset: noop },
    linkedWuxie: { start: noop, stop: noop },
    xinYouCardTags: { reset: noop },
    cardEffectsFeature: null, shiXiTags: { resetForStart: noop, stop: noop, start: noop }, peiXiuAssist: {resume:noop},
    aliveCountrySummary: { stop: noop, start: noop }, UI: {}, room: { size: 8, reset: noop },
    closeAutoShouQiDialog: noop, clearAdvancedFeatureTrial: noop, getSeatUIs: noop,
    _0x30ee40: noop, _0x3cdad4: {}, getseven: noop, retry: noop, console: { warn: noop },
    scheduleEightPveFigureOut: noop, scheduleAutoShouQiFallback: noop,
    resetOrderContainer: noop, hideOrderContainer: noop, Zone: { draw: noop },
  });
  f.laya.init = f.laya.reset = f.timer.delay = noop;
  f.document.querySelectorAll = () => [];
  return vm.runInContext('({isGameStart:false,isPassed:false,' +
    slice('        end(n) {', '        ready(n) {') +
    slice('        start() {', '        enter(n, t, e) {') + '})', f.context);
}
module.exports = { fixture, nativeManager, jieYueFixture, gameLifecycle, source, slice };
let passed = 0;
async function test(name, fn) { await fn(); process.stdout.write('ok ' + (++passed) + ' - ' + name + '\n'); }
if (require.main === module) (async () => {
  const dailyNames = ['card-query','card','wine-query','wine','daily-sign','total-sign','recruit','salary-day','salary-week','drum'];
  function assertDaily(f, expected) {
    for (const name of dailyNames) assert.equal(f.calls.filter(c => c[0] === name).length,
      expected ? name === 'card' ? 2 : name === 'drum' ? 3 : 1 : 0, name);
    assert.equal(f.calls.filter(c => c[0] === 'award' && c[1] === 58538).length, expected ? 1 : 0, '周卡附加任务');
  }
  await test('局后和兼容入口跳过每日查询/签到视图及七类领取，活动任务等奖励仍执行', async () => {
    for (const source of ['game.end','TASK_VIP','laya.task','other']) {
      const f = fixture(); f.addTask(58538); f.initButtons();
      let signReads = 0; const get = f.laya.get;
      f.laya.get = (...args) => { if (args[0] === 'DailySignNewView') signReads++; return get(...args); };
      let p;
      if (source === 'game.end') { const game = gameLifecycle(f); game.start(); game.end(true); }
      else if (source === 'TASK_VIP') [p] = f.laya.ged.event('TASK_VIP', true);
      else if (source === 'laya.task') p = f.laya.task(true);
      else p = f.api.request(true, source);
      await f.advance(7000); if (p) assert.equal(await p, true);
      assertDaily(f, false); assert.equal(signReads, 0);
      for (const name of ['refresh','award','sign','qifu','qifu-new','jd-award','jieyue-award','ddz-award','tree-award','lamp','atlas','welfare'])
        assert(f.calls.some(c => c[0] === name), source + ': ' + name);
      assert.equal(f.timer.lastTaskDate, undefined);
    }
  });
  await test('登录响应/开启开关/手动按钮包含全部每日项目及周卡附加任务', async () => {
    for (const source of ['daily','switch','button']) {
      const f = fixture(); f.addTask(58538); f.initButtons();
      if (source === 'daily') f.daily(200);
      else if (source === 'button') f.controls.get('xcClaimsCollect').click();
      else { f.setEnabled(false); f.controls.get('xcClaimsAutomatic').change(true); }
      await f.advance(7000); assertDaily(f, true);
      assert.equal(f.timer.lastTaskDate, source === 'daily' ? 200 : undefined);
    }
  });
  await test('局后领取的查询前/查询后/末尾等待中合并三种完整入口，只补每日且不重复普通奖励', async () => {
    for (const at of [0,500,1100,2500,5500]) for (const source of ['daily','switch','button']) {
      const f = fixture(); f.addTask(58538); f.initButtons();
      const p = f.api.request(true, 'game.end'); await f.advance(at);
      if (source === 'daily') f.daily(201);
      const joined = source === 'button' ? f.controls.get('xcClaimsCollect').click() : f.api.request(true, source, source === 'daily' ? 201 : null);
      assert.equal(p, joined, source + '@' + at);
      f.api.request(true, 'button'); f.api.request(true, 'TASK_VIP');
      await f.advance(12000); assert.equal(await p, true); assertDaily(f, true);
      assert.equal(f.calls.filter(c => c[0] === 'refresh').length, 1);
      assert.equal(f.calls.filter(c => c[0] === 'award' && c[1] === 1).length, 1);
      assert.equal(f.calls.filter(c => c[0] === 'jieyue-award').length, 1);
      assert.equal(f.timer.lastTaskDate, source === 'daily' ? 201 : undefined);
      const added = f.logCalls.filter(c => c[0].includes('[自动任务] daily-added '));
      assert.equal(added.length, 1); assert.equal(added[0][1], false); assert.equal(added[0][2], 'debug');
      assert.equal(f.jobs.size, 0); assert.equal(f.globalState.autoTaskRunning, false);
    }
  });
  await test('完整领取中合并局后不降级每日范围，同局后续通知仍去重', async () => {
    const f = fixture(); f.addTask(58538); f.initButtons();
    const p = f.controls.get('xcClaimsCollect').click(); await f.advance(500);
    assert.equal(p, f.api.request(true, 'game.end')); await f.advance(7000); assert.equal(await p, true);
    assertDaily(f, true); const count = f.calls.length;
    assert.equal(await f.api.request(true, 'game.end'), false); assert.equal(f.calls.length, count);
  });
  await test('局后延后补每日时关闭/退出/换账号/管理器重建中止，旧回调不清新轮次', async () => {
    for (const kind of ['switch-off','exit','Self','NewPrivilegeCardManager']) {
      const f = fixture(); f.initButtons(); const p = f.api.request(true, 'game.end');
      await f.advance(2500); f.daily(202); await f.advance(4000);
      assert(f.calls.some(c => c[0] === 'card-query')); assert(!f.calls.some(c => c[0] === 'card'));
      const stale = [...f.jobs.values()][0].fn;
      if (kind === 'switch-off') f.setEnabled(false);
      else if (kind === 'exit') f.api.dispose();
      else f.managers[kind] = { ...f.managers[kind] };
      const count = f.calls.length; await f.advance(10000);
      assert.equal(await p, false); assert.equal(f.calls.length, count); assert.equal(f.timer.lastTaskDate, undefined);
      f.setEnabled(true); f.api.start(); const fresh = f.api.request(true, 'button');
      await f.advance(0); stale(); assert.equal(f.globalState.autoTaskRunning, true);
      await f.advance(7000); assert.equal(await fresh, true);
      assert.equal(f.calls.filter(c => c[0] === 'card').length, 2);
    }
  });
  await test('十四条链路从真实手动按钮全部提交，不需要任何回包', async () => {
    const f = fixture(); f.initButtons(); const p = f.controls.get('xcClaimsCollect').click();
    await f.advance(7000); assert.equal(await p, true);
    for (const name of ['award','qifu','qifu-new','jd-award','jieyue-award','ddz-award','card','wine','daily-sign','drum','recruit','salary-day','tree-award'])
      assert(f.calls.some(c => c[0] === name), name + ': ' + JSON.stringify(f.calls));
    assert.deepEqual(f.calls.filter(c => c[0] === 'card').map(c => c[1]), [1,2]);
    assert.equal(f.calls.filter(c => c[0] === 'drum').length, 3);
    assert.equal(f.jobs.size, 0); assert.equal(f.globalState.autoTaskRunning, false);
  });
  await test('任务回包和节钺令普通/付费尾包全部缺失仍固定提交170296', async () => {
    for (const source of ['daily','button']) for (const level of [0,1]) {
      const f = jieYueFixture({ taskTimeout:true, queryTimeout:true, state:{level} }); f.initButtons();
      const p = f.api.request(true, source, 100); await f.advance(7000); assert.equal(await p, true);
      assert.equal(f.calls.filter(c => c[0] === 170298).length, 1);
      const claims = f.calls.filter(c => c[0] === 170296); assert.equal(claims.length, 1);
      assert.equal(JSON.stringify(claims[0][1]), JSON.stringify({id:0,is_bp:false,is_all:true}));
      assert.equal(f.timer.lastTaskDate, 100); assert.equal(f.managers.TaskManager.handlers.length, 0);
      assert(f.proxy.handlers.every(h => h.caller === f.activity));
      assert(!f.logs.some(x => /timeout|unconfirmed|backoff|超时/.test(x)));
    }
  });
  await test('节钺令查询或领奖抛异常都不影响后续链路和每日完成', async () => {
    for (const options of [{queryThrows:true},{claimThrows:true}]) {
      const f = jieYueFixture(options); f.initButtons(); const p=f.api.request(true,'daily',100);
      await f.advance(7000); assert.equal(await p,true); assert.equal(f.timer.lastTaskDate,100);
      assert(f.calls.some(c=>c[0]==='tree-award')); assert.equal(f.calls.filter(c=>c[0]==='drum').length,3);
      assert(f.logCalls.every(c=>c[1]===false&&c[2]==='debug'));
    }
  });
  await test('每个独立请求抛异常逐个注入，剩余链路均继续，无失败退避或自动重试', async () => {
    const cases=[['TaskManager','getTaskListFromServer'],['TaskManager','RequestTaskAward'],['ActivityManager','SendGetNewJDInfoReq'],
      ['ActivityManager','ReqDrawAllNewJDRwd'],['ActivityManager','SendDDZTLLAwardReq'],['ActivityManager','ReqDrawAllJDRwd'],
      ['NewPrivilegeCardManager','SendNewPrivilegeCardDailyRewardReq'],['GameGoodsManager','SendClientQifuReq'],
      ['WelfareManger','ReqJgqyGetStoreWine'],['GameGeneralManager','SendClientUseGeneralDrawCardReq'],
      ['OfficerManager','sendGetDayReward'],['WelfareManger','ReqJbpAwd'],['GuildManager','SendGuildDonate']];
    for(const [type,method] of cases){
      const f=fixture(); f.managers[type][method]=()=>{throw Error('injected '+method);}; f.initButtons();
      const p=f.api.request(true,'daily',100); await f.advance(7000); assert.equal(await p,true,method);
      assert.equal(f.timer.lastTaskDate,100); assert(!f.logs.some(x=>/retry-|step-error/.test(x)));
      assert(f.calls.some(c=>c[0]===(type==='GuildManager'?'tree-award':'drum')),method);
      const count=f.calls.length; await f.advance(600000); assert.equal(f.calls.length,count,method);
    }
  });
  await test('第一张卡/签到项/任务/军典等级失败不阻断同组后续项目', async () => {
    const f=fixture(); f.addTask(2); f.managers.TaskManager.RequestTaskAward=id=>{if(id===1)throw Error('task');f.calls.push(['award',id]);};
    f.managers.NewPrivilegeCardManager.SendNewPrivilegeCardDailyRewardReq=id=>{if(id===1)throw Error('card');f.calls.push(['card',id]);};
    f.managers.LoginManager.SubCheckGetInfo=[2];
    f.context._0x1e5192.signAwards.unshift({month:12,loginday:1,goods:"1000,1"});
    const sign=f.managers.LoginManager.RequestLoginPrize;
    f.managers.LoginManager.RequestLoginPrize=(day,type)=>{if(day===1)throw Error('sign'); sign(day,type);};
    f.managers.TaskManager.SendGetJdCalcQuestRewardReq=level=>{if(level===1)throw Error('jd');f.calls.push(['jd-task',level]);};
    f.initButtons(); const p=f.api.request(true,'button'); await f.advance(7000); assert.equal(await p,true);
    for(const [name,id] of [['award',2],['card',2],['jd-task',3]])assert(f.calls.some(c=>c[0]===name&&c[1]===id));
    assert(f.calls.some(c=>c[0]==='daily-sign'));
  });
  await test('原任务查询别名兼容当前和旧原生方法，不能绑定歧义查询', async () => {
    for(const lookup of [native.methods.lookup,native.oldLookup]){
      const f=fixture(), manager=nativeManager(f,lookup); f.taskData.get(1).IsNewQusetType=true;
      f.taskData.get(1).HasServerData=true;
      f.managers.ServerProxy={_events:{decodeUserQuestInfoRep:{caller:{
        getTaskListFromServer(){},UpTaskState(){},GetServerTaskDataByTaskID:id=>f.taskData.get(id)
      }}}};
      assert.equal(manager.GetAllTaskDataByTaskID(1),f.taskData.get(1));
      if (lookup === native.oldLookup) continue; // 旧查询单独验证，不能拼接不同快照的领奖内部名。
      f.initButtons();
      const p=f.controls.get('xcClaimsCollect').click(); await f.advance(7000); assert.equal(await p,true);
      assert(f.calls.some(c=>c[0]==='new-award'&&c[1]===1));
    }
    const f=fixture(); const proto=vm.runInContext('({'+native.methods.lookup+','+native.methods.lookup.replace(/^Z\(/,'Other(')+'})',f.context);
    const ambiguous=Object.create(proto);f.laya.caller.method(ambiguous,'TaskManager'); assert.equal(ambiguous.GetAllTaskDataByTaskID,undefined);
  });
  await test('活动和任务保留自选/抵价券/持有奖励/消耗任务排除，新周卡任务只有一个owner', async () => {
    const f=fixture(); f.addTask(2,{CanAward:false});f.addTask(3,{baseVo:{HaveSelectReward:true}});
    f.addTask(4,{baseVo:{TaskRewardItem:[{ItemID:99}]}});f.addTask(5,{baseVo:{TaskRewardItem:[{ItemID:98}]}});
    f.addTask(6);f.addTask(84800);f.addTask(58530);f.addTask(58531);f.addTask(58538);
    f.managers.ActivityManager.GetTaskItemType=id=>id===6?2:1;
    f.initButtons();const p=f.api.request(true,'button');await f.advance(7000);assert.equal(await p,true);
    assert.deepEqual(f.calls.filter(c=>c[0]==='award').map(c=>c[1]),[1,58538]);
  });
  await test('唯一开关开启后忽略六个旧配置，全部链路执行；关闭所有自动入口都不执行', async () => {
    const f=fixture(); for(const key of ['autoSignSwitch','autoYueKaSwitch','yuekaRemindSwitch','autoKanShuSwitch','autoDrumSwitch','autoWuJiangSwitch'])f.globalConfig[key]=false;
    f.initButtons();const p=f.api.request(true,'switch');await f.advance(7000);assert.equal(await p,true);
    assert(f.calls.some(c=>c[0]==='card')); assert(f.calls.some(c=>c[0]==='tree-award')); assert(f.calls.some(c=>c[0]==='drum'));
    f.setEnabled(false);const count=f.calls.length;
    for(const from of ['daily','game.end','TASK_VIP'])assert.equal(await f.api.request(true,from,101),false);
    await f.advance(10000);assert.equal(f.calls.length,count);
    const manual=f.controls.get('xcClaimsCollect').click();await f.advance(7000);assert.equal(await manual,true);
  });
  await test('插件先写回自动配置再领取，关开关立即取消后续发送', async () => {
    const f=fixture();f.initButtons();f.setEnabled(false);
    const p=f.controls.get('xcClaimsAutomatic').change(true);assert.equal(f.globalConfig.autoTaskSwitch,true);
    await f.advance(500);const count=f.calls.length;
    f.setEnabled(false);await f.advance(10000);assert.equal(await p,false);assert.equal(f.calls.length,count);assert.equal(f.jobs.size,0);
    assert.equal(f.globalState.autoTaskRunning,false);assert.equal(f.timer.lastTaskDate,undefined);
  });
  await test('同步入口开启临时跳过出货，结束/取消恢复，持久开关和DOM状态始终不变', async () => {
    for(const configured of [false,true])for(const cancel of [false,true]){
      const f=fixture();f.globalConfig.skipProbWindowSwitch=configured;
      const checkbox={checked:configured};f.controls.set('skipProbWindowSwitch',checkbox);f.initButtons();
      const p=f.api.request(true,'button');assert.equal(f.globalState.autoTaskRunning,true);
      if(cancel)f.setEnabled(false);await f.advance(7000);await p;
      assert.equal(f.globalState.autoTaskRunning,false);assert.equal(f.globalConfig.skipProbWindowSwitch,configured);assert.equal(checkbox.checked,configured);
    }
    // Execute the real reward-window policy from its wrapper, with native close methods mocked.
    const code=slice('              case _(1525):','              case _(764):').replace('case _(1525):','case "reward":');
    for(const temporary of [false,true])for(const configured of [false,true]){
      let skipped=0;const ctx={globalConfig:{skipProbWindowSwitch:configured},globalState:{autoTaskRunning:temporary},
        D:{skip(){skipped++;},Close(){skipped++;}},_:id=>tables._0x3812.all[id]};
      ctx.D[tables._0x3812.all[1403]]=ctx.D.skip;
      vm.runInNewContext('switch("reward"){'+code+'}',ctx);assert.equal(skipped,temporary||configured?2:0);
    }
  });
  await test('同局200次结束/清理合并为一轮，下一局和手动可再次执行', async () => {
    const f=fixture();f.initButtons();const game=gameLifecycle(f);game.start();game.end(true);
    for(let i=0;i<100;i++){game.end(false);game.end(true);}await f.advance(7000);
    for(let i=0;i<100;i++){game.end(false);game.end(true);}await f.advance(7000);
    assert.equal(f.calls.filter(c=>c[0]==='refresh').length,1);
    game.start();game.end(true);await f.advance(7000);assert.equal(f.calls.filter(c=>c[0]==='refresh').length,2);
  });
  await test('多入口共用Promise，重复初始化/换总线只有一个监听', async () => {
    const f=fixture();f.initButtons();f.initButtons();assert.equal(f.laya.ged.handlers.length,1);
    const a=f.api.request(true,'button'),b=f.api.request(true,'TASK_VIP');assert.equal(a,b);await f.advance(7000);await a;
    const old=f.laya.ged;f.laya.ged=emitter();f.initButtons();assert.equal(old.handlers.length,0);assert.equal(f.laya.ged.handlers.length,1);
  });
  await test('缺少任一管理器跳过该链，其他链路仍完成', async () => {
    for(const name of ['TaskManager','ActivityManager','NewPrivilegeCardManager','WelfareManger','GuildManager','GameGeneralManager']){
      const f=fixture();delete f.managers[name];f.initButtons();const p=f.api.request(true,'button');await f.advance(7000);
      assert.equal(await p,true,name);assert(f.calls.some(c=>c[0]==='salary-day'),name);
    }
  });
  await test('Exit/换账号/管理器重建中止旧轮次，迟到定时器不污染新轮次', async () => {
    for(const kind of ['exit','Self','ActivityManager']){
      const f=fixture();f.initButtons();const old=f.api.request(true,'button');await f.advance(500);
      const stale=[...f.jobs.values()][0].fn,count=f.calls.length;
      if(kind==='exit')f.api.dispose();else f.managers[kind]={};
      await f.advance(7000);assert.equal(await old,false);assert.equal(f.calls.length,count);assert.equal(f.globalState.autoTaskRunning,false);
      if(kind==='exit')f.api.start();const fresh=f.api.request(true,'button');await f.advance(0);stale();
      assert.equal(f.globalState.autoTaskRunning,true);await f.advance(7000);await fresh;assert.equal(f.globalState.autoTaskRunning,false);
    }
  });
  await test('每日仅记整轮走完，个别失败也记日期，同日跳过次日重走', async () => {
    const f=fixture();f.managers.ActivityManager.ReqDrawAllNewJDRwd=()=>{throw Error('ignored');};
    f.daily(100);await f.advance(7000);assert.equal(f.timer.lastTaskDate,100);
    f.daily(100);await f.advance(7000);assert.equal(f.calls.filter(c=>c[0]==='refresh').length,1);
    f.daily(101);await f.advance(7000);assert.equal(f.timer.lastTaskDate,101);assert.equal(f.calls.filter(c=>c[0]==='refresh').length,2);
    f.managers.Self={};f.daily(101);await f.advance(7000);
    assert.equal(f.calls.filter(c=>c[0]==='refresh').length,3,'新账号同日不能继承旧日期');
    f.managers.Self.ClientId=78;f.daily(101);await f.advance(7000);
    assert.equal(f.calls.filter(c=>c[0]==='refresh').length,4,'复用 Self 换账号同日也应触发');
  });
  await test('返回Promise的领取拒绝也被忽略，后续链路执行且没有重复记录', async () => {
    const f=fixture();f.managers.ActivityManager.SendGetNewJDInfoReq=()=>Promise.reject(Error('async-query'));
    f.context._0x1a312f=()=>Promise.reject(Error('async-gift'));f.managers.GameShopManager.CheckGoodsLimit=()=>false;
    f.timer.now=()=>Date.UTC(2026,11,16);
    f.context._0x1e5192.claimSales=[13360001,11578201].map(item_id=>({item_id,time1:'20250101T000000',time2:'20280101T000000'}));
    f.laya.goods=ID=>({ID,pricetype:140,yuanbao:0,tongqian:0,IsInSellTime:true,IsCanBuy:true});
    Object.assign(f.managers.GameShopManager,{IsTargetSaleCountReady:()=>true,IsDailyFreeGoodsCanBuy:()=>true,GetItemPrice:(id,t)=>[t,0]});
    f.initButtons();const p=f.api.request(true,'button');await f.advance(7000);assert.equal(await p,true);
    assert.equal(f.logs.filter(x=>x.includes('async-query')).length,1);assert.equal(f.logs.filter(x=>x.includes('async-gift')).length,2);
    assert.equal(f.calls.filter(c=>c[0]==='drum').length,3);
  });
  process.stdout.write(passed+' auto-task checks passed\n');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
