// OL picker tabs share the native list/render/pick lifecycle. GetWindow returns before Show;
// enterWindow runs after resources/Init are ready, so it is the single page initialization entry.
module.exports = function createNativeSkinTabs({ window, laya, groups = [], labels = {}, link, prepareView = () => {}, other = null, extension = null, voice = null, log = () => {} }) {
  const WIDTH = 713, HEIGHT = 543, ROW = 28, GAP = 6, ARROW = 14, ARROW_GAP = 4, FONT = 13;
  // ahs is the currently registered in-game picker, not an obsolete SelectSkinWindow class.
  const NAMES = ['ChangeSkinWindow', 'SelectSkinWindow', 'ModifyShowSkinWindow'];
  const byId = new Map();
  for (const row of groups) {
    if (!Array.isArray(row) || row.length < 3) continue;
    for (const id of row.slice(1)) if (Number(id) > 0) byId.set(Number(id), row);
  }
  let active = false, mounted = null, listUndo = null, managerUndo = null, eligibilityUndo = null;
  const windows = new Map(), pages = new Map(), scopes = [];
  const pendingCatalogs = [], otherViews = new WeakSet();
  function flushCatalogs() {
    if (!active || pages.size) return;
    while (pendingCatalogs.length) {
      const job = pendingCatalogs.shift();
      job.signal?.removeEventListener('abort', job.cancel);
      try {
        extension.updateCatalog(job.changes);
        job.resolve({ok:true});
      } catch (error) {
        failure('目录切换失败',error);
        job.resolve({ok:false, reason:error.message});
      }
    }
  }
  function stageCatalog(changes, signal) {
    // Electron owns its accepted patches across remounts. Browser jobs instead
    // carry a lifetime signal and can reconstruct the patch from a full snapshot.
    const receipts = {queued:active && pages.size>0};
    for (const name of ['ten','mobile']) if (changes[name]) {
      receipts[name] = new Promise(resolve => {
        if (!active || signal?.aborted) return resolve({ok:false,reason:'已停用'});
        const job = {changes:{[name]:changes[name]},signal,resolve};
        job.cancel = () => {
          const index = pendingCatalogs.indexOf(job);
          if (index >= 0) pendingCatalogs.splice(index,1);
          resolve({ok:false,reason:'已取消'});
        };
        signal?.addEventListener('abort',job.cancel,{once:true});
        pendingCatalogs.push(job);
      });
    }
    flushCatalogs();
    return receipts;
  }
  const diagnosticIDs = new WeakMap();
  let nextDiagnosticID = 0, sequence = 0, lastEvent = '', lastError = '';

  function idOf(value) {
    if (!value || (typeof value !== 'object' && typeof value !== 'function')) return 0;
    if (!diagnosticIDs.has(value)) diagnosticIDs.set(value, ++nextDiagnosticID);
    return diagnosticIDs.get(value);
  }
  function shape(value) {
    return { type: Array.isArray(value) ? 'array' : typeof value, class: value?.constructor?.name || '',
      getWindow: typeof value?.GetWindow, getWindowData: typeof value?.GetWindowData,
      skinBucket: typeof value?.getOnlineSKinListByGeneralId };
  }
  function errorInfo(error) {
    return { message: String(error?.message || error),
      stack: String(error?.stack || '').split('\n').slice(0, 5).join(' | ') };
  }
  // Diagnostics use the injected debug-window adapter. No console, cache, polling or automatic repair.
  function trace(event, detail) {
    lastEvent = event;
    try { log('#' + (++sequence) + ' ' + event + ' ' + JSON.stringify(detail)); } catch (_) {}
  }
  function failure(event, error, detail = {}) {
    lastError = event + ': ' + String(error?.message || error);
    trace(event, { ...detail, ...errorInfo(error) });
  }
  function snapshot(win) {
    try {
      const page = pages.get(win), view = win.selectView, bar = page?.bar;
      const children = [];
      for (let i = Math.max(0, (win.numChildren || 0) - 8); i < (win.numChildren || 0); i++) {
        const node = win.getChildAt(i);
        children.push({ name: node?.name || '', class: node?.constructor?.name || '', z: node?.zOrder || 0 });
      }
      return { windowID: idOf(win), name: win.name, generalID: win.generalID || 0,
        viewID: idOf(view), viewGeneralID: view?.realGeneralID || 0, loading: !!win.loading,
        destroyed: !!win.destroyed, closing: !!win.closeing, visible: win.visible !== false,
        attached: !!win.parent, x: win.x, y: win.y,
        width: win.width, height: win.height, scaleX: win.scaleX, scaleY: win.scaleY,
        panel: view?.pannel ? { x: view.pannel.x, y: view.pannel.y, width: view.pannel.width, height: view.pannel.height } : null,
        tabCount: page?.tabs.length || 0, activeTab: page?.activeTab || '', skinCount: view?.list?.length || 0,
        bar: bar ? { attached: bar.parent === win, destroyed: !!bar.destroyed, visible: bar.visible !== false,
          alpha: bar.alpha, x: bar.x, y: bar.y, width: bar.width, height: bar.height, z: bar.zOrder || 0,
          mouse: bar.mouseEnabled,
          index: win.getChildIndex?.(bar), clipWidth: page.clipWidth,
          parent: bar.parent?.name || bar.parent?.constructor?.name || '',
          clip: { attached: page.clip?.parent === bar, visible: page.clip?.visible !== false,
            width: page.clip?.width, height: page.clip?.height, mouse: page.clip?.mouseEnabled },
          strip: { attached: page.strip?.parent === page.clip, x: page.strip?.x,
            width: page.strip?.width, mouse: page.strip?.mouseEnabled } } : null,
        children };
    } catch (error) { return { windowID: idOf(win), ...errorInfo(error) }; }
  }
  function logAfterFrame(page) {
    if (!page || !window.XC?.isDebug || typeof window.requestAnimationFrame !== 'function') return;
    page.diagnosticFrame = window.requestAnimationFrame(function () {
      page.diagnosticFrame = null;
      if (current(page)) trace('下一帧状态', snapshot(page.win));
    });
  }

  function namespace() { return window.Laya || window.laya; }
  function windowManager() {
    try { return typeof laya === 'function' ? laya('WindowManager') : null; }
    catch (error) { failure('窗口管理器解析失败', error); return null; }
  }
  function holderOf(object, name) {
    for (let item = object; item; item = Object.getPrototypeOf(item)) {
      if (Object.prototype.hasOwnProperty.call(item, name)) return item;
    }
    return object;
  }
  // Deactivate even when a later wrapper still calls ours; never overwrite that later wrapper.
  function wrap(target, name, handler, retiredNoop = false) {
    if (!target || typeof target[name] !== 'function') {
      trace('挂钩跳过', { method: name, reason: 'method-missing', target: shape(target) });
      return null;
    }
    const original = target[name], own = Object.getOwnPropertyDescriptor(target, name);
    let enabled = true;
    const wrapper = function () {
      return enabled ? handler.call(this, original, arguments) : retiredNoop ? undefined : original.apply(this, arguments);
    };
    try {
      Object.defineProperty(target, name, { value: wrapper, writable: true, configurable: true,
        enumerable: own ? own.enumerable : false });
    } catch (error) {
      failure('挂钩失败', error, { method: name, target: shape(target),
        writable: own?.writable, configurable: own?.configurable });
      return null;
    }
    return function () {
      enabled = false;
      if (target[name] !== wrapper) return;
      if (own) Object.defineProperty(target, name, own);
      else delete target[name];
    };
  }
  function current(page) {
    return active && pages.get(page.win) === page && !page.win.destroyed &&
      !page.win.closeing && !page.view.destroyed;
  }
  function tabbed(page) { return current(page) && (page.tabs.length > 1 || page.external || !!page.request); }
  // Picker only. Native time checks still exclude expired and pre-presale rows.
  function localRows(manager, id) {
    try {
      const rows = link.withBucket(() => manager.GetGeneralSkinIncludeHide(Number(id), true, false, true));
      return Array.isArray(rows) ? rows.filter(row => Number(row?.skinID) > 0) : [];
    } catch (error) {
      failure('本地隐藏及预售皮肤取数失败', error, { generalID: id });
      return [];
    }
  }
  // Unknown catalog members keep the native layout unless the picker gains a row.
  function hasSupplement(id) {
    if (!extension) return false;
    const manager = link.manager(), rows = localRows(manager, id);
    if (!rows.length) return false;
    try {
      const visible = link.withBucket(() => manager.GetGeneralSkinIncludeHide(Number(id), false, false, false));
      const existing = new Set((visible || []).map(row => Number(row.skinID)));
      return rows.some(row => !existing.has(Number(row.skinID)));
    } catch (error) {
      failure('原生皮肤对照失败', error, { generalID: id });
      return false;
    }
  }
  function appendExternal(list, generalID, tab, showAll = false) {
    // Native share-skin probing requests showAll=true. Local display entries must never
    // enter SendReqShareItem; the normal picker query still receives them.
    if (!extension || showAll) return list || [];
    const out = (list || []).slice(), seen = new Set(out.map(row => Number(row.skinID)));
    const manager = link.manager();
    for (const id of tab.ids) for (const row of localRows(manager, id)) {
      const sid = Number(row.skinID);
      if (!seen.has(sid)) { seen.add(sid); out.push(row); }
    }
    return out.concat(extension.entries(generalID, tab.label, out));
  }
  function listFor(manager, tab, showAll, share, generalID) {
    return link.withBucket(function () {
      const out = [], seen = new Set();
      for (const id of tab.ids) {
        const part = manager.getOnlineSKinListByGeneralId(id, showAll, share);
        for (const skin of part || []) {
          if (!skin || seen.has(skin.skinID)) continue;
          seen.add(skin.skinID); out.push(skin);
        }
      }
      return appendExternal(out, generalID, tab, showAll);
    });
  }
  function buildTabs(id, view, diagnostic) {
    const externalPages = extension?.pages(Number(id)) || [];
    const row = byId.get(Number(id)) || (externalPages.length || hasSupplement(id) ? ['', Number(id)] : null);
    if (!row) {
      if (diagnostic) trace('分页跳过', { ...diagnostic, generalID: Number(id), reason: 'no-group' });
      return [];
    }
    const buckets = new Map();
    for (const peer of row.slice(1)) {
      if (Number(peer) === Number(id)) continue;
      const label = labels[peer] || ('武将' + peer);
      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label).push(Number(peer));
    }
    const selfLabel = extension?.label(Number(id)) || '默认';
    if (extension && selfLabel !== '默认') {
      // Multiple OL IDs with this exact display label join the current page too.
      const same = buckets.get(selfLabel) || [];
      buckets.delete(selfLabel);
      if (same.length) buckets.set(selfLabel, same);
      for (const page of externalPages) {
        if (!buckets.has(page.label)) buckets.set(page.label, []);
        for (const peer of page.ids) if (Number(peer) !== Number(id) && !buckets.get(page.label).includes(peer)) buckets.get(page.label).push(peer);
      }
    }
    const selfPeers = buckets.get(selfLabel) || [];
    if (extension) buckets.delete(selfLabel);
    const manager = link.manager();
    const out = [{ key: 'self', label: selfLabel, ids: [Number(id), ...selfPeers], self: true }];
    const counts = [];
    for (const [label, ids] of buckets) {
      const tab = { key: ids.length ? 'peer:' + ids[0] : 'name:' + label, label, ids, self: false };
      let skins;
      try { skins = listFor(manager, tab, false, !!view.isShareSkin, Number(id)); }
      catch (error) {
        if (diagnostic) failure('变体取数失败', error, { ...diagnostic, ids, label, manager: shape(manager) });
        throw error;
      }
      counts.push({ label, ids, count: skins.length });
      if (skins.length) out.push(tab);
    }
    if (extension && out.length > 1) {
      const own = appendExternal(link.withBucket(() => manager.GetOnlineSKinList(Number(id), false, !!view.isShareSkin)), Number(id), out[0]);
      if (!own.length) out.shift(); // Original/default entry remains available inside each native page.
    }
    if (diagnostic) trace('分页生成', { ...diagnostic, generalID: Number(id), group: row[0],
      manager: shape(manager), share: !!view.isShareSkin, buckets: counts,
      tabCount: out.length, reason: out.length > 1 ? 'multiple-pages' : 'peer-empty' });
    return out;
  }
  function selfGeneral(id) {
    if (!active || !extension || !Number.isInteger(id) || id <= 0) return false;
    const { scene, selfSeat } = window.__xcGetLocalSkinScene?.() || {};
    if (!scene || scene.destroyed || scene.IsViewer || scene.IsReplay || scene.replayBar ||
        scene.SelfSeatUi?.viewer || !selfSeat?.IsSelf) return false;
    return (Number(selfSeat.GeneralId) === id && !selfSeat.General?.IsShibing) ||
      (Number(selfSeat.General2Id) === id && !selfSeat.General2?.IsShibing);
  }
  function installListHook() {
    if (listUndo) return true;
    const holder = link.getHolder();
    if (extension && !eligibilityUndo && typeof holder?.HaveOnlineByGeneralId === 'function') {
      eligibilityUndo = wrap(holder, 'HaveOnlineByGeneralId', function (original, args) {
        flushCatalogs();
        if (original.apply(this, args) || selfGeneral(Number(args[0]))) return true;
        if (localRows(this, args[0]).length) return true;
        return extension.pages(Number(args[0])).some(page => extension.entries(Number(args[0]), page.label).length > 0 ||
          page.ids.some(id => localRows(this, id).length || (link.withBucket(() => this.getOnlineSKinListByGeneralId(id, false, false)) || []).length > 0));
      });
    }
    trace('皮肤取数挂钩', shape(holder));
    listUndo = wrap(holder, 'GetOnlineSKinList', function (original, args) {
      const page = scopes[scopes.length - 1];
      if (!page || !tabbed(page) || Number(args[0]) !== page.generalID) return original.apply(this, args);
      const tab = page.tabs.find(item => item.key === page.activeTab);
      // The default page keeps official GeneralSkinParent sharing; each peer page is a pure bucket.
      // ChangeSkinWindow checks only length before UpdateInfo. Never expose this
      // count to the view, share queries, inventory or subsequent list reads.
      const check = page.openCheck && args.length === 1;
      if (check) page.openCheck = false;
      if (!tab.self) return listFor(this, tab, args[1], args[2], page.generalID);
      const out = (link.withBucket(() => original.apply(this, args)) || []).slice();
      const seen = new Set(out.map(skin => skin.skinID));
      for (const peer of tab.ids.slice(1)) for (const skin of link.withBucket(() => this.getOnlineSKinListByGeneralId(peer, args[1], args[2])) || []) {
        if (!seen.has(skin.skinID)) { seen.add(skin.skinID); out.push(skin); }
      }
      const rows = appendExternal(out, page.generalID, tab, args[1]);
      return check && !rows.length ? { length: 1 } : rows;
    });
    return !!listUndo;
  }
  // Bypass our tab list and family expansion while retaining official parent sharing.
  // null means unavailable, and must never be interpreted as server eligibility.
  function canUseNativeSkin(generalID, skinID) {
    if (!active || !(skinID > 0)) return null;
    try {
      const list = link.queryNativeSkins?.(Number(generalID));
      if (list == null) return null;
      if (!Array.isArray(list)) return null;
      return list.some(skin => skin && !skin.__xcMobileEntry && !skin.__xcTenYearEntry && Number(skin.skinID) === Number(skinID));
    } catch (_) { return null; }
  }
  function ensureTop(page) {
    if (page.bar && typeof page.win.setChildIndex === 'function') {
      page.win.setChildIndex(page.bar, page.win.numChildren - 1);
    }
  }
  function applyLayout(page) {
    if (!tabbed(page)) return;
    const { win, view } = page;
    // initBg triggers native resize/animation work. Do it only when the dimensions change.
    if (win.width !== WIDTH || win.height !== HEIGHT) win.initBg(WIDTH, HEIGHT, WIDTH);
    if (!win.closeBtn && typeof win.addCloseBtn === 'function') {
      win.addCloseBtn(); page.addedClose = win.closeBtn;
    }
    view.size(WIDTH, HEIGHT);
    view.itemCtn = 4;
    view.pannel.pos(20, 84);
    view.pannel.size(WIDTH - 25, 420);
    if (win.countdownTimer) win.countdownTimer.y = HEIGHT - 30;
    if (page.bar) {
      page.bar.pos(20, 46);
      ensureTop(page);
    }
  }
  function scope(page, original, receiver, args) {
    if (!tabbed(page)) return original.apply(receiver, args);
    scopes.push(page);
    try { return original.apply(receiver, args); } finally { scopes.pop(); }
  }
  function closeOther(page) {
    if (pages.get(page.win) !== page) return;
    page.view.clickCheck = false;
    try { if (!page.win.destroyed && !page.win.closeing) page.win.Close(); }
    finally { releasePage(page, 'other-close'); }
  }
  function bindOther(page) {
    const {win, view, request} = page;
    const {target} = request;
    otherViews.add(view);
    const releasePreviews = extension?.bindSeatPreview?.(view);
    if (releasePreviews) page.undo.push(releasePreviews);
    page.undo.push(() => page.loading?.abort());
    page.undo.push(() => { view.clickCheck = false; otherViews.delete(view); });
    page.undo.push(other.bindPicker(request, () => closeOther(page)));
    function isolate(name, handler) {
      const undo = wrap(view, name, handler, true);
      if (!undo) throw Error('他人选肤无法隔离 ' + name);
      page.undo.push(undo);
    }
    const block = () => { view.clickCheck = false; };
    isolate('closeSelectSure', block);
    isolate('composeSkinClick', block);
    isolate('initUsingSKinID', () => { view.usingSkinID = other.selectedRow(target) ? -1 : target.avatar.skinItemID ?? 0; });
    isolate('initSkinListData', () => {
      block();
      view.closeSelectDynamicState = 0;
      view.initSelectListData();
    });
    isolate('itemClick', (_original,args) => {
      block();
      const item = args[0]?.currentTarget;
      if (!current(page) || !request.valid() || !item || !view.itemList.includes(item)) return;
      page.loading?.abort();
      const data=item.skinData;
      if (data?.__xcTenYearEntry || data?.__xcMobileEntry) {
        const {__xcVoicePage:label,__xcTenYearEntry:ten,__xcMobileEntry:mobile}=data;
        const job = page.loading = new window.AbortController();
        const valid = () => !job.signal.aborted && page.loading === job && current(page) &&
          request.valid() && !item.destroyed && view.itemList.includes(item) && item.skinData===data &&
          data.__xcVoicePage===label && data.__xcTenYearEntry===ten && data.__xcMobileEntry===mobile;
        other.chooseExternal(target, data, job.signal, valid).then(ok => {
          if (ok && valid()) closeOther(page);
        }).catch(error => failure('外部皮肤应用失败', error));
      } else if (other.choose(target, item)) closeOther(page);
    });
    const title = wrap(win, 'updateSkinNum', () => {
      win.Title = target.name + (target.deputy ? ' · 更换副将皮肤' : ' · 更换主将皮肤');
    });
    if (title) page.undo.push(title);
  }
  function prepareOtherItems(view) {
    for (const item of view.itemList || []) {
      item.hasSkin = true;
      if (item.bg) item.bg.mouseEnabled = true;
      if (item.blackbg) item.blackbg.visible = false;
      if (item.composeBgClick) item.composeBg?.off?.(namespace().Event.CLICK, item, item.composeBgClick);
      for (const name of ['composeBg','composeIcon','composeTxt1','composeTxt2','composeTxt','timeBg','timeLimiteTxt'])
        if (item[name]) item[name].visible = false;
    }
  }
  function hookView(page) {
    const { view, win } = page;
    function hook(target, name, handler) {
      const undo = wrap(target, name, handler);
      if (undo) page.undo.push(undo);
    }
    for (const name of ['initSkinListData', 'initSelectListData', 'RefreshShareSkin']) {
      hook(view, name, function (original, args) { return scope(page, original, this, args); });
    }
    hook(view, 'calculateSize', function (original, args) {
      if (!tabbed(page)) return original.apply(this, args);
      applyLayout(page);
    });
    hook(win, 'calculateSize', function (original, args) {
      if (!tabbed(page)) return original.apply(this, args);
      applyLayout(page);
    });
    hook(view, 'updateContent', function (original, args) {
      voice?.close(view);
      if (page.request) extension?.cancelView?.(view);
      applyLayout(page);
      const result = original.apply(this, args);
      if (page.allowOriginal && !this.list?.length && this.generalInfo && !this.itemList.length) {
        const card = this.initDefultItem();
        card.pos(0, 16);
        this.pannelContent.size(this.pannel.width, 16 + (card.height || 183));
        this.pannelContent.setDrawChildIndex(this.selectTex, card.endIndex);
        this.pannel.refresh();
      }
      if (page.request) {
        page.loading?.abort();
        extension?.fixItems?.(view, other.selectedRow(page.request.target));
        prepareOtherItems(view);
      }
      if (page.voiceButton) page.voiceButton.visible = voiceEntries(page).length > 0;
      if (tabbed(page)) ensureTop(page);
      return result;
    });
    hook(view, 'event', function (original, args) {
      if (tabbed(page) && args[0] === 'CLOSE_SKIN_WINDOW') {
        if (scopes.includes(page) || !this.clickCheck) {
          trace('保留窗口', { windowID: idOf(win), reason: scopes.includes(page) ? 'list-refresh' : 'no-pick' });
          return;
        }
        log('选择皮肤：gid=' + page.generalID + ' sid=' + this.closeSelectSkinId);
      }
      return original.apply(this, args);
    });
    hook(view, 'destroy', function (original, args) {
      // Keep the native destroy -> closeSelectSure submission, including local-skin send isolation.
      trace('视图销毁', { windowID: idOf(win), viewID: idOf(this), picked: !!this.clickCheck,
        skinID: this.closeSelectSkinId });
      try { return original.apply(this, args); } finally { releasePage(page, 'view-destroy'); }
    });
  }
  function releasePage(page, reason) {
    if (pages.get(page.win) !== page) return;
    extension?.cancelView?.(page.view);
    voice?.close(page.view);
    trace('释放分页', { reason, ...snapshot(page.win) });
    if (page.diagnosticFrame != null) window.cancelAnimationFrame?.(page.diagnosticFrame);
    pages.delete(page.win);
    if (active && !pages.size && pendingCatalogs.length) Promise.resolve().then(flushCatalogs);
    if (mounted === page) mounted = Array.from(pages.values()).find(current) || null;
    for (const undo of page.undo.reverse()) undo();
    if (page.bar) page.bar.destroy(true);
    if (page.addedClose && page.win.closeBtn === page.addedClose) {
      page.win.removeChild(page.addedClose);
      page.addedClose.destroy?.(true);
      page.win.closeBtn = null;
    }
  }
  function pickerTabs(page) {
    const tabs = buildTabs(page.generalID, page.view, page.diagnostic);
    if (!tabs.length && (page.request || page.allowOriginal))
      tabs.push({key:'self', self:true, label:page.request?.target.name || labels[page.generalID] || '默认', ids:[page.generalID]});
    return tabs;
  }
  function startPage(win, generalID, request) {
    if (pages.has(win)) releasePage(pages.get(win), 'new-enter');
    flushCatalogs();
    const view = win.selectView, Laya = namespace();
    const diagnostic = { windowID: idOf(win), viewID: idOf(view), name: win.name, generalID: Number(generalID) || 0 };
    if (!view || view.destroyed || !Number(generalID)) {
      trace('分页前置未满足', { ...diagnostic, hasView: !!view, viewDestroyed: !!view?.destroyed });
      return null;
    }
    if (!request) {
      // Native UpdateInfo captures click handlers when it builds the cards.
      trace('视图登记开始', diagnostic);
      let registered;
      try { registered = prepareView(view); }
      catch (error) { failure('视图登记失败', error, diagnostic); throw error; }
      trace('视图登记完成', { ...diagnostic, registered: registered ?? 'unknown',
        localSendHook: !!view.closeSelectSure?.__localSkinDebugHooked });
    } else view.clickCheck = false;
    if (!Laya?.Sprite || !installListHook()) {
      trace('分页依赖未满足', { ...diagnostic, sprite: typeof Laya?.Sprite, listHook: !!listUndo });
      return null;
    }
    if (!request) extension?.bindView(view);
    const allowOriginal = !request && win.name === 'ChangeSkinWindow' && selfGeneral(Number(generalID));
    const page = { win, view, request, allowOriginal, diagnostic, generalID: Number(generalID), activeTab: 'self', external: allowOriginal || !!extension && (!!extension.pages(Number(generalID)).length ||
        hasSupplement(generalID)),
      tabs: [], undo: [], bar: null, items: [], offset: 0, addedClose: null };
    page.tabs = pickerTabs(page);
    if (!page.tabs.some(tab => tab.key === 'self')) page.activeTab = page.tabs[0]?.key || 'self';
    pages.set(win, page); mounted = page;
    try {
      if (request) bindOther(page);
      if (tabbed(page)) { hookView(page); buildBar(page); }
    } catch (error) {
      failure('Tab创建失败', error, diagnostic);
      releasePage(page, 'build-error');
      throw error;
    }
    log('分页初始化：窗口=' + win.name + ' gid=' + page.generalID + ' 页数=' + page.tabs.length);
    return page;
  }
  function bindWindow(win) {
    if (!active || !win || win.destroyed || windows.has(win)) return;
    const undo = [];
    undo.push(wrap(win, 'enterWindow', function (original, args) {
      if (!active) return original.apply(this, args);
      trace('原生开窗进入', { requestedGeneralID: Number(args[0]) || 0, ...snapshot(this) });
      const request = other?.claim(args[1], args[0]);
      if (request === null) return;
      let page;
      try { page = startPage(this, args[0], request); }
      catch (error) { failure('初始化分页失败', error, { windowID: idOf(this) }); }
      if (request && !page?.request) {
        if (this.selectView) this.selectView.clickCheck = false;
        this.Close?.();
        return;
      }
      let result;
      if (page?.allowOriginal) page.openCheck = true;
      try { result = page?.external || request ? scope(page, original, this, args) : original.apply(this, args); }
      catch (error) {
        failure('原生开窗失败', error, { windowID: idOf(this) });
        if (!request) throw error;
        closeOther(page); return;
      }
      finally { if (page) page.openCheck = false; }
      if (page) applyLayout(page);
      trace('原生开窗完成', snapshot(this));
      logAfterFrame(page);
      return result;
    }));
    undo.push(wrap(win, 'destroy', function (original, args) {
      try { return original.apply(this, args); }
      finally {
        if (pages.has(this)) releasePage(pages.get(this), 'window-destroy');
        unbindWindow(this);
      }
    }));
    windows.set(win, undo.filter(Boolean));
    trace('窗口挂钩完成', { windowID: idOf(win), name: win.name, enterHook: !!undo[0], destroyHook: !!undo[1] });
  }
  function unbindWindow(win) {
    for (const undo of (windows.get(win) || []).reverse()) undo();
    windows.delete(win);
  }
  function installWindowHook() {
    if (managerUndo) return true;
    const manager = windowManager();
    trace('窗口管理器', shape(manager));
    managerUndo = wrap(manager && holderOf(manager, 'GetWindow'), 'GetWindow', function (original, args) {
      const win = original.apply(this, args);
      if (active && NAMES.includes(args[0])) {
        trace('取得选肤窗口', win ? snapshot(win) : { name: args[0], reason: 'window-null' });
        bindWindow(win);
      }
      return win;
    });
    return !!managerUndo;
  }
  // Read existing windows once when enabling, never create one or poll for it.
  function ensureMounted() {
    if (!active) return false;
    const manager = windowManager();
    if (!manager || typeof manager.GetWindowData !== 'function') return false;
    installWindowHook();
    for (const name of NAMES) {
      const win = manager.GetWindowData(name);
      trace('启用时窗口检查', { name, found: !!win, loading: !!win?.loading,
        destroyed: !!win?.destroyed, closing: !!win?.closeing });
      if (!win || win.destroyed || win.closeing) continue;
      bindWindow(win);
      if (pages.has(win) || !win.selectView || !Number(win.generalID)) continue;
      const page = startPage(win, win.generalID);
      if (page && tabbed(page)) { rebuild(page); logAfterFrame(page); }
    }
    return !!mounted;
  }
  function drawTab(entry, selected) {
    const { item, label } = entry;
    item.graphics.clear();
    item.graphics.drawRect(0, 0, item.width, ROW, selected ? '#6b4a1d' : '#2a1a0d');
    item.graphics.drawRect(0, ROW - 2, item.width, selected ? 2 : 1, selected ? '#e8c07a' : '#5a4326');
    label.color = selected ? '#ffe9b0' : '#c2a678'; label.bold = selected;
  }
  function scrollBy(page, delta) {
    if (!current(page)) return;
    page.offset = Math.max(0, Math.min(page.offset + delta, Math.max(0, page.stripWidth - page.clipWidth)));
    page.strip.x = -page.offset;
  }
  function voiceEntries(page) {
    return (page.view.list || []).filter(row => row?.__xcMobileEntry || (row?.__xcTenYearEntry && !String(row.__xcTenYearEntry).startsWith('upcoming:')));
  }
  function buildBar(page) {
    const Laya = namespace(), bar = new Laya.Sprite(), clip = new Laya.Sprite(), strip = new Laya.Sprite();
    const importWidth=!page.request && extension?.importMedia ? 70 : 0;
    const width = WIDTH - 40, space = (page.request ? 106 : importWidth) + (voice && page.external ? 70 : 0);
    const clipWidth = width - space - 2 * (ARROW + ARROW_GAP);
    bar.name = 'xcSkinTabs'; bar.size(width, ROW); bar.mouseEnabled = true;
    // Isolate this input before native flat-container handlers see it.
    for (const type of [Laya.Event.MOUSE_DOWN, Laya.Event.MOUSE_UP, Laya.Event.CLICK]) {
      if (type) bar.on(type, null, event => event?.stopPropagation?.());
    }
    clip.mouseEnabled = strip.mouseEnabled = true;
    clip.pos(ARROW + ARROW_GAP, 0); clip.size(clipWidth, ROW);
    clip.scrollRect = new Laya.Rectangle(0, 0, clipWidth, ROW);
    clip.addChild(strip); bar.addChild(clip);
    Object.assign(page, { bar, clip, strip, clipWidth });
    let x = 0;
    for (const tab of page.tabs) {
      const item = new Laya.Sprite(), label = new Laya.Text();
      item.size(Math.max(46, tab.label.length * FONT + 22), ROW); item.pos(x, 0); item.mouseEnabled = true;
      label.text = tab.label; label.fontSize = FONT; label.width = item.width; label.height = ROW;
      label.align = 'center'; label.valign = 'middle'; label.mouseEnabled = false;
      item.addChild(label); strip.addChild(item);
      const entry = { tab, item, label }; page.items.push(entry);
      drawTab(entry, tab.key === page.activeTab);
      // Tab sprites stay alive across switches. Only their paint and the skin content change.
      item.on(Laya.Event.CLICK, null, function (event) {
        event?.stopPropagation?.();
        selectPageTab(page, tab.key);
      });
      x += item.width + GAP;
    }
    page.stripWidth = Math.max(0, x - GAP); strip.size(Math.max(clipWidth, page.stripWidth), ROW);
    for (const left of [true, false]) {
      const arrow = new Laya.Sprite(); arrow.size(ARROW, ROW); arrow.mouseEnabled = true;
      arrow.graphics.drawRect(0, 0, ARROW, ROW, '#241408');
      arrow.graphics.drawPoly(0, 0, left ? [4, 14, 9, 9, 9, 19] : [9, 14, 4, 9, 4, 19], '#d9b06a');
      arrow.pos(left ? 0 : width - space - ARROW, 0); arrow.visible = page.stripWidth > clipWidth;
      arrow.on(Laya.Event.CLICK, null, () => scrollBy(page, left ? -120 : 120)); bar.addChild(arrow);
    }
    if(importWidth) {
      const button=new Laya.Sprite(),caption=new Laya.Text();
      button.name='xcMobileImport'; button.size(64,ROW); button.pos(width-space+6,0);
      button.mouseEnabled=true; caption.text='导入手杀'; caption.fontSize=13;
      caption.align='center'; caption.valign='middle'; caption.width=64; caption.height=ROW; caption.mouseEnabled=false;
      drawTab({item:button,label:caption},true); button.addChild(caption); bar.addChild(button);
      button.on(Laya.Event.CLICK,null,event=>{
        event?.stopPropagation?.();
        if(current(page)) extension.importMedia(()=>{
          if(!current(page)) return;
          extension.cancelView?.(page.view);
          page.bar.destroy(true); page.items=[]; page.offset=0;
          page.tabs=pickerTabs(page);
          if (!page.tabs.some(t=>t.key===page.activeTab)) page.activeTab=page.tabs[0]?.key || 'self';
          buildBar(page); rebuild(page);
        });
      });
    }
    if (page.request) {
      const reset = new Laya.Sprite(), label = new Laya.Text();
      reset.name = 'xcOtherSkinReset'; reset.size(100, ROW); reset.pos(width - space + 6, 0);
      reset.mouseEnabled = true; label.text = '恢复原皮肤'; label.fontSize = FONT;
      label.align = 'center'; label.valign = 'middle'; label.width = 100; label.height = ROW; label.mouseEnabled = false;
      drawTab({ item: reset, label }, true); reset.addChild(label); bar.addChild(reset);
      reset.on(Laya.Event.CLICK, null, event => {
        event?.stopPropagation?.();
        if (current(page) && page.request.valid() && other.restore(page.request.target)) closeOther(page);
      });
    }
    if (voice && page.external) {
      // The native cards are flat draw objects. Keep audition outside their click/submission chain.
      const button = new Laya.Sprite(), caption = new Laya.Text();
      button.name = 'xcTenYearVoiceButton';
      button.pos(width - 64, 0); button.size(64, ROW);
      button.mouseEnabled = true; button.visible = false;
      caption.text = '台词'; caption.fontSize = FONT; caption.width = 64; caption.height = ROW;
      caption.align = 'center'; caption.valign = 'middle'; caption.mouseEnabled = false;
      drawTab({ item: button, label: caption }, true);
      button.addChild(caption); bar.addChild(button);
      page.voiceButton = button;
      button.on(Laya.Event.CLICK, null, event => {
        event?.stopPropagation?.();
        if (!current(page) || !button.visible || (page.request && !page.request.valid())) return;
        const key = page.activeTab, tab = page.tabs.find(t => t.key === key);
        if (tab) voice.open(page.view, tab.label, voiceEntries(page),
          () => current(page) && page.activeTab === key && page.win.visible !== false &&
            (!page.request || page.request.valid()), page.request);
      });
    }
    page.win.addChild(bar);
    trace('Tab挂载完成', snapshot(page.win));
  }
  function rebuild(page) {
    if (!tabbed(page)) return;
    page.view.initSkinListData();
    applyLayout(page);
    page.view.selectTex.visible = false;
    page.view.updateContent();
    if (page.view.pannel.vScrollBar) page.view.pannel.vScrollBar.value = 0;
    page.win.updateSkinNum?.();
    ensureTop(page);
  }
  function selectPageTab(page, key) {
    if (!current(page) || key === page.activeTab || !page.tabs.some(tab => tab.key === key)) return;
    extension?.cancelView?.(page.view);
    voice?.close(page.view);
    mounted = page; page.activeTab = key;
    for (const entry of page.items) drawTab(entry, entry.tab.key === key);
    try {
      rebuild(page);
      log('切页完成：' + key + ' 皮肤=' + (page.view.list?.length || 0));
    } catch (error) { failure('切换分页失败', error, { windowID: idOf(page.win), key }); }
  }
  function selectTab(key) { if (mounted) selectPageTab(mounted, key); }
  function attach() {
    if (active) return true;
    trace('启用分页', { groups: groups.length, generals: byId.size });
    active = true;
    flushCatalogs();
    extension?.attach();
    voice?.attach?.();
    const linked = link.attach();
    trace('皮肤互通状态', { attached: linked, ...link.status?.() });
    installListHook();
    const ready = installWindowHook();
    ensureMounted();
    log(ready ? '分页已接入原生开窗入口' : '分页未接入：WindowManager.GetWindow 不可用');
    return ready;
  }
  function detach(restoring) {
    if (!active) return false;
    active = false;
    try { voice?.detach?.(); } catch (error) { failure('停止配音失败', error); }
    try { extension?.detach(restoring); } catch (error) { failure('停止外部皮肤失败', error); }
    if (managerUndo) { managerUndo(); managerUndo = null; }
    if (listUndo) { listUndo(); listUndo = null; }
    if (eligibilityUndo) { eligibilityUndo(); eligibilityUndo = null; }
    for (const page of Array.from(pages.values())) {
      const {win, view} = page;
      const closed = () => win.destroyed || win.closeing || view.destroyed || win.selectView !== view;
      try {
        if (page.request) { closeOther(page); continue; }
        releasePage(page, 'detach');
        if (closed()) continue;
        // The native empty-list path can synchronously close and destroy the picker.
        view.clickCheck = false;
        view.initSkinListData();
        if (closed()) continue;
        view.calculateSize();
        if (closed()) continue;
        win.calculateSize((view.list?.length || 0) + 1);
        if (closed()) continue;
        view.updateContent();
        win.updateSkinNum?.();
      } catch (error) { failure('恢复原生列表失败', error, { name: win.name }); }
    }
    for (const win of Array.from(windows.keys())) unbindWindow(win);
    return true;
  }
  function status() {
    return { active, hooked: !!listUndo, windowHooked: !!managerUndo, mounted: !!mounted,
      bar: !!mounted?.bar, tabs: (mounted?.tabs || []).map(tab => ({ key: tab.key, label: tab.label, ids: tab.ids.slice() })),
      activeTab: mounted?.activeTab || 'self', generalID: mounted?.generalID || 0,
      window: mounted?.win.name || '', lastEvent, lastError };
  }
  function diagnose() {
    const report = { ...status(), windows: Array.from(windows.keys()).map(snapshot) };
    trace('诊断快照', report);
    return report;
  }
  function plan(id) {
    return buildTabs(id, mounted?.view || { isShareSkin: false }).map(tab => ({ key: tab.key, label: tab.label, ids: tab.ids.slice() }));
  }
  window.__xcSkinTabsStatus = status; window.__xcSkinTabsPlan = plan;
  return { isOtherView: view => otherViews.has(view), attach, detach, stageCatalog, status, plan, selectTab, ensureMounted, diagnose, canUseNativeSkin,
    get active() { return active; }, get tabs() { return mounted?.tabs || []; } };
};
