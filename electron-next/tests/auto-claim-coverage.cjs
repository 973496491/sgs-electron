const assert = require('node:assert/strict');
const {fixture} = require('./auto-task-chain.cjs');
function setup(){
  const f=fixture(), m=f.managers, old=m.TaskManager, modern=new Map();
  const current={allTasks:modern,GetServerTaskDataByTaskID:id=>modern.get(id),
    getTaskListFromServer:()=>f.calls.push(['modern']),UpTaskState:ids=>f.calls.push(['progress',...ids])};
  m.ServerProxy={_events:{decodeUserQuestInfoRep:[{caller:{}},{caller:current}]}};
  old.allTasks=f.taskData;
  old.GetServerTaskDataByTaskID=id=>f.taskData.get(id);
  old.GetAllTaskDataByTaskID=id=>f.taskData.get(id)||modern.get(id);
  old.reqTaskProgressByIds=ids=>f.calls.push(['legacy',...ids]);
  const quest=(id,options={})=>modern.set(id,{id,IsNewQusetType:true,HasServerData:true,IsFromServer:true,
    CanAward:true,CanRewardCount:1,completeTimes:0,baseVo:{maxComplete:1},...options});
  f.initButtons();
  const run=async (source='button',during)=>{
    const p=f.api.request(true,source);
    await f.advance(1100);
    during?.();
    await f.advance(8000);
    assert.equal(await p,true);
    assert.equal(f.jobs.size,0);
  };
  return {f,m,old,quest,run,list:key=>f.calls.filter(c=>c[0]===key).map(c=>c.slice(1))};
}
(async()=>{
  {
    const {f,quest,run,list}=setup();
    f.context._0x1e5192.taskIds=new Set([1,'1',40,70,71]);
    f.addTask(2);f.context._0x1e5192.taskIds.delete(2);
    f.addTask(3,{baseVo:{TaskRewardItem:[{ItemID:77},{items:[{ItemID:98}]}]}});
    f.addTask(4,{baseVo:{TaskRewardItem:[{ItemName:'抵价券'}]}});
    f.addTask(5,{baseVo:{TaskRewardItem:[{ItemID:123}]}}); // unknown name is not a coupon
    f.addTask(6,{IsFromServer:false});
    quest(10);quest(11,{CanRewardCount:0});quest(12,{CanRewardCount:0,baseVo:{maxComplete:2}});
    quest(13,{baseVo:{prevTask:1}});quest(14,{TaskConditions:[{reqType:30}]});
    quest(15,{HasExpired:true});quest(16,{HasServerData:false});quest(17,{IsBuyTask:true});
    quest(18,{baseVo:{HaveSelectReward:true}});quest(19,{baseVo:{name:'回归奖励'}});
    quest(20,{CanRewardCount:3,baseVo:{maxComplete:5}});
    f.addTask(40);quest(40);
    await run('button',()=>quest(70));
    assert.deepEqual(list('modern'),[[]]);
    assert.deepEqual(list('award').sort((a,b)=>a[0]-b[0]),[[1,0,2],[2,0,2],[5,0,2],[10,0,1],[11,0,0],[20,0,3]]);
  }
  {
    const {f,m,run,list}=setup();
    f.globalConfig.autoSignSkipSwitch=true;
    m.Self.OfficerLevel=9;
    const login=m.LoginManager;
    Object.assign(login,{CheckInfo:[1,2,3,4],SubCheckGetInfo:[1],TotalSignNum:4});
    f.context._0x1e5192.signAwards=[
      {month:12,loginday:1,goods:'100011,1',officer:9},
      {month:12,loginday:2,goods:'9020101,1',officer:9},
      {month:12,loginday:3,goods:'9012345,1'},
      {month:12,loginday:4,goods:'100011,1',doubleVipLevel:6,totalRewards:'100011,1'},
      {month:12,loginday:5,goods:'100011,1'},{month:11,loginday:2,goods:'100011,1'}];
    await run('button',()=>login.SubCheckGetInfo.push(2));
    assert.deepEqual(list('daily-sign'),[[2,1],[4,1]]);
    assert.deepEqual(list('extra-sign'),[[1,2],[2,2]]);
    assert.deepEqual(list('total-sign'),[[4,5]]);
    login.signDataInit=false; await run();
    assert.equal(list('daily-sign').length,2);
  }
  {
    const {m,run,list}=setup(), a=m.ActivityManager;
    a.NewFestivalSignDataDic._maps[72]={id:72,awards:[{date:20261021}]};
    a.NewFestivalSignDataDic._maps[123]={id:123,awards:[{date:20261021},{date:20261021},{date:20261022}]};
    a.NewFestivalSignDataDic._maps[124]={id:124,awards:[{date:20261021}]};
    a.NewFestivalSignNeedShow=id=>id!==124;
    a.FestivalSignConfigDic=new Map([[7,{id:7,awards:[{days:1},{days:2}]}]]);
    a.FestivalSignNeedShow=()=>true;
    a.GetFestivalSignData=()=>({AwardCanGet:()=>true,AwardHadGet:d=>d===2});
    a.SendClientFestivalSignGetRewardReq=(...args)=>m.out.push(args);
    a.AccumlateSignConfigDic=[{id:8,awards:[{day:3},{day:4}]}];
    a.AccumlateSignNeedShow=()=>true;
    a.GetAccumlateAwdState=(_,r)=>r.day===3?2:1;
    a.SendNewClientAccumlateSignGetRewardReq=(...args)=>m.out.push(args);
    m.out=[];
    await run('game.end');
    assert.deepEqual(list('sign'),[[71,20261021],[72,20261021],[123,20261021]]);
    assert.deepEqual(m.out,[[7,1],[8,3]]);
    assert.deepEqual(list('daily-sign'),[]);
  }
  {
    const {m,quest,run,list}=setup();
    quest(99);
    m.WelfareManger.CurPubCommonVo={NewDayQuestId1:1,NewDayQuestId2:99,NewWeekQuestId:99};
    await run('game.end');
    assert.deepEqual(list('legacy'),[[1]]);assert.deepEqual(list('progress'),[[99]]);
    assert.deepEqual(list('award'),[[1,0,2],[99,0,1]]);
    assert.deepEqual(list('wine-query'),[]);
    m.WelfareManger.JgqyuserInfo.CurrentStoreWineCount=0;
    await run();assert.deepEqual(list('wine'),[]);
    m.WelfareManger.JgqyuserInfo={CurrentStoreWineCount:1,IsBuyStoreWine:()=>false};
    await run();assert.deepEqual(list('wine'),[]);
  }
  process.stdout.write('PASS task union, exclusions, sign, festival and tavern scenarios\n');
})();
