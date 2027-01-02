module.exports = function createOtherSeatSkin({ window, otherStorage, getContext, lookup, manager, extension, log = () => {}, notify = () => {} }) {
  let enabled = false, timer = null, nameFollow = false;
  let targets = [], pending = null, picker = null;
  let blocked = "", lastState = "";
  const warned = new Set();
  const tokens = new WeakSet();
  function warn(key, message) {
    if (warned.has(key)) return;
    warned.add(key);
    log(message);
  }
  function cancelPending() {
    if (!pending) return;
    const { token, timer } = pending;
    pending = null;
    window.clearTimeout(timer);
    const win = read(() => lookup("WindowManager")?.GetWindowData?.("ChangeSkinWindow"));
    if (win?.isShowWait && win.args?.[1] === token) {
      win.isShowWait = false;
      win.args = [];
    }
  }
  function closePicker() {
    const previous = picker;
    picker = null;
    if (previous) read(() => previous.close());
  }
  function claim(token, gid) {
    if (!tokens.has(token)) return undefined;
    if (pending?.token !== token) return null;
    const job = pending;
    cancelPending();
    return job.target.id === Number(gid) && job.valid() ? job : null;
  }
  function bindPicker(job, close) {
    picker = { job, close };
    return () => { if (picker?.job === job) picker = null; };
  }
  function openOther(owner, target) {
    const exact = current(target);
    if (!exact || otherSeatSkinOwner(exact) !== owner || !canUseOtherSeatSkin(owner, exact)) return false;
    const dispatcher = lookup("GameEventDispatcher");
    if (!dispatcher) return false;
    cancelPending();
    closePicker();
    const token = {};
    tokens.add(token);
    const job = pending = { token, target: exact, valid: () => {
      const t = current(exact);
      return !!t && otherSeatSkinOwner(t) === owner && canUseOtherSeatSkin(owner, t);
    }};
    job.timer = window.setTimeout(() => { if (pending === job) cancelPending(); }, 8000);
    const args = ["ChangeSkinWindow", exact.id, token];
    log("请求打开他人选肤窗口 " + exact.name + " gid=" + exact.id + " key=" + exact.key);
    try {
      if (dispatcher.ShowWindowAfterCloseOther) dispatcher.ShowWindowAfterCloseOther(args[0], null, exact.id, token);
      else if (dispatcher.ShowWindow) dispatcher.ShowWindow(...args);
      else if (dispatcher.event) dispatcher.event("OPEN_WINDOW", { WindowName: args[0], Data: args.slice(1) });
      else { cancelPending(); return false; }
      return true;
    } catch (error) {
      cancelPending();
      log("开窗失败 " + error.message);
      return false;
    }
  }
  const owners = new Map();
  function reset() {
    for (const job of recalls.values()) job.controller?.abort();
    recalls.clear();
    targets = [];
    extension?.syncOtherOl?.([]);
    updateVoices();
    warned.clear(); lastState = "";
    for (const [, record] of nameOverrides) restoreName(record);
    nameOverrides.clear();
    cancelPending();
    closePicker();
    for (const choice of choices.values()) read(() => retire(choice));
    for (const entry of owners.values()) read(() => entry.dispose());
    owners.clear();
  }
  function patch(object, name, factory) {
    const before = Object.getOwnPropertyDescriptor(object, name), original = object[name];
    let live = true;
    const handler = factory(original);
    function wrapper(...args) {
      return Reflect.apply(live ? handler : original, this, args);
    }
    try { Object.defineProperty(object, name, { configurable: true, writable: true, value: wrapper }); }
    catch (_) { return () => {}; }
    return () => {
      live = false;
      if (object[name] !== wrapper) return;
      if (before) Object.defineProperty(object, name, before);
      else delete object[name];
    };
  }
  function read(probe) { try { return probe(); } catch (_) { return undefined; } }
  function seatAvatar(ui, deputy) {
    return deputy ? ui.seatAvatarFu ?? ui.fuSeatUI?.seatAvatar : ui.seatAvatar;
  }
  function matches(a, b) {
    return !!a && !!b && a.scene === b.scene && a.account === b.account && a.self === b.self &&
      a.key === b.key && a.ui === b.ui && a.seat === b.seat && a.client === b.client &&
      a.general === b.general && a.id === b.id && a.avatar === b.avatar && a.deputy === b.deputy;
  }
  function occupied(t) {
    const { scene, ui, seat, general, deputy, avatar } = t;
    return !scene.destroyed && !ui.destroyed && !seat.destroyed && !avatar.destroyed &&
      (ui.Seat ?? ui.seat) === seat && seat.PlayerInfo?.ClientId === t.client &&
      (deputy ? seat.General2 : seat.General) === general && Number(deputy ? seat.General2Id : seat.GeneralId) === t.id &&
      seatAvatar(ui, deputy) === avatar && avatar.generalCard === general;
  }
  function collect() {
    if (!enabled) return (blocked = "未开启", []);
    const ctx = getContext(), scene = ctx?.scene, self = ctx?.selfSeat;
    const game = lookup("GameContext"), list = scene?.seatContainer?.seatUIs;
    const fail = reason => (blocked = reason, []);
    if (!scene || scene.destroyed) return fail("场景无效");
    if (!self || self.destroyed || self.IsSelf === false) return fail("本人座位无效");
    if (ctx.matchActive === false) return fail("非对局中");
    if (scene.Manager?.IsGameOver) return fail("牌局结束");
    if (!Array.isArray(list)) return fail("座位列表不可用");
    if ((scene.SceneName || scene.sceneName || scene.name) === "PokerTableGameScene") return fail("牌桌场景");
    if (scene.IsViewer || scene.IsReplay || scene.replayBar || scene.SelfSeatUi?.viewer ||
        game?.IsViewer || game?.IsMatchOB || game?.IsViewerOrReplay?.()) return fail("观战或回放");
    const result = [], seen = new Set();
    for (const ui of list) {
      const seat = ui?.Seat ?? ui?.seat;
      if (!seat || ui.destroyed || ui === scene.SelfSeatUi || seat === self || seat.IsSelf ||
          seat.destroyed || seat.IsFull === false || seat.IsNameless || !Number.isInteger(seat.Index) ||
          seat.Index === self.Index || seen.has(seat.Index)) continue;
      seen.add(seat.Index);
      for (const deputy of [false,true]) {
        if (seat.IsFaceUp?.(Number(deputy)) !== true) continue;
        const general = deputy ? seat.General2 : seat.General, id = Number(deputy ? seat.General2Id : seat.GeneralId);
        const avatar = seatAvatar(ui, deputy);
        if (!general || general.IsShibing || !Number.isSafeInteger(id) || id <= 0 || id === 65535 ||
            !avatar || avatar.destroyed || avatar.generalCard !== general || typeof avatar.SetSkin !== "function") continue;
        result.push({ key: seat.Index + ":" + Number(deputy), account: ctx.account ?? ctx.selfClientID,
          client: seat.PlayerInfo?.ClientId, scene, self, seat, ui, avatar, general, deputy, id,
          name: general.CardName || general.Name || general.GeneralName || String(id) });
      }
    }
    blocked = result.length ? "" : "无其他亮将座位";
    return result;
  }
  function validOl(t) {
    return !choices.get(t.key)?.portrait && !!current(t);
  }
  function current(target) {
    return read(() => collect().find(item => matches(target, item)));
  }
  function sync() {
    targets = read(collect) || [];
    for (const choice of choices.values()) {
      if (drawing.has(choice.target.avatar)) continue;
      const t = targets.find(t => matches(t, choice.target));
      if (!t) { retire(choice); continue; }
      if (choice.portrait) {
        if (!choice.portrait.refresh()) retire(choice);
        continue;
      }
      const base = nativeSkin(t), rendered = Number(t.avatar.skinItemID);
      if (base.id !== choice.base.id || (rendered !== choice.skin.id && rendered !== base.id)) {
        retire(choice);
        continue;
      }
      if (rendered !== choice.skin.id && !draw(t, choice.skin)) retire(choice);
    }
    syncRemembered();
    extension?.syncOtherOl?.(targets.filter(t=>!choices.get(t.key)?.portrait && !drawing.has(t.avatar)),validOl);
    if (pending && !pending.valid()) cancelPending();
    if (picker && !picker.job.valid()) closePicker();
    const laya = window.Laya || window.laya, desired = new Set();
    if (laya?.stage) for (const target of targets) {
      const owner = otherSeatSkinOwner(target);
      if (owner && !owner.destroyed && ["onSKinClick","OnSomeTextureOver","OnSomeTextureOut","addDrawChild"]
          .every(name => typeof owner[name] === "function")) desired.add(owner);
    }
    for (const [owner, entry] of owners) {
      if (desired.has(owner) && entry.stage === laya.stage) continue;
      owners.delete(owner);
      read(() => entry.dispose());
    }
    for (const owner of desired) {
      try {
        if (!owners.has(owner)) {
          const seats = () => targets.filter(target => otherSeatSkinOwner(target) === owner).map(target => ({target}));
          owners.set(owner, attachOtherSeatSkin(owner, laya, seats, openOther));
          log("挂接悬停管理器 座位=" + (owner.seat?.Index ?? "未知"));
        }
        owners.get(owner).update();
      } catch (error) { log("挂接或刷新失败 " + error.message); }
    }
    updateVoices();
    applyNames();
    const stateKey = (blocked ? "阻塞:" + blocked : "目标:" + targets.map(t =>
      t.key + "/" + t.id + "/" + t.name).join(",")) + "|悬停:" + owners.size;
    if (stateKey !== lastState) {
      lastState = stateKey;
      log(blocked ? "未收集到他人座位 " + blocked :
        "目标 " + targets.length + " 个 " + targets.map(t => t.name + "(" + t.id + ")").join("、") +
        "，悬停管理器 " + owners.size + " 个");
    }
  }
  function refresh() {
    if (!enabled) return;
    try { sync(); } catch (error) { log("更新失败 " + error.message); }
  }
  function setNameFollow(value) {
    if (nameFollow === value) return;
    nameFollow = value;
    if (!value) { for (const [, record] of nameOverrides) restoreName(record); nameOverrides.clear(); }
    refresh();
  }
  function configure(value) {
    if (enabled === value) return;
    enabled = value;
    log(value ? "功能开启" : "功能关闭");
    warned.clear(); lastState = "";
    if (enabled) {
      refresh();
      timer = window.setInterval(refresh, 300);
    } else {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      reset();
      lastState = "";
    }
  }
  /* Adapted from sgs-ol-toolbox/src/plugins/skins/other-seat-skin.js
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
  function otherSeatSkinOwner(target) {
    return (target.deputy && target.ui.fuSeatUI?.topManager) || target.ui.otherTopManager;
  }

  function canUseOtherSeatSkin(owner, target) {
    return owner?.seat === target.seat && !owner.destroyed && owner.visible !== false &&
      owner.canChangeSkin !== false && !owner.activated && !target.ui.activated && !target.ui.Activated &&
      !target.ui.fuSeatUI?.activated && target.avatar.visible !== false;
  }

  function originalHover(owner) {
    let hover;
    for (let candidate = owner; candidate; candidate = Object.getPrototypeOf(candidate)) {
      const method = Object.getOwnPropertyDescriptor(candidate, 'OnSomeTextureOver')?.value;
      if (typeof method === 'function') hover = method;
    }
    return hover;
  }

  function removeButton(owner, button) {
    if (button.destroyed) return;
    if (button.ToolTip) button.ToolTip = '';
    if (typeof owner.removeDrawChild === 'function') owner.removeDrawChild(button, true);
    else button.destroy?.(true);
  }

  function createNativeButton(owner, target, nativeHover) {
    const skinManager = manager();
    if (typeof skinManager?.HaveOnlineByGeneralId !== 'function') {
      warn("manager:" + target.key, "原生皮肤管理器不可用");
      return;
    }
    if (typeof nativeHover !== 'function') {
      warn("hover:" + target.key, "原生悬停方法不可用");
      return;
    }
    const { seat, isZhu, skinBtn } = owner;
    const hadSkinBtn = Object.prototype.hasOwnProperty.call(owner, 'skinBtn');
    const view = Object.create(seat, {
      IsSelf: { value: true },
      GetStateValue: { value: key => seat.GetStateValue?.(key) ?? 0 },
    });
    // Els allocates qjt through its own textures and draw layer. Only its
    // synchronous hover call sees this view. The shared seat model is untouched.
    const off = patch(skinManager, 'HaveOnlineByGeneralId', original => function (id, ...args) {
      if (this === skinManager && owner.seat === view) return true;
      return Reflect.apply(original, this, [id, ...args]);
    });
    let button;
    try {
      owner.seat = view;
      owner.isZhu = !target.deputy;
      owner.skinBtn = null;
      nativeHover.call(owner, null);
      button = owner.skinBtn;
      if (!button) warn("button:" + target.key + ":" + owner.isZhu,
        "原生悬停未生成按钮 座位=" + target.key + " 主将=" + !!owner.isZhu +
        " 已有按钮=" + !!skinBtn + " 激活=" + !!owner.activated + " 可换肤=" + owner.canChangeSkin);
      return button;
    } finally {
      const abandoned = !button && owner.skinBtn !== skinBtn && owner.skinBtn;
      owner.seat = seat;
      owner.isZhu = isZhu;
      if (hadSkinBtn) owner.skinBtn = skinBtn;
      else delete owner.skinBtn;
      off();
      if (abandoned) removeButton(owner, abandoned);
    }
  }

  function fitGear(owner, gear, limit) {
    // Flat textures are drawn at width * renderScaleX and height * renderScaleY.
    const texture = gear.texture;
    const aspect = texture?.width > 0 && texture.height > 0 ? texture.width / texture.height : 1;
    const sx = Math.abs(gear.renderScaleX || owner.renderScaleX || 1);
    const sy = Math.abs(gear.renderScaleY || owner.renderScaleY || 1);
    const ratio = aspect * sy / sx;
    const w = limit * Math.min(1, ratio), h = limit / Math.max(1, ratio);
    if (gear.width !== w || gear.height !== h) gear.size(w,h);
  }

  function position(owner, target, { button, gear, nativeX, nativeY }) {
    const shared = owner === target.ui.otherTopManager &&
      target.ui.seatAvatarFu && !target.ui.fuSeatUI?.topManager;
    const width = Number(owner.overMask?.width || owner.width || 154);
    const height = Number(owner.overMask?.height || owner.height || 154);
    const left = shared && target.deputy ? width / 2 : 0;
    const right = shared && !target.deputy ? width / 2 : width;
    const w = Math.max(button.width, gear?.width || 0);
    const h = button.height + (gear ? gear.height + 3 : 0);
    if (!(w > 0 && h > 0 && right - left >= w && height >= h)) return false;
    // Keep the native anchor independent of the name and info controls.
    const x = shared && !target.deputy ? right-w-5 : nativeX;
    const column = Math.max(left,Math.min(x,right-w));
    button.x = column + (w-button.width)/2;
    button.y = Math.max(0,Math.min(nativeY,height-h));
    if (gear) {
      gear.x = column + (w-gear.width)/2;
      gear.y = button.y + button.height + 3;
    }
    return true;
  }

  function attachOtherSeatSkin(owner, laya, seats, open) {
    const click = laya.Event?.CLICK ?? 'click', stage = laya.stage;
    const nativeHover = originalHover(owner);
    const actions = new Map();
    // The native draw layer already tracks the hovered texture when the switch is enabled.
    let stock, hovered = owner.render?.lastRolloverTexute?.parentContainer === owner;
    function dropGear(action) {
      const {gear,edit} = action;
      if (!gear) return;
      action.gear = action.edit = null;
      if (stage.focus === gear) stage.focus = null;
      if (owner.render?.lastRolloverTexute === gear) owner.render.lastRolloverTexute = owner.overMask || null;
      if (gear.destroyed) return;
      gear.off(click,owner,edit);
      gear.visible=false;
      removeButton(owner,gear);
    }
    function syncGear(action) {
      const {target,button} = action;
      if (action.gear?.destroyed) dropGear(action);
      if (!action.gear) {
        // Use the same flat draw/hit layer as the adjacent native skin button.
        const gear = new button.constructor();
        if (!gear.InitSkin) return;
        // Keep a single atlas frame for hover and press as well as idle.
        gear.InitSkin('top_setting_normal','top_setting_normal','top_setting_normal');
        gear.changeState?.(); // Resolve the normal texture before the first layout.
        gear.name = 'xcOtherSeatGear';
        gear.ToolTip = '本地皮肤设置 · '+target.name;
        action.edit = event => {
          event?.stopPropagation?.();
          if (action.gear!==gear || !gear.visible || !current(target) ||
              otherSeatSkinOwner(target)!==owner || !canUseOtherSeatSkin(owner,target)) return;
          const choice = choices.get(target.key);
          if (choice?.portrait && matches(choice.target,target)) choice.portrait.open();
          else if (!extension?.openOtherOl?.(target,validOl)) notify("当前武将皮肤尚未就绪");
        };
        gear.on(click,owner,action.edit);
        owner.addDrawChild(gear);
        action.gear=gear;
      }
    }
    function release(deputy) {
      const action = actions.get(deputy);
      if (!action) return;
      actions.delete(deputy);
      dropGear(action);
      const { button, choose } = action;
      if (stage.focus === button) stage.focus = null;
      const { render, overMask } = owner;
      if (render?.lastRolloverTexute === button) {
        // Keep the native exit event attached to the portrait after removing the hovered button.
        render.lastRolloverTexute = overMask?.parentContainer === owner ? overMask : null;
        if (!render.lastRolloverTexute) hovered = false;
      }
      button.off(click, owner, choose);
      button.visible = false;
      removeButton(owner, button);
    }
    function hide(restoreStock = true) {
      for (const deputy of actions.keys()) release(deputy);
      if (stock && owner.skinBtn === stock && !stock.destroyed) stock.visible = restoreStock;
      stock = null;
    }
    function update() {
      if (!hovered) return;
      const allTargets = seats();
      const targets = allTargets.filter(({ target }) => canUseOtherSeatSkin(owner, target));
      if (!targets.length) {
        warn("notarget:" + (owner.seat?.Index ?? "?"), "悬停但无可用目标 座位=" + (owner.seat?.Index ?? "?") +
          " 候选=" + allTargets.length + allTargets.map(({ target }) => " " + target.key +
          "(seat=" + (owner.seat === target.seat) + ",vis=" + (owner.visible !== false) +
          ",change=" + (owner.canChangeSkin !== false) + ",act=" + [!!owner.activated, !!target.ui.activated,
          !!target.ui.Activated, !!target.ui.fuSeatUI?.activated].join("/") +
          ",avatar=" + (target.avatar.visible !== false) + ")").join(""));
      }
      for (const [deputy, action] of actions) {
        if (!targets.some(({ target }) => target.deputy === deputy && matches(target, action.target))) release(deputy);
      }
      for (const { target } of targets) {
        let action = actions.get(target.deputy);
        if (!action) {
          let button;
          try { button = createNativeButton(owner, target, nativeHover); }
          catch (error) { log("创建原生按钮异常 座位=" + target.key + " " + error.message); }
          if (!button) continue;
          button.off(click, owner, owner.onSKinClick);
          button.name = target.deputy ? 'sgs-other-deputy-skin' : 'sgs-other-main-skin';
          button.ToolTip = '更换' + (target.deputy ? '副将' : '主将') + '皮肤 · ' + target.name;
          const choose = event => {
            if (!button.visible || !canUseOtherSeatSkin(owner, target)) return;
            log("点击换肤按钮 " + target.name + " gid=" + target.id + " key=" + target.key);
            if (open(owner, target)) event?.stopPropagation?.();
          };
          button.on(click, owner, choose);
          action = { button, target, choose, stage, nativeX: button.x ?? 90, nativeY: button.y ?? 27, paint: focused => {
            if (focused) button.onBtnRollOver?.();
            else button.onBtnRollOut?.();
          } };
          actions.set(target.deputy, action);
        }
        try { syncGear(action); } catch (error) { warn('gear:'+target.key,'设置按钮创建失败 '+error.message); }
        const gear = action.gear;
        if (gear) fitGear(owner,gear,24);
        let shown = position(owner, target, action);
        if (gear) {
          if (!shown) {
            fitGear(owner,gear,18);
            shown = position(owner,target,action);
          }
          gear.visible = shown;
          if (!shown) {
            if (stage.focus === gear) stage.focus = null;
            warn("column:"+target.key,"竖排空间不足 座位="+target.key);
            shown = position(owner,target,{...action,gear:null});
          }
        }
        action.button.visible = shown;
        if (!shown) warn("pos:" + target.key, "按钮定位失败 座位=" + target.key + " " + target.name +
          " 原生位置=" + action.nativeX + "," + action.nativeY + " 区域=" +
          (owner.overMask?.width || owner.width) + "x" + (owner.overMask?.height || owner.height));
        if (!action.button.visible && stage.focus === action.button) stage.focus = null;
      }
      if (stock && ![...actions.values()].some(action => action.button.visible)) {
        stock.visible = !owner.activated;
        stock = null;
      }
      if (owner.skinBtn?.visible && [...actions.values()].some(action => action.button.visible)) {
        stock = owner.skinBtn;
        stock.visible = false;
      }
    }
    const offOver = patch(owner, 'OnSomeTextureOver', original => function (...args) {
      const result = Reflect.apply(original, this, args);
      if (this === owner) { hovered = true; update(); }
      return result;
    });
    const offOut = patch(owner, 'OnSomeTextureOut', original => function (...args) {
      if (this === owner) {
        // OL dispatches the old flat texture's OUT before the new texture's OVER.
        // Do not destroy the next hit target while moving within this seat.
        const hit = read(() => owner.render?.getTextureByPosition?.(stage.mouseX,stage.mouseY));
        const inside = hit && (hit.parentContainer === owner ||
          [...actions.values()].some(a => hit === a.gear || hit === a.button));
        if (!inside) { hovered = false; hide(); }
      }
      return Reflect.apply(original, this, args);
    });
    const offTextOver = typeof owner.OnTextSpriteOver === 'function'
      ? patch(owner, 'OnTextSpriteOver', original => function (...args) {
          const result = Reflect.apply(original, this, args);
          if (this === owner && hovered) update();
          return result;
        })
      : () => {};
    // The stock seat setter runs synchronously when a card starts selecting targets.
    const activated = Object.getOwnPropertyDescriptor(owner, 'Activated');
    let inherited = activated;
    for (let proto = Object.getPrototypeOf(owner); proto && !inherited; proto = Object.getPrototypeOf(proto)) {
      inherited = Object.getOwnPropertyDescriptor(proto, 'Activated');
    }
    let setActivated;
    if (inherited?.set && (!activated || activated.configurable)) {
      setActivated = function (value) {
        inherited.set.call(this, value);
        if (this === owner && value) hide(false);
      };
      read(() => Object.defineProperty(owner, 'Activated', { ...inherited, configurable: true, set: setActivated }));
    }
    return { stage, actions, update, dispose() {
      hide(); offTextOver(); offOut(); offOver();
      if (setActivated && Object.getOwnPropertyDescriptor(owner, 'Activated')?.set === setActivated) {
        if (activated) Object.defineProperty(owner, 'Activated', activated);
        else delete owner.Activated;
      }
    } };
  }

  const choices = new Map(), drawing = new WeakSet(), loads = new WeakMap();
  // Preferences belong to the client and exact OL general. Each visible slot
  // takes its own snapshot once, so editing one copy never redraws another.
  const recalls = new Map();
  const preferenceKey = t => "xcOtherSeatSkin.v1:" + t.id;
  function remember(t, value) {
    try {
      if (value) (otherStorage || window.localStorage).setItem(preferenceKey(t), JSON.stringify(value));
      else (otherStorage || window.localStorage).removeItem(preferenceKey(t));
    } catch (error) {
      log("保存他人皮肤失败 gid=" + t.id + " " + error.message);
      notify(value ? "皮肤已应用，但未能保存到本机" : "已恢复当前头像，但未能清除本机记忆");
    }
  }
  function stopRecall(t) {
    recalls.get(t.key)?.controller?.abort();
    recalls.set(t.key, {target:t});
  }
  function syncRemembered() {
    for (const [key, job] of recalls) {
      if (targets.some(t => matches(t, job.target))) continue;
      recalls.delete(key);
      job.controller?.abort();
    }
    for (const t of targets) {
      if (drawing.has(t.avatar)) continue;
      let job = recalls.get(t.key);
      try {
        if (!job) {
          job = {target:t};
          recalls.set(t.key,job);
          if (choices.has(t.key)) continue;
          const raw = (otherStorage || window.localStorage)?.getItem(preferenceKey(t));
          if (raw) job.pref = JSON.parse(raw);
        }
        const pref = job.pref;
        if (!pref || job.controller) continue;
        if (pref.type === "ol") {
          job.pref = null;
          const {id, dynamic} = pref;
          if (!Number.isSafeInteger(id) || id < 0 || typeof dynamic !== "boolean") throw Error("OL 皮肤记录无效");
          // Family membership survives the end of a sale. Keep the preference dormant.
          const row = id ? manager()?.GetGeneralSkinBySkinID?.(id) : null;
          if (row?.IsInComposeTime === false && row.IsInPresaleTime === false) continue;
          if (id && !extension?.skinSource?.(t.id,id) &&
              !manager()?.GetOnlineSKinList?.(t.id,false,false)?.some(row => Number(row.skinID) === id))
            throw Error("当前武将已无该 OL 皮肤");
          if (current(t)) applyNative(t,id,dynamic);
        } else {
          if (!["ten","mobile"].includes(pref.type) || typeof pref.key !== "string" || !pref.key ||
              typeof pref.label !== "string" || !pref.label) {
            job.pref = null;
            throw Error("跨端皮肤记录无效");
          }
          const clip = t.avatar.scrollRect;
          if (!((clip?.width || t.avatar.width) > 0 && (clip?.height || t.avatar.height) > 0)) continue;
          const revision = extension?.seatSourceRevision?.() ?? "ready";
          if (!revision || job.revision === revision) continue;
          job.revision = revision;
          job.controller = new window.AbortController();
          recallPortrait(job,pref);
        }
      } catch (error) { warn("recall:"+t.key+":"+t.id,"恢复他人皮肤失败 gid="+t.id+" "+error.message); }
    }
  }
  async function recallPortrait(job,pref) {
    const {target:t,controller:{signal}} = job;
    const field = pref.type === "mobile" ? "__xcMobileEntry" : "__xcTenYearEntry";
    const valid = () => recalls.get(t.key) === job && !signal.aborted && !!current(t);
    try {
      const source = await extension.seatSource(t.id,{[field]:pref.key,__xcVoicePage:pref.label},signal);
      if (valid() && await showPortrait(t,source,signal,valid)) job.pref = null;
    } catch (error) {
      if (valid()) log("恢复他人立绘失败 gid="+t.id+" "+pref.key+" "+error.message);
    } finally { job.controller = null; }
  }
  const nameOverrides = new Map();
  const plainName = value => String(value || "").replace(/<[^>]*>/g, "").trim();
  function nameNode(target) {
    const ui = target.ui, country = ui?.CountryUI ?? ui?.countryUI;
    const node = target.deputy ? country?.generalFuNameTxt : country?.generalNameTxt;
    return node && !node.destroyed && node.style ? node : null;
  }
  function displayName(target) {
    const choice = choices.get(target.key);
    let src = null;
    if (choice && matches(choice.target, target)) {
      if (choice.portrait) {
        const row = choice.row, family = extension?.familyOf?.(target.id) || "";
        const pair = row?.[8]?.find(item => item[0] === family) || row?.[8]?.[0];
        src = { label: pair?.[1] || extension?.label?.(target.id), family };
      } else src = extension?.skinSource?.(target.id, choice.skin.id);
    } else {
      const skinID = Number(target.deputy ? target.seat.Skin2ID : target.seat.SkinID);
      src = extension?.skinSource?.(target.id, skinID);
    }
    if (!src?.label || !src.family || /[<>&]/.test(src.label)) return "";
    const prefix = src.label.endsWith(src.family) ? src.label.slice(0, -src.family.length) : "";
    return prefix ? prefix + src.family : src.label;
  }
  function restoreName(record) {
    if (!record || record.node.destroyed || !record.node.style) return;
    if (record.node.GeneralName !== record.original) {
      record.node.GeneralName = record.original;
      try { record.node.layout?.(); } catch (_) {}
    }
  }
  function applyNames() {
    for (const key of [...nameOverrides.keys()]) {
      const record = nameOverrides.get(key);
      const target = targets.find(item => item.key === key);
      if (!target || !nameFollow || nameNode(target) !== record.node) {
        restoreName(record); nameOverrides.delete(key); continue;
      }
      const desired = displayName(target);
      if (desired && plainName(desired) !== plainName(record.original)) {
        if (record.node.GeneralName !== desired) { record.node.GeneralName = desired; try { record.node.layout?.(); } catch (_) {} }
      } else { restoreName(record); nameOverrides.delete(key); }
    }
    if (!nameFollow) return;
    for (const target of targets) {
      if (nameOverrides.has(target.key)) continue;
      const node = nameNode(target);
      if (!node) continue;
      const desired = displayName(target);
      if (!desired || plainName(desired) === plainName(node.Txt ?? node.GeneralName)) continue;
      nameOverrides.set(target.key, { node, target, original: node.GeneralName ?? node.Txt });
      node.GeneralName = desired;
      try { node.layout?.(); } catch (_) {}
      warn("name:" + target.key, "名字跟随 座位=" + target.key + " " + target.name + " -> " + desired);
    }
  }
  function nativeSkin({general}) {
    return { id: Number(general.SkinId ?? general.SkinItemId) || 0,
      form: Number(general.DySkinType) || 1, dynamic: !!general.IsDynamic };
  }
  function draw(target, skin) {
    const { avatar, general, ui } = target;
    if (!occupied(target) || drawing.has(avatar)) return false;
    const display = Object.create(general, {
      IsDynamic: { value: skin.dynamic },
      JueXingState: { value: skin.form, writable: true }
    });
    const ticket = {};
    loads.set(avatar, ticket);
    const original = avatar.loadSkinComplete;
    const before = Object.getOwnPropertyDescriptor(avatar, "loadSkinComplete");
    function complete(...args) {
      if (loads.get(avatar) !== ticket || (avatar.generalCard !== display && !occupied(target)) ||
          Number(avatar.skinItemID) !== skin.id) return;
      return original.apply(this, args);
    }
    drawing.add(avatar);
    try {
      // The OL loader captures the completion function synchronously, including on a cache hit.
      if (typeof original === "function" && (!before || before.configurable))
        Object.defineProperty(avatar, "loadSkinComplete", { value:complete, writable:true, configurable:true });
      avatar.generalCard = display;
      avatar.SetSkin(skin.id, ui.seatX ?? avatar.x, "", 0, skin.form, false, false);
      return avatar.generalCard === display && Number(avatar.skinItemID) === skin.id;
    } catch (error) {
      log("头像绘制失败 " + error.message);
      return false;
    } finally {
      drawing.delete(avatar);
      if (avatar.loadSkinComplete === complete) {
        if (before) Object.defineProperty(avatar, "loadSkinComplete", before);
        else delete avatar.loadSkinComplete;
      }
      if (avatar.generalCard === display) avatar.generalCard = general;
    }
  }
  function retire(choice) {
    const {target, skin} = choice;
    if (choices.get(target.key) !== choice) return;
    choices.delete(target.key);
    choice.form?.abort();
    if (choice.portrait) { choice.portrait.dispose(); return; }
    loads.delete(target.avatar);
    if (occupied(target) && Number(target.avatar.skinItemID) === skin.id)
      draw(target, nativeSkin(target));
  }
  function restore(target) {
    const live = current(target);
    if (!live) return false;
    stopRecall(live);
    remember(live,null);
    const choice = choices.get(live.key);
    if (choice && matches(choice.target, live)) retire(choice);
    updateVoices();
    return true;
  }
  function choose(target, item) {
    const t = current(target);
    if (!t || !item || item.destroyed || item.skinData?.__xcTenYearEntry || item.skinData?.__xcMobileEntry) return false;
    const id = Number(item.SkinID);
    if (!Number.isSafeInteger(id) || id < 0) return false;
    stopRecall(t);
    const dynamic = !!item.DynamicState;
    if (!applyNative(t,id,dynamic)) return false;
    remember(t,{type:"ol",id,dynamic});
    return true;
  }
  function applyNative(t,id,dynamic) {
    const base = nativeSkin(t), previous = choices.get(t.key);
    const skin = { id, form: base.id === id ? base.form : 1, dynamic };
    if (!draw(t, skin)) {
      if (current(t)) draw(t, previous?.skin && matches(previous.target, t) ? previous.skin : base);
      notify("该头像暂时无法换肤，已保留原选择");
      return false;
    }
    previous?.form?.abort();
    previous?.portrait?.dispose();
    choices.set(t.key, {target:t, base, skin});
    updateVoices();
    return true;
  }

  function selectedRow(target) {
    const choice = choices.get(target.key);
    return matches(choice?.target, target) ? choice.row || null : null;
  }
  async function chooseExternal(target, data, signal, valid) {
    if (!valid() || !current(target)) return false;
    stopRecall(target);
    choices.get(target.key)?.form?.abort();
    try {
      const source = await extension.seatSource(target.id, data, signal);
      if (!valid()) return false;
      if (!await showPortrait(target, source, signal, valid) || !valid()) return false;
      remember(target,{type:source.row[10] ? "mobile" : "ten",key:String(source.row[0]),label:source.label});
      return true;
    } catch (error) {
      if (valid()) {
        log("选择失败 " + error.message);
        notify("皮肤加载失败，已保留原选择");
      }
      return false;
    }
  }

  function loadImage(url, signal) {
    return new Promise((resolve, reject) => {
      const image = new window.Image();
      const abort = () => finish(false);
      const timer = window.setTimeout(abort, 15000);
      function finish(ok) {
        signal.removeEventListener("abort", abort);
        window.clearTimeout(timer);
        image.onload = image.onerror = null;
        if (ok && image.naturalWidth > 0 && image.naturalHeight > 0 &&
            Math.max(image.naturalWidth, image.naturalHeight) <= 8192) resolve(image);
        else { image.src = ""; reject(Error("图片加载失败或尺寸无效")); }
      }
      if (signal.aborted) return abort();
      signal.addEventListener("abort", abort, { once:true });
      image.onload = () => finish(true);
      image.onerror = abort;
      if (/^https?:/i.test(url)) image.crossOrigin = "anonymous";
      image.src = url;
    });
  }
  const nativeLayers = ["skinTex","skinBigSps","spineSkeleon","skeleton","skeletonBg","skeletonTop","tempStaticSkin"];
  function createPortrait(t, image, row, live, change) {
    const Laya = window.Laya || window.laya, avatar = t.avatar;
    const layer = new Laya.Sprite(), art = new Laya.Sprite(), hidden = new Map();
    const w = image.naturalWidth, h = image.naturalHeight;
    let texture, bitmap, motion, disposed = false, bounds = "", drawn = "";
    function layout() {
      const clip = avatar.scrollRect;
      const width = clip?.width || avatar.width, height = clip?.height || avatar.height;
      if (!(width > 0 && height > 0)) throw Error("未取得头像尺寸");
      const x = clip?.x || 0, y = clip?.y || 0, key = [x,y,width,height].join("/");
      if (bounds === key) return false;
      bounds = key;
      layer.pos(x,y);
      layer.size(width,height);
      layer.scrollRect = new Laya.Rectangle(0,0,width,height);
      return true;
    }
    function paint() {
      const {width,height} = layer;
      const d = motion?.display;
      const key = bounds + '/' + (d?.static ?? 100);
      if (drawn !== key) {
        const scale = Math.max(width/w,height/h)*(d?.static ?? 100)/100;
        art.graphics.clear();
        art.graphics.drawTexture(texture,(width-w*scale)/2,(height-h*scale)*(row?.[10] && h*scale>height ? 0.16 : 0.5),w*scale,h*scale);
        drawn=key;
      }
      art.rotation=d?.staticRotation || 0;
      art.pivotX=width/2;
      art.pivotY=height/2;
      art.pos(art.pivotX+(d?.staticX || 0),art.pivotY+(d?.staticY || 0));
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      read(() => motion?.stop());
      for (const [node,visible] of hidden) if (!node.destroyed && node.visible === false) node.visible = visible;
      hidden.clear();
      if (!layer.destroyed) layer.destroy(true);
      texture?.destroy();
      if (bitmap && !bitmap.destroyed) bitmap.destroy();
    }
    function refresh() {
      if (disposed || layer.destroyed || layer.parent !== avatar) return false;
      try {
        for (const node of hidden.keys()) if (node.destroyed) hidden.delete(node);
        for (const key of nativeLayers) {
          const node = avatar[key];
          if (!node || node.destroyed) continue;
          if (!hidden.has(node) || node.visible !== false) hidden.set(node, node.visible);
          node.visible = false;
        }
        const resized = layout();
        motion?.update(resized);
        paint();
        return true;
      } catch (error) {
        log("立绘刷新失败 " + error.message);
        return false;
      }
    }
    try {
      bitmap = new Laya.Texture2D(w, h);
      bitmap.loadImageSource(image, true);
      texture = new Laya.Texture(bitmap);
      layer.name = "xcOtherSeatPortrait";
      layer.seat = t.seat;
      layer.mouseEnabled = art.mouseEnabled = false;
      layer.skinTex = art;
      layer.addChild(art);
      layout();
      if (row) motion = extension.seatMotion(layer, t, row, live, change);
      avatar.addChild(layer);
      return { refresh, dispose, open:()=>motion?.open(paint) };
    } catch (error) { dispose(); throw error; }
  }
  async function showPortrait(target, source, signal, valid) {
    const image = await loadImage(source.url, signal);
    const t = current(target);
    if (!t || signal.aborted || !valid()) return false;
    const choice = { target:t, row:source.row, label:source.label };
    const live = () => choices.get(t.key) === choice && !!current(t);
    async function change(editor,key,manual) {
      if (!live()) return false;
      choice.form?.abort();
      const job = choice.form = new window.AbortController();
      const valid = () => !job.signal.aborted && live();
      try {
        const next = await extension.seatSource(t.id,{__xcMobileEntry:key,__xcVoicePage:choice.label},job.signal);
        if (!valid() || !next.row[10] || next.row[10].root!==choice.row[10].root) return false;
        if (!await showPortrait(t,next,job.signal,valid)) return false;
        if (manual && current(t) && choices.get(t.key)?.row===next.row)
          remember(t,{type:"mobile",key:String(next.row[0]),label:next.label});
        return true;
      } catch(error) { if (valid()) log("形态切换失败 "+error.message); return false; }
    }
    choice.portrait = createPortrait(t, image, source.row, live, change);
    const previous = choices.get(t.key);
    if (previous) retire(previous);
    choices.set(t.key, choice);
    if (!choice.portrait.refresh()) {
      retire(choice);
      updateVoices();
      throw Error("无法挂载立绘");
    }
    updateVoices();
    return true;
  }

  // Publish only successfully applied choices. The private choices map remains owned here.
  let voices;
  function voiceSource(target) {
    const choice = choices.get(target.key);
    if (!choice || !matches(target, choice.target)) return null;
    if (!choice.portrait) {
      if (nativeSkin(target).id!==choice.base.id || Number(target.avatar.skinItemID)!==choice.skin.id) return null;
      return {ol:true,id:choice.skin.id,form:choice.skin.form};
    }
    return extension.seatVoiceSource(target.id, choice.row, choice.label);
  }
  function updateVoices() {
    if (!voices) return;
    try { voices.refresh(targets); }
    catch (error) { warn("voice", "他人配音刷新失败 " + error.message); }
  }
  function connectVoices(controller) {
    voices = controller;
    controller.connect({matches, current, voiceSource});
    updateVoices();
  }
  return { connectVoices, configure, setNameFollow, reset, refresh, claim, bindPicker, choose, restore, chooseExternal, selectedRow };
};
