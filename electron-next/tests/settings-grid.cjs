// Real settings template and dynamic control owners; game actions are mocked.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8').replace(/\r\n/g, '\n');
function slice(a,b) { const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,a);return source.slice(i,j); }
const p=source.indexOf('  function D() {'),e=source.indexOf('    ];',p);
const strings=vm.runInNewContext(source.slice(source.indexOf('[',p),e+5));
const a='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/',b='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const decode=t=>Buffer.from([...t].map(c=>a.includes(c)?b[a.indexOf(c)]:c).join(''),'base64').toString('utf8');
const template=strings.filter(t=>t.length>3000).map(decode).find(t=>t.includes('id="wallpaperContainer"'));
const factories=['hand-cards','top-marquee','deck-visibility','ten-year-native'].map((name,i)=>'const '+['createHand','createMarquee','createDeck','createTenYear'][i]+'='+require('../src/features/'+name+'.js').toString()+';').join('\n');
const helpers=slice('  function findSwitchContainer(', '  function setLocalSkinSwitchState(')+slice('  function layoutClonedSwitchButton(', '  function setDebugSwitchState(')+slice('  function insertDebugButton(', '  // 皮肤屏蔽按钮：');
const layout=slice('  const settingsLayout = (() => {','  // 仅拥有秒杀区域')+slice('  const secKillPanel = (() => {','  function addFrame() {')+slice('  function _0x3f649d(', '  const _0x1b7acc =');
const owners=slice('  const transitionBlock =','  function _0x43fd79({')+slice('  // 皮肤屏蔽按钮：','  window.__xcInstallSkinEffectButton =');
const tooltips=slice('  let _0x5ee876 = !1,','  function _0x208a6c()');
function originalFunction(name){const i=source.indexOf('  function '+name+'('),j=source.indexOf('\n  }\n',i);assert(i>=0&&j>i);return source.slice(i,j+5);}
const popups=['initCardThemePopup','_0x208a6c','_0x310ee8','_0x5fdac7'].map(originalFunction).join('\n');
const bootstrap=slice('  function setLocalSkinSwitchState(', '  function findLocalSkinLayoutParent(')+
  slice('  let skinPanelTimer =', '  function runLocalSkinEnableInline()');
async function browserChecks() {
  const results=[],check=(name,fn)=>{fn();results.push(name);};
  const assert=(v,m)=>{if(!v)throw Error(m||'assertion failed');};
  const next=()=>new Promise(r=>setTimeout(r,80));
  const originalIds=Array.from(document.querySelectorAll('[id]'),n=>n.id);
  const originalShouQi=document.getElementById('autoSQKSwitch');
  const saved=new Map(),storage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
  const E={ROLL_OVER:'over',ROLL_OUT:'out',MOUSE_DOWN:'down',MOUSE_UP:'up',CLICK:'click'};
  class Sprite {
    constructor(){this.handlers=new Map();this.graphics={drawCircle(){},drawPoly(){}};}
    size(){} pos(x,y){Object.assign(this,{x,y});}
    on(type,owner,fn){assert(!this.handlers.has(type),'duplicate listener');this.handlers.set(type,fn);}
    off(type,owner,fn){if(this.handlers.get(type)===fn)this.handlers.delete(type);}
    emit(type){let stopped=false;this.handlers.get(type)?.({stopPropagation(){stopped=true;}});return stopped;}
    addChild(node){this.gear=node;node.parent=this;}
    destroy(){this.destroyed=true;this.parent.gear=null;}
    globalToLocal(p){return p;}
  }
  const createState=()=>Object.assign(new Sprite(),{parent:{}});
  const state=createState(),seat={},avatar={seat,generalCard:{CardId:346},loadSkin(){},parent:{localToGlobal:p=>p},
    x:0,y:0,pivotX:0,pivotY:0,scaleX:1,scaleY:1,width:146,height:172};
  const ui={seatAvatar:avatar,stateContainer:state},ctx={scene:{SelfSeatUi:ui},selfSeat:seat,account:123};
  saved.set('xcTenYearMergedSkins.v1',JSON.stringify({123:{346:'244001',2:'dynamic:700201'},999:{346:'244001'}}));
  const displayKey='xcTenYearDisplayBySkin.v1';
  let fail=false,alerts=0;
  const tenYear=createTenYear({window:{document,Laya:{Event:E,Sprite,Point:class{constructor(x,y){Object.assign(this,{x,y});}}}},
    storage:{getItem:storage.getItem,setItem(k,v){if(fail)throw Error('quota');storage.setItem(k,v);}},notify:()=>alerts++,
    catalog:{generals:[],skins:[[244001,'244001','随兄入蜀']]},dynamicCatalog:[['dynamic:700201','500201','动态·飞龙在天',,,,,,,{id:700201}]],
    getContext:()=>ctx,getAvatars:()=>[avatar]});
  const dialogNode=()=>document.getElementById('xcTenYearScaleDialog');
  function clickGear(){
    const node=ui.stateContainer;
    node.emit('over');
    assert(node.gear.visible&&['down','up','click'].every(type=>node.gear.emit(type)),'gear absorbs pointer events');
    node.emit('out');assert(!node.gear.visible&&dialogNode()?.isConnected,'pointer leaves for dialog');
  }
  tenYear.attach();tenYear.sync();
  check('self seat opens settings before mounting the grid, with no storage writes',()=>{
    clickGear();clickGear();
    assert(dialogNode().textContent.includes('随兄入蜀 · ID 244001')&&!saved.has(displayKey));
    dialogNode().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    assert(!dialogNode()&&!saved.has(displayKey));
  });
  window.__xcTenYearNative=tenYear;
  const general=()=>document.getElementById('xcSettingsGeneral'), blocking=()=>document.getElementById('xcSettingsBlocking');
  const setting=()=>general().closest('.setting');
  const openParent=()=>{setting().previousElementSibling.classList.add('active');setting().style.maxHeight='5000px';};
  const host={getTemplate:()=>document.getElementById("xcTopMarqueeTemplate")};
  const hand=createHand({window,document,storage,handHost:{connect:()=>()=>{},replay(){}},
    client:{getContainer:()=>null,getScene:()=>null,getSelectionContext:()=>null,isEnabled:()=>true,sort:()=>true,click(){},isHandCard:()=>false}});
  const marquee=createMarquee({window,document,storage,getLaya:()=>null,getTimer:()=>null});
  const deck=createDeck({window,document,storage,placeControl:settingsLayout.place,readCards:()=>[],readDiscardCards:()=>[],renderKnownCard:()=>document.createElement('span')});
  window.__xcIsTopMarqueeBlocked=()=>marquee.isBlocked();
  window.__xcSetTopMarqueeBlocked=value=>marquee.setBlocked(value);
  function mount(){
    if(!blockEffectPanel){_0x5fdac7();bindSwitches();}

    openParent();settingsLayout.mount();secKillPanel.mount();
    hand.start();waitForCardBackSwitch(0);
    marquee.start();marquee.attachMainPanel(host);installSkinEffectButton();
    deck.start();deck.mountControls();quanYuDisplay.mountControls();_0x3f649d();
    window[popupTable[554]]=window.innerWidth;_0x47344d();
  }
  function cleanup(){blockEffectPanel?.dispose();tenYear.unmountSettings();hand.dispose();marquee.dispose();deck.dispose();quanYuDisplay.cleanupControls();cleanupSkinEffectButton();secKillPanel.dispose();}
  const ordered=grid=>Array.from(grid.children).filter(n=>n.querySelector('input')&&getComputedStyle(n).display!=='none').sort((x,y)=>+getComputedStyle(x).order-+getComputedStyle(y).order);
  function assertGrid(grid){
    assert(getComputedStyle(grid).display==='grid','grid display');
    const items=ordered(grid);assert(items.length>0);
    for(let i=0;i<items.length;i++){
      const rect=items[i].getBoundingClientRect();assert(rect.width>50&&rect.height>30,'visible cell '+items[i].textContent);
      assert(getComputedStyle(items[i]).position==='static','normal flow');
      if(i%3)assert(Math.abs(rect.top-items[i-1].getBoundingClientRect().top)<1,'same row');
      else if(i)assert(rect.top>=items[i-3].getBoundingClientRect().bottom,'next row');
      if(i%3)assert(rect.left>=items[i-1].getBoundingClientRect().right-1,'no overlap');
    }
  }
  localStorage.removeItem('xcLocalSkinEnabled');
  localStorage.removeItem('xcVerticalNameEnabled');
  localStorage.removeItem('xcLocalOptimization.v1');
  const settings = () => document.getElementById('xcLocalOptimizationDialog');
  const prefs = () => JSON.parse(localStorage.getItem('xcLocalOptimization.v1'));
  let nameState;
  window.__xcLocalSkinSwitch.updateName=(vertical,skinName)=>{nameState={vertical,skinName};};
  mount();await next();
  check('actual local skin toggle is bidirectional, persisted and independent of the card theme',()=>{
    const button=document.getElementById('localSkinThemeSwitch'), card=document.getElementById('cardBackThemeSwitch'), before=card.checked;
    assert(!button.checked&&!button.disabled&&!starts,'default off');
    button.click();waitForCardBackSwitch(0);
    assert(button.checked&&!button.disabled&&starts===1&&prefs().enabled);
    window.__xcLocalSkinSwitch.dispose();window.__xcLocalSkinSwitch.mount();
    assert(button.checked&&starts===2&&stops===1,'enabled restored');
    button.click();assert(!button.checked&&!button.disabled&&stops===2&&!prefs().enabled);
    window.__xcLocalSkinSwitch.dispose();window.__xcLocalSkinSwitch.mount();
    assert(!button.checked&&starts===2&&card.checked===before,'disabled restored');
  });
  check('optimization gear and seat adjustments open separate dialogs',()=>{
    const input=document.getElementById('localSkinThemeSwitch'),caption=document.getElementById('localSkinThemeLabel'),before=input.checked;
    assert(caption.textContent==='本地优化'&&caption.querySelectorAll('.xc-settings-gear').length===1);
    assert(!document.querySelector('#xcVerticalNameToggle,#xcVerticalNameControl,#localSkinDebugLabel .xc-settings-gear'));
    caption.querySelector('.xc-settings-gear').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
    assert(settings().open&&!dialogNode()&&input.checked===before);
    const items=Array.from(settings().querySelectorAll('input'));
    assert(items.map(n=>n.getAttribute('aria-label')).join(',')==='本地皮肤,切换他人皮肤,竖向名字,皮肤名字');
    assert(items.map(n=>+n.checked).join('')==='1000');
    const switches=Array.from(settings().querySelectorAll('label.switch'));
    assert(switches.length===4,'four global switches in optimization dialog');
    assert(settings().getBoundingClientRect().bottom-switches[3].getBoundingClientRect().bottom<48,'dialog fits its rows');
    for (const [i,toggle] of switches.entries()) {
      const track=toggle.querySelector('input[role=switch] + .slider'),status=toggle.querySelector('.slider + .status');
      assert(track&&status&&items[i].parentNode===toggle&&getComputedStyle(items[i]).opacity==='0','no visible checkbox');
      assert(track.offsetWidth===56&&track.offsetHeight===26,'global switch dimensions');
      assert(getComputedStyle(status,'::before').content===(items[i].checked?'"开"':'"关"'),'global on/off text');
      assert(toggle.getBoundingClientRect().right<=settings().getBoundingClientRect().right,'switch stays in dialog');
    }
    switches[0].querySelector('.slider').click();
    settings().querySelector('label[for="'+items[3].id+'"]').click();
    assert(getComputedStyle(switches[0].querySelector('.status'),'::before').content==='"关"');
    assert(getComputedStyle(switches[3].querySelector('.status'),'::before').content==='"开"');
    assert(!settings().querySelector('[data-dependency]').hidden&&items[3].checked&&prefs().skinName&&!prefs().skin);
    settings().querySelector('button').click();
    assert(!settings()&&!input.checked&&starts===2);
    items[0].click();assert(!prefs().skin,'detached input cannot save');
    caption.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    assert(settings().querySelector('[name=skinName]').checked);
    settings().querySelector('[name=skinName]').click();
    settings().querySelector('[name=skin]').click();
    settings().dispatchEvent(new Event('cancel'));
    assert(!settings());
    clickGear();const dialog=dialogNode();
    const range=document.getElementById('xcTenYearScale-static'),number=document.getElementById('xcTenYearScale-dynamic-number');
    range.value='150';range.dispatchEvent(new Event('input',{bubbles:true}));
    number.value='80';number.dispatchEvent(new Event('change',{bubbles:true}));
    assert(tenYear.getScales().static===150&&tenYear.getScales().dynamic===80,'independent live inputs');
    assert(document.getElementById('xcTenYearScale-static-number').value==='150'&&document.getElementById('xcTenYearScale-dynamic').value==='80','paired inputs synchronized');
    assert(JSON.parse(saved.get(displayKey))[244001].dynamic===80,'preferences saved');
    number.value='';number.dispatchEvent(new Event('change'));assert(number.value==='80','empty input restores preference');
    const x=document.getElementById('xcTenYearScale-staticX'),y=document.getElementById('xcTenYearScale-dynamicY-number');
    x.value='17';x.dispatchEvent(new Event('input'));y.value='-12';y.dispatchEvent(new Event('change'));
    assert(tenYear.getDisplaySettings().staticX===17&&tenYear.getDisplaySettings().dynamicY===-12,'independent static/dynamic pan controls save immediately');
    fail=true;range.value='180';range.dispatchEvent(new Event('input'));dialog.querySelector('[data-reset]').click();fail=false;
    assert(alerts===2&&range.value==='150'&&number.value==='80','failed save/reset restores controls');
    dialog.querySelector('[data-close]').click();assert(!dialogNode()&&input.checked===before,'close preserves local skin state');
  });
  check('delayed layout keeps exactly one active local optimization gear',()=>{
    const input=document.getElementById('localSkinThemeSwitch'),caption=document.getElementById('localSkinThemeLabel');
    layoutLocalSkinButton(input.closest('label.switch'),document.getElementById('cardBackThemeSwitch'));
    caption.click();caption.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
    assert(caption.querySelectorAll('.xc-settings-gear').length===1&&!dialogNode()&&settings().open);
    settings().querySelector('button').click();
  });
  check('stationary hover, account, general, OL, seat rebuild, scene and stale events',()=>{
    clickGear();const stale=document.getElementById('xcTenYearScale-static'),snapshot=saved.get(displayKey);
    state.emit('over');avatar.generalCard.CardId=2;tenYear.sync();assert(state.gear.visible&&!dialogNode());
    clickGear();assert(dialogNode().textContent.includes('700201'));
    stale.value='200';stale.dispatchEvent(new Event('input'));assert(saved.get(displayKey)===snapshot);
    state.emit('over');avatar.generalCard.CardId=9;tenYear.sync();assert(!state.gear.visible&&!dialogNode());
    avatar.generalCard.CardId=346;tenYear.sync();assert(state.gear.visible);
    clickGear();const reset=dialogNode().querySelector('[data-reset]');ctx.account=999;reset.click();
    assert(!dialogNode()&&saved.get(displayKey)===snapshot);
    tenYear.sync();clickGear();assert(document.getElementById('xcTenYearScale-static').value==='150');
    const delayed=dialogNode().querySelector('[data-reset]');
    ui.stateContainer=createState();delayed.click();assert(!dialogNode()&&saved.get(displayKey)===snapshot);
    tenYear.sync();assert(!state.gear&&!state.handlers.size&&!dialogNode());
    clickGear();ctx.scene={SelfSeatUi:ui};tenYear.sync();assert(!dialogNode());
    ui.stateContainer.emit('over');ui.stateContainer.gear.emit('down');
    ctx.account=123;ui.stateContainer.gear.emit('up');ui.stateContainer.gear.emit('click');
    assert(!dialogNode()&&!ui.stateContainer.gear.visible,'changed account cancels pending press');
    tenYear.sync();
    avatar.seat={};ui.stateContainer.emit('over');assert(!ui.stateContainer.gear.visible);
    avatar.seat=seat;ctx.account=123;tenYear.sync();
    clickGear();tenYear.detach();assert(!dialogNode()&&!ui.stateContainer.gear&&!ui.stateContainer.handlers.size);
    tenYear.attach();tenYear.sync();
  });
  check('real startup keeps debug and omits the retired hand row',()=>{
    const debug=document.getElementById('localSkinDebugSwitch'),grid=document.getElementById('xcSettingsTrailing');
    assert(debug&&debug.closest('.xc-settings-flow-item').getBoundingClientRect().height>0,'debug switch visible');
    assert(grid.querySelectorAll('input').length===1&&grid.querySelector('input')===debug,'only live debug control');
    assert(!document.querySelector('#handSortPanelSwitch,#xcHandSortSwitchRow,#xcHandSortSettingsButton,#handSortPanelLabel,[data-xc-settings-key="handSortPanelSwitch"]'),'no hand control or empty slot');
    assert(!document.getElementById('xcTenYearSkinsButton')&&!document.getElementById('xcTenYearSkinPanel'),'retired controls absent');
  });
  check('common settings fill the former Xu Shao slot',()=>{
    assert(!document.querySelector('#xcXuShaoToggle,#xcXuShaoControl'));
    assert(ordered(general())[2].querySelector('input').id==='autoSQKSwitch');
  });
  check('all three sections use three-column automatic lists',()=>{assertGrid(general());assertGrid(blocking());assertGrid(document.getElementById('xcSettingsDaily'));});
  check('all three lists use the reduced eight-pixel row gap',()=>{
    for(const id of ['xcSettingsGeneral','xcSettingsBlocking','xcSettingsDaily'])assert(getComputedStyle(document.getElementById(id)).rowGap==='8px',id);
  });
  check('horizontal button spacing shrinks by three pixels with extra edge inset',()=>{
    for(const id of ['xcSettingsGeneral','xcSettingsBlocking','xcSettingsDaily']){
      const grid=document.getElementById(id),style=getComputedStyle(grid),items=ordered(grid).slice(0,3);
      assert(style.paddingLeft==='4.5px'&&style.paddingRight==='4.5px','symmetric inset '+id);
      const centers=()=>items.map(item=>{const rect=item.querySelector('.switch').getBoundingClientRect();return rect.left+rect.width/2});
      const after=centers(),oldStyle=grid.getAttribute('style');
      grid.style.paddingLeft=grid.style.paddingRight='0px';const before=centers();
      if(oldStyle===null)grid.removeAttribute('style');else grid.setAttribute('style',oldStyle);
      for(let i=1;i<3;i++)assert(Math.abs((before[i]-before[i-1])-(after[i]-after[i-1])-3)<0.05,'button spacing reduced by 3px '+id);
      assert(Math.abs(after[0]-before[0]-3)<0.05&&Math.abs(before[2]-after[2]-3)<0.05,'outer buttons move inward 3px '+id);
    }
  });
  const gearIds=['localSkinThemeSwitch','skinPaperSwitch','cardBackThemeSwitch','effectBlockSwitch','xcDeckVisibilityToggle'];
  function assertGears(hitTest=false){
    for(const id of gearIds){
      const item=document.getElementById(id).closest('.xc-settings-flow-item'),caption=item.querySelector('.explanation');
      const icons=caption.querySelectorAll('.xc-settings-gear svg');
      assert(icons.length===1,'one explicit gear for '+id);
      const rect=icons[0].getBoundingClientRect();assert(rect.width>=11&&rect.height>=11,'visible vector gear for '+id);
      assert(getComputedStyle(caption,'::after').content==='none','no duplicate pseudo gear for '+id);
      if(hitTest){
        caption.scrollIntoView({block:'center'});
        const hit=icons[0].getBoundingClientRect(),target=document.elementFromPoint(hit.left+hit.width/2,hit.top+hit.height/2);
        assert(target&&caption.contains(target),'gear hit reaches original caption for '+id);
      }
    }
  }
  check('remaining settings keep clickable vector gears',()=>assertGears(true));
  check('wallpaper, card theme and effect-block gear clicks use original popup handlers',()=>{
    initCardThemePopup();_0x310ee8();_0x5fdac7();
    for(const [id,dialogId] of [['skinPaperSwitch','wallpaperDialog'],['cardBackThemeSwitch','cardThemeDialog'],['effectBlockSwitch','blockEffectDialog']]){
      const input=document.getElementById(id),before=input.checked;
      input.closest('.xc-settings-flow-item').querySelector('.xc-settings-gear').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
      const dialog=document.getElementById(dialogId);assert(dialog.open,'original dialog '+dialogId);assert(input.checked===before,'gear does not toggle '+id);dialog.close();
    }
  });
  check('effect-block popup stays centered in the game viewport with bounded scrolling',()=>{
    const input=document.getElementById('effectBlockSwitch'),dialog=document.getElementById('blockEffectDialog');
    const gear=input.closest('.xc-settings-flow-item').querySelector('.xc-settings-gear');
    const open=()=>gear.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
    function centered(){
      const rect=dialog.getBoundingClientRect();
      const width=document.documentElement.clientWidth,height=document.documentElement.clientHeight;
      assert(Math.abs(rect.left+rect.width/2-width/2)<1,'horizontal viewport center');
      assert(Math.abs(rect.top+rect.height/2-height/2)<1,'vertical viewport center');
      assert(rect.left>=15&&rect.top>=15&&rect.right<=width-15&&rect.bottom<=height-15,'visible viewport bounds '+JSON.stringify([rect,width,height,innerWidth,innerHeight]));
    }
    open();assert(dialog.open);centered();dialog.querySelector('.dialog-close-btn').click();assert(!dialog.open,'original close button');
    const shell=document.getElementById('createIframe'),transform=shell.style.transform;
    shell.style.transform='scale(0.7)';open();centered();
    window.dispatchEvent(new Event('resize'));centered();
    assert(getComputedStyle(dialog).overflowY==='auto','overflow scroll policy');
    dialog.close();shell.style.transform=transform;
    open();centered();dialog.dispatchEvent(new MouseEvent('click',{bubbles:true}));assert(!dialog.open,'original backdrop close');
  });
  const blockDialog=()=>document.getElementById('blockEffectDialog'),master=()=>document.getElementById('effectBlockSwitch');
  const cells=()=>[...blockDialog().querySelectorAll('.dialog-content > .switch-container')];
  const names=['屏蔽广告','屏蔽MVP结算','屏蔽开包动画','屏蔽公告','屏蔽弹幕','屏蔽老仙特效','屏蔽牌局互动','屏蔽锦囊特效','屏蔽击杀特效','屏蔽进场动画','屏蔽回血特效','皮肤屏蔽','屏蔽他人动态','屏蔽过场结算'];
  function checkDialogLayout(){
    const panel=blockDialog();
    assert(panel.querySelector('h3').textContent==='屏蔽设置'&&!panel.querySelector('.cardback-title'),'single heading');
    const rows=cells();assert(rows.map(node=>node.querySelector('.explanation').textContent).join()===names.join(),'14 indexed cells');
    const box=panel.getBoundingClientRect();
    assert(Math.abs(box.width-Math.min(480,document.documentElement.clientWidth-32))<1,'dialog width '+box.width);
    assert(panel.scrollWidth<=panel.clientWidth,'no horizontal scroll');
    rows.forEach((cell,i)=>{
      const r=cell.getBoundingClientRect(),slider=cell.querySelector('.slider').getBoundingClientRect();
      const caption=cell.querySelector('.explanation').getBoundingClientRect();
      assert(slider.width===56&&caption.bottom<=slider.top+1&&Math.abs(slider.left+slider.width/2-r.left-r.width/2)<1,'centered '+i);
      assert(cell.scrollWidth<=cell.clientWidth+1,'caption fits '+i);
      if(i%4)assert(r.left>=rows[i-1].getBoundingClientRect().right-1&&Math.abs(r.top-rows[i-1].getBoundingClientRect().top)<1,'same row '+i);
      if(i>=4)assert(r.top>=rows[i-4].getBoundingClientRect().bottom&&Math.abs(r.left-rows[i-4].getBoundingClientRect().left)<1,'new row '+i);
    });
  }
  check('one heading and 4+4+4+2 centered cells',()=>{blockDialog().showModal();checkDialogLayout();blockDialog().close();});
  master().click();await new Promise(resolve=>setTimeout(resolve,140));
  check('master opens without enabling effects',()=>{
    assert(blockDialog().open&&!master().checked&&!globalConfig.effectBlockSwitch&&!globalConfig.skipWindowSwitch);
    blockDialog().close();
  });
  const prefControls=()=>cells().map(cell=>cell.querySelector('input'));
  check('all 14 independent changes update the master without mixing the two legacy groups',()=>{
    for(const input of prefControls()){
      const local=input.dataset.group==='local',win=input.dataset.group==='skipWindow';
      input.click();
      assert(input.checked&&master().checked,input.id+' on');
      assert(globalConfig.skipWindowSwitch===win&&globalConfig.effectBlockSwitch===(!local&&!win),input.id+' group');
      assert(local?!Object.hasOwn(globalConfig,input.id):globalConfig[input.id],input.id+' config');
      input.click();
      assert(!input.checked&&!master().checked&&!globalConfig.effectBlockSwitch&&!globalConfig.skipWindowSwitch,input.id+' off');
    }
  });
  check('mixed master off clears all persisted choices and leaves neighboring preferences alone',()=>{
    for(const input of prefControls())input.click();
    assert(prefControls().every(input=>input.checked)&&master().checked,'mixed');
    master().click();
    assert(!master().checked&&prefControls().every(input=>!input.checked),'master off');
    assert(localStorage.getItem('xcTransitionBlock')==='false'&&!marquee.isBlocked()&&!window.__xcIsSkinEffectsBlocked()&&saved.get('xcTopMarqueeBlocked')==='false'&&localStorage.getItem('xcSkinEffectsBlocked')==='false','local prefs');
    assert(!globalConfig.effectBlockSwitch&&!globalConfig.skipWindowSwitch&&quanYuDisplay.allSelected);
    for(const key of blockingPreferences)assert(settingsWrites.get(key)===false&&localStorage.getItem(Id_Key_Value.find(([k])=>k===key)[1])==='false',key+' off persisted');
  });
  const savedSettings=Array.from(settingsWrites,([settingKey,value])=>({settingKey,value:String(value)}));
  master().click();blockEffectPanel.dispose();_0x5fdac7();
  await new Promise(resolve=>setTimeout(resolve,130));
  await setServerSetting(true,savedSettings);
  check('remount cancels delayed opens and account restore preserves all-off',()=>{
    assert(!blockDialog().open&&!master().checked&&prefControls().every(input=>!input.checked));
    assert(savedSettings.length===11&&savedSettings.every(s=>s.value==='false'),'all static keys saved');
  });
  window.__xcSetSkinEffectsBlocked(true);
  await setServerSetting(true,[{settingKey:'effectBlockSwitch',value:'false'},{settingKey:'skipNoticeWindowSwitch',value:'true'}]);
  check('restoring the old summary never clears local flags or activates unrelated effects',()=>{
    assert(window.__xcIsSkinEffectsBlocked()&&master().checked&&globalConfig.skipNoticeWindowSwitch&&!globalConfig.effectBlockSwitch,'restore');
    document.getElementById('skipNoticeWindowSwitch').click();
    assert(master().checked&&!globalConfig.skipWindowSwitch,'local only');
    window.__xcSetSkinEffectsBlocked(false);assert(!master().checked,'bridge off');
    blockEffectPanel.dispose();globalConfig.skipWindowSwitch=true;_0x5fdac7();
    assert(prefControls().filter(input=>input.checked).length===5,'migrate five old window preferences');
    master().click();assert(!master().checked);
  });
  check('blocking heading matches daily style and precedes daily section',()=>{
    const heading=document.getElementById('xcSettingsBlockingHeading'),daily=document.getElementById('xcSettingsDaily').previousElementSibling;
    assert(heading.textContent==='屏蔽设置'&&heading.className===daily.className);
    for(const k of ['fontSize','color','fontWeight','paddingTop'])assert(getComputedStyle(heading)[k]===getComputedStyle(daily)[k]);
    assert(heading.compareDocumentPosition(daily)&Node.DOCUMENT_POSITION_FOLLOWING);
  });
  check('blocking list has one row in the requested order',()=>{
    assert(ordered(blocking()).map(n=>n.querySelector('input').id).join(',')==='effectBlockSwitch,generalSwitch,xcQuanYuDisplayToggle');
  });
  check('four settings sections have exact titles, shared style and requested order',()=>{
    const headings=Array.from(setting().querySelectorAll(':scope > h4[data-xc-settings-heading]'));
    assert(headings.map(n=>n.textContent).join(',')==='常用设置,屏蔽设置,普通设置,调试');
    assert(headings.every(n=>n.className==='jie-group-title'));
    assert(setting().lastElementChild.id==='xcSettingsTrailing');
  });
  check('requested controls move between common, normal and debug without replacement',()=>{
    for(const id of ['skipProbWindowSwitch','countDownSwitch','seatUISwitch','xcSecKillPanelToggle'])
      assert(document.getElementById(id).closest('.xc-settings-grid').id==='xcSettingsDaily',id);
    for(const id of ['skinPaperSwitch','cardLabelSwitch','autoSQKSwitch','tianshuSwitch','CDKNotificationSwitch'])
      assert(document.getElementById(id).closest('.xc-settings-grid').id==='xcSettingsGeneral',id);
    assert(document.getElementById('localSkinDebugSwitch').closest('.xc-settings-grid').id==='xcSettingsTrailing');
    assert(document.getElementById('autoSQKSwitch')===originalShouQi);
    assert(originalShouQi.closest('.xc-settings-flow-item').querySelector('.explanation').textContent==='定向刷牌');
    assert(originalShouQi.closest('.xc-settings-flow-item').getAttribute('data-tooltip')==='斗地主使用, 自动使用手气卡定向刷到选中的牌');
    assert(ordered(document.getElementById('xcSettingsDaily')).length===7);
    for(const id of ['task','autoTaskSwitch','autoSignSkipSwitch']) assert(!document.getElementById(id),id);
    for(const id of ['autoSignSwitch','autoYueKaSwitch','yuekaRemindSwitch','autoKanShuSwitch','autoDrumSwitch','autoWuJiangSwitch'])assert(!document.getElementById(id),id);
  });
  check('original IDs and hidden activation/seckill defaults remain',()=>{
    for(const id of originalIds)assert(document.querySelectorAll('[id="'+id+'"]').length===1,'ID '+id);
    assert(document.getElementById('xcSecKillPanel').hidden&&!document.getElementById('xcSecKillPanelToggle').checked);
    assert(document.getElementById('ACSubmit').closest('.ACContainer').style.display==='none');
  });
  function assertDescriptions(){
    for(const [id,text] of Object.entries({
      localSkinThemeSwitch:'点击齿轮设置本地皮肤、切换他人皮肤、竖向名字和皮肤名字',
      xcTopMarqueeToggle:'关闭顶部烦人的公告跑马灯',
    })){
      const input=document.getElementById(id),item=input.closest('.xc-settings-flow-item,.switch-container[data-tooltip]');assert(item.getAttribute('data-tooltip')===text,id+' tooltip');
    }
  }
  check('remaining requested tooltips match verbatim on actual dynamic owner controls',assertDescriptions);
  function assertHoverDescriptions(){
    for(const id of ['localSkinThemeSwitch','xcTopMarqueeToggle']){
      const input=document.getElementById(id),item=input.closest('.xc-settings-flow-item,.switch-container[data-tooltip]');
      const caption=item.querySelector('.explanation,.xc-settings-caption'),slider=item.querySelector('.slider');
      _0x154f77();
      caption.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,relatedTarget:null}));
      assert(_0x462817&&_0x462817.textContent===item.getAttribute('data-tooltip'),id+' actual caption hover description missing');
      assert(getComputedStyle(_0x462817).visibility!=='hidden'&&_0x462817.getBoundingClientRect().width>0,id+' tooltip visible');
      caption.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,relatedTarget:slider}));
      assert(getComputedStyle(_0x462817).visibility!=='hidden',id+' moving within control does not hide tooltip');
      slider.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,relatedTarget:caption}));
      slider.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,relatedTarget:document.body}));
      assert(getComputedStyle(_0x462817).visibility==='hidden',id+' leaving control hides tooltip');
    }
  }
  check('real tooltip delegation shows descriptions on captions and switches, then hides on leave',assertHoverDescriptions);
  check('dynamic controls keep their original change handlers',()=>{
    const toggle=document.getElementById('xcTopMarqueeToggle');toggle.checked=true;toggle.dispatchEvent(new Event('change',{bubbles:true}));assert(marquee.isBlocked());
    const skin=document.getElementById('xcSkinEffectToggle');skin.checked=true;skin.dispatchEvent(new Event('change',{bubbles:true}));assert(window.__xcIsSkinEffectsBlocked());
    const q=document.getElementById('xcQuanYuDisplayToggle');q.checked=false;q.dispatchEvent(new Event('change',{bubbles:true}));assert(!quanYuDisplay.allSelected);
    assert(!document.getElementById('handSortPanelSwitch')&&!hand.isVisible());
  });
  check('deck settings gear opens without a hand settings row',()=>{
    assert(!document.getElementById('xcHandSortSettingsButton'));
    document.getElementById('xcDeckVisibilityControl').querySelector('.xc-settings-gear').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));assert(document.getElementById('xcDeckVisibilitySettings'));document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  });
  check('removing an item automatically fills its cell',()=>{
    const item=ordered(blocking())[1],following=ordered(blocking())[2],old=item.getBoundingClientRect();item.remove();
    assert(Math.abs(following.getBoundingClientRect().left-old.left)<1,'gap filled');blocking().appendChild(item);assertGrid(blocking());
  });
  const styles=ordered(general()).concat(ordered(blocking())).map(n=>n.getAttribute('style')).join('|');
  const generalIDs=ordered(general()).map(n=>n.querySelector('input').id).join(',');
  for(let i=0;i<5;i++)mount();await next();
  check('repeated installs keep unique controls and stable normal-flow styles',()=>{
    assert(ordered(general()).map(n=>n.querySelector('input').id).join(',')===generalIDs&&ordered(blocking()).length===3);assert(styles===ordered(general()).concat(ordered(blocking())).map(n=>n.getAttribute('style')).join('|'));
    assertGears();
    assert(document.querySelectorAll('#localSkinThemeLabel .xc-settings-gear').length===1&&!dialogNode());
    assertDescriptions();
    assertHoverDescriptions();
  });
  const shell=document.getElementById('createIframe');shell.style.transform='scale(0.8)';await next();
  check('scaled panel still has three aligned columns',()=>{assertGrid(general());assertGrid(blocking());});shell.style.transform='';
  setting().previousElementSibling.classList.remove('active');setting().style.maxHeight='';await next();
  check('layout notifications do not reopen collapsed settings',()=>assert(setting().style.maxHeight===''));
  openParent();_0x3f649d();
  check('expanded settings height includes new groups',()=>assert(parseFloat(setting().style.maxHeight)>=setting().scrollHeight));
  const markup=document.getElementById('iframe-source').innerHTML;
  const oldLocal=document.getElementById('localSkinThemeSwitch').closest('label.switch');
  oldLocal.querySelector('input').click();
  const oldSource=document.getElementById('cardBackThemeSwitch');
  const oldMaster=master(),oldNotice=document.getElementById('skipNoticeWindowSwitch');
  cleanup();document.getElementById('iframe-source').innerHTML=markup;
  // Remove copied dynamic DOM; each owner recreates its own handlers.
  for(const id of ['localSkinThemeSwitch','localSkinDebugSwitch']){const input=document.getElementById(id);input?.closest('.xc-settings-flow-item')?.remove();}
  for(const id of ['xcTopMarqueeSwitchRow','xcSkinEffectSwitchRow','xcDeckVisibilityControl','xcQuanYuDisplayControl'])document.getElementById(id)?.remove();
  mount();await next();
  check('rebuilding the grid never restores hand settings',()=>assert(!document.querySelector('#handSortPanelSwitch,#xcHandSortSwitchRow,#xcHandSortSettingsButton,#handSortPanelLabel')));
  check('DOM rebuild restores list layout and dynamic owners without duplicate inputs',()=>{
    blockDialog().showModal();checkDialogLayout();blockDialog().close();
    oldNotice.click();oldMaster.click();
    assert(!globalConfig.skipNoticeWindowSwitch,'detached option cannot write');
    assert(master().checked&&marquee.isBlocked()&&window.__xcIsSkinEffectsBlocked(),'rebuilt local-only master');
    assertGrid(general());assertGrid(blocking());assert(ordered(general()).map(n=>n.querySelector('input').id).join(',')===generalIDs&&ordered(blocking()).length===3);
    const ids=Array.from(setting().querySelectorAll('input[id]'),n=>n.id);assert(ids.length===new Set(ids).size);
    assertGears();
    assert(document.querySelectorAll('#localSkinThemeLabel .xc-settings-gear').length===1&&!dialogNode());
    assertDescriptions();
    assertHoverDescriptions();
  });
  check('rebuilt settings keep one active skin switch and discard the old control',()=>{
    const button=document.getElementById('localSkinThemeSwitch');
    oldLocal.querySelector('input').click();
    assert(button.checked&&starts===3&&stops===2);
    button.click(); assert(!button.checked&&stops===3);
  });
  check('scale settings rebuild preserves preferences and rejects stale detached handlers',()=>{
    tenYear.sync();clickGear();const stale=document.getElementById('xcTenYearScale-static'),old=tenYear.getScales();
    const nativeSwitch=document.getElementById('localSkinThemeSwitch');
    tenYear.unmountSettings();
    assert(nativeSwitch.isConnected&&!document.getElementById('xcTenYearScaleDialog'),'settings cleanup preserves local-skin control');
    tenYear.sync();clickGear();
    stale.value='200';stale.dispatchEvent(new Event('input'));
    assert(tenYear.getScales().static===old.static&&document.getElementById('xcTenYearScale-dynamic-number').value==='80');
    assert(!document.getElementById('xcTenYearScaleToggle')&&document.querySelectorAll('#xcTenYearScaleDialog').length===1);
    document.getElementById('xcTenYearScaleDialog').querySelector('[data-reset]').click();
    assert(tenYear.getScales().static===100&&tenYear.getScales().dynamic===100&&tenYear.getDisplaySettings().staticX===0&&tenYear.getDisplaySettings().dynamicY===0,'reset restores zoom and pan defaults');
  });
  check('all 32 preference combinations, effective branches and disabled presets',()=>{
    const master=document.getElementById('localSkinThemeSwitch');
    for (let mask=0;mask<32;mask++) {
      const [enabled,skin,vertical,skinName,otherPlayers]=[16,8,4,2,1].map(flag=>!!(flag&mask));
      if (master.checked!==enabled) master.click();
      document.getElementById('localSkinThemeLabel').click();
      for(const input of settings().querySelectorAll('input')) {
        if(input.checked!==({skin,vertical,skinName,otherPlayers})[input.name])input.click();
      }
      const saved=prefs();
      assert(saved.enabled===enabled&&saved.skin===skin&&saved.vertical===vertical&&saved.skinName===skinName&&saved.otherPlayers===otherPlayers,'saved '+mask);
      assert(window.__localSkinDebug.started===(enabled&&skin)&&nameState.vertical===(enabled&&vertical)&&
        nameState.skinName===(enabled&&skin&&skinName),'effective '+mask);
      assert(settings().querySelector('[data-dependency]').hidden===skin);
      settings().querySelector('button').click();
    }
    master.click();assert(!window.__localSkinDebug.started&&!nameState.vertical&&!nameState.skinName);
    master.click();assert(window.__localSkinDebug.started&&nameState.vertical&&nameState.skinName);
    assert(!localStorage.xcLocalSkinEnabled&&!localStorage.xcVerticalNameEnabled);
  });
  check('old local skin layout callbacks cannot steal rebuilt captions',()=>{
    const caption=document.getElementById('localSkinThemeLabel'),parent=caption.parentNode;
    layoutLocalSkinButton(oldLocal,oldSource);
    assert(caption.isConnected&&caption.parentNode===parent);
  });
  cleanup();await next();
  check('dispose removes owned dynamic controls and no callbacks recreate them',()=>{
    for(const id of ['handSortPanelSwitch','xcTopMarqueeToggle','xcSkinEffectToggle','xcDeckVisibilityToggle','xcQuanYuDisplayToggle'])assert(!document.getElementById(id),id);
  });
  mount();setting().scrollIntoView();tenYear.sync();clickGear();await next();
  check('scale dialog stays centered in the viewport after settings scroll',()=>{
    const rect=document.getElementById('xcTenYearScaleDialog').getBoundingClientRect();
    assert(Math.abs(rect.left+rect.width/2-document.documentElement.clientWidth/2)<1&&Math.abs(rect.top+rect.height/2-document.documentElement.clientHeight/2)<1,'viewport center '+JSON.stringify({x:rect.x,y:rect.y,w:rect.width,h:rect.height}));
  });
  document.getElementById('xcSettingsGridTestResult').textContent=JSON.stringify(results);
}
const browser=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);assert(browser);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xc-settings-grid-test-')),file=path.join(dir,'test.html');
const html=template.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/url\([^)]*\)/g,'none').replace(/\bsrc="https?:[^"]*"/g,'');
const stubs='const LOCAL_SKIN_SWITCH_ID="localSkinThemeSwitch",LOCAL_SKIN_LABEL_ID="localSkinThemeLabel",LOCAL_SKIN_TEXT="本地优化",DEBUG_SWITCH_ID="localSkinDebugSwitch",DEBUG_LABEL_ID="localSkinDebugLabel",DEBUG_TEXT="打开调试",DEBUG_BUTTON_X_OFFSET=0;const skinCatalogClient={start(){},stop(){}};const nativeSkinLink={getHolder:()=>({GetOnlineSKinList(){},SendClientGeneralSkinReq(){}})};window.SGSMODULE=[];window.__xcLayaFacade=()=>({GetWindow(){}});let starts=0,stops=0;function runLocalSkinEnableInline(){starts++;window.__localSkinDebug={started:true,stop(){if(this.started)stops++;this.started=false;}};return true}function notifyLocalSkinError(e){throw e}function notifyLocalSkinInfo(){}function setDebugSwitchState(i){i.checked=false}function openDebugFromButton(){}const laya={gamescene:null};function _0x43fd79(){}function appendLocalSkinDebugLine(){}';
const tables=require('../../doc/彩虹表.js').tables;
const preferences=[
  'const settingsWrites=new Map(),recSetting=({settingKey,value})=>settingsWrites.set(settingKey,value),_0x2dd085=()=>{};',
  'const _0x3cdad4={v:true,userID:123},_0x4efae6=k=>('+JSON.stringify(tables._0x3911.all)+')[k],_0x1ca036=k=>('+JSON.stringify(tables._0x2e57.all)+')[k];',
  'const _0x3bd896=(k,v)=>localStorage.setItem(k,JSON.stringify(v)),_0x18bfd1=(k,d)=>JSON.parse(localStorage.getItem(k))??d,_0x3a819e=_0x18bfd1;',
  slice('  function isClaimPreference(', '  const _0x2dd085 ='),
  'const '+slice('    globalConfig = new Proxy(', '  window.XC[_0x4efae6(260)]'),
  slice('  function _0x4bdee5(', '  async function postBlacklist('),
  slice('  function _0x2b0073() {','  const _0x12fbeb ='),
  slice('  let blockEffectPanel = null;', '  function _0x5fdac7()'),
  'function bindSwitches(){const n=_0x41a3d0;'+slice('    function e(t, e, i) {\n      var a, r;\n      const l = n;\n      var o = t[l(146)]','    (((t = document[n(259)]')+
    slice('      document.querySelectorAll(".switch").forEach(label => {','      (document[n(259)](n(441))').trim().replace(/,$/,';')+'}',
].join('\n');
const popupStubs='const popupTable='+JSON.stringify(tables._0x871b.all)+',themeTable='+JSON.stringify(tables._0x262d.all)+';const _0x41a3d0=i=>popupTable[i],_0x43fec8=i=>themeTable[i];function _0x126168(){return ()=>{}}function _0x327542(){throw Error("unexpected popup fallback")}';
fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><style>#createIframe{width:380px;transform-origin:top left}*{transition:none!important;animation:none!important}</style><div id="createIframe"><div id="iframe-source">'+html+'</div></div><pre id="xcSettingsGridTestResult">PENDING</pre><script>'+stubs+popupStubs+preferences+slice("  // 局内皮肤攻击动效：","  // 顶部跑马灯：")+factories+helpers+layout+owners+popups+tooltips+bootstrap+'('+browserChecks.toString()+')().catch(e=>document.getElementById("xcSettingsGridTestResult").textContent=JSON.stringify({error:e.stack}));</script>');
const output=execFileSync(browser,['--headless','--disable-gpu','--no-sandbox','--no-first-run','--disable-background-networking','--virtual-time-budget=2500','--window-size='+(process.env.SETTINGS_GRID_TEST_WINDOW||'1100,1200'),'--user-data-dir='+path.join(dir,'profile'),'--screenshot='+path.join(dir,'layout.png'),'--dump-dom','file:///'+file.replace(/\\/g,'/')],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8e6,stdio:['ignore','pipe','pipe']});
fs.writeFileSync(path.join(dir,'dom.html'),output);process.stdout.write('Artifacts: '+dir+'\n');
const match=output.match(/<pre id="xcSettingsGridTestResult">([^<]+)<\/pre>/);assert(match&&match[1]!=='PENDING');
const result=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));assert(Array.isArray(result),JSON.stringify(result));
for(const name of result)process.stdout.write('PASS '+name+'\n');
