// Local Sanguoxiu (三国秀) native adapter. Every native reference belongs to one plugin instance.
// All writes performed here are display-only; inventory, favorites, form and profile stay native.
module.exports = function createLocalSgxClient({ getLaya, getEngine, window, document, getGoodsProjection = () => null, log = () => {} }) {
  /* Catalogue and display-item rules adapted from sgs-ol-toolbox, src/plugins/skins/local-show.js.
   * MIT License
   *
   * Copyright (c) 2026 Usernametoolongmaximumis39
   *
   * Permission is hereby granted, free of charge, to any person obtaining a copy
   * of this software and associated documentation files (the "Software"), to deal
   * in the Software without restriction, including without limitation the rights
   * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   * copies of the Software, and to permit persons to whom the Software is
   * furnished to do so, subject to the following conditions:
   *
   * The above copyright notice and this permission notice shall be included in all
   * copies or substantial portions of the Software.
   *
   * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   * SOFTWARE.
   */
  const EMPTY_SHOW = 3051609;
  const SGX_ITEM_CLICK = "SGX_ITEM_CLICK";
  const CLICK = "click";
  const MOUSE_OUT = "mouseout";
  const TYPE = { BG: 12, BORDER: 13, AVATAR: 14, SKINSHOW: 36 };
  const PAGE = { COLLECT: 0, SKINSHOW: 1, SUIT: 2, ONE: 3 };
  const WRAP = { COLLECT: 0, SKINSHOW: 1, SUIT: 2, ONE: 3 };
  const ownersByEvent = "UPDATE_SGX_SHOW";
  let catalogue = { rows: null, sample: null, bag: null, groups: null, types: null, byId: null };
  let viewHooks = null;
  const painted = new Map();
  let paintWatch = null;
  const failedViews = new WeakMap();
  let activeBinding = null;

  function blockNativeAction() {}
  function safe(fn, fallback) {
    try { const value = fn(); return value === undefined ? fallback : value; } catch (_) { return fallback; }
  }
  function laya() { return safe(() => getLaya(), null); }
  function engine() { return safe(() => getEngine(), null); }
  function service(name) {
    const l = laya();
    if (!l || typeof l.class !== "function") return null;
    return safe(() => l.class(name), null) || safe(() => l.class(name, true), null) || null;
  }
  function usableId(id) { return Number.isSafeInteger(id) && id > 0 && id !== EMPTY_SHOW; }
  function placeholder(name) {
    return typeof name === "string" && /^(?:敬请期待|即将开放|暂未开放|待定|预留|占位)(?:[.。…！!\s\d]*)$/.test(name.trim());
  }
  function fourId(id) { return Math.floor(Number(id) / 100); }
  function readSelf() {
    const user = service("UserData");
    const self = safe(() => user?.Self, null) || safe(() => user?.self, null);
    if (!self || typeof self !== "object") return null;
    return safe(() => self.destroyed === true, false) ? null : self;
  }
  function readOwners(self) {
    const events = safe(() => self?._events, null) || safe(() => self?.events, null);
    const source = events ? events[ownersByEvent] : null;
    const list = Array.isArray(source) ? source.slice(0, 64) : source ? [source] : [];
    const owners = [];
    for (const handler of list) {
      const caller = safe(() => handler?.caller ?? handler?.target ?? handler?.object ?? handler, null);
      if (caller && safe(() => caller.destroyed !== true, true) && !owners.includes(caller)) owners.push(caller);
    }
    return owners;
  }
  function sceneBlocked() {
    const contexts = [];
    const l = laya(), e = engine();
    for (const resolve of [
      () => safe(() => l.class("GameContext"), null),
      () => safe(() => e?.Browser?.window?.GameContext, null),
      () => safe(() => window?.GameContext, null),
    ]) {
      const ctx = resolve();
      if (ctx && !contexts.includes(ctx)) contexts.push(ctx);
    }
    for (const ctx of contexts) {
      if (safe(() => ctx.IsViewer === true || ctx.IsMatchOB === true || ctx.IsViewerOrReplay?.() === true, false)) return "viewer";
    }
    const scene = safe(() => l?.gamescene || l?.scene, null);
    const live = safe(() => scene?.Manager, null);
    if (live && safe(() => live.IsViewer || live.IsMatchOB || live.IsViewerOrReplay?.(), false)) return "viewer";
    if (scene && safe(() => scene.IsViewer === true || scene.IsReplay === true || !!scene.SelfSeatUi?.viewer || !!scene.replayBar, false)) return "scene";
    return "";
  }
  function listenerOwners(dispatcher, event) {
    const raw = safe(() => dispatcher?._events?.[event], null);
    const list = Array.isArray(raw) ? raw.slice(0, 64) : raw ? [raw] : [];
    const result = [];
    for (const entry of list) {
      const caller = safe(() => entry?.caller ?? entry?.target ?? entry?.object, null);
      if (caller && safe(() => caller.destroyed !== true, true) && !result.includes(caller)) result.push(caller);
    }
    return result;
  }
  function findManager(proxy, bag) {
    const accepts = owner => !!owner && typeof safe(() => owner.GetBagSuitNum, null) === "function";
    for (const event of ["ClientSanguoxiuTypeCountRep", "ClientSgxSkinFormInfoResp", "ClientUpdateSgxSkinFormResp"]) {
      for (const owner of listenerOwners(proxy, event)) if (accepts(owner)) return owner;
    }
    for (const event of ["BAG_ADD_PROP", "PROP_REFRESH_NUM", "PROP_REFRESH_NUM_SPECIAL"]) {
      for (const owner of listenerOwners(bag, event)) if (accepts(owner)) return owner;
    }
    const direct = service("AvatarShowManager");
    if (accepts(direct)) return direct;
    return null;
  }
  function findSkinManager(proxy) {
    const direct = service("GeneralSkinManager");
    if (direct) return direct;
    for (const owner of listenerOwners(proxy, "ClientSkinFromRep")) if (typeof safe(() => owner.GetSkinListBySkinID, null) === "function") return owner;
    return null;
  }
  function findGoodsManager(proxy) {
    const direct = service("GameGoodsManager");
    if (direct) return direct;
    for (const event of ["DbsCcMovegoodsRep", "BAG_ADD_PROP", "USER_FINAL_GOODS_PACKNTF"]) {
      for (const owner of listenerOwners(proxy, event)) if (typeof safe(() => owner.GetGoodsListByType, null) === "function") return owner;
    }
    return null;
  }
  function serverIdentity(self, proxy) {
    // MailManager.AreaID is a getter for the current GameContext.ServerID on classic OL.
    const context = service("GameContext") || engine()?.Browser?.window?.GameContext || window?.GameContext;
    const values = [safe(() => context?.ServerID), safe(() => service("MailManager")?.AreaID)];
    for (const source of [self, proxy]) {
      for (const key of ["ServerID", "ServerId", "serverId", "ZoneID", "ZoneId", "AreaID", "AreaId"])
        values.push(safe(() => source?.[key]));
    }
    const ids = new Set(values.filter(value => typeof value === "string" || typeof value === "number")
      .map(value => String(value).trim()).filter(value => /^[1-9]\d*$/.test(value)));
    return ids.size === 1 ? [...ids][0] : null;
  }
  function accountInfo() {
    const self = readSelf();
    if (!self) return { self: null, clientId: null, server: null, accountKey: null };
    const raw = safe(() => self.ClientId ?? self.clientId, null);
    const num = raw === null || raw === undefined || raw === "" ? NaN : Number(raw);
    if (!Number.isSafeInteger(num) || num <= 0) return { self, clientId: null, server: null, accountKey: null };
    const proxy = service("ServerProxy");
    const server = serverIdentity(self, proxy);
    return { self, clientId: String(num), server, accountKey: server ? server + ":" + num : null };
  }
  function displayed(node) {
    if (!node || safe(() => node.destroyed === true, false)) return false;
    let current = node, depth = 0;
    while (current && depth++ < 16) {
      if (safe(() => current.visible === false, false)) return false;
      current = safe(() => current.parent, null);
    }
    return safe(() => node.parent != null, false);
  }
  function currentView(self) {
    const owners = readOwners(self);
    let found = null;
    for (const owner of owners) {
      if (!owner || safe(() => owner.destroyed === true, false)) continue;
      const box = safe(() => owner.sgxUserShowObj, null);
      if (!box || safe(() => box.userData, null) !== self) continue;
      if (!safe(() => box.saveBtn, null) || !safe(() => owner.panel, null)) continue;
      if (displayed(owner) && !box.destroyed) {
        if (found) return null;
        found = owner;
      }
    }
    return found;
  }
  function getGoodsRowMap() {
    const projection = safe(() => getGoodsProjection(), null);
    const goods = projection && typeof projection.goods === "function" ? safe(() => projection.goods(), null) : null;
    return { projection, goods: Array.isArray(goods) && goods.length ? goods : null };
  }
  function catalogueSample(self, bag) {
    if (!bag) return null;
    const avatarId = safe(() => self?.AvatarShopItemID, 0);
    let sample = avatarId ? safe(() => bag.GetGoodsByBaseID(avatarId), null) : null;
    if (!sample || typeof sample.encodeByIdAndNum !== "function") {
      for (const type of [TYPE.AVATAR, TYPE.BG, TYPE.BORDER, TYPE.SKINSHOW]) {
        sample = safe(() => (bag.GetGoodsListByType(type) || [])[0], null);
        if (sample && typeof sample.encodeByIdAndNum === "function") break;
        sample = null;
      }
    }
    return sample && typeof sample.encodeByIdAndNum === "function" ? sample : null;
  }
  function buildCatalogue(self, bag) {
    if (!bag) return null;
    const { goods } = getGoodsRowMap();
    if (!goods) return null;
    const sample = catalogueSample(self, bag);
    if (!sample) return null;
    if (catalogue.rows === goods && catalogue.sample === sample && catalogue.bag === bag && catalogue.groups) return catalogue.groups;
    const types = new Map();
    const byId = new Map();
    const groups = new Map([[TYPE.BG, new Map()], [TYPE.BORDER, new Map()], [TYPE.AVATAR, new Map()], [TYPE.SKINSHOW, new Map()]]);
    const proto = safe(() => Object.getPrototypeOf(sample), null);
    for (const row of goods) {
      if (!row || !usableId(row.id)) continue;
      const name = String(row.name || "");
      if (placeholder(name)) continue;
      types.set(row.id, row.type);
      byId.set(row.id, row);
      const group = groups.get(row.type);
      if (!group) continue;
      const key = row.type === TYPE.SKINSHOW ? (parseInt(String(row.usedeffect || ""), 10) || 0) : fourId(row.id);
      if (!key) continue;
      const existing = group.get(key);
      if (existing && safe(() => existing.item?.baseInfo?.isForeverProp === true, false)) continue;
      const item = Object.create(proto);
      try { sample.encodeByIdAndNum.call(item, row.id, 0); } catch (_) { continue; }
      const info = safe(() => item.baseInfo, null);
      if (!info || Number(info.TypeID) !== row.type || placeholder(info.name)) continue;
      group.set(key, { item, id: row.id, name, quality: row.quality == null ? null : Number(row.quality), type: row.type });
    }
    catalogue = { rows: goods, sample, bag, groups, types, byId };
    return groups;
  }
  function typeOf(id) {
    const row = catalogue.byId?.get(id);
    if (row) return row.type;
    const item = safe(() => catalogue.bag?.GetGoodsByBaseID(id), null);
    const type = safe(() => Number(item?.baseInfo?.TypeID), 0);
    return type || 0;
  }
  function makeDisplayItem(id) {
    const sample = catalogue.sample;
    if (!sample || !usableId(id) || !catalogue.rows) return null;
    const row = catalogue.byId?.get(id);
    if (!row || placeholder(row.name)) return null;
    const proto = safe(() => Object.getPrototypeOf(sample), null);
    const item = Object.create(proto);
    try { sample.encodeByIdAndNum.call(item, id, 0); } catch (_) { return null; }
    return safe(() => item.baseInfo, null) ? item : null;
  }
  function originalItem(manager, id, name = "原画皮肤秀") {
    if (!manager || !id) return null;
    const general = safe(() => manager.GetOriSkinGeneralId(id), 0);
    if (!general) return null;
    const info = safe(() => manager.createOriSkinBaseInfo(id, name), null);
    if (!info) return null;
    return { BaseID: id, Count: 0, IsYuanHua: true, YuanHuaGeneralId: general, YuanHuaSkinID: id, baseInfo: info };
  }
  function validateSelection(ids, manager) {
    if (!Array.isArray(ids) || ids.length !== 3) return false;
    if (!ids.every(id => Number.isSafeInteger(id) && id >= 0 && id <= 0xffffffff)) return false;
    const [bg, avatar, border] = ids;
    if (!usableId(avatar)) return false;
    if (bg && !usableId(bg)) return false;
    if (border && !usableId(border)) return false;
    const avatarType = typeOf(avatar);
    const original = safe(() => manager?.GetOriSkinGeneralId?.(avatar), 0);
    const skinShow = avatarType === TYPE.SKINSHOW || original > 0;
    if (avatarType !== TYPE.AVATAR && !skinShow) return false;
    if (skinShow && !safe(() => manager.IsSkinShow(avatar), false)) return false;
    if (bg) {
      const bgType = typeOf(bg);
      if (bgType !== TYPE.BG) return false;
      if (skinShow) return false;
    }
    if (border) {
      const borderType = typeOf(border);
      if (borderType !== TYPE.BORDER) return false;
    }
    return true;
  }
  function locate() {
    const account = accountInfo();
    const proxy = service("ServerProxy");
    const bag = findGoodsManager(proxy);
    const skinManager = findSkinManager(proxy);
    const manager = findManager(proxy, bag);
    const generalManager = service("GameGeneralManager");
    const blocked = account.self ? sceneBlocked() : "";
    const bagFinished = safe(() => bag?.selfBagFinished === true || bag?.SelfBagFinished === true, false);
    const view = account.self && !blocked ? currentView(account.self) : null;
    let groups = null;
    if (account.accountKey && !blocked && bag && bagFinished) groups = buildCatalogue(account.self, bag);
    if (!groups && catalogue.bag) catalogue = {};
    let reason = "";
    if (!account.self) reason = "等待登录账号数据";
    else if (!account.clientId) reason = "等待账号标识";
    else if (!account.server) reason = "等待登录区服确认";
    else if (blocked) reason = "当前为观战或回放，保持原生显示";
    else if (!bag || !skinManager || !manager) reason = "等待背包与三国秀管理器";
    else if (!bagFinished) reason = "等待背包加载完成";
    else if (!groups) reason = "等待三国秀配置投影";
    return {
      self: account.self, clientId: account.clientId, server: account.server, accountKey: account.accountKey,
      blocked, proxy, bag, skinManager, generalManager, manager, view, groups, ready: !reason, reason,
    };
  }
  function makeWrapper(proto, data, type) {
    const wrapper = proto ? Object.create(proto) : {};
    wrapper.data = data;
    wrapper.type = type;
    wrapper.__xcLocalShow = true;
    if ("isSelected" in wrapper) wrapper.isSelected = false;
    return wrapper;
  }
  function wrapperProto(rows) {
    for (const row of rows) {
      if (!row || row.__xcLocalShow) continue;
      const proto = safe(() => Object.getPrototypeOf(row), null);
      if (proto && proto !== Object.prototype) return proto;
    }
    return null;
  }
  function friendlyError(error) { return String(error?.message || error || "未知错误").slice(0, 160); }

  // --- view lifecycle hook: only the current instance owns its wrapper ---------------
  function sgxPrototype() {
    // ClassUtils only reads the registered window class; laya.class("SgxView") may construct a window.
    const fromEngine = safe(() => engine()?.ClassUtils?.getClass?.("SgxView"), null);
    const direct = fromEngine || safe(() => laya()?.class?.("SgxView", true), null);
    if (!direct) return null;
    return safe(() => direct.prototype, null) || direct;
  }
  function ownPatch(target, key, wrapper) {
    const own = Object.getOwnPropertyDescriptor(target, key);
    const original = target[key];
    if (typeof original !== "function") return null;
    target[key] = function (...args) { return wrapper.call(this, original, args); };
    const installed = target[key];
    return () => {
      if (Object.getOwnPropertyDescriptor(target, key)?.value !== installed && target[key] !== installed) return;
      try { if (own) Object.defineProperty(target, key, own); else delete target[key]; } catch (_) {}
    };
  }
  function installViewHooks(onChange) {
    if (viewHooks) { viewHooks.onChange = onChange; return () => { if (viewHooks) viewHooks.onChange = null; }; }
    const proto = sgxPrototype();
    if (!proto || typeof proto.Init !== "function") return () => {};
    const hooks = { proto, onChange, releases: [] };
    for (const key of ["Init", "Reset"]) {
      if (typeof proto[key] !== "function") continue;
      const release = ownPatch(proto, key, function (original, args) {
        const result = original.apply(this, args);
        if (hooks.onChange) { try { hooks.onChange(key); } catch (_) {} }
        return result;
      });
      if (release) hooks.releases.push(release);
    }
    viewHooks = hooks;
    return () => { if (viewHooks === hooks) { hooks.onChange = null; } };
  }
  function uninstallViewHooks() {
    catalogue = {};
    const hooks = viewHooks;
    viewHooks = null;
    if (!hooks) return;
    hooks.onChange = null;
    for (const release of hooks.releases.reverse()) { try { release(); } catch (_) {} }
  }

  // --- self display nodes (UpdateAvatarShow / UpdateSkinShow) --------------------------
  function selfNodes(self) {
    return readOwners(self).filter(node => node && safe(() => node.destroyed !== true, true) &&
      safe(() => node.data, null) === self &&
      typeof safe(() => node.RefreshShow, null) === "function" &&
      typeof safe(() => node.UpdateAvatarShow, null) === "function" &&
      typeof safe(() => node.UpdateSkinShow, null) === "function");
  }
  function stopPaintWatch() {
    if (!paintWatch) return;
    for (const release of paintWatch.releases) safe(release);
    paintWatch = null;
  }
  function watchPaint(self, manager, bag, skinManager) {
    if (paintWatch && paintWatch.self === self && paintWatch.manager === manager &&
        paintWatch.bag === bag && paintWatch.skinManager === skinManager) return;
    stopPaintWatch();
    const watch = { self, manager, bag, skinManager, releases: [] };
    paintWatch = watch;
    const invalidate = () => {
      if (paintWatch === watch) for (const node of painted.keys()) painted.set(node, null);
    };
    for (const [target, events] of [
      [self, [ownersByEvent]], [bag, ["PROP_REFRESH_NUM_SPECIAL"]],
      [skinManager, ["SKIN_COMPOSE_SUCCED", "SKIN_DECOMPOSE_SUCCED", "SKIN_DYNAMIC_SUCCED", "UPDATESKINSTATUS_CHANGE"]],
      [manager, ["SGX_SKIN_DYNAMIC_STATE", "SGX_SKIN_DYNAMIC_UPDATE"]],
    ]) {
      if (!target?.on || !target.off) continue;
      for (const event of events) {
        target.on(event, watch, invalidate);
        watch.releases.push(() => target.off(event, watch, invalidate));
      }
    }
    invalidate();
  }
  function paintSelf(self, ids, manager, bag, skinManager) {
    if (!self || !Array.isArray(ids) || !manager) return;
    watchPaint(self, manager, bag, skinManager);
    const nodes = selfNodes(self);
    for (const node of painted.keys()) if (!nodes.includes(node) || node.data !== self) painted.delete(node);
    const skinShow = safe(() => manager.IsSkinShow(ids[1]) === true, false);
    const key = ids.join(",");
    for (const node of nodes) {
      if (node.data !== self || node.destroyed) continue;
      // UpdateUserData removes and recreates the Laya handler even when a pooled
      // display returns to the same Self between two scans.
      const binding = handlers(self, ownersByEvent).find(handler => handler.caller === node);
      const token = key + "/" + (binding?._id ?? "");
      if (painted.get(node) === token) continue;
      try {
        if (skinShow) {
          const dynamic = manager.GetOriSkinGeneralId?.(ids[1]) > 0 ? manager.IsOriSkinDynamic?.(ids[1]) : undefined;
          node.UpdateSkinShow(ids[1], undefined, false, dynamic);
          node.UpdateSkinShowBorder?.(ids[2]);
        } else node.UpdateAvatarShow(...ids);
        painted.set(node, token);
      } catch (error) { log("本人展示刷新失败 " + friendlyError(error)); }
    }
  }
  function restoreSelf(self) {
    stopPaintWatch();
    const previous = [...painted.keys()];
    painted.clear();
    for (const node of previous) {
      if (!self || !node || node.destroyed || node.data !== self) continue;
      safe(() => node.RefreshShow());
    }
  }

  // Laya retains the function it was given, even if the instance property has changed.
  function handlers(target, event) {
    const entries = target?._events?.[event];
    return (Array.isArray(entries) ? entries : [entries]).filter(h => h && typeof h.method === "function");
  }
  function swapEvent(target, event, owner, original, next, label, exclusive = false) {
    // The sprite button keeps its own mouse handling in _events and delegates
    // application listeners to eventDispatcher. Keep calling the public on/off.
    const delegated = target?.eventDispatcher;
    const dispatcher = delegated || target;
    const matches = fn => handlers(dispatcher, event).filter(h => h.caller === owner && h.method === fn);
    const ours = () => handlers(dispatcher, event).filter(h => exclusive || h.caller === owner);
    const current = () => (target?.eventDispatcher || target) === dispatcher;
    function conflict(reason) {
      const error = Error(label + " " + reason + " " + event);
      error.sgxReason = label + "事件冲突，请重开三国秀";
      return error;
    }
    if (typeof original !== "function" || !target?.on || !target.off || matches(original).length !== 1 ||
        ours().length !== 1 || matches(original)[0].once) throw conflict("归属不明");
    function restore(allow) {
      if (!current()) {
        // A rebuilt button owns its new dispatcher. Only remove our old listener.
        if (next && delegated) delegated.off(event, owner, next);
        return;
      }
      if (next) target.off(event, owner, next);
      if (allow && !owner.destroyed && !target.destroyed && !ours().length) target.on(event, owner, original);
    }
    try {
      target.off(event, owner, original);
      if (!current() || ours().length) throw conflict("原生事件解绑失败");
      if (next) {
        target.on(event, owner, next);
        if (!current() || matches(next).length !== 1 || ours().length !== 1) throw conflict("本地事件绑定失败");
      }
    } catch (error) {
      safe(() => restore(true));
      throw error?.sgxReason ? error : conflict("绑定异常");
    }
    return { restore, intact: () => current() && (next ? matches(next).length === 1 && ours().length === 1 : !ours().length) };
  }

  // --- page takeover ------------------------------------------------------------------
  function createBinding(options) {
    const { view, manager, bag, skinManager, generalManager, accountKey } = options;
    const box = view.sgxUserShowObj;
    const isActive = options.isActive;
    const getGroups = options.getGroups || (() => catalogue.groups);
    const getProjection = options.getProjection || getGoodsProjection;
    const getSaved = options.getSaved;
    const saveShow = options.saveShow;
    const getFavorites = options.getFavorites;
    const saveFavorites = options.saveFavorites;
    const onSaved = options.onSaved;
    const logMessage = options.log || log;
    const releases = [];
    const rowRecords = new Map();
    const filters = { one: null, skin: null };
    let closed = false;
    let label = null;
    let nativeSave = null, nativeCollect = null, nativePreview = null;
    const controls = [], actions = [];
    let ordinaryBg = Number(box.userData?.BackgroundShopItemID) || 0;
    let ordinaryAvatar = Number(box.userData?.AvatarShopItemID) || 0;
    let installing = true;
    let exposed = false;
    let rowFailure = null;
    let actionsReleased = false;

    const nativeSaveBtn = box.saveBtn;
    const nativeCollectBtn = box.collectionBtn;
    const LayaEvent = safe(() => window?.Laya?.Event, null) || safe(() => engine()?.Event, null) || {};
    const CLICK_EVENT = LayaEvent.CLICK || CLICK;
    const MOUSE_OUT_EVENT = LayaEvent.MOUSE_OUT || MOUSE_OUT;
    label = nativeSaveBtn?.label;
    nativeSave = safe(() => box.onClickSaveBtn, null);
    nativeCollect = safe(() => box.onClickCollectBtn, null);
    nativePreview = safe(() => box.onClickSgxItem, null);

    function current() { return [box.bgId, box.avatarId, box.borderId]; }
    function official() {
      const user = safe(() => box.userData, null);
      return [Number(user?.BackgroundShopItemID) || 0, Number(user?.AvatarShopItemID) || 0, Number(user?.BorderShopItemID) || 0];
    }
    function valid(ids) { return validateSelection(ids, manager); }
    function savedIds() { const saved = getSaved(); return valid(saved) ? saved.slice() : null; }
    function equipped() { const saved = savedIds(); return saved || official(); }
    function groups() { return safe(() => getGroups(), null); }
    function projection() { return safe(() => getProjection(), null); }
    function currentIsSkin() {
      return safe(() => manager.IsSkinShow(box.avatarId) === true, false) || safe(() => box.IsSkinShow === true, false);
    }
    function sameIds(a, b) { return Array.isArray(a) && Array.isArray(b) && a.length === 3 && b.length === 3 && a.every((id, i) => Number(id) === Number(b[i])); }

    function patch(target, key, factory, cleanup = releases) {
      if (!target || typeof target[key] !== "function") return false;
      const own = Object.getOwnPropertyDescriptor(target, key);
      const original = target[key];
      const wrapper = factory(original);
      if (typeof wrapper !== "function") return false;
      Object.defineProperty(target, key, { configurable: true, writable: true, enumerable: own?.enumerable ?? false, value: wrapper });
      cleanup.push(() => {
        const descriptor = Object.getOwnPropertyDescriptor(target, key);
        if (descriptor && descriptor.value === wrapper) {
          if (cleanup === actions && !actionsReleased) {
            Object.defineProperty(target, key, { ...descriptor, value: blockNativeAction });
            return;
          }
          try { if (own) Object.defineProperty(target, key, own); else delete target[key]; } catch (_) {}
        }
      });
      return true;
    }

    function selection() {
      const ids = current().map(Number);
      if (currentIsSkin()) ids[0] = 0;
      return ids;
    }
    function favoriteRecord() {
      const ids = selection();
      if (!valid(ids)) return null;
      if (currentIsSkin()) return { kind: box.IsOriSkinShow ? "ori" : "skin", id: ids[1], border: ids[2] };
      return { kind: "combo", ids };
    }
    function sameFavorite(a, b) {
      if (!a || !b || a.kind !== b.kind) return false;
      return a.kind === "combo" ? sameIds(a.ids, b.ids) :
        Number(a.id) === Number(b.id) && (a.border ?? 0) === (b.border ?? 0);
    }
    function isFavorite() {
      const record = favoriteRecord();
      return !!record && getFavorites().some(item => sameFavorite(record, item));
    }

    function existChange() {
      if (!box.userData) return false;
      const ids = equipped();
      return current().some((id, index) => (index !== 0 || !currentIsSkin()) && Number(id) !== Number(ids[index]));
    }
    function updateBtnState() {
      if (closed) return;
      const changed = !!existChange();
      if (box.saveBtn) box.saveBtn.visible = changed;
      if (box.collectionBtn) {
        box.collectionBtn.visible = true;
        const skin = "sgx_collect_btn_" + (isFavorite() ? 1 : 0);
        if (typeof box.collectionBtn.InitSkin === "function") box.collectionBtn.InitSkin(skin, skin, skin, skin);
      }
    }
    function restorePreview() {
      if (closed) return;
      const ids = equipped();
      [box.bgId, box.avatarId, box.borderId] = ids;
      if (!currentIsSkin()) { ordinaryBg = box.bgId; ordinaryAvatar = box.avatarId; }
      box.previewDirty = false;
      box.ShowDress(...current());
      box.UpdateBtnState();
    }
    function savePreview() {
      if (!interactive()) return;
      const ids = selection();
      if (!valid(ids)) { logMessage("当前试穿不是可保存的三国秀组合"); return; }
      const ok = saveShow(ids);
      if (!ok) { logMessage("保存本地装扮失败，保留上次有效选择"); return; }
      box.previewDirty = false;
      try { box.UpdateBtnState(); } catch (_) {}
      updateMarkers(ids);
      try { if (typeof onSaved === "function") onSaved(ids.slice()); } catch (_) {}
    }
    function collectLocal() {
      if (!interactive()) return;
      const record = favoriteRecord();
      if (!record) return;
      const list = safe(() => getFavorites(), []);
      const next = Array.isArray(list) ? list.slice() : [];
      const index = next.findIndex(item => item && sameFavorite(record, item));
      if (index >= 0) next.splice(index, 1); else next.unshift(record);
      if (saveFavorites(next) !== true) { logMessage("保存本地收藏失败"); return; }
      try { box.UpdateBtnState(); } catch (_) {}
      if (view.pageIndex === PAGE.COLLECT) {
        try { view.UpdateCollectShowView(); } catch (error) { logMessage("刷新本地收藏失败 " + friendlyError(error)); }
      }
    }
    function localShowOut() {
      if (typeof this.setGrayAndTime === "function") this.setGrayAndTime();
      if (typeof this.hideNewIcon === "function") this.hideNewIcon();
      if (this.inited) {
        if (this.newIcon) this.newIcon.visible = false;
        if (this.yuLanTex) this.yuLanTex.visible = false;
      }
    }
    function isLocalRow(row) {
      return !!(row && (row.rendererData?.__xcLocalShow === true || row.data?.__xcLocalShow === true));
    }
    function clearRowGray(row) {
      if (!row) return;
      if (row.userAvatar) {
        if (typeof row.userAvatar.SetGray === "function") row.userAvatar.SetGray(false);
        if (typeof row.userAvatar.SetSkinShowGray === "function") row.userAvatar.SetSkinShowGray(false);
        if (typeof row.userAvatar.UpdateShow === "function") {
          try { row.userAvatar.UpdateShow(); } catch (_) {}
        }
      }
    }
    function applyRowSafety(row) {
      if (!row) return;
      const jx = row.JueXingbtn;
      if (jx) { try { jx.visible = false; } catch (_) {} }
      if (isLocalRow(row)) clearRowGray(row);
    }
    function interactive() {
      return !closed && !installing && isActive() && intact();
    }
    function intact() {
      return !closed && view.sgxUserShowObj === box && box.saveBtn === nativeSaveBtn &&
        box.collectionBtn === nativeCollectBtn && controls.every(c => c.intact());
    }
    function rowClick() {
      if (!interactive()) return;
      if (this.yulanClicked) { this.yulanClicked = false; return; }
      if (!view.panel?.CurDrawRenderers?.includes(this)) return;
      const data = this.data || this.rendererData;
      const favorite = data?.__xcFavoriteIds;
      let ids, kind = 0;
      if (favorite) {
        if (!valid(favorite)) return;
        box.borderId = favorite[2];
        kind = manager.IsSkinShow(favorite[1]) ? 1 : 0;
        ids = kind ? [favorite[1]] : favorite.slice();
      } else if (this.goodVO) ids = [this.goodVO.BaseID];
      else if (this.skinVO) { ids = [this.skinVO.BaseID]; kind = 1; }
      else if (this.suitVO) {
        const parts = this.suitVO.AvatarItemIDList;
        if (!Array.isArray(parts) || parts.includes(EMPTY_SHOW)) return;
        ids = isLocalRow(this) ? parts : this.getPerfectBaseIdsByList?.(parts);
      } else if (this.collectVO) {
        ids = manager.GetBaseIdsWhenSelectCollect?.(this.collectVO);
        kind = this.collectVO.length === 1 ? 1 : 0;
      }
      if (!Array.isArray(ids) || !ids.length) return;
      if (ids.some(id => itemType(id) === TYPE.SKINSHOW)) {
        const skin = ids.find(id => itemType(id) === TYPE.SKINSHOW);
        box.borderId = ids.find(id => itemType(id) === TYPE.BORDER) || box.borderId;
        ids = [skin]; kind = 1;
      }
      onPreview(ids, kind);
      // Keep native item-selection signals local to the row. Never broadcast SGX_ITEM_CLICK.
      this.event?.(this.constructor?.BUTTON_CLICK || "SgxShowItem_CLICK", this);
      this.event?.(CLICK_EVENT, this);
    }
    function patchRow(row) {
      if (!row || rowRecords.has(row)) return rowRecords.get(row);
      const record = { releases: [], events: [] };
      rowRecords.set(row, record);
      const install = (key, factory) => {
        if (typeof row[key] !== "function") return;
        patch(row, key, original => {
          const handler = factory(original);
          return function (...args) {
            return (closed ? original : handler).apply(this, args);
          };
        }, record.releases);
      };
      install("setGrayAndTime", original => function (...args) {
        const result = original.apply(this, args);
        if (isLocalRow(this)) clearRowGray(this);
        return result;
      });
      install("setGrayAndTimeByFourId", original => function (...args) {
        const result = original.apply(this, args);
        if (isLocalRow(this)) clearRowGray(this);
        return result;
      });
      install("hideNewIcon", original => function (...args) {
        if (isLocalRow(this)) {
          if (this.newIcon) this.newIcon.visible = false;
          return undefined;
        }
        return original.apply(this, args);
      });
      install("InitJxBtn", original => function (...args) {
        const result = original.apply(this, args);
        if (this.JueXingbtn) this.JueXingbtn.visible = false;
        return result;
      });
      install("updateRenderer", original => function (...args) {
        const result = original.apply(this, args);
        applyRowSafety(this);
        return result;
      });
      const originalOut = row.showOutHandler;
      const guardedOut = function (...args) {
        if (isLocalRow(this)) return localShowOut.apply(this, args);
        return originalOut.apply(this, args);
      };
      record.events.push(swapEvent(row.showSprite, CLICK_EVENT, row, row.showClickHandler, rowClick, "列表点击"));
      record.events.push(swapEvent(row.showSprite, MOUSE_OUT_EVENT, row, originalOut, guardedOut, "列表移出"));
      if (row.JueXingbtn)
        record.events.push(swapEvent(row.JueXingbtn, CLICK_EVENT, row, row.ChangeSkinJxState, blockNativeAction, "觉醒按钮"));
      applyRowSafety(row);
      return record;
    }
    function releaseRow(row, record, allow) {
      for (const event of record.events) safe(() => event.restore(allow));
      for (const release of record.releases.reverse()) safe(release);
      if (allow && !row.destroyed && row.skinVO && !isLocalRow(row)) safe(() => row.InitJxBtn?.());
    }
    function updateMarkers(ids) {
      const rows = safe(() => view.panel?.CurDrawRenderers, []) || [];
      const target = ids || equipped();
      const parts = target.map(fourId);
      const skin = safe(() => manager.IsSkinShow(target[1]) === true, false);
      for (const row of rows) {
        if (!row || typeof row.ShowUse !== "function") continue;
        try {
          if (row.goodVO) {
            const slot = ({ 12: 0, 14: 1, 13: 2 })[Number(row.goodVO.baseInfo?.TypeID)];
            row.ShowUse((!skin || slot === 2) && parts[slot] === fourId(row.goodVO.BaseID));
          } else if (row.skinVO) row.ShowUse(skin && fourId(row.skinVO.BaseID) === parts[1]);
          else if (Array.isArray(row.collectVO) && row.collectVO.length === 1)
            row.ShowUse(skin && Number(row.collectVO[0]) === parts[1]);
          else if (Array.isArray(row.collectVO) && row.collectVO.length === 3)
            row.ShowUse(!skin && row.collectVO.every(id => parts.includes(Number(id))));
          else if (row.suitVO && Array.isArray(row.suitVO.AvatarItemIDList)) {
            const suitParts = row.suitVO.AvatarItemIDList.map(fourId);
            row.ShowUse(suitParts.length === 3 && suitParts.every(id => parts.includes(id)));
          }
        } catch (_) {}
      }
    }

    // -- constructing local rows ---------------------------------------------------------
    function skinShowCandidates(nativeRows, filter) {
      const group = groups()?.get(TYPE.SKINSHOW);
      if (!group || !group.size) return { rows: [], gap: true };
      const quality = Number(filter?.quality ?? 0);
      const search = typeof filter?.search === "string" ? filter.search : "";
      const nativeFour = new Set();
      for (const row of nativeRows) {
        if (row.type !== WRAP.SKINSHOW || !row.data) continue;
        const four = row.data.baseInfo?.FourID ?? fourId(row.data.BaseID);
        if (four) nativeFour.add(Number(four));
      }
      const ownedFour = new Set();
      let owned;
      try { owned = bag.GetGoodsListByType(TYPE.SKINSHOW); } catch (_) { return { rows: [], gap: true }; }
      if (!Array.isArray(owned)) return { rows: [], gap: true };
      for (const item of owned) {
        const four = item?.baseInfo?.FourID ?? fourId(item?.BaseID);
        if (four) ownedFour.add(Number(four));
      }
      // Same countries and expansion groups as getMySkinShowListByType. Pass each
      // mask to the client's Long-aware filter (plain JS bitwise ops truncate to 32 bits).
      const generals = [];
      for (const country of [1, 2, 3, 4, 6, 5]) {
        const list = generalManager?.getGeneralListByCountry?.(country, 0, false, false, false);
        if (!Array.isArray(list)) return { rows: [], gap: true };
        generals.push(...list);
      }
      const masks = [[0], [39], [17], [3,4,5,6,33,34,13,14,15,16], [8,18],
        [9,10,19,24,28,29,30,32], [20,48], [22], [25], [43], [45], [49], [50], [51], [52], [53]];
      const allowed = new Map();
      for (const bits of masks) {
        const mask = bits.reduce((value, bit) => value + 2 ** bit, 0);
        const list = generalManager.getGeneralListByExType?.(mask, generals);
        if (!Array.isArray(list)) return { rows: [], gap: true };
        for (const general of list) if (general?.ItemID) allowed.set(Number(general.ItemID), general);
      }
      const rows = [], proto = wrapperProto(nativeRows);
      const seen = new Set(nativeRows.map(r => Number(r.data?.YuanHuaSkinID ||
        r.data?.baseInfo?.firstUsedEffect || parseInt(catalogue.byId.get(r.data?.BaseID)?.usedeffect, 10))));
      const originals = new Set(projection()?.yuanhua?.() || []);
      for (const [gid, general] of allowed) {
        // Inventory manager exposes the configured VOs through this read-only query.
        // Native skin linking may append peers. Do not borrow another general's entries.
        const skins = safe(() => skinManager.GetGeneralSkinIncludeHide(gid, true, false, false), null);
        for (const skin of Array.isArray(skins) ? skins : []) {
          if (Number(skin?.generalID) !== gid) continue;
          const skinId = Number(skin.skinID);
          const entry = group.get(skinId);
          if (!entry || seen.has(skinId)) continue;
          if (!skin.IsSkinShow || !skin.IsInComposeTime || !safe(() => skin.canUpdateDynamic(), false)) continue;
          if (quality && Number(safe(() => skin.skinlevel1(), -1)) !== quality) continue;
          if (search && !String(skin.skinname || "").includes(search)) continue;
          const four = fourId(entry.id);
          if (ownedFour.has(four) || nativeFour.has(four)) continue;
          const inventory = safe(() => skinManager.GetSkinListBySkinID(skinId), null);
          if (!Array.isArray(inventory) || inventory.length !== 0) continue;
          seen.add(skinId);
          rows.push(makeWrapper(proto, entry.item, WRAP.SKINSHOW));
        }
      }
      if (quality === 0 || quality === 5) for (const gid of originals) {
        const general = allowed.get(gid);
        if (!general || !safe(() => manager.IsOriSkinGeneral(gid), false)) continue;
        const id = Number(safe(() => manager.GetOriSkinId(gid), 0));
        if (!id || seen.has(id) || manager.GetOriSkinGeneralId(id) !== gid) continue;
        const name = "原画·" + (general.FullSpecifyNameNoColor || "");
        if (search && !name.includes(search)) continue;
        const item = originalItem(manager, id, name);
        if (!item) continue;
        seen.add(id);
        rows.push(makeWrapper(proto, item, WRAP.SKINSHOW));
      }
      return { rows, gap: false };
    }

    function suitCandidates(nativeRows) {
      const projection = getProjection();
      const suits = projection && typeof projection.suits === "function" ? safe(() => projection.suits(), null) : null;
      if (!suits) return { rows: [], gap: true };
      const types = catalogue.types;
      const nativeKeys = new Set();
      for (const row of nativeRows) {
        if (row.type !== WRAP.SUIT || !row.data) continue;
        const list = row.data.AvatarItemIDList || safe(() => row.data.List?.split(",").map(Number), null) ||
          safe(() => row.data.list?.split(",").map(Number), null);
        if (Array.isArray(list) && list.length === 3) nativeKeys.add(list.map(Number).sort((a, b) => a - b).join(","));
      }
      const seen = new Set();
      const rows = [];
      const proto = wrapperProto(nativeRows);
      const suitProto = (() => {
        for (const row of nativeRows) if (row.type === WRAP.SUIT && row.data) {
          const p = safe(() => Object.getPrototypeOf(row.data), null);
          if (p && p !== Object.prototype) return p;
        }
        return null;
      })();
      const add = (entry, groupName) => {
        const list = Array.isArray(entry?.ids) ? entry.ids.map(Number) : [];
        if (list.length !== 3) return;
        if (!list.every(id => usableId(id))) return;
        const slot = { bg: 0, avatar: 0, border: 0 };
        for (const id of list) {
          const type = types?.get(id);
          if (type === TYPE.BG && !slot.bg) slot.bg = id;
          else if (type === TYPE.AVATAR && !slot.avatar) slot.avatar = id;
          else if (type === TYPE.BORDER && !slot.border) slot.border = id;
          else return; // unknown, placeholder or duplicate slot
        }
        if (!slot.bg || !slot.avatar || !slot.border) return;
        const key = [slot.bg, slot.avatar, slot.border].sort((a, b) => a - b).join(",");
        if (seen.has(key) || nativeKeys.has(key)) return;
        seen.add(key);
        const ordered = [slot.bg, slot.avatar, slot.border];
        const suit = suitProto ? Object.create(suitProto) : {};
        const define = (name, value) => { try { Object.defineProperty(suit, name, { configurable: true, enumerable: true, writable: true, value }); } catch (_) {} };
        define("name", String(entry.name || ""));
        define("index", Number(entry.index) || 0);
        define("list", ordered.join(","));
        define("AvatarItemIDList", ordered.slice());
        define("SortType", 1);
        define("MaxActiveTime", 0);
        define("maxActiveTime", 0);
        define("SetMaxActiveTime", function () { this.MaxActiveTime = 0; this.maxActiveTime = 0; });
        define("group", groupName);
        rows.push(makeWrapper(proto, suit, WRAP.SUIT));
      };
      for (const entry of suits.specials || []) add(entry, "special");
      for (const group of suits.series || []) for (const entry of group.items || []) add({ ...entry, name: entry.name || group.name }, group.name || "series");
      return { rows, gap: false };
    }

    function collectFavorites(nativeRows) {
      const list = safe(() => getFavorites(), []);
      const rows = [];
      const proto = wrapperProto(nativeRows);
      for (const record of Array.isArray(list) ? list : []) {
        if (!record || typeof record !== "object") continue;
        try {
          if (record.kind === "ori" || record.kind === "skin") {
            const id = Number(record.id);
            const ids = [0, id, record.border ?? 0];
            if (!valid(ids) || !manager.IsSkinShow(id)) continue;
            const item = record.kind === "ori" ? originalItem(manager, id) : makeDisplayItem(id);
            if (!item) continue;
            const wrapper = makeWrapper(proto, item, WRAP.SKINSHOW);
            wrapper.__xcFavoriteIds = ids;
            rows.push(wrapper);
          } else if (record.kind === "combo" && Array.isArray(record.ids) && record.ids.length === 3) {
            const ids = record.ids.map(Number);
            if (!valid(ids)) continue;
            const wrapper = makeWrapper(proto, ids.map(id => String(id ? fourId(id) : 0)), WRAP.COLLECT);
            wrapper.__xcFavoriteIds = ids;
            rows.push(wrapper);
          }
        } catch (error) { logMessage("读取本地收藏失败 " + friendlyError(error)); }
      }
      return rows;
    }

    function mergeList() {
      const provider = safe(() => view.panel?.DataProvider, null);
      const nativeRows = (Array.isArray(provider) ? provider : (Array.isArray(view.bagDatas) ? view.bagDatas : []))
        .filter(row => row && !row.__xcLocalShow);
      const page = Number(view.pageIndex);
      let locals = [];
      if (page === PAGE.COLLECT) locals = collectFavorites(nativeRows);
      else if (page === PAGE.SKINSHOW) locals = skinShowCandidates(nativeRows, filters.skin).rows;
      else if (page === PAGE.SUIT) locals = suitCandidates(nativeRows).rows;
      else if (page === 3 || page === 4 || page === 5) {
        const type = page === 4 ? TYPE.BG : page === 5 ? TYPE.BORDER : TYPE.AVATAR;
        const group = groups()?.get(type);
        if (group && group.size) {
          const filter = filters.one || { quality: 0, search: null };
          const quality = Number(filter.quality ?? 0);
          const search = typeof filter.search === "string" ? filter.search : "";
          const inventory = safe(() => bag.GetGoodsListByType(type), null);
          if (!Array.isArray(inventory)) return;
          const ownedFour = new Set(inventory.map(item => fourId(item?.BaseID)));
          for (const row of nativeRows) {
            const id = Number(row.data?.BaseID ?? row.data?.baseInfo?.ID ?? 0);
            if (id) ownedFour.add(fourId(id));
          }
          const proto = wrapperProto(nativeRows);
          for (const [key, entry] of group) {
            if (ownedFour.has(key)) continue;
            const itemQuality = entry.quality == null ? 1 : Number(entry.quality);
            if (quality && itemQuality !== quality) continue;
            const name = String(entry.item?.baseInfo?.name ?? entry.name ?? "");
            if (search && name.indexOf(search) < 0) continue;
            locals.push(makeWrapper(proto, entry.item, WRAP.ONE));
          }
        }
      }
      if (!locals.length) return;
      const merged = page === PAGE.COLLECT ? locals.concat(nativeRows) : nativeRows.concat(locals);
      try { view.panel.DataProvider = merged; } catch (error) { logMessage("写入展示副本失败 " + friendlyError(error)); }
    }

    function installPage() {
      for (const key of ["updateOneShowView", "updateSkinShowView"]) {
        patch(view, key, original => function (...args) {
          if (!closed && isActive())
            filters[key === "updateOneShowView" ? "one" : "skin"] = { quality: args[0] ?? 0, search: args[1] ?? null };
          return original.apply(this, args);
        });
      }
      if (!patch(view, "updateItems", original => function (...args) {
        const result = original.apply(this, args);
        if (closed || !isActive() || this !== view || !intact()) return result;
        try { mergeList(); } catch (error) { logMessage("合并三国秀列表失败 " + friendlyError(error)); }
        return result;
      })) throw Error("无法接管列表");
      if (!patch(view.panel, "drawRenderers", original => function (...args) {
        const result = original.apply(this, args);
        if (closed || !isActive()) return result;
        try {
          for (const row of this.CurDrawRenderers || []) {
            if (!row) continue;
            patchRow(row);
            applyRowSafety(row);
          }
          updateMarkers();
        } catch (error) {
          rowFailure = error;
          if (!installing) {
            logMessage("列表事件冲突，已停止接管 " + friendlyError(error));
            failedViews.set(view, error?.sgxReason || "列表事件冲突，请重开三国秀");
            dispose();
          }
        }
        return result;
      })) throw Error("无法接管列表行");
    }

    // -- preview box behavior -----------------------------------------------------------
    function itemType(id) {
      const type = typeOf(Number(id));
      if (type) return type;
      const item = safe(() => bag.GetGoodsByBaseID(id), null);
      return Number(safe(() => item?.baseInfo?.TypeID, 0)) || 0;
    }
    function onPreview(ids, kind) {
      if (!interactive()) return;
      if (!Array.isArray(ids) || !ids.length) return;
      try {
        box.previewDirty = true;
        if (Number(kind) === 1) {
          const id = Number(ids[0]);
          if (!id) return;
          if (!currentIsSkin()) { ordinaryBg = box.bgId; ordinaryAvatar = box.avatarId; }
          box.bgId = 0;
          box.avatarId = id;
          box.ShowDress(...current());
          box.UpdateBtnState();
          return;
        }
        // SGX path: a border click while showing a skin show toggles the border only.
        if (currentIsSkin() && ids.length === 1 && itemType(ids[0]) === TYPE.BORDER) {
          const id = Number(ids[0]);
          box.borderId = fourId(id) === fourId(box.borderId) ? 0 : id;
          if (typeof box.userAvatar?.UpdateSkinShowBorder === "function") box.userAvatar.UpdateSkinShowBorder(box.borderId);
          box.UpdateBtnState();
          return;
        }
        if (currentIsSkin()) {
          box.bgId = ordinaryBg;
          box.avatarId = ordinaryAvatar;
        }
        for (const raw of ids) {
          const id = Number(raw);
          if (!id) continue;
          const type = itemType(id);
          if (type === TYPE.BG) box.bgId = id;
          else if (type === TYPE.AVATAR) box.avatarId = id;
          else if (type === TYPE.BORDER) box.borderId = id;
        }
        if (currentIsSkin() && typeof box.selectDefaultAvatar === "function") box.selectDefaultAvatar();
        if (!currentIsSkin()) { ordinaryBg = box.bgId; ordinaryAvatar = box.avatarId; }
        box.ShowDress(...current());
        box.UpdateBtnState();
      } catch (error) { logMessage("本地试穿失败 " + friendlyError(error)); }
    }

    function installPreview() {
      controls.push(swapEvent(nativeSaveBtn, CLICK_EVENT, box, nativeSave, savePreview, "保存按钮", true));
      controls.push(swapEvent(nativeCollectBtn, CLICK_EVENT, box, nativeCollect, collectLocal, "收藏按钮", true));
      controls.push(swapEvent(manager, SGX_ITEM_CLICK, box, nativePreview, null, "试穿"));
      for (const [method, handler] of [
        ["onClickSaveBtn", savePreview], ["onClickCollectBtn", collectLocal],
        ["WearTempShow", blockNativeAction], ["SendSkinShowSave", blockNativeAction], ["SendSuitSave", blockNativeAction],
        ["ExistChange", existChange], ["UpdateBtnState", updateBtnState],
      ]) {
        const action = handler !== existChange && handler !== updateBtnState;
        if (!patch(box, method, original => function (...args) {
          if (closed) return action && !actionsReleased ? undefined : original.apply(this, args);
          return handler.apply(this, args);
        }, action ? actions : releases)) throw Error("预览框缺少 " + method);
      }
      // initAvatarShow is registered by reference on the bag and skin manager.
      // Keep its identity for removeEventListener and intercept only its rendering step.
      if (!patch(box, "ShowDress", original => function (...args) {
        if (!closed && !box.previewDirty && isActive()) {
          const ids = equipped();
          [box.bgId, box.avatarId, box.borderId] = ids;
          return original.apply(this, ids);
        }
        return original.apply(this, args);
      })) throw Error("无法接管预览刷新");
      patch(box, "destroy", original => function (...args) {
        dispose(true);
        return original.apply(this, args);
      });
    }
    function refreshList() {
      if (view.pageIndex === PAGE.COLLECT) view.UpdateCollectShowView();
      else if (view.pageIndex === PAGE.SUIT) view.updateSuitShowView();
      else {
        const skin = view.pageIndex === PAGE.SKINSHOW;
        const filter = filters[skin ? "skin" : "one"];
        const quality = filter?.quality ?? view.getCurQualityValue?.() ?? 0;
        const search = filter ? filter.search : view.searchView?.text || null;
        if (skin) view.updateSkinShowView(quality, search);
        else view.updateOneShowView(quality, search);
      }
      view.panel?.refresh?.();
    }
    function redraw() {
      if (closed) return;
      refreshList();
      if (rowFailure) throw rowFailure;
    }
    function dispose(destroying = false) {
      if (closed) return;
      closed = true;
      if (activeBinding === api) activeBinding = null;
      if (box.__xcLocalSgxBinding === api) delete box.__xcLocalSgxBinding;
      const alive = !destroying && !view.destroyed && !box.destroyed && view.sgxUserShowObj === box;
      let restored = alive;
      // Local listeners are inert. Restore data first, then release actions last.
      for (const release of releases.reverse()) safe(release);
      if (alive && exposed) {
        try {
          box.previewDirty = false;
          box.initAvatarShow();
          if (!sameIds(current(), official())) throw Error("官方装扮恢复不完整");
          if (view.selectData?.__xcLocalShow) view.selectData = null;
          refreshList();
          const data = view.panel.dataProvider ?? view.panel.DataProvider;
          if (!Array.isArray(data) || data.some(row => row?.__xcLocalShow)) throw Error("本地行未撤销");
          view.updateUsing?.();
        } catch (error) {
          restored = false;
          failedViews.set(view, "官方装扮恢复失败，请重开三国秀");
          safe(() => { view.panel.DataProvider = []; });
          safe(() => { [box.bgId, box.avatarId, box.borderId] = official(); });
          safe(() => { nativeSaveBtn.visible = nativeCollectBtn.visible = false; });
          logMessage("无法恢复官方装扮，已停用操作，请重开三国秀窗口 " + friendlyError(error));
        }
      }
      // Restore only our own actions. A failed restore leaves them inert until window recreation.
      actionsReleased = restored || !alive;
      for (const release of actions.reverse()) safe(release);
      for (const [row, record] of rowRecords) releaseRow(row, record, restored);
      rowRecords.clear();
      for (const control of controls.reverse()) safe(() => control.restore(restored));
      controls.length = 0;
      if (nativeSaveBtn && !nativeSaveBtn.destroyed && nativeSaveBtn.label === "本地使用")
        safe(() => { nativeSaveBtn.label = label; });
    }
    const api = { view, box, redraw, restorePreview, updateMarkers, dispose, intact, isClosed: () => closed };
    if (failedViews.has(view) || box.__xcLocalSgxBinding) throw Error("页面已停用或存在其他接管，请重开三国秀窗口");
    try {
      installPreview();
      installPage();
      exposed = true;
      restorePreview();
      redraw();
      if (!intact()) throw Error("接管期间原生事件已变化");
      nativeSaveBtn.label = "本地使用";
      installing = false;
      activeBinding = api;
      return api;
    } catch (error) {
      failedViews.set(view, error?.sgxReason || "接管失败，请重开三国秀");
      dispose();
      throw error;
    }
  }

  function releaseBinding() {
    const binding = activeBinding;
    activeBinding = null;
    if (binding) { try { binding.dispose(); } catch (_) {} }
  }
  return Object.freeze({
    locate, installViewHooks, uninstallViewHooks, createBinding,
    paintSelf, restoreSelf, releaseBinding,
    validateSelection: (ids, manager) => validateSelection(ids, manager || locate().manager),
    bindingIssue: view => failedViews.get(view),
    hasActiveBinding: () => !!activeBinding && !activeBinding.isClosed(),
    log,
  });
};
