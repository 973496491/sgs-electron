// The picker only previews audio. Explicit binding edits go to the account's voice controller.
module.exports = function createTenYearVoice({ window, document, library, getContext, manager, getSkinManager, log, bindings, mobile }) {
  const base = 'https://web.sanguosha.com/10/pc/res/assets/runtime/voice/skin/';
  let panel = null;
  const styles = `
    :host{all:initial;position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483646;display:grid;place-items:center;pointer-events:auto;background:#08060499;color:#f7e6c5;font:14px/1.55 "Microsoft YaHei",sans-serif}
    *{box-sizing:border-box}button,select{font:inherit;cursor:pointer;color:inherit;border:1px solid #a8824d;border-radius:5px;background:#48321f;padding:5px 11px}
    button:hover,button:focus-visible,select:focus-visible{background:#664526;outline:1px solid #f5cb86}
    button:disabled{opacity:.55;cursor:default}button[aria-pressed=true]{background:#e6bc78;color:#2d1a0a}
    main{width:min(490px,94vw);max-height:90vh;display:flex;flex-direction:column;padding:16px 18px;background:linear-gradient(150deg,#362617,#1b1410 70%);border:1px solid #cfab6d;border-radius:10px;box-shadow:0 12px 44px #000a}
    header,footer,.line{display:flex;align-items:center;gap:10px}header strong{font-size:18px;letter-spacing:1px}header button{margin-left:auto}
    select{display:block;width:100%;margin:14px 0 4px;background:#24180f;padding:7px}
    section{overflow:auto;overscroll-behavior:contain;min-height:62px;padding:0 6px 4px 0}
    h3{margin:13px 0 4px;color:#f2c37b;font-size:14px}p{margin:8px 0;color:#d9c19e}
    .line{padding:9px 0;border-bottom:1px solid #f6da9c24;flex-wrap:wrap}.line span{flex:1;min-width:90px;overflow-wrap:anywhere;white-space:pre-wrap}.line button{flex:none;min-width:58px}
    small{color:#d1b482;font-size:12px}footer{padding-top:10px;font-size:13px;color:#e7cda0}footer span{flex:1}
    .bindings{font-size:13px;padding-top:6px;overflow:auto;flex-shrink:0;max-height:38vh}.bindings select{margin:6px 0}
    .bindings button,.bind{padding:4px 8px;font-size:13px}
    .bindings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 6px}
    .bindings select,.bindings small{grid-column:1/-1}.bindings:empty{display:none}
    .bindings small{display:block;margin-top:5px;max-height:44px;overflow:auto}
    .line .bind{min-width:48px;border-color:#836946}
    @media(max-height:520px){main{padding:8px 12px;max-height:98vh}select{margin-top:5px}.bindings small{max-height:22px}}
  `;
  function read(get) {
    try { return get(); } catch (_) { return undefined; }
  }
  function percent(value) {
    if (typeof value === 'string' && value.trim()) value = Number(value);
    return Number.isFinite(value) ? value : null;
  }
  function muted(value) {
    return value === true || value === 1 || value === '1' || value === 'true';
  }
  function volumeFrom(sets, mobile) {
    if (!sets) return null;
    const mainOff = sets.MainClose ?? (mobile ? sets.mobileMainClose : sets.mainClose);
    const channelOff = mobile ? sets.OtherClose ?? sets.mobileOtherClose : sets.GeneralClose ?? sets.generalClose;
    if (muted(mainOff) || muted(channelOff)) return 0;
    const main = percent(sets.MainVol ?? (mobile ? sets.mobileMainVol : sets.mainVol));
    const channel = percent(mobile ? sets.OtherVol ?? sets.mobileOtherVol : sets.GeneralVol ?? sets.generalVol);
    if (main === 0 || channel === 0) return 0;
    if (main == null || channel == null || mainOff == null || channelOff == null) return null;
    return Math.max(0, Math.min(100, main, channel)) / 100;
  }
  function storedVolume(storage, mobile) {
    if (!storage?.getItem) return null;
    const get = key => storage.getItem(key);
    const setting = (key, legacy) => {
      const value = mobile ? get(key) : null;
      return value == null || value === '' ? get(legacy) : value;
    };
    const main = setting('mobileMainVol', 'mainVol');
    const channel = mobile ? setting('mobileOtherVol', 'otherVol') : get('generalVol');
    const mainOff = setting('mobileMainClose', 'mainClose');
    const channelOff = mobile ? setting('mobileOtherClose', 'otherClose') : get('generalClose');
    if ([main, channel, mainOff, channelOff].every(v => v == null || v === '')) return null;
    // Match the native initial levels only for absent keys. A saved zero is silence.
    return volumeFrom({ MainClose: mainOff ?? false, GeneralClose: channelOff ?? false,
      MainVol: main ?? (mobile ? 70 : 100), GeneralVol: channel ?? (mobile ? 70 : 60) }, false);
  }
  function volume() {
    const engine = window.Laya || window.laya;
    if (engine?.SoundManager?.muted || engine?.SoundManager?.soundMuted) return 0;
    const mobile = read(() => manager('GameContext')?.IsLayaMobile) ?? engine?.Browser?.onMobile ?? false;
    const fromManager = candidate => read(() => volumeFrom(candidate?.SoundSets ?? candidate?.soundSets, mobile));
    const direct = fromManager(read(() => manager('SettingManager')));
    if (direct != null) return direct;
    // New clients moved LEVEL_CHANGE away from Self. The active skin manager
    // inherits the same managerList as the settings singleton; never construct one.
    const list = read(() => getSkinManager?.()?.constructor?.managerList);
    if (Array.isArray(list)) {
      for (const candidate of list) {
        const level = fromManager(candidate);
        if (level != null) return level;
      }
    }
    return read(() => storedVolume(engine?.LocalStorage, mobile)) ??
      read(() => storedVolume(window.localStorage, mobile)) ?? null;
  }
  function close(view) {
    if (panel && (!view || panel.view === view)) panel.dispose();
  }
  function open(view, label, entries, isCurrent, request) {
    close();
    if (!entries.length || !document?.body) return;
    const ctx = { ...getContext() };
    const host = document.createElement('div');
    host.id = 'xcTenYearVoice';
    const root = host.attachShadow({mode:'open'});
    function add(parent, tag, text, cls) {
      const el = document.createElement(tag);
      if (text != null) el.textContent = text;
      if (cls) el.className = cls;
      parent.appendChild(el);
      return el;
    }
    add(root, 'style', styles);
    const dialog = add(root, 'main');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const mixed = entries.some(entry=>entry.__xcMobileEntry);
    const target = request?.target;
    const prefix = target ? '座位 '+target.seat.Index+' · '+target.name+(target.deputy?' 副将':' 主将')+' · 仅本局 · ' : '';
    const heading = prefix + label + (mixed ? ' · 皮肤配音' : ' · 十周年台词');
    dialog.setAttribute('aria-label',heading);
    const header = add(dialog, 'header');
    add(header, 'strong', heading);
    const dismiss = add(header, 'button', '关闭');
    const select = add(dialog, 'select');
    select.setAttribute('aria-label',mixed?'皮肤来源':'十周年皮肤');
    for (const entry of entries) {
      const prefix = mixed ? (entry.__xcMobileEntry ? '手杀 · ' : '十周年 · ') : '';
      add(select,'option',prefix+entry.skinname).value=entry.__xcMobileEntry || entry.__xcTenYearEntry;
    }
    if (request) {
      const worn=bindings?.others?.worn(target);
      if (worn && entries.some(e=>(e.__xcMobileEntry || e.__xcTenYearEntry)===worn.key)) select.value=worn.key;
    }
    const controls = add(dialog,'div',null,'bindings');
    const body = add(dialog, 'section');
    const footer = add(dialog, 'footer');
    const message = add(footer, 'span');
    message.setAttribute('role','status');
    const stopButton = add(footer, 'button', '停止');
    const previous = document.activeElement;
    let generation = 0, current = null, timer;
    const state = { view, dispose };
    function live() {
      if (panel !== state) return false;
      const next = getContext() || {};
      return host.isConnected && isCurrent() && ctx.scene === next.scene && ctx.selfSeat === next.selfSeat &&
        (ctx.account || ctx.selfClientID) === (next.account || next.selfClientID);
    }
    function stop(note) {
      const old = current;
      current = null;
      stopButton.disabled = true;
      if (note != null) message.textContent = note;
      if (!old) return;
      old.request?.abort();
      window.clearTimeout(old.timeout);
      old.button.textContent = old.caption;
      old.button.setAttribute('aria-pressed','false');
      old.audio.onended = old.audio.onerror = null;
      old.audio.pause();
      old.audio.removeAttribute('src');
      old.audio.load();
    }
    function dispose() {
      if (panel !== state) return;
      panel = null;
      window.clearInterval(timer);
      document.removeEventListener('keydown', escape, true);
      host.remove();
      stop();
      if (previous?.isConnected) previous.focus?.({preventScroll:true});
    }
    function escape(event) {
      if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); dispose(); }
    }
    function sync() {
      if (!live()) { dispose(); return; }
      if (current) {
        const level = volume();
        if (!level) stop(level === 0 ? '游戏已静音' : '声音设置暂不可用');
        else current.audio.volume = level;
      }
    }
    function play(line, file, button) {
      if (!live() || !body.contains(button)) return;
      stop();
      const level = volume();
      if (!level) {
        message.textContent = level === 0 ? '游戏已静音' : '声音设置暂不可用';
        if (level == null) log('试听跳过：未读到有效音量，请检查设置管理器与本地声音设置');
        return;
      }
      const audio = document.createElement('audio');
      const active = current = {audio,button,caption:button.textContent};
      const title = line.title + ' · 第 ' + line.slot + ' 句';
      function failed(reason) {
        if (current !== active || !live()) return;
        stop(reason + '，可点击重试');
        log('试听失败 ' + line.source + '/' + line.conf + '/' + line.slot + ' ' + reason);
      }
      audio.onended = () => { if (current === active) stop(title + ' · 播放完毕'); };
      audio.onerror = () => failed(audio.error?.code === 3 ? '音频解码失败' :
        audio.error?.code === 2 ? '网络加载失败' : '音频暂不可用');
      stopButton.disabled = false;
      button.setAttribute('aria-pressed','true');
      button.textContent = '载入中';
      message.textContent = title + (file[1] ? ' · 加载中' : ' · 正在尝试未列出的配音');
      active.timeout = window.setTimeout(() => failed('加载超时'), 12000);
      try {
        // Unregistered or cleared mobile sources throw here; keep the failure inside the guarded path.
        const url = file[0].startsWith('mobile/') ? mobile.audioUrl(file[0]) : base + file[0];
        if (!url && mobile?.online) {
          active.request = new window.AbortController();
          mobile.audioBytes(file[0],active.request.signal).then(()=>{
            if(current===active && live())stop('配音已就绪，请再次点击试听');
          },()=>failed('配音加载失败'));
          return;
        }
        audio.volume = level;
        audio.src = url;
        // Keep play inside the click gesture, including on embedded Chromium.
        Promise.resolve(audio.play()).then(() => {
          if (current !== active || !live()) return;
          window.clearTimeout(active.timeout);
          message.textContent = title + ' · 试听中';
          button.textContent = '重播';
        }, error => failed(error?.name === 'NotAllowedError' ? '播放被浏览器阻止' : '音频暂不可用'));
      } catch (_) { failed('无法播放'); }
    }
    function bindingControls(editor, token) {
      if (!editor) return null;
      const target = add(controls,'select');
      target.setAttribute('aria-label','绑定到 OL 技能');
      add(target,'option',editor.name + ' · 按同名技能或阵亡绑定').value = '';
      for (const option of editor.options) add(target,'option','绑定到 ' + editor.name + ' · ' + option.text).value = option.id;
      const match = add(controls,'button','绑定同名与阵亡');
      const fill = add(controls,'button','未匹配随机');
      fill.title = '没有同名配音时优先抽取剩余台词，剩余为空时从全部技能台词中抽取';
      const random = add(controls,'button','指定随机');
      const clear = add(controls,'button','解除手动');
      const toggle = add(controls,'button');
      const reset = add(controls,'button','恢复原声');
      reset.title = '清除此武将这款皮肤的绑定并保持原声，再次启用后恢复自动配音';
      const summary = add(controls,'small');
      const buttons = [];
      const option = () => editor.options.find(o=>o.id === target.value);
      function update() {
        const {manual,auto,enabled} = editor.current();
        const plans = editor.plans(), selected = option();
        const worn=editor.worn(), page=editor.wornPage?.(), writable=editor.writable?.()!==false;
        const entries=[...plans.values()], chosen=plans.get(target.value);
        const hasSkills=entries.some(p=>p.canRandom);
        const randomOn=auto.randomTargets.includes(target.value);
        const reason=!selected ? '先选择要指定随机的技能' : !chosen?.eligible ? '仅普通技能和派生技能可指定随机' :
          !chosen.canRandom ? '本页没有可用的基础技能配音' : '';
        const describe = o => {
          const {binding,mode,files,invalid} = plans.get(o.id);
          if (binding) return o.text + ' 手动 ×' + binding.clips.length +
            (invalid ? '（失效 ' + invalid + '）' : '') + (mode ? '（覆盖' + mode + '）' : '');
          return o.text + (files.length ? (o.id === 'dead' ? '' : ' ' + mode) + ' ×' + files.length : ' 原声');
        };
        toggle.disabled = reset.disabled = !writable;
        toggle.textContent = enabled ? '停用配音' : '启用配音';
        match.disabled = !writable || (!auto.sameName && !entries.some(p=>p.canMatch));
        match.title = match.disabled ? '没有可匹配的同名或阵亡配音' : '同名技能共用候选，手动绑定优先';
        fill.disabled = !writable || (!auto.randomUnmatched && !hasSkills);
        match.textContent = auto.sameName ? '取消同名与阵亡' : '绑定同名与阵亡';
        match.setAttribute('aria-pressed',String(auto.sameName));
        fill.setAttribute('aria-pressed',String(auto.randomUnmatched));
        random.disabled = !writable || (!randomOn && !!reason);
        random.title = randomOn ? '关闭该技能的指定随机' : reason || '从本页全部基础技能配音中随机取句';
        random.setAttribute('aria-pressed',String(randomOn));
        clear.disabled = !writable || !manual[target.value];
        const names = selected ? [describe(selected)] : editor.options.filter(o=>{
          const p = plans.get(o.id);
          return p.binding || p.files.length;
        }).map(describe);
        const source=!worn ? '预览 · 穿戴此皮肤后生效' : !page ? '穿戴页不明，请重新选择皮肤' :
          page===label ? '当前皮肤 · '+page : '预览'+label+'页 · 当前穿戴'+page+'页';
        const status=!writable ? '配置损坏，保留原声' : !enabled ? '已停用，保留原声' :
          editor.configured() ? '已启用' : '默认自动';
        summary.textContent=[source,status,'同一皮肤跨页共享设置',
          !hasSkills ? '本页没有可用的技能配音' : !randomOn && reason,
          names.join('、')].filter(Boolean).join(' · ');
        for (const entry of buttons) {
          const {line,file,button} = entry;
          const selected = target.value ? editor.options.find(o=>o.id===target.value) : editor.match(line);
          entry.selected = selected;
          button.disabled = !writable || !editor.allowed(line,selected);
          const bound = editor.bound(line,file,selected);
          button.textContent = bound ? '解绑' : '绑定';
          button.title = button.disabled ? '请选择对应的 OL 技能或阵亡' : button.textContent + ' · ' + selected.text;
          button.setAttribute('aria-pressed',String(!!bound));
        }
      }
      function edit(change) {
        if (!live() || generation !== token) return;
        try {
          const note = change();
          update();
          message.textContent = note;
        } catch (error) {
          log('绑定未保存 ' + error.message);
          message.textContent = request ? '绑定未保存，请重新打开该座位' : '绑定未保存，请检查账号及本地存储';
        }
      }
      target.onchange = () => {
        update();
        if (!current) message.textContent = option() ? '手动绑定优先 · ' + option().text : '按同名技能或阵亡手动绑定';
      };
      toggle.onclick = () => edit(() => {
        const enable = !editor.current().enabled;
        editor.setEnabled(enable);
        return enable ? '已启用此皮肤配音' : '已停用，保留绑定';
      });
      reset.onclick = () => edit(() => { editor.clear(); return '本武将此皮肤的绑定已清除'; });
      match.onclick = () => edit(() => {
        const sameName = !editor.current().auto.sameName;
        if (sameName) {
          if (!editor.bindMatching()) return '此页没有可自动匹配的同名或阵亡配音';
        } else editor.setAuto({sameName});
        return (sameName ? '开启' : '关闭') + '同名与阵亡，保留手动绑定';
      });
      fill.onclick = () => edit(() => {
        const randomUnmatched = !editor.current().auto.randomUnmatched;
        editor.setAuto({randomUnmatched});
        return (randomUnmatched ? '开启' : '关闭') + '未匹配随机，保留手动绑定';
      });
      random.onclick = () => edit(() => {
        const id = target.value, state = editor.current();
        const ids = new Set(state.auto.randomTargets);
        if (!ids.delete(id)) ids.add(id);
        editor.setAuto({randomTargets:[...ids]});
        return (ids.has(id) ? '开启' : '关闭') + '指定随机' + (state.manual[id] ? '，仍按手动绑定播放' : '');
      });
      clear.onclick = () => edit(() => {
        editor.clearManual(target.value);
        return '已解除该目标的全部手动绑定，沿用自动设置';
      });
      return {
        update,
        add(row,line,file) {
          const button = add(row,'button','绑定','bind');
          const entry = {line,file,button};
          buttons.push(entry);
          button.onclick = () => edit(() => {
            const to = entry.selected, remove = editor.bound(line,file,to);
            editor.toggle(line,file,to);
            return (remove ? '已解绑 · ' : '手动绑定优先 · ') + to.text;
          });
        }
      };
    }
    async function show() {
      if (!live()) return;
      const token = ++generation, key = select.value;
      stop('正在读取台词…');
      controls.textContent = '';
      body.textContent = '';
      body.scrollTop = 0;
      try {
        const result = await library.query(key, label);
        if (token !== generation || !live()) return;
        const { lines: rawLines, unresolved } = result;
        const kindRank = kind => ({skill:0, death:1, card:2, victory:3, unidentified:4})[kind] ?? 5;
        const lines = rawLines.some(line => line.kind) ?
          rawLines.slice().sort((a,b) => kindRank(a.kind) - kindRank(b.kind)) : rawLines;
        const editor = request ? bindings?.others?.editor(target,key,label,result)
          : bindings?.editor(Number(view.realGeneralID),key,label,result);
        const actions = bindingControls(editor,token);
        let group = '';
        const groups = new Set(lines.map(line => line.refs.map(ref => ref[0]).join('/')));
        const forms = new Set(lines.map(line => line.form));
        const kindTitles = {skill:'技能配音', death:'阵亡配音', card:'卡牌配音', victory:'胜利配音', unidentified:'未识别配音'};
        for (const line of lines) {
          const kindTitle = line.kind ? (kindTitles[line.kind] || line.kind) : '';
          const heading = [kindTitle, line.title, line.form ? '形态 ' + line.form : forms.size > 1 ? '基础形态' : '',
            line.fallback ? '关联静态配音' : '',
            groups.size > 1 ? '来源 ' + line.refs.map(ref => ref[0]).join('/') : ''].filter(Boolean).join(' · ');
          if (group !== heading) { add(body, 'h3', heading); group = heading; }
          const row = add(body,'div',null,'line');
          add(row,'small',String(line.slot).padStart(2,'0'));
          add(row,'span',line.text || '本句暂无文字');
          if (line.missingAudio) add(row,'small','离线未导入此配音');
          else if (!line.clips.length) add(row,'small','暂无配音');
          if (line.kind === 'unidentified') add(row,'small','未识别配音仅试听，不参与绑定');
          line.clips.forEach((file,i) => {
            const button = add(row,'button',line.clips.length > 1 ? '试听 ' + (i+1) : '试听');
            button.setAttribute('aria-label', heading + ' 第' + line.slot + '句 ' + button.textContent);
            button.onclick = () => play(line, file, button);
            if (line.kind !== 'unidentified' && !(request && line.kind==='victory')) actions?.add(row,line,file);
          });
        }
        actions?.update();
        if (unresolved) add(body,'p','部分台词的武将版本归属待确认，已保留原始记录。');
        else if (!lines.length) add(body,'p','本皮肤暂无台词记录');
        message.textContent = lines.length ? '共 ' + lines.length + ' 句 · 使用游戏音量' : '可切换其他皮肤';
      } catch (error) {
        if (token !== generation || !live()) return;
        body.textContent = '';
        message.textContent = '台词目录暂不可用';
        add(body,'button','重新读取').onclick = show;
        log('读取失败 ' + key + ' ' + error.message);
      }
    }
    dismiss.onclick = dispose;
    host.onclick = event => { if (event.composedPath()[0] === host) dispose(); };
    select.onchange = show;
    stopButton.onclick = () => stop('已停止');
    document.body.appendChild(host);
    panel = state;
    document.addEventListener('keydown', escape, true);
    timer = window.setInterval(sync, 200);
    select.focus();
    void show();
  }
  return { open, close, attach: () => bindings?.attach(), detach: () => { close(); bindings?.detach(); } };
};
