// Isolated Sanguoxiu (三国秀) migration checks: SGX01..SGX10 / V01..V08.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const createLocalSgx = require("../src/features/local-sgx");
const createLocalSgxClient = require("../src/adapters/local-sgx-client");
const root = path.resolve(__dirname, "..");
let passed = 0;
const results = [];
function check(name, fn) { fn(); passed++; results.push(name); process.stdout.write("PASS " + name + "\n"); }
function equal(a, b, message) { assert.deepEqual(a, b, message); }
function sourceText(file) { return fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n"); }

// --- shipped wiring / release mapping ------------------------------------------------
check("SGX02 main script registers local-sgx once and release mapping carries both modules", () => {
  const main = sourceText("resources/daxiaochao.user.js");
  assert.equal((main.match(/id:"local-sgx", name:"本地三国秀"/g) || []).length, 1);
  assert(main.includes("// BEGIN GENERATED MODULE: local-sgx-client") && main.includes("// BEGIN GENERATED MODULE: local-sgx\n  // Source: src/features/local-sgx.js"));
  assert(main.includes("getGoodsProjection: () => window.XC?.initMap?.localSgx"));
  assert(main.includes('localSgx: (() => {'));
  assert(main.includes('"gn_pub_sanguoxiu_info_config.sgs"'));
  const manifest = require("../release-files.json");
  for (const [source, target] of [
    ["electron-next/src/adapters/local-sgx-client.js", "modules/adapters/local-sgx-client.js"],
    ["electron-next/src/features/local-sgx.js", "modules/features/local-sgx.js"],
  ]) assert(manifest.files.some(row => row.sourceRoot === "repo" && row.source === source && row.target === target), source);
});
check("SGX02/SGX09 MIT header and debug channel conventions", () => {
  const source = sourceText("src/adapters/local-sgx-client.js") + sourceText("src/features/local-sgx.js");
  assert(!/console\.(log|debug|warn|error)\s*\(/.test(source));
  assert(!/CheckUserAvatarAnimate|PlaySeatShowAnimate/.test(source));
  assert(source.includes("MIT License") && source.includes("Copyright (c) 2026 Usernametoolongmaximumis39"));
  assert(sourceText("resources/daxiaochao.user.js").includes("Copyright (c) 2026 Usernametoolongmaximumis39"));
});

// --- isolated native stubs ------------------------------------------------------------
function emitter() {
  return {
    _events: {},
    on(type, caller, method) {
      const list = this.handlers(type);
      if (!list.some(h => h.caller === caller && h.method === method)) list.push({ caller, method });
      this._events[type] = list.length === 1 ? list[0] : list;
    },
    off(type, caller, method) {
      this._events[type] = this.handlers(type).filter(h => h.caller !== caller || h.method !== method);
    },
    event(type, ...args) { for (const item of this.handlers(type)) item.method?.apply(item.caller, args); },
    emit(type, ...args) { this.event(type, ...args); },
    count(type) { return this.handlers(type).length; },
    handlers(type) { return [].concat(this._events[type] || []).filter(Boolean); },
  };
}

const ROWS = [
  { id: 300109, type: 14, name: "标准版曹操", usedeffect: "15", period: 315360000, picId: 15, quality: 1 },
  { id: 301001, type: 14, name: "测试形象甲", usedeffect: "21", period: 2592000, picId: 21, quality: 2 },
  { id: 301009, type: 14, name: "测试形象甲", usedeffect: "21", period: 315360000, picId: 21, quality: 2 },
  { id: 302001, type: 14, name: "乙形象", usedeffect: "22", period: 315360000, picId: 22, quality: 1 },
  { id: 3051609, type: 14, name: "敬请期待", usedeffect: "0", period: 315360000, picId: 0, quality: 1 },
  { id: 400109, type: 12, name: "戎马岁月", usedeffect: "3", period: 315360000, picId: 3, quality: 1 },
  { id: 401001, type: 12, name: "测试背景", usedeffect: "31", period: 315360000, picId: 31, quality: 1 },
  { id: 401101, type: 12, name: "臻品背景", usedeffect: "32", period: 315360000, picId: 32, quality: 2 },
  { id: 500109, type: 13, name: "边框旧", usedeffect: "4", period: 315360000, picId: 4, quality: 1 },
  { id: 501001, type: 13, name: "测试边框", usedeffect: "41", period: 315360000, picId: 41, quality: 1 },
  { id: 630001, type: 36, name: "皮肤秀甲", usedeffect: "9001", period: 315360000, picId: 9001, quality: null },
  { id: 630101, type: 36, name: "皮肤秀乙", usedeffect: "9002", period: 315360000, picId: 9002, quality: null },
  { id: 630201, type: 36, name: "已有皮肤秀", usedeffect: "9003", period: 315360000, picId: 9003, quality: null },
];
const SKINS = new Map([
  [9001, { skinID: 9001, baseID: 630001, skinname: "关兴皮肤秀", level: 3, generalID: 101, SkinHeadVo: "head://9001" }],
  [9002, { skinID: 9002, baseID: 630101, skinname: "曹叡皮肤秀", level: 2, generalID: 102, SkinHeadVo: "head://9002" }],
  [9003, { skinID: 9003, baseID: 630201, skinname: "已有皮肤秀", level: 1, generalID: 101, SkinHeadVo: "head://9003" }],
  [20100, { skinID: 20100, baseID: 20100, skinname: "原画·测试武将", level: 4, generalID: 201, SkinHeadVo: "head://20100" }],
]);
const SUIT_PROJECTION = {
  specials: [{ name: "套装甲", index: 1, ids: [401001, 300109, 501001] }],
  series: [
    { name: "系列A", index: 1, items: [
      { name: "系列套装", index: 10, ids: [401101, 301009, 501001] },
      { name: "缺件套装", index: 9, ids: [401001, 301009, 501999] },
      { name: "重复套装", index: 8, ids: [401001, 300109, 501001] },
    ] },
  ],
};
const YUANHUA = [201];

function makeEnv(options = {}) {
  const logs = [];
  const storageMap = new Map();
  let storageFail = null;
  const intervals = new Map();
  let intervalSeq = 0;
  const window = {
    location: { host: "ol.test" },
    Laya: { Event: { CLICK: "click", MOUSE_OUT: "mouseout" } },
    setInterval(fn, ms) { const id = ++intervalSeq; intervals.set(id, { fn, ms }); return id; },
    clearInterval(id) { intervals.delete(id); },
  };
  const storage = {
    getItem(key) { return storageMap.has(key) ? storageMap.get(key) : null; },
    setItem(key, value) { if (storageFail && storageFail(key)) throw Error("storage quota"); storageMap.set(key, String(value)); },
  };
  const projectionRows = ROWS.map(row => Object.freeze({ ...row }));
  const projection = {
    goods: () => projectionRows,
    suits: () => SUIT_PROJECTION,
    yuanhua: () => YUANHUA,
  };
  const qualityById = new Map(ROWS.map(row => [row.id, row.quality]));
  const goodsById = new Map(ROWS.map(row => [row.id, row]));

  function baseInfo(row) {
    return {
      ID: row.id, TypeID: row.type, name: row.name, FourID: Math.floor(row.id / 100),
      period: row.period, isForeverProp: row.period >= 315360000, PicID: row.picId,
    };
  }
  function GoodsItem() {}
  GoodsItem.prototype.encodeByIdAndNum = function (id, count) {
    const row = goodsById.get(Number(id));
    this.ID = 0; this.BaseID = Number(id); this.Count = count; this.PackageType = 0;
    this.baseInfo = row ? baseInfo(row) : null;
    this.bitMark = 0; this.Expirydate = 0; this.ActiveTime = 0;
  };
  const itemCache = new Map();
  function makeItem(id, count = 1) {
    const key = id + ":" + count;
    if (!itemCache.has(key)) { const item = new GoodsItem(); item.encodeByIdAndNum(id, count); itemCache.set(key, item); }
    return itemCache.get(key);
  }
  const owned = options.owned === undefined ? { 12: [400109], 13: [500109], 14: [300109], 36: [630201] } : options.owned;
  const inventory = new Map();
  const ownedByType = new Map([[12, []], [13, []], [14, []], [36, []]]);
  for (const type of Object.keys(owned)) for (const id of owned[type]) {
    const item = makeItem(id, 1);
    ownedByType.get(Number(type)).push(item);
    inventory.set(id, item);
  }

  const bagCalls = [];
  const bag = {
    ...emitter(),
    selfBagFinished: options.bagFinished !== false,
    GetGoodsByBaseID(id) { return inventory.get(Number(id)) || null; },
    GetGoodsListByType(type) { bagCalls.push(Number(type)); if (bag.throwType === Number(type)) throw Error("bag failure"); return (ownedByType.get(Number(type)) || []).slice(); },
    GetGoodsNumByBaseID(id) { return inventory.has(Number(id)) ? 1 : 0; },
    _events: {},
  };

  function skinVO(entry) {
    if (!entry) return null;
    return {
      ...entry,
      skinlevel1() { return entry.level; },
      canUpdateDynamic() { return true; },
      IsSkinShow: true,
      IsInComposeTime: true,
    };
  }
  const skinManager = {
    ...emitter(),
    GetGeneralSkinIncludeHide(gid) {
      return [...SKINS.values()].filter(skin => skin.generalID === Number(gid)).map(skinVO);
    },
    GetSkinListBySkinID(id) {
      const skin = SKINS.get(Number(id));
      if (!skin) return [];
      const item = inventory.get(skin.baseID);
      return item ? [item] : [];
    },
  };
  const generalManager = {
    getGeneralListByCountry(country) {
      if (country === 1) return [{ ItemID: 101 }, { ItemID: 102 }];
      if (country === 2) return [{ ItemID: 201, FullSpecifyNameNoColor: "测试武将" }];
      return [];
    },
    getGeneralListByExType(mask, generals) { return mask === 1 ? generals.slice() : []; },
  };

  const writes = { move: 0, favo: 0, favoDelete: 0, skinState: 0, deleteNew: 0, saveConfig: 0, saveNew: 0, unequip: 0 };
  const managerEmitter = emitter();
  const manager = Object.assign(managerEmitter, {
    sgxNewList: ["4001", "5001"],
    sgxFavoriteList: [["4001", "3001", "5001"]],
    SendMoveGoodsReq() { writes.move++; },
    SendUnequipBorderReq() { writes.unequip++; },
    addToFavo() { writes.favo++; },
    addOrDeleteToFavo() { writes.favoDelete++; },
    UpdateSgxSkinState() { writes.skinState++; },
    deleteToNew(four) { writes.deleteNew++; const index = this.sgxNewList.indexOf(String(four)); if (index >= 0) this.sgxNewList.splice(index, 1); },
    saveConfiger() { writes.saveConfig++; },
    saveNewConfiger() { writes.saveNew++; },
    IsSkinShow(id) {
      const row = goodsById.get(Number(id));
      if (row && row.type === 36) return true;
      return Number(id) === 20100;
    },
    GetOriSkinGeneralId(id) { return Number(id) === 20100 ? 201 : 0; },
    IsOriSkinGeneral(gid) { return Number(gid) === 201; },
    GetOriSkinId(gid) { return Number(gid) === 201 ? 20100 : 0; },
    IsOriSkinDynamic() { return true; },
    createOriSkinBaseInfo(id, name) { return { ID: Number(id), TypeID: 36, name, FourID: Math.floor(Number(id) / 100), isForeverProp: true, period: 315360000, PicID: Number(id) }; },
    GetOriSkinStatus() { return true; },
    GetBagSuitNum() { return (options.ownedSuits || []).slice(); },
    hasItem(id, list) { return (list || []).some(item => item.BaseID === id); },
  });
  const proxy = { _events: { ClientSanguoxiuTypeCountRep: [{ caller: manager }] } };

  function makeSelf(clientId, serverId = "1") {
    const self = {
      ...emitter(),
      ClientId: clientId, ServerId: serverId,
      BackgroundShopItemID: 400109, AvatarShopItemID: 300109, BorderShopItemID: 500109,
      _events: { UPDATE_SGX_SHOW: [] },
      GetUserHeadUrl(pic) { return "head://" + pic; },
    };
    return self;
  }
  let currentSelf = makeSelf(options.clientId || 1001);

  function makeSelfNode(self) {
    const node = {
      data: self, destroyed: false, visible: true, parent: {},
      calls: { refresh: 0, avatar: [], skin: [], border: [] },
      RefreshShow() { this.calls.refresh++; },
      UpdateAvatarShow(bg, avatar, border) { this.last = { bg, avatar, border }; this.calls.avatar.push([bg, avatar, border]); },
      UpdateSkinShow(id) { this.lastSkin = id; this.calls.skin.push(id); },
      UpdateSkinShowBorder(id) { this.calls.border.push(id); },
    };
    return node;
  }
  const selfNode = makeSelfNode(currentSelf);
  const otherSelf = makeSelf(2002);
  const otherNode = makeSelfNode(otherSelf);
  currentSelf._events.UPDATE_SGX_SHOW.push({ caller: selfNode });
  currentSelf._events.UPDATE_SGX_SHOW.push({ caller: otherNode });

  class Wrapper { constructor(data, type) { this.data = data; this.type = type; } }
  const nativeTracker = { saveHandler: 0, collectHandler: 0, previewHandler: 0, nativeJx: 0, validateCalls: 0 };

  function makeBox(viewRef) {
    const box = Object.assign(emitter(), {});
    const saveEmitter = emitter();
    saveEmitter.label = "保存形象";
    saveEmitter.visible = true;
    const collectEmitter = emitter();
    collectEmitter.InitSkin = function (skin) { this.skin = skin; };
    collectEmitter.visible = true;
    collectEmitter.skin = "sgx_collect_btn_0";
    Object.assign(box, {
      userData: currentSelf,
      bgId: currentSelf.BackgroundShopItemID,
      avatarId: currentSelf.AvatarShopItemID,
      borderId: currentSelf.BorderShopItemID,
      previewDirty: false,
      saveBtn: saveEmitter,
      collectionBtn: collectEmitter,
      headTex: { skin: "" },
      userAvatar: {
        calls: [],
        UpdateAvatarShow(bg, avatar, border) { this.calls.push(["avatar", bg, avatar, border]); },
        UpdateSkinShow(id) { this.calls.push(["skin", id]); },
        UpdateSkinShowBorder(id) { this.calls.push(["border", id]); },
      },
      getCollectLists() { return [Math.floor(this.bgId / 100).toString(), Math.floor(this.avatarId / 100).toString(), Math.floor(this.borderId / 100).toString()]; },
      onClickSaveBtn() {
        nativeTracker.saveHandler++;
        if (manager.IsSkinShow(this.avatarId)) this.SendSkinShowSave(); else this.SendSuitSave();
        manager.addToFavo(this.getCollectLists(), false);
      },
      onClickCollectBtn() { nativeTracker.collectHandler++; manager.addOrDeleteToFavo(this.getCollectLists()); this.UpdateBtnState(); },
      WearTempShow() { this.SendSuitSave(); },
      SendSkinShowSave() { manager.SendMoveGoodsReq(1, 0, 0, 0); },
      SendSuitSave() { manager.SendMoveGoodsReq(1, 0, 0, 0); },
      ExistChange() { return this.avatarId !== this.userData.AvatarShopItemID || this.borderId !== this.userData.BorderShopItemID || this.bgId !== this.userData.BackgroundShopItemID; },
      UpdateBtnState() {
        this.saveBtn.visible = this.ExistChange();
        this.collectionBtn.visible = !this.IsOriSkinShow;
        this.collectionBtn.InitSkin("sgx_collect_btn_0", "sgx_collect_btn_0", "sgx_collect_btn_0", "sgx_collect_btn_0");
      },
      InitSkin(skin) { this.skin = skin; },
      initAvatarShow() {
        if (this.previewDirty && this.ExistChange()) return this.UpdateBtnState();
        this.bgId = this.userData.BackgroundShopItemID; this.avatarId = this.userData.AvatarShopItemID; this.borderId = this.userData.BorderShopItemID;
        this.ShowDress(this.bgId, this.avatarId, this.borderId);
        this.UpdateBtnState(); this.previewDirty = false;
      },
      ShowDress(bg, avatar, border) {
        const skin = manager.IsSkinShow(avatar);
        if (skin) { this.userAvatar.UpdateSkinShow(avatar); this.userAvatar.UpdateSkinShowBorder(border); }
        else this.userAvatar.UpdateAvatarShow(bg, avatar, border);
      },
      selectDefaultAvatar() { this.avatarId = 300109; this.headTex.skin = "head://15"; },
      destroy() {
        manager.off("SGX_ITEM_CLICK", this, this.onClickSgxItem);
        bag.off("PROP_REFRESH_NUM_SPECIAL", this, this.initAvatarShow);
        for (const key of skinEvents) skinManager.off(key, this, this.initAvatarShow);
        this.destroyed = true;
        this.userData = this.userAvatar = null;
      },
      onClickSgxItem(ids, kind) {
        nativeTracker.previewHandler++;
        this.previewDirty = true;
        if (kind === 1) { this.avatarId = ids[0]; this.userAvatar.UpdateSkinShow(ids[0]); this.userAvatar.UpdateSkinShowBorder(this.borderId); }
        else { for (const id of ids) { const row = goodsById.get(id); if (!row) continue; if (row.type === 12) this.bgId = id; else if (row.type === 14) this.avatarId = id; else if (row.type === 13) this.borderId = id; else if (row.type === 36) { this.avatarId = id; manager.addOrDeleteToFavo(this.getCollectLists()); } } this.userAvatar.UpdateAvatarShow(this.bgId, this.avatarId, this.borderId); }
        this.UpdateBtnState();
      },
    });
    Object.defineProperty(box, "IsSkinShow", { configurable: true, get() { return manager.IsSkinShow(this.avatarId); } });
    Object.defineProperty(box, "IsOriSkinShow", { configurable: true, get() { return manager.GetOriSkinGeneralId(this.avatarId) > 0; } });
    // Real Laya binding: listeners retain the handler reference present at bind time.
    saveEmitter.on("click", box, box.onClickSaveBtn);
    collectEmitter.on("click", box, box.onClickCollectBtn);
    manager.on("SGX_ITEM_CLICK", box, box.onClickSgxItem);
    const skinEvents = ["SKIN_COMPOSE_SUCCED", "SKIN_DECOMPOSE_SUCCED", "SKIN_DYNAMIC_SUCCED", "UPDATESKINSTATUS_CHANGE"];
    bag.on("PROP_REFRESH_NUM_SPECIAL", box, box.initAvatarShow);
    for (const key of skinEvents) skinManager.on(key, box, box.initAvatarShow);
    return box;
  }

  function makeRow(wrapper, delegated = true) {
    const row = Object.assign(emitter(), {
      inited: true, destroyed: false,
      rendererData: wrapper, data: wrapper,
      goodVO: null, skinVO: null, suitVO: null, collectVO: null, baseInfo: null,
      newIcon: { visible: true }, usingIcon: { visible: false }, showUse: false,
      userAvatar: {
        gray: false, skinGray: false, updates: 0,
        SetGray(v) { this.gray = !!v; }, SetSkinShowGray(v) { this.skinGray = !!v; }, UpdateShow() { this.updates++; },
      },
      showSprite: emitter(),
      JueXingbtn: Object.assign(emitter(), { visible: false, InitSkin() {} }),
      ShowUse(v) { this.showUse = !!v; },
      showClickHandler() {
        const ids = this.goodVO ? [this.goodVO.BaseID] : this.skinVO ? [this.skinVO.BaseID] : this.suitVO?.AvatarItemIDList;
        manager.event("SGX_ITEM_CLICK", ids, this.skinVO ? 1 : 0);
        this.event("click", this);
      },
      RefreshSelect() {}, RefreshUseing() {},
      setGrayAndTime() { this.userAvatar.SetGray(true); this.userAvatar.SetSkinShowGray(true); },
      setGrayAndTimeByFourId() { this.userAvatar.SetGray(true); },
      hideNewIcon() {
        if (Array.isArray(this.collectVO)) for (const id of this.collectVO) manager.deleteToNew(id);
        else if (this.skinVO) manager.deleteToNew(this.skinVO.baseInfo.FourID);
      },
      showOutHandler() {
        if (this.goodVO) manager.deleteToNew(Math.floor(this.goodVO.BaseID / 100));
        else if (this.suitVO || this.collectVO) this.setGrayAndTime();
        this.hideNewIcon();
        if (this.inited) this.newIcon.visible = false;
      },
      InitJxBtn() { this.JueXingbtn.visible = true; },
      ChangeSkinJxState() { nativeTracker.nativeJx++; manager.UpdateSgxSkinState(1, 1); },
      updateRenderer(next) {
        this.rendererData = next; this.data = next;
        this.goodVO = next.type === 3 ? next.data : null;
        this.skinVO = next.type === 1 ? next.data : null;
        this.suitVO = next.type === 2 ? next.data : null;
        this.collectVO = next.type === 0 ? next.data : null;
        if (this.skinVO) this.InitJxBtn();
        if (this.suitVO || this.collectVO) this.setGrayAndTime();
      },
    });
    row.showSprite.on("click", row, row.showClickHandler);
    row.showSprite.on("mouseout", row, row.showOutHandler);
    if (delegated) {
      // OL's sprite button handles the physical click itself and forwards user
      // callbacks through a different Laya.EventDispatcher (UF.on/off).
      const button = row.JueXingbtn;
      button.on("click", button, function (e) {
        this.mouseCalls = (this.mouseCalls || 0) + 1;
        this.eventDispatcher.event("click", e);
      });
      button.eventDispatcher = emitter();
      button.on = function (...args) { return this.eventDispatcher.on(...args); };
      button.off = function (...args) { return this.eventDispatcher.off(...args); };
    }
    row.JueXingBtnBind = row.JueXingbtn.on("click", row, row.ChangeSkinJxState);
    row.updateRenderer(wrapper);
    return row;
  }

  class StubSgxView {
    constructor() { super_ctor(this); }
    Init() { this.initCalls = (this.initCalls || 0) + 1; }
    Reset() { this.resetCalls = (this.resetCalls || 0) + 1; }
  }
  function super_ctor(view) {
    const rootNode = { destroyed: false, visible: true, parent: null };
    const tabGroup = { SelectedIndex: 3 };
    const qualityBox = { selectedIndex: 0 };
    const searchView = { text: "" };
    const panel = {
      DataProvider: [], CurDrawRenderers: [], refreshCalls: 0, vScrollBar: { value: 0 },
      refresh() { this.refreshCalls++; },
      drawRenderers() { return this.CurDrawRenderers; },
    };
    const box = makeBox(view);
    Object.assign(view, {
      parent: rootNode, visible: true, destroyed: false,
      pageIndex: 3, tabGroup, qualityBox, searchView, panel, sgxUserShowObj: box,
      bagDatas: [], collectionBtn: emitter(),
      collectionClicks: 0,
      onClickCollectBtn() { this.collectionClicks++; },
      onClickTabBtn() {
        const target = this.tabGroup.SelectedIndex;
        if (target < 0) return;
        this.pageIndex = target;
        if (target === 0) { this.ReqCount = (this.ReqCount || 0) + 1; this.UpdateCollectShowView(); }
        else if (target === 1) this.updateSkinShowView();
        else if (target === 2) this.updateSuitShowView();
        else this.updateOneShowView();
        this.panel.refresh();
      },
      updateItems() { this.panel.DataProvider = this.bagDatas; this.panel.vScrollBar.value = 0; },
      UpdateCollectShowView() {
        if (this.pageIndex !== 0) return;
        const official = options.officialFavorites || [];
        this.bagDatas = official.map(ids => new Wrapper(String(ids).split(","), 0));
        this.updateItems();
      },
      updateSkinShowView(quality = 0, search = null) {
        if (this.pageIndex !== 1) return;
        this.nativeSkin = { quality, search };
        const rows = [];
        for (const item of (ownedByType.get(36) || [])) {
          const skin = skinVO([...SKINS.values()].find(entry => entry.baseID === item.BaseID));
          if (!skin) continue;
          if (quality && skin.skinlevel1() !== quality) continue;
          if (search && skin.skinname.indexOf(search) < 0) continue;
          rows.push(new Wrapper(item, 1));
        }
        for (const item of (options.nativeExtraSkinRows || [])) rows.push(item);
        this.bagDatas = rows;
        this.updateItems();
      },
      updateSuitShowView() {
        if (this.pageIndex !== 2) return;
        this.bagDatas = manager.GetBagSuitNum().map(suit => new Wrapper(suit, 2));
        this.updateItems();
      },
      updateOneShowView(quality = 0, search = null) {
        const type = this.tabGroup.SelectedIndex === 4 ? 12 : this.tabGroup.SelectedIndex === 5 ? 13 : 14;
        if (![3, 4, 5].includes(this.tabGroup.SelectedIndex)) return;
        this.nativeOne = { quality, search };
        const rows = [];
        for (const item of (ownedByType.get(type) || [])) {
          const row = goodsById.get(item.BaseID);
          const q = qualityById.get(item.BaseID);
          if (quality && (q == null ? 1 : q) !== quality) continue;
          if (search && row && row.name.indexOf(search) < 0) continue;
          rows.push(new Wrapper(item, 3));
        }
        this.bagDatas = rows;
        this.updateItems();
      },
      updateUsing() {},
    });
    box.view = view;
    view.collectionBtn.on("click", view, view.onClickCollectBtn);
  }

  const context = { IsViewer: false, IsViewerOrReplay: () => false };
  const UserData = { Self: currentSelf };
  const Laya = { ClassUtils: { getClass: name => name === "SgxView" ? StubSgxView : null }, Event: window.Laya.Event };
  const classMap = {
    UserData, ServerProxy: proxy, GameGoodsManager: bag, GeneralSkinManager: skinManager,
    AvatarShowManager: manager, GameGeneralManager: generalManager, GameContext: context,
    SgxView: StubSgxView,
  };
  const laya = { class(name) { return classMap[name]; }, gamescene: {}, win() { return null; } };

  function newView() {
    const view = new StubSgxView();
    currentSelf._events.UPDATE_SGX_SHOW = currentSelf._events.UPDATE_SGX_SHOW.filter(entry => entry.caller !== view && entry.caller !== view.sgxUserShowObj);
    currentSelf._events.UPDATE_SGX_SHOW.push({ caller: view });
    currentSelf._events.UPDATE_SGX_SHOW.push({ caller: view.sgxUserShowObj });
    return view;
  }
  let view = newView();
  view.onClickTabBtn();

  function client(optionsOverride = {}) {
    return createLocalSgxClient({
      getLaya: () => laya, getEngine: () => Laya, window, document: {},
      getGoodsProjection: () => projection,
      log: message => logs.push(message),
      ...optionsOverride,
    });
  }
  function plugin(clientOverride) {
    return createLocalSgx({
      window, document: {}, storage, client: clientOverride || client(),
      onStateChange() {}, log: message => logs.push("[本地三国秀] " + message), isDebug: () => true,
    });
  }
  function runIntervals() { for (const entry of [...intervals.values()]) entry.fn(); }
  function setStorageFail(fn) { storageFail = fn; }
  function rowsForCurrentList() {
    return (view.panel.DataProvider || []).map(wrapper => makeRow(wrapper));
  }
  function setPath(pathText) {
    currentSelf._events.UPDATE_SGX_SHOW = currentSelf._events.UPDATE_SGX_SHOW.filter(entry => entry.caller !== view && entry.caller !== view.sgxUserShowObj);
    let node = view.parent; // keep root object; manipulate visibility/parent
    if (pathText === "hidden") { view.parent = null; }
    else if (pathText === "visible") {
      if (!view.parent) view.parent = { destroyed: false, visible: true, parent: null };
      currentSelf._events.UPDATE_SGX_SHOW.push({ caller: view });
      currentSelf._events.UPDATE_SGX_SHOW.push({ caller: view.sgxUserShowObj });
    }
  }
  return {
    window, storage, storageMap, intervals, logs, projection, ROWS, goodsById, layer: laya, Laya,
    UserData, context, classMap, manager, bag, skinManager, generalManager, proxy, contextRef: context,
    get self() { return currentSelf; }, get view() { return view; }, get selfNode() { return selfNode; }, get otherNode() { return otherNode; }, otherSelf,
    writes, nativeTracker, bagCalls, Wrapper, makeRow, client, plugin, runIntervals, setStorageFail,
    setPath, makeSelf, makeSelfNode, rowsForCurrentList,
    replaceView(next) {
      view = next;
      currentSelf._events.UPDATE_SGX_SHOW = currentSelf._events.UPDATE_SGX_SHOW.filter(entry => entry.caller?.destroyed !== true);
    },
    switchSelf(nextSelf) {
      currentSelf = nextSelf;
      UserData.Self = nextSelf;
      if (!nextSelf._events.UPDATE_SGX_SHOW.some(entry => entry.caller === view)) nextSelf._events.UPDATE_SGX_SHOW.push({ caller: view }, { caller: view.sgxUserShowObj });
      view.sgxUserShowObj.userData = nextSelf;
      view.sgxUserShowObj.bgId = nextSelf.BackgroundShopItemID;
      view.sgxUserShowObj.avatarId = nextSelf.AvatarShopItemID;
      view.sgxUserShowObj.borderId = nextSelf.BorderShopItemID;
    },
    emitTick() { runIntervals(); },
    newView: () => { const next = newView(); view = next; return next; },
  };
}

// --- SGX02 / SGX09 host contract ------------------------------------------------------
check("SGX02 plugin contract: default off installs nothing; toggle/rebuild/dispose are idempotent", () => {
  const calls = { hooks: 0, unhooks: 0, release: 0, paint: 0, restore: 0 };
  const intervals = [];
  const storageMap = new Map();
  const window = { setInterval(fn) { intervals.push(fn); return intervals.length; }, clearInterval() {} };
  const fakeClient = {
    locate: () => ({ ready: false, reason: "waiting" }),
    installViewHooks: () => { calls.hooks++; return () => {}; },
    uninstallViewHooks: () => { calls.unhooks++; },
    createBinding: () => { throw Error("should not bind while waiting"); },
    releaseBinding: () => { calls.release++; },
    paintSelf: () => { calls.paint++; },
    restoreSelf: () => { calls.restore++; },
    validateSelection: () => false,
  };
  const storage = {
    getItem: key => storageMap.has(key) ? storageMap.get(key) : null,
    setItem(key, value) { storageMap.set(key, value); },
  };
  const plugin = createLocalSgx({ window, document: {}, storage, client: fakeClient, log() {} });
  plugin.start();
  equal(plugin.isEnabled(), false);
  equal(plugin.status(), "disabled");
  equal(calls.hooks, 0);
  equal(intervals.length, 0);
  plugin.start();
  equal(calls.hooks, 0);
  const originalSet = storage.setItem;
  storage.setItem = () => { throw Error("quota"); };
  equal(plugin.setEnabled(true), false);
  equal(calls.hooks, 0);
  equal(intervals.length, 0);
  storage.setItem = originalSet;
  equal(plugin.setEnabled(true), true);
  equal(calls.hooks, 1);
  equal(intervals.length, 1);
  equal(plugin.status(), "waiting");
  plugin.start();
  equal(calls.hooks, 1);
  equal(intervals.length, 1);
  equal(plugin.setEnabled(false), true);
  equal(calls.unhooks, 1);
  equal(plugin.status(), "disabled");
  plugin.dispose();
  equal(calls.hooks, 1);
  const reloaded = createLocalSgx({ window, document: {}, storage, client: fakeClient, log() {} });
  reloaded.start();
  equal(reloaded.isEnabled(), false, "disabled state persisted");
});

// --- native feature integration -------------------------------------------------------
function enabledEnv(options) {
  const env = makeEnv(options);
  const plugin = env.plugin();
  plugin.start();
  plugin.setEnabled(true);
  return { env, plugin };
}
function bindView(env) {
  const rows = env.rowsForCurrentList();
  env.view.panel.CurDrawRenderers = rows;
  env.view.panel.drawRenderers();
  return rows;
}

function clickGoods(env, id) {
  const item = env.goodsById.get(id);
  const tab = ({12:4, 13:5, 14:3, 36:1})[item?.type] ?? 1;
  env.view.tabGroup.SelectedIndex = tab;
  env.view.onClickTabBtn();
  const row = bindView(env).find(row => row.data.data.BaseID === id);
  assert(row, "candidate " + id);
  row.showSprite.emit("click", {});
  return row;
}

check("SGX01/SGX03 locator reads identity, bag readiness, projection and current displayed page", () => {
  const env = makeEnv();
  const client = env.client();
  const info = client.locate();
  equal(info.self, env.self);
  equal(info.clientId, "1001");
  equal(info.accountKey, "1:1001");
  equal(info.ready, true);
  equal(info.view, env.view);
  assert(info.manager && info.bag && info.skinManager && info.generalManager);
  env.bag.selfBagFinished = false;
  equal(client.locate().ready, false);
  equal(client.locate().reason, "等待背包加载完成");
  env.bag.selfBagFinished = true;
  env.context.IsViewer = true;
  equal(client.locate().blocked, "viewer");
  equal(client.locate().ready, false);
});

check("SGX04/SGX05/V01 local save and disposal restore official handler/list exactly once", () => {
  const { env, plugin } = enabledEnv();
  const box = env.view.sgxUserShowObj;
  equal(box.saveBtn.label, "本地使用");
  equal(env.writes.move, 0);
  // click a local candidate through its native sprite
  clickGoods(env, 401001);
  equal(box.bgId, 401001);
  equal(box.previewDirty, true);
  box.saveBtn.emit("click", {});
  equal(env.writes.move, 0, "local save must not send 20815");
  equal(env.writes.favo, 0, "local save must not call addToFavo");
  equal(env.writes.saveConfig, 0);
  const saved = JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001"));
  equal(saved.show, [401001, 300109, 500109]);
  equal(env.selfNode.last, { bg: 401001, avatar: 300109, border: 500109 });
  equal(box.previewDirty, false);
  // closing the cached page disposes the page takeover but keeps the saved self look
  env.setPath("hidden");
  env.emitTick();
  equal(box.saveBtn.label, "保存形象");
  equal(env.manager.count("SGX_ITEM_CLICK"), 1, "native preview listener restored");
  assert(env.view.panel.DataProvider.every(row => !row.__xcLocalShow));
  env.manager.event("SGX_ITEM_CLICK", [300109], 0);
  equal(box.bgId, 400109, "native preview box restored to official look after page close");
  // native save after restore works once (no double binding)
  const beforeMove = env.writes.move;
  box.saveBtn.emit("click", {});
  equal(env.nativeTracker.saveHandler, 1);
  equal(env.writes.move, beforeMove + 1);
  box.previewDirty = false;
  box.initAvatarShow();
  // return to page: hook installed on prototype Reset triggers and rebinds once
  env.setPath("visible");
  env.view.Reset();
  env.emitTick();
  equal(box.saveBtn.label, "本地使用");
  equal(env.manager.count("SGX_ITEM_CLICK"), 0, "local row clicks do not need a global listener");
  plugin.dispose();
});

check("SGX05/V02 local collection keeps official favorites read-only and preserves other listeners", () => {
  const { env, plugin } = enabledEnv({ officialFavorites: [["4001", "3001", "5001"]] });
  const box = env.view.sgxUserShowObj;
  let detailEvents = 0;
  const detail = { onClick() { detailEvents++; } };
  env.manager.on("SGX_ITEM_CLICK", detail, detail.onClick);
  clickGoods(env, 401001);
  equal(detailEvents, 0, "this page never broadcasts its choices");
  env.manager.event("SGX_ITEM_CLICK", [400109], 0);
  equal(box.bgId, 401001, "other windows cannot change the local preview");
  equal(detailEvents, 1, "other SGX_ITEM_CLICK listeners stay attached");
  box.collectionBtn.emit("click", {});
  equal(env.writes.favoDelete, 0);
  equal(env.writes.saveConfig, 0);
  equal(box.collectionBtn.skin, "sgx_collect_btn_1");
  let state = JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001"));
  equal(state.favorites, [{ kind: "combo", ids: [401001, 300109, 500109] }]);
  // original art favorite and its row on the collect page
  clickGoods(env, 20100);
  equal(box.IsOriSkinShow, true);
  box.collectionBtn.emit("click", {});
  equal(env.writes.favoDelete, 0);
  state = JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001"));
  equal(state.favorites[0], { kind: "ori", id: 20100, border: 500109 });
  // page 0 merges local favorites ahead of official (read-only) favorites
  env.view.tabGroup.SelectedIndex = 0;
  env.view.onClickTabBtn();
  const provider = env.view.panel.DataProvider;
  assert(provider.some(row => row.__xcLocalShow && row.type === 1 && row.data.YuanHuaSkinID === 20100));
  assert(provider.some(row => row.__xcLocalShow && row.type === 0 && Array.isArray(row.data)));
  assert(provider.some(row => !row.__xcLocalShow && row.type === 0 && row.data.join(",") === "4001,3001,5001"));
  equal(env.manager.sgxFavoriteList.length, 1, "official favorite list untouched");
  // late official favorites refresh keeps local favorites
  env.view.UpdateCollectShowView();
  assert(env.view.panel.DataProvider.some(row => row.__xcLocalShow));
  // page collection button still opens the native collection window
  const before = env.view.collectionClicks;
  env.view.collectionBtn.emit("click", {});
  equal(env.view.collectionClicks, before + 1);
  env.manager.off("SGX_ITEM_CLICK", detail, detail.onClick);
  plugin.dispose();
});

check("SGX05/V03 local rows never write new-item state; real rows keep native hover-out", () => {
  const { env, plugin } = enabledEnv();
  env.manager.sgxNewList = ["4001", "5001", "3010"];
  const realItem = env.bag.GetGoodsByBaseID(300109);
  const realRowWrapper = new env.Wrapper(realItem, 3);
  env.view.tabGroup.SelectedIndex = 4;
  env.view.onClickTabBtn();
  const provider = env.view.panel.DataProvider;
  const localBg = provider.find(row => row.__xcLocalShow && row.data.baseInfo.TypeID === 12);
  assert(localBg, "local background candidate exists");
  const localRow = env.makeRow(localBg);
  const realRow = env.makeRow(realRowWrapper);
  env.view.panel.CurDrawRenderers = [localRow, realRow];
  env.view.panel.drawRenderers();
  const beforeDelete = env.writes.deleteNew;
  localRow.showSprite.emit("mouseout", {});
  equal(env.writes.deleteNew, beforeDelete, "local row hover-out must not call deleteToNew");
  equal(env.manager.sgxNewList.includes("4001"), true, "real new marker retained");
  equal(localRow.newIcon.visible, false);
  realRow.showSprite.emit("mouseout", {});
  equal(env.writes.deleteNew, beforeDelete + 1, "real row still clears its own new marker");
  // recycled row: same object reused for a real row then back to local
  const realNewWrapper = env.view.panel.DataProvider.find(row => !row.__xcLocalShow);
  localRow.updateRenderer(realNewWrapper);
  env.view.panel.CurDrawRenderers = [localRow];
  env.view.panel.drawRenderers();
  const afterReuse = env.writes.deleteNew;
  localRow.showSprite.emit("mouseout", {});
  if (realNewWrapper.data.baseInfo.TypeID === 14) assert(env.writes.deleteNew >= afterReuse);
  // mixed local suit row must not clear real component new flags
  const suitProvider = env.Wrapper;
  const suitData = { AvatarItemIDList: [400109, 301009, 501001], name: "混合套装" };
  const mixed = env.makeRow(new suitProvider(suitData, 2));
  mixed.collectVO = ["4001", "3010", "5010"];
  env.view.panel.CurDrawRenderers = [mixed];
  env.view.panel.drawRenderers();
  // mark the wrapper as local through rendererData to reach the local branch
  mixed.rendererData.__xcLocalShow = true;
  const beforeMixed = env.writes.deleteNew;
  const listBeforeMixed = env.manager.sgxNewList.slice();
  mixed.showSprite.emit("mouseout", {});
  equal(env.writes.deleteNew, beforeMixed, "local mixed suit does not clear real component new marks");
  equal(env.manager.sgxNewList, listBeforeMixed);
  equal(env.manager.sgxNewList.includes("5001"), true);
  plugin.dispose();
});

check("SGX05/V04 awakening is hidden/blocked on the takeover page and restored after dispose", () => {
  const { env, plugin } = enabledEnv();
  const wrapper = env.view.panel.DataProvider[0];
  const localWrapper = env.view.panel.DataProvider.find(row => row.__xcLocalShow) || wrapper;
  const row = env.makeRow(localWrapper);
  env.view.panel.CurDrawRenderers = [row];
  env.view.panel.drawRenderers();
  row.InitJxBtn();
  equal(row.JueXingbtn.visible, false, "InitJxBtn restores are re-hidden");
  row.JueXingbtn.emit("click", {});
  equal(env.writes.skinState, 0, "no UpdateSgxSkinState while bound");
  const untouched = env.makeRow(wrapper);
  untouched.JueXingbtn.visible = true;
  untouched.JueXingbtn.emit("click", {});
  equal(untouched.JueXingbtn.visible, true, "outside rows are not patched");
  const nativeCallsBefore = env.nativeTracker.nativeJx;
  equal(nativeCallsBefore, 1, "outside row still uses native ChangeSkinJxState");
  plugin.setEnabled(false);
  row.JueXingbtn.visible = true;
  row.JueXingbtn.emit("click", {});
  assert(env.nativeTracker.nativeJx >= 2, "restored row uses native handler after disable");
});

check("SGX06/V05 list merge keeps quality/search filtering, real-first order and shared methods untouched", () => {
  const { env, plugin } = enabledEnv();
  const bagGetOriginal = env.bag.GetGoodsListByType;
  const skinGetOriginal = env.skinManager.GetSkinListBySkinID;
  // default page 3 (形象 14): owned 300109 then local 301009 (forever preferred over 301001), and 302001
  let provider = env.view.panel.DataProvider;
  assert(provider.every(row => !provider.some(other => other !== row && other.__xcLocalShow === row.__xcLocalShow && other.data.BaseID === row.data.BaseID)));
  equal(provider[0].__xcLocalShow, undefined, "real inventory first");
  equal(provider[0].data.BaseID, 300109);
  const localIds = provider.filter(row => row.__xcLocalShow).map(row => row.data.BaseID).sort((a, b) => a - b);
  equal(localIds, [301009, 302001], "dedupe by FourID, permanent variant preferred, placeholder excluded");
  assert(provider.every(row => row.data.BaseID !== 3051609));
  // quality filter 2
  env.view.updateOneShowView(2, null);
  provider = env.view.panel.DataProvider;
  assert(provider.length > 0 && provider.every(row => row.data.BaseID === 301009), "quality 2 only");
  // search filter
  env.view.updateOneShowView(0, "乙");
  provider = env.view.panel.DataProvider;
  assert(provider.length === 1 && provider[0].__xcLocalShow && provider[0].data.BaseID === 302001);
  env.view.updateOneShowView(0, null);
  // background/border pages
  env.view.tabGroup.SelectedIndex = 4; env.view.onClickTabBtn();
  provider = env.view.panel.DataProvider;
  equal(provider[0].data.BaseID, 400109);
  assert(provider.some(row => row.__xcLocalShow && row.data.BaseID === 401001) && provider.some(row => row.__xcLocalShow && row.data.BaseID === 401101));
  env.view.tabGroup.SelectedIndex = 5; env.view.onClickTabBtn();
  provider = env.view.panel.DataProvider;
  equal(provider[0].data.BaseID, 500109);
  assert(provider.some(row => row.__xcLocalShow && row.data.BaseID === 501001));
  // shared methods stay exactly the same references
  equal(env.bag.GetGoodsListByType, bagGetOriginal);
  equal(env.skinManager.GetSkinListBySkinID, skinGetOriginal);
  // nested & exception: a throwing shared query cannot corrupt merge or native result
  const savedRows = env.view.panel.DataProvider.filter(row => !row.__xcLocalShow).slice();
  env.view.tabGroup.SelectedIndex = 1;
  env.view.pageIndex = 1;
  env.bag.throwType = 36;
  env.view.updateSkinShowView(0, null);
  assert(env.view.panel.DataProvider.every(row => !row.__xcLocalShow), "exception keeps native content only");
  delete env.bag.throwType;
  // suit page: valid configured combos only, no missing/duplicate
  env.view.tabGroup.SelectedIndex = 2; env.view.onClickTabBtn();
  provider = env.view.panel.DataProvider;
  const suits = provider.filter(row => row.__xcLocalShow).map(row => row.data.AvatarItemIDList.slice().sort((a, b) => a - b).join(",")).sort();
  equal(suits, ["300109,401001,501001", "301009,401101,501001"]);
  assert(provider.every(row => row.data.AvatarItemIDList.length === 3 && !row.data.AvatarItemIDList.includes(3051609)));
  // skin show page: native owned 630201 remains, local 630001/630101 (skin-level filter) are added; originals only on ALL/ORIGINAL
  env.view.tabGroup.SelectedIndex = 1; env.view.onClickTabBtn();
  provider = env.view.panel.DataProvider;
  assert(provider.some(row => !row.__xcLocalShow && row.data.BaseID === 630201));
  assert(provider.some(row => row.__xcLocalShow && row.data.BaseID === 630001));
  assert(provider.some(row => row.__xcLocalShow && row.data.IsYuanHua && row.data.BaseID === 20100), "original art candidate");
  env.view.updateSkinShowView(3, null);
  provider = env.view.panel.DataProvider;
  assert(provider.every(row => !row.__xcLocalShow || row.data.BaseID === 630001), "skin quality filter keeps original art out");
  env.view.updateSkinShowView(2, null);
  provider = env.view.panel.DataProvider;
  assert(provider.some(row => row.__xcLocalShow && row.data.BaseID === 630101));
  assert(provider.every(row => !row.__xcLocalShow || row.data.BaseID === 630101));
  env.view.updateSkinShowView(0, "关兴");
  provider = env.view.panel.DataProvider;
  assert(provider.length === 1 && provider[0].data.BaseID === 630001, "skin search filter");
  plugin.dispose();
});

check("SGX06 markers: saved local choice marks using state on local rows", () => {
  const { env, plugin } = enabledEnv();
  const box = env.view.sgxUserShowObj;
  clickGoods(env, 401001);
  box.saveBtn.emit("click", {});
  env.view.tabGroup.SelectedIndex = 4; env.view.onClickTabBtn();
  const rows = env.rowsForCurrentList();
  env.view.panel.CurDrawRenderers = rows;
  env.view.panel.drawRenderers();
  const localBg = rows.find(row => row.data.__xcLocalShow && row.goodVO && row.goodVO.BaseID === 401001);
  assert(localBg && localBg.showUse === true, "using marker follows saved local selection");
  const other = rows.find(row => row.data.__xcLocalShow && row.goodVO && row.goodVO.BaseID === 401101);
  assert(other && other.showUse === false);
  plugin.dispose();
});

check("SGX03/SGX06/V06 dependencies late, native preview gate, bubble page and panel rebuild", () => {
  const env = makeEnv({ bagFinished: false });
  const plugin = env.plugin();
  plugin.start();
  plugin.setEnabled(true);
  equal(plugin.status(), "waiting", "bag not finished yet");
  equal(env.view.sgxUserShowObj.saveBtn.label, "保存形象");
  env.bag.selfBagFinished = true;
  env.emitTick();
  equal(plugin.status(), "running");
  equal(env.view.sgxUserShowObj.saveBtn.label, "本地使用");
  plugin.setEnabled(false);
  plugin.dispose();
  // native preview already dirty before enable: wait and do not steal the player's choice
  const env2 = makeEnv();
  env2.view.sgxUserShowObj.previewDirty = true;
  env2.view.sgxUserShowObj.bgId = 401001;
  const plugin2 = env2.plugin();
  plugin2.start();
  plugin2.setEnabled(true);
  equal(env2.view.sgxUserShowObj.saveBtn.label, "保存形象", "native preview not taken over");
  equal(env2.view.sgxUserShowObj.bgId, 401001, "native preview preserved");
  env2.view.sgxUserShowObj.previewDirty = false;
  env2.emitTick();
  equal(env2.view.sgxUserShowObj.saveBtn.label, "本地使用");
  // bubble page: view cached and hidden
  env2.setPath("hidden");
  env2.emitTick();
  equal(env2.view.sgxUserShowObj.saveBtn.label, "保存形象");
  const listenersHidden = env2.manager.count("SGX_ITEM_CLICK");
  equal(listenersHidden, 1);
  env2.setPath("visible");
  env2.view.Reset();
  env2.emitTick();
  equal(env2.view.sgxUserShowObj.saveBtn.label, "本地使用");
  equal(env2.manager.count("SGX_ITEM_CLICK"), 0);
  env2.emitTick();
  equal(env2.manager.count("SGX_ITEM_CLICK"), 0, "no duplicate listeners on repeated ticks");
  // panel rebuild: new view/box attaches once, old native handlers restored
  const oldView = env2.view;
  oldView.destroyed = true;
  oldView.parent = null;
  const nextView = env2.newView();
  nextView.onClickTabBtn();
  env2.emitTick();
  equal(nextView.sgxUserShowObj.saveBtn.label, "本地使用");
  equal(oldView.sgxUserShowObj.saveBtn.label, "保存形象");
  plugin2.dispose();
});

check("SGX04/SGX07/V07 account isolation, save failure, preview isolation and viewer/replay", () => {
  const { env, plugin } = enabledEnv();
  const box = env.view.sgxUserShowObj;
  // preview isolation: unsaved preview only touches the box, not self display nodes
  const selfCallsBefore = env.selfNode.calls.avatar.length;
  const otherCallsBefore = env.otherNode.calls.avatar.length;
  clickGoods(env, 401001);
  equal(env.selfNode.calls.avatar.length, selfCallsBefore, "preview must not repaint self before save");
  box.saveBtn.emit("click", {});
  equal(JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001")).show, [401001, 300109, 500109]);
  // prevent painting another account / other user's node
  env.client(); // no-op sanity
  equal(env.otherNode.calls.avatar.length, otherCallsBefore);
  // save failure keeps previous saved value and preview dirty
  clickGoods(env, 400109); // preview existing official bg 400109
  clickGoods(env, 401101); // pick another bg
  equal(box.bgId, 401101);
  const paintCallsBefore = env.selfNode.calls.avatar.length;
  env.setStorageFail(key => key.includes("account"));
  box.saveBtn.emit("click", {});
  equal(JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001")).show, [401001, 300109, 500109]);
  equal(box.previewDirty, true, "failed save keeps current preview");
  equal(env.selfNode.calls.avatar.length, paintCallsBefore, "failed save does not show new look");
  env.setStorageFail(null);
  box.saveBtn.emit("click", {});
  equal(JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001")).show, [401101, 300109, 500109]);
  // account B isolation
  const selfB = env.makeSelf(1002, "1");
  const nodeB = env.makeSelfNode(selfB);
  selfB._events.UPDATE_SGX_SHOW.push({ caller: nodeB });
  const viewBNext = env.view; // reuse page object but swap account userData
  env.switchSelf(selfB);
  viewBNext.sgxUserShowObj.userData = selfB;
  viewBNext.sgxUserShowObj.initAvatarShow(); // native resets to B official look before hook
  env.emitTick();
  equal(JSON.parse(env.storage.getItem("xcLocalSgx.v1.account.1%3A1001")).show[0], 401101);
  equal(env.storage.getItem("xcLocalSgx.v1.account.1%3A1002"), null);
  equal(nodeB.calls.avatar.length, 0);
  // B previews + saves its own look
  clickGoods(env, 401001);
  viewBNext.sgxUserShowObj.saveBtn.emit("click", {});
  const stateB = JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1002"));
  equal(stateB.show, [401001, 300109, 500109]);
  env.switchSelf(env.makeSelf(1001, "1"));
  env.emitTick();
  equal(viewBNext.sgxUserShowObj.bgId, 401101);
  // viewer/replay blocks all takeover and restores native operation
  env.contextRef.IsViewer = true;
  env.emitTick();
  equal(viewBNext.sgxUserShowObj.saveBtn.label, "保存形象");
  env.contextRef.IsViewer = false;
  env.emitTick();
  equal(viewBNext.sgxUserShowObj.saveBtn.label, "本地使用");
  plugin.dispose();
});

check("SGX09/V08 disable restores official look; re-enable restores saved choice; later wrappers preserved", () => {
  const { env, plugin } = enabledEnv();
  const box = env.view.sgxUserShowObj;
  clickGoods(env, 401001);
  box.saveBtn.emit("click", {});
  const refreshBefore = env.selfNode.calls.refresh;
  // a wrapper installed after our hooks must survive uninstall
  const proto = env.classMap.SgxView.prototype;
  const beforeInit = proto.Init;
  let laterCalls = 0;
  const later = function (...args) { laterCalls++; return beforeInit.apply(this, args); };
  proto.Init = later;
  plugin.setEnabled(false);
  equal(proto.Init, later, "later prototype wrapper preserved");
  assert(env.selfNode.calls.refresh > refreshBefore, "disable triggers official RefreshShow");
  equal(box.saveBtn.label, "保存形象");
  // native save works after disable, no local handler remains
  const moveBefore = env.writes.move;
  box.saveBtn.emit("click", {});
  equal(env.writes.move, moveBefore + 1);
  // re-enable applies stored local choice again
  const avatarBefore = env.selfNode.calls.avatar.length;
  plugin.setEnabled(true);
  assert(env.selfNode.calls.avatar.length > avatarBefore);
  // new instance waiting for local preview
  env.view.sgxUserShowObj.previewDirty = false;
  env.emitTick();
  equal(box.saveBtn.label, "本地使用");
  // dispose restores everything and keeps stored preference
  plugin.dispose();
  equal(box.saveBtn.label, "保存形象");
  equal(JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001")).show[0], 401001);
  // fresh plugin after dispose reuses preference when enabled again
  const plugin2 = env.plugin();
  const before = env.selfNode.calls.avatar.length;
  plugin2.start();
  assert(env.selfNode.calls.avatar.length > before, "persisted enabled state restores saved choice on start");
  plugin2.dispose();
});

check("SGX05/V08 third-party takeover conflict exits takeover instead of fighting", () => {
  const env = makeEnv();
  env.view.sgxUserShowObj.saveBtn.label = "本地使用";
  const plugin = env.plugin();
  plugin.start();
  plugin.setEnabled(true);
  equal(env.view.sgxUserShowObj.saveBtn.label, "本地使用");
  assert(env.logs.some(line => line.includes("其他实现已接管")));
  // our native handlers were never replaced: native save still runs once
  const moveBefore = env.writes.move;
  env.view.sgxUserShowObj.saveBtn.emit("click", {});
  equal(env.nativeTracker.saveHandler, 1);
  equal(env.writes.move, moveBefore + 1);
  equal(env.view.panel.DataProvider.some(row => row.__xcLocalShow), false);
  plugin.dispose();
});

check("SGX02 plugin replacement does not duplicate native hooks or lose preferences", () => {
  const env = makeEnv();
  const client = env.client();
  const first = env.plugin(client);
  first.start();
  first.setEnabled(true);
  const box = env.view.sgxUserShowObj;
  clickGoods(env, 401001);
  box.saveBtn.emit("click", {});
  equal(box.saveBtn.label, "本地使用");
  first.dispose();
  equal(box.saveBtn.label, "保存形象");
  const second = env.plugin(client);
  second.start();
  second.setEnabled(true);
  equal(box.saveBtn.label, "本地使用");
  equal(JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001")).show[0], 401001);
  second.dispose();
});

check("SGX04/SGX07 damaged storage is ignored without throwing and keeps safe defaults", () => {
  const env = makeEnv();
  env.storageMap.set("xcLocalSgx.v1", "{bad");
  env.storageMap.set("xcLocalSgx.v1.account.1%3A1001", JSON.stringify({ show: [1, 2], favorites: [{ kind: "ori", id: "x" }, null, { kind: "combo", ids: [1, 2, 3] }] }));
  const plugin = env.plugin();
  plugin.start();
  equal(plugin.isEnabled(), false, "damaged switch defaults off");
  plugin.setEnabled(true);
  // stored show invalid -> shows official (not painted locally), preview still usable
  assert(env.selfNode.calls.avatar.length === 0);
  equal(env.view.sgxUserShowObj.saveBtn.label, "本地使用");
  clickGoods(env, 401001);
  env.view.sgxUserShowObj.saveBtn.emit("click", {});
  equal(JSON.parse(env.storageMap.get("xcLocalSgx.v1.account.1%3A1001")).show, [401001, 300109, 500109]);
  assert(env.selfNode.calls.avatar.length >= 1);
  plugin.dispose();
});

check("V01/V02 skin and original save without background, border and favorites round trip", () => {
  const { env, plugin } = enabledEnv(), box = env.view.sgxUserShowObj;
  const saved = () => JSON.parse(env.storage.getItem("xcLocalSgx.v1.account.1%3A1001"));
  clickGoods(env, 401001);
  for (const id of [630001, 630201, 20100]) {
    const row = clickGoods(env, id);
    box.saveBtn.emit("click");
    equal(saved().show, [0,id,500109]);
    equal(row.showUse, true);
    equal(box.previewDirty, false);
    clickGoods(env, 500109);
    box.saveBtn.emit("click");
    equal(saved().show, [0,id,0]);
    clickGoods(env, 500109);
    clickGoods(env, 301009);
    equal(box.bgId, 401001);
  }
  clickGoods(env, 630001);
  clickGoods(env, 501001);
  box.collectionBtn.emit("click");
  clickGoods(env, 500109);
  env.view.tabGroup.SelectedIndex = 0;
  env.view.onClickTabBtn();
  bindView(env)[0].showSprite.emit("click");
  equal([box.avatarId,box.borderId], [630001,501001]);
  equal(env.writes.move + env.writes.unequip + env.writes.favoDelete, 0);
  plugin.dispose();
});

check("V05 dynamic eligibility, same-general filtering and explicit empty inventory", () => {
  const { env, plugin } = enabledEnv();
  const original = env.skinManager.GetGeneralSkinIncludeHide;
  env.skinManager.GetGeneralSkinIncludeHide = gid => [
    ...original(gid).map(vo => ({ ...vo, canUpdateDynamic: () => false })),
    ...original(101).filter(vo => vo.skinID === 9001 && gid !== 101),
  ];
  env.view.tabGroup.SelectedIndex = 1;
  env.view.onClickTabBtn();
  const added = () => env.view.panel.DataProvider.filter(r => r.__xcLocalShow && !r.data.IsYuanHua);
  equal(added().length, 0);
  env.skinManager.GetGeneralSkinIncludeHide = original;
  env.skinManager.GetSkinListBySkinID = id => { if (id === 9001) throw Error("inventory"); return null; };
  env.view.updateSkinShowView();
  equal(added().length, 0);
  plugin.dispose();
});

check("V06/V08 close before polling does not resurrect previews or leak native callbacks", () => {
  const { env, plugin } = enabledEnv(), box = env.view.sgxUserShowObj;
  clickGoods(env, 401001);
  box.saveBtn.emit("click");
  env.bag.event("PROP_REFRESH_NUM_SPECIAL");
  equal(box.bgId, 401001);
  box.destroy();
  env.view.destroyed = true;
  env.emitTick();
  for (const target of [env.bag, env.skinManager, env.manager]) {
    for (const key of Object.keys(target._events)) {
      assert(!target.handlers(key).some(h => h.caller === box), key);
      target.event(key);
    }
  }
  plugin.dispose();
  equal(env.manager.count("SGX_ITEM_CLICK"), 0);
});

check("V07 no origin fallback, mail server and same client on another server", () => {
  const env = makeEnv(), plugin = env.plugin();
  delete env.self.ServerId;
  plugin.start(); plugin.setEnabled(true);
  equal(plugin.status(), "waiting");
  const box = env.view.sgxUserShowObj;
  equal(box.saveBtn.label, "保存形象");
  env.classMap.MailManager = {AreaID:23};
  env.emitTick();
  clickGoods(env,401001);
  box.saveBtn.emit("click");
  assert(env.storage.getItem("xcLocalSgx.v1.account.23%3A1001"));
  env.classMap.MailManager.AreaID = 24;
  env.emitTick();
  equal(box.bgId,400109);
  equal(env.storage.getItem("xcLocalSgx.v1.account.24%3A1001"),null);
  plugin.dispose();
});

check("V08 mismatched or failed detach leaves the page native", () => {
  for (const mode of ["wrapped","silent","throw"]) {
    const env = makeEnv(), box = env.view.sgxUserShowObj, plugin = env.plugin();
    if (mode === "wrapped") box.onClickCollectBtn = () => {};
    else box.collectionBtn.off = () => { if (mode === "throw") throw Error("detach"); };
    plugin.start(); plugin.setEnabled(true); env.emitTick();
    equal(box.saveBtn.label,"保存形象");
    equal(box.saveBtn.count("click"),1);
    equal(box.collectionBtn.count("click"),1);
    equal(env.manager.count("SGX_ITEM_CLICK"),1);
    assert(!env.view.panel.DataProvider.some(row => row.__xcLocalShow));
    plugin.dispose();
  }
});

check("V01/V08 failed restore never hands local data to native actions", () => {
  const {env,plugin} = enabledEnv(), box = env.view.sgxUserShowObj;
  clickGoods(env,401001);
  box.initAvatarShow = () => { throw Error("restore"); };
  env.view.updateOneShowView = () => { throw Error("list"); };
  plugin.setEnabled(false);
  box.saveBtn.emit("click");
  box.collectionBtn.emit("click");
  equal(env.writes.move + env.writes.favoDelete + env.writes.favo,0);
  assert(!env.view.panel.DataProvider.some(row => row.__xcLocalShow));
  assert(env.logs.some(line => line.includes("重开")));
  plugin.dispose();
});

check("V07 idle polling skips unchanged nodes, native refresh and replacement repaint once", () => {
  const {env,plugin} = enabledEnv(), box = env.view.sgxUserShowObj;
  const row = clickGoods(env,401001);
  box.saveBtn.emit("click");
  equal(row.showUse,true);
  const start = env.selfNode.calls.avatar.length;
  for (let i=0; i<100; i++) env.emitTick();
  equal(env.selfNode.calls.avatar.length,start);
  env.self.event("UPDATE_SGX_SHOW");
  env.emitTick(); env.emitTick();
  equal(env.selfNode.calls.avatar.length,start+1);
  const extra = env.makeSelfNode(env.self);
  env.self._events.UPDATE_SGX_SHOW.push({caller:extra});
  env.emitTick(); env.emitTick();
  equal(extra.calls.avatar.length,1);
  plugin.dispose();
  equal(extra.calls.refresh,1);
});

check("V01/V08 restoration keeps action methods and button listeners inert until data is clean", () => {
  const { env, plugin } = enabledEnv();
  const box = env.view.sgxUserShowObj;
  clickGoods(env,401001);
  const restore = box.initAvatarShow;
  box.initAvatarShow = function () {
    this.onClickSaveBtn();
    this.WearTempShow();
    this.onClickCollectBtn();
    this.saveBtn.emit("click");
    this.collectionBtn.emit("click");
    restore.call(this);
  };
  plugin.setEnabled(false);
  equal(env.writes.move + env.writes.favoDelete + env.writes.favo,0);
  equal(box.bgId,400109);
  equal(box.collectionBtn.count("click"),1);
  equal(box.saveBtn.count("click"),1);
  plugin.dispose();
});

check("V02/V04 row conflicts roll back and preserve unrelated listeners", () => {
  const { env, plugin } = enabledEnv();
  const row = env.rowsForCurrentList()[0];
  const extra = {};
  let count = 0;
  row.showSprite.on("click",extra,()=>{ count++; });
  row.showClickHandler = () => {};
  env.view.panel.CurDrawRenderers = [row];
  env.view.panel.drawRenderers();
  env.emitTick();
  equal(env.view.sgxUserShowObj.saveBtn.label,"保存形象");
  assert(env.view.panel.DataProvider.every(row=>!row.__xcLocalShow));
  row.showSprite.emit("click");
  equal(count,1);
  plugin.dispose();
});

check("V06/V07 stale row, replay and recycled self node", () => {
  const { env, plugin } = enabledEnv(), box = env.view.sgxUserShowObj;
  const prev = clickGoods(env,401001);
  clickGoods(env,401101);
  prev.showSprite.emit("click");
  equal(box.bgId,401101);
  box.saveBtn.emit("click");
  const n = env.selfNode.calls.avatar.length;
  const entry = env.self._events.UPDATE_SGX_SHOW.find(h=>h.caller === env.selfNode);
  entry.method = env.selfNode.RefreshShow;
  entry._id = 123;
  env.emitTick();
  equal(env.selfNode.calls.avatar.length,n+1);
  env.layer.gamescene.Manager = { IsViewerOrReplay: () => true };
  env.emitTick();
  equal(box.saveBtn.label,"保存形象");
  equal(env.selfNode.calls.refresh,1);
  plugin.dispose();
});

check("V04/V06 native sprite dispatch: first draw, scroll, stop and enable", () => {
  const env = makeEnv(), panel = env.view.panel;
  const box = env.view.sgxUserShowObj;
  const row = env.makeRow(panel.DataProvider[0]);
  const jx = row.JueXingbtn;
  const mouse = jx.handlers("click")[0].method;
  // Nai.DataProvider is setter-only. It draws synchronously on first takeover.
  Object.defineProperty(panel, "DataProvider", {
    set(list) {
      this.dataProvider = list;
      this.CurDrawRenderers = list.length ? [row] : [];
      if (list.length) row.updateRenderer(list[list.length - 1]);
      this.drawRenderers();
    },
  });
  const plugin = env.plugin();
  plugin.start();
  for (let round = 0; round < 2; round++) {
    plugin.setEnabled(true);
    env.emitTick();
    equal(plugin.status(), "running", plugin.getReason());
    equal(box.saveBtn.label, "本地使用");
    assert(panel.dataProvider.some(r => r.__xcLocalShow));
    panel.drawRenderers();
    equal(jx.handlers("click")[0].method, mouse, "internal mouse listener retained");
    equal(jx.eventDispatcher.count("click"), 1);
    jx.emit("click");
    equal(env.writes.skinState, round);
    row.showSprite.emit("click");
    box.saveBtn.emit("click");
    equal(env.writes.move + env.writes.favo, 0);
    equal(env.selfNode.last.avatar, row.goodVO.BaseID);
    plugin.setEnabled(false);
    equal(jx.eventDispatcher.count("click"), 1);
    equal(jx.eventDispatcher.handlers("click")[0].method, row.ChangeSkinJxState);
    jx.emit("click");
    equal(env.writes.skinState, round+1);
  }
  equal(jx.mouseCalls,4);
  plugin.dispose();
});

check("V04 supports direct click and fails closed on ambiguous forwarded listeners", () => {
  const {env,plugin} = enabledEnv(), panel = env.view.panel;
  const direct = env.makeRow(panel.DataProvider[0], false);
  panel.CurDrawRenderers = [direct]; panel.drawRenderers();
  equal(plugin.status(),"running");
  direct.JueXingbtn.emit("click");
  equal(env.writes.skinState,0);
  const other = env.makeRow(panel.DataProvider[0]);
  other.JueXingbtn.on("click",other,()=>{});
  panel.CurDrawRenderers = [other]; panel.drawRenderers();
  env.emitTick();
  equal(plugin.status(),"waiting");
  assert(plugin.getReason().includes("觉醒"));
  equal(env.view.sgxUserShowObj.saveBtn.label,"保存形象");
  assert(!panel.DataProvider.some(r => r.__xcLocalShow));
  plugin.dispose();
});

process.stdout.write("PASS local-sgx " + passed + " groups\n");
