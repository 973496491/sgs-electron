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
  let active = false, session, timer, unwatch;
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
      list.push({id:'skill:'+id, name, text:name+suffix, derived},
        {id:'hurt:'+id, name, text:name+' · 伤害'+suffix, derived});
    }
    return [...list, {id:'dead', name:'阵亡', text:'阵亡'}];
  }

  const nameKey = value => String(value || '').normalize('NFKC').trim();
  function automaticTargets(options) {
    const counts = new Map();
    for (const o of options) {
      if (!o.id.startsWith('skill:')) continue;
      const name = nameKey(o.name);
      counts.set(name,(counts.get(name) || 0) + 1);
    }
    return options.filter(o => o.id.startsWith('skill:') && !o.derived &&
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
      const name = nameKey(line.title);
      if (line.skill === -1) {
        for (const [file] of line.clips) death.add(file);
      } else if (line.skill > 0 && name) {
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
      let mode = '', pool = [];
      if (id === 'dead' && auto.sameName) {
        mode = '阵亡'; pool = death;
      } else if (eligible.has(option)) {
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
    const options = targets(gid);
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
      sync();
    }
    function match(line) {
      if (line.skill === -1) return options.find(o => o.id === 'dead');
      return automaticTargets(options).find(o => nameKey(o.name) === nameKey(line.title));
    }
    function allowed(line, target) {
      return target && (line.skill === -1) === (target.id === 'dead');
    }
    function bound(line,file,target) {
      return current().manual[target?.id]?.clips.some(c => c.clip === clipId(line,file) &&
        c.label === label && c.version === result.version);
    }
    function toggle(line,file,target) {
      if (!allowed(line,target)) throw Error('请选择相应的技能或阵亡');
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
      const count = result.lines.filter(l => !l.form && l.clips.length && match(l)).length;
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
    const item = s.items.find(i => i.owner === action.owner && i.gid === action.gid);
    if (!item || Number(item.owner.CardId) !== action.gid ||
      ![s.seat.General || s.seat.general,s.seat.General2 || s.seat.general2].includes(item.owner) ||
      selected(s.user,item.gid)?.config !== item.config) return;
    const slot = item.ready.get(action.target);
    if (!slot?.sounds.length) return;
    const sound = slot.manual ? slot.sounds[slot.next++ % slot.sounds.length]
      : pick(slot.sounds,action.target === 'dead' ? slot : item);
    log('局内取音 ' + item.gid + ' ' + action.target + ' ' + item.key + ' ' + slot.source);
    return sound;
  }

  function referencedFile(result,ref,id) {
    if (result.version !== ref.version) return;
    for (const line of result.lines) {
      if ((line.skill === -1) !== (id === 'dead')) continue;
      const file = line.clips.find(f=>clipId(line,f) === ref.clip);
      if (file) return file[0];
    }
  }

  async function prepare(s,item) {
    const options = targets(item.gid), queries = new Map();
    function query(label) {
      if (!queries.has(label)) queries.set(label,library.query(item.key,label));
      return queries.get(label);
    }
    const {auto} = item.config;
    const label = skins.label(item.gid);
    const useAuto = auto.sameName || auto.randomUnmatched || auto.randomTargets.length;
    const result = label && useAuto ? await query(label) : {lines:[]};
    if (!stillCurrent(s)) return;
    const entries = plans(options,item.config,result);
    const jobs = [];
    for (const {id,name} of options) {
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
    const enabled = active && saved && Object.values(saved).some(row=>row.enabled);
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
