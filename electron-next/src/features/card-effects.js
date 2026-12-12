// Owns local appearance preference, one sheet, card identities, nodes and a shared animation clock.
module.exports = function createCardEffects({ window, document = window.document, storage, client, getEngine, log = () => {} }) {
  const nodes = new Map(), observer = {}, preference = 'xcCardEffect';
  let active = false, mode = 'none', state = 'off', reason = '', scene = null, suspendedScene = null;
  let epoch = 0, unsubscribe = null, queued = null, job = null, request = null, sheet = null, spec = null;
  let timer = null, startedAt = 0, failed = false;
  let controls = null;
  const effectOptions = [
    { value: 'none', label: '无', cellId: 'xcCardEffectNoneCell', buttonId: 'xcCardEffectNoneBtn', example: '—' },
    { value: 'ming-domain', label: '冥将', cellId: 'xcCardEffectMingCell', buttonId: 'xcCardEffectMingBtn', example: '冥' },
  ];
  let withheld = new WeakMap();
  function status() { return { mode, state, reason, nodes: nodes.size, clocks: timer ? 1 : 0, frames: sheet ? sheet.frames.length : 0 }; }
  function report(value, detail = '') {
    if (state === value && reason === detail) return false;
    state = value; reason = detail;
    updateUI();
    try { log(value + (detail ? '：' + detail : '')); } catch (_) {}
    return true;
  }
  function stopClock() { if (timer) timer.clear(observer, tick); timer = null; }
  function remove(ui) {
    const entry = nodes.get(ui);
    if (!entry) return;
    nodes.delete(ui); client.detachEffectNode(ui, entry.node);
    if (!nodes.size) stopClock();
  }
  function reset(clearExclusions = false) {
    epoch++; stopClock();
    if (queued != null) window.clearTimeout(queued);
    queued = null;
    for (const ui of [...nodes.keys()]) remove(ui);
    if (request) request.release();
    request = null; sheet = null; spec = null; job = null; failed = false;
    client.cancelLoads(observer);
    if (clearExclusions) withheld = new WeakMap();
  }
  function schedule() {
    if (!active || mode === 'none' || queued != null) return;
    const generation = epoch;
    queued = window.setTimeout(() => { queued = null; if (active && generation === epoch) refresh(); }, 0);
  }
  async function prepare() {
    if (sheet || job || failed) return job;
    const generation = epoch;
    report('loading');
    const current = (async () => {
      try {
        const result = await client.readEffectAsset('ming-domain', 'manifest.json');
        if (!active || generation !== epoch) return;
        if (!result || !result.ok || !result.manifest || result.manifest.frameCount !== 50) throw Error(result && result.code || 'invalid-manifest');
        spec = result.manifest;
        const image = await client.readEffectAsset('ming-domain', spec.file);
        if (!active || generation !== epoch) return;
        if (!image || !image.ok || !image.dataUrl) throw Error(image && image.code || 'missing-png');
        const pending = client.loadEffectSheet(image.dataUrl, spec, observer); request = pending;
        const loaded = await pending.promise;
        if (!active || generation !== epoch) { pending.release(); return; }
        if (!loaded) throw Error('sheet-unavailable');
        sheet = loaded; startedAt = Date.now(); report('ready'); refresh();
      } catch (error) {
        if (active && generation === epoch) { failed = true; report('unavailable', String(error.message || error)); }
      }
    })();
    job = current;
    try { await current; } finally { if (job === current) job = null; }
  }
  function tick() {
    if (!active || mode === 'none' || !sheet) return stopClock();
    const context = client.getEffectContext();
    if (context.scene !== scene) return refresh();
    const index = Math.floor((Math.max(0, Date.now() - startedAt) % spec.durationMs) * spec.frameCount / spec.durationMs);
    let visible = 0;
    for (const [ui, entry] of [...nodes]) {
      const target = client.describeEffectTarget(ui);
      if (!target || target.card !== entry.card || target.scene !== entry.scene) { remove(ui); continue; }
      if (!client.layoutEffectNode(ui, entry.node, spec)) { remove(ui); continue; }
      if (target.visible) { visible++; if (entry.node.texture !== sheet.frames[index]) entry.node.texture = sheet.frames[index]; }
    }
    if (!visible) stopClock();
  }
  function refresh() {
    if (!active || mode === 'none') return;
    client.start();
    const context = client.getEffectContext();
    if (context.scene !== scene) { reset(true); scene = context.scene; if (suspendedScene !== scene) suspendedScene = null; }
    if (scene && scene === suspendedScene) return;
    const targets = context.uis.map(ui => client.describeEffectTarget(ui))
      .filter(target => target && withheld.get(target.ui) !== target.card);
    for (const [ui, entry] of [...nodes])
      if (!targets.some(target => target.ui === ui && target.card === entry.card)) remove(ui);
    if (!targets.length) {
      if (!job && report('waiting', '等待本人普通手牌')) {
        try { log('目标检查 scene=' + !!context.scene + ' container=' + !!context.container +
          ' handUis=' + context.uis.length + ' adapterReady=' +
          (typeof client.isReady === 'function' ? client.isReady() : 'unknown')); } catch (_) {}
      }
      return;
    }
    if (!sheet) { prepare(); return; }
    for (const target of targets) {
      let entry = nodes.get(target.ui);
      if (!entry) {
        const node = client.createEffectNode(target.ui, sheet.frames[0]);
        if (!node) { report('unavailable', '当前卡牌绘制能力不可用'); continue; }
        entry = { card: target.card, scene: target.scene, node }; nodes.set(target.ui, entry);
        if (!client.attachEffectNode(target.ui, node, spec)) { remove(target.ui); continue; }
      } else client.layoutEffectNode(target.ui, entry.node, spec);
    }
    if ([...nodes.values()].some(entry => entry.node.visible !== false) && !timer) {
      const engine = getEngine();
      if (!engine || !engine.timer || typeof engine.timer.frameLoop !== 'function') {
        for (const ui of [...nodes.keys()]) remove(ui);
        report('unavailable', '当前客户端动画时钟不可用'); return;
      }
      timer = engine.timer; timer.frameLoop(1, observer, tick);
    }
    tick();
  }
  Object.assign(observer, { ready: schedule, afterDraw: schedule, afterUpdate: schedule, afterFace: schedule,
    beforeUpdate(ui) { withheld.delete(ui); }, beforeFace(ui) { withheld.delete(ui); },
    afterContentUpdate: schedule, afterTemporary: schedule,
    afterSpecial(ui, args, method) {
      if (method === 'UpdateCardFaceRes' || method === 'UpdateCardFaceOrBackRes') withheld.set(ui, client.cardOf(ui));
      schedule();
    },
    afterLayout(ui) { if (nodes.has(ui) && spec) client.layoutEffectNode(ui, nodes.get(ui).node, spec); schedule(); },
    beforeClear: remove,
    beforeSpecial(ui, args, method) { if (client.specialFaceReason(ui, method, args)) remove(ui); } });
  function start() {
    if (active) { client.start(); return; }
    active = true;
    try { mode = storage.getItem(preference) === 'ming-domain' ? 'ming-domain' : 'none'; } catch (_) { mode = 'none'; }
    unsubscribe = client.subscribe(observer); client.start();
    if (mode === 'ming-domain') refresh();
  }
  function setMode(value) {
    if (!active || !['none', 'ming-domain'].includes(value)) return false;
    reset(); mode = value; scene = client.getEffectContext().scene;
    try { storage.setItem(preference, value); } catch (_) {}
    report(value === 'none' ? 'off' : 'waiting');
    updateUI();
    if (value === 'ming-domain') refresh();
    return true;
  }
  function suspend() { if (!active || mode === 'none') return; suspendedScene = client.getEffectContext().scene; reset(true); report('waiting', '本局已结束'); }
  function resume() { suspendedScene = null; refresh(); }
  function dispose() {
    if (!active) return;
    active = false; reset(true);
    if (unsubscribe) unsubscribe();
    unsubscribe = null; scene = null; suspendedScene = null; state = 'off'; reason = '';
    unmount();
  }
  function updateUI() {
    if (!controls) return;
    for (const item of controls.items) {
      const selected = item.option.value === mode;
      item.cell.classList.toggle('is-active', selected);
      item.button.setAttribute('aria-checked', String(selected));
      item.button.disabled = selected;
      item.button.textContent = selected ? '使用中' : '使用' + item.option.label;
    }
    const reasons = { 'host-unavailable': '当前客户端不支持本地特效素材', 'bootstrap-failed': '特效素材读取暂不可用',
      missing: '缺少特效素材', 'invalid-png': '特效图片校验失败', 'invalid-manifest': '特效资源说明无效',
      'sheet-unavailable': '特效图片加载失败', 'read-failed': '特效素材读取失败' };
    controls.status.textContent = ({ off: '已关闭', loading: '正在加载特效素材', ready: '已启用，仅本人普通手牌',
      waiting: reason || '等待本人普通手牌', unavailable: reasons[reason] || '特效暂不可用' })[state];
    controls.retry.hidden = state !== 'unavailable';
  }
  function unmount() {
    if (!controls) return;
    for (const item of controls.items) item.button.removeEventListener('click', item.click);
    controls.retry.removeEventListener('click', controls.click);
    controls.section.remove(); controls = null;
  }
  function mount(dialog) {
    if (!active || !dialog || !document) return;
    if (controls && controls.dialog === dialog) { updateUI(); return; }
    unmount();
    const section = document.createElement('section'); section.id = 'xcCardEffectSettings';
    const title = document.createElement('div'); title.className = 'cardback-title'; title.textContent = '特效';
    const list = document.createElement('div'); list.id = 'cardEffectOptions'; list.className = 'cardback-preview-grid';
    list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', '特效');
    const valid = () => active && controls && controls.section === section && dialog.isConnected && section.isConnected;
    const items = effectOptions.map(option => {
      const cell = document.createElement('div'); cell.id = option.cellId; cell.className = 'cardback-preview-cell';
      const label = document.createElement('div'); label.className = 'cardback-preview-label'; label.textContent = option.label;
      const preview = document.createElement('div'); preview.className = 'cardback-preview-img cardeffect-preview' +
        (option.value === 'ming-domain' ? ' cardeffect-preview-ming' : '');
      preview.textContent = option.example; preview.setAttribute('aria-hidden', 'true');
      const button = document.createElement('button'); button.id = option.buttonId; button.type = 'button';
      button.className = 'cardback-action-btn'; button.setAttribute('role', 'radio'); button.setAttribute('aria-label', option.label);
      const click = () => { if (valid()) setMode(option.value); };
      button.addEventListener('click', click);
      cell.appendChild(label); cell.appendChild(preview); cell.appendChild(button); list.appendChild(cell);
      return { option, cell, button, click };
    });
    const footer = document.createElement('div'); footer.className = 'cardeffect-status';
    const status = document.createElement('span'); status.setAttribute('role', 'status');
    const retry = document.createElement('button'); retry.id = 'xcCardEffectRetryBtn'; retry.className = 'cardback-action-btn';
    retry.type = 'button'; retry.textContent = '重试';
    const click = () => { if (valid()) setMode(mode); };
    retry.addEventListener('click', click);
    footer.appendChild(status); footer.appendChild(retry);
    section.appendChild(title); section.appendChild(list); section.appendChild(footer);
    (dialog.querySelector('.cardback-config') || dialog).appendChild(section);
    controls = { dialog, section, items, status, retry, click }; updateUI();
  }
  return { start, setMode, status, refresh, suspend, resume, dispose, mount, updateUI };
};
