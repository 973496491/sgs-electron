// One mounted idle per portrait. A detached replacement belongs to its caller
// until mount(), so waiting for a ZIP never pauses the previous idle.
module.exports = function createMobileMotionController({window,assets,player,log}) {
  const actors=new Map();
  function fallback(state,hidden) {
    const saved=state.fallback;
    if (!saved || saved.node.destroyed) return;
    if (hidden) saved.node.visible=false;
    else if (saved.node.visible===false) saved.node.visible=saved.visible;
  }
  function stop(avatar) {
    const state=actors.get(avatar);
    if (!state) return;
    actors.delete(avatar);
    fallback(state,false);
    state.controller.abort();
    try { state.animation?.dispose(); } catch(error) { log('动态清理失败 '+error.message); }
  }
  function reset() { for (const avatar of actors.keys()) stop(avatar); }
  function place(state) {
    const {avatar,animation}=state;
    if (!animation) return;
    const clip=avatar.scrollRect || avatar, width=clip.width||146, height=clip.height||172;
    const x=avatar.scrollRect?.x||0, y=avatar.scrollRect?.y||0;
    const transform=state.transform(), scale=transform.scale/100;
    if (animation.fit(0,0,width,height)==null) throw Error('未找到合适的座位取景');
    animation.actor.scale(scale,scale);
    // Keep the authored rotation of child layers intact.
    const actor=animation.actor;
    actor.rotation=transform.rotation || 0;
    actor.pivotX=actor.rotation ? width/2 : 0;
    actor.pivotY=actor.rotation ? height/2 : 0;
    actor.pos(x+width/2-(width/2-actor.pivotX)*scale+transform.x,
      y+height/2-(height/2-actor.pivotY)*scale+transform.y);
  }
  function visible(avatar,value) {
    const state=actors.get(avatar);
    if (!state) return;
    state.visible=!!value;
    if (state.animation) {
      if (!state.visible) stopEnter(avatar);
      fallback(state,state.visible);
      state.animation.actor.visible=state.visible;
      state.animation.setPlaying(state.visible);
      if (state.visible && state.live()) state.ready?.();
    }
  }
  async function load(state,valid) {
    const meta=state.row[10], signal=state.controller.signal;
    const bytes=await assets.read(meta.motion,signal);
    if (!valid()) return;
    const archive=player.openMobileZip(window,bytes);
    const animation=await player.createMobileMotion(window,archive,signal,meta.form,meta.layout);
    if (!valid()) { animation?.dispose(); return; }
    if (!animation) throw Error('该形态或播放器不可用');
    state.animation=animation;
  }
  function mount(state) {
    const {avatar,animation}=state;
    place(state);
    if (avatar.skinTex) state.fallback={node:avatar.skinTex,visible:avatar.skinTex.visible};
    avatar.addChild(animation.actor);
    visible(avatar,state.visible);
    log('手杀待机就绪 '+state.row[0]);
  }
  async function prepareSwap({avatar,row,controller,transform}) {
    const state={avatar,row,controller,transform};
    const valid=()=>!controller.signal.aborted && !avatar.destroyed && !avatar.seat?.IsDead;
    await load(state,valid);
    if (!state.animation) return;
    try {
      state.animation.setPlaying(false);
      place(state);
    } catch(error) { state.animation.dispose(); throw error; }
    return {
      dispose(){ state.animation.dispose(); },
      mount(live,ready,shown) {
        stop(avatar);
        Object.assign(state,{live,ready,visible:shown});
        actors.set(avatar,state);
        try { mount(state); } catch(error) { stop(avatar); throw error; }
      }
    };
  }
  function show(avatar,row,live,transform,ready) {
    const meta=row[10], old=actors.get(avatar);
    if (avatar.destroyed || avatar.seat?.IsDead || meta.motion<0) return stop(avatar);
    if (old?.row===row && old.live()) {
      old.ready=ready;
      try { place(old); } catch (_) { stop(avatar); }
      if (actors.get(avatar)===old && old.animation && old.visible) ready?.();
      return;
    }
    stop(avatar);
    const controller=new window.AbortController(), signal=controller.signal;
    const state={avatar,row,live,transform,controller,ready,visible:true};
    actors.set(avatar,state);
    const valid=()=>actors.get(avatar)===state && !signal.aborted && !avatar.destroyed && !avatar.seat?.IsDead && live();
    load(state,valid).then(()=>{
      if (valid()) mount(state);
      else if (actors.get(avatar)===state) stop(avatar);
    }).catch(error=>{
      if (actors.get(avatar)!==state) return;
      stop(avatar);
      log('保留手杀静态图 '+row[0]+' '+error.message);
    });
  }
  function play(avatar,kind) {
    const state=actors.get(avatar), animation=state?.animation;
    if (!animation || !state.visible || !state.live() || avatar.seat?.IsDead) return false;
    const plan=kind==='enter'?animation.effects.enter:
      animation.effects.actions.find(action=>action.key==='mobile:'+kind);
    if (!plan) return false;
    if (kind!=='enter') return animation.playEffect(plan,{kind:'skill'});
    if (state.entering) return false;
    state.entering=true;
    const started=animation.playEffect(plan,{kind:'enter',onFinish:()=>{state.entering=false;}});
    if (!started) state.entering=false;
    return started;
  }
  function stopEnter(avatar) {
    const state=actors.get(avatar);
    if (state?.entering) state.animation.stopEffect();
  }
  function mounted(avatar,row) {
    const state=actors.get(avatar);
    return state?.row===row && !!state.animation && !state.animation.actor.destroyed && state.live();
  }
  return {show,stop,reset,visible,play,stopEnter,prepareSwap,mounted};
};
