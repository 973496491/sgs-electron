// Purchase checks stay with the native adapter, including for a replacement plugin.
module.exports = function createAutoClaimsClient({ laya, data, timer, buyGift }) {
  function treePlan(self) {
    const welfare = laya.class("WelfareManger"), bag = laya.class("GameGoodsManager");
    const tree = welfare?.JbpUserData, rows = data.treeAwards;
    if (!tree || !Array.isArray(rows) || bag?.SelfBagFinished !== true ||
        laya.class("BlessManager")?.FreeBlessItemEnough !== true) return;
    const row = rows.find(x => x.grade === tree.Level);
    if (!Number.isSafeInteger(row?.buyItem) || row.buyItem <= 0) return;
    const id = row.buyItem, stock = bag.GetGoodsNumByBaseID(id);
    const tool = stock > 0 ? id : welfare.GetKanShuPropID();
    if (tool && rows.some(x => x.buyItem === tool) && bag.GetGoodsNumByBaseID(tool) > 0)
      return { welfare, tree, tool };
    if (stock !== 0 || tool !== 0) return;
    const goods = laya.goods(id), price = row.needMoney;
    if (goods?.ID !== id || !Number.isSafeInteger(price) || price < 0 || goods.yuanbao !== price ||
        !(goods.IsCanBuy === true && goods.IsInSellTime === true) ||
        goods.tongqian !== 0 || !(self?.TotalYuanBao >= price)) return;
    return { welfare, tree, id };
  }
  function queryTree(job, live, send) {
    const welfare = laya.class("WelfareManger");
    if (!welfare?.on || !welfare.off) return;
    const update = () => { if (live(job)) job.treeReady = true; };
    welfare.on("UPDATE_JBP_USER_INFO", job, update);
    job.cleanups.push(() => welfare.off("UPDATE_JBP_USER_INFO", job, update));
    send(job, "发财树查询", welfare, "ReqJbpInfo");
  }
  function treeStep(job, live, send, phase) {
    if (!job.treeReady || !live(job)) return;
    const plan = treePlan(job.session);
    if (!plan) return;
    const { welfare, tree, id, tool } = plan;
    if (phase === "inventory" && (tool !== job.treePurchase || tree.Level !== job.treeLevel ||
        tree.Count !== job.treeCount || laya.class("GameGoodsManager") !== job.bag)) return;
    if (phase === "chop") {
      if (tree.Status === 0) send(job, "发财树砍树", welfare, "ReqJbpTreeUsing");
      return;
    }
    if (tree.Status !== 1 || job.treeClaimed) return;
    if (tool) {
      job.treeClaimed = true;
      send(job, "发财树奖励", welfare, "ReqJbpAwd", tool);
    } else if (phase === "collect" && !job.treePurchase) {
      job.treePurchase = id;
      job.treeLevel = tree.Level;
      job.treeCount = tree.Count;
      job.bag = laya.class("GameGoodsManager");
      send(job, "发财树道具", laya.class("GameShopManager"), "BuySingleItem", id);
    }
  }
  const gifts = [13360001, 11578201];
  function queryGifts(job, send) {
    const shop = laya.class("GameShopManager");
    if (!shop?.SendCcGoodsHaveBuyCountReqV2) return;
    send(job, "礼包限购查询", shop, "SendCcGoodsHaveBuyCountReqV2", gifts.slice());
  }
  function freeGift(id, submitted) {
    if (!gifts.includes(id)) return;
    const shop = laya.class("GameShopManager"), goods = laya.goods(id);
    if (!shop || goods?.ID !== id || goods.pricetype !== 140 || goods.yuanbao !== 0 ||
        goods.tongqian !== 0 || goods.IsInSellTime !== true || goods.IsCanBuy !== true ||
        ["lotteryPrice","glory","gouyu","mentor","Bless","exchangeCount","ConsumeItemCount"]
          .some(key => goods[key] != null && Number(goods[key]) !== 0)) return;
    const stamp = new Date(timer.now() + 288e5).toISOString().slice(0,19).replace(/[-:]/g,"");
    // Only unconditional sale rows. An unknown prerequisite requires the native shop UI.
    const allowed = ["id","item_id","time1","time2","sorting","orignprice"];
    if (!data.claimSales?.some(row => row.item_id === id && row.time1 <= stamp && stamp <= row.time2 &&
        Object.keys(row).every(key => allowed.includes(key)))) return;
    if (shop.IsTargetSaleCountReady(goods) !== true || shop.CheckGoodsLimit(goods) !== false ||
        shop.IsDailyFreeGoodsCanBuy(id) !== true) return;
    for (const type of [1,2]) {
      const price = shop.GetItemPrice(id,type);
      if (price?.length !== 2 || price[0] !== type || price[1] !== 0) return;
    }
    const result = buyGift(true,id,1);
    submitted();
    return result;
  }
  function quests() {
    const events = laya.class("ServerProxy")?._events;
    for (const key of ["decodeUserQuestInfoRep",107009,"decodeUserQuestOpRep",107014]) {
      const handlers = events?.[key];
      for (const h of Array.isArray(handlers) ? handlers : [handlers]) {
        const q = h?.caller;
        if (!q?.destroyed && typeof q?.getTaskListFromServer === "function" &&
            typeof q.UpTaskState === "function" && typeof q.GetServerTaskDataByTaskID === "function") return q;
      }
    }
  }
  function signInfo() {
    const events = laya.class("ServerProxy")?._events;
    const hooks = events?.ClientLoginCheckinPrizeRep ?? events?.[20324];
    const login = (Array.isArray(hooks) ? hooks : [hooks]).find(h => h?.caller?.CheckInfo)?.caller ||
      laya.class("LoginManager");
    if (!login?.signDataInit || !Array.isArray(login.CheckInfo) || !Array.isArray(login.SubCheckGetInfo)) return;
    let method = "RequestLoginPrize";
    if (typeof login[method] !== "function") {
      const proto = Object.getPrototypeOf(login);
      const names = Object.getOwnPropertyNames(proto || {}).filter(key => {
        const fn = Object.getOwnPropertyDescriptor(proto,key)?.value;
        if (key === "constructor" || typeof fn !== "function") return false;
        const code = Function.prototype.toString.call(fn);
        return code.includes(".bigdays=") && code.includes(".reqtype=");
      });
      if (names.length !== 1) return;
      method = names[0];
    }
    const month = new Date(timer.now() + 288e5).getUTCMonth() + 1;
    return { login, method, month };
  }
  return { queryTree, treeStep, queryGifts, freeGift, quests, signInfo };
};
