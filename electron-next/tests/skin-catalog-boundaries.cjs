// In-memory regression checks for both hosts. All checks are required,
// including the two original --strict reproductions.
const assert = require('node:assert/strict');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {File} = require('node:buffer');
const {setup} = require('./ten-year-native.cjs');
const client = require('../src/features/skin-catalog-client');
const mobileSkins = require('../src/features/mobile-skins');
const localMedia = require('../src/adapters/mobile-local-media');
const {embedded} = require('../src/electron/skin-catalog-format');
const createDownload = require('../src/adapters/browser-skin-download');
const browserClient = require('../src/features/browser-skin-catalog');
const {ten, mobile} = embedded();
const out = text => process.stdout.write(text + '\n');
const change = {
  rows: [[99000001, '99000001', '测试新增', 4, '', 1, '', '', [['司马懿', '司马懿']]]],
  remove: [], versions: ten.catalog.versions
};
const count = env => env.extension.entries(16, '司马懿', [])
  .filter(item => item.__xcTenYearEntry === '99000001').length;

function checkQueue() {
  for (const name of ['SelectSkinWindow', 'ModifyShowSkinWindow', 'ChangeSkinWindow']) {
    const env = setup({buckets: {16: [1601, 1602]}});
    const old = env.open(16, name);
    const prefs = [...env.data];
    const apply = env.extension.updateCatalog;
    let calls = 0;
    env.extension.updateCatalog = changes => {calls++; return apply(changes)};
    env.h.tabs.stageCatalog({ten: change});
    assert.equal(count(env), 0, name + ': open view changed');
    env.state.stop();
    assert.equal(calls, 0, name + ': applied during detach');
    env.enable();
    assert.equal(count(env), 1, name + ': accepted update lost after reattach');
    env.state.stop();
    env.enable();
    assert.equal(calls, 1, name + ': accepted update replayed');
    assert.deepEqual(old.view.sent, []);
    assert.deepEqual([...env.data], prefs);
    env.state.stop();
  }
  out('PASS three pickers: accepted patch retained once, no send or preference change');
}

async function checkReceipt(queued) {
  // An invalid mobile offset must be reported to the subscriber even if the
  // picker had to wait for an open view before attempting the switch.
  const assets = require('../src/adapters/mobile-skin-assets')({window: globalThis, assets: mobile.assets});
  const hand = mobileSkins({window: globalThis, catalog: mobile, assets, log() {}});
  const env = setup({mobile: hand});
  const opened = queued && env.open(16);
  const logs = [], calls = [];
  const ipcRenderer = {async invoke(channel, phase) {
    assert.equal(channel, 'xc:skin-catalog:v1');
    calls.push(phase);
    if (phase !== 'done') return {events: []};
    return {changes: {ten: change, mobile: {rows: [], remove: [], assets: [],
      offset: mobile.assets.length + 1, version: mobile.version}}, events: [
        {name: 'ten', status: 'updated'}, {name: 'mobile', status: 'updated'}]};
  }};
  const remote = {app: {getPath: () => 'fixture'}, require: key => key === 'path' ? path : {install() {}}};
  const updater = client({window: {electron: {remote, ipcRenderer}},
    apply: changes => env.h.tabs.stageCatalog(changes), log: line => logs.push(line)});
  const completion = Promise.all([updater.start(), updater.start()]);
  if (opened) {
    await new Promise(resolve => setImmediate(resolve));
    assert(logs.some(s => s.includes('等待关窗')));
    assert(!logs.some(s=>s.includes('更新就绪')));
    opened.win.Close();
  }
  await completion;
  updater.stop();
  assert.deepEqual(calls, ['cache', 'done', 'stop']);
  assert.equal(count(env), 1, 'mobile rejection must not drop ten-year changes');
  const error = env.h.tabs.status().lastError;
  assert.match(error, /手杀资源表基线不匹配/);
  assert(!logs.some(s => /手杀.*(更新就绪|已应用)/.test(s)), 'B02: rejected mobile patch reported as applied');
  assert(logs.some(s => /手杀.*(失败|回退|未应用)/.test(s)), 'rejection must be visible');
  env.state.stop();
  out('PASS separate sources and one IPC subscription, queued=' + queued);
}

async function checkImport() {
  const md5 = bytes => createHash('md5').update(bytes).digest('hex');
  const file = text => new File([text], md5(text) + '.mp3', {type: 'audio/mpeg'});
  const a = file('voice-A'), b = file('voice-B');
  const asset = f => ['audio/skill/' + f.name, f.size];
  const catalog = {assets: [asset(a)]}, revoked = [];
  const window = {URL: {createObjectURL: () => 'blob:fixture', revokeObjectURL: s => revoked.push(s)}};
  // No IndexedDB: cover session-only imports, including allowlist lifetime.
  const create = () => localMedia({window, catalog, md5, log() {}});
  const local = create();
  assert.equal(await local.importFiles([a]), 1);
  const url = local.url(catalog.assets[0][0]);
  assert.equal(typeof url, 'string');
  catalog.assets.push(asset(b));
  const fresh = create();
  assert.equal(await fresh.importFiles([b]), 1, 'control: new file is valid');
  fresh.clear();
  assert.equal(await local.importFiles([new File(['voice-X'], a.name)]), 0, 'bad digest accepted');
  const added = await local.importFiles([b]);
  assert.equal(added, 1, 'B06: existing importer missed appended asset');
  assert.equal(local.has(1), true);
  assert(local.has(0));
  assert.equal(local.url(catalog.assets[0][0]), url);
  assert.deepEqual(revoked, []);
  local.clear();
  assert.deepEqual(revoked, ['blob:fixture']);
  out('PASS session import, digest rejection, original URL lifetime and cleanup');
}

async function checkGM() {
  const window={location:new URL('https://web.sanguosha.com/220/h5_2/index.php'),navigator:{userAgent:'Chrome'}};
  const requests=[];
  const gm=options=>{requests.push(options);return {abort(){options.onabort()}}};
  const download=createDownload({window,gm});
  assert.equal(createDownload({window}),null);
  assert.equal(createDownload({window:{...window,electron:{}},gm}),null);
  assert.equal(createDownload({window:{...window,location:new URL('https://web.sanguosha.com/login/')},gm}),null);
  const endpoint='https://waym.sanguosha.cn/update/cloud.php';
  const request=(url,head=false,signal=new AbortController().signal)=>download(url,1024,head,signal);
  for(const url of [endpoint+'?other',endpoint+'/../x',endpoint.replace('https:','http:'),'https://example.org/'])
    await assert.rejects(request(url),/source-rejected/);
  assert.equal(requests.length,0);
  const a=request(endpoint),b=request(endpoint),queued=new AbortController();
  const c=request(endpoint,false,queued.signal);
  assert.equal(requests.length,2);
  queued.abort();
  await assert.rejects(c,/取消/);
  assert(requests.every(r=>r.method==='GET' && r.anonymous && r.redirect==='error'));
  requests[0].onload({status:200,finalUrl:'https://example.org/',response:new ArrayBuffer(8)});
  requests[1].onprogress({loaded:1025});
  await assert.rejects(a,/http-/);
  await assert.rejects(b,/size-limit/);
  const head=request('https://sjwx-oss.sanguosha.cn/skins/image/a.jpg',true);
  requests.at(-1).onload({status:200,responseHeaders:'Content-Length: 100\r\n'});
  await assert.rejects(head,/gallery-headers/);
  const stop=new AbortController(), pending=request(endpoint,false,stop.signal);
  stop.abort();
  await assert.rejects(pending,/取消/);
  assert.equal(requests.length,4);
  out('PASS GM host and path limits, redirects, missing ETag, size and cancellation');
}

async function checkBrowserLifetime() {
  const env=setup(), workers=[], logs=[];
  const window=Object.assign(new EventTarget(),{
    URL, Blob, AbortController, setTimeout, clearTimeout,
    navigator:{userAgent:'Chrome'},location:new URL('https://web.sanguosha.com/220/h5_2/'),
    Worker:class {
      constructor(){workers.push(this)}
      postMessage(message){this.message=message}
      terminate(){this.ended=true}
      send(data){this.onmessage({data})}
    }
  });
  const service=browserClient({window,workerCode:()=>{},getBase:()=>({}),getLive:()=>({live:true}),
    apply:env.h.tabs.stageCatalog,log:s=>logs.push(s)});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const packet={type:'status',name:'ten',status:'updated',patch:change};
  service.start();service.start();
  assert.equal(workers.length,1);
  const opened=env.open(16);
  workers[0].send(packet);
  await tick();
  assert(logs.some(s=>s.includes('等待关窗')));
  window.dispatchEvent(new Event('pagehide'));
  assert(workers[0].ended);
  opened.win.Close();
  workers[0].send(packet);
  await tick();
  assert.equal(count(env),0);
  window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
  assert.equal(workers.length,2);
  workers[1].send(packet);
  workers[1].send({type:'done'});
  await tick();
  assert.equal(count(env),1);
  service.stop();service.start();
  assert(workers[2].message.live.live);
  service.stop();
  env.state.stop();
  out('PASS browser queued patch cancellation, stale callbacks, page restore and re-enable');
}

(async () => {
  checkQueue();
  await checkReceipt(false);
  await checkReceipt(true);
  await checkImport();
  await checkGM();
  await checkBrowserLifetime();
})().catch(error => {process.stderr.write(error.stack + '\n'); process.exitCode = 1});
