// Explicit user bindings only, keyed by the actual OL character and worn source.
module.exports = function createTenYearVoiceBindings({ window, library, skins, client, getContext, manager, getSkills, log }) {
  const storageKey = 'xcTenYearVoiceBindings.v1';
  const account = ctx => String(ctx?.account || ctx?.selfClientID || '');
  const keyOf = (user, gid, skin) => JSON.stringify([user, Number(gid), skin]);
  const clipId = (line, file) => JSON.stringify([line.source,line.conf,line.skill,line.form,line.slot,file[0]]);
  const safe = fn => { try { return fn(); } catch (_) { return null; } };
  const labelFor = gid => skins.label(gid) || '武将 ' + gid;
  let saved = {}, active = false, session, timer, unwatch;
  const initial = safe(() => JSON.parse(window.localStorage.getItem(storageKey)));
  if (initial && typeof initial === 'object' && !Array.isArray(initial)) {
    for (const [key,profile] of Object.entries(initial)) {
      if (profile?.slots && typeof profile.enabled === 'boolean' &&
          Object.values(profile.slots).every(slot => Array.isArray(slot?.clips) &&
            slot.clips.every(ref=>typeof ref?.clip === 'string' && typeof ref.label === 'string'))) saved[key] = profile;
    }
  }

  function targets(gid) {
    const list = [];
    const skills = safe(() => getSkills(gid)) || [];
    for (const { id, name, derived } of skills) {
      const suffix = derived ? '（派生）' : '';
      list.push({id:'skill:'+id, name, text:name+suffix, derived},
        {id:'hurt:'+id, name, text:name+' · 伤害'+suffix, derived});
    }
    return [...list, {id:'dead', name:'阵亡', text:'阵亡'}];
  }

  function editor(gid, skin, label, result) {
    const user = account(getContext()), key = keyOf(user,gid,skin);
    if (!user || !(Number(gid)>0)) return null;
    const options = targets(gid);
    const ref = (line,file) => ({ label, clip:clipId(line,file), version:result.version });
    function current() {
      const profile = saved[key];
      if (!profile) return {enabled:false,slots:{}};
      const slots = {};
      for (const option of options) {
        const slot = profile.slots[option.id];
        if (slot?.name !== option.name) continue;
        const clips = slot.clips.filter(c => c.version === result.version);
        if (clips.length) slots[option.id] = {name:slot.name,clips};
      }
      return {enabled:profile.enabled && !!Object.keys(slots).length,slots};
    }
    function save(slots,enabled) {
      if (!active || account(getContext()) !== user) throw Error('当前账号已变化');
      const next = { ...saved };
      if (Object.keys(slots).length) next[key] = { enabled, slots };
      else delete next[key];
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      saved = next;
      sync();
    }
    function match(line) {
      if (line.skill === -1) return options.find(o => o.id === 'dead');
      const candidates = options.filter(o => o.id.startsWith('skill:') && o.name === line.title && !o.derived);
      return candidates.length === 1 ? candidates[0] : null;
    }
    function allowed(line, target) {
      return target && (line.skill === -1) === (target.id === 'dead');
    }
    function bound(line,file,target) {
      return current().slots[target?.id]?.clips?.some(c => c.clip === clipId(line,file) &&
        c.label === label && c.version === result.version);
    }
    function toggle(line,file,target) {
      if (!allowed(line,target)) throw Error('请选择相应的技能或阵亡');
      const state = current(), slots = {...state.slots};
      const old = slots[target.id]?.clips || [];
      const remove = bound(line,file,target);
      const clips = remove ? old.filter(c => c.clip !== clipId(line,file) || c.label !== label)
        : [...old.filter(c => c.version === result.version), ref(line,file)];
      if (clips.length) slots[target.id] = { name:target.name, clips };
      else delete slots[target.id];
      save(slots,remove ? state.enabled : true);
    }
    function bindMatching() {
      const existing = current().slots, slots = { ...existing };
      let count = 0;
      for (const line of result.lines) {
        if (line.form || !line.clips.length || label !== labelFor(gid)) continue;
        const target = match(line);
        if (!target || existing[target.id]) continue;
        const slot = slots[target.id] ||= {name:target.name, clips:[]};
        slot.clips.push(ref(line,line.clips[0]));
        count++;
      }
      if (count) save(slots,true);
      return count;
    }
    return { options, name:labelFor(gid), current, match, allowed, bound, toggle, bindMatching,
      worn: () => String(skins.choice(gid)?.[0]) === skin,
      setEnabled: enabled => save(current().slots,enabled),
      clear: () => save({},false) };
  }

  function live() {
    if (!active) return;
    const ctx = getContext(), scene = ctx?.scene, seat = ctx?.selfSeat;
    if (!scene || scene.destroyed || scene.replayBar || scene.IsReplay || scene.IsViewer || scene.SelfSeatUi?.viewer || !seat ||
        seat.IsSelf !== true || seat.destroyed || !account(ctx)) return;
    const game = manager('GameContext');
    if (game?.IsViewer || game?.IsMatchOB || game?.IsPokerDDZ || game?.IsViewerOrReplay?.() ||
        (game?.SelfSeat && game.SelfSeat !== seat) || (scene.SelfSeatUi?.seat && scene.SelfSeatUi.seat !== seat)) return;
    if (!game && scene.Manager?.SelfSeat !== seat && scene.SelfSeatUi?.seat !== seat) return;
    return { user:account(ctx), scene, seat };
  }
  function selected(user,gid) {
    const row = skins.choice(gid);
    if (!row) return;
    const key = String(row[0]), config = saved[keyOf(user,gid,key)];
    return config?.enabled ? {key,config} : null;
  }
  function stillCurrent(s) {
    if (session !== s) return false;
    const ctx = live();
    return ctx && ctx.scene === s.scene && ctx.seat === s.seat && ctx.user === s.user;
  }
  function resolve(s, action) {
    if (!stillCurrent(s)) return;
    const item = s.items.find(i => i.owner === action.owner && i.gid === action.gid);
    if (!item || Number(item.owner.CardId) !== action.gid ||
      ![s.seat.General || s.seat.general,s.seat.General2 || s.seat.general2].includes(item.owner) ||
      selected(s.user,item.gid)?.config !== item.config) return;
    const slot = item.ready.get(action.target);
    if (!slot?.sounds.length) return;
    const sound = slot.sounds[slot.next++ % slot.sounds.length];
    log('局内取音 ' + item.gid + ' ' + action.target + ' ' + item.key);
    return sound;
  }

  async function prepare(s,item) {
    const options = targets(item.gid), queries = new Map();
    for (const [id, binding] of Object.entries(item.config.slots)) {
      if (!options.some(o => o.id === id && o.name === binding.name)) continue;
      const slot = {sounds:[],next:0};
      item.ready.set(id,slot);
      for (const ref of binding.clips) {
        if (!stillCurrent(s)) return;
        if (!queries.has(ref.label)) queries.set(ref.label,library.query(item.key,ref.label));
        const result = await queries.get(ref.label);
        if (result.version !== ref.version || !stillCurrent(s)) continue;
        const line = result.lines.find(l => (l.skill === -1) === (id === 'dead') && l.clips.some(f => clipId(l,f) === ref.clip));
        const file = line?.clips.find(f => clipId(line,f) === ref.clip)?.[0];
        if (!file) continue;
        if (!s.files.has(file)) s.files.set(file,load(s,file));
        const sound = await s.files.get(file);
        if (sound && stillCurrent(s) && !slot.sounds.includes(sound)) slot.sounds.push(sound);
      }
    }
    if (stillCurrent(s)) log('配音就绪 ' + item.gid + ' ' + [...item.ready.values()].filter(x=>x.sounds.length).length + ' 项');
  }
  async function load(s,file) {
    const controller = new window.AbortController();
    s.pending.add(controller);
    const timeout = window.setTimeout(()=>controller.abort(),12000);
    try { return await client.load(file,controller.signal); }
    catch (error) { if (session === s) log('配音加载失败，保留原声 ' + file + ' ' + error.message); }
    finally { window.clearTimeout(timeout); s.pending.delete(controller); }
  }
  function reset() {
    const old = session;
    session = null;
    if (!old) return;
    old.release?.();
    for (const controller of old.pending) controller.abort();
    old.files.clear();
    old.items.length = 0;
  }
  function update() {
    const ctx = live();
    if (!ctx) return reset();
    const seat = ctx.seat;
    const items = [];
    for (const owner of [seat.General || seat.general,seat.General2 || seat.general2]) {
      const gid = Number(owner?.CardId);
      const choice = gid > 0 && selected(ctx.user,gid);
      if (choice) items.push({gid,owner,...choice,skills:getSkills(gid),ready:new Map()});
    }
    if (!items.length) return reset();
    if (session && stillCurrent(session) && session.items.length === items.length &&
      items.every((item,i)=>session.items[i].owner === item.owner && session.items[i].gid === item.gid &&
        session.items[i].config === item.config && session.items[i].skills === item.skills)) return;
    reset();
    const s = session = {...ctx,items,files:new Map(),pending:new Set()};
    s.release = client.attach(seat,action=>resolve(s,action));
    if (!s.release) { log('当前声音引擎不支持绑定，保留原声'); return; }
    for (const item of items) prepare(s,item).catch(e=>{ if (session === s) log('绑定读取失败 ' + e.message); });
  }
  function sync() {
    const enabled = active && Object.values(saved).some(row=>row.enabled);
    try { if (enabled) update(); else reset(); }
    catch (_) { reset(); }
    if (!session) {
      if (timer != null) window.clearInterval(timer);
      timer = null;
      return;
    }
    // Native seats and deputy generals can be rebuilt without reopening the picker.
    if (timer == null) timer = window.setInterval(sync,1000);
  }
  function attach() {
    if (active) return;
    active = true;
    unwatch = skins.observeVoice?.(sync);
    sync();
  }
  function detach() {
    active = false;
    unwatch?.();
    unwatch = null;
    sync();
  }
  return { attach, detach, sync, editor };
};
