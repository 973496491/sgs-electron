// Keep the seat's original selection, overlap/delay queue, volume and completion handler.
// Only substitute the URL of a positively identified native playback.
module.exports = function createTenYearVoiceClient({ window, log, mobile, getMvpClass }) {
  const root = 'https://web.sanguosha.com/10/pc/res/assets/runtime/voice/skin/';
  const engine = () => window.Laya || window.laya;
  const read = fn => { try { return fn(); } catch (_) { return undefined; } };
  async function load(file, signal) {
    const audio = engine()?.SoundManager?._soundClass;
    if (!audio?.ctx?.decodeAudioData) throw Error('声音引擎不可用');
    let url,bytes;
    if (mobile && file.startsWith('mobile/')) {
      bytes=await mobile.audioBytes(file,signal);
      url=mobile.audioUrl(file);
    } else {
      if (!/^[\w-]+\/[\w-]+\.(mp3|wav|ogg)$/.test(file)) throw Error('声音路径不可用');
      url = root + file;
      const response = await window.fetch(url, { credentials:'omit', redirect:'error', signal });
      if (!response.ok || Number(response.headers.get('content-length')) > 4194304) throw Error('HTTP ' + response.status);
      bytes = await response.arrayBuffer();
    }
    if (signal.aborted || !bytes.byteLength || bytes.byteLength > 4194304) throw Error('音频不可用');
    const buffer = await audio.ctx.decodeAudioData(bytes);
    if (signal.aborted || !buffer?.duration) throw Error('解码未完成');
    const sound = new audio();
    sound.url = url;
    sound.audioBuffer = buffer;
    sound.loaded = true;
    return sound;
  }

  function hook(owner, key, handle) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, key), original = owner[key];
    if (typeof original !== 'function' || (descriptor && !descriptor.configurable && !descriptor.writable)) return;
    let enabled = true;
    function wrapper(...args) {
      if (!enabled || this !== owner) return original.apply(this, args);
      return handle(args, (next = args) => original.apply(this, next));
    }
    Object.defineProperty(owner, key, descriptor && !descriptor.configurable ? {value:wrapper} :
      {value:wrapper, configurable:true, writable:true, enumerable:!!descriptor?.enumerable});
    return () => {
      enabled = false;
      if (owner[key] !== wrapper) return;
      if (descriptor) Object.defineProperty(owner,key,descriptor);
      else delete owner[key];
    };
  }

  function identify(seat, kind, args) {
    if (seat.IsSelf !== true || seat.HuaShenCard) return;
    const [skill, second, third] = args;
    const main = seat.General || seat.general, deputy = seat.General2 || seat.general2;
    if (kind === 'dead') {
      if (skill && (skill === main || skill === deputy)) return {owner:skill, target:'dead', gid:Number(skill.CardId)};
      return;
    }
    if (kind === 'skill' && second === 'card') {
      if (!skill || skill.IsGeneral !== false || (skill.Seat && skill.Seat !== seat)) return;
      const raw = read(() => skill.SkillName) || read(() => skill.Name);
      const name = String(raw || '').normalize('NFKC').trim();
      if (!name) return;
      const specified = Number(third?.GeneralID || 0);
      const owner = specified > 0 ? [main, deputy].find(g => Number(g?.CardId) === specified) : (main || deputy);
      const gid = Number(owner?.CardId);
      if (!owner || !(gid > 0)) return;
      return {owner, gid, target:'card:' + name, key:''};
    }
    const event = kind === 'hurt' ? second : third;
    if (!skill?.IsGeneral || (skill.Seat && skill.Seat !== seat) || (kind === 'skill' && second === 'card')) return;
    const id = Number(skill.ID);
    const owner = seat.GetGeneralBySkillIdOnlyId?.(id) || seat.GetSkillFromWhichGeneral?.(id);
    if (!owner || (owner !== main && owner !== deputy) || !id) return;
    const gid = Number(owner.CardId), specified = Number(event?.GeneralID || 0);
    if ((specified && specified !== gid) || (kind === 'hurt' && event?.SpellID && Number(event.SpellID) !== id)) return;
    if (main && deputy && !specified && main.HasSkill?.(id) && deputy.HasSkill?.(id)) return;
    const keyId = event && event.GeneralID == 0 ? seat.GetGeneralBySkillId?.(id)?.CardId ?? 0 : specified;
    return {owner, gid, target:kind + ':' + id, key:(seat.Index ?? seat.index) + '-' + keyId};
  }

  // Share a single native sound wrapper between bindings and optional skin actions.
  const sessions=new WeakMap();
  function subscribe(seat,kind,listener) {
    let state=sessions.get(seat);
    if (!state) {
      state={voices:new Set(),skills:new Set()};
      state.release=install(seat,(action)=>{
        for(const readSound of state.voices) {
          const sound=readSound(action);
          if (sound) return sound;
        }
      },action=>{for (const onSkill of state.skills) read(()=>onSkill(action));});
      if (!state.release) return null;
      sessions.set(seat,state);
    }
    const set=state[kind];
    set.add(listener);
    return ()=>{
      if (!set.delete(listener) || state.voices.size || state.skills.size) return;
      sessions.delete(seat); state.release();
    };
  }
  function install(seat, resolve, notify) {
    const laya = engine(), mixer = laya?.SoundManager, loader = laya?.Loader;
    if (!mixer?.playSound || !loader?.cacheRes || !loader?.getRes || !loader?.clearRes) return null;
    const undos = [], queued = new WeakMap();
    let direct, timerOwner;
    function queue(key) {
      // OL starts its five-frame timer lazily on the first delayed skill.
      if (!timerOwner?.generalSkillSoundDelayDic) {
        timerOwner = laya.timer?._handlers?.find(h => h?.caller?.generalSkillSoundDelayDic &&
          h.method === h.caller.onTimerLoop && typeof h.caller.delayPlayOver === 'function')?.caller;
      }
      return timerOwner?.generalSkillSoundDelayDic?.getStringKey(key);
    }
    function track(kind, args, play) {
      const previous = direct;
      const action = read(() => identify(seat,kind,args));
      const key = kind === 'skill' && action?.key;
      const before = key && read(() => queue(key)), size = before?.length || 0;
      direct = action;
      try { return play(); }
      finally {
        direct = previous;
        if (action && kind==='skill' && !action.target.startsWith('card:')) notify(action);
        if (key) read(() => {
          const group = queue(key);
          if (!Array.isArray(group) || group.length < 2 || (group === before && group.length !== size + 1)) return;
          // Slot zero is the timestamp. The native timer shifts it off before picking a URL.
          if (!queued.has(group)) queued.set(group, new Map());
          queued.get(group).set(group.length-2, action);
        });
      }
    }
    function delayed(url, callback) {
      const owner = callback?.caller, key = callback?.args?.[0];
      if (!owner || owner !== timerOwner || callback.method !== owner.delayPlayOver || !key) return;
      const group = owner.generalSkillSoundDelayDic?.getStringKey(key);
      const entries = queued.get(group);
      if (!entries) return;
      let result;
      for (let i=0; i<group.length; i++) {
        if (group[i] !== url) continue;
        const action = entries.get(i);
        if (!action || (result && (result.owner !== action.owner || result.target !== action.target))) return;
        result = action;
      }
      return result;
    }
    function route(args, play) {
      if (!args[0] || args[1] !== 1 || args[3] || mixer.muted || mixer.soundMuted) return play();
      const action = args[2] ? read(() => delayed(args[0],args[2])) : direct;
      if (!action) return play();
      const sound = read(() => resolve(action));
      if (!sound?.loaded || !sound.audioBuffer || read(() => loader.getRes(sound.url))) return play();
      // The native mixer looks up its sound synchronously. Keep our cache entry private to this call.
      const installed = read(() => {
        loader.cacheRes(sound.url, sound);
        return loader.getRes(sound.url) === sound;
      });
      if (!installed) return play();
      try { return play([sound.url, ...args.slice(1)]); }
      finally { read(() => { if (loader.getRes(sound.url) === sound) loader.clearRes(sound.url); }); }
    }
    function detach() {
      for (const undo of undos.splice(0).reverse()) read(undo);
      timerOwner = direct = null;
    }
    try {
      const release = hook(mixer,'playSound',route);
      if (!release) return null;
      undos.push(release);
      for (const [method,kind] of [['PlaySkillSound','skill'],['PlaySkillHurtSound','hurt'],['PlayDeadSound','dead']]) {
        const undo = hook(seat,method,(args,play) => track(kind,args,play));
        if (undo) undos.push(undo);
      }
      if (undos.length > 1) return detach;
    } catch (error) { log('座位配音未接入 ' + error.message); }
    detach();
    return null;
  }
  function victoryVolume() {
    const laya = engine(), mixer = laya?.SoundManager;
    if (mixer?.muted || mixer?.soundMuted) return 0;
    const get = key => {
      const direct = read(() => laya?.LocalStorage?.getItem?.(key));
      return direct != null ? direct : read(() => window.localStorage?.getItem?.(key));
    };
    const value = (key, legacy) => {
      const direct = get(key);
      return direct == null || direct === '' ? get(legacy) : direct;
    };
    const muted = v => v === true || v === 1 || v === '1' || v === 'true';
    if (muted(value('mobileMainClose', 'mainClose')) || muted(value('mobileOtherClose', 'otherClose'))) return 0;
    const percent = (v, fallback) => {
      if (v == null || v === '') return fallback;
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
    };
    const main = percent(value('mobileMainVol', 'mainVol'), 70);
    const other = percent(value('mobileOtherVol', 'otherVol'), 70);
    if (!main || !other) return 0;
    return Math.min(main, other) / 100;
  }
  function hookProto(owner, key, handle) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, key), original = owner[key];
    if (typeof original !== 'function' || (descriptor && !descriptor.configurable && !descriptor.writable)) return;
    let enabled = true;
    function wrapper(...args) {
      if (!enabled) return original.apply(this, args);
      return handle.call(this, args, (next = args, context = this) => original.apply(context, next));
    }
    Object.defineProperty(owner, key, descriptor && !descriptor.configurable ? {value: wrapper} :
      {value: wrapper, configurable: true, writable: true, enumerable: !!descriptor?.enumerable});
    return () => {
      enabled = false;
      if (owner[key] !== wrapper) return;
      if (descriptor) Object.defineProperty(owner, key, descriptor);
      else delete owner[key];
    };
  }
  function mvpPrototype() {
    const type = read(() => getMvpClass?.()) ||
      read(() => (window.Laya || window.laya)?.ClassUtils?.getClass?.('GameMvpWindow')) ||
      read(() => window.__xcLayaFacade?.('GameMvpWindow'));
    const proto = type?.prototype || type;
    return proto && typeof proto.showMvpEgg === 'function' && typeof proto.playRandomSound === 'function' ? proto : null;
  }
  function watchVictory(resolve) {
    const proto = mvpPrototype();
    if (!proto) return null;
    const played = new WeakSet(), channels = new Set(), undos = [];
    let released = false;
    function stopChannels() {
      for (const channel of channels) read(() => channel?.stop?.());
      channels.clear();
    }
    function play(sound) {
      const level = victoryVolume();
      if (!level) return;
      const laya = engine(), mixer = laya?.SoundManager, loader = laya?.Loader;
      if (!mixer?.playSound) return;
      let installed = false;
      if (loader?.cacheRes && loader?.getRes && loader?.clearRes) {
        installed = !!read(() => {
          loader.cacheRes(sound.url, sound);
          return loader.getRes(sound.url) === sound;
        });
      }
      let channel;
      try { channel = mixer.playSound(sound.url, 1); }
      catch (error) { log('胜利语音播放失败 ' + error?.message); return; }
      finally {
        if (installed) read(() => { if (loader.getRes(sound.url) === sound) loader.clearRes(sound.url); });
      }
      if (channel && (typeof channel === 'object' || typeof channel === 'function')) {
        read(() => { channel.volume = level; });
        channels.add(channel);
        const stop = channel.stop;
        if (typeof stop === 'function') read(() => {
          channel.stop = function (...args) {
            channels.delete(channel);
            return stop.apply(this, args);
          };
        });
      }
    }
    function claim(win) {
      const result = win?.gameResult, mvp = result?.MvpResult;
      if (!mvp) return {status:'none'};
      if (played.has(result)) return {status:'duplicate'};
      let sound = null;
      try { sound = resolve({mvp, gameResult:result, window:win}); } catch (_) { sound = null; }
      if (!sound?.loaded || !sound.audioBuffer) return {status:'none'};
      played.add(result);
      return {status:'sound', sound};
    }
    const undoEgg = hookProto(proto, 'showMvpEgg', function (args, original) {
      const result = original(args);
      if (this?.hasEgg) return result;
      const next = claim(this);
      if (next.status === 'sound') play(next.sound);
      return result;
    });
    if (undoEgg) undos.push(undoEgg);
    const undoRandom = hookProto(proto, 'playRandomSound', function (args, original) {
      if (this?.hasEgg) return original(args);
      const next = claim(this);
      if (next.status === 'duplicate') return;
      if (next.status !== 'sound') return original(args);
      play(next.sound);
    });
    if (undoRandom) undos.push(undoRandom);
    if (!undos.length) return null;
    return function release() {
      if (released) return;
      released = true;
      for (const undo of undos.splice(0).reverse()) read(undo);
      stopChannels();
    };
  }
  return {load,attach:(seat,resolve)=>subscribe(seat,'voices',resolve),
    watchSkills:(seat,notify)=>subscribe(seat,'skills',notify),watchVictory};
};
