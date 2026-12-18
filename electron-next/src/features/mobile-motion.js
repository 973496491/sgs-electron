// One idle instance per self portrait. Keep the validated still underneath.
module.exports = function createMobileMotionController({window,assets,player,log}) {
  const actors=new Map();
  function stop(avatar) {
    const state=actors.get(avatar);
    if (!state) return;
    actors.delete(avatar);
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
    animation.actor.pos(x+width*(1-scale)/2+transform.x,y+height*(1-scale)/2+transform.y);
  }
  function visible(avatar,value) {
    const state=actors.get(avatar);
    if (!state) return;
    state.visible=!!value;
    if (state.animation) {
      state.animation.actor.visible=state.visible;
      state.animation.setPlaying(state.visible);
    }
  }
  function show(avatar,row,live,transform,enter=false) {
    const meta=row[10], old=actors.get(avatar);
    if (avatar.destroyed || avatar.seat?.IsDead || meta.motion<0) return stop(avatar);
    if (old?.row===row && old.live()) {
      try { place(old); } catch (_) { stop(avatar); }
      return;
    }
    stop(avatar);
    const controller=new window.AbortController(), signal=controller.signal;
    const state={avatar,row,live,transform,controller,visible:true};
    actors.set(avatar,state);
    const valid=()=>actors.get(avatar)===state && !signal.aborted && !avatar.destroyed && !avatar.seat?.IsDead && live();
    (async()=>{
      const bytes=await assets.read(meta.motion,signal);
      if (!valid()) return;
      const archive=player.openMobileZip(window,bytes);
      const animation=await player.createMobileMotion(window,archive,signal,meta.form,meta.layout);
      if (!valid()) { animation?.dispose(); return; }
      if (!animation) throw Error('该形态或播放器不可用');
      state.animation=animation;
      place(state);
      avatar.addChild(animation.actor);
      visible(avatar,state.visible);
      log('手杀待机就绪 '+row[0]);
      if (enter) play(avatar,'enter');
    })().catch(error=>{
      if (!valid()) return;
      state.animation?.dispose(); state.animation=null;
      log('保留手杀静态图 '+row[0]+' '+error.message);
    });
  }
  function play(avatar,kind) {
    const state=actors.get(avatar), animation=state?.animation;
    if (!animation || !state.visible || !state.live() || avatar.seat?.IsDead) return false;
    const plan=kind==='enter'?animation.effects.enter:
      animation.effects.actions.find(action=>action.key==='mobile:'+kind);
    return !!plan && animation.playEffect(plan,{kind:kind==='enter'?'enter':'skill'});
  }
  return {show,stop,reset,visible,play};
};
