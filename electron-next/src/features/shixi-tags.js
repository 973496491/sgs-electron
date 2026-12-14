// Owns only ShiXi model tags, invalidation gates, hooks and bounded merged refresh jobs.
module.exports = function createShiXiTags({ client, schedule, cancel, events, isDebugEnabled = () => true,
  getSettings = () => ({}), hasVisibleLabel = () => false, log = () => {} }) {
  let active = false, frame = null, pending = null, epoch = 0, retries = 0, busy = false, lastStatus = '';
  const owned = new Map(), hooks = [], clearing = new WeakMap();
  const invalid = new WeakMap(), validFor = new WeakMap();
  let recordOwner = null;
  const diagnoseEvent = 'xc:shixi-diagnose';
  let mounted = false, lastSource = '尚未启动', lastError = '';
  function report(status) {
    if (!isDebugEnabled() || status === lastStatus) return;
    lastStatus = status;
    try { log('[拾昔标记] ' + status, false, 'debug'); } catch (_) {}
  }
  function same(a, b) {
    return !!a && !!b && ['scene','context','seat','container','skill','gameId'].every(k => a[k] === b[k]);
  }
  // A rebuilt hand container invalidates callbacks, but does not end the skill's record.
  function sameRecord(a, b) {
    if (!a || !b || a.seat !== b.seat || a.skill !== b.skill) return false;
    if (a.gameId != null && b.gameId != null && a.gameId !== b.gameId) return false;
    return a.scene === b.scene || (!!a.gameId && a.gameId === b.gameId);
  }
  function recordIdentity({ scene, seat, skill, gameId }) {
    return { scene, seat, skill, gameId };
  }
  function trackRecordOwner(current) {
    // A missing scene detaches UI hooks, but does not prove a skill or match change.
    if (current.reason === 'not-ready' && !current.seat) return;
    const previous = recordOwner;
    if (previous && !sameRecord(previous, current) && !sameRecord(validFor.get(previous.skill), current))
      blockRetainedRecord(previous.skill, '局内对象替换');
    recordOwner = current.skill ? recordIdentity(current) : null;
  }
  function safe(fn) {
    try { return fn(); }
    catch (error) {
      lastError = String(error?.message || error).slice(0, 160);
      report('刷新异常 ' + lastError);
    }
  }
  // Read-only snapshot: opening the debug panel never starts the feature or replays old logs.
  function diagnose(event) {
    if (!isDebugEnabled() || !event?.detail) return;
    try {
      const now = client.read(), recorded = [], skipped = {};
      let matched = 0, written = 0, visible = 0, overflow = 0;
      now.map?.forEach((id, suit) => recorded.push(suit + '→' + id));
      if (now.reason === 'ready') for (const ui of now.uis) {
        const { text, reason } = client.label(now, ui);
        if (!text) { skipped[reason] = (skipped[reason] || 0) + 1; continue; }
        matched++;
        const slot = ui.Card?.TagArr1?.indexOf(text) ?? -1;
        if (slot >= 0) written++;
        if (hasVisibleLabel(ui, text)) visible++;
        if (slot >= 2) overflow++;
      }
      event.detail.result = JSON.stringify({
        已启动: active, 最近入口: lastSource, ...getSettings(),
        状态: now.reason, 说明: now.detail, 场景: !!now.scene, 上下文: !!now.context, 上下文来源: now.contextSource,
        本人: now.seat?.IsSelf === true, 技能实例: !!now.skill, 记录失效: invalid.has(now.skill), 失效原因: invalid.get(now.skill)?.reason,
        花色与牌名ID: recorded, 手牌UI: now.uis.length, 匹配: matched, 写入: written, 可见标签节点: visible,
        超出原生两槽: overflow, 跳过: skipped, 挂钩数: hooks.length, 待刷新: !!pending,
        上次异常: lastError || undefined
      });
    } catch (error) { event.detail.result = '读取异常 ' + String(error?.message || error).slice(0, 160); }
  }
  function mount() {
    if (mounted) return;
    events?.addEventListener?.(diagnoseEvent, diagnose);
    mounted = true;
  }
  // Native clear/stop can retain the same Map object. Keep a comparison key only
  // while blocked. The current native Map remains the sole source of labels.
  function recordKey(skill) {
    const map = skill?.flowerSkillMap;
    if (!map?.size || typeof map.get !== 'function') return '';
    return [1, 2, 3, 4].map(suit => map.get(suit) || 0).join('/');
  }
  function invalidate(skill, reason) {
    if (!skill) return;
    invalid.set(skill, { reason, snapshot: skill.roleDataResponseDatas });
  }
  function blockRetainedRecord(skill, reason) {
    // A lifecycle transition must not downgrade an explicit removal or zero record.
    if (!skill || invalid.has(skill)) return;
    const key = recordKey(skill);
    if (key) invalid.set(skill, { reason, snapshot: skill.roleDataResponseDatas, key });
  }
  function confirmRecord(current) {
    invalid.delete(current.skill);
    validFor.set(current.skill, recordIdentity(current));
  }
  function acceptRecord(current, data) {
    const { skill } = current, count = data?.[2], map = skill?.flowerSkillMap;
    if (!Number.isInteger(count) || count < 1 || count > 4 || data.length < 3 + 2 * count ||
        map?.size !== count) return;
    for (let i = 0; i < count; i++) {
      const suit = data[3 + 2 * i], id = data[4 + 2 * i];
      if (!(id > 0) || map.get(suit) !== id) return;
    }
    confirmRecord(current);
  }
  function restoreUpdatedSkill(current) {
    const { skill } = current, block = invalid.get(skill);
    if (!block || current.reason !== 'ready') return;
    // On some hosts the base response field is absent or reused between updates.
    // For lifecycle blocks only, a changed native record is independent evidence.
    if (block.key && recordKey(skill) !== block.key)
      confirmRecord(current);
    else if (skill.roleDataResponseDatas !== block.snapshot)
      acceptRecord(current, skill.roleDataResponseDatas);
  }
  function remove(ui) {
    const entry = owned.get(ui);
    if (!entry) return false;
    owned.delete(ui);
    const tags = entry.card.TagArr1, index = Array.isArray(tags) ? tags.indexOf(entry.text) : -1;
    if (index < 0) return false;
    tags.splice(index, 1);
    return true;
  }
  function clear(reason) {
    for (const [ui, entry] of [...owned]) {
      if (remove(ui) && ui.Card === entry.card && !ui.destroyed) safe(() => ui.UpdateTag());
    }
    report('清理 ' + reason);
  }
  function sync(ui, current = client.read()) {
    if (busy || clearing.has(ui)) return;
    const desired = active && current.reason === 'ready' && !invalid.has(current.skill)
      ? client.label(current, ui) : { text: '' };
    const previous = owned.get(ui), card = ui?.Card;
    if (previous && (previous.card !== card || previous.text !== desired.text)) remove(ui);
    if (desired.text && Array.isArray(card?.TagArr1) && typeof card.AddCardTag === 'function') {
      // Never acquire another producer's equal label; remove only labels inserted here.
      if (!card.TagArr1.includes(desired.text)) {
        card.AddCardTag(desired.text);
        owned.set(ui, { card, text: desired.text });
      }
    }
  }
  function wrap(target, name, before, after) {
    if (!target || typeof target[name] !== 'function' || hooks.some(h => h.target === target && h.name === name)) return;
    const descriptor = Object.getOwnPropertyDescriptor(target, name), original = target[name];
    const h = { target, name, descriptor, live: true };
    h.wrapper = function (...args) {
      if (active && h.live && before) safe(() => before(this, args));
      // Native return/throw/this/arguments are untouched. Cleanup also runs on a native throw.
      try {
        // Native seat/container prototype extensions may be installed after this instance.
        const method = descriptor ? original : Object.getPrototypeOf(target)?.[name] ?? original;
        const result = method.apply(this, args);
        if (active && h.live && after) safe(() => after(this, args));
        return result;
      } finally {
        if (name === 'Clear' || name === 'clear' || name === 'destroy') {
          const depth = clearing.get(this) || 0;
          if (depth <= 1) clearing.delete(this); else clearing.set(this, depth - 1);
        }
      }
    };
    safe(() => {
      Object.defineProperty(target, name, { configurable: true, writable: true, value: h.wrapper });
      hooks.push(h);
    });
  }
  function attach(current) {
    const skillTarget = current.skill ?? safe(() => client.getSkillType())?.prototype;
    wrap(skillTarget, 'UpdateRoleDataResponse', null, (skill, args) => {
      const now = client.read();
      if (skill !== now.skill || args[1] !== now.seat) return;
      // Both the direct spell and OPT_DATA_ADD_SPELL_EFFECT reach this exact instance.
      const msg = args[0], data = msg?.Datas;
      const removed = args[2] === true || (!msg?.IsSpell && msg?.DataID === 9);
      if (removed) invalidate(skill, '移除');
      else if (data?.[2] === 0) invalidate(skill, '零记录');
      else acceptRecord(now, data);
      request();
      // Report the native update even when it leaves the same number of labelled cards.
      if (isDebugEnabled()) {
        const count = skill.flowerSkillMap?.size ?? 0;
        log('[拾昔标记] 记录更新 来源=' + now.contextSource + ' 状态=' + now.reason +
          ' 类型=' + (removed ? '移除' : msg?.IsSpell ? '技能' : '效果') +
          ' 花色数=' + count + ' 失效=' + invalid.has(skill), false, 'debug');
      }
    });
    wrap(skillTarget, 'Clear', skill => { invalidate(skill, '技能清理'); request(); });
    for (const ui of current.uis || []) {
      let target = ui;
      while (target && !Object.prototype.hasOwnProperty.call(target, 'UpdateTag')) target = Object.getPrototypeOf(target);
      wrap(target, 'UpdateTag', item => sync(item));
      for (const name of ['Clear','clear','destroy']) wrap(target, name, item => {
        clearing.set(item, (clearing.get(item) || 0) + 1); remove(item);
      });
    }
    // Instance hooks coexist with the existing prototype shunJi wrappers.
    for (const name of ['skillOrStateDataChange','PrivateUpdateCardUis']) wrap(current.container, name, null, request);
    // Native SetCardUIRemark resets TagArr1. Restore just this card before its caller draws it.
    wrap(current.seat, 'SetCardUIRemark', null, (seat, [card]) => {
      if (!card || busy) return;
      const now = client.read();
      if (seat !== now.seat) return;
      const ui = now.uis.find(item => item?.Card === card);
      if (ui) sync(ui, now);
      request();
    });
    for (const name of ['RemoveSkill','RemoveGeneralSkill','Clear','ReconnectClear'])
      wrap(current.seat, name, null, request);
    wrap(current.seat, 'event', (seat, args) => {
      if (args[0] === 'RECONNECT_CLEAR' && current.skill) {
        invalidate(current.skill, '重连清理');
      }
    }, request);
  }
  function unhook() {
    for (const h of hooks.splice(0).reverse()) {
      h.live = false;
      if (h.target[h.name] === h.wrapper) {
        if (h.descriptor) Object.defineProperty(h.target, h.name, h.descriptor);
        else delete h.target[h.name];
      }
    }
  }
  function flush() {
    if (!active || busy) return;
    const current = client.read();
    if (!same(frame, current)) trackRecordOwner(current);
    if (frame && !same(frame, current)) {
      busy = true; clear('对象替换'); busy = false;
      unhook(); epoch++; pending = null; cancel();
      retries = 0;
    }
    frame = current;
    restoreUpdatedSkill(current);
    if (current.reason === 'disabled' || current.reason === 'unsupported-scene') {
      epoch++; pending = null; cancel();
    }
    attach(current);
    busy = true;
    try {
      for (const [ui, entry] of [...owned]) if (!current.uis.includes(ui) || ui.Card !== entry.card || current.reason !== 'ready' || invalid.has(current.skill)) {
        if (remove(ui) && ui.Card === entry.card && !ui.destroyed) safe(() => ui.UpdateTag());
      }
    } finally { busy = false; }
    for (const ui of current.uis) {
      safe(() => sync(ui, current));
      safe(() => ui.UpdateTag());
    }
    const ready = current.reason === 'ready' && !invalid.has(current.skill);
    const missing = ready && current.uis.some(ui => client.label(current, ui).reason === 'missing-name');
    if (ready) {
      const count = current.uis.filter(ui => owned.has(ui)).length, suits = [];
      current.map.forEach((id, suit) => suits.push(suit));
      report((missing ? 'missing-name 等待配置' : '刷新完成') +
        ' 记录花色=' + suits.join(',') + ' 手牌=' + current.uis.length + ' 已标=' + count);
    } else {
      report(current.reason === 'ready' ? 'no-record 已失效 ' + invalid.get(current.skill)?.reason :
        [current.reason, current.detail].filter(Boolean).join(' '));
    }
    if (['not-ready','map-not-ready'].includes(current.reason) || missing) {
      if (++retries <= 20) request(250);
    } else retries = 0;
  }
  function request(delay = 0) {
    if (!active || pending) return;
    const job = { epoch, frame: client.read() }; pending = job;
    schedule(() => {
      if (!active || pending !== job || epoch !== job.epoch) return;
      pending = null;
      if (!same(job.frame, client.read())) { request(); return; }
      safe(flush);
    }, typeof delay === 'number' ? delay : 0);
  }
  function start(source = '手牌刷新') {
    if (!active) { active = true; retries = 0; }
    lastSource = source;
    safe(flush);
  }
  function wake(source) {
    if (!mounted) return;
    if (!active) { active = true; retries = 0; }
    lastSource = source;
    safe(request);
  }
  function detach(reason) {
    active = false; epoch++; pending = null; cancel();
    clear(reason); unhook(); frame = null; lastError = '';
  }
  function resetForStart() {
    // Both ServerProxy_StartGame and game.ready call game.end(true). The current
    // scene may already hold this match's ShiXi records. Recheck the owner on wake.
    detach('开局重置');
  }
  function stop() {
    blockRetainedRecord(recordOwner?.skill, '对局停止');
    recordOwner = null;
    detach('退出');
  }
  function dispose() {
    stop();
    if (mounted) events?.removeEventListener?.(diagnoseEvent, diagnose);
    mounted = false;
  }
  return Object.freeze({ mount, start, wake, request, resetForStart, stop, dispose });
};
