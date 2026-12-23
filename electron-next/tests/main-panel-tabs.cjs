// Exercise the shipped template, panel creation and collapse handler without a game session.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict'), {execFileSync} = require('node:child_process');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8').replace(/\r\n/g, '\n');
function slice(a, b) {
  const i = source.indexOf(a), j = source.indexOf(b, i);
  assert(i >= 0 && j > i, a);
  return source.slice(i, j);
}
const strings = slice('  function D() {', '    ];');
const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/';
const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const template = vm.runInNewContext(strings.slice(strings.indexOf('[')) + ']')
  .filter(s => s.length > 3000)
  .map(s => Buffer.from([...s].map(c => alphabet.includes(c) ? base64[alphabet.indexOf(c)] : c).join(''), 'base64').toString())
  .find(s => s.includes('id="wallpaperContainer"'));
const html = template.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/url\([^)]*\)/g, 'none').replace(/\bsrc="https?:[^"]*"/g, '');
const create = slice('  // BEGIN GENERATED MODULE: selection-ratings-client', '  // BEGIN GENERATED MODULE: peixiu-client') +
  slice('  // BEGIN GENERATED MODULE: hand-cards-client','  function _0x14cdaf(n) {') +
  slice('  function mountMainPanelTabs(', '    settingsLayout.mount();') +
  slice('    builtinPlugins.start();\n    builtinPlugins.mount(', '    selfGeneralNameVertical.start();') + '\n}';
const collapse = slice('    (((t = document[n(259)](n(618)))', '    document[n(259)](n(547))').trim().slice(1, -1);
const table = require('../../doc/彩虹表.js').tables._0x871b.all;
const payload = Buffer.from(JSON.stringify({html, table, create, collapse})).toString('base64');

function verify(data) {
  const {html, table, create, collapse} = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0))));
  window.XC = {iframe: html};
  const laya = { class: () => ({GetWindow() {}}) };
  const _0x41a3d0 = i => table[i], n = _0x41a3d0, XIAOCHAO_VERSION = 'test';
  const globalState = {closeIframe: false}, globalConfig = {padding: 0}, _0x46e1d4={v:true};
  let t;
  const noop = () => {}, _0x327542 = noop, _0x378fb5 = '', _0x5fdac7 = noop, initCardThemePopup = noop;
  const _0x310ee8 = noop, _0x3f649d = noop, _0x47344d = noop;
  const shiXiTags = {mount: noop}, shaCountDisplay = {mount: noop}, deckVisibilityPanel = {start: noop};
  const mount = eval(create + '\n() => { addFrame(); ' + collapse + '; }');
  const id = key => document.getElementById(key), visible = node => !!node.getClientRects().length;
  const results = [];
  function check(name, ok) { if (!ok) throw Error(name); results.push(name); }
  mount();
  const panel = id('createIframe'), tabs = id('xcMainTabs'), first = id('xcFeaturesTab'), second = id('xcPluginsTab');
  const content = id('iframe-source'), plugins = id('xcPluginList'), toggle = id('toggle-me');
  check('default page contains existing controls', visible(content) && content.contains(id('autoSQKSwitch')) && !visible(plugins));
  check('two labeled tabs fit below drag header', tabs.previousElementSibling === id('header') &&
    first.textContent.trim() === '全部功能' && second.textContent.trim() === '插件列表' &&
    [first, second].every(b => b.scrollWidth <= b.clientWidth) && tabs.scrollWidth <= panel.clientWidth);
  const input = id('autoSQKSwitch'), changed = !input.checked;
  input.checked = changed;
  const settings = content.querySelector('.setting.panel-content');
  settings.previousElementSibling.click();
  const top = tabs.getBoundingClientRect().top;
  content.scrollTop = 70;
  const scroll = content.scrollTop;
  check('independent scrolling', scroll > 0 && tabs.getBoundingClientRect().top === top);
  second.click();
  check('claims appear only inside plugin, old controls removed', !document.querySelector('#task,#autoTaskSwitch,#autoSignSkipSwitch') &&
    ['xcClaimsAutomatic','xcClaimsSkipTrial','xcClaimsCollect'].every(key=>id(key)?.closest('article')?.dataset.plugin==='auto-claims') &&
    visible(id('xcClaimsCollect')));
  check('plugin list shows each builtin once', visible(plugins) && plugins.clientHeight > 100 &&
    [...plugins.querySelectorAll('article')].map(n=>n.dataset.plugin).sort().join() === 'auto-claims,hand-cards,local-sgx,selection-ratings,xushao-assist'  && plugins.querySelectorAll('#xcPluginImport').length === 1 &&
    id('xcPlugin-hand-cardsToggle')?.checked && id('xcHandSortPanel') &&
    plugins.querySelector('[data-plugin="auto-claims"] strong').textContent === '自动领取' &&
    plugins.querySelector('[data-plugin="selection-ratings"] strong').textContent === '武将评分' &&
    !content.querySelector('#xcGeneralRatingsToggle') && plugins.scrollWidth <= plugins.clientWidth &&
    !visible(content) && second.getAttribute('aria-selected') === 'true');
  const xu = id('xcPlugin-xushao-assistToggle'), claims = id('xcPlugin-auto-claimsToggle');
  const sgx = id('xcPlugin-local-sgxToggle'), sgxCard = sgx.closest('article');
  const sgxStatus = sgxCard.querySelector('[role="status"]');
  sgx.click();
  check('SGX shows the actual waiting reason before login', sgx.checked &&
    sgxCard.dataset.state === 'waiting' && sgxStatus.textContent === '等待登录账号数据');
  sgx.click();
  check('SGX clears the waiting reason when disabled', !sgx.checked &&
    sgxCard.dataset.state === 'disabled' && sgxStatus.textContent === '已停用');
  const handToggle = id('xcPlugin-hand-cardsToggle'), handSettings = id('xcHandSortPluginSettingsButton');
  check('hand plugin offers settings independently of the common settings gear',
    visible(handSettings) && handSettings.closest('article').dataset.plugin==='hand-cards' && handSettings.textContent==='打开设置');
  handSettings.click();
  check('plugin settings work in lobby without showing the floating panel',
    id('xcHandSortSettingsDialog').open && handToggle.checked && id('xcHandSortPanel').style.display==='none');
  id('xcHandFloatingSettingsToggle').click();
  id('xcHandSortSettingsDialog').querySelector('.dialog-close-btn').click();
  handToggle.click();handSettings.click();
  check('hand settings unmount and stale button is inert',!id('xcHandSortSettingsDialog') && !id('xcHandSortPluginSettingsButton'));
  handToggle.click();
  const restored = id('xcHandSortPluginSettingsButton');
  restored.click();
  check('hand settings restore the gear preference after enabling',id('xcHandFloatingSettingsToggle').checked &&
    id('xcHandSortFloatingSettingsButton') && id('xcHandSortPanel').style.display==='none');
  id('xcHandSortSettingsDialog').querySelector('.dialog-close-btn').click();
  check('only plugin list has Xu Shao', !document.querySelector('#xcXuShaoToggle,#xcXuShaoControl') &&
    xu.closest('article').querySelector('strong').textContent === '许劭辅助' && !xu.checked);
  xu.click(); claims.click();
  check('disabling claims leaves Xu Shao running', xu.checked && xu.closest('article').dataset.state==='running' && !id('xcClaimsCollect'));
  const auto = id('xcXuShaoAutoConnect'), max = id('xcXuShaoMax');
  check('Xu Shao settings fit the real plugin grid', !auto.checked && max.disabled && id('xcXuShaoHideEggs').checked &&
    visible(auto) && visible(max) && plugins.scrollWidth<=plugins.clientWidth);
  auto.click();check('auto enables range and optional random choice', !max.disabled && !id('xcXuShaoRandom').disabled &&
    id('xcXuShaoMin').value==='1' && max.value==='3' && !id('xcXuShaoRandom').checked);
  auto.click();claims.click(); xu.click();
  check('disabling plugin unmounts automation controls', !auto.onchange && !id('xcXuShaoAutoConnect'));
  mount();
  check('no duplicate tabs on repeated addFrame', document.querySelectorAll('#xcMainTabs').length === 1 && visible(plugins));
  toggle.click();
  check('collapse hides both panels and tabs', !visible(tabs) && !visible(content) && !visible(plugins));
  toggle.click();
  check('expand restores selected page', visible(tabs) && visible(plugins) && !visible(content));
  second.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}));
  check('keyboard selection and focus', document.activeElement === first && visible(content) && !visible(plugins));
  check('original input, expanded section and scroll position survive', input === id('autoSQKSwitch') &&
    input.checked === changed && settings.previousElementSibling.classList.contains('active') && content.scrollTop === scroll);
  toggle.click(); toggle.click();
  check('expand restores feature page', visible(content) && !visible(plugins));
  const staleClaim = id('xcClaimsCollect');
  panel.remove(); mount(); second.click();
  check('new panel defaults to first tab and ignores old handlers', visible(id('iframe-source')) && !visible(id('xcPluginList')));
  id('xcPluginsTab').click();
  restored.click();
  check('rebuild keeps one hand settings entry and releases the old one', !restored.onclick &&
    !id('xcHandSortSettingsDialog')?.open && document.querySelectorAll('#xcHandSortPluginSettingsButton').length===1);
  xu.click();
  check('rebuilt panel keeps Xu Shao disabled and detaches old switch', !xu.onchange &&
    !id('xcPlugin-xushao-assistToggle').checked && document.querySelectorAll('[data-plugin="xushao-assist"]').length===1);
  check('claim controls detach and rebind once',!staleClaim.onclick&&visible(id('xcClaimsCollect'))&&
    document.querySelectorAll('#xcClaimsCollect').length===1&&id('xcClaimsCollect')!==staleClaim);
  check('rebuilt plugin switch fits panel', visible(id('xcGeneralRatingsToggle')) && document.querySelectorAll('#xcGeneralRatingsControl').length === 1);
  document.getElementById('result').textContent = JSON.stringify(results);
}

const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
assert(browser);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xc-main-tabs-')), file = path.join(dir, 'test.html');
fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><style>*{transition:none!important}</style><pre hidden id="result">PENDING</pre><script>try{(' +
  verify.toString() + ')("' + payload + '")}catch(e){document.getElementById("result").textContent=JSON.stringify({error:e.stack})}</script>');
const output = execFileSync(browser, ['--headless','--disable-gpu','--no-first-run','--disable-background-networking',
  '--window-size=650,640','--user-data-dir=' + path.join(dir, 'profile'),'--screenshot=' + path.join(dir, 'panel.png'),
  '--dump-dom',require('node:url').pathToFileURL(file).href], {encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:4e6,stdio:['ignore','pipe','pipe']});
process.stdout.write('Artifacts: ' + dir + '\n');
const match = output.match(/<pre [^>]*id="result"[^>]*>([^<]+)<\/pre>/);
assert(match && match[1] !== 'PENDING');
const results = JSON.parse(match[1]);
assert(Array.isArray(results), JSON.stringify(results));
for (const name of results) process.stdout.write('PASS ' + name + '\n');
