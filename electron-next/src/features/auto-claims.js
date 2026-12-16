// One scheduler for login, manual, switch and post-match claims.
module.exports = function createAutoClaims({ window, document, client, storage, onStateChange }) {
  if (!client?.bind || !client.canClaim) throw Error("请先更新支持自动领取控件的核心");
  function cleanup(job) {
    for (const off of job.cleanups.splice(0)) {
      try { off(); } catch (error) { log("cleanup", {message:String(error)}); }
    }
  }
  let active = false, dispatcher = null, current = null, session = null, accountId;
  const pref = "xcAutoClaimsEnabled";
  let enabled = storage.getItem(pref) !== "false";
  let controls = null;
  function refreshControls() {
    if (!controls) return;
    const {automatic, skip, collect, note} = controls;
    const permitted = client.canClaim();
    automatic.checked = !!client.config.autoTaskSwitch;
    skip.checked = !!client.config.autoSignSkipSwitch;
    automatic.disabled = collect.disabled = !permitted;
    collect.textContent = current?.dailyRequested ? "领取中…" : "一键领取所有奖励";
    collect.disabled = !permitted || !!current?.dailyRequested;
    note.textContent = permitted ? "" : "当前账号暂无领取权限";
  }
  function mountControls(container) {
    const valid = () => active && client.isCurrent() && container.isConnected && controls?.container === container;
    function toggle(id, text, help) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.id = id;
      input.setAttribute("role", "switch");
      label.title = help;
      label.append(text, input);
      container.append(label);
      return input;
    }
    const automatic = toggle("xcClaimsAutomatic", "自动领取奖励",
      "登录和开启时领取全部项目，局后跳过每日项目。关闭后仍可手动领取。");
    const skip = toggle("xcClaimsSkipTrial", "签到跳过体验卡", "仅跳过普通签到中的体验奖励，月底可手动领取。");
    const collect = document.createElement("button"), note = document.createElement("div");
    collect.id = "xcClaimsCollect";
    collect.type = "button";
    note.setAttribute("aria-live", "polite");
    container.append(collect, note);
    controls = {container, automatic, skip, collect, note};
    function change(event, key) {
      event.stopPropagation();
      if (!valid()) return;
      const input = event.currentTarget;
      if (input.disabled || (input === automatic && !client.canClaim())) return refreshControls();
      const before = !!client.config[key];
      try { client.config[key] = input.checked; }
      catch (error) {
        log("preference-error", {key, message:String(error)});
        refreshControls();
        note.textContent = "设置保存失败";
        return;
      }
      refreshControls();
      if (input === automatic && !before && automatic.checked) return client.request(true, "switch");
    }
    automatic.onchange = event => change(event,"autoTaskSwitch");
    skip.onchange = event => change(event,"autoSignSkipSwitch");
    collect.onclick = event => {
      event.stopPropagation();
      if (!valid() || collect.disabled) return;
      return client.request(true,"button");
    };
    refreshControls();
    return () => {
      automatic.onchange = skip.onchange = collect.onclick = null;
      if (controls?.container === container) controls = null;
    };
  }
  function log(event, data = {}) { client.log(event + " " + JSON.stringify(data)); }
  function live(job) {
    return active && client.isCurrent() && client.canClaim() && current === job && !job.cancelled && client.self() === job.session &&
      job.session.ClientId === accountId &&
      (!job.context || job.context.every(([name, target]) => client.manager(name) === target));
  }
  function pause(job, ms) {
    if (!live(job)) return Promise.resolve(false);
    return new Promise(resolve => {
      job.wake = resolve;
      job.timer = setTimeout(() => {
        job.timer = job.wake = null;
        resolve(live(job));
      }, ms);
    });
  }
  function cancel(reason) {
    const job = current;
    current = null;
    client.release(job);
    if (!job) return;
    job.cancelled = true;
    cleanup(job);
    job.login = null;
    if (job.timer != null) clearTimeout(job.timer);
    if (job.wake) job.wake(false);
    job.timer = job.wake = null;
    log("cancel", { source: job.source, reason });
    refreshControls();
  }
  function onConfig(event) {
    if (event.detail && event.detail.property === "autoTaskSwitch" && !event.detail.value)
      cancel("switch-off");
    if (["autoTaskSwitch","autoSignSkipSwitch"].includes(event.detail?.property)) refreshControls();
  }
  function onTask(enabled) { return active && client.isCurrent() && client.request(enabled, "TASK_VIP"); }
  function start() {
    if (!enabled) return;
    if (!active) {
      client.bind(api);
      active = true;
      window.addEventListener("xc:config-change", onConfig);
    }
    refreshControls();
    const next = client.dispatcher;
    if (next === dispatcher) return;
    if (dispatcher) dispatcher.off("TASK_VIP", api, onTask);
    dispatcher = null;
    if (next && typeof next.on === "function" && typeof next.off === "function") {
      next.on("TASK_VIP", api, onTask);
      dispatcher = next;
    }
  }
  function dispose() {
    active = false;
    cancel("exit");
    client.unbind(); session = null;
    if (dispatcher) dispatcher.off("TASK_VIP", api, onTask);
    dispatcher = null;
    window.removeEventListener("xc:config-change", onConfig);
  }
  function step(job, name, action) {
    if (!live(job)) return;
    const ignore = error => {
      if (!live(job)) return;
      job.ignored++;
      log("ignored", { source: job.source, step: name, message: String(error.message || error) });
    };
    try {
      const result = action();
      if (result && typeof result.then === "function") Promise.resolve(result).catch(ignore);
      return result;
    } catch (error) {
      ignore(error);
    }
  }
  function manager(name) { return client.manager(name); }
  function send(job, name, target, method, ...args) {
    step(job, name, () => {
      if (!target || typeof target[method] !== "function") throw Error(method + " 未就绪，跳过");
      const result = target[method](...args);
      job.requests++;
      return result;
    });
  }
  function excluded(value, scope, depth = 0) {
    if (!value || depth > 5) return false;
    const nested = item => excluded(item, scope, depth + 1);
    if (Array.isArray(value)) return value.some(nested);
    if (typeof value === "string")
      return value.split(/[;|]/).some(row => nested({ItemID: Number(row.split(",")[0])}));
    for (const key of ["TaskRewardItem","taskRewardItem","items","ItemList","rewards","goods","award","reward"]) {
      if (value[key] && nested(value[key])) return true;
    }
    const id = Number(value.ItemID ?? value.item_id ?? value.itemId ?? value.ID);
    if (scope === "sign") return !!client.config.autoSignSkipSwitch && id !== 9020101 && String(id).startsWith("90");
    const config = id > 0 ? client.data.goodsID?.(id) : null;
    const goods = id > 0 ? client.goods(id) : null;
    return !!goods?.CheckHasPropItem ||
      [config?.name,goods?.name,value.ItemName,value.name].some(name => String(name || "").includes("抵价券"));
  }
  function rows(dict) {
    if (!dict) return [];
    if (Array.isArray(dict)) return dict;
    if (dict._maps) return Object.values(dict._maps);
    if (typeof dict.values === "function") return Array.from(dict.values());
    return dict.datum || Object.values(dict);
  }
  function collectTasks(job, native) {
    const tasks = manager("TaskManager"), activity = manager("ActivityManager");
    if (!tasks || !activity) return;
    const quests = job.quests && native.quests() === job.quests ? job.quests : null;
    const ids = new Set(Array.from(client.data.taskIds || [], Number));
    for (const id of job.tavern || []) ids.add(id);
    for (const owner of [tasks, quests]) {
      for (const t of rows(owner?.allTasks)) ids.add(Number(t?.id ?? t?._id));
    }
    for (const id of ids) step(job, "任务奖励:" + id, () => {
      if (!Number.isSafeInteger(id) || id <= 0 || [84800,58530,58531,58538].includes(id)) return;
      const task = tasks.GetAllTaskDataByTaskID(id), base = task?.baseVo;
      if (!base || Number(task.id) !== id || !task.CanAward || task.HasAward || task.HasExpired ||
          task.hasExpired || base.IsEffectServerTimeStart === false || base.EffectClientTime === false ||
          task.IsFromServer === false || task.HaveSelectReward || base.HaveSelectReward || base.haveSelectReward ||
          task.IsBuyTask || base.IsBuyTask || !(activity.GetTaskItemType(id) <= 1)) return;
      // Always send through the unified native dispatcher. Do not switch owners on an ID collision.
      const old = tasks.GetServerTaskDataByTaskID?.(id), modern = quests?.GetServerTaskDataByTaskID(id);
      if (old && modern && old !== modern) { job.conflicts++; return; }
      if (task.IsNewQusetType && (task.HasServerData !== true || modern !== task)) { job.unsynced++; return; }
      if (!task.IsNewQusetType && tasks.GetServerTaskDataByTaskID && old !== task) return;
      const prev = Number(base.prevTask || 0);
      if (prev && !tasks.GetServerTaskDataByTaskID?.(prev)?.HasAward && !quests?.GetServerTaskDataByTaskID(prev)?.HasAward) return;
      const text = [base.name,base._name,base.desc,base._desc].join(" ").replace(/累计消耗\s*\d+\s*银两/g, "");
      if (/回归|回流|老玩家|兑换|兑取|换取|消耗|扣除|合成|盲盒/.test(text) ||
          base._rewardItem?.ReturnReward || base.rewardItem?.ReturnReward ||
          rows(task.TaskConditions || task.taskConditions).some(c => Number(c?.reqType ?? c?._reqType) === 30) ||
          excluded(base.TaskRewardItem ?? base.taskRewardItem, "task")) { job.filtered++; return; }
      const count = task.CanRewardCount;
      if (!Number.isSafeInteger(count) || count < 0 ||
          (count === 0 && task.IsNewQusetType && !(base.maxComplete === 1 && task.completeTimes === 0))) return;
      send(job, "任务奖励:" + id, tasks, "RequestTaskAward", id, 0, count);
    });
  }
  function collectMonthCards(job) {
    const cards = manager("NewPrivilegeCardManager");
    for (const id of [1, 2]) step(job, id === 1 ? "月卡" : "周卡", () => {
      if (cards.IsCardActive(id) && !cards.IsClaimedToday(id) && cards.CanShowNewMonthWeekCardCanAward)
        send(job, "月周卡:" + id, cards, "SendNewPrivilegeCardDailyRewardReq", id);
    });
    step(job, "周卡每日任务", () => {
      const tasks = manager("TaskManager"), task = tasks.GetAllTaskDataByTaskID(58538);
      if (cards.CanShowNewPrivilegeDaliyReward && task && task.CanAward && task.baseVo && !task.baseVo.HaveSelectReward)
        send(job, "周卡每日任务", tasks, "RequestTaskAward", 58538, 0, task.CanRewardCount);
    });
  }
  function collectBless(job) {
    step(job, "免费祈福", () => {
      const bless = manager("BlessManager");
      if (bless && bless.CanFreeBless) send(job, "免费祈福", manager("GameGoodsManager"), "SendClientQifuReq", 0);
    });
    step(job, "新免费祈福", () => {
      const bless = manager("BlessNewManager");
      if (!bless || !bless.infoDic) return;
      // 原生 infoDic.forEach 参数为 key/value；资格按每个 roundId 判断，免费也传 count=1。
      bless.infoDic.forEach(id => step(job, "免费祈福:" + id, () => {
        if (bless.CanFreeBless(Number(id))) send(job, "免费祈福:" + id, bless, "sendQifuDrawReq", Number(id), 1);
      }));
    });
  }
  function collectSign(job, extrasOnly = false) {
    const info = job.native.signInfo();
    if (!info) { log("not-ready", {step:"签到"}); return; }
    const {login, method, month} = info;
    if (extrasOnly && (job.login !== login || job.month !== month)) return;
    job.login = login;
    job.month = month;
    const self = job.session;
    const has = (list, day) => list.some(value => Number(value) === day);
    for (const row of client.data.signAwards || []) {
      const day = row.loginday;
      if (row.month !== month || !Number.isInteger(day) || day < 1 || day > 31) continue;
      const claim = (type, label) => {
        const key = day + ":" + type;
        if (job.signSent.has(key)) return;
        job.signSent.add(key);
        send(job, label, login, method, day, type);
      };
      if (row.goods && day <= login.CheckInfo.length && !excluded(row.goods, "sign")) {
        if (!has(login.SubCheckGetInfo, day)) {
          if (!extrasOnly) claim(1,"每日签到");
        } else if ((row.doubleVipLevel > 0 && self.VipActiveLevel >= row.doubleVipLevel ||
                    row.officer > 0 && self.OfficerLevel >= row.officer) &&
                   Array.isArray(login.VipPrizeGetInfo) && !has(login.VipPrizeGetInfo,day)) {
          claim(2,"额外签到");
        }
      }
      if (!extrasOnly && row.totalRewards && login.TotalSignNum >= day &&
          Array.isArray(login.AddupprizeDays) && !has(login.AddupprizeDays,day)) claim(5,"累计签到");
    }
  }
  function collectEvents(job) {
    const activity = manager("ActivityManager"), sent = new Set();
    if (!activity) return;
    for (const [table,show,method,field] of [
      ["FestivalSignConfigDic","FestivalSignNeedShow","SendClientFestivalSignGetRewardReq","days"],
      ["NewFestivalSignDataDic","NewFestivalSignNeedShow","SendNewClientFestivalSignGetRewardReq","date"],
      ["AccumlateSignConfigDic","AccumlateSignNeedShow","SendNewClientAccumlateSignGetRewardReq","day"],
    ]) step(job,table,() => {
      for (const event of rows(activity[table])) step(job,table + ":" + event?.id,() => {
        const id = event?.id;
        if (!Number.isSafeInteger(id) || id <= 0 || !activity[show](id)) return;
        for (const reward of rows(event.awards)) step(job,table + ":" + id,() => {
          const day = reward?.[field], key = [table,id,day].join(":");
          if (!Number.isSafeInteger(day) || day <= 0 || sent.has(key)) return;
          if (field === "days") {
            const state = activity.GetFestivalSignData(id);
            if (day > 7 || !state?.AwardCanGet(day) || state.AwardHadGet(day)) return;
          } else if (field === "date" ? activity.GetFesSignAwdState(reward) !== 2 :
                     activity.GetAccumlateAwdState(id,reward) !== 2) return;
          sent.add(key);
          send(job,key,activity,method,id,day);
        });
      });
    });
  }
  function refreshTavern(job) {
    const config = manager("WelfareManger")?.CurPubCommonVo;
    if (!config) return;
    const tasks = manager("TaskManager"), quests = job.quests;
    const ids = new Set([config.NewDayQuestId1,config.NewDayQuestId2,config.NewWeekQuestId].map(Number));
    const legacy = [], modern = [];
    for (const id of ids) {
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      if (quests && (quests.GetServerTaskDataByTaskID(id) || !tasks?.GetServerTaskDataByTaskID?.(id))) modern.push(id);
      else legacy.push(id);
    }
    job.tavern = [...legacy,...modern];
    if (legacy.length) send(job,"酒馆任务进度",tasks,"reqTaskProgressByIds",legacy);
    if (modern.length) send(job,"新版酒馆任务进度",quests,"UpTaskState",modern);
  }
  function includesDaily(source) {
    return source === "daily" || source === "switch" || source === "button";
  }
  function prepareDailyClaims(job) {
    if (!job.dailyRequested || job.dailyPrepared || !live(job)) return;
    job.dailyPrepared = true;
    job.dailyReadyAt = Date.now() + 1000;
    for (const name of ["NewPrivilegeCardManager", "GuildManager"])
      job.context.push([name, manager(name)]);
    send(job, "月周卡查询", manager("NewPrivilegeCardManager"), "SendNewPrivilegeCardDataReq");
    send(job, "酒馆查询", manager("WelfareManger"), "ReqJgqyInfo");
    job.signSent = new Set();
  }
  async function collectDailyClaims(job) {
    if (!live(job)) return false;
    if (!job.dailyRequested || job.dailyDone) return true;
    prepareDailyClaims(job);
    const remaining = job.dailyReadyAt - Date.now();
    if (remaining > 0 && !(await pause(job, remaining))) return false;
    step(job, "月周卡", () => collectMonthCards(job));
    step(job, "每日签到", () => collectSign(job));
    step(job, "酒馆", () => {
      const welfare = manager("WelfareManger"), info = welfare?.JgqyuserInfo;
      if (info?.IsBuyStoreWine() && info.CurrentStoreWineCount > 0)
        send(job, "酒馆储酒", welfare, "ReqJgqyGetStoreWine");
    });
    step(job, "每日招募", () => {
      const generals = manager("GameGeneralManager");
      if (generals && (generals.FreeOpenGeneralPackTime === 0 || generals.CanFreeOpenGeneral()))
        send(job, "每日招募", generals, "SendClientUseGeneralDrawCardReq", 8100101, 3);
    });
    for (const [name, can, claim] of [
      ["每日俸禄", "CanGetOfficerDayReward", "sendGetDayReward"],
      ["每周俸禄", "CanGetOfficerWeekReward", "sendGetWeekReward"],
    ]) step(job, name, () => {
      const officer = manager("OfficerManager");
      if (officer && officer[can]()) send(job, name, officer, claim);
    });
    const drums = step(job, "公会三敲", () => {
      const guild = manager("GuildManager");
      return guild && guild.CanDrum ? Math.min(3, Math.max(0, Number(guild.LeftFreeDrumTimes) || 0)) : 0;
    }) || 0;
    for (let index = 0; index < drums; index++) {
      step(job, "公会三敲:" + (index + 1), () => send(job, "公会三敲", manager("GuildManager"), "SendGuildDonate"));
      if (index + 1 < drums && !(await pause(job, 300))) return false;
    }
    job.dailyDone = true; // 只表示每日步骤走完，不表示到账。
    return live(job);
  }
  async function run(job) {
    job.context = ["TaskManager", "ActivityManager", "WelfareManger", "GameGeneralManager"]
      .map(name => [name, manager(name)]);
    client.suppress(job);
    log("start", { source: job.source, daily: job.dailyRequested });
    prepareDailyClaims(job);
    // 查询也是独立步骤；固定间隔只给原生更新机会，不判断或等待任何回包。
    for (const [name, type, method] of [
      ["任务查询", "TaskManager", "getTaskListFromServer"],
      ["屯粮令查询", "ActivityManager", "SendDDZTLLInfoReq"],
      ["节钺令查询", "ActivityManager", "SendGetNewJDInfoReq"],
    ]) step(job, name, () => send(job, name, manager(type), method));
    const native = job.native = client.native();
    step(job, "新版任务查询", () => {
      job.quests = native.quests();
      if (job.quests) send(job, "新版任务查询", job.quests, "getTaskListFromServer");
    });
    step(job, "酒馆任务", () => refreshTavern(job));
    step(job, "礼包限购查询", () => native.queryGifts(job, send));
    step(job, "发财树查询", () => native.queryTree(job, live, send));
    if (!(await pause(job, 1000))) return false;
    step(job, "发财树砍树", () => native.treeStep(job, live, send, "chop"));
    step(job, "活动与任务", () => collectTasks(job, native));
    log("tasks", { modern:!!job.quests, conflicts:job.conflicts, unsynced:job.unsynced, filtered:job.filtered });
    step(job, "免费祈福", () => collectBless(job));
    if (!(await collectDailyClaims(job))) return false;
    step(job, "免费福利", () => {
      const welfare = manager("WelfareManger");
      if (welfare && welfare.LotteryHasFreeNode) send(job, "免费占星", welfare, "SendClientLotteryReq", 0);
    });
    for (const id of [13360001, 11578201]) step(job, "免费礼包:" + id, () => {
      return native.freeGift(id, () => { job.requests++; });
    });
    step(job, "节日签到", () => collectEvents(job));
    step(job, "武将点灯和图鉴", () => {
      const generals = manager("GameGeneralManager");
      for (const series of client.data.seriesList) step(job, "武将点灯:" + series, () => {
        if (generals.LampRewardCanAward(series) && !generals.LampHasReward(series))
          send(job, "武将点灯", generals, "LampRewardReq", series);
      });
      for (const [id, value] of Object.entries(generals.atlasGeneralDict && generals.atlasGeneralDict._maps || {}))
        if (value) send(job, "武将图鉴", generals, "GeneralAtlasRewardReq", +id);
    });
    if (!(await pause(job, 1000))) return false;
    if (job.login) step(job, "额外签到", () => collectSign(job, true));
    step(job, "屯粮令奖励", () => {
      const activity = manager("ActivityManager");
      if (activity.HasDDZTLLRewardRed) send(job, "屯粮令奖励", activity, "SendDDZTLLAwardReq", 0, false, true);
    });
    step(job, "任务军典奖励", () => {
      const tasks = manager("TaskManager");
      for (let level = 1; level <= Math.min(Math.floor(tasks.JdTaskRewardNum / 3), 3); level++)
        step(job, "任务军典:" + level, () => {
          if (!tasks.HasRewardQuest(level)) send(job, "任务军典", tasks, "SendGetJdCalcQuestRewardReq", level);
        });
    });
    step(job, "军典奖励", () => {
      const activity = manager("ActivityManager");
      if (activity.HasJDRewardRed) send(job, "军典奖励", activity, "ReqDrawAllJDRwd");
    });
    step(job, "启程福利", () => {
      const welfare = manager("NewFuLiManager"), pass = welfare && welfare.GetPassData(1);
      if (pass && pass.HasCanGetReward()) send(job, "启程福利", welfare, "SendSetOutRewardAllReq", 1);
    });
    // 任务请求已发送即可全领；不依赖红点、REWARD_REP或普通/付费尾包。
    step(job, "节钺令奖励", () => send(job, "节钺令奖励", manager("ActivityManager"), "ReqDrawAllNewJDRwd"));
    step(job, "发财树", () => native.treeStep(job, live, send, "collect"));
    if (job.treePurchase) {
      if (!(await pause(job, 1000))) return false;
      step(job, "发财树库存", () => native.treeStep(job, live, send, "inventory"));
    }
    // 局后轮次可被登录/开关/按钮升级；每日阶段已过时补一次，再覆盖末次请求后的出货窗口。
    do {
      if (!(await collectDailyClaims(job))) return false;
      if (!(await pause(job, 4000))) return false;
    } while (job.dailyRequested && !job.dailyDone);
    if (job.day != null) client.finishDay(job.day);
    log("finish", { source: job.source, daily: job.dailyDone, requests: job.requests, ignored: job.ignored,
      note: "本轮领取范围已走完，忽略领取失败，不确认到账、不重试" });
    return true;
  }
  function request(enabled, source = "TASK_VIP", day = null) {
    if (!active || !client.isCurrent() || !enabled) return Promise.resolve(false);
    if (!client.canClaim() || (source !== "button" && !client.config.autoTaskSwitch)) return Promise.resolve(false);
    const next = client.self();
    if (!next) return Promise.resolve(false);
    client.account(next);
    if (next !== session || next.ClientId !== accountId) {
      cancel("account-changed"); session = next; accountId = next.ClientId;
    }
    if (day != null && client.lastDay() === day) return Promise.resolve(true);
    if (source === "game.end" && client.alreadyEnded())
      return current ? current.promise : Promise.resolve(false);
    if (current) {
      if (source === "game.end") client.endMatch();
      if (day != null) current.day = day;
      if (includesDaily(source) && !current.dailyRequested) {
        current.dailyRequested = true;
        refreshControls();
        log("daily-added", { source: current.source, trigger: source });
      }
      return current.promise;
    }
    if (source === "game.end") client.endMatch();
    const job = { cleanups: [], source, day, session: next, dailyRequested: includesDaily(source), dailyPrepared: false, dailyDone: false,
      requests: 0, conflicts: 0, unsynced: 0, filtered: 0, ignored: 0, cancelled: false, timer: null, wake: null };
    current = job;
    refreshControls();
    client.suppress(job);
    job.promise = Promise.resolve().then(() => live(job) ? run(job) : false).catch(error => {
      log("error", { source, message: String(error.message || error) });
      return false;
    }).finally(() => {
      cleanup(job);
      if (current === job) { current = null; client.release(job); refreshControls(); }
    });
    return job.promise;
  }
  function setEnabled(value) {
    try { storage.setItem(pref, String(!!value)); } catch (_) { return false; }
    enabled = !!value;
    if (enabled) start(); else dispose();
    onStateChange();
    return true;
  }
  const api = Object.freeze({ start, dispose, request, mountControls, setEnabled, isEnabled: () => enabled,
    status: () => enabled ? (active ? "running" : "waiting") : "disabled" });
  return api;
};
