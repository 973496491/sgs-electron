const {fixture} = require('./auto-task-chain.cjs');
const assert = require('node:assert/strict');
const shared = [['refresh'],['ddz-info'],['jieyue-query'],['tree-query'],['award',1,0,2],['qifu',0],
  ['qifu-new',101,1],['lottery',0],['sign',71,20261021],['lamp',1],['atlas',11],['ddz-award',0,false,true],
  ['jd-task',1],['jd-task',3],['jd-award'],['welfare',1],['jieyue-award'],/* L03: owned tool, formerly ['tree-item',12130101] */['tree-award',12130101]];
const daily = [['card-query'],['wine-query'],['card',1],['card',2],['award',58538,0,2],['daily-sign',3,1],
  ['total-sign',7,5],['wine'],['recruit',8100101,3],['salary-day'],['salary-week'],['drum'],['drum'],['drum']];
const normalize = list => list.map(item=>JSON.stringify(item)).sort();
(async()=>{
  for(const source of ['daily','switch','button','game.end','TASK_VIP','laya.task']){
    const f=fixture(); f.initButtons(); f.addTask(58538);
    f.addTask(3,{CanAward:false}); f.addTask(4,{baseVo:{HaveSelectReward:true}});
    f.context._0x1e5192.taskIds.add(404);
    if(source==='daily') f.daily(100);
    else if(source==='button') f.controls.get('xcClaimsCollect').click();
    else if(source==='laya.task') f.laya.task(true);
    else if(source==='TASK_VIP') f.laya.ged.event(source,true);
    else f.api.request(true,source);
    await f.advance(8000);
    const full=['daily','button','switch'].includes(source);
    assert.deepEqual(normalize(f.calls),normalize(full?[...shared,...daily]:shared),source);
    assert.equal(f.jobs.size,0);
    assert.equal(f.timer.lastTaskDate,source==='daily'?100:undefined);
  }
  process.stdout.write('PASS 6 source request snapshots\n');
})();
