// Real assembled skin IIFE, checkbox and browser storage across separate Chromium processes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
assert(browser, 'Chromium is required for the settings tests');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8');
const preferences = source.slice(source.indexOf('  function createLocalOptimizationPreferences('),
  source.indexOf('  const localOptimization ='));
const factory = new Function('window','appendLocalSkinDebugLine','notifyLocalSkinInfo',
  preferences + 'return createLocalOptimizationPreferences()');
const key = 'xcLocalOptimization.v1';
const defaults = { enabled: false, skin: true, otherPlayers: false, vertical: false, skinName: false };
for (const first of [undefined,'true','false','"true"','invalid']) {
  for (const second of [undefined,'true','false','1']) {
    const data = new Map([['xcLocalSkinEnabled',first],['xcVerticalNameEnabled',second]]);
    let reject=false, errors=0;
    const localStorage={ getItem:k=>data.get(k)??null, setItem(k,v){if(reject)throw Error('quota');data.set(k,v);} };
    const read=()=>factory({localStorage},()=>{},()=>errors++);
    const store=read(), skin=first==='true', vertical=second==='true';
    const initial=first==null && second==null ? defaults : { enabled:skin||vertical,skin,vertical,otherPlayers:false,skinName:false };
    assert.deepEqual(store.get(),initial);
    assert(store.set('skinName',true));
    assert.deepEqual(read().get(),{...initial,skinName:true});
    const last=store.get();reject=true;
    assert(!store.set('enabled',!last.enabled));
    assert.equal(store.get(),last);assert.equal(errors,1);
    assert.equal(data.get('xcLocalSkinEnabled'),first);assert.equal(data.get('xcVerticalNameEnabled'),second);
    for (const raw of ['broken','null','{}','{"enabled":true}',JSON.stringify({...defaults,enabled:true,vertical:1})]) {
      data.set(key,raw);assert.deepEqual(read().get(),defaults);assert.equal(data.get(key),raw);
    }
  }
}
const start = source.lastIndexOf('(function () {', source.indexOf('if (window.__localSkinManualBootstrapInstalled)'));
assert(start >= 0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xc-local-skin-switch-'));
const core = source.slice(source.indexOf('  const selfGeneralNameVertical ='),
  source.indexOf('  // BEGIN GENERATED MODULE: sha-count'));
fs.writeFileSync(path.join(dir, 'skin.js'), '((laya)=>{'+core+'})(window.testFacade);'+source.slice(start));
const html = path.join(dir, 'test.html');
function fixture() {
  window.addEventListener('error', event => document.querySelector('pre').textContent = String(event.error?.stack || event.message));
  const phase = Number(location.hash.slice(1));
  const notices=[];
  window.XC = { userID: phase + 12, addTooltip(text) {notices.push(text);} };
  window.Laya = { stage: { _children: [] } };
  window.SGSMODULE = [];
  window.electron = {};
  const vo = { skinID:22601, generalID:226, SkinSeatUrl:'ol/22601' };
  const card = {CardId:711, SpecifyName:'魔孙权'};
  const seat = {General:card, GeneralId:711, IsSelf:true};
  const avatar = {seat,generalCard:card,skinItemID:vo.skinID,skinBaseVO:vo,skinTex:{texture:{url:vo.SkinSeatUrl}}};
  const text = {style:{},Txt:'魔孙权',set GeneralName(value){this.Txt=value;},layout(){}};
  const ui = {generalNameTxt:text,seat,bgResBase:'general_name_bg_{0}_s',getGeneralName:v=>v.SpecifyName,
    layoutGeneralName(){},clear(){}};
  const scene = {SelfSeatUi:{seat,CountryUI:ui,seatAvatar:avatar}};
  window.room={};window.testFacade={gamescene:scene,class:()=>({SelfSeat:seat})};
  window.__xcGetLocalSkinScene = () => ({ account: XC.userID,scene,selfSeat:seat });
  const windows = { GetWindow(){}, GetWindowData(){return null;} };
  const manager = { GetGeneralSkinBySkinID:id=>id===vo.skinID?vo:null, GetGeneralSkinIncludeHide(id){return [{skinID:id}];}, GetOnlineSKinList(){return [];},
    SendClientGeneralSkinReq(){ throw Error('unexpected skin submission'); } };
  window.__xcLayaFacade = name => ({WindowManager:windows,GeneralSkinManager:manager})[name];
  const sender = manager.SendClientGeneralSkinReq;
  window.verify = () => {
    const input = document.querySelector('#localSkinThemeSwitch');
    function check(on) {
      if (!input || input.checked !== on || input.disabled || __xcNativeSkinTabs.active !== on ||
          __xcNativeSkinLink.status().hooked !== on || (manager.SendClientGeneralSkinReq !== sender) !== on ||
          (manager.GetGeneralSkinIncludeHide(389).length > 1) !== on)
        throw Error('inconsistent switch, sender or picker state in phase ' + phase + ' expected ' + on +
          JSON.stringify([input.checked,__xcNativeSkinTabs.active,__xcNativeSkinLink.status().hooked,notices]));
    }
    function checkName(on) {
      if (text.Txt.replace(/<[^>]*>/g,'')!==(on?'神孙权':'魔孙权')) throw Error('wrong name '+text.Txt);
    }
    check(phase === 1);checkName(phase===1);
    if(phase===0){
      document.getElementById('localSkinThemeLabel').click();
      const dialog=document.getElementById('xcLocalOptimizationDialog');
      dialog.querySelector('[name=skinName]').click();
      dialog.querySelector('button').click();
      check(false);checkName(false);
    }
    if (phase < 2) {
      input.click();
      check(phase === 0);checkName(phase===0);
    }
    if (JSON.parse(localStorage.getItem('xcLocalOptimization.v1')).enabled !== (phase === 0)) throw Error('preference mismatch');
    document.querySelector('pre').textContent = 'PASS ' + phase;
  };
}
fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><pre>pending</pre><section><label class="switch">' +
  '<input type="checkbox" id="cardBackThemeSwitch"></label></section><script>(' + fixture.toString() +
  ')();</script><script src="skin.js"></script><script>verify()</script>');
for (const phase of [0, 1, 2]) {
  const output = execFileSync(browser, ['--headless', '--disable-gpu', '--disable-background-networking',
    '--no-first-run', '--user-data-dir=' + path.join(dir,'profile'), '--dump-dom',
    'file:///' + html.replaceAll('\\','/') + '#' + phase], { encoding:'utf8', windowsHide:true, timeout:30000,
    stdio:['ignore','pipe','pipe'] });
  assert.equal(output.match(/<pre>([\s\S]*?)<\/pre>/)?.[1], 'PASS ' + phase, 'cold start ' + phase + ' ' + dir);
}
process.stdout.write('PASS local skin toggle across three cold starts and different accounts\n');
