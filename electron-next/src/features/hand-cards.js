// Hand-card feature: UI, preferences and owned lifecycle. No userscript globals.
module.exports = function createHandCardsModule({ window, document, storage, client, handHost,
  onStateChange = () => {}, log = () => {} }) {
  const enabledKey = "xcHandCardsEnabled";
  let enabled = true, disconnect = null;
  try { enabled = storage.getItem(enabledKey) !== "false"; } catch {}
  const setInterval = window.setInterval.bind(window), clearInterval = window.clearInterval.bind(window);
  const { CustomEvent } = window;
  let active = false, matchActive = false, generation = 0, matchGeneration = 0;
  let pluginButton = null;
  let readyListener = null;
  function scope() {
    let closed = false;
    const listeners = [];
    return {
      listen(target, type, handler, options) {
        function wrapped(...args) { if (!closed && active) return handler.apply(this, args); }
        target.addEventListener(type, wrapped, options);
        listeners.push(() => target.removeEventListener(type, wrapped, options));
      },
      dispose() { if (closed) return; closed = true; listeners.splice(0).forEach(remove => remove()); },
    };
  }
  function getHandSortContainer() { return client.getContainer(); }
  function getHandSuitSelectionContext() { return client.getSelectionContext(); }
  function reorderCard(mode) { return active && client.isEnabled() && client.sort(mode); }
  function getHandSortViewport() {
    // 与 fixed 百分比的包含块一致，排除滚动条，避免像素/比例换算时漂移。
    const viewport = document.compatMode === "BackCompat" ? document.body : document.documentElement;
    return { width: Math.max(1, viewport?.clientWidth || window.innerWidth),
      height: Math.max(1, viewport?.clientHeight || window.innerHeight) };
  }
  function ensureState() {
    if (!handSortPanelState) {
      let saved = {};
      try { saved = JSON.parse(storage.getItem("xcHandSortFloatingPanel")) || {}; } catch {}
      const { width, height } = getHandSortViewport();
      const ratio = (value, pixels, fallback, size) => Number.isFinite(value) && value >= 0 && value <= 1
        ? value : Math.max(0, Math.min(1, (Number.isFinite(pixels) ? pixels : fallback) / size));
      const savedVisibility = saved.sortVisibility && typeof saved.sortVisibility === "object" ? saved.sortVisibility : {};
      const sortVisibility = {};
      HAND_SORT_BUTTONS.forEach(([, mode]) => { sortVisibility[mode] = savedVisibility[mode] !== false; });
      handSortPanelState = {
        leftRatio: ratio(saved.leftRatio, saved.left, width - 350, width),
        topRatio: ratio(saved.topRatio, saved.top, 80, height),
        hidden: saved.visible !== true,
        suitSelection: saved.suitSelection !== false,
        autoClearSuitSelection: saved.autoClearSuitSelection === true,
        floatingSettingsButton: saved.floatingSettingsButton === true,
        orientation: saved.orientation === "vertical" ? "vertical" : "horizontal",
        sortVisibility,
        timer: null, cleanup: null, suits: [], selecting: false,
      };
    }
    return handSortPanelState;
  }
  var handSortPanelState = null;
  var handSortSettingsState = null;
  const HAND_SORT_BUTTONS = [["按花色", "CardFlower"], ["按点数", "CardNumber"], ["按颜色", "CardColor"]];
  // OL 普通牌花色：红桃1、方块2、黑桃3、梅花4；不套用扑克牌模式的编码。
  const HAND_SELECT_SUITS = [[3, "黑桃"], [1, "红桃"], [4, "梅花"], [2, "方块"]];
  function isHandSuitCard(ui) {
    return client.isHandCard(ui) && HAND_SELECT_SUITS.some(([suit]) => suit === ui.Card.FlowerOnSeat);
  }
  function selectHandCardsBySuit(inverse = false) {
    if (!active) return false;
    const state = handSortPanelState, entry = getHandSuitSelectionContext();
    if (!state || !state.suitSelection || state.selecting) return false;
    if (!entry) {
      const container = getHandSortContainer();
      logHandSortPanel("suit:skip", {
        reason: "selection-unavailable", scene: !!client.getScene(), container: !!container,
        context: !!(container?.SelectContext || container?.selectCardContext),
        choosing: container?.AreChoosingCard ?? container?.areChoosingCard ?? null,
      });
      return false;
    }
    const suits = new Set(state.suits), token = generation, match = matchGeneration;
    const cards = entry.container.cardUis.filter(isHandSuitCard).map(ui => ({ ui, card: ui.Card }));
    const matches = card => inverse !== suits.has(card.FlowerOnSeat);
    const stillCurrent = () => {
      if (!active || token !== generation || match !== matchGeneration) return false;
      const current = getHandSuitSelectionContext();
      return current && current.scene === entry.scene && current.container === entry.container &&
        current.context === entry.context && current.selector === entry.selector;
    };
    let changed = 0, stopped = false;
    state.selecting = true;
    try {
      // 先移除不属于目标花色集合的已选手牌，再补选目标；装备等其他区域不参与。
      for (const selecting of [false, true]) {
        for (const { ui, card } of cards) {
          if (!stillCurrent()) { stopped = true; break; }
          if (ui.Card !== card || !entry.container.cardUis.includes(ui) || !isHandSuitCard(ui) ||
              !ui.Activated || matches(card) !== selecting || !!card.Selected === selecting) continue;
          if (selecting && entry.selector.SelectedCount >= entry.selector.SelectCountMax) break;
          client.click(ui);
          if (!!card.Selected === selecting) changed++;
        }
        if (stopped) break;
      }
      logHandSortPanel("suit:select", { suits: [...suits], inverse, changed, stopped });
      if (!stopped && state.autoClearSuitSelection && stillCurrent()) {
        state.suits = [];
        state.suitInputs.forEach(input => { input.checked = false; });
      }
      return !stopped;
    } catch (error) {
      logHandSortPanel("suit:error", { message: String(error.message || error) });
      return false;
    } finally {
      state.selecting = false;
    }
  }
  function logHandSortPanel(event, data) {
    try { log(event, data || {}); } catch {}
  }
  function getHandSortAvailability() {
    try {
      const container = getHandSortContainer();
      const hasCards = Array.isArray(container?.cardUis) && container.cardUis.length > 0;
      // 与 initAllButtons 的 vip 分组使用同一可用条件。
      if (!client.isEnabled())
        return { ready: false, message: "整理手牌功能尚未启用" };
      return { ready: hasCards, message: hasCards ? "" : "等待自己的手牌" };
    } catch (error) {
      return { ready: false, message: "等待游戏初始化" };
    }
  }
  function saveHandSortPanelPosition() {
    const state = handSortPanelState;
    const { width, height } = getHandSortViewport();
    try {
      storage.setItem("xcHandSortFloatingPanel", JSON.stringify({
        leftRatio: state.leftRatio, topRatio: state.topRatio,
        // 保留旧版可读的像素字段；新定位只以比例为准，临时夹边不改偏好。
        left: state.leftRatio * width, top: state.topRatio * height,
        visible: !state.hidden,
        suitSelection: state.suitSelection, orientation: state.orientation,
        autoClearSuitSelection: state.autoClearSuitSelection,
        floatingSettingsButton: state.floatingSettingsButton,
        sortVisibility: { ...state.sortVisibility },
      }));
    } catch (error) {
      logHandSortPanel("position:save-error", { message: String(error.message || error) });
    }
  }
  function getHandSortPanelBounds() {
    const panel = handSortPanelState.panel;
    const { width, height } = getHandSortViewport();
    return { width, height,
      maxLeft: Math.max(0, width - panel.offsetWidth - 8),
      maxTop: Math.max(0, height - panel.offsetHeight - 8) };
  }
  function positionHandSortPanel() {
    const state = handSortPanelState;
    if (!state?.panel?.isConnected) return;
    if (state.hidden || state.panel.style.display === "none") return;
    const { width, height, maxLeft, maxTop } = getHandSortPanelBounds();
    // 缩小窗口只限制当前显示位置；放大后仍按原比例恢复。
    state.panel.style.left = Math.min(state.leftRatio * width, maxLeft) / width * 100 + "%";
    state.panel.style.top = Math.min(state.topRatio * height, maxTop) / height * 100 + "%";
  }
  function applyHandSortPanelLayout() {
    const state = handSortPanelState;
    if (!state?.body) return;
    const extended = state.suitSelection, vertical = extended && state.orientation === "vertical";
    const visibleSortButtons = state.buttons.filter(button => state.sortVisibility[button.dataset.handSortMode] !== false);
    const actions = extended ? [...visibleSortButtons, ...state.selectionButtons] : visibleSortButtons;
    const columns = extended ? Math.max(HAND_SELECT_SUITS.length, actions.length) : Math.max(1, actions.length);
    state.body.style.gridTemplateColumns = extended
      ? (vertical ? "repeat(2,1fr)" : "repeat(" + columns + ",max-content)")
      : "repeat(" + columns + ",max-content)";
    state.suitInputs.forEach((input, index) => {
      const label = input.parentElement;
      label.style.display = extended ? "inline-flex" : "none";
      label.style.gridColumn = String(vertical ? 1 : index + 1);
      label.style.gridRow = String(vertical ? index + 1 : 1);
    });
    [...state.buttons, ...state.selectionButtons].forEach(button => {
      const index = actions.indexOf(button);
      if (index < 0) { button.style.display = "none"; return; }
      button.style.display = "";
      button.style.gridColumn = String(vertical ? 2 : index + 1);
      button.style.gridRow = String(vertical ? index + 1 : extended ? 2 : 1);
      // 基础与增强模式统一 54px 下限，可见按钮与四花色列保持等宽对齐。
      button.style.minWidth = "54px";
    });
    // 独立于排序及选牌动作。基础模式始终是单行，只有增强竖排在底部加一行。
    const gear = state.floatingGear;
    if (state.floatingSettingsButton) {
      if (!gear.parentNode) state.body.appendChild(gear);
      gear.style.gridColumn = vertical ? "1 / -1" : String(actions.length ? columns + 1 : 1);
      gear.style.gridRow = vertical ? String(Math.max(HAND_SELECT_SUITS.length, actions.length) + 1)
        : extended ? "1 / span 2" : "1";
    } else gear.remove();
    positionHandSortPanel();
  }
  function cleanupSettings() {
    const settings = handSortSettingsState;
    if (!settings) return;
    settings.scope.dispose();
    closeSettings();
    settings.dialog.remove();
    handSortSettingsState = null;
  }
  function syncHandSortSettings() {
    const settings = handSortSettingsState, state = handSortPanelState;
    if (!settings?.dialog.isConnected || !state) return;
    settings.visibleToggle.checked = !state.hidden;
    settings.toggle.checked = state.suitSelection;
    settings.autoClearToggle.checked = state.autoClearSuitSelection;
    settings.floatingToggle.checked = state.floatingSettingsButton;
    settings.sortToggles.forEach(toggle => {
      toggle.checked = state.sortVisibility[toggle.dataset.handSortVisibility] !== false;
    });
    settings.radios.forEach(input => { input.checked = input.value === state.orientation; });
  }
  function getOptions() {
    ensureState();
    return { suitSelection: handSortPanelState?.suitSelection !== false,
      autoClearSuitSelection: handSortPanelState?.autoClearSuitSelection === true,
      floatingSettingsButton: handSortPanelState.floatingSettingsButton,
      orientation: handSortPanelState?.orientation || "horizontal",
      sortVisibility: { ...handSortPanelState.sortVisibility } };
  };
  function setOptions(options) {
    if (!ensureHandSortFloatingPanel()) return false;
    const state = handSortPanelState;
    if (typeof options?.suitSelection === "boolean") state.suitSelection = options.suitSelection;
    if (typeof options?.autoClearSuitSelection === "boolean") state.autoClearSuitSelection = options.autoClearSuitSelection;
    if (typeof options?.floatingSettingsButton === "boolean") state.floatingSettingsButton = options.floatingSettingsButton;
    if (options?.orientation === "horizontal" || options?.orientation === "vertical")
      state.orientation = options.orientation;
    if (options?.sortVisibility && typeof options.sortVisibility === "object") {
      HAND_SORT_BUTTONS.forEach(([, mode]) => {
        if (typeof options.sortVisibility[mode] === "boolean")
          state.sortVisibility[mode] = options.sortVisibility[mode];
      });
    }
    applyHandSortPanelLayout();
    syncHandSortSettings();
    saveHandSortPanelPosition();
    logHandSortPanel("panel:options", { suitSelection: state.suitSelection, orientation: state.orientation,
      autoClearSuitSelection: state.autoClearSuitSelection, sortVisibility: { ...state.sortVisibility } });
    return true;
  };
  function syncSettingsButtons() {
    const open = !!handSortSettingsState?.dialog.open;
    for (const button of [pluginButton, handSortPanelState?.floatingGear])
      button?.setAttribute("aria-expanded", String(open));
    if (!open && handSortSettingsState) handSortSettingsState.anchor = null;
  }
  function configureSettingsButton(button) {
    button.type = "button";
    button.setAttribute("aria-label", "打开整理手牌设置");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", "xcHandSortSettingsDialog");
    button.setAttribute("aria-expanded", String(!!handSortSettingsState?.dialog.open));
  }
  function removePluginButton(button) {
    if (!button || pluginButton !== button) return;
    if (handSortSettingsState?.anchor === button) closeSettings();
    button.onclick = null;
    button.remove();
    pluginButton = null;
  }
  function mountControls(container) {
    removePluginButton(pluginButton);
    const button = document.createElement("button");
    configureSettingsButton(button);
    button.id = "xcHandSortPluginSettingsButton";
    button.textContent = "打开设置";
    button.onclick = event => {
      event.stopPropagation();
      if (pluginButton === button && button.isConnected) openSettings(button);
    };
    pluginButton = button;
    container.appendChild(button);
    return () => removePluginButton(button);
  }
  function closeSettings() {
    const dialog = handSortSettingsState?.dialog;
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else { dialog.removeAttribute("open"); dialog.style.display = "none"; }
    syncSettingsButtons();
  };
  function positionHandSortSettings() {
    const dialog = handSortSettingsState?.dialog;
    if (!active || !dialog?.open) return;
    const trigger = handSortSettingsState.anchor;
    let rect = trigger?.isConnected ? trigger.getBoundingClientRect() : null;
    if (!rect?.width || !rect.height) rect = handSortPanelState?.panel?.getBoundingClientRect();
    const width = dialog.offsetWidth, height = dialog.offsetHeight, gap = 8;
    const maxLeft = Math.max(gap, window.innerWidth - width - gap);
    const maxTop = Math.max(gap, window.innerHeight - height - gap);
    let left = (window.innerWidth - width) / 2, top = (window.innerHeight - height) / 2;
    if (rect?.width && rect.height) {
      left = rect.left;
      top = rect.bottom + gap;
      if (top > maxTop) top = rect.top - height - gap;
    }
    dialog.style.left = Math.max(gap, Math.min(left, maxLeft)) + "px";
    dialog.style.top = Math.max(gap, Math.min(top, maxTop)) + "px";
  }
  function openSettings(anchor = null) {
    if (!ensureHandSortFloatingPanel()) return null;
    if (!handSortSettingsState?.dialog.isConnected) {
      cleanupSettings();
      const settingsScope = scope();
      const dialog = document.createElement("dialog");
      dialog.id = "xcHandSortSettingsDialog";
      dialog.setAttribute("aria-labelledby", "xcHandSortSettingsTitle");
      dialog.style.cssText = "position:fixed;inset:auto;margin:0;transform:none;width:360px;max-width:calc(100vw - 32px);max-height:calc(100vh - 16px);overflow-y:auto;padding:0;box-sizing:border-box;background:#28241f;color:#f2de9c;border:1px solid #8c7954;border-radius:10px;font:13px/1.5 Arial,sans-serif;box-shadow:0 10px 32px #0008";
      const style = document.createElement("style");
      style.textContent = "#xcHandSortSettingsDialog::backdrop{background:#0007}#xcHandSortSettingsDialog .switch{position:relative;display:inline-block;width:56px;height:26px;flex:0 0 56px}#xcHandSortSettingsDialog .switch input{opacity:0;width:0;height:0}#xcHandSortSettingsDialog .slider{position:absolute;inset:0;border:1px solid #f2de9c;border-radius:34px;background:#23201d;cursor:pointer}#xcHandSortSettingsDialog .slider:before{position:absolute;content:'';height:20px;width:20px;left:2px;bottom:2px;background:#f2de9c;border-radius:50%}#xcHandSortSettingsDialog input:checked+.slider{background:#ff7b54}#xcHandSortSettingsDialog input:checked+.slider:before{transform:translateX(30px)}#xcHandSortSettingsDialog .status{position:absolute;top:50%;left:5px;transform:translateY(-50%);color:#555;pointer-events:none}#xcHandSortSettingsDialog input+.slider+.status:before{content:'关'}#xcHandSortSettingsDialog input:checked+.slider+.status:before{content:'开'}#xcHandSortSettingsDialog input:focus-visible+.slider{outline:2px solid #fff;outline-offset:2px}";
      dialog.appendChild(style);
      const header = document.createElement("div");
      header.className = "dialog-header";
      header.style.cssText = "display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #f2de9c4d";
      const title = document.createElement("h3");
      title.id = "xcHandSortSettingsTitle";
      title.textContent = "整理手牌设置";
      title.style.cssText = "font-size:14px;margin:0";
      const close = document.createElement("button");
      close.type = "button";
      close.className = "dialog-close-btn";
      close.setAttribute("aria-label", "关闭整理手牌设置");
      close.textContent = "×";
      close.style.cssText = "width:24px;height:24px;padding:0;background:none;border:0;color:inherit;font-size:20px;cursor:pointer";
      settingsScope.listen(close, "click", closeSettings);
      header.append(title, close);
      dialog.appendChild(header);
      const content = document.createElement("div");
      content.className = "dialog-content";
      content.style.cssText = "display:grid;gap:18px;padding:18px 16px";
      const makeSwitchRow = (captionText, inputId) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:16px";
        const caption = document.createElement("label");
        caption.htmlFor = inputId;
        caption.textContent = captionText;
        caption.style.cursor = "pointer";
        const toggleLabel = document.createElement("label");
        toggleLabel.className = "switch";
        const input = document.createElement("input");
        input.id = inputId;
        input.type = "checkbox";
        const slider = document.createElement("span"), status = document.createElement("span");
        slider.className = "slider"; status.className = "status";
        toggleLabel.append(input, slider, status);
        row.append(caption, toggleLabel);
        return { row, input };
      };
      const visibility = makeSwitchRow("显示整理手牌浮层", "xcHandSortVisibleToggle");
      const visibleToggle = visibility.input;
      content.appendChild(visibility.row);
      settingsScope.listen(visibleToggle, "change", () => setVisible(visibleToggle.checked));
      const sortToggles = HAND_SORT_BUTTONS.map(([text, mode]) => {
        const control = makeSwitchRow("显示" + text, "xcHandSort" + mode + "VisibilityToggle");
        control.input.dataset.handSortVisibility = mode;
        content.appendChild(control.row);
        settingsScope.listen(control.input, "change", () => {
          setOptions({ sortVisibility: { [mode]: control.input.checked } });
        });
        return control.input;
      });
      const firstControl = makeSwitchRow("·打开花色选中·", "xcHandSuitSelectionToggle");
      const first = firstControl.row, toggle = firstControl.input;
      content.appendChild(first);
      settingsScope.listen(toggle, "change", () => setOptions({ suitSelection: toggle.checked }));
      const autoClearControl = makeSwitchRow("选牌后自动取消反选", "xcHandAutoClearSuitSelectionToggle");
      const autoClearRow = autoClearControl.row, autoClearToggle = autoClearControl.input;
      content.appendChild(autoClearRow);
      settingsScope.listen(autoClearToggle, "change", () => setOptions({ autoClearSuitSelection: autoClearToggle.checked }));
      const floating = makeSwitchRow("打开浮层设置按钮", "xcHandFloatingSettingsToggle");
      const floatingToggle = floating.input;
      content.appendChild(floating.row);
      settingsScope.listen(floatingToggle, "change", () => setOptions({ floatingSettingsButton: floatingToggle.checked }));
      const second = document.createElement("fieldset");
      second.style.cssText = "display:flex;align-items:center;gap:14px;border:0;padding:0;margin:0;min-width:0";
      const heading = document.createElement("span");
      heading.id = "xcHandSortOrientationTitle";
      heading.textContent = "切换面板UI样式";
      second.setAttribute("aria-labelledby", heading.id);
      second.appendChild(heading);
      const radios = [["水平", "horizontal"], ["垂直", "vertical"]].map(([text, value]) => {
        const label = document.createElement("label");
        label.style.cssText = "display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap";
        const input = document.createElement("input");
        input.type = "radio"; input.name = "xcHandSortOrientation"; input.value = value;
        input.style.cssText = "margin:0;accent-color:#e4c779";
        label.append(input, document.createTextNode(text));
        second.appendChild(label);
        settingsScope.listen(input, "change", () => {
          if (input.checked) setOptions({ orientation: value });
        });
        return input;
      });
      content.appendChild(second);
      dialog.appendChild(content);
      settingsScope.listen(dialog, "click", event => {
        if (event.target === dialog) closeSettings();
      });
      for (const name of ["pointerdown", "mousedown", "click", "keydown", "keyup"])
        settingsScope.listen(dialog, name, event => event.stopPropagation());
      settingsScope.listen(dialog, "close", syncSettingsButtons);
      settingsScope.listen(window, "resize", positionHandSortSettings);
      settingsScope.listen(window, "scroll", positionHandSortSettings, true);
      document.body.appendChild(dialog);
      handSortSettingsState = { dialog, visibleToggle, toggle, autoClearToggle, floatingToggle, sortToggles, radios, scope: settingsScope };
    }
    handSortSettingsState.anchor = anchor;
    syncHandSortSettings();
    const dialog = handSortSettingsState.dialog;
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else { dialog.setAttribute("open", ""); dialog.style.display = "block"; }
    }
    syncSettingsButtons();
    positionHandSortSettings();
    return dialog;
  };
  function refreshHandSortPanel() {
    if (!active) return null;
    const state = handSortPanelState;
    if (!state?.panel?.isConnected) return ensureHandSortFloatingPanel();
    state.panel.style.display = !state.hidden && matchActive && client.getScene() ? "block" : "none";
    if (state.panel.style.display !== "none") positionHandSortPanel();
    const availability = getHandSortAvailability();
    state.buttons.forEach((button) => {
      button.disabled = !availability.ready;
      button.title = availability.message;
      button.style.opacity = availability.ready ? "1" : "0.45";
      button.style.cursor = availability.ready ? "pointer" : "not-allowed";
    });
    const selection = getHandSuitSelectionContext();
    const selectable = !!selection && selection.container.cardUis.some(ui => isHandSuitCard(ui) && ui.Activated);
    for (const input of state.suitInputs) {
      input.checked = state.suits.includes(Number(input.value));
      // 勾选是用户的筛选输入，不能因当前没轮到选牌或类解析缺失而禁止点击。
      input.disabled = false;
      input.parentElement.style.opacity = "1";
      input.parentElement.title = "设置花色后，点击右侧全选或反选执行";
    }
    for (const button of state.selectionButtons) {
      button.title = selectable
        ? (button.dataset.handSelectAction === "inverse" ? "选择所勾花色以外的手牌" : "选择所勾花色的手牌")
        : "当前不能选牌；可先勾选花色，进入选牌状态后点击执行";
    }
  }
  function updateHandSortPanelVisibility() {
    const state = handSortPanelState;
    state.panel.style.display = "none";
    if (state.timer !== null) clearInterval(state.timer);
    state.timer = null;
    if (!state.hidden) {
      refreshHandSortPanel();
      const timer = setInterval(() => {
        if (state === handSortPanelState && state.timer === timer) refreshHandSortPanel();
      }, 800);
      state.timer = timer;
    }
    positionHandSortPanel();
  }
  function ensureHandSortFloatingPanel() {
    if (!active || !document.body) return null;
    if (handSortPanelState?.panel?.isConnected) return handSortPanelState.panel;
    ensureState();
    const state = handSortPanelState;
    if (state.cleanup) state.cleanup();
    const panelScope = scope();
    let cleaned = false;
    const panel = document.createElement("section");
    panel.id = "xcHandSortPanel";
    panel.setAttribute("aria-label", "整理手牌");
    panel.style.cssText = "position:fixed;width:max-content;max-width:calc(100vw - 16px);box-sizing:border-box;z-index:2147483647;background:#1f1f2e;color:#eee;font:13px/1.5 Arial,sans-serif;border:1px solid #4a4a6a;border-radius:6px;box-shadow:0 6px 24px #0006;user-select:none;pointer-events:auto";
    panel.style.cursor = "move";
    panel.style.touchAction = "none";
    function makeButton(text, parent) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.style.cssText = "box-sizing:border-box;width:100%;min-width:0;height:28.8px;padding:0;cursor:pointer;background:#3a3a4f;color:#eee;border:1px solid #777;border-radius:3.6px;font:11.88px/1.5 Arial,sans-serif";
      parent.appendChild(button);
      return button;
    }
    const body = document.createElement("div");
    // 增强模式共用五列，按钮宽度由上方花色标签的自然宽度决定。
    body.style.cssText = "padding:5px;display:grid;grid-template-columns:repeat(5,max-content);gap:8px";
    const actions = document.createElement("div");
    actions.style.display = "contents";
    body.appendChild(actions);
    const buttons = HAND_SORT_BUTTONS.map(([text, mode]) => {
      const button = makeButton(text, actions);
      button.dataset.handSortMode = mode;
      panelScope.listen(button, "click", () => {
        const available = getHandSortAvailability();
        if (!available.ready) return refreshHandSortPanel();
        try {
          const ok = reorderCard(mode);
          refreshHandSortPanel();
          if (!ok) button.title = "手牌数据尚未就绪，请稍后重试";
          logHandSortPanel(ok ? "sort:done" : "sort:skip", { mode });
        } catch (error) {
          button.title = "整理失败，请查看调试面板";
          logHandSortPanel("sort:error", { mode, message: String(error.message || error) });
        }
      });
      return button;
    });
    function makeCheckbox(text, parent, suit) {
      const label = document.createElement("label");
      label.style.cssText = "box-sizing:border-box;display:inline-flex;width:max-content;align-items:center;gap:4.5px;min-height:28.8px;padding:3.6px 5.4px;white-space:nowrap;cursor:pointer;font:11.88px/1.5 Arial,sans-serif;border:1px solid #4a4a6a;border-radius:3.6px;background:#272737";
      if (suit === 1 || suit === 2) label.style.color = "#ff9b9b";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.style.cssText = "margin:0;width:12.96px;height:12.96px;flex:0 0 12.96px;accent-color:#d8b66a;cursor:pointer";
      input.setAttribute("aria-label", text);
      input.dataset.handSelectSuit = String(suit);
      input.value = String(suit);
      label.append(input, document.createTextNode(text));
      parent.appendChild(label);
      panelScope.listen(input, "change", () => {
        // 花色只保存筛选条件，不触发原生选牌；空闲时同样可设置。
        state.suits = state.suitInputs.filter(node => node.checked).map(node => Number(node.value));
      });
      return input;
    }
    const suitRow = document.createElement("div");
    suitRow.dataset.handSelectRow = "1";
    suitRow.style.display = "contents";
    body.insertBefore(suitRow, actions);
    const suitInputs = HAND_SELECT_SUITS.map(([suit, text]) => makeCheckbox(text, suitRow, suit));
    const selectionButtons = [["全选", false], ["反选", true]].map(([text, inverse]) => {
      const button = makeButton(text, actions);
      button.dataset.handSelectAction = inverse ? "inverse" : "all";
      panelScope.listen(button, "click", () => {
        selectHandCardsBySuit(inverse);
        refreshHandSortPanel();
      });
      return button;
    });
    const floatingGear = makeButton("", body);
    configureSettingsButton(floatingGear);
    floatingGear.id = "xcHandSortFloatingSettingsButton";
    floatingGear.title = "整理手牌设置";
    floatingGear.style.cssText += ";display:grid;place-items:center;place-self:center;width:29px;color:#f2de9c";
    floatingGear.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m9 2-.5 3-2 1.2-2.8-1.1-3 5.2L3 12l-2.3 1.7 3 5.2 2.8-1.1 2 1.2.5 3h6l.5-3 2-1.2 2.8 1.1 3-5.2L21 12l2.3-1.7-3-5.2-2.8 1.1-2-1.2L15 2z"/><circle cx="12" cy="12" r="3.1"/></svg>';
    panelScope.listen(floatingGear, "click", () => {
      if (state.floatingSettingsButton && floatingGear.isConnected) openSettings(floatingGear);
    });
    panel.appendChild(body);
    state.cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      panelScope.dispose();
      if (state.timer !== null) clearInterval(state.timer);
      state.timer = null;
      cleanupSettings();
      panel.remove();
    };
    document.body.appendChild(panel);
    Object.assign(state, { panel, body, buttons, suitInputs, selectionButtons, floatingGear });
    applyHandSortPanelLayout();
    refreshHandSortPanel();
    // 仅空白区域拖动；按钮、勾选框及其文字不启动拖拽。
    let drag = null;
    panelScope.listen(panel, "pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button,input,label")) return;
      const rect = panel.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
      panel.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    panelScope.listen(panel, "pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const { width, height, maxLeft, maxTop } = getHandSortPanelBounds();
      state.leftRatio = Math.max(0, Math.min(event.clientX - drag.x, maxLeft)) / width;
      state.topRatio = Math.max(0, Math.min(event.clientY - drag.y, maxTop)) / height;
      positionHandSortPanel();
    });
    function finishDrag() {
      if (!drag) return;
      drag = null;
      saveHandSortPanelPosition();
    }
    panelScope.listen(panel, "pointerup", finishDrag);
    panelScope.listen(panel, "pointercancel", finishDrag);
    panelScope.listen(panel, "lostpointercapture", finishDrag);
    for (const name of ["pointerdown", "mousedown", "click", "dblclick", "keydown", "keyup"])
      panelScope.listen(panel, name, (event) => event.stopPropagation());
    panelScope.listen(window, "resize", positionHandSortPanel);
    updateHandSortPanelVisibility();
    logHandSortPanel("panel:ready");
    return panel;
  }
  function setVisible(visible) {
    if (!ensureHandSortFloatingPanel()) return false;
    handSortPanelState.hidden = !visible;
    syncHandSortSettings();
    updateHandSortPanelVisibility();
    saveHandSortPanelPosition();
    window.dispatchEvent(new CustomEvent("xc-hand-sort-panel-visibility"));
    logHandSortPanel("panel:toggle", { visible: !handSortPanelState.hidden });
    return !handSortPanelState.hidden;
  };
  function isVisible() {
    return active && !!handSortPanelState && !handSortPanelState.hidden;
  };
  // 对局状态与用户显示偏好分开；结束后仍保留开关，下一局自动恢复。
  function setMatchActive(value) {
    if (!active) return;
    if (matchActive !== !!value) matchGeneration++;
    matchActive = !!value;
    if (handSortPanelState?.panel?.isConnected) refreshHandSortPanel();
  }
  function mount() {
    if (!active) return null;
    const panel = ensureHandSortFloatingPanel();
    if (panel) refreshHandSortPanel();
    return panel;
  }
  function activate() {
    active = true;
    const token = ++generation;
    handHost.replay(api);
    if (document.body) mount();
    else {
      readyListener = () => {
        if (!active || token !== generation) return;
        readyListener = null;
        try { mount(); } catch (error) {
          deactivate();
          logHandSortPanel("mount:error", { message: String(error) });
          onStateChange();
        }
      };
      document.addEventListener("DOMContentLoaded", readyListener, { once: true });
    }
  }
  function deactivate() {
    active = false; matchActive = false; generation++;
    removePluginButton(pluginButton);
    if (readyListener) document.removeEventListener("DOMContentLoaded", readyListener);
    readyListener = null;
    handSortPanelState?.cleanup?.();
    cleanupSettings();
    handSortPanelState = null;
  }
  function start() {
    if (!disconnect) {
      if (!["getScene", "getContainer", "isEnabled", "getSelectionContext", "sort", "click", "isHandCard"]
          .every(key => typeof client?.[key] === "function") ||
          typeof handHost?.connect !== "function" || typeof handHost?.replay !== "function")
        throw Error("整理手牌需要更新核心，缺少客户端或面板接口");
      disconnect = handHost.connect(api);
    }
    if (!enabled) return;
    if (active) { mount(); return; }
    activate();
    onStateChange();
  }
  function setEnabled(value) {
    if (!disconnect) return false;
    const next = !!value;
    if (enabled === next) return true;
    let saved = true;
    try { storage.setItem(enabledKey, String(next)); }
    catch (error) {
      logHandSortPanel("enabled:save-error", { message: String(error) });
      if (next) return false;
      saved = false;
    }
    enabled = next;
    if (enabled) activate();
    else deactivate();
    onStateChange();
    return saved;
  }
  function dispose() {
    if (!disconnect) return;
    const release = disconnect;
    disconnect = null;
    try { deactivate(); } finally { release(); }
  }
  const api = Object.freeze({
    start, mount, mountControls, dispose,
    // Older P05 hosts can still offer the retired common-settings row during replay.
    attachMainPanel: () => false, requestMainPanel: () => false,
    setEnabled, isEnabled: () => !!disconnect && enabled,
    status: () => !disconnect || !enabled ? "disabled" : active ? "running" : "unavailable",
    sort: reorderCard, selectBySuit: selectHandCardsBySuit,
    setVisible, isVisible, setMatchActive, getOptions, setOptions, openSettings, closeSettings,
  });
  return api;
};
