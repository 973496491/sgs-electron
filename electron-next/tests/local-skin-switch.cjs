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
const start = source.lastIndexOf('(function () {', source.indexOf('if (window.__localSkinManualBootstrapInstalled)'));
assert(start >= 0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xc-local-skin-switch-'));
fs.writeFileSync(path.join(dir, 'skin.js'), source.slice(start));
const html = path.join(dir, 'test.html');
function fixture() {
  window.addEventListener('error', event => document.querySelector('pre').textContent = String(event.error?.stack || event.message));
  const phase = Number(location.hash.slice(1));
  window.XC = { userID: phase + 12, addTooltip() {} };
  window.Laya = { stage: { _children: [] } };
  window.SGSMODULE = [];
  window.electron = {};
  window.__xcGetLocalSkinScene = () => ({ account: XC.userID });
  const windows = { GetWindow(){}, GetWindowData(){return null;} };
  const manager = { GetGeneralSkinIncludeHide(id){return [{skinID:id}];}, GetOnlineSKinList(){return [];},
    SendClientGeneralSkinReq(){ throw Error('unexpected skin submission'); } };
  window.__xcLayaFacade = name => ({WindowManager:windows,GeneralSkinManager:manager})[name];
  const sender = manager.SendClientGeneralSkinReq;
  window.verify = () => {
    const input = document.querySelector('#localSkinThemeSwitch');
    function check(on) {
      if (!input || input.checked !== on || input.disabled || __xcNativeSkinTabs.active !== on ||
          __xcNativeSkinLink.status().hooked !== on || (manager.SendClientGeneralSkinReq !== sender) !== on ||
          (manager.GetGeneralSkinIncludeHide(389).length > 1) !== on)
        throw Error('inconsistent switch, sender or picker state in phase ' + phase + ' expected ' + on);
    }
    check(phase === 1);
    if (phase < 2) {
      input.click();
      check(phase === 0);
    }
    if (localStorage.getItem('xcLocalSkinEnabled') !== String(phase === 0)) throw Error('preference mismatch');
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
