// Xu Shao hints and opt-in assisted drags. Scheduling and preferences belong to this instance.
module.exports = function createXuShaoAssist({ window, document, storage, client, onStateChange = () => {}, log = () => {}, isDebug = () => true }) {
  const key = "xcXuShaoAssist";
  const defaults = { enabled: false, position: null, autoConnect: false, minSeconds: 1, maxSeconds: 3,
    randomLastSecond: false, hideEggs: true };
  function validRange(min, max) {
    return Number.isFinite(min) && Number.isFinite(max) && min >= 0.1 && max >= min && max * 1000 <= 2147483647;
  }
  // Historical mode=auto and delay never opt a user into actions.
  let options = { ...defaults };
  try {
    const saved = JSON.parse(storage.getItem(key));
    if (saved) {
      options.enabled = saved.enabled === true;
      if (Number.isFinite(saved.position?.left) && Number.isFinite(saved.position?.top))
        options.position = { left: saved.position.left, top: saved.position.top };
      options.hideEggs = saved.hideEggs !== false;
      options.randomLastSecond = saved.randomLastSecond === true;
      if (validRange(saved.minSeconds, saved.maxSeconds)) {
        options.minSeconds = saved.minSeconds;
        options.maxSeconds = saved.maxSeconds;
        options.autoConnect = saved.autoConnect === true;
      }
    }
  } catch (_) {}
  let active = false, generation = 0, poll = null, panel = null;
  let current = null, rendered = null, heading = null, content = null, drag = null, dragCleanup = null;
  function persist(next) {
    try { storage.setItem(key, JSON.stringify(next)); options = next; return true; }
    catch (error) { log("保存偏好失败 " + String(error)); return false; }
  }
  function endDrag(save = false) {
    const previous = drag; drag = null;
    if (dragCleanup) dragCleanup(); dragCleanup = null;
    if (previous?.moved && save && panel && active && options.enabled) {
      const next = { ...options, position: { left: parseFloat(panel.style.left), top: parseFloat(panel.style.top) } };
      if (!persist(next)) options = next;
    }
  }
  function removePanel() {
    endDrag(); panel?.remove(); panel = null; heading = null; content = null; rendered = null;
  }
  // Keep attempts across a toggle on the same board, never across a new WordsStr.
  let history = new WeakMap(), timer = null, chosen = null;
  function cancelDelay() {
    if (timer) window.clearTimeout(timer.id);
    timer = null;
  }
  let lastStatus = "";
  function stopActions() {
    cancelDelay(); chosen = null;
    client.stopObserving();
  }
  function resetBoard() {
    stopActions(); lastStatus = ""; current = null; removePanel(); client.clearEggs(); client.clearHighlights();
  }
  function stopPolling() {
    generation++;
    if (poll !== null) window.clearInterval(poll);
    poll = null; resetBoard();
  }
  function sameBoard(a, b) {
    return !!a && a.board === b.board && a.scene === b.scene && a.wordsIdentity === b.wordsIdentity &&
      a.skill === b.skill && a.seat === b.seat;
  }
  function schedule(frame, row) {
    if (timer && timer.key === row.key && timer.arcId === row.arcId && timer.merits === frame.merits) return;
    cancelDelay();
    const ticket = { key: row.key, arcId: row.arcId, merits: frame.merits };
    const ms = (options.minSeconds + Math.random() * (options.maxSeconds - options.minSeconds)) * 1000;
    ticket.id = window.setTimeout(() => {
      if (timer !== ticket) return;
      timer = null;
      tick(null, ticket);
    }, Math.round(ms));
    timer = ticket;
  }
  function drive(frame, rows, pick, due) {
    if (!options.autoConnect) { stopActions(); lastStatus = ""; return ""; }
    const status = client.operationStatus?.(frame) || {
      source: "legacy", reason: client.canOperate(frame) ? "" : "客户端暂不允许操作"
    };
    if (isDebug()) {
      const summary = "来源=" + status.source + " 战功=" + (frame.merits?.length ?? "未加载") +
        " 候选=" + rows.length + " 可执行=" + rows.filter(row => row.executable).length +
        " 状态=" + (status.reason || "可操作");
      if (lastStatus !== summary) {
        lastStatus = summary;
        log("自动连线 " + summary);
      }
    } else lastStatus = "";
    if (status.reason) {
      stopActions();
      return "仅提示 · " + status.reason;
    }
    let state = history.get(frame.wordsIdentity);
    if (!state) {
      state = { attempted: new Set(), awaiting: new Set() };
      history.set(frame.wordsIdentity, state);
    }
    client.observe(frame, selected => {
      cancelDelay(); chosen = null;
      if (selected) for (const index of selected) state.awaiting.add(index);
    });
    const { board } = frame;
    if (board.isDraging || board.selectIds.length) {
      cancelDelay(); chosen = null; return "手动选格中，自动连线已暂停";
    }
    if (state.awaiting.size && [...state.awaiting].every(index => frame.matched.includes(index)))
      state.awaiting.clear();
    const candidates = rows.filter(row => row.executable && !state.attempted.has(row.key) &&
      !row.indices.some(i => state.awaiting.has(i)));
    const conflicts = candidates.filter(row => row.conflict);
    if (pick && pick.merits === frame.merits && conflicts.some(row => row.key === pick.key && row.arcId === pick.arcId))
      chosen = pick;
    let selected = chosen && chosen.merits === frame.merits &&
      conflicts.find(row => row.key === chosen.key && row.arcId === chosen.arcId);
    if (!selected) chosen = null;
    for (const row of conflicts) {
      row.pickable = true;
      row.chosen = row === selected;
    }
    if (state.awaiting.size) {
      cancelDelay(); return "等待上一条连线确认";
    }
    if (!selected && options.randomLastSecond && conflicts.length && client.lastSecond(frame)) {
      const first = conflicts[0];
      const group = conflicts.filter(row => row.indices.some(i => first.indices.includes(i)));
      if (group.length === 2) selected = group[Math.floor(Math.random() * group.length)];
    }
    const ordinary = candidates.find(row => !row.conflict);
    if (!selected && ordinary) {
      if (due && due.merits === frame.merits && ordinary.key === due.key && ordinary.arcId === due.arcId)
        selected = ordinary;
      else schedule(frame, ordinary);
    } else cancelDelay();
    if (!selected) {
      if (conflicts.length) return options.randomLastSecond ? "共字路线请选择，剩余 1 秒随机连线" : "共字路线请手动选择";
      return ordinary ? "等待连线 · " + ordinary.text : rows.length ? "当前路线仅作提示" : "";
    }
    chosen = null;
    // Reserve the line before entering native code, which can refresh the board synchronously.
    state.attempted.add(selected.key);
    for (const index of selected.indices) state.awaiting.add(index);
    if (!client.connect(frame, selected)) {
      state.attempted.delete(selected.key); state.awaiting.clear();
      return "棋盘已变化，已取消本次连线";
    }
    for (const row of conflicts) if (row.indices.some(i => state.awaiting.has(i))) row.pickable = false;
    return "等待上一条连线确认";
  }
  function placeAt(left, top) {
    if (!panel) return;
    const width = panel.getBoundingClientRect().width || 230;
    const height = panel.getBoundingClientRect().height || 200;
    panel.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, left)) + "px";
    panel.style.top = Math.max(8, Math.min(window.innerHeight - height - 8, top)) + "px";
  }
  function positionPanel(frame) {
    if (!panel || drag) return;
    if (options.position) { placeAt(options.position.left, options.position.top); return; }
    const rect = client.bounds(frame);
    if (!rect) { placeAt(window.innerWidth - 246, 80); return; }
    const width = panel.getBoundingClientRect().width || 230;
    let left = rect.right + 8;
    if (left + width > window.innerWidth - 8) left = rect.left - width - 8;
    placeAt(left, rect.top);
  }
  function beginDrag(event) {
    if (!active || !options.enabled || !panel || event.currentTarget !== heading || event.button !== 0 || drag) return;
    event.preventDefault(); event.stopPropagation();
    const owner = panel, token = generation, rect = owner.getBoundingClientRect();
    const session = drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
    function move(e) {
      if (drag !== session || e.pointerId !== drag.id || generation !== token || panel !== owner || !active || !options.enabled) return;
      e.preventDefault(); e.stopPropagation();
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      drag.moved = true; placeAt(drag.left + dx, drag.top + dy);
    }
    function finish(e) {
      if (drag !== session || e.pointerId !== drag.id || generation !== token || panel !== owner) return;
      e.stopPropagation(); endDrag(true);
    }
    window.addEventListener("pointermove", move, { passive: false, capture: true });
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", finish, true);
    window.addEventListener("blur", cancel);
    function cancel() { if (drag === session && generation === token && panel === owner) endDrag(true); }
    dragCleanup = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      window.removeEventListener("blur", cancel);
    };
  }
  function showCombinations(frame, rows, message) {
    if (panel && !panel.isConnected) removePanel();
    if (!panel) {
      panel = document.createElement("section"); panel.id = "xcXuShaoCombinations";
      panel.setAttribute("aria-label", "许劭可连线组合");
      panel.style.cssText = "position:fixed;z-index:2147483646;width:230px;max-width:calc(100vw - 16px);max-height:70vh;overflow:auto;box-sizing:border-box;padding:12px;color:#f2de9c;background:rgba(26,23,21,.96);border:1px solid #a88e51;border-radius:8px;font:13px/1.6 Arial,sans-serif;box-shadow:0 4px 20px #0008;pointer-events:auto";
      heading = document.createElement("div"); heading.id = "xcXuShaoDragHandle";
      heading.title = "拖动标题移动面板";
      heading.style.cssText = "cursor:move;touch-action:none;user-select:none;font-weight:bold;padding-bottom:6px";
      heading.addEventListener("pointerdown", beginDrag);
      content = document.createElement("div"); panel.append(heading, content);
      for (const type of ["pointerdown", "pointermove", "pointerup", "mousedown", "click", "wheel", "keydown"])
        panel.addEventListener(type, event => event.stopPropagation());
      document.body.appendChild(panel);
    }
    const signature = JSON.stringify([rows, message]);
    if (rendered !== signature) {
      rendered = signature; content.textContent = "";
      heading.textContent = "可连线组合（" + rows.length + "）";
      if (message) {
        const note = document.createElement("div"); note.style.color = "#e6c58a";
        note.textContent = message; content.appendChild(note);
      }
      if (!rows.length) { const empty = document.createElement("div"); empty.textContent = "当前没有可连线组合"; content.appendChild(empty); }
      for (const row of rows) {
        const item = document.createElement("div"); item.style.cssText = "padding:8px 0;border-top:1px solid #a88e5144";
        const name = document.createElement("strong"); name.textContent = row.name;
        const word = document.createElement("div"); word.textContent = row.text;
        name.style.color = word.style.color = row.color;
        const location = document.createElement("div"); location.style.color = "#c3bba9";
        location.textContent = row.direction + "：" + (Math.floor(row.begin / 6) + 1) + "行" + (row.begin % 6 + 1) + "列 → " +
          (Math.floor(row.end / 6) + 1) + "行" + (row.end % 6 + 1) + "列" + (row.hidden ? " · 含遮挡格" : "") + (row.helped ? " · 已获帮助" : "");
        item.append(name, word, location);
        if (row.pickable) {
          const button = document.createElement("button");
          button.type = "button"; button.dataset.arcId = String(row.arcId);
          button.textContent = row.chosen ? "已选，等待确认" : "选择此路线";
          button.style.cssText = "margin-top:5px;padding:4px 12px;background:#493925;color:#ffe7af;border:1px solid #a88e51;border-radius:4px;cursor:pointer";
          button.onclick = () => {
            if (button.isConnected && content?.contains(button) && sameBoard(current, frame))
              tick({ key: row.key, arcId: row.arcId, merits: frame.merits });
          };
          item.appendChild(button);
        }
        content.appendChild(item);
      }
    }
    positionPanel(frame);
  }
  function tick(pick = null, due = null) {
    if (!active || !options.enabled) return;
    try {
      const frame = client.read();
      if (!frame) { resetBoard(); return; }
      if ((pick || due) && (!sameBoard(current, frame) || current.merits !== frame.merits)) return;
      if (!sameBoard(current, frame)) resetBoard();
      else if (current.merits !== frame.merits) { cancelDelay(); chosen = null; rendered = null; }
      current = frame;
      const rows = client.combinations(frame);
      if (options.hideEggs) client.hideEggs(frame); else client.clearEggs();
      client.highlight(frame, rows);
      const message = drive(frame, rows, pick, due);
      if (current === frame && active && options.enabled) showCombinations(frame, rows, message);
    } catch (error) { resetBoard(); log("刷新棋盘失败 " + String(error)); }
  }
  function run() {
    const token = ++generation;
    poll = window.setInterval(() => { if (token === generation) tick(); }, 200);
    tick();
  }
  function setEnabled(enabled) {
    if (!active) return false;
    if (options.enabled === !!enabled) return true;
    const next = { ...options, enabled: !!enabled };
    const saved = persist(next);
    if (!saved && enabled) return false;
    if (enabled) run();
    else {
      options = next;
      stopPolling();
    }
    onStateChange();
    return saved;
  }
  function mountControls(root) {
    const warn = document.createElement("div");
    warn.setAttribute("aria-live", "polite");
    let mounted = true;
    function toggle(id, caption) {
      const label = document.createElement("label"), input = document.createElement("input");
      input.type = "checkbox"; input.id = id; input.setAttribute("role", "switch");
      label.append(caption, input); root.appendChild(label);
      return input;
    }
    const auto = toggle("xcXuShaoAutoConnect", "自动连线");
    const range = document.createElement("div");
    range.style.cssText = "display:flex;gap:4px;align-items:center;flex-wrap:wrap";
    function seconds(id, name) {
      const input = document.createElement("input");
      input.type = "number"; input.min = "0.1"; input.step = "0.1";
      input.id = id; input.setAttribute("aria-label", name);
      input.style.cssText = "box-sizing:border-box;width:50px;height:26px;padding:2px 3px;background:#241f19;color:#ffe6b4;border:1px solid #796748;border-radius:4px";
      return input;
    }
    const min = seconds("xcXuShaoMin", "最短等待秒数"), max = seconds("xcXuShaoMax", "最长等待秒数");
    range.append("等待", min, "至", max, "秒"); root.appendChild(range);
    const random = toggle("xcXuShaoRandom", "共字剩 1 秒随机选");
    const eggs = toggle("xcXuShaoHideEggs", "隐藏干扰鸡蛋");
    root.appendChild(warn);
    function sync() {
      auto.checked = options.autoConnect; eggs.checked = options.hideEggs;
      random.checked = options.randomLastSecond;
      min.value = String(options.minSeconds); max.value = String(options.maxSeconds);
      min.disabled = max.disabled = random.disabled = !auto.checked;
    }
    function change(event) {
      event.stopImmediatePropagation();
      if (!mounted || !root.isConnected || !active || !options.enabled) return;
      warn.textContent = "";
      const next = { ...options };
      if (event.target === auto) next.autoConnect = auto.checked;
      else if (event.target === eggs) next.hideEggs = eggs.checked;
      else if (event.target === random) next.randomLastSecond = random.checked;
      else {
        next.minSeconds = min.valueAsNumber;
        next.maxSeconds = max.valueAsNumber;
        if (!validRange(next.minSeconds, next.maxSeconds) || !min.validity.valid || !max.validity.valid) {
          warn.textContent = "等待至少 0.1 秒，最短不能大于最长";
          sync(); return;
        }
      }
      if (!persist(next)) {
        if (event.target !== auto || auto.checked) {
          warn.textContent = "保存失败，已保留原设置"; sync(); return;
        }
        options = next;
        warn.textContent = "自动连线已关，保存失败，重载后可能恢复";
      }
      sync(); cancelDelay(); chosen = null; tick();
    }
    sync();
    const inputs = [auto, min, max, random, eggs];
    for (const input of inputs) input.onchange = change;
    return () => {
      mounted = false;
      for (const input of inputs) input.onchange = null;
    };
  }
  function start() {
    if (active) return;
    for (const method of ["read", "combinations", "bounds", "highlight", "clearHighlights", "hideEggs", "clearEggs",
      "canOperate", "lastSecond", "observe", "stopObserving", "connect"]) {
      if (typeof client?.[method] !== "function") throw Error("许劭辅助需要更新核心，缺少 " + method);
    }
    active = true;
    if (options.enabled) run();
    onStateChange();
  }
  function dispose() {
    if (!active) return;
    active = false;
    stopPolling(); history = new WeakMap();
    onStateChange();
  }
  return Object.freeze({ start, dispose, setEnabled, mountControls,
    isEnabled: () => active && options.enabled,
    status: () => active && poll !== null ? "running" : "disabled",
    getOptions: () => ({ ...options, position: options.position ? { ...options.position } : null }) });
};
