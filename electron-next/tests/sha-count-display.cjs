// Executes real native quota/popup methods with the production display controller.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const native = require('./fixtures/sha-count-native-20261120.json');
const src = key => native.pieces[key].source;
const scriptPath = process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js');
const script = fs.readFileSync(scriptPath, 'utf8');
const begin = script.indexOf('  // BEGIN GENERATED MODULE: sha-count');
const end = script.indexOf('  // END GENERATED MODULE: sha-count', begin);
assert(begin >= 0 && end > begin);
const createDisplay = vm.runInNewContext(script.slice(begin, end) + '\ncreateShaCountDisplay;');
class Node {
  constructor() { this.children = []; this.visible = true; this.alpha = 1; this.x = this.y = 0; this.scaleX = this.scaleY = 1; }
  size(w, h) { this.width = w; this.height = h; return this; }
  pos(x, y) { this.x = x; this.y = y; return this; }
  addChild(node) { node.parent = this; this.children.push(node); return node; }
  addDrawChild(node) { return this.addChild(node); }
  removeSelf() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); this.parent = null; }
  destroy() { this.destroyed = true; this.removeSelf(); this.children.forEach(node => node.destroy()); }
}
function fixture() {
  const tasks = new Map(), logs = [], clearedTweens = [], listeners = new Map(); let serial = 0;
  let gameFacadeAvailable = true, debugEnabled = true;
  const events = {
    addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); },
    removeEventListener(name, fn) { listeners.get(name)?.delete(fn); },
    dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); }
  };
  const setTimeout = (fn, ms) => { const id = ++serial; tasks.set(id, { fn, ms }); return id; };
  const clearTimeout = id => tasks.delete(id);
  const engine = {
    timer: {
      once(ms, owner, fn, args) { const id = ++serial; tasks.set(id, { ms, owner, fn: () => fn.apply(owner, args || []), original: fn }); },
      clear(owner, fn) { for (const [id, task] of tasks) if (task.owner === owner && task.original === fn) tasks.delete(id); }
    },
    Tween: { to(node, values) { Object.assign(node, values); }, clearAll(node) { clearedTweens.push(node); } }
  };
  const rE = { DATA_CANNOT_USE_SHA: 1, DATA_CANNOT_USE_SPECIAL_SHA: 324,
    GetNewState: () => ({ Value: 0, Targets: null }) };
  const mF = { SET_SHA_CNT: 'SET_SHA_CNT', UPDATE_SHA_CNT: 'UPDATE_SHA_CNT' };
  const context = { rE, mF, Zni: { SelfSeatIndex: 0 }, Laya: engine, _F: { DEAL: 4 },
    yP: { AVATAR_MAX_HEIGHT: 172 }, j_: Node, z_: Node, Gkt: { SIMSUN: 'SimSun' },
    ZOt: { GetRes: key => key }, $_: { Create(...args) { return args.at(-1).addDrawChild(new Node()); } },
    console: { log() { throw Error('native popup endpoint was not disconnected'); } } };
  class NativeEvent {constructor(type,seat){this.type=type;this.Seat=seat;}}
  Object.assign(NativeEvent,mF);
  Object.assign(context,{mF:NativeEvent,UGt:{SHA:1},_F:{INIT:0,START:1,DEAL:4,DISCARD:5,OVER:6,CLEARUP:7},
    zOt:{I:()=>({ActionCount(){}})},nGt:{DEAL:'deal'},jK:{I:()=>({ShowNewbieCardTip:false})},B9t:{I:()=>({CloseWindow(){}})},
    lt:{F:(template,...values)=>String(template).replace(/\{(\d+)\}/g,(_,i)=>values[i])},
    POt:{M_FRIEND_TXT:'<br>{0}',ShaCountTip:'出杀无次数限制',ShaCountTip1:'出杀次数：{1}'}});
  context.Zni.IsViewerOrReplay=()=>false;context.Zni.IsOpenAiAutoSelect=()=>false;
  context.Zni.ClearUsedCardAfterThisTurnNodeList=()=>{};context.dt={I:()=>({event(){}})};engine.Browser={now:()=>1000};
  const Seat = vm.runInNewContext('(class {'+['roundAccessors','activeAccessors','getState','seatCounters','hasEquip','optTip','roundState'].map(src).join('\n')+'})',context);
  const Info = vm.runInNewContext('('+src('shaInfo')+')',context);
  const Bar = vm.runInNewContext('(class {constructor(){this.txtOptMsg={innerHTML:"",contextWidth:100,destroyed:false};this.width=600;} '+src('barOperateMessage')+' Update(t){if(t)this.OperateMessage=t;} Reset(){this.OperateMessage="";}})',context);
  const Self = vm.runInNewContext('(class {'+src('selfUpdateBar')+src('clickSha')+'})',context);
  const HIs = vm.runInNewContext(`(class {
    constructor(){ this.textSprite=new j_(); this.originColor='#DF9845';this.zeroColor='#b3b3b3';
      this.x=10;this.y=20;this.scaleX=this.scaleY=1;this.shaCntOriginY=20;this.shaPartMoveY=30;
      this.shaCntMoveTime=.15;this.shaCntShow=false;this.shaCntOut=false;this.shaOldCnt=null;
      this.createShaCntPart(); }
    ${['uiCreate','uiShow','uiUpdate','uiSetText','uiHide','uiSetVisible','uiClear'].map(src).join('\n')}
    showCntChangeEff(){ throw Error('native number animation was not disconnected'); }
    layout(){ this.shaCntPart.pos(999,999); return 'layout-result'; }
    ReconnectClear(){this.clearShaPart();return 'reconnect-result';}
    clear(){this.destroyed=true;}
  })`, context);
  const Popup = vm.runInNewContext(`(class {${src('uiPopupEvents')}})`, { ...context, HIs });
  const popup = Object.fromEntries(Object.getOwnPropertyNames(Popup.prototype).filter(name => name !== 'constructor').map(name => [name, Popup.prototype[name]]));
  const Skill = vm.runInNewContext(`(class extends Base {${src('skillResponse')}})`, {
    ...context, Base: class { UpdateRoleDataResponse() {} }
  });
  function makeSeat(index, values = [0, 2]) {
    const seat = new Seat(), map = new Map(), events = new Map();
    if (values) map.set(1, { Value: 1, Targets: values });
    Object.assign(seat, { Index: index, IsSelf: index === 0, IsFull: true, IsLegalOperable: true, IsDead: false, RoundState: 4,
      equipCards: {}, HasNoRangeVirtualEquipSkill: () => false,
      SeatStateDic: null, seatStateDic: { has: id => map.has(id), getNumberKey: id => map.get(id), addNumberKey: (id, value) => map.set(id, value) },
      on(name, owner, fn) { if (!events.has(name)) events.set(name, []); events.get(name).push({ owner, fn }); },
      event(name, args) { for (const item of events.get(name) || []) item.fn.apply(item.owner, args || []); },
      UpdateState(id, value, targets) { map.set(id, { Value: value, Targets: targets }); return 'state-result'; },
      _testExcuteRoundState(value) { this.RoundState = value; if (value === 4) this.showShaCntInfo(); return 'phase-result'; }
    });
    Object.defineProperty(seat, 'SeatStateDic', { get: () => seat.seatStateDic });
    seat.index=index;seat.HasActivatedGeneralSkill=()=>false;seat.HasSkill=()=>false;seat.hasGeneralSkillById=()=>false;
    seat.delayDeleteSkillS=[];seat.ClearRoundShowCardState=()=>{};seat.clearSkillState=()=>{};seat.GetCardActiveTipByState=()=>'';
    seat.shaInfo=new Info(seat);seat.shaInfo.Clear();seat.updateShaCnt();
    return { seat, map, events };
  }
  function makeUI(model, self) {
    const top = self ? { textSprite: new Node(), x: 30, y: 50, scaleX: 1, scaleY: 1,
      layout() { return 'self-layout-result'; }, clear() { this.destroyed = true; } } : new HIs();
    const ui = { seat: model.seat, otherTopManager: top, ...popup,
      Seat_Equipment() { return 'equipment-result'; }, Seat_Unequipment() { return 'unequipment-result'; },
      setSeatPos(x, y) { top.x = x; top.y = y; return 'seat-position-result'; },
      destroy() { this.destroyed = true; top.clear(); } };
    if(self){const descriptors=Object.getOwnPropertyDescriptors(Self.prototype);delete descriptors.constructor;Object.defineProperties(ui,descriptors);
      ui.Ai=new Bar();ui.cardContainer={SelectContext:{Purpose:'deal',Message:'请选择要使用的牌',CardSelector:{SelectComplete:true,SelectedCount:0}}};
      Object.assign(ui,{EndSelectTargetSeat(){this.selectSeatContext=null;},eventPreselectCard(){},
        startSelectTargetSeat(card,skill){this.selectSeatContext={Card:card,Skill:skill,TargetSelector:{TargetSeatIDs:[]}};},
        showAOEBtn(){},processHarmConductionAndFireHurt(){},event(){},getDealCardMsg:()=> '请选择要使用的牌',canelAOEAndReoverBar(){}});}
    model.seat.on('SET_SHA_CNT' , ui, ui.onSetShaCnt);
    model.seat.on('UPDATE_SHA_CNT', ui, ui.onUpdateShaCnt);
    return ui;
  }
  const models = [makeSeat(0), makeSeat(1), makeSeat(2)], uis = models.map((model, i) => makeUI(model, i === 0));
  let scene = { SelfSeatUi: uis[0], Manager:{currentRoundSeatID:1,IsGameOver:false}, seatContainer: { seatUIs: uis, InitSeatUis() { return 'seat-init-result'; } } };
  const feature = createDisplay({ getScene: () => gameFacadeAvailable ? scene : null, getCurrentScene: () => scene,
    getEngine: () => engine, events, isDebugEnabled: () => debugEnabled, setTimeout, clearTimeout,
    log(event, value) { logs.push({ event, ...value }); } });
  function tick(maxMs = Infinity) {
    const batch = [...tasks].filter(([, task]) => task.ms <= maxMs);
    for (const [id, task] of batch) { tasks.delete(id); task.fn(); }
  }
  function root(ui) { return ui.otherTopManager.shaCntPart || ui.otherTopManager.textSprite.children.find(n => n.width === 152 && n.height === 24); }
  function text(i = 0) {
    const node = root(uis[i]), num = node?.children[1];
    return num ? num.children[1].innerHTML + num.children[2].innerHTML : null;
  }
  function send(i, raw, max = 2, infinite = false) {
    new Skill().UpdateRoleDataResponse({ IsSpell: true, Datas: [1, raw, max, 0, 0, infinite ? 9999 : 0, 0] }, models[i].seat);
  }
  function equip(i, enabled, invalid = false) {
    models[i].seat.equipCards = enabled ? { weapon: { Equipped: true, HasSkill: id => id === 23,
      FirstSkill: { IsInvalid: () => invalid } } } : {};
    uis[i][enabled ? 'Seat_Equipment' : 'Seat_Unequipment']({ Cards: [] });
  }
  function turn(i,phase=4){scene.Manager.currentRoundSeatID=i;models[i].seat.ExcuteRoundState(phase);}
  function click(selected=true){const ui=uis[0],skill={ID:1,ActiveTip:'请选择1名角色, 作为杀的目标',RefreshOperateWhenSelectedCard:()=>false};
    const card={CardId:42,FirstSkillId:1,FirstSkill:skill};Object.assign(ui.cardContainer.SelectContext.CardSelector,
      {SelectComplete:true,SelectedCount:selected?1:0,FirstSelectedCard:selected?card:null,LastSelectedCard:selected?card:null});
    models[0].seat.shaInfo.RefreshCount();ui.dealCardOptAfterCardSelectChanged({Selected:selected,Card:card});}
  return { feature, models, uis, tasks, logs, engine, clearedTweens, tick, root, text, send, equip, makeSeat, makeUI, Bar,turn,click,hint:()=>uis[0].Ai.txtOptMsg.innerHTML,
    scene: () => scene, setScene: value => { scene = value; }, events, listeners, setTimeout, clearTimeout,
    setGameFacade: value => { gameFacadeAvailable = value; }, setDebug: value => { debugEnabled = value; } };
}
let passed = 0;
function test(name, run) { const h = fixture(); run(h); passed++; process.stdout.write('PASS ' + name + '\n'); }
const PROMPT = '请选择1名角色, 作为杀的目标';
const start = h => { h.feature.mount(); h.tick(0); };
const own = h => { start(h); h.turn(0); };
const hintIs = (h, suffix) => assert.equal(h.hint(), PROMPT + suffix);
test('factory and main script keep the current version', () => {
 const factory = require('../src/features/sha-count.js');
 assert.ok(createDisplay.toString().replace(/\r\n/g, '\n').replace(/^  /gm, '') === factory.toString().replace(/\r\n/g, '\n'), 'generated factory differs from source');
 assert.ok(script.includes('// @version      ' + require('../version.json').version));
});
test('self creates no floating UI and only current other actor is visible', h => {
 start(h); assert.equal(h.root(h.uis[0]), undefined); assert.equal(h.uis[0].otherTopManager.textSprite.children.length, 0);
 assert.equal(h.root(h.uis[1]).visible, true); assert.equal(h.root(h.uis[2]).visible, false);
});
test('native selected-Sha callback and action-bar setter produce the requested prompt', h => {
 own(h); h.send(0, 1); h.click(); hintIs(h, '(1/2)'); assert(!h.hint().includes('<br>'));
});
test('fresh ordinary maximum one shows zero used', h => { own(h); h.send(0,0,1); h.click(); hintIs(h,'(0/1)'); });
test('own turn shows no floating role counters', h => {
 own(h); h.click(); assert.equal(h.root(h.uis[1]).visible,false); assert.equal(h.root(h.uis[2]).visible,false);
});
test('new actor immediately replaces old actor despite stale DEAL fields', h => {
 start(h); h.turn(2); assert.equal(h.models[1].seat.RoundState,4);
 assert.equal(h.root(h.uis[1]).visible,false); assert.equal(h.root(h.uis[2]).visible,true);
});
test('only native DEAL phase permits a persistent panel', h => {
 start(h); for(const phase of [1,2,5,6,7]){h.turn(1,phase);assert.equal(h.root(h.uis[1]).visible,false);}
 h.turn(1,4);assert.equal(h.root(h.uis[1]).visible,true);
});
test('ambiguous actor without manager state shows no panels', h => {
 start(h);delete h.scene().Manager.currentRoundSeatID;h.feature.request();h.tick(0);
 assert.equal(h.root(h.uis[1]).visible,false);assert.equal(h.root(h.uis[2]).visible,false);
});
test('unique native DEAL seat is a readonly fallback', h => {
 delete h.scene().Manager.currentRoundSeatID;h.models[0].seat.RoundState=0;h.models[2].seat.RoundState=0;
 start(h);assert.equal(h.root(h.uis[1]).visible,true);
});
test('non-Sha prompt is preserved', h => {
 own(h);h.uis[0].selectSeatContext={Skill:{ID:8}};h.uis[0].Ai.OperateMessage='请选择决斗目标';assert.equal(h.hint(),'请选择决斗目标');
});
test('native deselection removes the suffix', h => {own(h);h.click();h.click(false);assert.equal(h.hint(),'请选择要使用的牌');});
test('clicking, switching target and canceling never consumes or resets used quota', h => {
 own(h);h.click();hintIs(h,'(0/2)');h.uis[0].selectSeatContext.TargetSelector.TargetSeatIDs=[2];
 h.uis[0].UpdateButtonBar(PROMPT);hintIs(h,'(0/2)');h.click(false);h.click();hintIs(h,'(0/2)');
 assert.equal(h.models[0].map.get(1).Targets[0],0);
 h.send(0,1);hintIs(h,'(1/2)');h.click(false);h.click();hintIs(h,'(1/2)');
 h.uis[0].selectSeatContext.TargetSelector.TargetSeatIDs=[1];h.uis[0].UpdateButtonBar(PROMPT);hintIs(h,'(1/2)');
 assert.equal(h.models[0].map.get(1).Targets[0],1);h.send(0,2);hintIs(h,'(2/2)');
});
test('repeated target updates do not duplicate fractions', h => {
 own(h);h.click();h.uis[0].UpdateButtonBar(h.hint());h.uis[0].OperateMessage=h.hint();hintIs(h,'(0/2)');
});
test('quota and maximum update an existing selected prompt', h => {
 own(h);h.click();h.send(0,1);hintIs(h,'(1/2)');h.send(0,1,3);hintIs(h,'(1/3)');
});
test('crossbow incrementing raw count keeps ordinary numerator', h => {
 own(h);h.send(0,1);h.click();h.equip(0,true);hintIs(h,'(1/∞)');h.send(0,3);hintIs(h,'(1/∞)');
 h.equip(0,false);hintIs(h,'(1/2)');h.send(0,4);hintIs(h,'(2/2)');
});
test('crossbow nonincrementing raw count is supported', h => {
 own(h);h.send(0,1);h.click();h.equip(0,true);h.send(0,1);hintIs(h,'(1/∞)');h.equip(0,false);h.send(0,2);hintIs(h,'(2/2)');
});
test('raw rollback after crossbow restores the server baseline', h => {
 own(h);h.send(0,1);h.click();h.equip(0,true);h.send(0,3);h.equip(0,false);h.send(0,1);hintIs(h,'(1/2)');
});
test('server infinity and invalid equipment have independent meaning', h => {
 own(h);h.click();h.equip(0,true,true);hintIs(h,'(0/2)');h.send(0,0,2,true);hintIs(h,'(0/∞)');
});
test('native target/card exemptions can affect the selected hint denominator', h => {
 own(h);h.click();const info=h.models[0].seat.shaInfo;info.SpecifyTargets=[2];
 h.uis[0].selectSeatContext.TargetSelector.TargetSeatIDs=[2];h.uis[0].Ai.OperateMessage=PROMPT;hintIs(h,'(0/∞)');
 h.uis[0].selectSeatContext.TargetSelector.TargetSeatIDs=[1];h.uis[0].Ai.OperateMessage=PROMPT;hintIs(h,'(0/2)');
 info.AddUnlimitCardId(42);h.uis[0].Ai.OperateMessage=PROMPT;hintIs(h,'(0/∞)');
});
test('view-as-Sha context and virtual selector are recognized', h => {
 own(h);h.uis[0].selectSeatContext={Skill:{ID:33,AvatarSkills:[1]},TargetSelector:{TargetSeatIDs:[]}};
 h.uis[0].Ai.OperateMessage=PROMPT;hintIs(h,'(0/2)');h.uis[0].selectSeatContext=null;
 h.uis[0].cardContainer.SelectContext.CardSelector.VirtualFirstSkill={ID:1};h.uis[0].Ai.OperateMessage=PROMPT;hintIs(h,'(0/2)');
});
for (const mode of ['show', 'discard']) test('FuYao 4034 '+mode+' preserves native selection prompts', h => {
 own(h);
 const ui=h.uis[0], selected=[];
 let reads=0;
 const selector={
   Skill:{ID:4034}, get SelectComplete(){return selected.length>=0 && selected.length<=4;},
   get SelectedCount(){return selected.length;}, get LastSelectedCard(){return selected.at(-1) || null;},
   get VirtualFirstSkill(){reads++;return this.LastSelectedCard.FirstSkill;}
 };
 ui.cardContainer.SelectContext={Purpose:'general',CardSelector:selector};
 // Native OnTouchSkill processes the tip before installing TouchSkill_Result.
 const tip=mode==='show'?'请选择要展示的牌':'请选择要弃置的牌';
 const msg=ui.seat.ProcessShaInfoToOptMsg(tip);
 assert(msg.startsWith(tip));assert.equal(reads,0);
 selected.push({CardId:42,FirstSkill:{ID:1}},{CardId:43,FirstSkill:{ID:1}});
 ui.Ai.OperateMessage=tip;assert.equal(h.hint(),tip);
 assert.equal(reads,0);
});
test('a broken selector cannot interrupt native tip processing', h=>{
 own(h);
 h.uis[0].cardContainer.SelectContext={get CardSelector(){throw Error('stale selector');}};
 assert(h.models[0].seat.ProcessShaInfoToOptMsg('native').startsWith('native'));
});
test('response and inactive turn do not get custom fractions', h => {
 own(h);h.click();h.models[0].seat.lastAskSkill={};h.feature.request();h.tick(0);assert.equal(h.hint(),PROMPT);
 h.models[0].seat.lastAskSkill=null;h.turn(1);h.uis[0].Ai.OperateMessage=PROMPT;assert.equal(h.hint(),PROMPT);
});
test('leaving play phase restores base and does not resurrect a cleared hint', h => {
 own(h);h.click();h.turn(0,5);assert.equal(h.hint(),PROMPT);h.uis[0].Ai.OperateMessage='';h.send(0,1);assert.equal(h.hint(),'');
});
test('unknown data stays unknown without lazy state creation', h => {
 own(h);h.click();h.models[0].map.delete(1);h.uis[0].Ai.OperateMessage=PROMPT;
 hintIs(h,'(—/—)');assert.equal(h.models[0].map.has(1),false);
});
test('captured old transient handlers cannot show inactive roles', h => {
 start(h);h.send(2,1);h.tick();h.tick();h.uis[2].otherTopManager.ShowShaCntPart();assert.equal(h.root(h.uis[2]).visible,false);
 assert.equal([...h.tasks.values()].some(task=>task.ms===2000),false);
});
test('captured native hide is canceled on active role', h => {
 const top=h.uis[1].otherTopManager;h.engine.timer.once(2000,top,top.hideShaCntPart);start(h);h.tick();assert.equal(top.shaCntPart.alpha,1);
});
test('other actor uses used quota and native position without changing its remaining getter', h => {
 start(h);h.send(1,1);assert.equal(h.text(1),'1/2');assert.equal(h.models[1].seat.ShaCount,1);
 assert.deepEqual([h.root(h.uis[1]).x,h.root(h.uis[1]).y],[7,212]);
});
test('dead or hidden active role is hidden', h => {
 start(h);h.models[1].seat.IsDead=true;h.feature.request();h.tick(0);assert.equal(h.root(h.uis[1]).visible,false);
 h.models[1].seat.IsDead=false;h.models[1].seat.IsHide=true;h.feature.request();h.tick(0);assert.equal(h.root(h.uis[1]).visible,false);
});
test('action-bar reconstruction replaces its setter owner once', h => {
 own(h);h.click();const old=h.uis[0].Ai;h.uis[0].Ai=new h.Bar();h.feature.request();h.tick(0);
 assert.equal(Object.hasOwn(old,'OperateMessage'),false);h.uis[0].Ai.OperateMessage=PROMPT;hintIs(h,'(0/2)');
});
test('alternate native selector prompt receives the same fraction', h => {
 own(h);h.uis[0].spellSelector=new h.Bar();h.feature.request();h.tick(0);h.click();h.uis[0].spellSelector.OperateMessage=PROMPT;
 assert.equal(h.uis[0].spellSelector.txtOptMsg.innerHTML,PROMPT+'(0/2)');
});
test('late selector creation does not erase the first selected-Sha hint', h => {
 own(h);h.click();h.uis[0].spellSelector=new h.Bar();h.click();hintIs(h,'(0/2)');
 h.uis[0].spellSelector.OperateMessage=PROMPT;assert.equal(h.uis[0].spellSelector.txtOptMsg.innerHTML,PROMPT+'(0/2)');
 h.uis[0].UpdateButtonBar(h.hint());hintIs(h,'(0/2)');
});
test('stop restores owned text and original accessor', h => {
 own(h);h.click();h.feature.stop();assert.equal(h.hint(),PROMPT);assert.equal(Object.hasOwn(h.uis[0].Ai,'OperateMessage'),false);
});
test('later setter and external message survive disposal', h => {
 own(h);h.click();const bar=h.uis[0].Ai,previous=Object.getOwnPropertyDescriptor(bar,'OperateMessage');
 const later=function(value){return previous.set.call(this,value);};Object.defineProperty(bar,'OperateMessage',{...previous,set:later});
 bar.txtOptMsg.innerHTML='外部提示';h.feature.dispose();assert.equal(Object.getOwnPropertyDescriptor(bar,'OperateMessage').set,later);assert.equal(h.hint(),'外部提示');
});
test('external direct message is not overwritten on cleanup', h => {
 own(h);h.click();h.uis[0].Ai.txtOptMsg.innerHTML='新消息';h.feature.stop();assert.equal(h.hint(),'新消息');
});
test('native text failures keep native exception behavior', h => {
 own(h);h.click();Object.defineProperty(h.uis[0].Ai.txtOptMsg,'innerHTML',{configurable:true,set(){throw Error('native text failed');}});
 assert.throws(()=>{h.uis[0].Ai.OperateMessage=PROMPT;},/native text failed/);
});
test('late native action bar recovers without a permanent poll', h => {
 const bar=h.uis[0].Ai;h.uis[0].Ai=null;start(h);h.uis[0].Ai=bar;h.tick();h.turn(0);h.click();hintIs(h,'(0/2)');
});
test('quota messages can activate without legacy game.start', h => {
 h.feature.onMessage('GsCUpdateRoleDataExNtf');h.tick(0);assert.equal(h.root(h.uis[1]).visible,true);
});
test('actual host bootstrap uses current-scene fallback', h => {
 const a=script.indexOf('  const shaCountDisplay = createShaCountDisplay({'),b=script.indexOf('  // 非国战场上势力数',a);
 h.events.XC={isDebug:true};vm.runInNewContext(script.slice(a,b),{createShaCountDisplay:createDisplay,laya:{gamescene:null,scene:h.scene()},Laya:h.engine,window:h.events,
 setTimeout:h.setTimeout,clearTimeout:h.clearTimeout,appendLocalSkinDebugLine(text,force,channel){assert.equal(force,false);assert.equal(channel,'debug');}});
 h.tick(0);assert.equal(h.root(h.uis[1]).visible,true);
});
test('debug describes hint mode and a single active panel', h => {
 start(h);h.logs.length=0;const r={source:'debug-open',handled:false};h.events.dispatchEvent({type:'xc:sha-count-diagnose',detail:r});
 const snapshot=h.logs.find(line=>line.event==='inspect');assert.equal(r.handled,true);assert.equal(snapshot.entryCount,3);
 assert.equal(snapshot.entries[0].mode,'selection-hint');assert.equal(snapshot.entries[1].visible,true);assert.equal(snapshot.entries[2].visible,false);
});
test('debug off remains silent', h => {
 start(h);h.logs.length=0;h.setDebug(false);const r={handled:false};h.events.dispatchEvent({type:'xc:sha-count-diagnose',detail:r});assert.equal(h.logs.length,0);assert.equal(r.handled,false);
});
test('end and dispose reject stale messages and preserve clean text', h => {
 own(h);h.click();h.feature.stop('game.end');h.feature.onMessage('GsCUpdateRoleDataExNtf');h.tick(0);assert.equal(h.tasks.size,0);assert.equal(h.hint(),PROMPT);
 h.feature.dispose();assert.equal(h.listeners.get('xc:sha-count-diagnose').size,0);
});
test('host keeps actual activation and diagnostics wiring',()=>{
 for(const token of ['shaCountDisplay.mount();','shaCountDisplay.start("game.start");','shaCountDisplay.onSceneReady("seat-ready");','shaCountDisplay.onMessage(rn)','shaCountDisplay.stop(n ? "game.reset" : "game.end");','xc:sha-count-diagnose'])assert.ok(script.includes(token),token);
});
process.stdout.write(passed+' sha-count display checks passed\n');
