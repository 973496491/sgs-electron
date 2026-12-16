// Actual native method excerpts inside the real unified controller, with wire transport replaced.
const vm=require('node:vm'),assert=require('node:assert/strict');
const {fixture}=require('./auto-task-chain.cjs');
const native=require('./fixtures/auto-claim-native-20261121.json');
function install(f,target,...keys){
  Object.assign(target,vm.runInContext('({'+keys.map(key=>native.methods[key].code).join(',')+'})',f.context));
}
(async()=>{
  const f=fixture(),wire=[],m=f.managers;
  const proxy={M:(id,data)=>wire.push({id,data}),G:message=>wire.push({message})};
  Object.assign(f.context,{
    LOt:native.protocols,Yi:{I:()=>proxy},Pyt:{I:()=>({BlessShopItemID:123})},
    F9t:{I:()=>m.GameGoodsManager},jj:class Donation{},GW:class Recruit{},Om:class Pray{},eN:class WeekSalary{},UY:class Jd{},
    Ho:{PRIZE_BIG:1,EM_LOGIN_PRIZE_BIG_VIP:2,EM_LOGIN_PRIZE_BIG_AND_UP:5},
    uMt:{I:()=>({SubCheckGetInfo:[],Et:(...args)=>wire.push({sign:args})})},
    zOt:{I:()=>({ReportBehavior(){}})},Yz:{CLICK_SIGN_ITEM:1,CLICK_SIGN_TOTALAWARD:2},CGt:{EVENT_CLICK_UPLOAD:1},
  });
  install(f,m.GameGoodsManager,'qifu');m.GameGoodsManager.proxy=proxy;
  install(f,m.BlessNewManager,'qifuNew');m.BlessNewManager.proxy=proxy;
  const dictionary={_maps:{101:{roundId:101}},_objKeys:[],_objDatum:[]};install(f,dictionary,'dictionary');m.BlessNewManager.infoDic=dictionary;
  install(f,m.GuildManager,'drum');m.GuildManager.proxy=proxy;
  install(f,m.GameGeneralManager,'recruit');m.GameGeneralManager.reservePool={Value:false};m.GameGeneralManager.proxy=proxy;
  install(f,m.OfficerManager,'salaryDay','salaryWeek');
  install(f,m.WelfareManger,'tree','treeChop','wine');m.WelfareManger.proxy=proxy;
  install(f,m.ActivityManager,'tll','jdAll','jd');m.ActivityManager.proxy=proxy;
  // December OL dispatch method, with the transport intercepted.
  f.context.Fo=class Sign{};
  const proto=vm.runInContext('(class Login { Et(t,i){t=t||this.checkInfo.length,i=i||Fo.PRIZE_BIG;let s=new Fo;s.bigdays=t,s.reqtype=i,this.proxy.G(s)} }).prototype',f.context);
  delete m.LoginManager.RequestLoginPrize;
  Object.setPrototypeOf(m.LoginManager,proto);
  m.LoginManager.proxy={G:msg=>wire.push({sign:[msg.bigdays,msg.reqtype]})};
  f.initButtons();const p=f.api.request(true,'button');await f.advance(7000);assert.equal(await p,true);
  const byId=id=>wire.filter(x=>x.id===id);
  assert(wire.some(x=>x.message?.GoodsBaseID===123&&x.message.Count===0),'old prayer is free count=0');
  assert.equal(JSON.stringify(byId(native.protocols.CLIENT_QIFU_NEW_DRAW_REQ)[0].data),JSON.stringify({roundId:101,count:1}));
  assert.equal(byId(native.protocols.CLIENT_NEW_TAVERN_GET_STORE_WINE_REQ).length,1);
  assert.equal(byId(native.protocols.CLIENT_OFFICER_GET_DAY_REWARD_REQ).length,1);
  assert.equal(JSON.stringify(byId(native.protocols.CLIENT_CHOP_TREE_REWARD_REQ)[0].data),JSON.stringify({goodId:12130101}));
  assert.equal(JSON.stringify(byId(native.protocols.CLIENT_DDZ_JD_GET_AWARD_REQ_PB)[0].data),JSON.stringify({id:0,is_bp:false,is_all:true}));
  assert(wire.some(x=>x.message?.GoodsBaseId===8100101&&x.message.DrawType===3),'free recruitment type=3');
  assert(wire.some(x=>x.message?.rewardId===0&&x.message.is_all===true&&x.message.is_bp===false),'old military all-reward path');
  assert.equal(wire.filter(x=>x.message?.constructor.name==='Donation').length,3);
  assert.equal(JSON.stringify(wire.filter(x=>x.sign).map(x=>x.sign)),JSON.stringify([[3,1],[7,5]]));
  assert(!f.logs.some(x=>x.includes('] ignored ')),f.logs.join('\n'));
  process.stdout.write('PASS 10 native claim paths, no reward responses\n');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
