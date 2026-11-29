// Unified claim runner with the archived native month/week manager; no account traffic.
const vm=require('node:vm'),assert=require('node:assert/strict');
const {fixture}=require('./auto-task-chain.cjs');
const native=require('./fixtures/new-month-cards-20261110.json');
class Emitter { on(){} off(){} event(){} ClearData(){} }
function setup(options={}){
  const f=fixture(), now=1900000000;
  const task={CanAward:true,CanRewardCount:1,baseVo:{TaskRewardItem:[]}};
  f.taskData.set(58538,task);f.context._0x1e5192.taskIds.add(58538);
  Object.assign(f.context,{
    lmt:Emitter,HNt:{I:()=>({LocalStaticServerTime:now})},
    kNt:{IsStaticSameDay:(a,b)=>Math.floor((a+28800)/86400)===Math.floor((b+28800)/86400)},
    Laya:{Browser:{window:{}}},
    vU:{I:()=>({GetNewCardByType:id=>({ID:id,QuestId:58538,CanOpen:options.open!==false})})},
    JH:{I:()=>({GetBarDataById:()=>({IsOpen:options.open!==false})})},vCt:{NEW_PRIVILEGE:79},
    Y$t:{I:()=>({D:()=>task})},oY:{New_Privilege_Type_Weekly:2,New_Privilege_Type_Monthly:1},
    eNt:{CLIENT_NEW_PRIVILEGE_CARD_DATA_REQ:160118,CLIENT_NEW_PRIVILEGE_CARD_DAILY_REWARD_REQ:160120},
  });
  vm.runInContext(native.manager+';globalThis.NativeMonth=N0t;',f.context);
  const manager=new f.context.NativeMonth();
  manager.cards=[1,2].map(card_id=>({card_id,start_time:now-100,expire_time:now+10000,last_daily_reward_time:0}));
  manager.Ged={ShowProtocolError:(...args)=>f.calls.push(['native-error',...args])};
  const proxy={N(id,data){
    f.calls.push([id,data]);
    if(id===160120){
      if(options.throwFirst&&data.card_id===1)throw Error('card-1');
      if(options.reject)manager.onServerNewPrivilegeCardDailyRewardResp({Protocol:{Id:160121,Data:{ProtoObj:{result:3,card_id:data.card_id}}}});
    }
  }};
  Object.defineProperty(manager,'proxy',{get:()=>proxy});f.managers.NewPrivilegeCardManager=manager;
  return Object.assign(f,{manager,now});
}
let passed=0;
async function test(name,fn){await fn();process.stdout.write('ok '+(++passed)+' - '+name+'\n');}
(async()=>{
  await test('原生ID1月卡/ID2周卡各提交一次，无回包也走完且不回查',async()=>{
    const f=setup();f.initButtons();const p=f.api.request(true,'button');await f.advance(7000);assert.equal(await p,true);
    assert.deepEqual(f.calls.filter(c=>typeof c[0]==='number').map(c=>[c[0],c[1]?.card_id]),[[160118,undefined],[160120,1],[160120,2]]);
    assert.equal(f.calls.filter(c=>c[0]==='award'&&c[1]===58538).length,1);
  });
  await test('第一张卡抛异常或原生处理拒绝都继续第二张与周卡任务',async()=>{
    for(const options of [{throwFirst:true},{reject:true}]){
      const f=setup(options);f.initButtons();const p=f.api.request(true,'daily',100);await f.advance(7000);assert.equal(await p,true);
      assert.deepEqual(f.calls.filter(c=>c[0]===160120).map(c=>c[1].card_id),[1,2]);
      assert(f.calls.some(c=>c[0]==='award'&&c[1]===58538));assert.equal(f.timer.lastTaskDate,100);
    }
  });
  await test('未激活/过期/当天已领/未开放仍按原生资格跳过，不购买或续费',async()=>{
    for(const mode of ['inactive','expired','claimed','closed']){
      const f=setup({open:mode!=='closed'});
      for(const card of f.manager.cards){if(mode==='inactive')card.start_time=0;if(mode==='expired')card.expire_time=f.now;if(mode==='claimed')card.last_daily_reward_time=f.now;}
      f.initButtons();const p=f.api.request(true,'button');await f.advance(7000);assert.equal(await p,true);
      assert.equal(f.calls.filter(c=>c[0]===160120).length,0,mode);
    }
  });
  await test('重复入口合并，无独立数据事件监听或自动失败重放',async()=>{
    const f=setup();f.initButtons();const a=f.api.request(true,'button'),b=f.api.request(true,'TASK_VIP');assert.equal(a,b);
    await f.advance(7000);await a;const count=f.calls.length;await f.advance(600000);assert.equal(f.calls.length,count);assert.equal(f.jobs.size,0);
  });
  await test('关闭统一开关在固定查询间隔内取消，不发送月周卡领奖',async()=>{
    const f=setup();f.initButtons();const p=f.api.request(true,'daily',100);await f.advance(500);f.setEnabled(false);
    await f.advance(7000);assert.equal(await p,false);assert.equal(f.calls.filter(c=>c[0]===160120).length,0);
    assert.equal(f.globalState.autoTaskRunning,false);assert.equal(f.jobs.size,0);
  });
  process.stdout.write(passed+' auto-month checks passed\n');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
