// Owns the persistent native quota display. Never changes game rules or sends requests.
module.exports = function createShaCountDisplay({ getScene, getCurrentScene = () => null, getEngine, setTimeout, clearTimeout,
  events = null, isDebugEnabled = () => true, log = () => {} }) {
  let active = false, scene = null, pending = null, epoch = 0, retries = 0;
  let mounted = false, disposed = false, blockedScene = null, phase = 'created', lastSource = '', lastFailure = '';
  const diagnoseEvent = 'xc:sha-count-diagnose';
  let counts = new WeakMap();
  const entries = new Map(), sceneHooks = [];
  function report(event, fields) {
    try { log(event, fields); } catch (_) {}
  }
  function readScene() {
    for (const probe of [getScene, getCurrentScene]) {
      try {
        const candidate = probe();
        // The old facade gates gamescene through SceneManager.IsGameScene. A current native
        // scene with actual seat UI is sufficient evidence; a lobby or finished game is not.
        if (candidate && !candidate.destroyed && (candidate.seatContainer || candidate.SelfSeatUi) &&
            candidate.Manager?.IsGameOver !== true) return candidate;
      } catch (error) { lastFailure = String(error?.message || error).slice(0, 240); }
    }
    return null;
  }
  function current(entry) {
    try {
      return active && scene && readScene() === scene && !entry.closed &&
        !entry.ui.destroyed && !entry.top.destroyed && entry.ui.seat === entry.seat &&
        entry.ui.otherTopManager === entry.top && entries.get(entry.ui) === entry;
    } catch (_) { return false; }
  }
  function hook(list, target, name, intercept) {
    if (!target || typeof target[name] !== 'function') return;
    const original = target[name], descriptor = Object.getOwnPropertyDescriptor(target, name);
    const item = { target, name, descriptor, enabled: true, wrapper: null };
    item.wrapper = function (...args) {
      if (!item.enabled || this !== target) return original.apply(this, args);
      return intercept(original, args);
    };
    Object.defineProperty(target, name, { configurable: true, writable: true,
      enumerable: descriptor?.enumerable || false, value: item.wrapper });
    list.push(item);
  }
  function unhook(list) {
    for (const item of list.splice(0).reverse()) {
      item.enabled = false;
      if (item.accessor) {
        const current = Object.getOwnPropertyDescriptor(item.target, item.name);
        if (current?.set !== item.wrapper || current?.get !== item.getter) continue;
        if (item.descriptor) Object.defineProperty(item.target, item.name, item.descriptor);
        else delete item.target[item.name];
        continue;
      }
      if (item.target[item.name] !== item.wrapper) continue;
      if (item.descriptor) Object.defineProperty(item.target, item.name, item.descriptor);
      else delete item.target[item.name];
    }
  }
  function read(seat) {
    // GetSeatState lazily creates defaults: only inspect the already received dictionary.
    const dict = seat.SeatStateDic;
    const state = dict && dict.has(1) ? dict.getNumberKey(1) : null;
    const values = state?.Targets;
    const ready = Array.isArray(values) && values.length >= 2 &&
      Number.isFinite(values[0]) && values[0] >= 0 && Number.isFinite(values[1]) && values[1] >= 0;
    const equipUnlimited = typeof seat.HasEquipSkill === 'function' && !!seat.HasEquipSkill(23);
    return { dict, ready, raw: ready ? values[0] : null, max: ready ? values[1] || 1 : null,
      unlimited: equipUnlimited || !!(ready && values[4] === 9999), equipUnlimited };
  }
  function quota(seat, frame) {
    let state = counts.get(seat);
    if (!frame.ready) { counts.delete(seat); return { used: null, excluded: 0 }; }
    if (!state || state.dict !== frame.dict || frame.raw < state.raw) {
      state = { dict: frame.dict, raw: frame.raw, used: frame.raw, excluded: 0 };
      counts.set(seat, state);
    } else {
      const delta = frame.raw - state.raw;
      if (frame.unlimited) state.excluded += delta;
      else state.used += delta;
      state.raw = frame.raw;
    }
    return state;
  }
  function cancelNative(entry) {
    if (!entry.view) return;
    const engine = getEngine(), top = entry.top;
    // A Handler may have captured the old function before our instance wrapper was installed.
    for (const fn of entry.callbacks) engine?.timer?.clear(top, fn);
    for (const name of ['shaCntPart', 'cnt', 'effectNew', 'effectOld']) {
      const node = entry.view[name];
      if (node) engine?.Tween?.clearAll(node);
    }
    if (!entry.closed) {
      assign(entry, top, 'shaCntShow', false);
      assign(entry, top, 'shaCntOut', false);
      assign(entry, top, 'shaOldCnt', null);
    }
  }
  function assign(entry, target, name, value) {
    if (!target) return;
    let fields = entry.leases.get(target);
    if (!fields) { fields = new Map(); entry.leases.set(target, fields); }
    if (!fields.has(name)) fields.set(name, { before: target[name], applied: value });
    fields.get(name).applied = value;
    if (target[name] !== value) target[name] = value;
  }
  function turnOwner() {
    const id = scene?.Manager?.currentRoundSeatID;
    if (Number.isInteger(id) && id >= 0 && id < 255) return id;
    const candidates = new Set(listUIs(scene).filter(ui => ui.seat.RoundState === 4 && !ui.seat.IsDead && !ui.seat.IsHide)
      .map(ui => ui.seat.Index));
    return candidates.size === 1 ? candidates.values().next().value : null;
  }
  function inPlayPhase(entry) {
    return entry.seat.RoundState === 4 && turnOwner() === entry.seat.Index &&
      entry.seat.IsFull !== false && !entry.seat.IsDead && !entry.seat.IsHide;
  }
  function shaSkill(skill) {
    return skill?.ID === 1 || Array.isArray(skill?.AvatarSkills) && skill.AvatarSkills.includes(1);
  }
  function selection(entry) {
    if (!entry.self || !inPlayPhase(entry) || !entry.seat.InActiveStateNew) return null;
    const target = entry.ui.selectSeatContext, input = entry.ui.cardContainer?.SelectContext;
    const selector = input?.CardSelector;
    if (['discard', 'pindian', 'give'].includes(input?.Purpose)) return null;
    const last = selector?.LastSelectedCard;
    const card = target?.Card || last || selector?.FirstSelectedCard;
    // FuYao and other zero-minimum selectors are complete before a card exists.
    // Native VirtualFirstSkill getters can dereference LastSelectedCard directly.
    const material = input?.Purpose === 'general' && !last?.IsVirtualCard;
    const isSha = target?.Skill ? shaSkill(target.Skill) :
      selector?.SelectComplete !== false && (shaSkill(selector?.Skill) || (!material && (
        shaSkill(last ? selector?.VirtualFirstSkill :
          selector && Object.getOwnPropertyDescriptor(selector, 'VirtualFirstSkill')?.value) ||
        card?.FirstSkillId === 1 || shaSkill(card?.FirstSkill))));
    return isSha ? { targets: target?.TargetSelector?.TargetSeatIDs || [], cardId: card?.CardId || 0 } : null;
  }
  function prompt(entry, base, context = selection(entry)) {
    if (!context || !base) return null;
    const frame = read(entry.seat), value = quota(entry.seat, frame);
    const unlimited = frame.unlimited || !!entry.seat.shaInfo?.IsNolimit?.(context.targets, context.cardId);
    return String(base) + '(' + (value.used == null ? '—' : value.used) + '/' +
      (unlimited ? '∞' : frame.max == null ? '—' : frame.max) + ')';
  }
  function hintBase(entry, value) {
    let base = value;
    if (entry.generated && entry.generated.rendered === value) base = entry.generated.base;
    for (const hint of entry.hints.values()) if (hint.rendered === value) base = hint.base;
    return base;
  }
  function hintValue(entry, value) {
    const base = hintBase(entry, value);
    return { base, rendered: prompt(entry, base) };
  }
  function hintOwned(entry, bar, hint) {
    const item = entry.hintHooks.get(bar), text = bar?.txtOptMsg;
    if (!item || !hint || text !== hint.node || text.destroyed ||
        Object.getOwnPropertyDescriptor(bar, 'OperateMessage')?.set !== item.wrapper) return false;
    const value = text.innerHTML;
    return typeof value !== 'string' || value === hint.rendered;
  }
  function refreshHints(entry, restore = false) {
    for (const [bar, hint] of entry.hints) {
      if (!hintOwned(entry, bar, hint)) { entry.hints.delete(bar); continue; }
      const rendered = restore ? null : prompt(entry, hint.base);
      if (rendered !== hint.rendered) entry.hintHooks.get(bar).original.call(bar, rendered ?? hint.base);
      if (rendered == null) entry.hints.delete(bar); else hint.rendered = rendered;
      reportHint(entry, bar, rendered ?? hint.base);
    }
  }
  function reportHint(entry, bar, value) {
    const hint = entry.hints.get(bar);
    const suffix = hint ? String(value).slice(String(hint.base).length) : '';
    if (entry.hintSignature !== suffix) {
      entry.hintSignature = suffix;
      report('本人提示', { seat: entry.seat.Index, suffix, phase: entry.seat.RoundState });
    }
  }
  function installHints(entry) {
    for (const bar of entry.bars) {
      if (!bar?.txtOptMsg || bar.txtOptMsg.destroyed || entry.hintHooks.has(bar)) continue;
      let owner = bar, descriptor;
      while (owner && !(descriptor = Object.getOwnPropertyDescriptor(owner, 'OperateMessage'))) owner = Object.getPrototypeOf(owner);
      if (typeof descriptor?.set !== 'function') continue;
      const original = descriptor.set;
      const item = { target: bar, name: 'OperateMessage', descriptor: Object.getOwnPropertyDescriptor(bar, 'OperateMessage'),
        accessor: true, enabled: true, original, getter: descriptor.get, wrapper: null };
      item.wrapper = function (value) {
        if (!item.enabled || this !== bar || !current(entry) ||
            bar !== entry.ui.Ai && bar !== entry.ui.spellSelector) return original.call(this, value);
        let output = value;
        try {
          const next = hintValue(entry, value);
          output = next.rendered ?? next.base;
          if (next.rendered == null) entry.hints.delete(bar);
          else entry.hints.set(bar, { ...next, node: bar.txtOptMsg });
        } catch (error) { report('提示失败', { error: String(error?.message || error) }); }
        const result = original.call(this, output);
        reportHint(entry, bar, output);
        return result;
      };
      Object.defineProperty(bar, item.name, { configurable: true, enumerable: descriptor.enumerable,
        get: item.getter, set: item.wrapper });
      entry.hooks.push(item); entry.hintHooks.set(bar, item);
    }
    return !!entry.bars[0] && entry.hintHooks.has(entry.bars[0]);
  }
  function syncHints(entry) {
    const bars = [entry.ui.Ai, entry.ui.spellSelector];
    for (const [bar, item] of entry.hintHooks) if (!bars.includes(bar)) {
      const hint = entry.hints.get(bar);
      if (hintOwned(entry, bar, hint)) item.original.call(bar, hint.base);
      unhook([item]);
      entry.hooks = entry.hooks.filter(hook => hook !== item);
      entry.hints.delete(bar); entry.hintHooks.delete(bar);
    }
    entry.bars = bars;
    return installHints(entry);
  }
  function paint(entry) {
    if (!current(entry)) return;
    const frame = read(entry.seat), value = quota(entry.seat, frame), view = entry.view;
    if (entry.self) { syncHints(entry); refreshHints(entry); return; }
    const visible = inPlayPhase(entry);
    assign(entry, view.shaCntPart, 'visible', visible);
    assign(entry, view.shaCntPart, 'alpha', 1);
    assign(entry, view.numPart, 'visible', true);
    assign(entry, view.nolimitPart, 'visible', false);
    assign(entry, view.effectNew, 'visible', false);
    assign(entry, view.effectOld, 'visible', false);
    assign(entry, view.cnt, 'alpha', 1);
    assign(entry, view.cnt, 'innerHTML', value.used == null ? '—' : String(value.used));
    // Zero used is a normal fresh quota, so use the native gold rather than exhausted-gray.
    assign(entry, view.cnt, 'color', '#DF9845');
    assign(entry, view.maxCnt, 'innerHTML', '/' + (frame.unlimited ? '∞' : frame.max == null ? '—' : frame.max));
    // The original max field is 20px. Give /∞ and multi-digit quotas room without moving the panel.
    assign(entry, view.maxCnt, 'width', 32);
    const top = entry.top, scaleX = Number(top.scaleX) || 1, scaleY = Number(top.scaleY) || 1;
    assign(entry, view.shaCntPart, 'x', (Number(top.x) || 0) - Math.round(10 * (1 - scaleX)) - 3);
    assign(entry, view.shaCntPart, 'y', Math.round((Number(top.y) || 0) + 172 * scaleY) + 20);
    const signature = [frame.raw, value.used, frame.max, frame.unlimited, frame.equipUnlimited, visible].join('|');
    if (entry.signature !== signature) {
      entry.signature = signature;
      report('显示', { seat: entry.seat.Index, raw: frame.raw, used: value.used, max: frame.max,
        unlimited: frame.unlimited, equipUnlimited: frame.equipUnlimited, excluded: value.excluded, visible,
        owner: turnOwner(), phase: entry.seat.RoundState });
    }
  }
  function safePaint(entry) {
    try { paint(entry); }
    catch (error) {
      lastFailure = String(error?.message || error).slice(0, 240);
      if (!entry.failed) report('刷新失败', { seat: entry.seat.Index, error: String(error?.message || error) });
      entry.failed = true;
    }
  }
  function release(entry) {
    if (entry.closed) return;
    entry.closed = true;
    if (entry.self) refreshHints(entry, true);
    cancelNative(entry);
    unhook(entry.hooks);
    if (entry.view) {
      const alphaLease = entry.leases.get(entry.view.shaCntPart)?.get('alpha');
      const ownsAlpha = alphaLease && entry.view.shaCntPart.alpha === alphaLease.applied;
      for (const [node, fields] of entry.leases) {
        if (node.destroyed) continue;
        for (const [name, lease] of fields) if (node[name] === lease.applied) node[name] = lease.before;
      }
      // Do not restore a popup that was visible before taking over, possibly in a previous scene.
      if (ownsAlpha && !entry.view.shaCntPart?.destroyed) entry.view.shaCntPart.alpha = 0;
    }
    entry.leases.clear();
    entry.hints.clear(); entry.hintHooks.clear();
    if (entries.get(entry.ui) === entry) entries.delete(entry.ui);
  }
  function paintAll() {
    for (const entry of entries.values()) safePaint(entry);
  }
  function bind(ui) {
    const top = ui.otherTopManager, seat = ui.seat;
    const self = ui === scene?.SelfSeatUi || ui.IsMainSeatUI === true;
    if (!seat || !top || top.destroyed || !self && !top.shaCntPart) return false;
    const old = entries.get(ui);
    if (old && old.top === top && old.seat === seat && old.self === self &&
        (self || old.view === top && !top.shaCntPart.destroyed)) {
      const ready = !self || syncHints(old); safePaint(old); return ready;
    }
    if (old) release(old);
    const view = self ? null : top;
    if (view && (!view.shaCntPart || !view.numPart || !view.cnt || !view.maxCnt)) return false;
    const entry = { ui, top, seat, view, self, bars: [ui.Ai, ui.spellSelector], hints: new Map(), hintHooks: new Map(),
      hooks: [], leases: new Map(), callbacks: [], closed: false };
    entries.set(ui, entry);
    if (self) {
      installHints(entry);
      hook(entry.hooks, seat, 'ProcessShaInfoToOptMsg', (original, args) => {
        const output = original.apply(seat, args);
        if (!current(entry) || !args[0]) return output;
        try {
          syncHints(entry);
          const selected = selection(entry);
          if (!selected) return output;
          const context = { targets: args[1] || selected.targets, cardId: args[2] || selected.cardId };
          const base = hintBase(entry, args[0]);
          const rendered = prompt(entry, base, context);
          entry.generated = { base, rendered };
          return rendered ?? output;
        } catch (error) {
          report('提示失败', { error: String(error?.message || error) });
          return output;
        }
      });
      hook(entry.hooks, ui, 'UpdateButtonBar', (original, args) => {
        try { if (current(entry)) syncHints(entry); }
        catch (error) { report('提示失败', { error: String(error?.message || error) }); }
        return original.apply(ui, args);
      });
    }
    for (const name of ['hideShaCntPart', 'setShaCntVisible', 'ShowShaCntPart', 'showCntChangeEff'])
      if (typeof top[name] === 'function') entry.callbacks.push(top[name]);
    cancelNative(entry);
    for (const name of ['ShowShaCntPart', 'hideShaCntPart', 'setShaCntVisible', 'showCntChangeEff', 'updateShaCntPart']) {
      hook(entry.hooks, top, name, (original, args) => {
        if (!current(entry)) return original.apply(top, args);
        // Disconnect only the native transient display endpoint; native quota/rules still run.
        safePaint(entry);
      });
    }
    for (const name of ['layout', 'clearShaPart', 'ReconnectClear']) hook(entry.hooks, top, name, (original, args) => {
      const result = original.apply(top, args);
      if (current(entry)) { cancelNative(entry); safePaint(entry); }
      return result;
    });
    for (const name of ['UpdateShaCntInfo', 'ExcuteRoundState']) hook(entry.hooks, seat, name, (original, args) => {
      const result = original.apply(seat, args);
      if (current(entry)) paintAll();
      return result;
    });
    // Skill invalidation and target-specific changes may not emit the two filtered popup events.
    hook(entry.hooks, seat, 'UpdateState', (original, args) => {
      const result = original.apply(seat, args);
      if (current(entry)) request();
      return result;
    });
    for (const name of ['Seat_Equipment', 'Seat_Unequipment', 'setSeatPos']) hook(entry.hooks, ui, name, (original, args) => {
      const result = original.apply(ui, args);
      if (current(entry)) safePaint(entry);
      return result;
    });
    for (const target of [ui, top]) for (const name of ['clear', 'destroy']) hook(entry.hooks, target, name, (original, args) => {
      release(entry);
      request();
      return original.apply(target, args);
    });
    safePaint(entry);
    report('接管', { seat: seat.Index, self, mode: self ? 'selection-hint' : 'actor-panel' });
    return !self || entry.hintHooks.has(ui.Ai);
  }
  function listUIs(target) {
    const list = target?.seatContainer?.seatUIs;
    return Array.from(new Set([target?.SelfSeatUi].concat(Array.isArray(list) ? list : []))).filter(ui => ui && !ui.destroyed && ui.seat);
  }
  function clearScene() {
    for (const entry of Array.from(entries.values())) release(entry);
    unhook(sceneHooks);
    counts = new WeakMap();
    scene = null;
  }
  function run(token) {
    if (!active || token !== epoch) return;
    pending = null;
    let ready = false;
    try {
      const next = readScene();
      if (scene !== next) {
        clearScene();
        scene = next;
        if (scene?.seatContainer) hook(sceneHooks, scene.seatContainer, 'InitSeatUis', (original, args) => {
          const result = original.apply(scene.seatContainer, args); request(); return result;
        });
      }
      const uis = listUIs(scene), live = new Set(uis);
      for (const entry of Array.from(entries.values())) if (!live.has(entry.ui)) release(entry);
      let bound = 0;
      for (const ui of uis) if (bind(ui)) bound++;
      ready = uis.length > 0 && bound === uis.length;
    } catch (error) {
      lastFailure = String(error?.message || error).slice(0, 240);
      if (retries === 0) report('安装失败', { error: String(error?.message || error) });
    }
    phase = ready ? 'running' : 'waiting-seats';
    if (!ready && ++retries < 40) pending = setTimeout(() => run(token), 250);
    else if (!ready) report('等待座位', { attempts: retries });
  }
  function request() {
    if (!active || pending !== null) return;
    retries = 0;
    const token = epoch;
    pending = setTimeout(() => run(token), 0);
  }
  function stop(source = 'game.end') {
    const wasActive = active;
    blockedScene = source === 'game.reset' ? null : scene || readScene();
    active = false; epoch++;
    if (pending !== null) clearTimeout(pending);
    pending = null;
    clearScene();
    phase = 'stopped'; lastSource = source;
    if (wasActive) report('停止', { source });
  }
  function start(source = 'game.start') {
    if (disposed) return;
    const wasActive = active;
    active = true; blockedScene = null; lastSource = source;
    if (!wasActive) { phase = 'starting'; report('启动', { source, scene: !!readScene() }); }
    request();
  }
  function wake(source) {
    if (disposed) return;
    const candidate = readScene();
    if (!candidate || candidate === blockedScene) return;
    start(source);
  }
  function inspect(source = 'debug-open') {
    if (!isDebugEnabled()) return;
    const target = readScene();
    report('inspect', { source, phase, active, mounted, disposed, lastSource, lastFailure, retries,
      pending: pending !== null, entryCount: entries.size,
      current: target ? { name: target.SceneName || target.constructor?.name, seats: listUIs(target).length,
        blocked: target === blockedScene, gameOver: target.Manager?.IsGameOver === true,
        container: !!target.seatContainer, rawSeatCount: target.seatContainer?.seatUIs?.length,
        selfUI: !!target.SelfSeatUi, candidates: listUIs(target).slice(0, 16).map(ui => ({
          seat: ui.seat?.Index, top: ui.otherTopManager?.constructor?.name,
          textSprite: !!ui.otherTopManager?.textSprite, nativePart: !!ui.otherTopManager?.shaCntPart,
          creator: typeof ui.otherTopManager?.createShaCntPart === 'function' })) } : null,
      entries: Array.from(entries.values()).map(entry => ({ seat: entry.seat.Index,
        self: entry.self, mode: entry.self ? 'selection-hint' : 'actor-panel', live: !!current(entry), failed: !!entry.failed,
        phase: entry.seat.RoundState, owner: turnOwner(), hintBars: entry.hintHooks.size, hintActive: entry.hints.size,
        alpha: entry.view?.shaCntPart?.alpha, visible: entry.view?.shaCntPart?.visible,
        attached: !!entry.view?.shaCntPart?.parent, x: entry.view?.shaCntPart?.x, y: entry.view?.shaCntPart?.y,
        parentVisible: entry.view?.shaCntPart?.parent?.visible,
        hooks: entry.hooks.filter(item => ['ShowShaCntPart', 'hideShaCntPart', 'updateShaCntPart', 'layout'].includes(item.name))
          .map(item => ({ name: item.name, owned: item.target[item.name] === item.wrapper })) })) });
  }
  function onDiagnose(event) {
    if (disposed || !isDebugEnabled()) return;
    if (event?.detail) event.detail.handled = true;
    try { inspect(event?.detail?.source); }
    catch (error) { report('inspect:error', { error: String(error?.message || error) }); }
  }
  function mount() {
    disposed = false;
    if (!mounted) {
      mounted = true;
      events?.addEventListener(diagnoseEvent, onDiagnose);
      phase = 'mounted'; report('已装配', { source: 'bootstrap', scene: !!readScene() });
    }
    wake('bootstrap');
  }
  return {
    mount, start, request, stop, inspect,
    onSceneReady(source = 'seat-ready') {
      if (disposed) return;
      if (active && !readScene()) stop(source);
      else wake(source);
    },
    dispose() {
      stop('Exit'); disposed = true; phase = 'disposed';
      events?.removeEventListener(diagnoseEvent, onDiagnose); mounted = false;
    },
    onMessage(name) {
      if (disposed) return;
      if (/^(?:GsCStartGameRep|GsCUpdateRoleData(?:Ex)?Ntf|PubGsC(?:UseCard|UseSpell|MoveCard)|GsCGamephaseNtf|MsgReconnectGame|SmsgGame(?:SetCharacter|PlayerDead)|MsgGameDealCharacter|SmsgGamePlayerRest)$/.test(name || '')) {
        if (active) request(); else wake('message:' + name);
      }
    },
  };
};
