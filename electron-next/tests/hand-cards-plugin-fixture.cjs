// Used by external-plugins.cjs --hand-cards [--native]. Only temporary test keys.
const assert = require('node:assert/strict');
const path = require('node:path');
const {signBundle} = require('../scripts/build-plugin.cjs');

function packages(key, version) {
  const meta = require('../plugins/hand-cards.json');
  assert.equal(meta.id, 'hand-cards');
  assert.deepEqual(meta.dependencies, []);
  assert.equal(meta.minCore, '2.0.0');
  assert(require('../src/electron/release-update').compareVersions(version, meta.minCore) >= 0);
  const source = require(path.resolve(__dirname, '../plugins', meta.entry)).toString();
  assert(source.includes('"按颜色"'));
  const sign = (version, factory) => signBundle({...meta,version},factory,key);
  const first = sign(meta.version, source.replace('"按颜色"', '"颜色甲"'));
  const second = sign('1.0.1', source.replace('"按颜色"', '"颜色乙"'));
  const bad = JSON.parse(second);
  bad.signature = bad.catalogSignature;
  const broken = sign('1.0.2', 'ctx=>{const api=('+source+')(ctx);return {...api,start(){api.start();throw Error("启动中断")}}}');
  const detached = sign('1.0.2', '()=>({start(){},dispose(){},isEnabled:()=>true,status:()=>"running",setEnabled:()=>true})');
  return {first,second,broken,detached,bad:JSON.stringify(bad)};
}

// Runs in the same isolated WebView as the assembled host, both IIFEs' panel wiring and P08.
async function verifyHandCards({pkgs,start,load,idle,check,q,notice,cache,results}) {
  const enabled = 'xcHandCardsEnabled', pref = 'xcHandSortFloatingPanel';
  const article = () => q('[data-plugin="hand-cards"]'), toggle = () => q('#xcPlugin-hand-cardsToggle');
  const row = () => q('#handSortPanelSwitch'), panel = () => q('#xcHandSortPanel');
  const settings = () => q('#xcHandSortPluginSettingsButton'), gear = () => q('#xcHandSortFloatingSettingsButton');
  const color = () => q('[data-hand-sort-mode="CardColor"]');
  const one = selector => document.querySelectorAll(selector).length === 1;
  const single = () => one('#xcHandSortPanel') && !row() && !q('#xcHandSortSettingsButton') &&
    one('#xcHandSortPluginSettingsButton') && one('[data-plugin="hand-cards"]');
  const visible = text => single() && panel().style.display === 'block' && color().textContent === text;
  const saved = () => localStorage.getItem(pref);
  const controls = '<div class="setting panel-content"><div id="xcSettingsGeneral"><label class="switch"><input id="CDKNotificationSwitch"></label></div>' +
    '<div id="xcSettingsBlocking"></div><div id="xcSettingsDaily"></div><div id="xcSettingsTrailing"><label class="switch">' +
    '<input id="localSkinDebugSwitch" type="checkbox"></label></div></div>';
  const makeHand = () => {
    const h = {layouts:0, clicks:0, AreChoosingCard:true, invalidateLayoutHandCard(){ this.layouts++; }};
    const selector = {SelectCountMax:3, get SelectedCount(){return h.cardUis.filter(ui=>ui.Card.Selected).length;}};
    h.SelectContext = {CardSelector:selector};
    h.cardUis = [3,1,2,1].map((suit,i)=>({
      Card:{FlowerOnSeat:suit, CardNumber:i+1, Selected:false, IsInHand:true}, Activated:true,
      clear(){this.Card.Selected=false;}, Draw(){}, CardUI_Click(){this.Card.Selected=!this.Card.Selected;h.clicks++;}
    }));
    laya.gamescene = {SelfSeatUi:{cardContainer:h}};
    return h;
  };
  const stage = Number(sessionStorage.stage || 0);
  const reload = () => {
    sessionStorage.stage = String(stage+1);
    sessionStorage.checks = JSON.stringify(results);
    location.reload();
  };
  if (!stage) {
    const errors = [];
    localStorage.setItem(enabled,'false');
    const legacy = createExternalPlugins({window,document,coreVersion:XIAOCHAO_VERSION,log:()=>{},
      host:createBuiltinPluginHost([], (id,error)=>errors.push(String(error))),
      makeDefinition:(meta,factory)=>({...meta,create:()=>factory({window,document,storage:localStorage})})});
    legacy.start();legacy.mount(q('#xcPluginList'));await idle();await load(pkgs.first);
    check('same version without injection rejected even when off',errors.some(e=>e.includes('需要更新核心')) &&
      !article() && !localStorage.getItem(cache));
    legacy.dispose();
    localStorage.removeItem(enabled);
    localStorage.setItem(pref,JSON.stringify({visible:true,orientation:'vertical',sortVisibility:{CardNumber:false}}));
  }
  const hand = makeHand();
  const logs = [];
  window.__xcAppendLocalSkinDebugLine = (...args) => logs.push(args);
  q('#iframe-source').innerHTML = controls;
  if (stage) handCards.setMatchActive(true);
  start();await idle();
  const ratings = q('#xcGeneralRatingsControl'), claims = q('#xcClaimsCollect');
  if (!stage) {
    check('lobby hides panel but preserves preference',single() && window.__xcIsHandSortPanelVisible() && toggle().checked && panel().style.display==='none');
    const firstSettings = settings();
    firstSettings.click();
    check('settings work from plugin card in lobby',q('#xcHandSortSettingsDialog').open &&
      !gear() && !q('#xcHandFloatingSettingsToggle').checked);
    const show = q('#xcHandSortVisibleToggle');
    check('old visibility preference restored inside settings',show.checked);
    show.click();
    check('dialog can hide the panel independently',!JSON.parse(saved()).visible && toggle().checked && !row());
    show.click();
    q('#xcHandFloatingSettingsToggle').click();
    q('#xcHandSortSettingsDialog .dialog-close-btn').click();
    handCards.setMatchActive(true);
    check('match replay',visible('按颜色'));
    gear().click();
    check('floating gear opens settings in match',q('#xcHandSortSettingsDialog').open &&
      gear().getBoundingClientRect().top > color().getBoundingClientRect().bottom && !hand.clicks && !hand.layouts);
    q('#xcHandSortSettingsDialog .dialog-close-btn').click();
    const old = color(), oldSettings = settings(), initial = saved();
    oldSettings.click();
    check('settings opened',q('#xcHandSortSettingsDialog')?.open);
    toggle().click();start();old.click();oldSettings.click();
    check('disabled stays off across start',!toggle().checked && !row() && !panel() && !q('#xcHandSortSettingsDialog'));
    check('legacy actions inert',!reorderCard('CardNumber') && !window.__xcSetHandSortPanelVisible(true) &&
      !window.__xcInstallHandSortPanelButton && hand.layouts===0 && saved()===initial);
    toggle().click();
    check('enable during match',visible('按颜色') && window.__xcIsHandSortPanelVisible());
    await load(pkgs.first);
    check('first signed version',visible('颜色甲'));
    firstSettings.click();
    check('signed replacement owns both settings buttons',one('#xcHandSortPluginSettingsButton') &&
      one('#xcHandSortFloatingSettingsButton') && !q('#xcHandSortSettingsDialog')?.open && settings()!==firstSettings);
    const first = color(), snapshot = localStorage.getItem(cache);
    await load(pkgs.bad);
    check('bad signature leaves current instance',notice().includes('签名') && color()===first && localStorage.getItem(cache)===snapshot);
    await load(pkgs.second);
    check('second signed version',visible('颜色乙') && saved()===initial);
    first.click();color().click();
    check('only current version reorders',hand.layouts===1 && hand.cardUis.map(ui=>ui.Card.FlowerOnSeat).join('')==='1213');
    check('classified debug bridge',logs.some(([text,force,kind])=>text.startsWith('[整理手牌] sort:done ') && !force && kind==='debug'));
    check('settings preserved',window.__xcGetHandSortOptions().orientation==='vertical' &&
      q('[data-hand-sort-mode="CardNumber"]').style.display==='none');
    const second = localStorage.getItem(cache);
    for (const reason of ['broken','detached']) {
      await load(pkgs[reason]);
      check('recover '+reason,notice().includes('未能启动') && visible('颜色乙') && localStorage.getItem(cache)===second);
    }
    q('#iframe-source').innerHTML=controls;start();firstSettings.click();
    check('panel rebuilt without a common settings row',visible('颜色乙') && window.__xcIsHandSortPanelVisible() && !q('#xcHandSortSettingsDialog')?.open);
    check('unrelated controls retained',q('#xcGeneralRatingsControl')===ratings && q('#xcClaimsCollect')===claims);
    return reload();
  }
  if (stage===1) {
    check('offline restore during match',visible('颜色乙') && window.__xcIsHandSortPanelVisible());
    settings().click();
    check('offline restore retains floating gear',q('#xcHandFloatingSettingsToggle').checked && !!gear());
    q('#xcHandSortSettingsDialog .dialog-close-btn').click();
    q('[data-hand-select-suit="1"]').click();
    q('[data-hand-select-action="all"]').click();
    check('native selection exactly once',hand.clicks===2);
    const stale = q('[data-hand-select-action="inverse"]');
    const write = Storage.prototype.removeItem, snapshot = localStorage.getItem(cache);
    Storage.prototype.removeItem = function(k) {
      if(k===cache) throw Error('quota');
      return write.call(this,k);
    };
    try { q('[data-plugin="hand-cards"] .xc-plugin-remove').click();await idle(); }
    finally { Storage.prototype.removeItem = write; }
    stale.click();
    check('cache failure restores original and detaches callbacks',notice().includes('保存失败') &&
      localStorage.getItem(cache)===snapshot && visible('颜色乙') && hand.clicks===2);
    toggle().click();
    return reload();
  }
  check('disabled external survives reload',!toggle().checked && article().querySelector('small').textContent.includes('1.0.1') && !row() && !panel());
  q('[data-plugin="hand-cards"] .xc-plugin-remove').click();await idle();
  check('restore built-in while disabled',!localStorage.getItem(cache) && !toggle().checked && !row() && !panel());
  await load(pkgs.first);await load(pkgs.second);
  check('upgrade while disabled',!toggle().checked && !row() && !panel() && article().querySelector('small').textContent.includes('1.0.1'));
  handCards.setMatchActive(false);toggle().click();
  check('enable after match end',single() && panel().style.display==='none' && window.__xcIsHandSortPanelVisible());
  const next = makeHand();
  handCards.setMatchActive(true);
  q('[data-plugin="hand-cards"] .xc-plugin-remove').click();await idle();color().click();
  check('restore builtin uses new hand only',visible('按颜色') && next.layouts===1 && hand.layouts===0);
  check('other plugins still mounted',ratings===q('#xcGeneralRatingsControl') && claims===q('#xcClaimsCollect'));
  builtinPlugins.dispose();
  check('exit clears UI and legacy handlers',!panel() && !row() && !window.__xcInstallHandSortPanelButton && !reorderCard());
  await finish({results,agent:navigator.userAgent});
}

module.exports = {packages,verifyHandCards};
