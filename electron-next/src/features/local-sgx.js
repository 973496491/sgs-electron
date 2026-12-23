// Local Sanguoxiu plugin. Owns opt-in switch, per-account preferences and refresh scheduling.
// Native page objects, list display copies and self-display nodes are handled by the injected client.
module.exports = function createLocalSgx({ window, document, storage, client, onStateChange = () => {}, log = () => {}, isDebug = () => true }) {
  const SWITCH_KEY = "xcLocalSgx.v1";
  const ACCOUNT_PREFIX = "xcLocalSgx.v1.account.";
  const POLL_MS = 350;
  const REQUIRED = ["locate", "installViewHooks", "uninstallViewHooks", "createBinding", "releaseBinding", "paintSelf", "restoreSelf"];
  let enabled = false;
  let active = false;
  let session = null;
  let generation = 0;
  let lastReason = "";
  const accounts = new Map();

  function report(message) { try { log(String(message)); } catch (_) {} }
  function isId(value) { return Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff; }
  function loadSwitch() {
    try {
      const raw = JSON.parse(storage.getItem(SWITCH_KEY));
      return !!(raw && typeof raw === "object" && raw.enabled === true);
    } catch (_) { return false; }
  }
  function persistSwitch(next) {
    try { storage.setItem(SWITCH_KEY, JSON.stringify({ enabled: !!next })); return true; }
    catch (error) { report("保存开关失败 " + String(error?.message || error)); return false; }
  }
  enabled = loadSwitch();

  function cleanFavorite(record) {
    if (!record || typeof record !== "object") return null;
    if (record.kind === "ori" || record.kind === "skin") {
      const id = Number(record.id);
      const border = record.border ?? 0;
      if (!Number.isSafeInteger(id) || id <= 0 || id > 0xffffffff || !isId(border)) return null;
      return { kind: record.kind, id, border };
    }
    if (record.kind === "combo" && Array.isArray(record.ids) && record.ids.length === 3 && record.ids.every(isId))
      return { kind: "combo", ids: record.ids.map(Number) };
    return null;
  }
  function cleanAccountState(raw) {
    const state = { show: null, favorites: [] };
    if (!raw || typeof raw !== "object") return state;
    if (Array.isArray(raw.show) && raw.show.length === 3 && raw.show.every(isId)) state.show = raw.show.map(Number);
    if (Array.isArray(raw.favorites)) {
      const seen = new Set();
      for (const record of raw.favorites) {
        const clean = cleanFavorite(record);
        if (!clean) continue;
        const key = clean.kind === "combo" ? "combo:" + clean.ids.join(",") : clean.kind + ":" + clean.id + ":" + clean.border;
        if (seen.has(key)) continue;
        seen.add(key);
        state.favorites.push(clean);
      }
    }
    return state;
  }
  function accountKey(account) { return ACCOUNT_PREFIX + encodeURIComponent(account); }
  function readAccount(account) {
    if (accounts.has(account)) return accounts.get(account);
    let state = { show: null, favorites: [] };
    try {
      const raw = storage.getItem(accountKey(account));
      if (raw) state = cleanAccountState(JSON.parse(raw));
    } catch (_) { state = { show: null, favorites: [] }; }
    accounts.set(account, state);
    return state;
  }
  function writeAccount(account, next) {
    try {
      storage.setItem(accountKey(account), JSON.stringify({ show: next.show || null, favorites: next.favorites || [] }));
      return true;
    } catch (error) { report("保存账号偏好失败 " + String(error?.message || error)); return false; }
  }
  function saveShow(current, account, ids) {
    const state = current.state;
    if (!state) return false;
    const next = { show: ids.slice(), favorites: state.favorites.slice() };
    if (!writeAccount(account, next)) return false;
    state.show = next.show;
    return true;
  }
  function saveFavorites(current, account, favorites) {
    const state = current.state;
    if (!state) return false;
    const cleaned = [];
    const seen = new Set();
    for (const record of Array.isArray(favorites) ? favorites : []) {
      const clean = cleanFavorite(record);
      if (!clean) continue;
      const key = clean.kind === "combo" ? "combo:" + clean.ids.join(",") : clean.kind + ":" + clean.id + ":" + clean.border;
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push(clean);
    }
    const next = { show: state.show ? state.show.slice() : null, favorites: cleaned };
    if (!writeAccount(account, next)) return false;
    state.favorites = next.favorites;
    return true;
  }

  function dropBinding(current) {
    const binding = current?.binding;
    current && (current.binding = null, current.bindingView = null, current.refs = null);
    if (!binding) return;
    const box = binding.box;
    try { if (box && box.__xcLocalSgxBinding === binding) delete box.__xcLocalSgxBinding; } catch (_) {}
    try { binding.dispose?.(); } catch (error) { report("撤销页面接管失败 " + String(error?.message || error)); }
  }
  function forgetSelf(current) {
    if (!current) return;
    if (current.paintedKey !== "") {
      try { client.restoreSelf(current.self || null); } catch (_) {}
      current.paintedKey = "";
    }
  }
  function startSession() {
    if (session || !active) return;
    const current = { rejectedView: null, refs: null, token: ++generation, poll: null, unhook: null,
      binding: null, bindingView: null, self: null, accountKey: null, state: null, paintedKey: "", conflict: false };
    session = current;
    try {
      current.unhook = client.installViewHooks(() => { if (session === current) tick(); });
    } catch (error) { report("安装页面入口失败 " + String(error?.message || error)); }
    tick();
    if (session === current && enabled && active) {
      current.poll = window.setInterval(() => { if (session === current) tick(); }, POLL_MS);
    }
  }
  function stopSession() {
    const current = session;
    session = null;
    generation++;
    if (!current) return;
    if (current.poll !== null) { try { window.clearInterval(current.poll); } catch (_) {} current.poll = null; }
    dropBinding(current);
    try { current.unhook?.(); } catch (_) {}
    current.unhook = null;
    try { client.uninstallViewHooks(); } catch (_) {}
    try { client.restoreSelf(current.self || null); } catch (_) {}
    current.paintedKey = "";
  }

  function tick() {
    if (!active || !enabled || !session) return;
    const oldReason = lastReason;
    try { refreshSession(session); }
    finally { if (oldReason !== lastReason) onStateChange(); }
  }
  function refreshSession(current) {
    const token = current.token;
    if (token !== generation) return;
    let info = null;
    try { info = client.locate(); } catch (error) {
      if (lastReason !== "读取客户端状态失败") report("读取客户端状态失败 " + String(error?.message || error));
      info = { reason: "读取客户端状态失败" };
    }
    if (session !== current || token !== current.token || !active || !enabled) return;
    const stale = () => session !== current || token !== current.token || !active || !enabled;
    // No account / viewer / replay: leave the native page untouched.
    if (!info || info.blocked || !info.self || !info.clientId || !info.accountKey) {
      lastReason = info?.reason || "等待登录账号数据";
      if (current.binding) dropBinding(current);
      forgetSelf(current);
      current.self = null; current.accountKey = null; current.state = null; current.paintedKey = "";
      current.rejectedView = null;
      return;
    }
    // Identity change: invalidate the old page task and release old bindings before using the new account.
    if (current.accountKey !== info.accountKey || current.self !== info.self) {
      if (current.binding) dropBinding(current);
      const previousSelf = current.self;
      current.rejectedView = null;
      if (previousSelf) { try { client.restoreSelf(previousSelf); } catch (_) {} }
      current.accountKey = info.accountKey;
      current.self = info.self;
      current.state = readAccount(info.accountKey);
      current.paintedKey = "";
      current.conflict = false;
    }
    if (!info.ready || !info.groups) {
      lastReason = info.reason || "等待三国秀依赖";
      if (current.binding) dropBinding(current);
      forgetSelf(current);
      return;
    }
    lastReason = "";
    // A hidden or replaced page only loses its page binding; a saved self display stays active.
    if (current.binding && (!info.view || current.bindingView !== info.view || info.view.destroyed === true)) dropBinding(current);
    if (current.rejectedView !== info.view) current.rejectedView = null;
    const changed = current.refs && ["bag","manager","skinManager","generalManager","groups"].some(name => current.refs[name] !== info[name]);
    if (changed) {
      dropBinding(current);
      forgetSelf(current);
    }
    if (current.binding && !current.binding.intact()) {
      dropBinding(current);
      current.rejectedView = info.view;
      if (!client.bindingIssue?.(info.view)) report("三国秀事件归属已变化，请重开窗口");
    }
    if (current.rejectedView && current.rejectedView === info.view) {
      lastReason = client.bindingIssue?.(info.view) || "页面接管失败，请重开三国秀窗口";
      forgetSelf(current);
      return;
    }
    const view = info.view && info.view.destroyed !== true ? info.view : null;
    if (view && info.manager) {
      const box = view.sgxUserShowObj;
      // Third-party takeover or unknown ownership: never fight over the same preview box.
      if (!current.binding && box && box.saveBtn && box.saveBtn.label === "本地使用" && !box.__xcLocalSgxBinding) {
        if (!current.conflict) { current.conflict = true; report("检测到其他实现已接管三国秀预览框，保持原生操作"); }
        lastReason = "其他实现已接管三国秀";
        forgetSelf(current);
        return;
      }
      if (!current.binding && box && box.previewDirty === true) {
        // A native preview has not been resolved yet. Do not replace the player's current choice.
        lastReason = "等待原生试穿结束";
      } else if (!current.binding && box && info.bag && info.skinManager) {
        try {
          current.binding = client.createBinding({
            view, manager: info.manager, bag: info.bag, skinManager: info.skinManager,
            generalManager: info.generalManager, accountKey: info.accountKey,
            isActive: () => {
              if (!active || !enabled || session !== current || view.destroyed === true) return false;
              const latest = client.locate();
              return latest?.ready && latest.self === info.self && latest.accountKey === info.accountKey &&
                latest.view === view && view.sgxUserShowObj === box && latest.manager === info.manager &&
                latest.bag === info.bag && latest.skinManager === info.skinManager && latest.groups === info.groups;
            },
            getSaved: () => current.state?.show || null,
            saveShow: ids => saveShow(current, info.accountKey, ids),
            getFavorites: () => current.state?.favorites || [],
            saveFavorites: list => saveFavorites(current, info.accountKey, list),
            onSaved: () => { if (session === current) tick(); },
            log: message => report(message),
          });
          if (current.binding && box) box.__xcLocalSgxBinding = current.binding;
          current.bindingView = view;
          current.refs = info;
        } catch (error) {
          current.rejectedView = view;
          report("接管三国秀预览框失败 " + String(error?.message || error));
          lastReason = client.bindingIssue?.(view) || "接管失败，请重开三国秀窗口";
          forgetSelf(current);
          return;
        }
      }
    }
    if (stale()) return;
    // Saved local selection: validate against the current catalogue before painting self display nodes.
    const saved = current.state?.show;
    let valid = false;
    if (saved) {
      try { valid = client.validateSelection(saved, info.manager) === true; } catch (_) { valid = false; }
    }
    const key = valid ? saved.join(",") : "";
    if (valid) {
      try { client.paintSelf(info.self, saved, info.manager, info.bag, info.skinManager); } catch (error) { report("本人装扮显示失败 " + String(error?.message || error)); }
      current.paintedKey = key;
    } else if (current.paintedKey !== "") {
      forgetSelf(current);
    } else if (saved) {
      // Invalid or invalidated old selection: show the official look, keep the stored preference untouched.
      forgetSelf(current);
    }
  }

  function setEnabled(next) {
    if (!active) return false;
    next = !!next;
    if (enabled === next) { if (next && !session) startSession(); return true; }
    const saved = persistSwitch(next);
    if (next) {
      if (!saved) return false;
      enabled = true;
      startSession();
    } else {
      enabled = false;
      stopSession();
    }
    onStateChange();
    return saved;
  }
  function start() {
    if (active) return;
    for (const name of REQUIRED) if (typeof client?.[name] !== "function") throw Error("本地三国秀需要更新核心，缺少 " + name);
    active = true;
    if (enabled) startSession();
    onStateChange();
  }
  function dispose() {
    if (!active) return;
    active = false;
    stopSession();
    onStateChange();
  }
  function status() {
    if (!active || !enabled) return "disabled";
    return lastReason ? "waiting" : "running";
  }
  return Object.freeze({
    start, dispose, setEnabled, status,
    isEnabled: () => active && enabled,
    getReason: () => lastReason,
  });
};
