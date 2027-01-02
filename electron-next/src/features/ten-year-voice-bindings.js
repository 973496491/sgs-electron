// Manual choices and automatic rules are independent per account, OL general and worn source.
module.exports = function createTenYearVoiceBindings({ window, otherStorage, library, skins, client, getContext, manager, getSkills, getOlLines, log, random = Math.random }) {
  const storageKey = 'xcTenYearVoiceBindings.v2';
  const account = ctx => String(ctx?.account || ctx?.selfClientID || '');
  const keyOf = (user, gid, skin) => JSON.stringify([user, Number(gid), skin]);
  const clipId = (line, file) => JSON.stringify([line.source,line.conf,line.skill,line.form,line.slot,file[0]]);
  const safe = fn => { try { return fn(); } catch (_) { return null; } };
  const labelFor = gid => skins.label(gid) || '武将 ' + gid;
  // No persisted record means automatic. An explicit stop must survive an empty manual list.
  const defaultAuto = () => ({sameName:true, randomUnmatched:true, randomTargets:[]});
  const defaults = {enabled:true,manual:{},auto:defaultAuto()};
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
    return parseProfiles(data,legacy);
  }
  function parseProfiles(data,legacy) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('配音配置损坏');
    const entries = Object.entries(data).map(([key,profile]) => {
      const manual = legacy ? profile.slots : profile.manual;
      const auto = legacy ? defaultAuto() : profile.auto;
      if (typeof profile.enabled !== 'boolean' || !manual || typeof manual !== 'object' || Array.isArray(manual) ||
          !Object.values(manual).every(slot => typeof slot?.name === 'string' && Array.isArray(slot.clips) &&
            slot.clips.every(ref => typeof ref?.clip === 'string' && typeof ref.label === 'string')) ||
          typeof auto?.sameName !== 'boolean' || typeof auto.randomUnmatched !== 'boolean' ||
          !Array.isArray(auto.randomTargets) || !auto.randomTargets.every(id=>typeof id === 'string') ||
          (profile.autoPolicy != null && profile.autoPolicy !== 1)) throw Error('配音配置损坏');
      // Old false values were also the implicit defaults. Only new writes record explicit opt-outs.
      const effective = profile.autoPolicy === 1 ? auto : {...defaultAuto(),randomTargets:auto.randomTargets};
      return [key,{enabled:profile.enabled,manual,auto:effective,autoPolicy:1}];
    });
    return Object.fromEntries(entries);
  }
  // An empty v2 map is authoritative even after clearing the last migrated profile.
  let saved = safe(readProfiles);

  // Other-player defaults are client-wide. Snapshot at reveal; editing a live
  // slot publishes only that skin, never the other slots' in-match overrides.
  const otherKey=gid=>'xcOtherSeatVoices.v1:'+gid;
  function readOtherProfiles(gid) {
    const raw=(otherStorage || window.localStorage).getItem(otherKey(gid));
    const profiles=parseProfiles(JSON.parse(raw ?? '{}'),false);
    for (const profile of Object.values(profiles)) delete profile.manual.victory;
    return profiles;
  }
  function newSlot(target) {
    let profiles;
    try { profiles=readOtherProfiles(target.id); }
    catch (error) { log('读取他人配音失败 '+target.id+' '+error.message); }
    return {target,profiles:new Map(Object.entries(profiles || {}))};
  }
  function saveOther(slot,skin,profile) {
    if (!validSlot(slot)) throw Error('座位已变化');
    const gid=slot.target.id;
    // Merge with current storage so an old slot cannot revert edits to another skin.
    const latest=readOtherProfiles(gid);
    const next={...profile,autoPolicy:1};
    (otherStorage || window.localStorage).setItem(otherKey(gid),JSON.stringify({...latest,[skin]:next}));
    slot.profiles.set(skin,next);
    syncOtherSeat(slot.target.seat);
    syncGrants();
  }

  function targets(gid) {
    const list = [];
    const skills = safe(() => getSkills(gid)) || [];
    for (const { id, name, derived } of skills) {
      const duplicate = skills.some(other=>other.id!==id && nameKey(other.name)===nameKey(name));
      const suffix = (derived ? '（派生）' : '') + (duplicate ? ' #'+id : '');
      list.push({id:'skill:'+id, kind:'skill', name, text:name+suffix, derived},
        {id:'hurt:'+id, kind:'skill', name, text:name+' · 伤害'+suffix, derived});
    }
    return [...list, {id:'dead', kind:'death', name:'阵亡', text:'阵亡'}];
  }

  function automaticTargets(options) {
    return options.filter(o => o.kind === 'skill' && o.id.startsWith('skill:'));
  }

  // Reserve same-name audio before any manual overrides, including shared file aliases.
  function plans(options, profile, result) {
    const {manual,auto} = profile;
    const eligible = new Set(automaticTargets(options));
    const names = new Set([...eligible].map(o=>nameKey(o.name)));
    const all = new Set(), reserved = new Set(), death = new Set(), byName = new Map();
    for (const line of result.lines) {
      if (line.form && line.form!==result.selectedForm) continue;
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
      const same = eligible.has(option) ? byName.get(nameKey(name)) : null;
      let mode = '', pool = [];
      if (kind === 'death' && auto.sameName) {
        mode = '阵亡'; pool = death;
      } else if (kind === 'skill' && eligible.has(option)) {
        if (auto.randomTargets.includes(id)) {
          mode = '指定随机'; pool = all;
        } else if (auto.sameName && same?.size) {
          mode = '同名'; pool = same;
        } else if (auto.randomUnmatched && !same?.size) {
          mode = remaining.length ? '随机补位' : '全池随机';
          pool = remaining.length ? remaining : all;
        }
      }
      const binding = manual[id];
      entries.set(id,{mode, files:binding ? [] : [...pool], binding, eligible:eligible.has(option),
        canRandom:eligible.has(option) && all.size>0,
        canMatch:kind==='death' ? death.size>0 : !!same?.size});
    }
    return entries;
  }

  function pick(sounds, history) {
    const choices = sounds.length > 1 ? sounds.filter(sound=>sound !== history.last) : sounds;
    const sound = choices[Math.floor(random() * choices.length)];
    history.last = sound;
    return sound;
  }

  function editor(gid, skin, label, result, slot) {
    const user = account(getContext()), key = keyOf(user,gid,skin);
    if ((!slot && !user) || !(Number(gid)>0)) return null;
    const profile = () => slot ? slot.profiles.get(skin) : saved?.[key];
    const options = [...targets(gid), ...kindTargets(result, profile()?.manual)
      .filter(o => !slot || o.id !== 'victory')];
    for (const [id,binding] of Object.entries(profile()?.manual || {})) {
      if (!options.some(o=>o.id===id)) options.push({id,name:binding.name,text:binding.name+'（目标失效）',kind:'missing'});
    }
    const ref = (line,file) => ({ label, clip:clipId(line,file), version:result.version });
    function current() {
      return slot || saved ? profile() || defaults : {...defaults,enabled:false};
    }
    function save(profile) {
      if (slot) return saveOther(slot,skin,profile);
      if (!active || account(getContext()) !== user) throw Error('当前账号已变化');
      if (!saved) throw Error('配音配置损坏');
      const latest = readProfiles();
      if (JSON.stringify(latest[key]) !== JSON.stringify(saved?.[key])) throw Error('配音设置已变更，请重新加载');
      // An edit in the preview must not throw away a different skin's in-flight preload.
      for (const other of Object.keys(latest)) {
        if (other!==key && JSON.stringify(latest[other])===JSON.stringify(saved[other])) latest[other]=saved[other];
      }
      latest[key] = {enabled:profile.enabled,manual:profile.manual,auto:profile.auto,autoPolicy:1};
      window.localStorage.setItem(storageKey, JSON.stringify(latest));
      saved = latest;
      if (profile.enabled && profile.manual?.victory?.clips?.length) {
        const source=sourceFor(gid);
        preloadVictory(user,gid,skin,profile,source?.key===skin ? source.revision : 0);
      } else if (victoryCache.has(key)) {
        resetVictoryEntry(victoryCache.get(key));
        victoryCache.delete(key);
      }
      sync();
    }
    function match(line) {
      const kind = lineKind(line);
      if (kind === 'death') return options.find(o => o.id === 'dead');
      if (kind === 'skill') {
        const matches=automaticTargets(options).filter(o=>nameKey(o.name)===nameKey(line.title));
        return matches.length===1 ? matches[0] : undefined;
      }
      if (kind === 'card') return options.find(o => o.id === cardTarget(line.title));
      if (kind === 'victory') return options.find(o => o.id === 'victory');
    }
    function allowed(line, target) {
      if (!target || target.kind==='missing') return false;
      const kind = lineKind(line), targetType = targetKind(target.id);
      if (kind === 'death') return targetType === 'death';
      if (kind === 'skill') return targetType === 'skill';
      if (kind === 'card') return targetType === 'card' && target.id === cardTarget(line.title);
      if (kind === 'victory') return targetType === 'victory';
      return false;
    }
    function bound(line,file,target) {
      return current().manual[target?.id]?.clips.some(c => c.label===label &&
        matchesReference(result,c,target.id,line,file));
    }
    function toggle(line,file,target) {
      if (!allowed(line,target)) throw Error('请选择相应的技能、阵亡或卡牌');
      const state = current(), manual = {...state.manual};
      const old = manual[target.id]?.clips || [];
      const remove = bound(line,file,target);
      const clips = remove ? old.filter(c => c.label!==label || !matchesReference(result,c,target.id,line,file))
        : [...old, ref(line,file)];
      if (clips.length) manual[target.id] = { name:target.name, clips };
      else delete manual[target.id];
      save({...state,manual});
    }
    function clearManual(id) {
      const state = current(), manual = {...state.manual};
      delete manual[id];
      save({...state,manual});
    }
    function setAuto(change) {
      const state = current();
      save({...state,auto:{...state.auto,...change}});
    }
    function bindMatching() {
      if (current().auto.sameName) return 0;
      const names=new Set(automaticTargets(options).map(o=>nameKey(o.name)));
      const count = result.lines.filter(l => {
        if ((l.form && l.form!==result.selectedForm) || !l.clips.length) return false;
        const kind = lineKind(l);
        return kind==='death' || (kind==='skill' && l.skill>0 && names.has(nameKey(l.title)));
      }).length;
      if (count) setAuto({sameName:true});
      return count;
    }
    return { options, name:labelFor(gid), current, match, allowed, bound, toggle, bindMatching,
      clearManual, setAuto, configured:()=>!!profile(), writable:()=>slot ? validSlot(slot) : !!saved,
      plans() {
        const entries = plans(options,current(),result);
        for (const {id,name,kind} of options) {
          const entry = entries.get(id);
          if (entry.binding) entry.invalid = entry.binding.clips.filter(ref =>
            kind==='missing' || entry.binding.name !== name ||
            (ref.label===label ? !referencedFile(result,ref,id) : !compatibleVersion(result,ref))).length;
        }
        return entries;
      },
      worn: () => (slot ? bridge.voiceSource(slot.target) : sourceFor(gid))?.key === skin,
      wornPage: () => (slot ? bridge.voiceSource(slot.target) : sourceFor(gid))?.label,
      setEnabled: enabled => save({...current(),enabled}),
      clear: () => save({manual:{},auto:defaultAuto(),enabled:false}) };
  }

  function live(other=false) {
    if (!active) return;
    const ctx = getContext(), scene = ctx?.scene, seat = ctx?.selfSeat;
    if (!scene || scene.destroyed || scene.replayBar || scene.IsReplay || scene.IsViewer || scene.SelfSeatUi?.viewer || !seat ||
        seat.IsSelf !== true || seat.destroyed || (!other && !account(ctx))) return;
    const game = manager('GameContext');
    if (game?.IsViewer || game?.IsMatchOB || game?.IsPokerDDZ || game?.IsViewerOrReplay?.() ||
        (game?.SelfSeat && game.SelfSeat !== seat) || (scene.SelfSeatUi?.seat && scene.SelfSeatUi.seat !== seat)) return;
    if (!game && scene.Manager?.SelfSeat !== seat && scene.SelfSeatUi?.seat !== seat) return;
    return { user:account(ctx), scene, seat };
  }
  function sourceFor(gid) {
    if (skins.voiceSource) return skins.voiceSource(gid);
    const row=skins.choice?.(gid);
    return row && {key:String(row[0]),label:skins.label(gid)};
  }
  function olChoice(gid,source) {
    const lines=getOlLines?.();
    if (!lines || !source) return;
    const sm=manager('GeneralSkinManager');
    const vo=source.id && sm?.GetGeneralSkinBySkinID?.(source.id);
    const origin=Number(vo?.generalID) || gid;
    let id=source.id;
    if (!id) {
      const settings=manager('SettingManager')?.SoundSets ||
        sm?.constructor?.managerList?.find?.(entry=>entry?.SoundSets)?.SoundSets;
      id=(settings?.SoundFileName ?? safe(()=>window.localStorage.getItem('soundFileName')))==='Sound' ? -2 : -1;
    }
    const style=vo?.IsManyStateDyskin ? Number(source.form)||1 : 0;
    return {ol:true,key:'ol:'+id+':'+style,revision:lines,config:defaults,origin,id,style};
  }
  function selected(user,gid) {
    const source=sourceFor(gid);
    if (!source) return olChoice(gid,skins.olVoice?.(gid));
    if (!saved) return;
    const config=saved[keyOf(user,gid,source.key)] || defaults;
    return config.enabled ? {...source,config} : null;
  }
  function sameChoice(item,choice) {
    return !!choice && choice.key===item.key && choice.label===item.label &&
      choice.revision===item.revision && choice.config===item.config;
  }
  function stillCurrent(s,item) {
    if (s.other) return otherSessions.get(s.seat) === s &&
      (!item || (s.items.includes(item) && validSlot(item.slot) && sameChoice(item,otherChoice(item.slot))));
    if (session !== s) return false;
    const ctx = live();
    if (!ctx || ctx.scene !== s.scene || ctx.seat !== s.seat || ctx.user !== s.user) return false;
    if (!item) return true;
    return (item.owner===(s.seat.General || s.seat.general) || item.owner===(s.seat.General2 || s.seat.general2)) &&
      Number(item.owner.CardId)===item.gid && sameChoice(item,selected(s.user,item.gid));
  }
  function resolve(s, action) {
    if (!stillCurrent(s)) return;
    const seatOwners = [s.seat.General || s.seat.general, s.seat.General2 || s.seat.general2];
    const card = String(action.target).startsWith('card:');
    const candidates = s.items.filter(i => seatOwners.includes(i.owner) && Number(i.owner.CardId)===i.gid &&
      sameChoice(i,selected(s.user,i.gid)));
    const item = card ? [candidates.find(i => i.owner === action.owner), ...candidates]
      .find(i => i && i.ready.get(action.target)?.sounds.length)
      : candidates.find(i => i.owner === action.owner && i.gid === action.gid);
    if (!item || (!card && Number(item.owner.CardId) !== action.gid) || !seatOwners.includes(item.owner)) return;
    return nextSound(item,action);
  }
  function nextSound(item,action) {
    const slot = item.ready.get(action.target);
    if (!slot?.sounds.length) return;
    if (item.ol && action.originalUrl) {
      const path=String(action.originalUrl).split(/[?#]/)[0];
      if (slot.files.some(file=>path.endsWith('/'+file.slice(3)))) return;
      const variant=path.match(/(skill\d+_\d+(?:_\d+)?|dead\d+(?:_\d+)?)\.mp3$/i)?.[1];
      const exact=variant && slot.sounds.find(sound=>sound.url.endsWith(variant+'.mp3'));
      if (exact) return exact;
    }
    const sound = slot.manual ? slot.sounds[slot.next++ % slot.sounds.length]
      : pick(slot.sounds, action.target === 'dead' ? slot : item);
    const t=item.slot?.target;
    log((t ? '他人局内取音 '+t.key+' ' : '局内取音 ') + item.gid + ' ' + action.target + ' ' + item.key + ' ' + slot.source);
    return sound;
  }

  // A release can renumber ConfID even when the original file, skin, skill,
  // form and slot have not changed. Keep the stored reference untouched.
  function compatibleVersion(result,ref) {
    if (result.version===ref.version) return true;
    const ten=/^[a-f0-9]{1,32}:[a-f0-9]{1,32}$/i, mobile=/^\d{6,12}$/;
    return [ten,mobile].some(pattern=>pattern.test(ref.version) && pattern.test(result.version));
  }
  function resolveReference(result,ref,id) {
    if (!result || !compatibleVersion(result,ref)) return;
    const kind=targetKind(id), previous=safe(()=>JSON.parse(ref.clip));
    if (!Array.isArray(previous) || previous.length!==6) return;
    const [source,conf,skill,form,slot,path]=previous;
    let match;
    for (const line of result.lines) {
      if (lineKind(line)!==kind || line.source!==source || line.skill!==skill ||
          line.form!==form || line.slot!==slot || (kind==='card' && cardTarget(line.title)!==id)) continue;
      const file=line.clips.find(f=>f[0]===path);
      if (!file) continue;
      if (line.conf===conf) return {line,file};
      if (result.version!==ref.version && typeof source==='number') {
        if (match) return;
        match={line,file};
      }
    }
    return match;
  }
  function matchesReference(result,ref,id,line,file) {
    const resolved=resolveReference(result,ref,id);
    return resolved?.line===line && resolved.file[0]===file[0];
  }
  function referencedFile(result,ref,id) {
    return resolveReference(result,ref,id)?.file[0];
  }

  async function prepare(s,item) {
    if (item.ol) {
      const jobs=[];
      const lines=item.revision(item.gid,item.origin,item.id,item.style,item.skills);
      for (const [target,files] of lines) {
        const slot={sounds:[],source:'OL',files};
        item.ready.set(target,slot);
        for (const file of files) {
          if (!s.other && !s.files.has(file)) s.files.set(file,load(s,file));
          jobs.push((s.other ? otherFile(s,item,file) : s.files.get(file)).then(sound=>{
            if (sound && stillCurrent(s,item)) slot.sounds.push(sound);
          }));
        }
      }
      await Promise.all(jobs);
      return;
    }
    const {auto} = item.config;
    const label = item.label;
    const useAuto = auto.sameName || auto.randomUnmatched || auto.randomTargets.length;
    const extraManual = Object.keys(item.config.manual).some(id => {
      const kind = targetKind(id);
      return kind === 'card' || kind === 'victory';
    });
    const queries = new Map();
    function query(label) {
      if (!queries.has(label)) queries.set(label,Promise.resolve().then(()=>library.query(item.key,label)).catch(error=>{
        if (stillCurrent(s)) log('配音查询失败 '+item.key+' '+label+' '+error.message);
        return {lines:[]};
      }));
      return queries.get(label);
    }
    if (!label && useAuto) log('穿戴来源页不明确，请重新选择皮肤 '+item.key);
    const result = label && (useAuto || extraManual) ? await query(label) : {lines:[]};
    if (!stillCurrent(s,item)) return;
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
          if (!stillCurrent(s,item)) return;
          if (file && !files.includes(file)) files.push(file);
        }
      }
      if (!files.length) continue;
      const slot = {sounds:[],next:0,manual:!!binding,source:binding ? '手动' : mode};
      item.ready.set(id,slot);
      const loaded = [];
      files.forEach((file,index) => {
        if (!s.other && !s.files.has(file)) s.files.set(file,load(s,file));
        const loading=s.other ? otherFile(s,item,file) : s.files.get(file);
        jobs.push(loading.then(sound => {
          if (!sound || !stillCurrent(s,item)) return;
          loaded[index] = sound;
          slot.sounds = loaded.filter(Boolean);
        }));
      });
    }
    await Promise.all(jobs);
    if (stillCurrent(s,item)) log('配音就绪 ' + item.gid + ' ' + [...item.ready.values()].filter(x=>x.sounds.length).length + ' 项');
  }
  async function load(s,file,controller = new window.AbortController()) {
    s.pending.add(controller);
    const timeout = window.setTimeout(()=>controller.abort(),12000);
    try { return await client.load(file,controller.signal); }
    catch (error) { if (stillCurrent(s)) log('配音加载失败，保留原声 ' + file + ' ' + error.message); }
    finally { window.clearTimeout(timeout); s.pending.delete(controller); }
  }
  function reset() {
    const old = session;
    session = null;
    disposeSession(old);
  }
  function disposeSession(old) {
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
  const victorySignature = (config,revision=0) => {
    const clips = config?.manual?.victory?.clips;
    return Array.isArray(clips) && clips.length ?
      JSON.stringify([revision,clips.map(c => [c.label,c.clip,c.version])]) : '';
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
    entry.signature='';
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
      if (entry.jobs.get(file)===job) entry.jobs.delete(file);
    });
    entry.jobs.set(file,job);
    return job;
  }
  function preloadVictory(user,gid,skin,config,revision) {
    const signature = victorySignature(config,revision);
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
    const signature = victorySignature(choice.config,choice.revision);
    if (!signature) return null;
    const entry = victoryEntry(user,gid,choice.key);
    if (entry.signature !== signature) preloadVictory(user,gid,choice.key,choice.config,choice.revision);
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
    for (const item of items) if (item.config.manual.victory) preloadVictory(ctx.user,item.gid,item.key,item.config,item.revision);
    if (session && stillCurrent(session) && session.items.length === items.length &&
      items.every((item,i)=>session.items[i].owner === item.owner && session.items[i].gid === item.gid &&
        sameChoice(session.items[i],item) && session.items[i].skills === item.skills)) return;
    reset();
    const s = session = {...ctx,items,files:new Map(),pending:new Set()};
    s.release = client.attach(seat,action=>resolve(s,action));
    if (!s.release) { reset(); log('当前声音引擎不支持绑定，保留原声'); return; }
    for (const item of items) prepare(s,item).catch(e=>{ if (session === s) log('绑定读取失败 ' + e.message); });
  }
  function sync() {
    const enabled = active && saved;
    try { if (enabled) update(); else reset(); }
    catch (error) { reset(); log?.('配音同步失败，保留原声 '+error.message); }
    syncVictoryHook();
    syncGrants();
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
    if (!saved) saved=safe(readProfiles);
    active = true;
    unwatch = skins.observeVoice?.(sync);
    sync();
  }
  function detach() {
    active = false;
    refreshOthers([]);
    unwatch?.();
    unwatch = null;
    releaseVictory();
    sync();
  }
  // Independent live slots. A seat shares one subscription across both slots.
  const slots=new Map(), otherSessions=new Map(), queue=[];
  let bridge, loading=0;
  // Both generals can use the same file. Retiring one must not abort the
  // other's pending decode or discard its rotation and delayed actions.
  function otherFile(s,item,file) {
    let job=s.files.get(file);
    if (!job) {
      job={s,file,users:new Set(),controller:new window.AbortController()};
      job.promise=new Promise(done=>{job.done=done;});
      s.files.set(file,job);
      queue.push(job);
    }
    job.users.add(item);
    pump();
    return job.promise;
  }
  function releaseUnusedFiles(s) {
    for (const [file,job] of s.files) {
      for (const item of job.users) if (!s.items.includes(item)) job.users.delete(item);
      if (job.users.size) continue;
      s.files.delete(file);
      if (s.pending.has(job.controller)) job.controller.abort();
      const index=queue.indexOf(job);
      if (index!==-1) {
        queue.splice(index,1);
        job.done();
      }
    }
  }
  function pump() {
    while (loading<4 && queue.length) {
      const {s,file,done,controller}=queue.shift();
      if (!stillCurrent(s)) { done(); continue; }
      loading++;
      load(s,file,controller).then(done,()=>done()).finally(()=>{ loading--; pump(); });
    }
  }
  function validSlot(slot) {
    const t=slot.target, ctx=live(true);
    return !!ctx && ctx.scene===t.scene && ctx.seat===t.self &&
      slots.get(t.key)===slot && !!bridge.current(t);
  }
  function otherChoice(slot) {
    const source=bridge.voiceSource(slot.target);
    if (source?.ol) return olChoice(slot.target.id,source);
    if (!source) return;
    const config=slot.profiles.get(source.key) || defaults;
    if (config.enabled) return {...source,config};
  }
  function otherItem(s,action) {
    return s.items.find(i=>i.owner===action.owner && i.gid===action.gid &&
      Number(i.owner.CardId)===i.gid && stillCurrent(s,i));
  }
  function syncOtherSeat(seat) {
    let s=otherSessions.get(seat);
    const items=[], added=[];
    for (const slot of slots.values()) {
      const t=slot.target;
      if (t.seat!==seat) continue;
      const choice=safe(()=>otherChoice(slot));
      if (!choice) continue;
      const skills=getSkills(t.id);
      const previous=s?.items.find(i=>i.slot===slot && i.skills===skills && sameChoice(i,choice));
      if (previous) items.push(previous);
      else {
        const item={slot,owner:t.general,gid:t.id,...choice,skills,ready:new Map()};
        items.push(item);
        added.push(item);
      }
    }
    if (s) {
      if (!added.length && items.length===s.items.length) return;
      s.items=items;
      releaseUnusedFiles(s);
      if (!items.length) {
        otherSessions.delete(seat);
        disposeSession(s);
        return;
      }
    } else {
      if (!items.length) return;
      s={other:true,seat,items,files:new Map(),pending:new Set()};
      s.release=client.attachOther(seat,(action,item)=>nextSound(item,action),action=>otherItem(s,action));
      if (!s.release) return;
      otherSessions.set(seat,s);
    }
    for (const item of added) prepare(s,item).catch(e=>{
      if (stillCurrent(s,item)) log('他人配音读取失败 '+e.message);
    });
  }
  function refreshOthers(targets) {
    const ctx=active && targets.length && safe(()=>live(true));
    const current=new Map();
    if (ctx) for (const t of targets) {
      if (t.scene!==ctx.scene || t.self!==ctx.seat) continue;
      const old=slots.get(t.key);
      current.set(t.key,old && bridge.matches(old.target,t) ? old : newSlot(t));
    }
    slots.clear();
    for (const [key,slot] of current) slots.set(key,slot);
    const seats=new Set(otherSessions.keys());
    for (const slot of slots.values()) seats.add(slot.target.seat);
    for (const seat of seats) syncOtherSeat(seat);
    syncGrants();
    pump();
  }
  // Recipients need no local portrait. Track the actual granted object, not just its ID.
  const receivers=new Map();
  function table(ctx) {
    if (!ctx || getContext()?.matchActive===false || ctx.scene.Manager?.IsGameOver ||
        !Array.isArray(ctx.scene.seatContainer?.seatUIs)) return [];
    const seats=new Set([ctx.seat]);
    for (const ui of ctx.scene.seatContainer.seatUIs) {
      const seat=ui?.Seat ?? ui?.seat;
      if (seat && !ui.destroyed && !seat.destroyed && !seat.IsNameless && seat.IsFull!==false &&
          !seat.IsSelf && [0,1].some(i=>seat.IsFaceUp?.(i)===true)) seats.add(seat);
    }
    return [...seats];
  }
  function visible(seat) {
    return [seat.General||seat.general,seat.General2||seat.general2].filter((g,i)=>
      g && !g.IsShibing && (seat.IsSelf ? seat.IsFaceUp?.(i)!==false : seat.IsFaceUp?.(i)===true));
  }
  function watchRecipient(ctx,seat) {
    const sources=new WeakMap(), clientId=seat.PlayerInfo?.ClientId;
    function add(gid,count,ids,flags,from) {
      const msg=manager('GameContext')?.LastUseSpellMsg;
      if (!msg || !from || Number(msg.SpellID)!==Number(from) || !msg.DestSeatIDs?.includes(seat.Index)) return;
      const source=table(ctx).find(s=>s.Index===msg.SeatID);
      if (!source || source===seat) return;
      for (const id of ids.slice(0,count)) {
        const skill=seat.GetGeneralSkill?.(id,gid);
        if (skill && Number(skill.FromSkillId)===Number(from))
          sources.set(skill,{source,gid:Number(msg.GeneralID),owners:visible(source),clientId:source.PlayerInfo?.ClientId});
      }
    }
    function find(skill) {
      const now=live(true);
      if (!now || now.scene!==ctx.scene || now.user!==ctx.user || now.seat!==ctx.seat ||
          seat.PlayerInfo?.ClientId!==clientId || seat.GetGeneralSkill?.(skill.ID)!==skill) return;
      const id=Number(skill.ID), from=Number(skill.FromSkillId)||0;
      const own=visible(seat);
      if (!own.length || own.some(g=>getSkills(g.CardId)?.some(t=>t.id===id && !t.derived))) return;
      const attached=own.find(g=>g.GetSkill?.(id)===skill);
      if (!(seat.SkillsOnSeat||seat.skillsOnSeat)?.includes(skill) &&
          !(attached && (from || attached.IsinAddServerSkill?.(id)))) return;
      const seats=table(now), recorded=sources.get(skill);
      if (!seats.includes(seat)) return;
      const candidates=[];
      for (const source of seats) {
        if (source===seat || (recorded && (recorded.source!==source ||
            source.PlayerInfo?.ClientId!==recorded.clientId))) continue;
        for (const owner of visible(source)) {
          if (recorded && (!recorded.owners.includes(owner) || recorded.gid && recorded.gid!==Number(owner.CardId))) continue;
          const skills=getSkills(owner.CardId);
          if (skills?.some(t=>t.id===id) && (!from || skills.some(t=>t.id===from)))
            candidates.push({source,owner});
        }
      }
      if (candidates.length!==1) return;
      const {source,owner}=candidates[0];
      const s=source===now.seat ? session : otherSessions.get(source);
      if (!s || s.seat!==source || source.HuaShenCard) return;
      return s.items.find(item=>item.owner===owner && stillCurrent(s,item));
    }
    return client.watchGrants(seat,{find,add,sound(item,action){
      if (item.ready.get(action.target)?.sounds.length) log('授技取音 '+item.gid+' → 座位'+seat.Index+' '+action.target);
      return nextSound(item,action);
    }});
  }
  function syncGrants() {
    const ctx=client?.watchGrants && (session || otherSessions.size) && safe(()=>live(true));
    const seats=ctx && safe(()=>table(ctx)) || [];
    for (const [seat,entry] of receivers) {
      if (seats.includes(seat) && entry.scene===ctx.scene && entry.user===ctx.user &&
          entry.self===ctx.seat && entry.id===seat.PlayerInfo?.ClientId) continue;
      receivers.delete(seat);
      safe(entry.release);
    }
    for (const seat of seats) if (!receivers.has(seat)) {
      const release=safe(()=>watchRecipient(ctx,seat));
      if (release) receivers.set(seat,{release,scene:ctx.scene,user:ctx.user,self:ctx.seat,id:seat.PlayerInfo?.ClientId});
    }
  }
  const others={
    connect(api) { bridge=api; },
    refresh:refreshOthers,
    worn(target) { return bridge?.voiceSource(target); },
    editor(target,skin,label,result) {
      const slot=slots.get(target.key);
      if (!slot || !bridge.matches(slot.target,target) || !validSlot(slot)) return null;
      return editor(target.id,skin,label,result,slot);
    }
  };
  return { attach, detach, sync, editor, others, victory: resolveVictory };
};
