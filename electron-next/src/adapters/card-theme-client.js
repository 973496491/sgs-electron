// Native card UI / Laya texture boundary. The host supplies its closure-local client.
module.exports = function createCardThemeClient({ window, getLaya, getEngine, getRegisteredUis, log = () => {} }) {
  let normalPrototype = null, enabled = false;
  const hooks = [];
  const pendingLoads = new Set();
  const observers = new Set();
  let installTimer = null, attempts = 0;
  let bridgeBootstrap = null;
  let effectBootstrap = null;
  let faceThemeBootstrap = null;
  function cardOf(ui) { return ui && (ui.Card || ui.theCard); }
  function listUis() {
    try { return getRegisteredUis().filter(ui => ui && !ui.destroyed); } catch (_) { return []; }
  }
  function resolveNormalPrototype() {
    try {
      const type = getLaya().class('NormalCardUi');
      const candidate = typeof type === 'function' ? type.prototype : type;
      if (candidate && typeof candidate.ChangeFlowerAndNumber === 'function') return candidate;
    } catch (_) {}
    for (const ui of listUis()) {
      for (let proto = Object.getPrototypeOf(ui); proto; proto = Object.getPrototypeOf(proto)) {
        if (Object.prototype.hasOwnProperty.call(proto, 'ChangeFlowerAndNumber') &&
            Object.prototype.hasOwnProperty.call(proto, 'UpdateCardFace')) return proto;
      }
    }
    return null;
  }
  function describe(ui, temporary) {
    const card = cardOf(ui);
    if (!ui || ui.destroyed || !card || !normalPrototype || !normalPrototype.isPrototypeOf(ui) ||
        ui.UpdateCardFace !== normalPrototype.UpdateCardFace || !ui.bmpFace ||
        card.IsEmpty || card.IsYiCard || ui.IsYiCard || ui.isPokerCardFace || ui.IsPokerCardFace ||
        ui.dontUpdateCard || ui.changeSkillTex || card.IsMultiSkillState ||
        (card.IsVirtualCard && !card.VirtualShowOrignColorAndNumber)) return null;
    const flower = temporary && temporary.card === card ? temporary.flower :
      (card.DisplayFlower != null ? card.DisplayFlower : card.IsModyfifyByServer ? card.FlowerOnSeat : card.CardFlower);
    const number = temporary && temporary.card === card ? temporary.number : card.CardNumber;
    const resource = String(card.ResName || '');
    return { card, key: resource.endsWith('_png') ? resource : resource + '_png', flower: Number(flower), number: Number(number) };
  }
  function specialFaceReason(ui, method, args = []) {
    const card = cardOf(ui);
    if (method === 'SwitchToPokerCardFace') return '扑克卡面';
    if (method === 'UpdateMultiSkill') return card && card.IsMultiSkillState ? '多技能状态' : null;
    if (method === 'UpdateSuiJiYingBian') return card && card.AvatarSkill ? '随机应变变牌' : null;
    if (method === 'SetChangeSkill') return args[0] ? '技能变牌标识' : null;
    if (method === 'UpdateCardFaceRes') return '指定牌面资源';
    if (method === 'UpdateCardFaceOrBackRes') return '指定正反面资源';
    return null;
  }
  function getFaceContentLayers(ui) {
    if (!ui) return [];
    // Pool/legacy-face transitions can retain these nodes after isNewCardUI becomes false.
    // A complete themed face owns the actual content nodes in either mode, never the mode flag.
    return ['bmpFace2', 'bmpNormalName', 'bmpNameBg', 'bmpName', 'bmpCardType', 'bmpSmallDesc']
      .map(key => ({ key, node: ui[key] })).filter(item => item.node && typeof item.node.visible === 'boolean');
  }
  function wrap(target, name, before, after) {
    if (!target || typeof target[name] !== 'function' || hooks.some(h => h.target === target && h.name === name)) return;
    const descriptor = Object.getOwnPropertyDescriptor(target, name), original = target[name];
    const entry = { target, name, descriptor, live: true, wrapper: null };
    function invoke(callback, ui, args) {
      if (!callback || !entry.live || !enabled) return;
      try { callback(ui, args, name); } catch (error) { log('绘制适配失败', error); }
    }
    entry.wrapper = function (...args) {
      invoke(before, this, args);
      const result = original.apply(this, args);
      invoke(after, this, args);
      return result;
    };
    Object.defineProperty(target, name, { configurable: true, writable: true,
      enumerable: descriptor ? descriptor.enumerable : false, value: entry.wrapper });
    hooks.push(entry);
  }
  function dispatch(key, ui, args, method) {
    for (const observer of [...observers]) {
      if (!observers.has(observer) || typeof observer[key] !== 'function') continue;
      try { observer[key](ui, args, method); } catch (error) {
        try { log('绘制观察者失败', error); } catch (_) {}
      }
    }
  }
  function subscribe(observer) {
    observers.add(observer);
    let live = true;
    return () => {
      if (!live) return;
      live = false; observers.delete(observer); cancelLoads(observer);
      if (!observers.size) stopHooks();
    };
  }
  function install(callbacks) {
    if (callbacks) observers.add(callbacks); // Backwards-compatible explicit subscriber.
    if (enabled && normalPrototype) return true;
    normalPrototype = resolveNormalPrototype();
    if (!normalPrototype) return false;
    enabled = true;
    callbacks = Object.fromEntries(['beforeUpdate','afterUpdate','beforeTemporary','afterTemporary',
      'beforeFace','afterFace','beforeContentUpdate','afterContentUpdate','beforeContentReset',
      'afterDraw','beforeClear','beforeSpecial','afterSpecial','afterLayout']
      .map(key => [key, (ui, args, method) => dispatch(key, ui, args, method)]));
    wrap(normalPrototype, 'UpdateCardFace', callbacks.beforeUpdate, callbacks.afterUpdate);
    wrap(normalPrototype, 'ChangeFlowerAndNumber', callbacks.beforeTemporary, callbacks.afterTemporary);
    // setCardBack installs an own SetCardFace on this prototype and keeps __SetCardFace.
    // Wrap the effective dispatch method, including that wrapper, rather than a bypassed parent method.
    wrap(normalPrototype, 'SetCardFace', callbacks.beforeFace, callbacks.afterFace);
    wrap(normalPrototype, 'updateNewCardFace', callbacks.beforeContentUpdate, callbacks.afterContentUpdate);
    wrap(normalPrototype, 'resetNewCardFace', callbacks.beforeContentReset, null);
    wrap(normalPrototype, 'SetOldCardFace', callbacks.beforeContentReset, callbacks.afterContentUpdate);
    wrap(normalPrototype, 'Draw', null, callbacks.afterDraw);
    for (const name of ['layout', 'SetActualSize']) wrap(normalPrototype, name, null, callbacks.afterLayout);
    for (const name of ['visible', 'Gray']) observeProperty(name);
    for (const name of ['clear', 'Clear', 'destroy']) wrap(normalPrototype, name, callbacks.beforeClear, null);
    for (const name of ['SwitchToPokerCardFace', 'UpdateSuiJiYingBian', 'UpdateMultiSkill', 'SetChangeSkill',
      'UpdateCardFaceRes', 'UpdateCardFaceOrBackRes'])
      wrap(normalPrototype, name, callbacks.beforeSpecial, callbacks.afterSpecial);
    return true;
  }
  function observeProperty(name) {
    if (hooks.some(hook => hook.target === normalPrototype && hook.name === name)) return;
    let descriptor, target = normalPrototype;
    while (target && !(descriptor = Object.getOwnPropertyDescriptor(target, name))) target = Object.getPrototypeOf(target);
    if (!descriptor || !descriptor.set || !descriptor.get) return;
    const own = Object.getOwnPropertyDescriptor(normalPrototype, name);
    const entry = { target: normalPrototype, name, descriptor: own, live: true, property: true, wrapper: null };
    entry.wrapper = function (value) {
      descriptor.set.call(this, value);
      if (entry.live && enabled) dispatch('afterLayout', this, [value], name);
    };
    Object.defineProperty(normalPrototype, name, { configurable: true, enumerable: descriptor.enumerable,
      get: descriptor.get, set: entry.wrapper }); hooks.push(entry);
  }
  function start() {
    if (install()) {
      if (installTimer != null) window.clearTimeout(installTimer);
      installTimer = null; attempts = 0; return true;
    }
    if (installTimer == null && observers.size && attempts < 60) {
      attempts++;
      installTimer = window.setTimeout(() => {
        installTimer = null;
        if (start()) dispatch('ready');
      }, 500);
    }
    return false;
  }
  function cancelLoads(owner) {
    for (const cancel of [...pendingLoads])
      if (cancel.owner === owner || (cancel.owner && cancel.owner.owner === owner)) cancel();
  }
  function stopHooks() {
    if (installTimer != null) window.clearTimeout(installTimer);
    installTimer = null; attempts = 0;
    enabled = false;
    for (const hook of hooks.splice(0).reverse()) {
      hook.live = false;
      if (hook.property ? Object.getOwnPropertyDescriptor(hook.target, hook.name)?.set !== hook.wrapper :
          hook.target[hook.name] !== hook.wrapper) continue;
      if (hook.descriptor) Object.defineProperty(hook.target, hook.name, hook.descriptor);
      else delete hook.target[hook.name];
    }
    normalPrototype = null;
  }
  function dispose() {
    observers.clear(); stopHooks();
    for (const cancel of [...pendingLoads]) cancel();
  }
  function bootstrapLegacyBridge() {
    if (bridgeBootstrap) return bridgeBootstrap;
    bridgeBootstrap = Promise.resolve().then(() => {
      try {
        const remote = window.electron && window.electron.remote;
        if (!remote || typeof remote.require !== 'function' || !remote.app) return false;
        const path = remote.require('path');
        const file = path.join(remote.app.getPath('userData'), 'modules/runtime/card-theme-assets.js');
        const runtime = remote.require(file);
        const result = runtime && typeof runtime.bootstrapCardThemeAssets === 'function' && runtime.bootstrapCardThemeAssets();
        if (result && result.ok) { log('旧客户端素材接口已自动接通'); return true; }
      } catch (_) {}
      log('旧客户端素材接口初始化失败，保留原生图层');
      return false;
    });
    return bridgeBootstrap;
  }
  async function readAsset(relative) {
    const api = window.daxiaochaoElectron;
    const ipc = window.electron && window.electron.ipcRenderer;
    const invoke = api && typeof api.readCardThemeAsset === 'function' ? value => api.readCardThemeAsset(value) :
      ipc && typeof ipc.invoke === 'function' ? value => ipc.invoke('read-card-theme-asset', value) : null;
    if (!invoke) return { ok: false, code: 'host-unavailable' };
    try { return await invoke(relative); }
    catch (error) {
      // A file failure or installation barrier is not a missing handler and must not trigger another registration.
      if (!/No handler registered for ['"]read-card-theme-asset['"]/.test(String(error && error.message || error))) throw error;
      if (!(await bootstrapLegacyBridge())) return { ok: false, code: 'host-unavailable' };
      return invoke(relative);
    }
  }
  function makeTexture(dataUrl, logicalSize, owner) {
    return new Promise(resolve => {
      const engine = getEngine();
      if (!engine || !engine.loader || !engine.Handler || !engine.Texture) return resolve(null);
      let finished = false;
      const timer = window.setTimeout(() => cancel(), 8000);
      const cancel = () => {
        try {
          if (![...pendingLoads].some(task => task !== cancel && task.url === dataUrl) &&
              typeof engine.loader.cancelLoadByUrl === 'function') engine.loader.cancelLoadByUrl(dataUrl);
        } finally { finish(null); }
      };
      cancel.owner = owner;
      cancel.url = dataUrl;
      pendingLoads.add(cancel);
      function finish(value) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        pendingLoads.delete(cancel);
        resolve(value);
      }
      try {
        engine.loader.load(dataUrl, engine.Handler.create(null, () => {
          if (finished) return;
          const texture = engine.loader.getRes(dataUrl);
          if (!texture || texture.destroyed) return finish(null);
          const result = engine.Texture.create(texture, 0, 0, texture.width, texture.height,
            texture.offsetX || 0, texture.offsetY || 0, texture.sourceWidth, texture.sourceHeight);
          if (logicalSize) {
          result.width = logicalSize[0];
          result.height = logicalSize[1];
          // These standalone PNGs are untrimmed 2x artwork. Keep logical trim/source metrics consistent.
          result.sourceWidth = logicalSize[0];
          result.sourceHeight = logicalSize[1];
          result.offsetX = 0;
          result.offsetY = 0;
          }
          finish(result);
        }), null, engine.Loader.IMAGE);
      } catch (_) { finish(null); }
    });
  }
  async function readEffectAsset(effectId, file) {
    const api = window.daxiaochaoElectron, ipc = window.electron && window.electron.ipcRenderer;
    const invoke = api && typeof api.readCardEffectAsset === 'function' ? () => api.readCardEffectAsset(effectId, file) :
      ipc && typeof ipc.invoke === 'function' ? () => ipc.invoke('read-card-effect-asset', effectId, file) : null;
    if (!invoke) return { ok: false, code: 'host-unavailable' };
    try { return await invoke(); }
    catch (error) {
      if (!/No handler registered for ['"]read-card-effect-asset['"]/.test(String(error && error.message || error))) throw error;
      if (!effectBootstrap) effectBootstrap = Promise.resolve().then(() => {
        try {
          const remote = window.electron && window.electron.remote;
          if (!remote || !remote.app || typeof remote.require !== 'function') return false;
          const path = remote.require('path');
          const runtime = remote.require(path.join(remote.app.getPath('userData'), 'modules/runtime/card-effect-assets.js'));
          const result = runtime.bootstrapCardEffectAssets();
          return !!(result && result.ok);
        } catch (_) { return false; }
      });
      if (!(await effectBootstrap)) return { ok: false, code: 'bootstrap-failed' };
      return invoke();
    }
  }
  async function readThemeAsset(themeId, file) {
    if (themeId === 'tarot') return readAsset(file);
    if (themeId !== 'ggbond') return { ok: false, code: 'invalid-asset' };
    const api = window.daxiaochaoElectron, ipc = window.electron && window.electron.ipcRenderer;
    const invoke = api && typeof api.readCardFaceThemeAsset === 'function' ? () => api.readCardFaceThemeAsset(themeId, file) :
      ipc && typeof ipc.invoke === 'function' ? () => ipc.invoke('read-card-face-theme-asset', themeId, file) : null;
    if (!invoke) return { ok: false, code: 'host-unavailable' };
    try { return await invoke(); }
    catch (error) {
      if (!/No handler registered for ['"]read-card-face-theme-asset['"]/.test(String(error && error.message || error))) throw error;
      if (!faceThemeBootstrap) faceThemeBootstrap = Promise.resolve().then(() => {
        try {
          const remote = window.electron && window.electron.remote;
          if (!remote || !remote.app || typeof remote.require !== 'function') return false;
          const path = remote.require('path');
          const runtime = remote.require(path.join(remote.app.getPath('userData'), 'modules/runtime/card-face-theme-assets.js'));
          const result = runtime.bootstrapCardFaceThemeAssets();
          return !!(result && result.ok);
        } catch (_) { return false; }
      });
      if (!(await faceThemeBootstrap)) return { ok: false, code: 'host-unavailable' };
      return invoke();
    }
  }
  function releaseTexture(texture, dataUrl) {
    try { if (texture && !texture.destroyed) texture.destroy(false); } catch (_) {}
    try { if (dataUrl) getEngine().loader.clearRes(dataUrl); } catch (_) {}
  }
  function describeEffectTarget(ui) {
    let scene, container;
    try { scene = getLaya().gamescene; container = scene && scene.SelfSeatUi && scene.SelfSeatUi.cardContainer; } catch (_) {}
    if (!container || !Array.isArray(container.cardUis) || !container.cardUis.includes(ui)) return null;
    const state = describe(ui);
    if (!state || state.card.IsVirtualCard || state.card.AvatarSkill || ui.bmpPokerFace && ui.bmpPokerFace.visible ||
        typeof ui.addDrawChild !== 'function' || typeof ui.removeDrawChild !== 'function') return null;
    const width = Number(ui.width || ui.bmpFace.width), height = Number(ui.height || ui.bmpFace.height);
    if (!(width > 0 && height > 0)) return null;
    return { ui, card: state.card, scene, container, width, height,
      visible: ui.visible !== false && ui.bmpFace.visible !== false && ui.bmpFace.renderVisible !== false };
  }
  function getEffectContext() {
    try {
      const scene = getLaya().gamescene, container = scene && scene.SelfSeatUi && scene.SelfSeatUi.cardContainer;
      return { scene, container, uis: container && Array.isArray(container.cardUis) ? container.cardUis : [] };
    } catch (_) { return { scene: null, container: null, uis: [] }; }
  }
  function loadEffectSheet(dataUrl, spec, owner) {
    const token = { owner }, frames = [];
    let source = null, ended = false;
    const release = () => {
      if (ended) return;
      ended = true; cancelLoads(token);
      for (const frame of frames.splice(0)) releaseTexture(frame);
      releaseTexture(source, dataUrl); source = null;
    };
    const promise = makeTexture(dataUrl, null, token).then(texture => {
      if (ended) { releaseTexture(texture); return null; }
      source = texture;
      if (!source || source.width !== spec.width || source.height !== spec.height ||
          spec.frameWidth * spec.columns !== spec.width || spec.frameHeight * spec.rows !== spec.height ||
          spec.columns * spec.rows !== spec.frameCount || spec.frameCount !== 50) { release(); return null; }
      try {
        const engine = getEngine();
        for (let row = 0; row < spec.rows; row++) for (let col = 0; col < spec.columns; col++)
          frames.push(engine.Texture.create(source, col * spec.frameWidth, row * spec.frameHeight,
            spec.frameWidth, spec.frameHeight));
        return { frames, source, release };
      } catch (_) { release(); return null; }
    });
    return { promise, cancel: release, release };
  }
  function createEffectNode(ui, texture) {
    const Constructor = ui && ui.bmpFace && ui.bmpFace.constructor;
    if (typeof Constructor !== 'function' || Constructor === Object) return null;
    let node;
    try {
      node = new Constructor(texture);
      if (!node || typeof node.draw !== 'function' || typeof node.clear !== 'function' ||
          typeof node.pos !== 'function' || typeof node.size !== 'function') {
        if (node && typeof node.clear === 'function') node.clear(); return null;
      }
      node.mouseEnabled = false; if (node.ButtonMode !== false) node.ButtonMode = false;
      return node;
    } catch (_) { return null; }
  }
  function layoutEffectNode(ui, node, spec) {
    const target = describeEffectTarget(ui);
    if (!target) return false;
    const layout = spec.layout, sx = target.width / layout.cardWidth, sy = target.height / layout.cardHeight;
    node.pos(Math.round(layout.x * sx), Math.round(layout.y * sy));
    node.size(Math.round(layout.width * sx), Math.round(layout.height * sy));
    node.Gray = !!(ui.Gray || ui.bmpFace.Gray); node.visible = target.visible;
    node.mouseEnabled = false; if (node.ButtonMode !== false) node.ButtonMode = false;
    const container = ui.isFlat ? ui.textureContainer : ui;
    const children = container && (ui.isFlat ? container.Childs : container.textureList);
    const contents = [ui.bmpFace, ...getFaceContentLayers(ui).map(item => item.node)];
    const after = contents.filter(child => child && child.visible !== false && child.endIndex >= 0)
      .sort((a, b) => b.endIndex - a.endIndex)[0] || ui.bmpFace;
    // Native range/background placeholders may precede face contents. They keep their original
    // order; anchor to the first foreground functional layer after the final visible content.
    const before = children && children.find(child => child !== node && !contents.includes(child) &&
      child.visible !== false && child.startIndex > after.endIndex);
    if (container && typeof container.orderDrawChildBetween === 'function') container.orderDrawChildBetween(node, after, before);
    // The native child list and existing graphics commands are separate; both need ordering.
    if (node.drawed && before && before.startIndex >= 0) {
      let index = before.startIndex;
      if (node.startIndex >= 0 && node.startIndex < index) index -= node.cmds ? node.cmds.length : 1;
      if (node.startIndex !== index) node.index = index;
    } else if (node.drawed && after && after.endIndex >= 0 && node.startIndex !== after.endIndex + 1) node.index = after.endIndex + 1;
    return true;
  }
  function attachEffectNode(ui, node, spec) {
    ui.addDrawChild(node);
    return layoutEffectNode(ui, node, spec);
  }
  function detachEffectNode(ui, node) {
    try { if (ui && typeof ui.removeDrawChild === 'function') ui.removeDrawChild(node); else node.clear(); }
    catch (_) { try { node.clear(); } catch (_) {} }
  }
  return { cardOf, listUis, describe, specialFaceReason, getFaceContentLayers,
    getEffectContext, describeEffectTarget, loadEffectSheet, createEffectNode, attachEffectNode, layoutEffectNode, detachEffectNode,
    readEffectAsset, readThemeAsset,
    subscribe, start, isReady: () => enabled, cancelLoads,
    install, dispose, readAsset, makeTexture, releaseTexture };
};
