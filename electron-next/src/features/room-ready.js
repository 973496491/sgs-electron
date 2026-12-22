// Manual room readiness only. Native state notifications can confirm an intent,
// but never create one. This controller owns the room lifetime, not a battle.
module.exports = function createRoomReady({ window, client, log, now = Date.now }) {
  const channel = "xc:room-ready:v1";
  let port, timer, touch, releaseTimer, binding, lastState = "", published = 0, lastSequence = 0;
  let pending, queued, acting = false, lastError = "";
  function bridge() {
    if (window.xcRoomReady) return window.xcRoomReady;
    const ipc = window.electron?.ipcRenderer;
    if (!ipc?.on || !ipc.send || !ipc.removeListener) return null;
    let listener;
    return {
      subscribe(callback) {
        if (listener) ipc.removeListener(channel, listener);
        listener = callback && ((_, type, data) => callback(type, data));
        if (listener) ipc.on(channel, listener);
      },
      state: data => ipc.send(channel, "state", data),
      manual: data => ipc.send(channel, "manual", data)
    };
  }
  function report(message) { try { log(message); } catch (_) {} }
  function unbindClick() {
    if (releaseTimer != null) window.clearTimeout(releaseTimer);
    releaseTimer = null;
    const item = touch;
    touch = null;
    if (item) item.button.off("click", item, item.listener);
  }
  function leave() {
    const old = binding;
    binding = pending = queued = null;
    lastState = "";
    unbindClick();
    if (old) {
      old.rc.off?.("TABLE_INFO_CHANGE_EVENT", old, tick);
      port.state(null);
    }
  }
  function fail(error) {
    try { leave(); } catch (_) {}
    const message = String(error?.message || error).slice(0, 120);
    if (message !== lastError) report("暂停联动 " + message);
    lastError = message;
  }
  function sample(force = false) {
    const frame = client.read();
    if (!frame) { if (binding) leave(); return null; }
    const { scene, ui, rc, mine, account, seat, room, master, roster, ready } = frame;
    if (!binding || binding.scene !== scene || binding.ui !== ui || binding.rc !== rc ||
        binding.mine !== mine || binding.account !== account || binding.seat !== seat ||
        binding.room !== room || binding.master !== master) {
      leave();
      const epoch = Array.from(window.crypto.getRandomValues(new Uint32Array(3))).join("-");
      binding = { scene, ui, rc, mine, account, seat, room, master, epoch };
      rc.on?.("TABLE_INFO_CHANGE_EVENT", binding, tick);
    }
    const state = { epoch: binding.epoch, room, master, seat, roster, ready };
    const signature = JSON.stringify(state);
    if (force || signature !== lastState || now() - published >= 600) {
      port.state(state);
      lastState = signature;
      published = now();
    }
    return frame;
  }
  function follow(frame, job) {
    if (!frame || !binding || job.epoch !== binding.epoch || job.room !== frame.room ||
        job.master !== frame.master || frame.roster[job.peerSeat] !== job.peer ||
        job.peer === frame.account || now() - job.sentAt > 1800) return;
    if (pending) {
      queued = pending.ready !== job.ready ? job : null;
      return;
    }
    if (frame.ready === job.ready) return;
    if (!frame.button) { report("目标按钮不可用，跳过跟随"); return; }
    pending = { ready: job.ready, until: now() + 6000 };
    acting = true;
    try {
      if (!client.press(frame, job.ready)) { pending = null; report("未找到原生点击入口"); return; }
      report(job.ready ? "已触发本窗准备，等待确认" : "已触发本窗取消准备，等待确认");
    } finally { acting = false; }
  }
  function receive(type, job) {
    if (!port || !job || job.epoch !== binding?.epoch || !Number.isSafeInteger(job.sequence) ||
        job.sequence <= lastSequence) return;
    if (type === "reset") {
      lastSequence = job.sequence;
      pending = queued = null;
      return;
    }
    if (type !== "follow" || !Number.isFinite(job.sentAt) || typeof job.ready !== "boolean") return;
    lastSequence = job.sequence;
    try { follow(sample(), job); } catch (error) { fail(error); }
  }
  function tick() {
    if (!port || acting) return;
    try {
      const frame = sample();
      if (!pending || !frame) return;
      if (now() >= pending.until) {
        pending = queued = null;
        report("跟随未确认，已停止等待");
      } else if (pending.ready === frame.ready) {
        const next = queued;
        pending = queued = null;
        report(frame.ready ? "本窗准备已确认" : "本窗取消准备已确认");
        if (next) follow(frame, next);
      }
    } catch (error) { fail(error); }
  }
  // Laya processes the trusted canvas release synchronously. Observe only the
  // actual native button fired during that dispatch, never an ordinary state flip.
  function capture(event) {
    if (!port || acting || !event.isTrusted || event.target?.tagName !== "CANVAS" ||
        (event.type === "mouseup" && event.button !== 0)) return;
    try {
      unbindClick();
      const frame = sample(true);
      if (!frame?.button?.on || !frame.button.off) return;
      const item = touch = { button: frame.button, room: binding };
      item.listener = () => {
        if (touch !== item || !port || acting || binding !== item.room || !event.eventPhase) return;
        try {
          unbindClick();
          pending = queued = null;
          port.manual({ epoch: binding.epoch, ready: !frame.ready });
          report(frame.ready ? "手动取消准备，等待本人确认" : "手动准备，等待本人确认");
          tick();
        } catch (error) { fail(error); }
      };
      item.button.on("click", item, item.listener);
      releaseTimer = window.setTimeout(unbindClick, 0);
    } catch (error) { fail(error); }
  }
  function message(name, packet) {
    if (!port) return;
    try {
      if (name === "GsCReadyResp") {
        const result = (packet?.Protocol ?? packet)?.Result;
        if (result != null && result !== 1) { leave(); report("准备请求未成功，放弃联动"); }
      } else if (["ClientLoginRep", "ClientLeavetableRep", "MsgReconnectGame", "GsCMeIsNewMasterNtf",
        "GsCModifyUserseatNtf"].includes(name)) leave();
    } catch (error) { fail(error); }
  }
  function start() {
    if (port || window.location?.origin !== "https://web.sanguosha.com" ||
        !window.location.pathname.startsWith("/220/h5_2/")) return;
    try {
      port = bridge();
      if (!port) return;
      port.subscribe(receive);
      window.addEventListener("mouseup", capture, true);
      window.addEventListener("touchend", capture, true);
      window.addEventListener("pagehide", stop);
      timer = window.setInterval(tick, 200);
      tick();
    } catch (error) { fail(error); stop(); }
  }
  function stop() {
    if (!port) return;
    window.clearInterval(timer);
    window.removeEventListener("mouseup", capture, true);
    window.removeEventListener("touchend", capture, true);
    window.removeEventListener("pagehide", stop);
    try { leave(); } catch (_) {}
    try { port.subscribe(null); } catch (_) {}
    port = null;
    lastSequence = 0;
  }
  return { start, stop, message };
};
