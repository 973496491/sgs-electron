// Top system marquee blocking: controller, preference, settings UI and owned lifecycle.
// Native game dependencies and shared DOM helpers are provided by the userscript host.
module.exports = function createTopMarqueeModule({ window, document, getLaya, getTimer, storage, log = () => {} }) {
  const setTimeout = window.setTimeout.bind(window), clearTimeout = window.clearTimeout.bind(window);
  const { CustomEvent } = window;
  let active = false, generation = 0, controllerEpoch = 0, buttonEpoch = 0, mainHost = null;
  function lookup(name) {
    const client = getLaya();
    return client && typeof client.class === "function" ? client.class(name, true) : null;
  }
  const TOP_MARQUEE_STORAGE_KEY = "xcTopMarqueeBlocked";
  const topMarqueeState = {
    enabled: false,
    layer: null,
    hooks: [],
    retryTimer: null,
  };
  try {
    topMarqueeState.enabled = storage.getItem(TOP_MARQUEE_STORAGE_KEY) === "true";
  } catch (_) {}

  function logTopMarqueeBlock(event, error) {
    try { log(event, error); } catch (_) {}
  }

  function getTopMarqueeManager() {
    return lookup("ChatSysNewsManager");
  }

  function finishBlockedTopMarquee(message) {
    const manager = getTopMarqueeManager();
    // 重叠显示的上一条不能结束已经开始的下一条。
    if (!manager || !message || manager.nowPlayeNoticeId !== message.ID) return;
    if (typeof manager.OnTimeOut === "function")
      getTimer().clear(manager, manager.OnTimeOut);
    if (typeof manager.OnNoticPlayEnd === "function") manager.OnNoticPlayEnd();
  }

  function clearOldTopMarqueeQueue() {
    const chat = lookup("ChatManager");
    const queue = chat && chat.BannerSystemNoticeList;
    if (Array.isArray(queue)) queue.length = 0;
  }

  function clearVisibleTopMarquees(layer) {
    if (!layer) return;
    const entries = [];
    if (layer.marqueeUIList && typeof layer.marqueeUIList.forEach === "function")
      layer.marqueeUIList.forEach((id, ui) => { if (ui) entries.push([id, ui]); });
    for (const [id, ui] of entries) {
      if (ui.posId != null && ui.posId !== 0) continue;
      const isNew = ui.isNew;
      getTimer().clearAll(ui);
      if (typeof layer.HideMarquee === "function") layer.HideMarquee(id);
      else {
        if (typeof ui.destroy === "function" && !ui.destroyed) ui.destroy();
        layer.marqueeUIList.del(id);
      }
      if (isNew) finishBlockedTopMarquee({ ID: id });
    }
    if (layer.marqueeUI && typeof layer.RemoveMarquee === "function") {
      getTimer().clearAll(layer.marqueeUI);
      layer.RemoveMarquee();
    }
    clearOldTopMarqueeQueue();
  }

  function installTopMarqueeBlocker(attempt = 0) {
    if (!active) return false;
    try {
      const layer = lookup("PromptLayer");
      const manager = getTopMarqueeManager();
      // 兼容当前页面曾安装的旧空函数；只恢复已知空实现，不覆盖其它挂钩。
      if (manager && typeof manager.__AddNotice === "function" &&
          typeof manager.AddNotice === "function" &&
          /^function\s*\([^)]*\)\s*\{\s*\}$/.test(Function.prototype.toString.call(manager.AddNotice))) {
        Object.defineProperty(manager, "AddNotice", {
          value: manager.__AddNotice, writable: true, configurable: true,
        });
        delete manager.__AddNotice;
      }
      if (layer && !layer.destroyed && typeof layer.ShowMarquee === "function" &&
          manager && typeof manager.OnNoticPlayEnd === "function") {
        cancelControllerRetry();
        topMarqueeState.layer = layer;
        // 原生事件可能保存旧入口引用，挂共同的动态调用方法；原型挂钩覆盖新实例。
        let target = layer;
        while (!Object.prototype.hasOwnProperty.call(target, "ShowMarquee"))
          target = Object.getPrototypeOf(target);
        const installed = topMarqueeState.hooks.find((hook) => hook.target === target);
        if (installed) {
          // A later wrapper may still call ours. Reuse that layer without wrapping it again.
          installed.enabled = true;
          if (target.ShowMarquee === installed.descriptor.value)
            Object.defineProperty(target, "ShowMarquee", { ...installed.descriptor, value: installed.wrapper });
        } else {
          const descriptor = Object.getOwnPropertyDescriptor(target, "ShowMarquee");
          const original = target.ShowMarquee;
          const hook = { target, descriptor, wrapper: null, enabled: true };
          const wrapper = function (message, isNew = false) {
            if (!active || !hook.enabled || !topMarqueeState.enabled)
              return original.apply(this, arguments);
            topMarqueeState.layer = this;
            if (isNew) finishBlockedTopMarquee(message);
            else clearOldTopMarqueeQueue();
          };
          Object.defineProperty(target, "ShowMarquee", { ...descriptor, value: wrapper });
          hook.wrapper = wrapper;
          topMarqueeState.hooks.push(hook);
          logTopMarqueeBlock("install");
        }
        if (topMarqueeState.enabled) clearVisibleTopMarquees(layer);
        return true;
      }
    } catch (error) {
      if (attempt === 0) logTopMarqueeBlock("install:error", error);
    }
    if (attempt < 60 && topMarqueeState.retryTimer === null) {
      const token = generation, epoch = controllerEpoch;
      const timer = setTimeout(() => {
        if (!active || token !== generation || epoch !== controllerEpoch || topMarqueeState.retryTimer !== timer) return;
        topMarqueeState.retryTimer = null;
        installTopMarqueeBlocker(attempt + 1);
      }, 500);
      topMarqueeState.retryTimer = timer;
    }
    return false;
  }

  function setTopMarqueeBlocked(enabled) {
    if (!active) return false;
    topMarqueeState.enabled = !!enabled;
    try {
      storage.setItem(TOP_MARQUEE_STORAGE_KEY, String(topMarqueeState.enabled));
    } catch (error) { logTopMarqueeBlock("save:error", error); }
    if (installTopMarqueeBlocker()) {
      const manager = getTopMarqueeManager();
      if (typeof manager.playNotice === "function") {
        getTimer().clear(manager, manager.playNotice);
        manager.playNotice();
      }
    }
    window.dispatchEvent(new CustomEvent("xc-top-marquee-change"));
    logTopMarqueeBlock(topMarqueeState.enabled ? "toggle:on" : "toggle:off");
    return topMarqueeState.enabled;
  }

  function cancelControllerRetry() {
    controllerEpoch++;
    if (topMarqueeState.retryTimer !== null) clearTimeout(topMarqueeState.retryTimer);
    topMarqueeState.retryTimer = null;
  }
  function cleanupTopMarqueeBlocker() {
    cancelControllerRetry();
    topMarqueeState.hooks = topMarqueeState.hooks.filter(hook => {
      hook.enabled = false;
      if (hook.target.ShowMarquee !== hook.wrapper) return true;
      Object.defineProperty(hook.target, "ShowMarquee", hook.descriptor);
      return false;
    });
    topMarqueeState.layer = null;
  }

  let button = null, topMarqueeButtonTimer = null;

  function cleanupTopMarqueeButton() {
    buttonEpoch++;
    if (topMarqueeButtonTimer !== null) clearTimeout(topMarqueeButtonTimer);
    topMarqueeButtonTimer = null;
    button?.cleanup();
    button = null;
  }

  function installTopMarqueeButton(attempt = 0) {
    if (!active || !mainHost) return false;
    const template = mainHost.getTemplate();
    if (!template) {
      if (button) cleanupTopMarqueeButton();
      if (attempt < 240 && topMarqueeButtonTimer === null) {
        const token = generation, epoch = buttonEpoch;
        const timer = setTimeout(() => {
          if (!active || token !== generation || epoch !== buttonEpoch || topMarqueeButtonTimer !== timer) return;
          topMarqueeButtonTimer = null;
          installTopMarqueeButton(attempt + 1);
        }, 250);
        topMarqueeButtonTimer = timer;
      }
      return false;
    }
    if (button?.template === template && button.row.isConnected) {
      button.sync();
      return true;
    }
    cleanupTopMarqueeButton();
    const row = template.content.firstElementChild.cloneNode(true);
    const input = row.querySelector("input");
    function sync() {
      input.checked = topMarqueeState.enabled;
      input.title = input.checked ? "关闭后恢复顶部滚动广播" : "开启后屏蔽顶部滚动广播";
    }
    function change(event) {
      event.stopPropagation();
      if (active && button?.row === row && row.isConnected) setTopMarqueeBlocked(input.checked);
    }
    template.before(row);
    input.addEventListener("change", change);
    window.addEventListener("xc-top-marquee-change", sync);
    button = {
      template, row, sync,
      cleanup() {
        input.removeEventListener("change", change);
        window.removeEventListener("xc-top-marquee-change", sync);
        row.remove();
      },
    };
    sync();
    return true;
  }

  function start() {
    if (!active) { active = true; generation++; }
    return true;
  }
  function attachMainPanel(host) {
    if (mainHost !== host) cleanupTopMarqueeButton();
    mainHost = host;
    return installTopMarqueeButton();
  }
  function dispose() {
    active = false;
    generation++;
    cleanupTopMarqueeBlocker();
    cleanupTopMarqueeButton();
  }
  return Object.freeze({
    start, dispose, attachMainPanel,
    install: () => installTopMarqueeBlocker(),
    requestMainPanel: () => installTopMarqueeButton(),
    detachMainPanel: cleanupTopMarqueeButton,
    setBlocked: setTopMarqueeBlocked,
    isBlocked: () => topMarqueeState.enabled,
  });
};
