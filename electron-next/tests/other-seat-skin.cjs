// Actual native picker fixture and native-skin-tabs, with a local Laya seat and no network.
const assert = require('node:assert/strict');
const { harness } = require('./native-skin-tabs.cjs');
const create = require('../src/features/other-seat-skin');
const tabs = require('../src/features/native-skin-tabs');
function setup(extension,voice,prefs=new Map()) {
  let skin, request, registrations=0, context, dispatcher, picker;
  const h=harness({extraArgs:()=>request?[request]:[], prepareView(){registrations++;},
    createTabs(args) {
      if (typeof extension==='function') extension=extension(args.window,()=>context,args.storage);
      skin=create({ window:args.window,getContext:()=>context,manager:()=>h.manager,extension,
        lookup:name=>name==='WindowManager'?h.wm:name==='GameEventDispatcher'?dispatcher:{},log:s=>h.logs.push(s) });
      return tabs({...args,other:skin,extension,voice});
    }});
  h.window.Laya.stage={}; h.window.AbortController=AbortController;
  h.window.localStorage={getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)};
  h.window.Image=class {
    naturalWidth=256; naturalHeight=300;
    set src(v){if(v)queueMicrotask(()=>this.onload?.());}
  };
  const L=h.window.Laya;
  L.Texture2D=class {loadImageSource(){} destroy(){this.destroyed=true;}};
  L.Texture=class {destroy(){this.destroyed=true;}};
  L.Sprite=class extends L.Sprite {constructor(){super();this.graphics.drawTexture=()=>{};}};
  h.manager.HaveOnlineByGeneralId=()=>false;
  h.manager.SendReqShareItem=()=>assert.fail('share request');
  const delayed=[];
  function avatar(general) {
    return {skinTex:{visible:true},width:146,height:172,children:[],addChild:h.window.Laya.Sprite.prototype.addChild,
      removeChild:h.window.Laya.Sprite.prototype.removeChild,generalCard:general,skinItemID:general.SkinId,loadSkinComplete(value){this.loaded=value;},
      SetSkin(id,x,y,z,form) { this.generalCard.JueXingState=form;this.skinItemID=id;
        delayed.push(this.loadSkinComplete.bind(this,id)); }};
  }
  function seatUI(index) {
    const general={CardId:389,SkinId:38901},second={CardId:389,SkinId:38902};
    const seat={Index:index,IsSelf:!index,General:general,GeneralId:389,General2:second,General2Id:389,
      IsFaceUp(n){return !n||this.revealed;},PlayerInfo:{ClientId:index+42}};
    const buttons=[];
    const top={seat, width:154,height:154,isZhu:true,render:{},
      get Activated(){return this.activated;},set Activated(v){this.activated=v;},
      onSKinClick(){assert.fail('native click');},OnSomeTextureOut(){},
      addDrawChild(b){buttons.push(b);},removeDrawChild(b){buttons.splice(buttons.indexOf(b),1);b.destroyed=true;},
      OnSomeTextureOver(){
        if(!this.seat.IsSelf || !h.manager.HaveOnlineByGeneralId(389))return;
        this.skinBtn=new class {
          width=26;height=24;x=90;y=27;
          InitSkin(normal,over,down){Object.assign(this,{normal,over,down});}
          size(w,h){this.width=w;this.height=h;}
          on(k,obj,fn){this.click=fn;}
          off(){this.click=null;}
        };
        this.addDrawChild(this.skinBtn);
      }};
    return {seat,seatAvatar:avatar(general),seatAvatarFu:avatar(second),otherTopManager:top,buttons};
  }
  const mine=seatUI(0),a=seatUI(1),b=seatUI(2);
  const scene={SelfSeatUi:mine,seatContainer:{seatUIs:[mine,a,b]}};
  context={scene,selfSeat:mine.seat,account:42};
  dispatcher={ShowWindowAfterCloseOther(name,other,id,token) {
    request=token;
    try {picker=h.open(id,true,name,!!dispatcher.wait);}
    finally {request=null;}
  }};
  h.tabs.attach();skin.configure(true);
  return {a,b,mine,scene,skin,h,context,delayed,dispatcher,prefs,get registrations(){return registrations;},
    open(ui=a,n=0){ui.otherTopManager.OnSomeTextureOver();ui.buttons.filter(x=>x.name!=='xcOtherSeatGear')[n].click();return picker;}};
}
function card(p,id){return p.view.itemList.find(i=>i.SkinID===id);}
function ol() {
  let edited;
  const f=setup((window,getContext)=>({
    ...require('../src/features/ten-year-native')({window,getContext,storage:{getItem:()=>null},
      getAvatars:()=>[],catalog:{generals:[],skins:[]}}),
    openOtherOl(target,valid){assert(valid(target));edited=target;return true;}
  })),
    {a,b,mine,scene,skin,h,delayed}=f;
  const top=a.otherTopManager;
  top.OnSomeTextureOver();assert.equal(a.buttons.length,2);assert.equal(mine.buttons.length,0);
  a.seat.revealed=true;skin.refresh();assert.equal(a.buttons.length,4);
  function column(i) {
    const upper=a.buttons[i],lower=a.buttons[i+1];
    assert(upper.visible && lower.visible);
    assert.equal(lower.name,'xcOtherSeatGear');
    assert.equal(lower.x+lower.width/2,upper.x+upper.width/2);
    assert.equal(lower.y,upper.y+upper.height+3);
    assert(lower.y+lower.height<=top.height);
  }
  column(0);column(2);
  assert(a.buttons[0].x+26<=77 && a.buttons[2].x>=77);
  top.infoBtn={visible:true,renderX:0,renderY:46,width:75,height:20};
  top.height=125;skin.refresh();column(0);column(2);
  assert.equal(a.buttons[0].y,27);
  const fixed=a.buttons.map(b=>[b.x,b.y]);
  top.playerNameTxt={visible:true,renderX:40,renderY:0,width:100,height:125};
  top.infoBtn.renderX=90;
  skin.refresh();
  assert.deepEqual(a.buttons.map(b=>[b.x,b.y]),fixed);
  top.playerNameTxt.visible=false;
  top.infoBtn.visible=false;top.height=46;skin.refresh();
  column(0);column(2);assert.equal(a.buttons[1].height,18);
  top.height=154;skin.refresh();assert.equal(a.buttons[1].height,24);
  const icon=a.buttons[1];
  assert.equal(icon.over,icon.normal);assert.equal(icon.down,icon.normal);
  top.render.getTextureByPosition=()=>icon;
  top.OnSomeTextureOut();
  assert.equal(icon.destroyed,undefined);
  top.OnSomeTextureOver();
  assert.equal(a.buttons[1],icon);
  top.render.getTextureByPosition=()=>null;
  icon.texture={width:40,height:30};
  skin.refresh();column(0);
  assert.deepEqual([icon.width,icon.height],[24,18]);
  top.renderScaleX=1.5;top.renderScaleY=1;
  icon.texture={width:32,height:32};
  skin.refresh();column(0);
  assert.equal(icon.width*top.renderScaleX,icon.height*top.renderScaleY);
  skin.refresh();column(0);
  assert.deepEqual([icon.width,icon.height],[16,24]);
  top.renderScaleX=1;skin.refresh();
  assert.deepEqual([icon.width,icon.height],[24,24]);
  a.buttons[1].click();
  assert.equal(f.registrations,0);
  assert.equal(edited.avatar,a.seatAvatar);
  a.buttons[3].click();
  assert.equal(edited.avatar,a.seatAvatarFu);
  assert(!h.wm.GetWindowData('ChangeSkinWindow'));
  top.OnSomeTextureOut();assert.equal(a.buttons.length,0);
  top.OnSomeTextureOver();assert.equal(a.buttons.length,4);
  top.Activated=true;assert.equal(a.buttons.length,0);top.Activated=false;skin.refresh();
  const p=f.open(a,1);
  assert.equal(f.registrations,0);assert(h.tabs.isOtherView(p.view));
  p.view.closeSelectSure();p.view.composeSkinClick({SkinID:38901});
  assert.deepEqual(p.view.sent,[]);assert(!p.win.closed);
  h.tabs.selectTab('peer:528');const picked=card(p,52801);picked.click();
  assert(p.win.closed);assert.deepEqual(p.view.sent,[]);
  assert.equal(a.seatAvatarFu.skinItemID,52801);assert.equal(a.seat.General2.JueXingState,undefined);
  assert.equal(a.seatAvatarFu.generalCard,a.seat.General2);
  assert.deepEqual([a,b,mine].map(ui=>ui.seatAvatar.skinItemID),[38901,38901,38901]);
  a.seatAvatarFu.skinItemID=38902;skin.refresh();assert.equal(a.seatAvatarFu.skinItemID,52801);
  a.seat.General2.SkinId=38901;skin.refresh();assert.equal(a.seatAvatarFu.skinItemID,38901);
  delayed[0]();assert.equal(a.seatAvatarFu.loaded,undefined);
  const classic=f.open();card(classic,0).click();assert.equal(a.seatAvatar.skinItemID,0);
  const reset=f.open();reset.win.children.find(c=>c.name==='xcSkinTabs').children.find(c=>c.name==='xcOtherSkinReset').click();
  assert.equal(a.seatAvatar.skinItemID,38901);
  const active=f.open();const stale=card(active,38902);a.seat.PlayerInfo.ClientId++;skin.refresh();stale.click();
  assert(active.win.closed);assert.deepEqual(active.view.sent,[]);assert.equal(a.seatAvatar.skinItemID,38901);
  f.dispatcher.wait=true;const pending=f.open();skin.configure(false);
  assert(!pending.win.isShowWait);assert(!a.buttons.length);
  const own=h.open(389,true,'ChangeSkinWindow');card(own,38902).click();
  assert.deepEqual(own.view.sent,[38902]);assert.equal(f.registrations,1);
  for(const key of ['IsViewer','IsReplay']){scene[key]=true;skin.configure(true);top.OnSomeTextureOver();assert(!a.buttons.length);skin.configure(false);scene[key]=false;}
  h.tabs.detach();
}
function rememberOL() {
  const first=setup();
  const p=first.open();
  card(p,38902).click();
  first.skin.refresh();
  assert.equal(first.b.seatAvatar.skinItemID,38901);
  assert.deepEqual(p.view.sent,[]);
  first.skin.configure(false);first.h.tabs.detach();
  const expired=setup(null,null,new Map(first.prefs));
  expired.skin.reset();
  expired.h.manager.GetGeneralSkinBySkinID=id=>({skinID:id,IsInComposeTime:false,IsInPresaleTime:false});
  expired.skin.refresh();
  assert.equal(expired.a.seatAvatar.skinItemID,38901,'expired choice stays dormant');
  expired.h.manager.GetGeneralSkinBySkinID=id=>({skinID:id,IsInComposeTime:false,IsInPresaleTime:true});
  expired.skin.reset();expired.skin.refresh();
  assert.equal(expired.a.seatAvatar.skinItemID,38902,'presale choice can resume');
  expired.skin.configure(false);expired.h.tabs.detach();
  const f=setup(null,null,first.prefs);
  const {a,b,mine,skin,context,prefs}=f;
  assert.deepEqual([a,b,mine].map(t=>t.seatAvatar.skinItemID),[38902,38902,38901]);
  assert.equal(f.registrations,0);
  skin.reset();context.account=987;a.seat.PlayerInfo.ClientId=200;
  a.seat.IsFaceUp=n=>a.seat.revealed && n===0;
  b.seat.General.CardId=b.seat.GeneralId=528;
  skin.refresh();
  assert.equal(a.seatAvatar.skinItemID,38901);
  assert.equal(b.seatAvatar.skinItemID,38901);
  a.seat.revealed=true;skin.refresh();
  assert.equal(a.seatAvatar.skinItemID,38902);
  card(f.open(),0).click();
  skin.reset();skin.refresh();assert.equal(a.seatAvatar.skinItemID,0);
  const panel=f.open();
  panel.win.children.find(c=>c.name==='xcSkinTabs').children.find(c=>c.name==='xcOtherSkinReset').click();
  assert.equal(prefs.size,0);skin.reset();skin.refresh();
  assert.equal(a.seatAvatar.skinItemID,38901);
  prefs.set('xcOtherSeatSkin.v1:389','{"type":"ol","id":12345678,"dynamic":false}');
  skin.reset();skin.refresh();assert.equal(a.seatAvatar.skinItemID,38901);
  prefs.set('xcOtherSeatSkin.v1:389','{');skin.reset();skin.refresh();
  assert.equal(a.seatAvatar.skinItemID,38901);
  skin.configure(false);f.h.tabs.detach();
}
async function cross() {
  const actors=new Set(), enters=[];
  const player={attach(){},reset(){},detach(){},prepare(){},stop(layer){actors.delete(layer);},
    show(layer,row,live,transform,ready){assert(live());actors.add(layer);layer.testAngle=transform().rotation;ready();},
    playEnter(layer){enters.push(layer);},play(layer){enters.push(layer);}};
  const ten=['dynamic:10',10,'天籁',1,null,null,0,0,[[1,'甲']],{resource:'ten',id:10,enter:{}}];
  const phone=['mobile:11',11,'清音',1,null,null,0,0,[[1,'甲']],null,{motion:1}];
  const mobile={byId:new Map([[phone[0],phone]]),pages:new Map([[1,new Map([['甲',[phone]]])]]),
    urls:()=>({seat:'seat',big:'big'}),ready:()=>true,hasMotion:()=>true,profile:()=>({}),
    watch(){},validate:async()=>true,clear(){},motion:player};
  let request,extension;
  const f=setup((window,getContext,storage = {getItem:key=>key==='xcTenYearDisplayBySkin.v1' ? JSON.stringify({10:{staticRotation:15,dynamicRotation:-25}}) : null})=>extension=require('../src/features/ten-year-native')({
    window,getContext,storage, getAvatars:()=>[], loadImage:async()=>({width:256,height:300}),
    catalog:{generals:[[389,1,'甲']],skins:[]},dynamicCatalog:[ten],dynamic:player,mobile
  }),{open(_v,label,entries,live,job){assert(live());assert(entries.length);request=job;},close(){}});
  const {h,skin,a,b}=f;
  let api,active;
  skin.connectVoices({connect(value){api=value;},refresh(list){active=list.map(t=>api.voiceSource(t)).filter(Boolean);}});
  const page=f.open(a);
  const bar=page.win.children.find(c=>c.name==='xcSkinTabs');
  const button=bar.children.find(c=>c.name==='xcTenYearVoiceButton');
  const reset=bar.children.find(c=>c.name==='xcOtherSkinReset');
  assert(button.visible && reset.x+100<=button.x);button.click();
  assert.equal(request.target.seat,a.seat);page.win.Close();assert.deepEqual(page.view.sent,[]);
  const tick=()=>new Promise(done=>setImmediate(done));
  const select=(ui,key)=>{
    const p=f.open(ui), item=p.view.itemList.find(i=>i.skinData?.[key]);
    assert(item,key+' missing');item.click();return p;
  };
  const first=select(a,'__xcTenYearEntry');await tick();
  assert(first.win.closed,h.logs.slice(-2).join(' '));assert.equal(a.seatAvatar.skinTex.visible,false);
  assert.deepEqual(active,[{key:ten[0],label:"甲",revision:0}]);
  skin.refresh();
  const gear=a.buttons.find(x=>x.name==='xcOtherSeatGear');
  assert(gear?.visible && gear.normal==='top_setting_normal');
  const anchor=a.buttons[0];
  assert(gear.x+gear.width<=anchor.x || gear.x>=anchor.x+anchor.width ||
    gear.y+gear.height<=anchor.y || gear.y>=anchor.y+anchor.height);
  const oldClick=gear.click;
  gear.click();assert.equal(f.registrations,0);
  a.otherTopManager.Activated=true;assert(gear.destroyed);oldClick();
  a.otherTopManager.Activated=false;
  const second=select(b,'__xcMobileEntry');await tick();
  assert(second.win.closed);assert.equal(actors.size,2);assert.equal(enters.length,2);
  assert.equal(enters[0].skinTex.rotation,15);assert.equal(enters[0].testAngle,-25);
  assert.equal(enters[1].testAngle,0);
  assert.equal(h.storage.getItem('xcTenYearMergedSkins.v1'),null);
  const late=select(a,'__xcMobileEntry');late.win.Close();await tick();
  assert.equal(actors.size,2);assert(actors.has(enters[0]));
  // A list cell may remain in itemList while the native view recycles its data.
  for(const replace of [false,true]){
    const pending=select(a,'__xcMobileEntry');
    const item=pending.view.itemList.find(i=>i.skinData?.__xcMobileEntry);
    if(replace)item.skinData={skinID:0};
    else item.skinData.__xcVoicePage='过期分页';
    await tick();
    assert(!pending.win.closed,'recycled cell must not apply a stale selection');
    assert(actors.has(enters[0]));
    assert.deepEqual(active.map(v=>v.key),[ten[0],phone[0]]);
    pending.win.Close();assert.deepEqual(pending.view.sent,[]);
  }
  assert.deepEqual([...f.prefs.keys()],['xcOtherSeatSkin.v1:389']);
  skin.reset();f.context.account=123;skin.refresh();await tick();
  assert.deepEqual(active.map(v=>v.key),[phone[0],phone[0]]);
  // Reopen with a cold catalog and an avatar that is not laid out yet.
  skin.reset();mobile.byId.clear();a.seatAvatar.width=0;skin.refresh();await tick();
  assert.equal(actors.size,0);
  mobile.byId.set(phone[0],phone);
  extension.updateCatalog({ten:{rows:[],remove:[],versions:[]}});
  skin.refresh();await tick();assert.equal(actors.size,1);
  a.seatAvatar.width=146;skin.refresh();await tick();assert.equal(actors.size,2);
  assert.deepEqual(active.map(v=>v.key),[phone[0],phone[0]]);
  select(a,'__xcTenYearEntry');await tick();
  skin.reset();skin.refresh();await tick();
  assert.deepEqual(active.map(v=>v.key),[ten[0],ten[0]]);
  select(b,'__xcMobileEntry');await tick();
  skin.reset();skin.refresh();
  // Explicit OL choice wins while both automatic portraits are loading.
  card(f.open(a),38902).click();await tick();
  assert.equal(actors.size,1);assert.equal(a.seatAvatar.skinTex.visible,true);
  assert.equal(b.seatAvatar.skinTex.visible,false);assert.deepEqual(first.view.sent,[]);
  assert.deepEqual(active.map(v=>v.ol ? v.id : v.key),[38902,phone[0]]);
  skin.configure(false);assert.deepEqual(active,[]);assert.equal(actors.size,0);assert.equal(b.seatAvatar.skinTex.visible,true);
  h.tabs.detach();
}
ol();
rememberOL();
cross().then(()=>process.stdout.write('other-seat-skin: ten-year/mobile seat layers, motion and stale selection passed\n')).catch(e=>{process.stderr.write(e.stack);process.exitCode=1;});
process.stdout.write('other-seat-skin: OL selector, secondary slots, stale callbacks, restore and account isolation passed\n');
