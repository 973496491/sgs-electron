// Owns SK templates, per-avatar players, and their cancellation/cleanup.
module.exports = function createTenYearDynamic({ window, log = () => {} }) {
  const BASE = 'https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/';
  const templates = new Map(), players = new Map();
  let attached = false;
  const engine = () => window.Laya || window.laya;
  const templateKey = spec => spec.resource + ':' + spec.layers.map(layer => layer.file + '@' + (layer.version || '')).join(',');
  function trim(protectedKey) {
    for (const [key, record] of templates) {
      if (templates.size <= 3) break;
      if (key === protectedKey || record.pins || !record.ready || [...players.values()].some(player =>
        player.templateKey === key || player.enter?.key === key)) continue;
      for (const template of record.templates) template.destroy();
      templates.delete(key);
    }
  }
  function prepare(spec) {
    const key = templateKey(spec);
    if (templates.has(key)) return templates.get(key).promise;
    const Laya = engine();
    if (!Laya?.Templet || !Laya?.Sprite) return Promise.reject(Error('当前引擎未提供SK播放器'));
    const record = { templates: [], cancel: [], ready: false };
    templates.set(key, record);
    record.promise = Promise.all(spec.layers.map(layer => new Promise((resolve, reject) => {
      const template = new Laya.Templet(); record.templates.push(template);
      let settled = false, animation = 'play';
      const timer = window.setTimeout(() => finish(Error('骨骼加载超时：' + layer.file)), 15000);
      function finish(error) {
        if (settled) return;
        settled = true; window.clearTimeout(timer);
        template.off(Laya.Event.COMPLETE, record, complete);
        template.off(Laya.Event.ERROR, record, fail);
        error ? reject(error) : resolve({ template, file: layer.file, animation });
      }
      function complete() {
        try {
          const names = Array.from({ length: template.getAnimationCount() }, (_, i) => template.getAniNameByIndex(i));
          if (layer.animationIndex != null) {
            animation = layer.animationIndex;
            finish(Number.isInteger(animation) && animation >= 0 && animation < names.length ? null :
              Error('缺少座位待机动作：' + layer.file + ' index=' + animation));
          } else finish(names.includes('play') ? null : Error('缺少待机动作play：' + layer.file));
        } catch (error) { finish(error); }
      }
      function fail() { finish(Error('骨骼或纹理加载失败：' + layer.file)); }
      record.cancel.push(() => finish(Error('动态加载已取消')));
      template.once(Laya.Event.COMPLETE, record, complete); template.once(Laya.Event.ERROR, record, fail);
      try { template.loadAni(BASE + spec.resource + '/' + layer.file + (layer.version ? '?v=' + layer.version : '')); }
      catch (error) { finish(error); }
    }))).then(layers => {
      if (record.cancelled || templates.get(key) !== record) throw Error('动态加载已失效');
      record.ready = true; record.layers = layers; trim(key); return layers;
    }).catch(error => {
      for (const cancel of record.cancel) cancel();
      for (const template of record.templates) template.destroy();
      if (templates.get(key) === record) templates.delete(key);
      throw error;
    });
    return record.promise;
  }
  function releasePending(key) {
    const record = templates.get(key);
    if (!record || record.ready || record.pins || [...players.values()].some(other =>
      other.enter?.key === key || other.templateKey === key)) return;
    templates.delete(key);
    record.cancelled = true;
    for (const cancel of record.cancel) cancel();
  }
  function enterSpec(spec) {
    const clip = spec.enter;
    if (!clip || !/^[\w-]+\.sk$/.test(clip.file)) return null;
    return { resource:spec.resource, layers:[{file:clip.file,version:clip.version,animationIndex:0}] };
  }
  function stopEnter(avatar) {
    const p = players.get(avatar), run = p?.enter;
    if (!run) return;
    p.enter = null;
    window.clearTimeout(run.timer);
    if (p.root && !p.root.destroyed) p.root.alpha = run.alpha;
    if (run.actor && !run.actor.destroyed) run.actor.destroy(true);
    releasePending(run.key);
    trim();
  }
  function placeEnter(avatar, p) {
    const { actor, scene, clip } = p.enter;
    const box = avatar.scrollRect || avatar, Laya = engine();
    const w = box.width || 146, h = box.height || 172, k = p.transform.scale / 100;
    const x = (avatar.scrollRect?.x || 0) + w / 2 + p.transform.x;
    const y = (avatar.scrollRect?.y || 0) + h / 2 + p.transform.y;
    // Authored seat coordinates are 229 x 270. Only explicit in-frame clips
    // inherit the native scrollRect. Other clips may extend beyond the card.
    const sx = (avatar.width || w) / 229 * k, sy = (avatar.height || h) / 270 * k;
    if (clip.placement === 'frame') {
      actor.rotation = p.transform.rotation;
      actor.pos(x, y); actor.scale(sx, sy);
      return;
    }
    const point = (a,b) => scene.globalToLocal(avatar.localToGlobal(new Laya.Point(a,b)));
    const origin = point(x,y), right = point(x+1,y), lower = point(x,y+1);
    const dx = Math.abs(right.x-origin.x), dy = Math.abs(lower.y-origin.y);
    if (!(dx > 0 && dy > 0)) throw Error('座位坐标不可用');
    let scale = 1;
    if (clip.placement === 'near') {
      const stage = Laya.stage;
      const leftTop = scene.globalToLocal(stage.localToGlobal(new Laya.Point(0,0)));
      const rightBottom = scene.globalToLocal(stage.localToGlobal(new Laya.Point(
        stage.width - (Number(window.__xcLayaFacade?.('GameContext')?.SceneRightWidth) || 0), stage.height)));
      const side = origin.x < (leftTop.x + rightBottom.x)/2 ? 0 : 1, row = origin.y < 200 ? 0 : 1;
      const unit = dy * (avatar.height || h) / 270;
      origin.x += clip.x[side] * unit; origin.y += clip.y[row] * unit;
      scale = clip.scale[row];
      // Keep the authored figure inside the play area even on a narrow stage.
      // Light and particle overhang are intentionally allowed outside the card.
      const keepInside = (value,min,max,pad) => Math.max(min+pad, Math.min(max-pad,value));
      const areaW = rightBottom.x-leftTop.x, areaH = rightBottom.y-leftTop.y;
      if (areaW > 0 && areaH > 0) {
        scale = Math.min(scale,areaW/(229*sx*dx),areaH/(360*sy*dy));
        origin.x = keepInside(origin.x,leftTop.x,rightBottom.x,114.5*sx*dx*scale);
        origin.y = keepInside(origin.y,leftTop.y,rightBottom.y,180*sy*dy*scale);
      }
    }
    actor.pos(origin.x, origin.y);
    actor.scale(sx * dx * scale, sy * dy * scale);
  }
  async function playEnter(avatar, scene, allowed) {
    const p = players.get(avatar), clip = p?.spec.enter, spec = p && enterSpec(p.spec);
    if (!spec || p.enter || !p.root?.visible || !allowed() || !p.isCurrent() ||
        avatar.destroyed || avatar.seat?.IsDead) return false;
    const run = p.enter = { key:templateKey(spec), scene, clip, alpha:p.root.alpha ?? 1 };
    const finish = () => { if (p.enter === run) stopEnter(avatar); };
    run.timer = window.setTimeout(() => {
      if (p.enter === run) log('出场加载超时，保留待机 ' + p.id);
      finish();
    }, 3500);
    try {
      // A staged clip starts synchronously, in the same turn as the still and
      // idle mount. Manual replay may still need an asynchronous cache lookup.
      const layer = p.preparedClip || (await prepare(spec))[0];
      if (p.enter !== run) return false;
      if (!attached || !p.isCurrent() || !allowed() || avatar.destroyed || avatar.seat?.IsDead ||
          scene.destroyed || !p.root.visible) { finish(); return false; }
      const actor = run.actor = layer.template.buildArmature(1);
      actor.name = 'xcTenYearEnter'; actor.mouseEnabled = false; actor.mouseThrough = true;
      actor.zOrder = 100;
      placeEnter(avatar, p);
      (clip.placement === 'frame' ? avatar : scene).addChild(actor);
      actor.once(engine().Event.STOPPED, run, () => Promise.resolve().then(finish));
      actor.play(0, false, true, 0, 0, true, false);
      p.root.alpha = 0;
      window.clearTimeout(run.timer);
      run.timer = window.setTimeout(finish, 12000);
      log('播放出场 ' + p.id + ' ' + clip.file);
      return true;
    } catch (error) {
      if (p.enter === run) log('出场不可用，保留待机 ' + p.id + ' ' + error.message);
      finish(); return false;
    }
  }
  function stop(avatar) {
    const player = players.get(avatar);
    if (!player) return;
    stopEnter(avatar);
    players.delete(avatar);
    player.root?.destroy(true);
    restoreFallback(player);
  }
  function restoreFallback(player) {
    const saved = player.fallback;
    if (saved?.hidden && saved.node.visible === false) saved.node.visible = saved.visible;
    if (saved) saved.hidden = false;
  }
  function syncFallback(player) {
    if (!player.root?.visible) { restoreFallback(player); return; }
    const saved = player.fallback;
    if (saved) { saved.node.visible = false; saved.hidden = true; }
  }
  function resize(avatar) {
    const p = players.get(avatar);
    if (!p?.root || !p.bounds) return;
    const box = avatar.scrollRect || { x: 0, y: 0, width: avatar.width || 146, height: avatar.height || 172 };
    const transform = p.transform;
    const scale = Math.max(box.width / p.bounds.width, box.height / p.bounds.height) * transform.scale / 100;
    p.root.scale(scale, scale);
    const dx = (p.bounds.x + p.bounds.width / 2) * scale, dy = (p.bounds.y + p.bounds.height / 2) * scale;
    const radians = transform.rotation * Math.PI / 180, cos = Math.cos(radians), sin = Math.sin(radians);
    p.root.rotation = transform.rotation;
    p.root.pos((box.x || 0) + box.width / 2 - dx*cos + dy*sin + transform.x,
      (box.y || 0) + box.height / 2 - dx*sin - dy*cos + transform.y);
    syncFallback(p);
    if (p.enter?.actor) {
      try { placeEnter(avatar,p); } catch (_) { stopEnter(avatar); }
    }
  }
  function setScale(avatar, value) {
    return setTransform(avatar, { scale: value });
  }
  function setTransform(avatar, values) {
    const player = players.get(avatar);
    if (!player || !values || Object.keys(values).some(key =>
      !['scale', 'x', 'y', 'rotation'].includes(key) || !Number.isFinite(values[key]))) return false;
    if (avatar.destroyed || avatar.seat?.IsDead || !player.isCurrent()) { stop(avatar); return false; }
    for (const [key, value] of Object.entries(values)) player.transform[key] = key === 'scale' ?
      Math.max(50, Math.min(200, Math.round(value / 5) * 5)) :
      key === 'rotation' ? Math.max(-180, Math.min(180, Math.round(value))) : Math.max(-200, Math.min(200, Math.round(value)));
    resize(avatar);
    return true;
  }
  function buildIdle(player,layers) {
    const Laya = engine(), root = player.root = new Laya.Sprite();
    root.name = 'xcTenYearDynamic'; root.mouseEnabled = false; root.mouseThrough = true;
    let reference;
    for (const layer of layers) {
      const skeleton = layer.template.buildArmature(1);
      root.addChild(skeleton); skeleton.play(layer.animation, true);
      if (!reference || layer.file === 'beijing.sk') reference = skeleton;
    }
    const bounds = reference.getBounds();
    if (!(bounds.width > 0 && bounds.height > 0)) throw Error('动态可视区域为空');
    player.bounds = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
  }
  function mountIdle(avatar,player,readTransform) {
    player.root.visible = player.visible !== false;
    if (avatar.skinTex) player.fallback = { node: avatar.skinTex, visible: avatar.skinTex.visible, hidden: false };
    avatar.addChild(player.root); setTransform(avatar, readTransform?.() || {});
    log('待机已挂载：' + player.id + '，' + player.spec.layers.map(layer => layer.file).join('+'));
    if (player.root.visible) player.ready?.();
  }
  // Pin the prepared templates until ownership moves to players. Two seats
  // may be preparing the same file; aborting one must not dispose the other.
  async function prepareSwap({avatar,row,controller,transform,entrySignal}) {
    const spec = row[9], signal = controller.signal;
    const player = {id:spec.id,spec,templateKey:templateKey(spec),transform:{scale:100,x:0,y:0,rotation:0}};
    const pins = new Set();
    function reserve(source) {
      const key = templateKey(source), result = prepare(source), record = templates.get(key);
      if (record && !pins.has(record)) {
        record.pins = (record.pins || 0) + 1;
        pins.add(record);
      }
      return result;
    }
    function release() {
      signal.removeEventListener('abort',release);
      for (const record of pins) record.pins--;
      pins.clear();
      if (clip) releasePending(templateKey(clip));
      trim();
    }
    const clip = !entrySignal.aborted && enterSpec(spec);
    signal.addEventListener('abort',release,{once:true});
    let timer, skip;
    try {
      const optional = clip && Promise.race([
        reserve(clip).then(layers=>layers[0],()=>null),
        new Promise(resolve=>{
          skip = () => resolve(null);
          timer = window.setTimeout(skip,3500);
          entrySignal.addEventListener('abort',skip,{once:true});
          signal.addEventListener('abort',skip,{once:true});
        })
      ]);
      const [layers,entry] = await Promise.all([reserve(spec), optional]);
      if (!attached || signal.aborted) { release(); return; }
      buildIdle(player,layers);
      return {
        dispose(){ player.root.destroy(true); release(); },
        mount(live,ready,shown) {
          stop(avatar);
          player.preparedClip = entry;
          player.isCurrent = live;
          const available = !!entry && !entrySignal.aborted;
          player.ready = () => ready(available);
          player.visible = shown;
          players.set(avatar,player);
          try { mountIdle(avatar,player,transform); }
          catch(error) { stop(avatar); throw error; }
          finally { player.preparedClip = null; release(); }
        }
      };
    } catch (error) {
      player.root?.destroy(true); release(); throw error;
    } finally {
      if (skip) {
        window.clearTimeout(timer);
        entrySignal.removeEventListener('abort',skip);
        signal.removeEventListener('abort',skip);
      }
    }
  }
  function show(avatar, spec, isCurrent, readTransform, ready) {
    if (!attached || avatar.destroyed || avatar.seat?.IsDead) { stop(avatar); return; }
    const old = players.get(avatar);
    if (old?.id === spec.id && old.isCurrent()) {
      old.ready = ready;
      if (setTransform(avatar, readTransform?.() || {}) && old.root?.visible) ready?.();
      return;
    }
    stop(avatar);
    const player = { id: spec.id, spec, ready, templateKey: templateKey(spec), isCurrent, transform: { scale: 100, x: 0, y: 0, rotation: 0 } }; players.set(avatar, player);
    prepare(spec).then(layers => {
      if (players.get(avatar) !== player || !attached || avatar.destroyed || avatar.seat?.IsDead || !isCurrent()) {
        if (players.get(avatar) === player) stop(avatar); return;
      }
      buildIdle(player,layers);
      mountIdle(avatar,player,readTransform);
    }).catch(error => {
      if (players.get(avatar) !== player) return;
      stop(avatar); log('动态回退静态：' + spec.id + ' ' + error.message);
    });
  }
  function visible(avatar, value) {
    const player = players.get(avatar);
    if (!value) stopEnter(avatar);
    if (player) player.visible = !!value;
    if (player?.root) player.root.visible = player.visible;
    if (player) syncFallback(player);
    if (player?.root?.visible && player.isCurrent()) player.ready?.();
  }
  function attach() { attached = true; }
  function reset() {
    for (const avatar of [...players.keys()]) stop(avatar);
    for (const record of templates.values()) {
      record.cancelled = true;
      for (const cancel of record.cancel) cancel();
      if (record.ready) for (const template of record.templates) template.destroy();
    }
    templates.clear();
  }
  function detach() {
    attached = false; reset();
  }
  function mounted(avatar,row) {
    const p = players.get(avatar);
    return !!p?.root && !p.root.destroyed && p.spec === row[9] && p.isCurrent();
  }
  return { attach, detach, reset, prepare, prepareSwap, mounted, show, stop, resize, visible, setScale, setTransform, playEnter, stopEnter,
    status: () => ({ players: players.size, templates: templates.size }) };
};
