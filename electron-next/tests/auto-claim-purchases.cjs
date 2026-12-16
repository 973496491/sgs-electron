const assert = require('node:assert/strict');
const {fixture} = require('./auto-task-chain.cjs');
const ids=[13360001,11578201];
async function simulate(change) {
  const f=fixture(), m=f.managers, bag=m.GameGoodsManager, shop=m.GameShopManager;
  m.Self.TotalYuanBao=100;
  const gift={pricetype:140,yuanbao:0,tongqian:0,IsInSellTime:true,IsCanBuy:true};
  const sales=ids.map(item_id=>({item_id,time1:'20250101T000000',time2:'20280101T000000'}));
  f.context._0x1e5192.claimSales=sales;
  f.timer.now=()=>Date.UTC(2026,11,16);
  const tool={ID:12130101,yuanbao:100,tongqian:0,IsCanBuy:true,IsInSellTime:true};
  f.laya.goods=id=>ids.includes(id)?{...gift,ID:id}:tool;
  Object.assign(shop,{CheckGoodsLimit:()=>false,IsTargetSaleCountReady:()=>true,IsDailyFreeGoodsCanBuy:()=>true,
    GetItemPrice:(id,t)=>[t,0],SendCcGoodsHaveBuyCountReqV2:list=>assert.deepEqual([...list],ids)});
  bag.GetGoodsNumByBaseID=()=>0;
  change({bag,shop,tool,gift,sales,m,f});
  f.initButtons(); const p=f.api.request(true,'button'); await f.advance(9000); assert.equal(await p,true);
  assert.equal(m.WelfareManger.handlers.length,0);
  assert(f.calls.some(c=>c[0]==='jieyue-award'));
  return name=>f.calls.filter(c=>c[0]===name);
}
(async()=>{
  const owned=await simulate(({bag})=>bag.GetGoodsNumByBaseID=()=>1);
  assert.equal(owned('tree-item').length,0);assert.deepEqual(owned('tree-award'),[['tree-award',12130101]]);
  assert.deepEqual(owned('free-gift'),ids.map(id=>['free-gift',true,id,1]));
  for(const change of [({bag})=>bag.SelfBagFinished=false,({bag})=>bag.GetGoodsNumByBaseID=()=>undefined,
    ({tool})=>tool.yuanbao=99,({tool})=>tool.tongqian=1,({m})=>m.Self.TotalYuanBao=50,
    ({m})=>m.WelfareManger.ReqJbpInfo=()=>{},({f})=>f.context._0x1e5192.treeAwards=[]]){
    const calls=await simulate(change);
    assert.equal(calls('tree-item').length+calls('tree-award').length,0);
  }
  const delayed=await simulate(()=>{});
  assert.deepEqual(delayed('tree-item'),[['tree-item',12130101]]);assert.equal(delayed('tree-award').length,0);
  const delivered=await simulate(({bag,shop})=>shop.BuySingleItem=()=>{bag.GetGoodsNumByBaseID=()=>1;});
  assert.equal(delivered('tree-award').length,1);
  for(const change of [({gift})=>gift.yuanbao=1,({gift})=>gift.ConsumeItemCount=1,({gift})=>gift.pricetype=2,
    ({shop})=>shop.GetItemPrice=(id,t)=>[t,1],({gift})=>gift.IsInSellTime=false,({shop})=>shop.CheckGoodsLimit=()=>true,
    ({shop})=>shop.IsTargetSaleCountReady=()=>false,({f})=>f.laya.goods=()=>null,({sales})=>sales.length=0]){
    assert.equal((await simulate(change))('free-gift').length,0);
  }
  process.stdout.write('PASS tree inventory, purchase guards and both free gifts\n');
})();
