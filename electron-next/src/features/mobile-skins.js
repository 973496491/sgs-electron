// The native picker owns account selection, close/submit and avatar hooks.
// Mobile rows keep the native extension tuple at [0..9] and typed metadata at [10].
module.exports = function createMobileSkins({window,catalog,assets,motion,log,offline}) {
  const rows=[], byId=new Map(), pages=new Map();
  function index([id,title,owners,seat,art,motion,form,layout,voices,root,transitions,head]) {
    const meta={seat,art,motion,form,layout,voices,root,transitions,head};
    const row=[id,catalog.assets[seat][0],title,1,'',0,'','',owners,null,meta];
    rows.push(row); byId.set(id,row);
    addPages(row,owners);
  }
  function addPages(row,owners) {
    for (const [family,label] of owners) {
      if (!pages.has(family)) pages.set(family,new Map());
      const group=pages.get(family);
      if (!group.has(label)) group.set(label,[]);
      group.get(label).push(row);
    }
  }
  for (const entry of catalog.entries) index(entry);
  const snapshot=()=>({assets:catalog.assets,entries:rows.map(row=>[row[0]])});
  function updateCatalog(patch) {
    if (catalog.assets.length!==patch.offset || offline && !offline.sync) throw Error('手杀资源表基线不匹配');
    // Keep the same array used by the asset adapter. Old audio and motion jobs
    // retain their original offsets. Appended entries never reuse an offset.
    const retired=new Set([...patch.remove,...patch.rows.map(row=>row[0])]);
    for (const asset of patch.assets) catalog.assets.push(asset);
    offline?.sync();
    for (const key of retired) byId.delete(key);
    rows.length=0;
    pages.clear();
    for (const row of byId.values()) {
      rows.push(row);
      addPages(row,row[8]);
    }
    for (const entry of patch.rows) index(entry);
    catalog.version=patch.version;
  }
  const available=id=>assets.ready ? assets.ready(id) : !offline || offline.has(id);
  const ready=row=>available(row[10].seat) && available(row[10].art);
  const listable=row=>assets.online || ready(row);
  const needsSeat=row=>assets.online && !available(row[10].seat);
  const prepareSeat=(row,signal)=>assets.image(row[10].seat,signal);
  function urls(row) {
    const {seat,art}=row[10];
    const image=assets.url(seat);
    return {seat:image,big:image,preview:assets.url(art) || image};
  }
  async function validate(row,signal) {
    const {seat,art}=row[10];
    const [info]=await Promise.all([...new Set([seat,art])].map(id=>assets.image(id,signal)));
    if (!(info.width>0 && info.height>0)) throw Error('立绘分辨率不足');
    return info;
  }
  // Voice profiles persist the full source and digest, independent of catalogue ordering.
  const audio = new Map();
  function query(id,label) {
    const row=byId.get(id);
    const lines=[];
    if (!row || !row[8].some(p=>p[1]===label)) return {lines,unresolved:true,version:catalog.version};
    for (const [skill,title,kind,files,texts] of row[10].voices) {
      files.forEach((index,i)=>{
        const text=typeof texts?.[i]==='string'?texts[i]:'';
        if (index<0 || (!assets.online && !available(index))) {
          // Keep the line visible so offline import gaps are explicit instead of silently dropped.
          lines.push({source:id,conf:skill,skill,title,form:0,slot:i+1,text,clips:[],
            refs:[[row[0],skill]],fallback:false,kind,missingAudio:index>=0});
          return;
        }
        const file='mobile/'+catalog.assets[index][0];
        audio.set(file,index);
        lines.push({source:id,conf:skill,skill,title,form:0,slot:i+1,text,
          clips:[[file,true]],refs:[[row[0],skill]],fallback:false,kind});
      });
    }
    return {lines,unresolved:false,version:catalog.version};
  }
  function audioUrl(file) {
    if (!audio.has(file)) throw Error('配音来源无效');
    return assets.url(audio.get(file));
  }
  function audioBytes(file,signal) {
    if (!audio.has(file)) throw Error('配音来源无效');
    return assets.audio ? assets.audio(audio.get(file),signal) : assets.read(audio.get(file),signal);
  }
  const key='xcMobileSkinActions.v1';
  let config={};
  try {
    const data=JSON.parse(window.localStorage?.getItem(key)||'{}');
    if (data && typeof data==='object' && !Array.isArray(data)) config=data;
  } catch (_) { log('手杀形态偏好读取失败'); }
  const profileKey=t=>JSON.stringify([t.owner,t.gid,t.row[0]]);
  const profile=t=>config[profileKey(t)]||{};
  function saveProfile(target,patch) {
    const next={...config,[profileKey(target)]:{...profile(target),...patch}};
    window.localStorage.setItem(key,JSON.stringify(next));
    config=next;
  }
  function hasMotion(row) {
    const id=row[10].motion;
    return !!motion && id>=0 && (assets.online || available(id));
  }
  function setMotion(target,enabled) {
    const p=profile(target);
    const last=p.mode==='off'?p.lastMode:p.mode;
    const mode=last==='idle'?'idle':'enter';
    saveProfile(target,enabled?{mode}:{mode:'off',lastMode:mode});
  }
  let skillClient, listener;
  function connect(client) { skillClient=client; }
  function unwatch() { listener?.release(); listener=null; }
  function watch(seat,getTargets,change) {
    const current=()=>getTargets().filter(t=>t?.row[10] && t.seat===seat && profile(t).skill);
    if (!skillClient || !seat || !current().length) return unwatch();
    if (listener?.seat===seat) return;
    unwatch();
    const release=skillClient.watchSkills(seat,action=>{
      const targets=current().filter(t=>action.gid===t.gid);
      if(targets.length!==1 || seat.IsDead) return;
      const target=targets[0], p=profile(target);
      if ('skill:'+p.skill!==action.target) return;
      if (p.action==='special') {
        if (p.mode!=='off') motion?.play(target.avatar,'special');
      }
      else if (target.row[10].transitions.includes(p.action)) change(target,p.action);
    });
    if (release) listener={seat,release};
  }
  function watchOther(target,general) {
    return skillClient?.watchOtherSkills?.(target.seat,action=>{
      if (action.owner!==general || action.gid!==target.gid || target.seat.IsDead || !target.other()) return;
      const p=profile(target);
      if (!p.skill || action.target!=='skill:'+p.skill) return;
      if (p.action==='special') {
        if (p.mode!=='off') motion?.play(target.avatar,'special');
      } else if (target.row[10].transitions.includes(p.action)) target.change(target,p.action,false);
    });
  }
  function settings(body,target,live,change,update,message,replay) {
    const doc=window.document, meta=target.row[10];
    const group=rows.filter(r=>r[10].root===meta.root && ready(r));
    const section=doc.createElement('section');
    const controls=[];
    function select(label,items,read,handler) {
      const line=doc.createElement('label'), el=doc.createElement('select');
      line.className='xc-skin-line';
      line.textContent=label;
      el.setAttribute('aria-label',label);
      for (const [code,title] of items) {
        const option=doc.createElement('option');
        option.value=code; option.textContent=title; el.appendChild(option);
      }
      el.onchange=()=>{ if(live()) handler(el.value); };
      controls.push(()=>{ el.value=String(read()); });
      line.appendChild(el); section.appendChild(line);
      return line;
    }
    function render() {
      for (const refresh of controls) refresh();
    }
    function save(patch) {
      try { saveProfile(target,patch); }
      catch (error) {
        log('手杀设置保存失败 '+error.message);
        render(); message('保存失败，保留原设置',true); return;
      }
      update(patch); render(); message('已保存');
    }
    if(group.length>1) select('手杀形态',group.map(r=>[r[0],r[2]]),()=>target.row[0],next=>{
      message('正在验证形态');
      change(target,next,true).then(ok=>{
        if(live()) { render(); message(ok?'已切换':'形态不可用',!ok); }
      });
    });
    const playable=hasMotion(target.row);
    if(playable) {
      const intro=select('手杀动态',[['idle','动态待机'],['enter','入场后待机']],
        ()=>profile(target).mode==='idle'?'idle':'enter',mode=>save({mode}));
      const actions=doc.createElement('div');
      actions.className='xc-skin-actions';
      for(const [kind,title] of [['enter','播放入场'],['special','特殊演出']]) {
        const button=doc.createElement('button');
        button.type='button'; button.textContent=title;
        button.onclick=()=>{
          if(!live() || profile(target).mode==='off') return;
          if(kind==='enter') replay();
          else message(motion.play(target.avatar,kind)?'播放中':'当前动作不可用');
        };
        actions.appendChild(button);
      }
      section.appendChild(actions);
      controls.push(()=>{ intro.hidden=actions.hidden=profile(target).mode==='off'; });
    }
    const choices=meta.transitions.filter(to=>byId.has(to) && ready(byId.get(to))).map(to=>[to,'变为 '+byId.get(to)[2]]);
    const hasTransitions=choices.length>0;
    if (playable) choices.push(['special','特殊演出']);
    const skills=window.XC?.initMap?.voiceTargets?.[target.gid]||[];
    if (choices.length && skills.length) {
      const action=()=>profile(target).action||choices[0][0];
      const skillLine=select(target.other?'该武将技能触发':'本人技能触发',[['','不自动触发'],...skills.map(s=>[s.id,'发动 '+s.name])],
        ()=>profile(target).skill||'',skill=>save({skill,action:action()}));
      const actionLine=select('触发动作',choices,action,value=>save({action:value}));
      if (playable) controls.push(()=>{
        const off=profile(target).mode==='off';
        skillLine.hidden=actionLine.hidden=off && !hasTransitions;
        actionLine.querySelector('option[value="special"]').disabled=off;
      });
    }
    if(section.children.length) {
      controls.push(()=>{ section.hidden=Array.from(section.children).every(child=>child.hidden); });
      body.appendChild(section);
    }
    return render;
  }
  function clear() { unwatch(); audio.clear(); assets.clear(); offline?.clear(); }
  return {updateCatalog,snapshot,rows,byId,pages,urls,validate,motion,query,ready,offline,online:assets.online,
    listable,needsSeat,prepareSeat,audioUrl,audioBytes,clear,settings,profile,hasMotion,setMotion,connect,watch,watchOther};
};
