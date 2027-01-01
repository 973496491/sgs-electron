// Run the whole userscript in a disposable Chromium tab. The default mode
// tests Worker failure. --official lets the actual ten-year Worker fetch data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout: wait} = require('node:timers/promises');
const {readCatalog, pack} = require('./skin-catalog-voice.cjs');
const {validateVoice} = require('../src/electron/skin-catalog-voice');
const browser = [process.env.XC_BROWSER, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
assert(browser && typeof WebSocket === 'function', 'Use Node 22+ and Chrome or Edge (XC_BROWSER)');
const baseline = process.argv.includes('--baseline');
const official = process.argv.includes('--official');
assert(!(baseline && official));
const file = process.argv.slice(2).find(s => !s.startsWith('--')) ||
  path.join(__dirname, '../resources/daxiaochao.user.js');
const source = fs.readFileSync(file, 'utf8');
const url = 'https://web.sanguosha.com/220/h5_2/index.php';
const html = '<!doctype html><meta charset="utf-8"><section><label class="switch">' +
  '<input type="checkbox" id="cardBackThemeSwitch"></label></section>';

// The core IIFE runs first. Supply game objects only in the page world, after
// checking that the deployed script actually installed both bridges there.
function game() {
  if (!window.__xcLayaFacade || !window.__xcLocalSkinSwitch || !window.__xcNativeSkinTabs)
    throw Error('Missing core or picker bridge in the page world');
  if (window.electron || !Array.isArray(window.SGSMODULE)) throw Error('Unexpected browser host');
  window.XC = {userID: 91, addTooltip() {}};
  window.Laya = {stage: {_children: []}};
  window.__xcGetLocalSkinScene = () => ({account: 91});
  window.testSends = 0;
  const windows = {GetWindow() {}, GetWindowData() {return null}};
  const skins = {GetGeneralSkinIncludeHide() {return []}, GetOnlineSKinList() {return []},
    SendClientGeneralSkinReq() {window.testSends++}};
  window.__xcLayaFacade = name => ({WindowManager: windows, GeneralSkinManager: skins})[name];
  window.__xcLocalSkinSwitch.start();
  window.__xcLocalSkinSwitch.start();
}

async function inspectPicker() {
  const native = window.__xcTenYearNative;
  const rows = native.entries(688, '冥赵云', []).map(row => row.__xcTenYearEntry);
  const skin = native.entries(16, '司马懿', []).find(row => row.__xcTenYearEntry === '407603');
  const voices = [];
  if (window.testLibrary) {
    for (const key of ['1256101', '6256101', 'dynamic:8256101']) {
      const result = await window.testLibrary.query(key, '冥赵云');
      voices.push({version: result.version, lines: result.lines.length,
        audio: result.lines.filter(line => line.text && line.clips.length).length});
    }
  }
  return {active: native.status().active, runs: window.__localSkinDebug?.loadCount || 0,
    sends: window.testSends, skin: skin?.skinname || null, rows, voices};
}

async function check(cdp, events) {
  const requests = [], errors = [];
  events['Runtime.exceptionThrown'] = p => errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
  events['Fetch.requestPaused'] = ({requestId, request, resourceType}) => {
    if (resourceType === 'Document' && request.url === url)
      return cdp('Fetch.fulfillRequest', {requestId, responseCode: 200,
        responseHeaders: [{name: 'Content-Type', value: 'text/html; charset=utf-8'}],
        body: Buffer.from(html).toString('base64')});
    const target = new URL(request.url);
    if (target.pathname !== '/favicon.ico') requests.push(target.hostname + target.pathname);
    if (official && request.method==='GET' && target.origin==='https://web.sanguosha.com' &&
        require('../src/electron/skin-catalog-official').allowed(request.url))
      return cdp('Fetch.continueRequest', {requestId});
    return cdp('Fetch.failRequest', {requestId, errorReason: 'Aborted'});
  };
  await cdp('Fetch.enable', {patterns: [{urlPattern: '*'}]});
  for (const domain of ['Page', 'Runtime', 'Profiler']) await cdp(domain + '.enable');
  async function evaluate(expression) {
    const result = await cdp('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  const inspect = () => evaluate('(' + inspectPicker + ')()');
  async function load(enabled, skin, script) {
    requests.length = 0;
    const prefs = JSON.stringify({enabled, skin, vertical: true, skinName: false});
    const ids = [];
    const controls = !official && !baseline ? 'window.Worker=class {constructor(){throw Error("blocked-worker")}};' : '';
    for (const code of [controls+'localStorage.setItem("xcLocalOptimization.v1",' + JSON.stringify(prefs) + ')',
      script + '\n//# sourceURL=catalog-probe.user.js']) {
      const registered = await cdp('Page.addScriptToEvaluateOnNewDocument', {source: code});
      ids.push(registered.identifier);
    }
    const loaded = new Promise(resolve => {events['Page.loadEventFired'] = resolve});
    await cdp('Page.navigate', {url});
    await loaded;
    for (const identifier of ids) await cdp('Page.removeScriptToEvaluateOnNewDocument', {identifier});
    await evaluate('(' + game + ')()');
  }
  for (const [enabled, skin] of [[false, true], [true, false]]) {
    await load(enabled, skin, source);
    await wait(3500); // Include the scheduled 3 s check, even when only vertical names are enabled.
    const state = await inspect();
    assert(!state.active && !state.runs && !state.sends, 'Disabled skin branch must stay off');
    assert.deepEqual(requests, []);
  }
  await cdp('Profiler.startPreciseCoverage', {callCount: true, detailed: true});
  await load(true, true, source);
  await wait(4200);
  if(official) {
    for(let i=0;i<100 && !(await inspect()).skin;i++)await wait(250);
  }
  const state = await inspect();
  assert(state.active && state.runs === 1 && !state.sends, 'Duplicate starts must install one picker');
  const {result} = await cdp('Profiler.takePreciseCoverage');
  await cdp('Profiler.stopPreciseCoverage');
  const coverage = result.find(s => s.url.endsWith('catalog-probe.user.js'));
  assert(coverage, 'Whole userscript coverage missing');
  const count = (name, marker) => {
    const start = source.indexOf(marker);
    assert(start >= 0, 'Missing module ' + marker);
    const end = source.indexOf('END GENERATED MODULE:', start);
    const fn = coverage.functions.find(f => f.functionName === name && f.ranges[0].startOffset >= start &&
      (end < 0 || f.ranges[0].startOffset < end));
    assert(fn, 'Missing coverage: ' + name);
    return fn.ranges[0].count;
  };
  const calls = {activate: count('runLocalSkinEnableInline', 'function runLocalSkinEnableInline'),
    // V8 does not compile the nested start() when the IPC factory is unused.
    start: baseline ? count('start', 'BEGIN GENERATED MODULE: skin-catalog-client')
      : count('createSkinCatalogClient','BEGIN GENERATED MODULE: skin-catalog-client'),
    stage: count('stageCatalog', 'BEGIN GENERATED MODULE: native-skin-tabs')};
  process.stdout.write(JSON.stringify({calls, requests, state}) + '\n');
  assert.equal(calls.activate, 1);
  if (!baseline) {
    assert.equal(calls.start,0,'browser used Electron IPC');
    assert.equal(count('start','BEGIN GENERATED MODULE: browser-skin-catalog'),1);
    if(official) {
      assert.equal(state.skin,'夜蕴狼心');
      assert(calls.stage>=1);
    }
  }
  if (baseline) {
    assert.equal(calls.start, 0);
    assert.equal(calls.stage, 0);
    assert.deepEqual(requests, []);
    assert.equal(state.skin, null);
    assert.deepEqual(state.rows, []);
    process.stdout.write('REPRO 2.0.3: picker active, catalog update never started\n');
  }

  const mark = 'window.__xcNativeSkinTabs = nativeSkinTabs;';
  assert.equal(source.split(mark).length, 2);
  await load(true, true, source.replace(mark, 'window.testLibrary = tenYearVoiceLibrary; ' + mark));
  if(official) {
    // Cache must be applied before the delayed remote check. Re-enabling in
    // the same page must rebuild against the live slots and keep the counts.
    for(let i=0;i<40 && !(await inspect()).skin;i++)await wait(50);
    const warm=await inspect();
    assert.equal(warm.skin,'夜蕴狼心');
    assert.deepEqual(warm.voices.map(v=>v.lines),[7,7,7]);
    const size = await evaluate('window.__xcTenYearNative.status().staticRecords');
    await evaluate('window.__xcLocalSkinSwitch.dispose();window.__xcLocalSkinSwitch.start()');
    await wait(1200);
    assert.equal(await evaluate('window.__xcTenYearNative.status().staticRecords'),size);
    assert.equal((await inspect()).sends,0);
    assert.deepEqual(errors,[]);
    process.stdout.write('PASS official browser update, warm cache, three voice sources and re-enable\n');
    return;
  }
  const before = await inspect();
  if (baseline) assert.deepEqual(before.voices.map(v => v.lines), [0, 0, 0]);
  const data = readCatalog();
  if (!process.env.XC_TEST_CATALOG_CACHE) {
    data.catalog.skins.push([407603, '407603', '夜蕴狼心', 4, '', 1, '', '', [['司马懿', '司马懿']]]);
    data.voice.records[407603] = [];
  }
  validateVoice(data, data.voice.version);
  const rows = [...data.catalog.skins, ...data.dynamicCatalog];
  const patch = {rows, versions: data.catalog.versions, remove: [], voice: pack(data.voice)};
  await evaluate('window.__xcNativeSkinTabs.stageCatalog({ten:' + JSON.stringify(patch) + '});void 0');
  const after = await inspect();
  assert.equal(after.skin, '夜蕴狼心');
  assert.deepEqual(after.rows, ['1256101', 'dynamic:8256101', 'dynamic:8256102', 'dynamic:8256103', 'dynamic:8256104']);
  for (const result of after.voices) {
    assert.equal(result.version, data.voice.version);
    assert.equal(result.lines, 7);
    assert.equal(result.audio, 7);
  }
  assert.equal(after.sends, 0);
  await evaluate('window.__xcLocalSkinSwitch.dispose()');
  const stopped = await inspect();
  assert(!stopped.active && !stopped.sends, 'Cleanup must not submit a local choice');
  assert.deepEqual(errors, []);
  process.stdout.write('PASS browser switches, manual skin + voice patch and cleanup (no live update or extension)\n');
}

async function main() {
  const temp = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(temp, 'xc-catalog-browser-'));
  const chrome = spawn(browser, ['--headless', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-extensions', '--incognito', '--remote-debugging-port=0',
    '--user-data-dir=' + dir, 'about:blank'], {windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']});
  const events = {}, pending = new Map();
  let socket, id = 0, sessionId;
  const timeout = setTimeout(() => {chrome.kill(); process.stderr.write('Browser test timeout\n'); process.exit(1)}, official?75000:45000);
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      pending.set(++id, {resolve, reject});
      socket.send(JSON.stringify({id, method, params, sessionId}));
    });
  }
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let log = '';
      chrome.stderr.on('data', chunk => {
        log += chunk.toString();
        const match = log.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) resolve(match[1]);
      });
      chrome.once('error', reject);
      chrome.once('exit', () => reject(Error(log.slice(-500))));
    });
    socket = new WebSocket(endpoint);
    await once(socket, 'open');
    socket.onmessage = ({data}) => {
      const message = JSON.parse(data);
      if (message.id) {
        const task = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) task.reject(Error(message.error.message));
        else task.resolve(message.result);
      } else if (message.sessionId === sessionId) events[message.method]?.(message.params);
    };
    const {targetId} = await cdp('Target.createTarget', {url: 'about:blank'});
    ({sessionId} = await cdp('Target.attachToTarget', {targetId, flatten: true}));
    await check(cdp, events);
  } finally {
    sessionId = undefined;
    if (socket?.readyState === WebSocket.OPEN) {
      await Promise.race([cdp('Browser.close').catch(() => {}), wait(1000)]);
      socket.close();
      if (chrome.exitCode === null) await Promise.race([once(chrome, 'exit'), wait(2000)]);
    }
    if (chrome.exitCode === null) chrome.kill();
    clearTimeout(timeout);
    // Only the profile created by this run is disposable.
    if (chrome.exitCode !== null && fs.existsSync(dir) && fs.realpathSync(dir) === dir &&
        path.dirname(dir) === temp && path.basename(dir).startsWith('xc-catalog-browser-'))
      fs.rmSync(dir, {recursive: true, force: true, maxRetries: 4});
  }
}
main().catch(error => {process.stderr.write(error.stack + '\n'); process.exitCode = 1});
