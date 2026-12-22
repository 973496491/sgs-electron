// The native button adapter owns the layout. Only this controller dispatches linked actions.
module.exports = function createWuxiePass({ window, client, createButtons, getEngine, log }) {
  const channel = "xc:wuxie:v1";
  const lifetime = 1800;
  let port, interval, mounted = false, game = "", serial = 0, match = null;
  let refs = null, current = null, link = null, sent = "", published = 0, lastAction = 0;
  let lastError = "", idleUntil = 0, pairedUntil = 0;
  function report(text) {
    try { log(text); } catch (_) {}
  }
  function bridge() {
    if (window.xcWuxie) return window.xcWuxie;
    const ipc = window.electron?.ipcRenderer;
    if (!ipc?.on || !ipc.send || !ipc.removeListener) return null;
    let listener;
    return {
      subscribe(callback) {
        if (listener) ipc.removeListener(channel, listener);
        listener = callback && ((_, type, value) => callback(type, value));
        if (listener) ipc.on(channel, listener);
      },
      state: value => ipc.send(channel, "state", value),
      pass: value => ipc.send(channel, "pass", value)
    };
  }
  const buttons = createButtons({ getEngine, onPress: request, onError: fail });
  function fresh() {
    return link?.revision > 0 && Date.now() - link.at < lifetime && current?.prompt &&
      current.key !== lastAction && current.key === link.prompt && match.epoch === link.epoch;
  }
  function layout() {
    if (!fresh()) return buttons.remove();
    const visible = buttons.visible();
    buttons.show(current.prompt, current.key);
    if (!visible && buttons.visible()) report("同局无懈询问，显示全部取消");
  }
  function reset() {
    match = refs = current = link = null;
    buttons.remove();
    if (sent) { sent = ""; port?.state(null); }
  }
  function sample() {
    const frame = client.read();
    if (!frame) { reset(); return; }
    const { room, index, account, seat, scene, prompt, roster } = frame;
    if (!match || match.seat !== seat || match.scene !== scene || match.account !== account ||
        match.index !== index || match.room !== room || match.game !== game) {
      const nonce = new Uint32Array(3);
      window.crypto.getRandomValues(nonce);
      match = { epoch: Array.from(nonce).join("-"), room, index, scene, seat, account, game };
      refs = link = null;
    }
    if (!prompt) refs = null;
    else if (!refs || refs.length !== prompt.refs.length || prompt.refs.some((ref, i) => ref !== refs[i])) {
      refs = prompt.refs;
      serial++;
    }
    const key = prompt ? serial : 0;
    current = { prompt, key };
    const state = { epoch: match.epoch, room, game, seat: index, roster, prompt: key === lastAction ? 0 : key };
    const signature = JSON.stringify(state);
    if (signature !== sent || Date.now() - published >= 500) {
      if (signature !== sent) link = null;
      port.state(state);
      sent = signature;
      published = Date.now();
    }
  }
  function fail(error) {
    try { reset(); } catch (_) {}
    const text = String(error?.message || error).slice(0, 120);
    if (lastError !== text) report("跳过 " + text);
    lastError = text;
  }
  function tick() {
    if (!mounted) return;
    // In solo or unrelated games there is no need to inspect the button bar every frame.
    const now = Date.now();
    if (!link && now >= pairedUntil && now < idleUntil) return;
    idleUntil = now + 400;
    try {
      if (link && now - link.at >= lifetime) link = null;
      sample();
      layout();
    } catch (error) { fail(error); }
  }
  function request(item) {
    try {
      sample();
      if (!fresh() || item.key !== current.key || item.anchor !== current.prompt.anchor) {
        layout();
        return;
      }
      port.pass({ epoch: match.epoch, prompt: current.key, revision: link.revision });
    } catch (error) { fail(error); }
  }
  function receive(type, data) {
    if (!mounted || !match || data?.epoch !== match.epoch) return;
    try {
      if (type === "link") {
        pairedUntil = data.revision ? Date.now() + lifetime : 0;
        if (!data.revision) link = null;
        else if (data.prompt === current?.key) link = { ...data, at: Date.now() };
        layout();
        return;
      }
      if (type !== "pass") return;
      sample();
      if (!fresh() || link.revision !== data.revision || data.epoch !== match.epoch ||
          data.prompt !== current.key) { layout(); return; }
      const target = current.prompt;
      lastAction = current.key;
      buttons.remove();
      target.invoke();
      report("已调用本窗无懈取消");
      tick();
    } catch (error) { fail(error); }
  }
  function start() {
    if (mounted || window.location?.origin !== "https://web.sanguosha.com" ||
        !window.location.pathname.startsWith("/220/h5_2/")) return;
    try {
      port = bridge();
      if (!port) return;
      port.subscribe(receive);
      mounted = true;
      interval = window.setInterval(tick, 80);
      window.addEventListener("pagehide", stop);
      tick();
    } catch (error) { fail(error); stop(); }
  }
  function stop() {
    mounted = false;
    idleUntil = pairedUntil = 0;
    game = "";
    if (interval != null) window.clearInterval(interval);
    interval = null;
    window.removeEventListener("pagehide", stop);
    try { reset(); } catch (_) {}
    try { port?.subscribe(null); } catch (_) {}
    port = null;
  }
  function message(name, data) {
    if (name === "GsCModifyUserseatNtf") {
      const packet = data?.Protocol ?? data;
      game = packet?.IsGameStart && /^[\w-]{1,80}$/.test(String(packet.GameId || "")) ? String(packet.GameId) : "";
      idleUntil = 0;
      tick();
    } else if (name === "MsgGameOver" || name === "ClientLeavetableRep" || name === "ClientLoginRep") stop();
    else if (name === "MsgReconnectGame") { stop(); start(); }
  }
  return { start, stop, message };
};
