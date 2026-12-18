// Manual choices and automatic rules are independent per account, OL general and worn source.
module.exports = function createTenYearVoiceBindings({ window, library, skins, client, getContext, manager, getSkills, log, random = Math.random }) {
  const storageKey = 'xcTenYearVoiceBindings.v2';
  const account = ctx => String(ctx?.account || ctx?.selfClientID || '');
  const keyOf = (user, gid, skin) => JSON.stringify([user, Number(gid), skin]);
  const clipId = (line, file) => JSON.stringify([line.source,line.conf,line.skill,line.form,line.slot,file[0]]);
  const safe = fn => { try { return fn(); } catch (_) { return null; } };
  const labelFor = gid => skins.label(gid) || '武将 ' + gid;
  const emptyAuto = () => ({sameName:false, randomUnmatched:false, randomTargets:[]});
  const configured = ({manual,auto}) => Object.keys(manual).length > 0 ||
    auto.sameName || auto.randomUnmatched || auto.randomTargets.length > 0;
  const nameKey = value => String(value || '').normalize('NFKC').trim();
  const lineKind = line => line.kind || (line.skill === -1 ? 'death' : 'skill');
  const cardTarget = title => 'card:' + nameKey(title);
  function targetKind(id) {
    if (id === 'dead') return 'death';
    if (id === 'victory') return 'victory';
    if (String(id).startsWith('card:')) return 'card';
    return 'skill';
  }
  // Card and victory targets only exist for lines in the current skin result or saved manual refs.
  function kindTargets(result, manual) {
    const list = [], seen = new Set();
    const add = target => { if (!seen.has(target.id)) { seen.add(target.id); list.push(target); } };
    for (const line of result?.lines || []) {
      const kind = lineKind(line), title = nameKey(line.title);
      if (kind === 'card' && title) {
        add({id:cardTarget(title),kind:'card',name:'卡牌 ' + title,text:'卡牌 ' + title});
      } else if (kind === 'victory') {
        add({id:'victory',kind:'victory',name:'胜利',text:'胜利'});
      }
    }
    for (const [id, binding] of Object.entries(manual || {})) {
      const kind = targetKind(id);
      if (kind !== 'card' && kind !== 'victory') continue;
      const title = kind === 'card' ? String(id).slice(5) : '胜利';
      const text = binding?.name || (kind === 'card' ? '卡牌 ' + title : '胜利');
      add({id,kind,name:text,text});
    }
    return list;
  }
  let active = false, session, timer, unwatch, victoryHook;
  function readProfiles() {
    const raw = window.localStorage.getItem(storageKey);
    const legacy = raw == null;
    const data = JSON.parse(legacy ? (window.localStorage.getItem('xcTenYearVoiceBindings.v1') ?? '{}') : raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('配音配置损坏');
    const entries = Object.entries(data).map(([key,profile]) => {
      const manual = legacy ? profile.slots : profile.manual;
      const auto = legacy ? emptyAuto() : profile.auto;
      if (typeof profile.enabled !== 'boolean' || !manual || typeof manual !== 'object' || Array.isArray(manual) ||
          !Object.values(manual).every(slot => typeof slot?.name === 'string' && Array.isArray(slot.clips) &&
            slot.clips.every(ref => typeof ref?.clip === 'string' && typeof ref.label === 'string')) ||
          typeof auto?.sameName !== 'boolean' || typeof auto.randomUnmatched !== 'boolean' ||
          !Array.isArray(auto.randomTargets)) throw Error('配音配置损坏');
      return [key,{enabled:profile.enabled,manual,auto}];
    });
    return Object.fromEntries(entries);
  }
  // An empty v2 map is authoritative even after clearing the last migrated profile.
  let saved = safe(readProfiles);

  function targets(gid) {
    const list = [];
    const skills = safe(() => getSkills(gid)) || [];
    for (const { id, name, derived } of skills) {
      const suffix = derived ? '（派生）' : '';
      list.push({id:'skill:'+id, kind:'skill', name, text:name+suffix, derived},
        {id:'hurt:'+id, kind:'skill', name, text:name+' · 伤害'+suffix, derived});
    }
    return [...list, {id:'dead', kind:'death', name:'阵亡', text:'阵亡'}];
  }

  function automaticTargets(options) {
    const counts = new Map();
    for (const o of options) {
      if ((o.kind || 'skill') !== 'skill' || !o.id.startsWith('skill:')) continue;
      const name = nameKey(o.name);
      counts.set(name,(counts.get(name) || 0) + 1);
    }
    return options.filter(o => (o.kind || 'skill') === 'skill' && o.id.startsWith('skill:') && !o.derived &&
      nameKey(o.name) && counts.get(nameKey(o.name)) === 1);
  }

  // Reserve same-name audio before any manual overrides, including shared file aliases.
  function plans(options, profile, result) {
    const {manual,auto} = profile;
    const eligible = new Set(automaticTargets(options));
    const names = new Set(options.filter(o=>o.id.startsWith('skill:')).map(o=>nameKey(o.name)));
    const all = new Set(), reserved = new Set(), death = new Set(), byName = new Map();
    for (const line of result.lines) {
      if (line.form) continue;
      const kind = lineKind(line);
      const name = nameKey(line.title);
      if (kind === 'death') {
        for (const [file] of line.clips) death.add(file);
      } else if (kind === 'skill' && line.skill > 0 && name) {
        if (!byName.has(name)) byName.set(name,new Set());
        for (const [file] of line.clips) {
          all.add(file);
          byName.get(name).add(file);
          if (names.has(name)) reserved.add(file);
        }
      }
    }
    const remaining = [...all].filter(file=>!reserved.has(file));
    const entries = new Map();
    for (const option of options) {
      const {id,name} = option;
      const kind = option.kind || targetKind(id);
      let mode = '', pool = [];
      if (kind === 'death' && auto.sameName) {
        mode = '阵亡'; pool = death;
      } else if (kind === 'skill' && eligible.has(option)) {
        const same = byName.get(nameKey(name));
        if (auto.randomTargets.includes(id)) {
          mode = '指定随机'; pool = all;
        } else if (auto.sameName && same?.size) {
          mode = '同名'; pool = same;
        } else if (auto.randomUnmatched && !same?.size) {
          mode = '随机补位'; pool = remaining;
        }
      }
      const binding = manual[id];
      entries.set(id,{mode, files:binding ? [] : [...pool], binding, eligible:eligible.has(option)});
    }
    return entries;
  }

  function pick(sounds, history) {
    const choices = sounds.length > 1 ? sounds.filter(sound=>sound !== history.last) : sounds;
    const sound = choices[Math.floor(random() * choices.length)];
    history.last = sound;
    return sound;
  }

  function editor(gid, skin, label, result) {
    const user = account(getContext()), key = keyOf(user,gid,skin);
    if (!user || !(Number(gid)>0)) return null;
    const options = [...targets(gid), ...kindTargets(result, saved?.[key]?.manual)];
    const ref = (line,file) => ({ label, clip:clipId(line,file), version:result.version });
    function current() {
      return saved?.[key] || {enabled:false,manual:{},auto:emptyAuto()};
    }
    function save(profile) {
      if (!active || account(getContext()) !== user) throw Error('当前账号已变化');
      const latest = readProfiles();
      if (JSON.stringify(latest[key]) !== JSON.stringify(saved?.[key])) throw Error('配音设置已变更，请重新加载');
      if (configured(profile)) latest[key] = profile;
      else delete latest[key];
      window.localStorage.setItem(storageKey, JSON.stringify(latest));
      saved = latest;
      if (profile.enabled && profile.manual?.victory?.clips?.length) preloadVictory(user,gid,skin,profile);
      sync();
    }
    function match(line) {
      const kind = lineKind(line);
      if (kind === 'death') return options.find(o => o.id === 'dead');
      if (kind === 'skill') return automaticTargets(options).find(o => nameKey(o.name) === nameKey(line.title));
      if (kind === 'card') return options.find(o => o.id === cardTarget(line.title));
      if (kind === 'victory') return options.find(o => o.id === 'victory');
    }
    function allowed(line, target) {
      if (!target) return false;
      const kind = lineKind(line), targetType = targetKind(target.id);
      if (kind === 'death') return targetType === 'death';
      if (kind === 'skill') return targetType === 'skill';
      if (kind === 'card') return targetType === 'card' && target.id === cardTarget(line.title);
      if (kind === 'victory') return targetType === 'victory';
      return false;
    }
    function bound(line,file,target) {
      return current().manual[target?.id]?.clips.some(c => c.clip === clipId(line,file) &&
        c.label === label && c.version === result.version);
    }
    function toggle(line,file,target) {
      if (!allowed(line,target)) throw Error('请选择相应的技能、阵亡或卡牌');
      const state = current(), manual = {...state.manual};
      const old = manual[target.id]?.clips || [];
      const remove = bound(line,file,target);
      const clips = remove ? old.filter(c => c.clip !== clipId(line,file) || c.label !== label || c.version !== result.version)
        : [...old, ref(line,file)];
      if (clips.length) manual[target.id] = { name:target.name, clips };
      else delete manual[target.id];
      save({...state,manual,enabled:remove ? state.enabled : true});
    }
    function clearManual(id) {
      const state = current(), manual = {...state.manual};
      delete manual[id];
      save({...state,manual});
    }
    function setAuto(change) {
      const state = current();
      const auto = {...state.auto, ...(!configured(state) && {sameName:true}), ...change};
      save({...state,auto,enabled:configured(state) ? state.enabled : true});
    }
    function bindMatching() {
      if (label !== labelFor(gid) || current().auto.sameName) return 0;
      const count = result.lines.filter(l => {
        if (l.form || !l.clips.length) return false;
        const kind = lineKind(l), target = match(l);
        return (kind === 'skill' || kind === 'death') && target && allowed(l,target);
      }).length;
      if (count) setAuto({sameName:true});
      return count;
    }
    return { options, name:labelFor(gid), current, match, allowed, bound, toggle, bindMatching,
      clearManual, setAuto, configured:()=>configured(current()),
      plans() {
        const entries = plans(options,current(),label === labelFor(gid) ? result : {lines:[]});
        for (const {id,name} of options) {
          const entry = entries.get(id);
          if (entry.binding) entry.invalid = entry.binding.clips.filter(ref =>
            entry.binding.name !== name || ref.version !== result.version ||
            (ref.label === label && !referencedFile(result,ref,id))).length;
        }
        return entries;
      },
      worn: () => String(skins.choice(gid)?.[0]) === skin,
      setEnabled: enabled => save({...current(),enabled}),
      clear: () => save({manual:{},auto:emptyAuto(),enabled:false}) };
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
    const key = String(row[0]), config = saved?.[keyOf(user,gid,key)];
    return config?.enabled ? {key,config} : null;
  }
  function stillCurrent(s) {
    if (session !== s) return false;
    const ctx = live();
    return ctx && ctx.scene === s.scene && ctx.seat === s.seat && ctx.user === s.user;
  }
  function resolve(s, action) {
    if (!stillCurrent(s)) return;
    const seatOwners = [s.seat.General || s.seat.general, s.seat.General2 || s.seat.general2];
    const card = String(action.target).startsWith('card:');
    const candidates = s.items.filter(i => seatOwners.includes(i.owner) && selected(s.user,i.gid)?.config === i.config);
    const item = card ? [candidates.find(i => i.owner === action.owner), ...candidates]
      .find(i => i && i.ready.get(action.target)?.sounds.length)
      : candidates.find(i => i.owner === action.owner && i.gid === action.gid);
    if (!item || (!card && Number(item.owner.CardId) !== action.gid) || !seatOwners.includes(item.owner)) return;
    const slot = item.ready.get(action.target);
    if (!slot?.sounds.length) return;
    const sound = slot.manual ? slot.sounds[slot.next++ % slot.sounds.length]
      : pick(slot.sounds, action.target === 'dead' ? slot : item);
    log('局内取音 ' + item.gid + ' ' + action.target + ' ' + item.key + ' ' + slot.source);
    return sound;
  }

  function referencedFile(result,ref,id) {
    if (!result || result.version !== ref.version) return;
    const kind = targetKind(id);
    for (const line of result.lines) {
      if (lineKind(line) !== kind) continue;
      if (kind === 'card' && cardTarget(line.title) !== id) continue;
      const file = line.clips.find(f=>clipId(line,f) === ref.clip);
      if (file) return file[0];
    }
  }

  async function prepare(s,item) {
    const {auto} = item.config;
    const label = skins.label(item.gid);
    const useAuto = auto.sameName || auto.randomUnmatched || auto.randomTargets.length;
    const extraManual = Object.keys(item.config.manual).some(id => {
      const kind = targetKind(id);
      return kind === 'card' || kind === 'victory';
    });
    const queries = new Map();
    function query(label) {
      if (!queries.has(label)) queries.set(label,library.query(item.key,label));
      return queries.get(label);
    }
    const result = label && (useAuto || extraManual) ? await query(label) : {lines:[]};
    if (!stillCurrent(s)) return;
    const options = [...targets(item.gid), ...kindTargets(result, item.config.manual)];
    const entries = plans(options,item.config,result);
    const jobs = [];
    for (const {id,name} of options) {
      // Victory sounds are preloaded by preloadVictory; the seat session never resolves them.
      if (id === 'victory') continue;
      const {mode,files,binding} = entries.get(id);
      if (binding) {
        if (binding.name !== name) continue;
        for (const ref of binding.clips) {
          const file = referencedFile(await query(ref.label),ref,id);
          if (!stillCurrent(s)) return;
          if (file && !files.includes(file)) files.push(file);
        }
      }
      if (!files.length) continue;
      const slot = {sounds:[],next:0,manual:!!binding,source:binding ? '手动' : mode};
      item.ready.set(id,slot);
      const loaded = [];
      files.forEach((file,index) => {
        if (!s.files.has(file)) s.files.set(file,load(s,file));
        jobs.push(s.files.get(file).then(sound => {
          if (!sound || !stillCurrent(s)) return;
          loaded[index] = sound;
          slot.sounds = loaded.filter(Boolean);
        }));
      });
    }
    await Promise.all(jobs);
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

  // Victory voices are loaded independently of the seat session so cleanup of a scene
  // cannot discard a pending result-window sound. Only detach/disable releases them.
  const victoryCache = new Map();
  const victoryKey = (user,gid,skin) => JSON.stringify([user,Number(gid),skin]);
  const victorySignature = config => {
    const clips = config?.manual?.victory?.clips;
    return Array.isArray(clips) && clips.length ?
      JSON.stringify(clips.map(c => [c.label,c.clip,c.version])) : '';
  };
  function victoryEntry(user,gid,skin) {
    const key = victoryKey(user,gid,skin);
    let entry = victoryCache.get(key);
    if (!entry) {
      entry = {sounds:new Map(),jobs:new Map(),pending:new Set(),signature:'',last:null};
      victoryCache.set(key,entry);
    }
    return entry;
  }
  function resetVictoryEntry(entry) {
    for (const controller of entry.pending) controller.abort();
    entry.pending.clear();
    entry.jobs.clear();
    entry.sounds.clear();
  }
  async function loadVictory(entry,file) {
    if (entry.sounds.has(file)) return;
    if (entry.jobs.has(file)) return entry.jobs.get(file);
    const controller = new window.AbortController();
    entry.pending.add(controller);
    const timeout = window.setTimeout(()=>controller.abort(),12000);
    const job = client.load(file,controller.signal).then(sound => {
      if (entry.pending.has(controller) && sound) entry.sounds.set(file,sound);
    }).catch(error => {
      if (entry.pending.has(controller)) log('胜利配音加载失败，保留原声 ' + file + ' ' + error.message);
    }).finally(() => {
      window.clearTimeout(timeout);
      entry.pending.delete(controller);
      entry.jobs.delete(file);
    });
    entry.jobs.set(file,job);
    return job;
  }
  function preloadVictory(user,gid,skin,config) {
    const signature = victorySignature(config);
    if (!signature) return null;
    const entry = victoryEntry(user,gid,skin);
    if (entry.signature !== signature) {
      resetVictoryEntry(entry);
      entry.signature = signature;
      entry.scanned = false;
      entry.last = null;
    }
    if (entry.scanned) return entry;
    entry.scanned = true;
    const binding = config?.manual?.victory;
    for (const ref of binding.clips) {
      const p = safe(() => library.query(String(skin),ref.label));
      Promise.resolve(p).then(result => {
        if (entry.signature !== signature) return;
        const file = referencedFile(result,ref,'victory');
        if (file) return loadVictory(entry,file);
      }).catch(error => {
        if (entry.signature === signature) {
          entry.scanned = false;
          log('胜利配音目录不可用 ' + gid + ' ' + error.message);
        }
      });
    }
    return entry;
  }
  function resolveVictory(info) {
    if (!active || !info) return null;
    const ctx = getContext(), user = account(ctx);
    const mvp = info.mvp, seat = ctx?.selfSeat, scene = ctx?.scene;
    if (!user || !mvp || !seat || seat.IsSelf !== true || seat.destroyed) return null;
    if (scene?.IsReplay || scene?.replayBar || scene?.IsViewer || scene?.SelfSeatUi?.viewer) return null;
    const game = safe(() => manager('GameContext'));
    if (game?.IsViewer || game?.IsMatchOB || game?.IsPokerDDZ || game?.IsViewerOrReplay?.()) return null;
    const seatId = Number(mvp.SeatID), gid = Number(mvp.GeneralId);
    const seatIndex = Number(seat.Index ?? seat.index);
    if (!Number.isSafeInteger(seatId) || !Number.isSafeInteger(seatIndex) || seatId !== seatIndex || !(gid > 0)) return null;
    const owners = [seat.General || seat.general, seat.General2 || seat.general2].filter(Boolean);
    if (!owners.some(owner => Number(owner.CardId) === gid)) return null;
    const choice = selected(user,gid);
    if (!choice) return null;
    const signature = victorySignature(choice.config);
    if (!signature) return null;
    const entry = victoryEntry(user,gid,choice.key);
    if (entry.signature !== signature) preloadVictory(user,gid,choice.key,choice.config);
    if (entry.signature !== signature || !entry.sounds.size) return null;
    const sounds = [...entry.sounds.values()].filter(sound => sound?.loaded && sound.audioBuffer);
    if (!sounds.length) return null;
    const sound = pick(sounds, entry);
    log('胜利语音 ' + gid + ' ' + choice.key + ' ' + sound.url);
    return sound;
  }
  function syncVictoryHook() {
    const needed = !!active && !!saved && Object.values(saved).some(row =>
      row.enabled && row.manual?.victory?.clips?.length);
    if (needed) {
      if (!victoryHook && typeof client.watchVictory === 'function') {
        const release = client.watchVictory(resolveVictory);
        if (release) victoryHook = release;
      }
    } else if (victoryHook) {
      const release = victoryHook;
      victoryHook = null;
      safe(() => release());
    }
  }
  function releaseVictory() {
    if (victoryHook) {
      const release = victoryHook;
      victoryHook = null;
      safe(() => release());
    }
    for (const entry of victoryCache.values()) resetVictoryEntry(entry);
    victoryCache.clear();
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
    for (const item of items) if (victorySignature(item.config)) preloadVictory(ctx.user,item.gid,item.key,item.config);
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
    const enabled = active && saved && Object.values(saved).some(row=>row.enabled);
    try { if (enabled) update(); else reset(); }
    catch (_) { reset(); }
    syncVictoryHook();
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
    releaseVictory();
    sync();
  }
  return { attach, detach, sync, editor, victory: resolveVictory };
};
